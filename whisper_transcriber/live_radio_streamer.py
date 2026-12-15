import os
import sys
import wave
import math
import struct
import queue
import shutil
import threading
import subprocess
from collections import deque
from datetime import datetime

os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"
os.environ["MKL_DISABLE_FAST_MM"] = "1"
os.environ["CT2_USE_MKL"] = "0"
os.environ["OPENBLAS_NUM_THREADS"] = "6"
os.environ["OMP_NUM_THREADS"] = "6"
os.environ["MKL_NUM_THREADS"] = "6"
os.environ["CT2_VERBOSE"] = "0"

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
if BASE_DIR not in sys.path:
    sys.path.append(BASE_DIR)

from whisper_transcriber.mq_producer import transcribe_and_publish

STREAM_CHUNKS_DIR = os.path.join(BASE_DIR, "uploaded_audio", "live_chunks")
os.makedirs(STREAM_CHUNKS_DIR, exist_ok=True)

SAMPLE_RATE = 16000
SAMPLE_WIDTH = 2
FRAME_MS = 100
FRAME_SAMPLES = int(SAMPLE_RATE * FRAME_MS / 1000)
FRAME_BYTES = FRAME_SAMPLES * SAMPLE_WIDTH


def _get_ffmpeg_exe() -> str:
    sys_ffmpeg = shutil.which("ffmpeg")
    if sys_ffmpeg:
        return sys_ffmpeg
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def compute_rms(pcm_bytes: bytes) -> float:
    count = len(pcm_bytes) // 2
    if count == 0:
        return 0.0
    samples = struct.unpack(f"<{count}h", pcm_bytes[: count * 2])
    sum_sq = sum(s * s for s in samples)
    return math.sqrt(sum_sq / count)


def save_wav(filepath: str, frames: list[bytes]):
    with wave.open(filepath, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(SAMPLE_WIDTH)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(b"".join(frames))


def list_windows_audio_devices():
    ffmpeg_exe = _get_ffmpeg_exe()
    cmd = [ffmpeg_exe, "-list_devices", "true", "-f", "dshow", "-i", "dummy"]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    print(proc.stderr)


def start_vad_live_stream(
    source: str,
    frequency_label: str = "KAN-BET-LIVE",
    silence_sec: float = 0.7,
    min_speech_sec: float = 0.9,
    max_chunk_sec: float = 7.5,
    overlap_sec: float = 0.6,
    base_rms_threshold: float = 650.0,
    is_dshow_device: bool = False,
):
    ffmpeg_exe = _get_ffmpeg_exe()
    stream_id = f"{frequency_label}_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
    chunk_queue: queue.Queue[tuple[str, int]] = queue.Queue()
    stop_event = threading.Event()

    if is_dshow_device:
        ffmpeg_cmd = [
            ffmpeg_exe, "-hide_banner", "-loglevel", "error",
            "-f", "dshow", "-i", f"audio={source}",
            "-ac", "1", "-ar", str(SAMPLE_RATE), "-f", "s16le", "pipe:1"
        ]
    else:
        ffmpeg_cmd = [
            ffmpeg_exe, "-hide_banner", "-loglevel", "error",
            "-user_agent", "Mozilla/5.0", "-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_delay_max", "5",
            "-i", source,
            "-vn", "-ac", "1", "-ar", str(SAMPLE_RATE), "-f", "s16le", "pipe:1"
        ]

    print(f"[VAD-Stream] Using ffmpeg: {ffmpeg_exe}")
    print(f"[VAD-Stream] Stream ID: '{stream_id}' | Source: '{source}'")
    print(f"[VAD-Stream] Adaptive VAD: silence={silence_sec}s | max_chunk={max_chunk_sec}s | overlap={overlap_sec}s | base_threshold={base_rms_threshold}")

    ffmpeg_proc = subprocess.Popen(ffmpeg_cmd, stdout=subprocess.PIPE, bufsize=FRAME_BYTES * 10)

    def worker_loop():
        while not stop_event.is_set() or not chunk_queue.empty():
            try:
                fpath, seq_num = chunk_queue.get(timeout=0.5)
            except queue.Empty:
                continue

            rel_path = os.path.relpath(fpath, BASE_DIR).replace("\\", "/")
            ts = datetime.now().strftime("%H:%M:%S")
            print(f"[Whisper {ts}] Transcribing seq=#{seq_num} ({os.path.basename(fpath)}, backlog={chunk_queue.qsize()})...")
            try:
                transcribe_and_publish(
                    rel_path,
                    frequency=frequency_label,
                    stream_id=stream_id,
                    sequence_number=seq_num,
                )
            except Exception as exc:
                print(f"[Whisper] Error on seq=#{seq_num}: {exc}")
            finally:
                # Retain recent chunks for 10 minutes so MS2 can crop low-confidence audio snippets
                now_ts = datetime.now().timestamp()
                for old_name in os.listdir(STREAM_CHUNKS_DIR):
                    old_path = os.path.join(STREAM_CHUNKS_DIR, old_name)
                    try:
                        if os.path.isfile(old_path) and (now_ts - os.path.getmtime(old_path)) > 600:
                            os.remove(old_path)
                    except OSError:
                        pass
                chunk_queue.task_done()

    worker_thread = threading.Thread(target=worker_loop, daemon=True)
    worker_thread.start()

    pre_roll = deque(maxlen=4)
    noise_window = deque(maxlen=30)
    active_frames: list[bytes] = []
    in_speech = False
    silence_frames = 0
    chunk_counter = 0

    silence_limit_frames = max(1, int((silence_sec * 1000) / FRAME_MS))
    min_speech_frames = max(1, int((min_speech_sec * 1000) / FRAME_MS))
    max_chunk_frames = max(1, int((max_chunk_sec * 1000) / FRAME_MS))
    overlap_frames_count = max(1, int((overlap_sec * 1000) / FRAME_MS))

    try:
        while not stop_event.is_set():
            raw = ffmpeg_proc.stdout.read(FRAME_BYTES)
            if not raw or len(raw) < FRAME_BYTES:
                break

            rms = compute_rms(raw)
            noise_floor = (sum(noise_window) / len(noise_window)) if noise_window else (base_rms_threshold * 0.5)
            adaptive_threshold = max(base_rms_threshold, noise_floor * 1.75)
            is_voiced = rms >= adaptive_threshold

            if not in_speech:
                noise_window.append(rms)
                pre_roll.append(raw)
                if is_voiced:
                    in_speech = True
                    silence_frames = 0
                    active_frames = list(pre_roll)
                    print(f"\n[VAD {datetime.now().strftime('%H:%M:%S')}] Speech detected (RMS={rms:.0f} >= {adaptive_threshold:.0f}) -> recording...")
            else:
                active_frames.append(raw)
                if is_voiced:
                    silence_frames = 0
                else:
                    silence_frames += 1

                hit_silence = silence_frames >= silence_limit_frames
                hit_max_len = len(active_frames) >= max_chunk_frames

                if hit_silence or hit_max_len:
                    duration_sec = (len(active_frames) * FRAME_MS) / 1000.0
                    if len(active_frames) >= min_speech_frames:
                        chunk_counter += 1
                        fname = f"vad_{datetime.now().strftime('%H%M%S')}_{chunk_counter:04d}.wav"
                        fpath = os.path.join(STREAM_CHUNKS_DIR, fname)
                        save_wav(fpath, active_frames)
                        reason = "silence pause" if hit_silence else "max length + overlap"
                        print(f"[VAD {datetime.now().strftime('%H:%M:%S')}] Cut seq=#{chunk_counter} ({duration_sec:.1f}s, {reason}) -> queued")
                        chunk_queue.put((fpath, chunk_counter))
                    else:
                        print(f"[VAD] Ignored short noise burst ({duration_sec:.1f}s)")

                    if hit_max_len and not hit_silence:
                        # Continuous speech: carry over last 0.6s into next chunk so no mid-word split is lost
                        active_frames = active_frames[-overlap_frames_count:]
                        silence_frames = 0
                    else:
                        in_speech = False
                        silence_frames = 0
                        active_frames = []
                        pre_roll.clear()

    except KeyboardInterrupt:
        print("\n[VAD-Stream] Stopping live capture...")
    finally:
        stop_event.set()
        if ffmpeg_proc.poll() is None:
            ffmpeg_proc.terminate()
            ffmpeg_proc.wait(timeout=5)


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Adaptive Zero-Drop Live Radio Streamer")
    parser.add_argument("--url", type=str, help="Live radio stream URL")
    parser.add_argument("--device", type=str, help="Windows DirectShow audio device name")
    parser.add_argument("--list-devices", action="store_true", help="List Windows audio input devices")
    parser.add_argument("--label", type=str, default="KAN-BET-LIVE", help="Station / frequency label")
    parser.add_argument("--silence", type=float, default=0.7, help="Seconds of silence to trigger chunk cut")
    parser.add_argument("--max-chunk", type=float, default=7.5, help="Max chunk length in seconds before overlap cut")
    parser.add_argument("--threshold", type=float, default=650.0, help="Base RMS volume threshold")
    args = parser.parse_args()

    if args.list_devices:
        list_windows_audio_devices()
    elif args.device:
        start_vad_live_stream(args.device, frequency_label=args.label, silence_sec=args.silence, max_chunk_sec=args.max_chunk, base_rms_threshold=args.threshold, is_dshow_device=True)
    elif args.url:
        start_vad_live_stream(args.url, frequency_label=args.label, silence_sec=args.silence, max_chunk_sec=args.max_chunk, base_rms_threshold=args.threshold, is_dshow_device=False)
    else:
        print('Example: python -m whisper_transcriber.live_radio_streamer --url "https://25583.live.streamtheworld.com/KAN_BET.mp3" --label "KAN-BET-LIVE"')


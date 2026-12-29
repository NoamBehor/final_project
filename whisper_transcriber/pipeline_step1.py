import os
import time
from typing import Iterator
from faster_whisper import WhisperModel

_model = None
_loaded_model_name = None

DEFAULT_MODEL = "ivrit-ai/whisper-large-v3-turbo-ct2"


def _get_whisper_model() -> WhisperModel:
    global _model, _loaded_model_name
    if _model is None:
        preferred_model = os.getenv("WHISPER_MODEL", DEFAULT_MODEL)
        for model_name in [preferred_model, "medium", "small"]:
            try:
                print(f"[MS1] Loading Whisper model: {model_name} ...")
                t0 = time.perf_counter()
                _model = WhisperModel(
                    model_name,
                    device="cpu",
                    compute_type="int8",
                    cpu_threads=6,
                    num_workers=1
                )
                _loaded_model_name = model_name
                print(f"[MS1] Successfully loaded '{_loaded_model_name}' in {time.perf_counter() - t0:.2f}s")
                break
            except Exception as err:
                print(f"[Warning] Could not load '{model_name}' ({err}). Falling back...")
    return _model


def ingest_audio_stream(audio_path: str) -> Iterator[dict]:
    whisper_model = _get_whisper_model()
    print(f"[MS1] Streaming transcription for '{audio_path}' using model '{_loaded_model_name}'...")
    t_start = time.perf_counter()
    count = 0

    segments, _ = whisper_model.transcribe(
        audio_path,
        word_timestamps=True,
        language="he",
        beam_size=1,
        best_of=1,
        condition_on_previous_text=False,
        vad_filter=True,
        vad_parameters=dict(min_silence_duration_ms=450)
    )

    for segment in segments:
        if segment.no_speech_prob > 0.65 or segment.avg_logprob < -0.85:
            print(f"[Skipped Music/Noise] avg_logprob: {segment.avg_logprob:.2f}, no_speech: {segment.no_speech_prob:.2f}")
            continue

        text = segment.text.strip()
        if not text:
            continue

        count += 1
        yield {
            "text": text,
            "start": segment.start,
            "end": segment.end,
            "avg_logprob": segment.avg_logprob,
            "words": [
                {
                    "word": word.word.strip(),
                    "start": word.start,
                    "end": word.end,
                    "probability": word.probability
                }
                for word in segment.words
            ]
        }

    elapsed = time.perf_counter() - t_start
    print(f"[MS1][TIMING] Finished streaming '{audio_path}' ({count} segments) in {elapsed:.2f}s")


def ingest_audio(audio_path: str) -> list[dict]:
    return list(ingest_audio_stream(audio_path))
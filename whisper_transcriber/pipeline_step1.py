import os
import json
from faster_whisper import WhisperModel

_model = None


def _get_whisper_model() -> WhisperModel:
    global _model
    if _model is None:
        preferred_model = os.getenv("WHISPER_MODEL", "small")
        for model_name in [preferred_model, "small", "base"]:
            try:
                print(f"Loading Whisper model ({model_name})...")
                _model = WhisperModel(
                    model_name,
                    device="cpu",
                    compute_type="int8",
                    cpu_threads=6,
                    num_workers=1
                )
                break
            except RuntimeError as err:
                print(f"[Warning] Could not allocate memory for '{model_name}' ({err}). Falling back...")
    return _model


def ingest_audio(audio_path: str) -> list[dict]:
    whisper_model = _get_whisper_model()
    print(f"Transcribing {audio_path}...")

    segments, _ = whisper_model.transcribe(
        audio_path,
        word_timestamps=True,
        language="he",
        beam_size=1,
        best_of=1,
        condition_on_previous_text=False,
        vad_filter=True,
        vad_parameters=dict(min_silence_duration_ms=500)
    )
    pipeline_data = []

    for segment in segments:
        if segment.no_speech_prob > 0.88 or segment.avg_logprob < -1.6:
            print(f"[Skipped Noise/Silence] avg_logprob: {segment.avg_logprob:.2f}")
            continue

        segment_dict = {
            "text": segment.text.strip(),
            "start": segment.start,
            "end": segment.end,
            "avg_logprob": segment.avg_logprob,
            "words": []
        }

        for word in segment.words:
            segment_dict["words"].append({
                "word": word.word.strip(),
                "start": word.start,
                "end": word.end,
                "probability": word.probability
            })

        pipeline_data.append(segment_dict)

    return pipeline_data


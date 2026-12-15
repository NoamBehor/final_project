import os
import sys
import uuid
from datetime import datetime, timezone
from typing import Optional
import pika

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
if BASE_DIR not in sys.path:
    sys.path.append(BASE_DIR)

from shared_dto.transcription_dto import TranscriptionDTO
from whisper_transcriber.pipeline_step1 import ingest_audio


def transcribe_and_publish(
    relative_audio_path: str,
    frequency: str = "91.8FM",
    stream_id: Optional[str] = None,
    sequence_number: int = 0,
) -> None:
    full_audio_path = os.path.join(BASE_DIR, relative_audio_path)
    print(f"[Producer] Transcribing '{relative_audio_path}' (seq={sequence_number}) with Whisper...")

    segments = ingest_audio(full_audio_path)
    raw_text = " ".join(seg["text"] for seg in segments).strip()

    dto = TranscriptionDTO(
        message_id=str(uuid.uuid4()),
        timestamp=datetime.now(timezone.utc),
        frequency=frequency,
        stream_id=stream_id,
        sequence_number=sequence_number,
        audio_file_path=relative_audio_path,
        original_text=raw_text,
        segments=segments,
    )

    credentials = pika.PlainCredentials("admin", "admin123")
    parameters = pika.ConnectionParameters(host="localhost", port=5672, credentials=credentials)

    connection = pika.BlockingConnection(parameters)
    channel = connection.channel()
    channel.queue_declare(queue="whisper_to_nlp", durable=True)

    if not (dto.original_text or '').strip():
        print('[Producer] Empty transcription (noise/music only) - skipping publish.')
        connection.close()
        return

    channel.basic_publish(
        exchange="",
        routing_key="whisper_to_nlp",
        body=dto.model_dump_json(),
        properties=pika.BasicProperties(delivery_mode=2),
    )
    print(f"[Producer] Sent DTO {dto.message_id} (stream={stream_id}, seq={sequence_number}) to 'whisper_to_nlp'")
    connection.close()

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
from whisper_transcriber.pipeline_step1 import ingest_audio_stream


def transcribe_and_publish(
    relative_audio_path: str,
    frequency: str = "91.8FM",
    stream_id: Optional[str] = None,
    sequence_number: int = 0,
) -> None:
    full_audio_path = os.path.join(BASE_DIR, relative_audio_path)
    effective_stream_id = stream_id or str(uuid.uuid4())
    print(f"[Producer] Streaming '{relative_audio_path}' (stream={effective_stream_id}) with Whisper...")

    credentials = pika.PlainCredentials("admin", "admin123")
    parameters = pika.ConnectionParameters(
        host="localhost",
        port=5672,
        credentials=credentials,
        heartbeat=600,
    )

    connection = pika.BlockingConnection(parameters)
    channel = connection.channel()
    channel.queue_declare(queue="whisper_to_nlp", durable=True)

    published_count = 0
    try:
        for idx, segment in enumerate(ingest_audio_stream(full_audio_path)):
            raw_text = (segment.get("text") or "").strip()
            if not raw_text:
                continue

            current_seq = sequence_number + idx
            dto = TranscriptionDTO(
                message_id=str(uuid.uuid4()),
                timestamp=datetime.now(timezone.utc),
                frequency=frequency,
                stream_id=effective_stream_id,
                sequence_number=current_seq,
                audio_file_path=relative_audio_path,
                original_text=raw_text,
                segments=[segment],
            )

            channel.basic_publish(
                exchange="",
                routing_key="whisper_to_nlp",
                body=dto.model_dump_json(),
                properties=pika.BasicProperties(delivery_mode=2),
            )
            published_count += 1
            print(f"[Producer] Sent segment #{current_seq} (DTO {dto.message_id}) to 'whisper_to_nlp'")

        if published_count == 0:
            print("[Producer] Empty transcription (noise/music only) - nothing published.")
    finally:
        if connection.is_open:
            connection.close()
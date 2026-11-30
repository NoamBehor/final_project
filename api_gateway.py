import os
import sys

# Must be set BEFORE importing torch, numpy, or faster_whisper on Windows
os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"
os.environ["MKL_DISABLE_FAST_MM"] = "1"
os.environ["CT2_USE_MKL"] = "0"
os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
os.environ["MKL_NUM_THREADS"] = "1"
os.environ["CT2_VERBOSE"] = "0"
os.environ["TOKENIZERS_PARALLELISM"] = "false"

import uuid
import shutil
from fastapi import FastAPI, UploadFile, File, Form, BackgroundTasks, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
if BASE_DIR not in sys.path:
    sys.path.append(BASE_DIR)

UPLOAD_DIR = os.path.join(BASE_DIR, "uploaded_audio")
os.makedirs(UPLOAD_DIR, exist_ok=True)

from whisper_transcriber.mq_producer import transcribe_and_publish
from nlp_corrector.mq_worker import compute_alephbert_embedding

app = FastAPI(title="Hatalef Audio & Embedding Gateway", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class EmbedRequest(BaseModel):
    text: str


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "python-gateway"}


@app.post("/api/upload-audio")
async def upload_audio(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    source_label: str = Form("UPLOAD"),
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename")

    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in {".mp3", ".wav", ".m4a", ".ogg", ".flac"}:
        raise HTTPException(status_code=400, detail=f"Unsupported audio format: {ext}")

    unique_name = f"{uuid.uuid4().hex[:8]}_{file.filename}"
    abs_path = os.path.join(UPLOAD_DIR, unique_name)
    rel_path = os.path.join("uploaded_audio", unique_name).replace("\\", "/")

    with open(abs_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    # מפעיל ברקע את Whisper -> RabbitMQ -> AlephBERT -> PostgreSQL -> C#
    background_tasks.add_task(transcribe_and_publish, rel_path, source_label)

    return {
        "status": "queued",
        "file_name": file.filename,
        "stored_path": rel_path,
        "source_label": source_label,
    }


@app.post("/api/embed")
def embed_query(req: EmbedRequest):
    vector = compute_alephbert_embedding(req.text)
    return {"text": req.text, "dim": len(vector), "embedding": vector}
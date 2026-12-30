CREATE TABLE IF NOT EXISTS transcriptions (
    message_id UUID PRIMARY KEY,
    frequency TEXT NOT NULL,
    original_text TEXT NOT NULL,
    corrected_text TEXT,
    audio_file BYTEA,
    embedding REAL[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    stream_id TEXT,
    sequence_number INTEGER
);

CREATE INDEX IF NOT EXISTS idx_transcriptions_created_at
    ON transcriptions (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_transcriptions_stream_id
    ON transcriptions (stream_id);

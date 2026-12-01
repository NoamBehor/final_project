import { useEffect, useState, useCallback } from 'react';

const PYTHON_API = 'http://127.0.0.1:8000';
const CSHARP_API = 'http://127.0.0.1:5050';

export default function App() {
  const [pyOnline, setPyOnline] = useState(false);
  const [csOnline, setCsOnline] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [sourceLabel, setSourceLabel] = useState('RECORDING-01');
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [transcriptions, setTranscriptions] = useState([]);
  const [query, setQuery] = useState('');
  const [vectorWeight, setVectorWeight] = useState(0.5);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState(null);

  const bm25Weight = Number((1 - vectorWeight).toFixed(2));

  const fetchFeedAndHealth = useCallback(async () => {
    try {
      const resPy = await fetch(`${PYTHON_API}/api/health`);
      setPyOnline(resPy.ok);
    } catch {
      setPyOnline(false);
    }

    try {
      const resCs = await fetch(`${CSHARP_API}/api/transcriptions`);
      if (resCs.ok) {
        setCsOnline(true);
        const data = await resCs.json();
        setTranscriptions(data);
      } else {
        setCsOnline(false);
      }
    } catch {
      setCsOnline(false);
    }
  }, []);

  useEffect(() => {
    fetchFeedAndHealth();
    const timer = setInterval(fetchFeedAndHealth, 3000);
    return () => clearInterval(timer);
  }, [fetchFeedAndHealth]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) return;

    setUploading(true);
    setUploadStatus('מעלה קובץ ומעביר לתמלול Whisper -> RabbitMQ -> Stanza & AlephBERT...');

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('source_label', sourceLabel || 'UPLOAD');

      const res = await fetch(`${PYTHON_API}/api/upload-audio`, {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) throw new Error('שגיאה בהעלאת הקובץ');
      const data = await res.json();
      setUploadStatus(
        `הקובץ "${data.file_name}" נכנס לצינור העיבוד! הרשומה תופיע למטה אוטומטית עם סיום התמלול.`
      );
      setSelectedFile(null);
    } catch (err) {
      setUploadStatus(`שגיאה: ${err.message}`);
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteOne = async (messageId) => {
    try {
      await fetch(`${CSHARP_API}/api/transcriptions/${messageId}`, { method: 'DELETE' });
      setTranscriptions((prev) => prev.filter((item) => item.messageId !== messageId));
      setSearchResults((prev) => (prev ? prev.filter((hit) => hit.messageId !== messageId) : null));
    } catch (err) {
      console.error('Failed to delete transcription:', err);
    }
  };

  const handleDeleteAll = async () => {
    if (!window.confirm('למחוק את כל התמלולים ממסד הנתונים וממנוע החיפוש?')) return;
    try {
      await fetch(`${CSHARP_API}/api/transcriptions`, { method: 'DELETE' });
      setTranscriptions([]);
      setSearchResults(null);
    } catch (err) {
      console.error('Failed to clear transcriptions:', err);
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;

    setSearching(true);
    try {
      let queryEmbedding = null;
      try {
        const embedRes = await fetch(`${PYTHON_API}/api/embed`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: query }),
        });
        if (embedRes.ok) {
          const embedData = await embedRes.json();
          queryEmbedding = embedData.embedding;
        }
      } catch {}

      const searchRes = await fetch(`${CSHARP_API}/api/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query,
          topK: 5,
          queryEmbedding,
          bm25Weight,
          vectorWeight,
        }),
      });

      const hits = await searchRes.json();
      setSearchResults(hits);
    } catch (err) {
      console.error(err);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="container">
      <header className="header">
        <div>
          <h1>העטלף — מערכת תמלול, תיקון NLP וחיפוש היברידי</h1>
          <p>Whisper (MS1) ➔ RabbitMQ ➔ Stanza, AlephBERT &amp; PostgreSQL (MS2) ➔ C# BM25 + HNSW (MS3)</p>
        </div>
        <div className="status-bar">
          <span className="badge">
            <span className={`dot ${pyOnline ? 'online' : 'offline'}`} />
            Python Gateway (8000)
          </span>
          <span className="badge">
            <span className={`dot ${csOnline ? 'online' : 'offline'}`} />
            C# Search Engine (5050)
          </span>
          <span className="badge">רשומות מאונדקסות: {transcriptions.length}</span>
        </div>
      </header>

      <div className="grid-top">
        <section className="card">
          <h2>1. הזרמת קובץ אודיו לצינור העיבוד</h2>
          <form onSubmit={handleUpload}>
            <div className="form-group">
              <label>בחר קובץ שמע (.mp3, .wav, .m4a, .ogg)</label>
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              />
            </div>
            <div className="form-group">
              <label>תגית מקור / זיהוי הקלטה</label>
              <input
                type="text"
                value={sourceLabel}
                onChange={(e) => setSourceLabel(e.target.value)}
                placeholder="למשל: RECORDING-01"
              />
            </div>
            <button className="btn" type="submit" disabled={!selectedFile || uploading}>
              {uploading ? 'מעלה...' : 'שלח לתמלול ועיבוד'}
            </button>
          </form>
          {uploadStatus && <div className="alert">{uploadStatus}</div>}
        </section>

        <section className="card">
          <h2>2. חיפוש היברידי בזמן אמת (BM25 + HNSW)</h2>
          <form onSubmit={handleSearch}>
            <div className="slider-box">
              <div className="slider-labels">
                <span>מילות מפתח (BM25): {Math.round(bm25Weight * 100)}%</span>
                <span>משמעות סמנטית (AlephBERT HNSW): {Math.round(vectorWeight * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={vectorWeight}
                onChange={(e) => setVectorWeight(parseFloat(e.target.value))}
              />
            </div>

            <div className="search-row">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="הקלד שאילתת חיפוש בעברית (למשל: ישיבת הנהלה נתונים)..."
              />
              <button className="btn" type="submit" disabled={searching || !query.trim()}>
                {searching ? 'מחפש...' : 'חפש'}
              </button>
            </div>
          </form>

          {searchResults && (
            <div style={{ marginTop: 16 }}>
              {searchResults.length === 0 ? (
                <p style={{ color: 'var(--muted)' }}>לא נמצאו תוצאות תואמות.</p>
              ) : (
                searchResults.map((hit, idx) => (
                  <div className="item-card" key={hit.messageId}>
                    <div className="item-meta">
                      <span>
                        <strong>#{idx + 1}</strong> | <span className="tag">{hit.frequency}</span>
                      </span>
                      <span>{new Date(hit.createdAt).toLocaleString('he-IL')}</span>
                    </div>
                    <div>{hit.correctedText}</div>
                    <div className="metrics-row">
                      <span className="metric-chip">ציון משוקלל (RRF): {hit.hybridScore}</span>
                      <span className="metric-chip">BM25: {hit.bm25Score}</span>
                      <span className="metric-chip">
                        מרחק וקטורי (Cosine): {hit.vectorDistance ?? '—'}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--panel-border)', paddingBottom: 10, marginBottom: 16 }}>
          <h2 style={{ border: 'none', margin: 0, padding: 0 }}>
            3. פיד תמלולים חי ובקרת איכות (Whisper מול Stanza + AlephBERT)
          </h2>
          {transcriptions.length > 0 && (
            <button
              type="button"
              onClick={handleDeleteAll}
              style={{
                background: 'rgba(239, 68, 68, 0.15)',
                color: '#fca5a5',
                border: '1px solid rgba(239, 68, 68, 0.5)',
                padding: '6px 14px',
                borderRadius: 8,
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              🗑️ נקה הכל ({transcriptions.length})
            </button>
          )}
        </div>

        {transcriptions.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>ממתין לרשומות ראשונות ממסד הנתונים...</p>
        ) : (
          transcriptions.map((item) => (
            <div className="item-card" key={item.messageId}>
              <div className="item-meta">
                <span>
                  <span className="tag">{item.frequency}</span> &nbsp; מזהה: {item.messageId}
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span>וקטור: {item.embeddingDim} ממדים | {new Date(item.createdAt).toLocaleString('he-IL')}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteOne(item.messageId)}
                    title="מחק תמלול"
                    style={{
                      background: 'rgba(239, 68, 68, 0.15)',
                      color: '#fca5a5',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      padding: '2px 8px',
                      borderRadius: 6,
                      cursor: 'pointer',
                      fontSize: '0.8rem',
                    }}
                  >
                    מחק
                  </button>
                </span>
              </div>

              <div className="diff-grid">
                <div className="text-box">
                  <div className="text-box-title">פלט Whisper גולמי (MS1)</div>
                  <div>{item.originalText}</div>
                </div>
                <div className="text-box corrected">
                  <div className="text-box-title">פלט מתוקן (MS2 — Stanza + מילון + AlephBERT)</div>
                  <div>{item.correctedText}</div>
                </div>
              </div>

              {item.reviewSnippets && item.reviewSnippets.length > 0 && (
                <div className="snippets-row">
                  {item.reviewSnippets.map((snip) => (
                    <div className="snippet-pill" key={snip.url}>
                      <span>⚠️ מילה לבקרה: <strong>{snip.word}</strong></span>
                      <audio controls src={`${CSHARP_API}${snip.url}`} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </section>
    </div>
  );
}

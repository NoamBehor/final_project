import { useEffect, useState, useCallback, useMemo } from 'react';
import { SearchHit, TranscriptionItem } from './types/transcription';
import { groupTranscriptions } from './utils/groupTranscriptions';
import { UploadCard } from './components/UploadCard';
import { SearchCard } from './components/SearchCard';
import { TranscriptionCard } from './components/TranscriptionCard';

const PYTHON_API = 'http://127.0.0.1:8000';
const CSHARP_API = 'http://127.0.0.1:5050';

export default function App() {
  const [pyOnline, setPyOnline] = useState<boolean>(false);
  const [csOnline, setCsOnline] = useState<boolean>(false);
  const [transcriptions, setTranscriptions] = useState<TranscriptionItem[]>([]);
  const [searchResults, setSearchResults] = useState<SearchHit[] | null>(null);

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
        const data: TranscriptionItem[] = await resCs.json();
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

  const groupedTranscriptions = useMemo(
    () => groupTranscriptions(transcriptions),
    [transcriptions]
  );

  const handleDeleteGroup = async (messageIds: string[]) => {
    try {
      await Promise.all(
        messageIds.map((id) => fetch(`${CSHARP_API}/api/transcriptions/${id}`, { method: 'DELETE' }))
      );
      const idSet = new Set(messageIds);
      setTranscriptions((prev) => prev.filter((item) => !idSet.has(item.messageId)));
      setSearchResults((prev) => (prev ? prev.filter((hit) => !idSet.has(hit.messageId)) : null));
    } catch (err) {
      console.error('Failed to delete transcription group:', err);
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

  return (
    <div className="container">
      <header className="header">
        <div>
          <h1>העטלף — מערכת תמלול, תיקון NLP וחיפוש היברידי</h1>
          <p>Whisper (MS1) ➔ RabbitMQ ➔ Stanza, AlephBERT &amp; PostgreSQL (MS2) ➔ C# BM25 + HNSW (MS3)</p>
        </div>
        <div className="status-bar">
          <span className="badge"><span className={`dot ${pyOnline ? 'online' : 'offline'}`} /> Python Gateway (8000)</span>
          <span className="badge"><span className={`dot ${csOnline ? 'online' : 'offline'}`} /> C# Search Engine (5050)</span>
          <span className="badge">הקלטות: {groupedTranscriptions.length} (מקטעים: {transcriptions.length})</span>
        </div>
      </header>

      <div className="grid-top">
        <UploadCard pythonApi={PYTHON_API} />
        <SearchCard
          pythonApi={PYTHON_API}
          csharpApi={CSHARP_API}
          searchResults={searchResults}
          onResultsChange={setSearchResults}
        />
      </div>

      <section className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--panel-border)', paddingBottom: 10, marginBottom: 16 }}>
          <h2 style={{ border: 'none', margin: 0, padding: 0 }}>
            3. פיד תמלולים חי ובקרת איכות (Whisper מול Stanza + AlephBERT)
          </h2>
          {groupedTranscriptions.length > 0 && (
            <button type="button" onClick={handleDeleteAll} style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#fca5a5', border: '1px solid rgba(239, 68, 68, 0.5)', padding: '6px 14px', borderRadius: 8, cursor: 'pointer', fontWeight: 600 }}>
              🗑️ נקה הכל ({transcriptions.length})
            </button>
          )}
        </div>

        {groupedTranscriptions.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>ממתין לרשומות ראשונות ממסד הנתונים...</p>
        ) : (
          groupedTranscriptions.map((group) => (
            <TranscriptionCard
              key={group.groupKey}
              group={group}
              csharpApi={CSHARP_API}
              onDelete={handleDeleteGroup}
            />
          ))
        )}
      </section>
    </div>
  );
}
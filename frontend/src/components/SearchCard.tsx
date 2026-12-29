import { FormEvent, useState } from 'react';
import { SearchHit } from '../types/transcription';

interface SearchCardProps {
  pythonApi: string;
  csharpApi: string;
  searchResults: SearchHit[] | null;
  onResultsChange: (hits: SearchHit[] | null) => void;
}

export function SearchCard({
  pythonApi,
  csharpApi,
  searchResults,
  onResultsChange,
}: SearchCardProps) {
  const [query, setQuery] = useState<string>('');
  const [vectorWeight, setVectorWeight] = useState<number>(0.5);
  const [searching, setSearching] = useState<boolean>(false);

  const bm25Weight = Number((1 - vectorWeight).toFixed(2));

  const handleSearch = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!query.trim()) return;

    setSearching(true);
    try {
      let queryEmbedding: number[] | null = null;
      try {
        const embedRes = await fetch(`${pythonApi}/api/embed`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: query }),
        });
        if (embedRes.ok) {
          const embedData: { embedding: number[] } = await embedRes.json();
          queryEmbedding = embedData.embedding;
        }
      } catch {
        // Fallback to BM25-only if embedding service is unavailable
      }

      const searchRes = await fetch(`${csharpApi}/api/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, topK: 5, queryEmbedding, bm25Weight, vectorWeight }),
      });

      const hits: SearchHit[] = await searchRes.json();
      onResultsChange(hits);
    } catch (err) {
      console.error(err);
    } finally {
      setSearching(false);
    }
  };

  return (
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
                  <span className="metric-chip">מרחק וקטורי (Cosine): {hit.vectorDistance ?? '—'}</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
import { FormEvent, useState } from 'react';
import { SearchHit } from '../types/transcription';
import { ToastType, UserRole } from '../types/ui';
import { apiFetch } from '../utils/api';
import { DatePicker } from './DatePicker';
import { SearchHitCard } from './SearchHitCard';

interface SearchCardProps {
  pythonApi: string;
  csharpApi: string;
  role: UserRole;
  frequencies: string[];
  searchResults: SearchHit[] | null;
  onResultsChange: (hits: SearchHit[] | null) => void;
  onToast: (type: ToastType, text: string) => void;
}

export function SearchCard({
  pythonApi,
  csharpApi,
  role,
  frequencies,
  searchResults,
  onResultsChange,
  onToast,
}: SearchCardProps) {
  const [query, setQuery] = useState('');
  const [lastQuery, setLastQuery] = useState('');
  const [vectorWeight, setVectorWeight] = useState(0.5);
  const [freqFilter, setFreqFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [topK, setTopK] = useState(5);
  const [searching, setSearching] = useState(false);

  const bm25Weight = Number((1 - vectorWeight).toFixed(2));

  const handleSearch = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanQuery = query.trim();
    if (!cleanQuery) return;
    setSearching(true);
    try {
      let queryEmbedding: number[] | null = null;
      try {
        const embedRes = await apiFetch(`${pythonApi}/api/embed`, role, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: cleanQuery }),
        });
        const embedData: { embedding: number[] } = await embedRes.json();
        queryEmbedding = embedData.embedding;
      } catch {
        onToast('warning', 'שירות ה-Embedding (MS1) אינו זמין — בוצע חיפוש מילות מפתח בלבד.');
      }

      const searchRes = await apiFetch(`${csharpApi}/api/search`, role, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: cleanQuery,
          topK,
          queryEmbedding,
          bm25Weight,
          vectorWeight,
          frequency: freqFilter === 'ALL' ? null : freqFilter,
          date: dateFilter || null,
        }),
      });
      const hits: SearchHit[] = await searchRes.json();
      setLastQuery(cleanQuery);
      onResultsChange(hits);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'אירעה שגיאה בביצוע החיפוש.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <section className="card">
      <div className="section-head">
        <h2>חיפוש היברידי בארכיון (BM25 + HNSW)</h2>
      </div>
      <form onSubmit={handleSearch} className="search-form">
        <div className="slider-box">
          <div className="slider-labels">
            <span>מילות מפתח (BM25): {Math.round(bm25Weight * 100)}%</span>
            <span>משמעות סמנטית (AlephBERT HNSW): {Math.round(vectorWeight * 100)}%</span>
          </div>
          <input type="range" min="0" max="1" step="0.05" value={vectorWeight}
            onChange={(e) => setVectorWeight(parseFloat(e.target.value))} />
        </div>
        <div className="filter-bar">
          <select value={freqFilter} onChange={(e) => setFreqFilter(e.target.value)}>
            <option value="ALL">כל התדרים / מקורות</option>
            {frequencies.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          <DatePicker value={dateFilter} onChange={setDateFilter} />
          <select value={topK} onChange={(e) => setTopK(Number(e.target.value))}>
            <option value={5}>עד 5 תוצאות</option>
            <option value={10}>עד 10 תוצאות</option>
            <option value={20}>עד 20 תוצאות</option>
          </select>
        </div>
        <div className="search-row">
          <input type="text" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="הקלד שאילתת חיפוש בעברית (למשל: ישיבת הנהלה נתונים)..." />
          <button className="btn-primary" type="submit" disabled={searching || !query.trim()}>
            {searching ? 'מחפש...' : 'חפש'}
          </button>
        </div>
      </form>
      {searchResults && (
        <div className="search-results">
          {searchResults.length === 0 ? (
            <p className="empty-hint">לא נמצאו תוצאות התואמות לחיפוש ולסינון שנבחרו.</p>
          ) : searchResults.map((hit, idx) => (
            <SearchHitCard key={hit.messageId} hit={hit} rank={idx + 1} query={lastQuery} role={role} onToast={onToast} />
          ))}
        </div>
      )}
    </section>
  );
}

import { SearchHit } from '../types/transcription';
import { ToastType, UserRole } from '../types/ui';
import { highlightText } from '../utils/highlightText';

interface SearchHitCardProps {
  hit: SearchHit;
  rank: number;
  query: string;
  role: UserRole;
  onToast: (type: ToastType, text: string) => void;
}

export function SearchHitCard({ hit, rank, query, role, onToast }: SearchHitCardProps) {
  const isAdmin = role === 'Admin';
  const snippetCount = hit.reviewSnippets?.length ?? 0;

  const copyText = () => {
    if (!navigator.clipboard) return onToast('error', 'לוח ההעתקה אינו זמין בסביבה זו.');
    void navigator.clipboard.writeText(hit.correctedText).then(
      () => onToast('success', 'תוצאת החיפוש הועתקה ללוח.'),
      () => onToast('error', 'ההעתקה נכשלה — הרשאת דפדפן חסומה.')
    );
  };

  return (
    <div className="item-card">
      <div className="item-meta">
        <div className="meta-group">
          <strong>#{rank}</strong>
          <span className="tag">{hit.frequency}</span>
          {snippetCount > 0 && (
            <span className="status-chip warning">{snippetCount} מילים לבקרה</span>
          )}
        </div>
        <div className="meta-group">
          <span>{new Date(hit.createdAt).toLocaleString('he-IL')}</span>
          <button type="button" className="btn-sm" onClick={copyText}>
            העתק תמלול
          </button>
        </div>
      </div>

      <div className="search-hit-text">{highlightText(hit.correctedText, query)}</div>

      <div className="metrics-row">
        <span className="metric-chip">ציון משוקלל (RRF): {hit.hybridScore}</span>
        <span className="metric-chip">BM25: {hit.bm25Score}</span>
        <span className="metric-chip">מרחק וקטורי (Cosine): {hit.vectorDistance ?? '—'}</span>
        {isAdmin && hit.originalText && hit.originalText !== hit.correctedText && (
          <span className="metric-chip">עבר תיקון MS2</span>
        )}
      </div>
    </div>
  );
}

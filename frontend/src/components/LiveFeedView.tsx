import { DatePicker } from './DatePicker';
import { useMemo, useState } from 'react';
import { GroupedTranscription } from '../types/transcription';
import { ToastType, UserRole } from '../types/ui';
import { TranscriptionCard } from './TranscriptionCard';

interface Props {
  groups: GroupedTranscription[];
  totalSegments: number;
  csharpApi: string;
  role: UserRole;
  onDeleteGroup: (ids: string[]) => void;
  onDeleteAll: () => void;
  onToast: (type: ToastType, text: string) => void;
  onRefresh: () => void;
}

export function LiveFeedView({
  groups,
  totalSegments,
  csharpApi,
  role,
  onDeleteGroup,
  onDeleteAll,
  onToast,
  onRefresh,
}: Props) {
  const [freqFilter, setFreqFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [onlyReview, setOnlyReview] = useState(false);

  const frequencies = useMemo(
    () => Array.from(new Set(groups.map((g) => g.frequency))).filter(Boolean),
    [groups]
  );

  const filtered = useMemo(() => {
    return groups.filter((g) => {
      if (freqFilter !== 'ALL' && g.frequency !== freqFilter) return false;
      if (dateFilter && !(g.createdAt || '').startsWith(dateFilter)) return false;
      if (onlyReview && (!g.reviewSnippets || g.reviewSnippets.length === 0)) return false;
      return true;
    });
  }, [groups, freqFilter, dateFilter, onlyReview]);

  return (
    <section className="card">
      <div className="section-head">
        <h2>שידורים חיים ({filtered.length} / {groups.length})</h2>
        {role === 'Admin' && groups.length > 0 && (
          <button type="button" onClick={onDeleteAll} className="btn-danger">
            🗑️ נקה הכל ({totalSegments})
          </button>
        )}
      </div>

      <div className="filter-bar">
        <select value={freqFilter} onChange={(e) => setFreqFilter(e.target.value)}>
          <option value="ALL">כל התדרים / מקורות</option>
          {frequencies.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>

        <DatePicker value={dateFilter} onChange={setDateFilter} />

        <label className="checkbox-label">
          <input type="checkbox" checked={onlyReview} onChange={(e) => setOnlyReview(e.target.checked)} />
          רק עם מילים לבקרה
        </label>

        {(freqFilter !== 'ALL' || dateFilter || onlyReview) && (
          <button type="button" className="link-btn" onClick={() => { setFreqFilter('ALL'); setDateFilter(''); setOnlyReview(false); }}>
            נקה פילטרים
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <p className="muted-text">אין שידורים התואמים לסינון הנוכחי.</p>
      ) : (
        filtered.map((group) => (
        <TranscriptionCard
            key={group.groupKey}
             group={group}
             csharpApi={csharpApi}
             role={role}
             onDelete={onDeleteGroup}
             onToast={onToast}
             onRefresh={onRefresh}
        />

        ))
      )}
    </section>
  );
}

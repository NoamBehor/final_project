import { useState } from 'react';
import { ReviewSnippet } from '../types/transcription';
import { ToastType, UserRole } from '../types/ui';
import { apiFetch } from '../utils/api';

interface ReviewSnippetsDrawerProps {
  snippets: ReviewSnippet[];
  fallbackMessageId: string;
  csharpApi: string;
  role: UserRole;
  onRefresh: () => void;
  onToast: (type: ToastType, text: string) => void;
}

const extractMessageId = (url: string, fallback: string): string => {
  const file = decodeURIComponent(url.split('/').pop() || '');
  const idx = file.indexOf('_');
  return idx > 0 ? file.slice(0, idx) : fallback;
};

export function ReviewSnippetsDrawer({
  snippets,
  fallbackMessageId,
  csharpApi,
  role,
  onRefresh,
  onToast,
}: ReviewSnippetsDrawerProps) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busyUrl, setBusyUrl] = useState<string | null>(null);
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, boolean>>({});

  const submitAction = async (snip: ReviewSnippet, action: 'approve' | 'correct') => {
    const correctedWord = (drafts[snip.url] ?? snip.word).trim();
    if (action === 'correct' && !correctedWord) {
      onToast('warning', 'לא ניתן לשמור תיקון ריק.');
      return;
    }
    const messageId = extractMessageId(snip.url, fallbackMessageId);
    setBusyUrl(snip.url);
    try {
      const res = await apiFetch(
        `${csharpApi}/api/transcriptions/${encodeURIComponent(messageId)}/review`,
        role,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            snippetUrl: snip.url,
            originalWord: snip.word,
            action,
            correctedWord: action === 'correct' ? correctedWord : null,
          }),
        }
      );
      const data: { message?: string } = await res.json();
      setResolvedUrls((prev) => ({ ...prev, [snip.url]: true }));
      onToast('success', data.message || (action === 'approve' ? 'המילה אושרה ונשמרה.' : 'התיקון נשמר במסד הנתונים.'));
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'שמירת פעולת הבקרה נכשלה.');
    } finally {
      setBusyUrl(null);
    }
  };

  return (
    <div className="snippets-grid">
      {snippets.map((snip) => {
        const value = drafts[snip.url] ?? snip.word;
        const isBusy = busyUrl === snip.url;
        const isDone = resolvedUrls[snip.url];
        return (
          <div className={`snippet-pill ${isDone ? 'resolved' : ''}`} key={snip.url}>
            <div className="snippet-head">
              <strong>{snip.word}</strong>
              {isDone && <span className="status-chip success">נשמר בשרת</span>}
            </div>
            <audio controls preload="none" src={`${csharpApi}${snip.url}`} className="snippet-audio" />
            <div className="snippet-actions">
              <input type="text" className="snippet-input" value={value} disabled={isBusy || isDone}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [snip.url]: e.target.value }))} />
              <button type="button" className="btn-sm btn-success" disabled={isBusy || isDone}
                onClick={() => void submitAction(snip, 'approve')}>אשר</button>
              <button type="button" className="btn-sm btn-accent" disabled={isBusy || isDone}
                onClick={() => void submitAction(snip, 'correct')}>תקן</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

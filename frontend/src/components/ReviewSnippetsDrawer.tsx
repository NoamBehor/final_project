import { useState } from 'react';
import { ReviewSnippet } from '../types/transcription';
import { ToastType } from '../types/ui';

interface ReviewSnippetsDrawerProps {
  snippets: ReviewSnippet[];
  csharpApi: string;
  onToast: (type: ToastType, text: string) => void;
}

export function ReviewSnippetsDrawer({ snippets, csharpApi, onToast }: ReviewSnippetsDrawerProps) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [resolved, setResolved] = useState<Record<string, string>>({});

  const markLocal = (url: string, value: string, actionLabel: string) => {
    const clean = value.trim();
    if (!clean) {
      onToast('warning', 'לא ניתן לשמור תיקון ריק.');
      return;
    }
    setResolved((prev) => ({ ...prev, [url]: clean }));
    onToast('warning', `המילה ${actionLabel} מקומית — נדרש חיבור Endpoint שמירה בשרת.`);
  };

  return (
    <div className="snippets-grid">
      {snippets.map((snip) => {
        const value = drafts[snip.url] ?? snip.word;
        const done = resolved[snip.url];
        return (
          <div className={`snippet-pill ${done ? 'resolved' : ''}`} key={snip.url}>
            <div className="snippet-head">
              <strong>{done || snip.word}</strong>
              {done && <span className="status-chip success">טופל מקומית</span>}
            </div>
            <audio controls src={`${csharpApi}${snip.url}`} className="snippet-audio" />
            <div className="snippet-actions">
              <input
                type="text"
                className="snippet-input"
                value={value}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [snip.url]: e.target.value }))}
              />
              <button type="button" className="btn-sm btn-success" onClick={() => markLocal(snip.url, snip.word, 'אושרה')}>
                אשר
              </button>
              <button type="button" className="btn-sm btn-accent" onClick={() => markLocal(snip.url, value, 'תוקנה')}>
                תקן
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

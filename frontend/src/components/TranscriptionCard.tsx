import { useState } from 'react';
import { GroupedTranscription } from '../types/transcription';

interface TranscriptionCardProps {
  group: GroupedTranscription;
  csharpApi: string;
  onDelete: (messageIds: string[]) => void;
}

export function TranscriptionCard({ group, csharpApi, onDelete }: TranscriptionCardProps) {
  const [isTextOpen, setIsTextOpen] = useState<boolean>(false);
  const [isSnippetsOpen, setIsSnippetsOpen] = useState<boolean>(false);

  const isLongText = group.originalText.length > 350 || group.correctedText.length > 350;

  return (
    <div className="item-card">
      <div className="item-meta">
        <span>
          <span className="tag">{group.frequency}</span> &nbsp; מזהה זרם: {group.groupKey}{' '}
          &nbsp;|&nbsp; מקטעים: {group.segmentCount}
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span>
            וקטור: {group.embeddingDim} ממדים | {new Date(group.createdAt).toLocaleString('he-IL')}
          </span>
          <button
            type="button"
            onClick={() => onDelete(group.messageIds)}
            title="מחק הקלטה שלמה"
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
        <div className="text-box" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <div className="text-box-title" style={{ padding: '10px 14px', borderBottom: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.03)', margin: 0, flexShrink: 0 }}>
            פלט Whisper גולמי (MS1)
          </div>
          <div style={{ padding: '12px 14px', maxHeight: isLongText && !isTextOpen ? 180 : 'none', overflowY: 'auto', overflowX: 'hidden', lineHeight: 1.65 }}>
            {group.originalText}
          </div>
        </div>

        <div className="text-box corrected" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <div className="text-box-title" style={{ padding: '10px 14px', borderBottom: '1px solid rgba(16,185,129,0.2)', background: 'rgba(16,185,129,0.08)', margin: 0, flexShrink: 0 }}>
            פלט מתוקן (MS2 — Stanza + מילון + AlephBERT)
          </div>
          <div style={{ padding: '12px 14px', maxHeight: isLongText && !isTextOpen ? 180 : 'none', overflowY: 'auto', overflowX: 'hidden', lineHeight: 1.65 }}>
            {group.correctedText}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
        {isLongText && (
          <button type="button" onClick={() => setIsTextOpen((v) => !v)} style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#93c5fd', border: '1px solid rgba(59, 130, 246, 0.45)', padding: '6px 12px', borderRadius: 8, cursor: 'pointer', fontWeight: 600 }}>
            {isTextOpen ? 'צמצם טקסט' : 'הצג את כל הטקסט'}
          </button>
        )}
        {group.reviewSnippets.length > 0 && (
          <button type="button" onClick={() => setIsSnippetsOpen((v) => !v)} style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#fcd34d', border: '1px solid rgba(245, 158, 11, 0.45)', padding: '6px 12px', borderRadius: 8, cursor: 'pointer', fontWeight: 600 }}>
            {isSnippetsOpen ? `הסתר מילים לבקרה (${group.reviewSnippets.length})` : `⚠️ הצג מילים לבקרה (${group.reviewSnippets.length})`}
          </button>
        )}
      </div>

      {group.reviewSnippets.length > 0 && isSnippetsOpen && (
        <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
          {group.reviewSnippets.map((snip) => (
            <div className="snippet-pill" key={snip.url}>
              <span>⚠️ <strong>{snip.word}</strong></span>
              <audio controls src={`${csharpApi}${snip.url}`} style={{ width: '100%' }} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
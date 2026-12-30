import { useState } from 'react';
import { GroupedTranscription } from '../types/transcription';
import { ToastType, UserRole } from '../types/ui';
import { ReviewSnippetsDrawer } from './ReviewSnippetsDrawer';

interface TranscriptionCardProps {
  group: GroupedTranscription;
  csharpApi: string;
  role: UserRole;
  onDelete: (messageIds: string[]) => void;
  onToast: (type: ToastType, text: string) => void;
  onRefresh: () => void;

}

export function TranscriptionCard({
  group,
  csharpApi,
  role,
  onDelete,
  onToast,
  onRefresh,
}: TranscriptionCardProps) {
  const [isTextOpen, setIsTextOpen] = useState(false);
  const [isSnippetsOpen, setIsSnippetsOpen] = useState(false);
  const [showPath, setShowPath] = useState(false);
  const isAdmin = role === 'Admin';
  const isLongText = group.originalText.length > 350 || group.correctedText.length > 350;
  const filePath = (group as GroupedTranscription & { filePath?: string }).filePath;

  const copyText = (text: string, label: string) => {
    if (!navigator.clipboard) return onToast('error', 'לוח ההעתקה אינו זמין בסביבה זו.');
    void navigator.clipboard.writeText(text).then(
      () => onToast('success', `${label} הועתק ללוח.`),
      () => onToast('error', 'ההעתקה נכשלה — הרשאת דפדפן חסומה.')
    );
  };

  return (
    <div className="item-card">
      <div className="item-meta">
        <div className="meta-group">
          <span className="tag">{group.frequency}</span>
          <span>מזהה: {group.groupKey}</span>
          <span>מקטעים: {group.segmentCount}</span>
        </div>
        <div className="meta-group">
          <span>וקטור: {group.embeddingDim} | {new Date(group.createdAt).toLocaleString('he-IL')}</span>
          <button type="button" className="btn-sm" onClick={() => copyText(group.correctedText, 'התמלול')}>העתק תמלול</button>
          {isAdmin && (
            <>
              <button type="button" className="btn-sm" onClick={() => setShowPath((v) => !v)}>
                {showPath ? 'הסתר נתיב' : 'נתיב קובץ'}
              </button>
              <button type="button" className="btn-sm btn-danger" onClick={() => onDelete(group.messageIds)}>מחק</button>
            </>
          )}
        </div>
      </div>

      {isAdmin && showPath && (
        <div className="path-box">
          <span className="path-text" dir="ltr">{filePath || 'השרת עדיין לא מחזיר filePath עבור רשומה זו.'}</span>
          {filePath && <button type="button" className="btn-sm btn-accent" onClick={() => copyText(filePath, 'הנתיב')}>העתק</button>}
        </div>
      )}

      <div className="diff-grid">
        <div className="text-box">
          <div className="text-box-title">פלט Whisper גולמי (MS1)</div>
          <div className={`text-box-body ${isLongText && !isTextOpen ? 'clamped' : ''}`}>{group.originalText}</div>
        </div>
        <div className="text-box corrected">
          <div className="text-box-title">פלט מתוקן (MS2 — Stanza + מילון + AlephBERT)</div>
          <div className={`text-box-body ${isLongText && !isTextOpen ? 'clamped' : ''}`}>{group.correctedText}</div>
        </div>
      </div>

      <div className="card-actions">
        {isLongText && (
          <button type="button" className="btn-sm btn-accent" onClick={() => setIsTextOpen((v) => !v)}>
            {isTextOpen ? 'צמצם טקסט' : 'הצג את כל הטקסט'}
          </button>
        )}
        {group.reviewSnippets.length > 0 && (isAdmin ? (
          <button type="button" className="btn-sm btn-warning" onClick={() => setIsSnippetsOpen((v) => !v)}>
            {isSnippetsOpen ? `הסתר בקרה (${group.reviewSnippets.length})` : `בקרה קולית (${group.reviewSnippets.length})`}
          </button>
        ) : (
          <span className="status-chip warning">{group.reviewSnippets.length} מילים לבקרה</span>
        ))}
      </div>

      {isAdmin && isSnippetsOpen && group.reviewSnippets.length > 0 && (
       <ReviewSnippetsDrawer
  snippets={group.reviewSnippets}
  fallbackMessageId={group.messageIds[0] || ''}
  csharpApi={csharpApi}
  role={role}
  onRefresh={onRefresh}
  onToast={onToast}
/>

      )}
    </div>
  );
}

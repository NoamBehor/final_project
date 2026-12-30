import { ChangeEvent, DragEvent, FormEvent, useRef, useState } from 'react';
import { ToastType, UserRole } from '../types/ui';
import { apiFetch } from '../utils/api';

interface UploadCardProps {
  pythonApi: string;
  role: UserRole;
  onToast: (type: ToastType, text: string) => void;
}
interface UploadResponse { file_name: string; file_path?: string; saved_path?: string; path?: string; }

const ALLOWED_EXT = ['.mp3', '.wav', '.m4a', '.ogg', '.flac', '.webm'];
const MAX_FILE_MB = 100;
const formatMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

export function UploadCard({ pythonApi, role, onToast }: UploadCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [sourceLabel, setSourceLabel] = useState('RECORDING-01');
  const [uploading, setUploading] = useState(false);
  const [lastUpload, setLastUpload] = useState<{ name: string; path: string } | null>(null);
  const [showPath, setShowPath] = useState(false);

  const resetFile = () => { setSelectedFile(null); if (inputRef.current) inputRef.current.value = ''; };

  const validateAndSet = (file: File | null) => {
    if (!file) return resetFile();
    const dot = file.name.lastIndexOf('.');
    const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
    if (!ALLOWED_EXT.includes(ext) && !file.type.startsWith('audio/')) {
      onToast('error', `פורמט לא נתמך (${ext || 'לא ידוע'}) — יש לבחור קובץ אודיו תקין.`);
      return resetFile();
    }
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      onToast('error', `הקובץ גדול מדי — הגודל המרבי הוא ${MAX_FILE_MB}MB.`);
      return resetFile();
    }
    setSelectedFile(file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => validateAndSet(e.target.files?.[0] || null);
  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    validateAndSet(e.dataTransfer.files?.[0] || null);
  };

  const handleUpload = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedFile) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('source_label', sourceLabel.trim() || 'UPLOAD');
      const res = await apiFetch(`${pythonApi}/api/upload-audio`, role, { method: 'POST', body: formData });
      const data: UploadResponse = await res.json();
      setLastUpload({ name: data.file_name, path: data.file_path || data.saved_path || data.path || '' });
      setShowPath(false);
      resetFile();
      onToast('success', `הקובץ "${data.file_name}" נשלח לתמלול ועיבוד.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'שגיאה בהעלאת הקובץ.');
    } finally {
      setUploading(false);
    }
  };

  const copyPath = () => {
    if (!lastUpload?.path || !navigator.clipboard) return onToast('error', 'לוח ההעתקה אינו זמין בסביבה זו.');
    void navigator.clipboard.writeText(lastUpload.path).then(
      () => onToast('success', 'הנתיב הועתק ללוח.'),
      () => onToast('error', 'ההעתקה נכשלה — הרשאת דפדפן חסומה.')
    );
  };

  return (
    <section className="card">
      <div className="section-head"><h2>העלאת הקלטה חדשה</h2></div>
      <div className="upload-layout">
        <form onSubmit={handleUpload} className="upload-form">
          <div className="form-group">
            <label>קובץ שמע <span dir="ltr">(.mp3, .wav, .m4a, .ogg, .flac, .webm)</span></label>
            <input ref={inputRef} type="file" accept="audio/*" onChange={handleFileChange} className="sr-only" />
            <div
              role="button" tabIndex={0}
              className={`dropzone ${dragging ? 'dragging' : ''} ${selectedFile ? 'has-file' : ''}`}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); } }}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
            >
              <div className="dropzone-icon" aria-hidden="true">{selectedFile ? '🎵' : '⬆️'}</div>
              {selectedFile ? (
                <div className="dropzone-file">
                  <strong dir="ltr">{selectedFile.name}</strong>
                  <span>{formatMb(selectedFile.size)}</span>
                  <button type="button" className="btn-sm btn-danger" onClick={(e) => { e.stopPropagation(); resetFile(); }}>הסר קובץ</button>
                </div>
              ) : (
                <div className="dropzone-text">
                  <strong>גרור קובץ שמע לכאן או לחץ לבחירה</strong>
                  <span>עד {MAX_FILE_MB}MB לקובץ</span>
                </div>
              )}
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="source-label">תגית מקור / תדר</label>
            <input id="source-label" type="text" value={sourceLabel} onChange={(e) => setSourceLabel(e.target.value)} placeholder="RECORDING-01" dir="ltr" />
          </div>
          <button className="btn-primary" type="submit" disabled={!selectedFile || uploading}>
            {uploading ? 'מעלה ומעביר לעיבוד...' : 'שלח לתמלול'}
          </button>
        </form>
        <aside className="upload-aside">
          <h3>מסלול עיבוד ההקלטה</h3>
          <ol className="pipeline-steps">
            <li><strong>MS1 (Whisper):</strong> פירוק מקטעים ותמלול גולמי</li>
            <li><strong>RabbitMQ:</strong> העברה אסינכרונית לתור העיבוד</li>
            <li><strong>MS2 (NLP):</strong> תיקון עם Stanza, מילון ו-AlephBERT</li>
            <li><strong>MS3 (Search):</strong> אינדוקס ב-BM25 + HNSW ושמירה ב-DB</li>
          </ol>
        </aside>
      </div>
      {lastUpload && (
        <div className="upload-result">
          <div className="meta-group">
            <span className="status-chip success">הועלה: {lastUpload.name}</span>
            <button type="button" className="btn-sm" onClick={() => setShowPath((v) => !v)}>{showPath ? 'הסתר נתיב' : 'הצג נתיב קובץ'}</button>
          </div>
          {showPath && (
            <div className="path-box">
              <span className="path-text" dir="ltr">{lastUpload.path || 'MS1 עדיין לא מחזיר file_path בתגובת ההעלאה.'}</span>
              {lastUpload.path && <button type="button" className="btn-sm btn-accent" onClick={copyPath}>העתק</button>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

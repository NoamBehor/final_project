import { FormEvent, useState } from 'react';

interface UploadCardProps {
  pythonApi: string;
}

export function UploadCard({ pythonApi }: UploadCardProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sourceLabel, setSourceLabel] = useState<string>('RECORDING-01');
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadStatus, setUploadStatus] = useState<string>('');

  const handleUpload = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedFile) return;

    setUploading(true);
    setUploadStatus('מעלה קובץ ומעביר לתמלול Whisper -> RabbitMQ -> Stanza & AlephBERT...');

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('source_label', sourceLabel || 'UPLOAD');

      const res = await fetch(`${pythonApi}/api/upload-audio`, {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) throw new Error('שגיאה בהעלאת הקובץ');
      const data: { file_name: string } = await res.json();
      setUploadStatus(
        `הקובץ "${data.file_name}" נכנס לצינור העיבוד! הרשומה תופיע למטה אוטומטית עם סיום התמלול.`
      );
      setSelectedFile(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'שגיאה לא ידועה';
      setUploadStatus(`שגיאה: ${message}`);
    } finally {
      setUploading(false);
    }
  };

  return (
    <section className="card">
      <h2>1. הזרמת קובץ אודיו לצינור העיבוד</h2>
      <form onSubmit={handleUpload}>
        <div className="form-group">
          <label>בחר קובץ שמע (.mp3, .wav, .m4a, .ogg)</label>
          <input
            type="file"
            accept="audio/*"
            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
          />
        </div>
        <div className="form-group">
          <label>תגית מקור / זיהוי הקלטה</label>
          <input
            type="text"
            value={sourceLabel}
            onChange={(e) => setSourceLabel(e.target.value)}
            placeholder="למשל: RECORDING-01"
          />
        </div>
        <button className="btn" type="submit" disabled={!selectedFile || uploading}>
          {uploading ? 'מעלה...' : 'שלח לתמלול ועיבוד'}
        </button>
      </form>
      {uploadStatus && <div className="alert">{uploadStatus}</div>}
    </section>
  );
}
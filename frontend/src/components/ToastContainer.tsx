import { ToastMessage } from '../types/ui';

interface Props {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}

const COLORS: Record<ToastMessage['type'], string> = {
  error: 'var(--danger)',
  success: 'var(--success)',
  warning: 'var(--warning)',
};

export function ToastContainer({ toasts, onDismiss }: Props) {
  if (toasts.length === 0) return null;

  return (
    <div style={{ position: 'fixed', bottom: 20, right: 20, display: 'flex', flexDirection: 'column', gap: 10, zIndex: 1000, maxWidth: 360 }}>
      {toasts.map((t) => (
        <div
          key={t.id}
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            background: 'var(--bg-card)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border)',
            borderRight: `4px solid ${COLORS[t.type]}`,
            borderRadius: 10,
            padding: '12px 16px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
            fontSize: 14,
          }}
        >
          <span>{t.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 16 }}
            aria-label="סגור"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

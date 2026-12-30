interface Props {
  code?: number | string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function ErrorView({ code = 403, message, actionLabel, onAction }: Props) {
  return (
    <div className="card" style={{ textAlign: 'center', padding: '48px 24px', maxWidth: 520, margin: '40px auto' }}>
      <div style={{ fontSize: 42, fontWeight: 700, color: 'var(--danger)', marginBottom: 8 }}>{code}</div>
      <p style={{ color: 'var(--text-primary)', fontSize: 16, marginBottom: 20 }}>{message}</p>
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className="btn-primary">
          {actionLabel}
        </button>
      )}
    </div>
  );
}

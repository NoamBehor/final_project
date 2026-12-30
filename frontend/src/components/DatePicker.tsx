import { useEffect, useRef, useState } from 'react';

interface DatePickerProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

const MONTHS_HE = [
  'ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני',
  'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר',
];
const DAYS_HE = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const formatDisplay = (iso: string) => {
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : '';
};

export function DatePicker({ value, onChange, placeholder = 'סינון לפי תאריך' }: DatePickerProps) {
  const today = new Date();
  const todayIso = toIso(today.getFullYear(), today.getMonth(), today.getDate());
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState({ year: today.getFullYear(), month: today.getMonth() });

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = () => {
    if (!open) {
      const [y, m] = value.split('-').map(Number);
      setView(y && m ? { year: y, month: m - 1 } : { year: today.getFullYear(), month: today.getMonth() });
    }
    setOpen((o) => !o);
  };

  const shiftMonth = (delta: number) =>
    setView((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });

  const firstDay = new Date(view.year, view.month, 1).getDay();
  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
  const daysInPrev = new Date(view.year, view.month, 0).getDate();
  const cells: { iso: string; day: number; outside: boolean }[] = [];

  for (let i = firstDay - 1; i >= 0; i--) {
    const d = daysInPrev - i;
    const prev = new Date(view.year, view.month - 1, d);
    cells.push({ iso: toIso(prev.getFullYear(), prev.getMonth(), d), day: d, outside: true });
  }
  for (let d = 1; d <= daysInMonth; d++) cells.push({ iso: toIso(view.year, view.month, d), day: d, outside: false });
  while (cells.length < 42) {
    const d = cells.length - (firstDay + daysInMonth) + 1;
    const next = new Date(view.year, view.month + 1, d);
    cells.push({ iso: toIso(next.getFullYear(), next.getMonth(), d), day: d, outside: true });
  }

  const pick = (iso: string) => { onChange(iso); setOpen(false); };

  return (
    <div className="dp-wrap" ref={ref}>
      <button type="button" className={`dp-trigger ${value ? 'has-value' : ''}`} onClick={toggle}>
        <span>{value ? formatDisplay(value) : placeholder}</span>
        <svg className="dp-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      </button>
      {open && (
        <div className="dp-popover" role="dialog" aria-label="בחירת תאריך">
          <div className="dp-header">
            <span className="dp-title">{MONTHS_HE[view.month]} {view.year}</span>
            <div className="dp-nav">
              <button type="button" className="dp-nav-btn" aria-label="חודש קודם" onClick={() => shiftMonth(-1)}>›</button>
              <button type="button" className="dp-nav-btn" aria-label="חודש הבא" onClick={() => shiftMonth(1)}>‹</button>
            </div>
          </div>
          <div className="dp-grid dp-weekdays">{DAYS_HE.map((d) => <span key={d}>{d}</span>)}</div>
          <div className="dp-grid">
            {cells.map((c) => (
              <button key={c.iso} type="button" onClick={() => pick(c.iso)}
                className={`dp-day ${c.outside ? 'outside' : ''} ${c.iso === todayIso ? 'today' : ''} ${c.iso === value ? 'selected' : ''}`}>
                {c.day}
              </button>
            ))}
          </div>
          <div className="dp-footer">
            <button type="button" className="dp-foot-btn" onClick={() => pick('')}>נקה</button>
            <button type="button" className="dp-foot-btn accent" onClick={() => pick(todayIso)}>היום</button>
          </div>
        </div>
      )}
    </div>
  );
}

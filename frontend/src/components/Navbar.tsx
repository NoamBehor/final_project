import { AppPage, ThemeMode, UserRole } from '../types/ui';

interface Props {
  page: AppPage;
  onNavigate: (page: AppPage) => void;
  role: UserRole;
  onToggleRole: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  pyOnline: boolean;
  csOnline: boolean;
}

export function Navbar({
  page, onNavigate, role, onToggleRole, theme, onToggleTheme, pyOnline, csOnline,
}: Props) {
  const isAdmin = role === 'Admin';

  const navItems: { id: AppPage; label: string; adminOnly?: boolean }[] = [
    { id: 'live', label: 'שידורים חיים' },
    { id: 'search', label: 'חיפוש וארכיון' },
    { id: 'upload', label: 'העלאת הקלטות', adminOnly: true },
  ];

  return (
    <header className="navbar">
      <div className="nav-brand">
        <span style={{ fontSize: 20 }}>🦇</span>
        <strong>העטלף</strong>
      </div>

      <nav className="nav-links">
        {navItems
          .filter((item) => !item.adminOnly || isAdmin)
          .map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`nav-btn ${page === item.id ? 'active' : ''}`}
            >
              {item.label}
            </button>
          ))}
      </nav>

      <div className="nav-actions">
        <span className="health-dot" title={`MS1 (8000): ${pyOnline ? 'מחובר' : 'מנותק'}`}>
          <span className={`dot ${pyOnline ? 'online' : 'offline'}`} /> MS1
        </span>
        <span className="health-dot" title={`MS3 (5050): ${csOnline ? 'מחובר' : 'מנותק'}`}>
          <span className={`dot ${csOnline ? 'online' : 'offline'}`} /> MS3
        </span>

        <button
          type="button"
          onClick={onToggleRole}
          className={`role-pill ${isAdmin ? 'admin' : 'viewer'}`}
          title="החלף מצב הרשאה"
        >
          {isAdmin ? 'מנהל (Admin)' : 'מאזין (Viewer)'}
        </button>

        <button type="button" onClick={onToggleTheme} className="icon-btn" title="החלף ערכת נושא">
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>
      </div>
    </header>
  );
}

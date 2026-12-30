import './App.css';
import { useEffect, useState, useCallback, useMemo } from 'react';
import { SearchHit, TranscriptionItem } from './types/transcription';
import { AppPage, ThemeMode, ToastMessage, ToastType, UserRole } from './types/ui';
import { groupTranscriptions } from './utils/groupTranscriptions';
import { apiFetch, CSHARP_API, PYTHON_API } from './utils/api';
import { Navbar } from './components/Navbar';
import { ToastContainer } from './components/ToastContainer';
import { ErrorView } from './components/ErrorView';
import { LiveFeedView } from './components/LiveFeedView';
import { UploadCard } from './components/UploadCard';
import { SearchCard } from './components/SearchCard';

export default function App() {
  const [page, setPage] = useState<AppPage>('live');
  const [role, setRole] = useState<UserRole>(() =>
    localStorage.getItem('bat_role') === 'Admin' ? 'Admin' : 'Viewer'
  );
  const [theme, setTheme] = useState<ThemeMode>(() =>
    localStorage.getItem('bat_theme') === 'light' ? 'light' : 'dark'
  );
  const [pyOnline, setPyOnline] = useState(false);
  const [csOnline, setCsOnline] = useState(false);
  const [transcriptions, setTranscriptions] = useState<TranscriptionItem[]>([]);
  const [searchResults, setSearchResults] = useState<SearchHit[] | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((type: ToastType, text: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('bat_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('bat_role', role);
  }, [role]);

  const fetchFeedAndHealth = useCallback(async () => {
    try {
      const resPy = await fetch(`${PYTHON_API}/api/health`);
      setPyOnline(resPy.ok);
    } catch {
      setPyOnline(false);
    }

    try {
      const resCs = await fetch(`${CSHARP_API}/api/transcriptions`);
      if (resCs.ok) {
        setCsOnline(true);
        setTranscriptions(await resCs.json());
      } else {
        setCsOnline(false);
      }
    } catch {
      setCsOnline(false);
    }
  }, []);

  useEffect(() => {
    void fetchFeedAndHealth();
    const timer = setInterval(() => void fetchFeedAndHealth(), 3000);
    return () => clearInterval(timer);
  }, [fetchFeedAndHealth]);

  const grouped = useMemo(() => groupTranscriptions(transcriptions), [transcriptions]);

  const frequencies = useMemo(
    () => Array.from(new Set(transcriptions.map((t) => t.frequency))).sort(),
    [transcriptions]
  );

  const handleDeleteGroup = async (messageIds: string[]) => {
    try {
      await Promise.all(
        messageIds.map((id) =>
          apiFetch(`${CSHARP_API}/api/transcriptions/${id}`, role, { method: 'DELETE' })
        )
      );
      const idSet = new Set(messageIds);
      setTranscriptions((prev) => prev.filter((item) => !idSet.has(item.messageId)));
      setSearchResults((prev) => (prev ? prev.filter((hit) => !idSet.has(hit.messageId)) : null));
      showToast('success', 'ההקלטה נמחקה בהצלחה.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'אירעה שגיאה במחיקת ההקלטה.');
    }
  };

  const handleDeleteAll = async () => {
    if (!window.confirm('למחוק את כל התמלולים?')) return;
    try {
      await apiFetch(`${CSHARP_API}/api/transcriptions`, role, { method: 'DELETE' });
      setTranscriptions([]);
      setSearchResults(null);
      showToast('success', 'כל התמלולים נמחקו.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'אירעה שגיאה במחיקת התמלולים.');
    }
  };

  return (
    <div className="container">
      <Navbar
        page={page}
        onNavigate={setPage}
        role={role}
        onToggleRole={() => setRole((r) => (r === 'Admin' ? 'Viewer' : 'Admin'))}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        pyOnline={pyOnline}
        csOnline={csOnline}
      />

      {page === 'live' &&
        (!csOnline && transcriptions.length === 0 ? (
          <ErrorView
            code="מנותק"
            message="אין חיבור לשרת החיפוש (5050) — ודא ש-MS1 ו-MS3 פועלים."
            actionLabel="נסה שוב"
            onAction={() => void fetchFeedAndHealth()}
          />
        ) : (
          <LiveFeedView
            groups={grouped}
            totalSegments={transcriptions.length}
            csharpApi={CSHARP_API}
            role={role}
            onDeleteGroup={handleDeleteGroup}
            onDeleteAll={handleDeleteAll}
            onToast={showToast}
            onRefresh={() => void fetchFeedAndHealth()}
          />
        ))}

      {page === 'search' && (
        <SearchCard
          pythonApi={PYTHON_API}
          csharpApi={CSHARP_API}
          role={role}
          frequencies={frequencies}
          searchResults={searchResults}
          onResultsChange={setSearchResults}
          onToast={showToast}
        />
      )}

      {page === 'upload' &&
        (role === 'Admin' ? (
          <UploadCard pythonApi={PYTHON_API} role={role} onToast={showToast} />
        ) : (
          <ErrorView
            code={403}
            message="אין לך הרשאת מנהל לגשת לעמוד העלאת הקלטות."
            actionLabel="חזור לשידורים חיים"
            onAction={() => setPage('live')}
          />
        ))}

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}

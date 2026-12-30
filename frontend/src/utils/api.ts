import { UserRole } from '../types/ui';

export const PYTHON_API = 'http://127.0.0.1:8000';
export const CSHARP_API = 'http://127.0.0.1:5050';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getErrorMessage(status: number, fallback?: string): string {
  switch (status) {
    case 400: return fallback || 'הנתונים שנשלחו לא תקינים — בדוק ונסה שוב.';
    case 403: return 'אין הרשאת מנהל לביצוע פעולה זו.';
    case 404: return 'הרשומה או הקובץ המבוקש לא נמצאו בשרת.';
    case 413: return 'הקובץ גדול מדי — נסה להעלות קובץ קטן יותר.';
    case 415: return 'פורמט קובץ לא נתמך — יש להעלות קובץ אודיו תקין.';
    default:
      if (status >= 500) return 'אירעה שגיאה בשרת — נסה שוב בעוד רגע.';
      return fallback || 'אירעה שגיאה לא צפויה.';
  }
}

export async function apiFetch(
  url: string,
  role: UserRole,
  options: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(options.headers);
  headers.set('X-User-Role', role);

  try {
    const res = await fetch(url, { ...options, headers });
    if (!res.ok) {
      let serverMsg: string | undefined;
      try {
        const body = await res.json();
        serverMsg = body?.error || body?.message;
      } catch {
        // התעלמות אם התגובה לא בפורמט JSON
      }
      throw new ApiError(res.status, getErrorMessage(res.status, serverMsg));
    }
    return res;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(0, 'אין חיבור לשרת — ודא ש-MS1 ו-SearchService פועלים.');
  }
}

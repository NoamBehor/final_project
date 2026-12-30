export type UserRole = 'Viewer' | 'Admin';
export type ThemeMode = 'dark' | 'light';
export type AppPage = 'live' | 'search' | 'upload';

export type ToastType = 'error' | 'success' | 'warning';

export interface ToastMessage {
  id: number;
  type: ToastType;
  text: string;
}

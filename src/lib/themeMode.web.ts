// Se lee al cargar la página (localStorage es síncrono); cambiar de tema recarga la app.
export type ThemeMode = 'auto' | 'light' | 'dark';

const KEY = 'theme';
export const canChooseTheme = true;

export function themeMode(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'auto';
  } catch {
    return 'auto';
  }
}

export const isDark =
  themeMode() === 'dark' ||
  (themeMode() === 'auto' && Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches));

export function setThemeMode(mode: ThemeMode) {
  try {
    window.localStorage.setItem(KEY, mode);
  } catch {
    return; // navegación privada: se mantiene el tema actual
  }
  window.location.reload();
}

export function paintPage(color: string) {
  document.documentElement.style.background = color;
  document.body.style.background = color;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}

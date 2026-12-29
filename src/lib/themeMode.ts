export type ThemeMode = 'auto' | 'light' | 'dark';

// En móvil se usa el tema claro; la elección de tema es de la versión web.
export const canChooseTheme = false;
export const themeMode = (): ThemeMode => 'light';
export const isDark = false;
export function setThemeMode(_mode: ThemeMode) {}
export function paintPage(_color: string) {}

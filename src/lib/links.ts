import { Platform } from 'react-native';

/** Dirección base de la web (sin parámetros), para correos y páginas estáticas. */
export const webUrl = () =>
  Platform.OS === 'web' ? window.location.href.split(/[?#]/)[0] : undefined;

export function openPrivacy() {
  if (Platform.OS === 'web') window.open(new URL('privacidad.html', webUrl()).href, '_blank', 'noopener');
}

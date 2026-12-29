import { Linking, Platform } from 'react-native';

/** Dirección base de la web (sin parámetros), para correos y páginas estáticas. */
export const webUrl = () =>
  Platform.OS === 'web' ? window.location.href.split(/[?#]/)[0] : undefined;

export function openPrivacy() {
  if (Platform.OS === 'web') window.open(new URL('privacidad.html', webUrl()).href, '_blank', 'noopener');
}

export const appUrl = () => webUrl() ?? 'https://kleitmangaldamez21-design.github.io/nks-bikers/';

/** En web debe llamarse directamente desde un toque, o el navegador bloquea la ventana. */
export function openExternal(url: string) {
  if (Platform.OS === 'web') window.open(url, '_blank', 'noopener');
  else Linking.openURL(url);
}

export const mapLink = (lat: number, lon: number) =>
  `https://maps.google.com/?q=${lat.toFixed(6)},${lon.toFixed(6)}`;

/** Abre WhatsApp con el texto listo; sin número, se elige el contacto allí. */
export const whatsappLink = (text: string, phone = '') =>
  `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;

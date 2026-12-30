import { isDark, paintPage } from './lib/themeMode';

const light = {
  bg: '#F7F6F3', card: '#FFFFFF', soft: '#EFEDE9', border: '#E7E4DE',
  text: '#17161A', muted: '#6B6870', ink: '#17161A', inkText: '#FFFFFF',
  primary: '#F2600C', danger: '#C42B1C', dangerSoft: '#FBE9E7', success: '#17804A',
};
const dark: typeof light = {
  bg: '#101013', card: '#19191E', soft: '#24242A', border: '#2C2C33',
  text: '#F4F3F0', muted: '#A19EA8', ink: '#F4F3F0', inkText: '#17161A',
  primary: '#FF7A2B', danger: '#FF7B6E', dangerSoft: '#3A1E1C', success: '#4CCB7A',
};

export const colors = isDark ? dark : light;
export const space = { s: 8, m: 16, l: 24 };

const styles = 'https://tiles.openfreemap.org/styles/';
/** Mapa claro: también es el respaldo si el oscuro no carga. */
export const MAP_STYLE_LIGHT = process.env.EXPO_PUBLIC_MAP_STYLE_URL || `${styles}positron`;
export const MAP_STYLE = isDark ? `${styles}dark` : MAP_STYLE_LIGHT;

paintPage(colors.bg);

/** Estado de advertencia (siempre acompañado de icono y texto). */
export const WARNING_COLOR = isDark ? '#F2B233' : '#B26A00';

/** Color de los marcadores de salida y llegada. */
export const START_COLOR = '#17804A';
export const END_COLOR = '#C42B1C';

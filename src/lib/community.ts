import { haversine, simplify, TrackPoint } from './geo';

type Point = [number, number]; // [lon, lat]

export const PLACE_KINDS = {
  food: { label: 'Restaurante', icon: '🍽️', color: '#4CCB7A' },
  fuel: { label: 'Gasolinera', icon: '⛽', color: '#2E9BFF' },
  viewpoint: { label: 'Mirador', icon: '🏞️', color: '#F2600C' },
  workshop: { label: 'Taller', icon: '🔧', color: '#B36BFF' },
  lodging: { label: 'Hospedaje', icon: '🛏️', color: '#E0568B' },
  tourism: { label: 'Turismo', icon: '📸', color: '#14A8A0' },
  rest: { label: 'Descanso', icon: '☕', color: '#A9744F' },
  other: { label: 'Otro', icon: '📍', color: '#8A8791' },
} as const;
export type PlaceKind = keyof typeof PLACE_KINDS;

/** Metros que se ocultan al inicio y al final de una ruta compartida, para no revelar dónde vives. */
export const HIDDEN_M = 400;
const MIN_SHARED_M = 1000;

const meters = (a: Point, b: Point) =>
  haversine([a[1], a[0], 0, 0, 0] as TrackPoint, [b[1], b[0], 0, 0, 0] as TrackPoint);

export const lineLength = (line: Point[]) => line.slice(1).reduce((sum, p, i) => sum + meters(line[i], p), 0);

/** Copia publicable de una ruta: sin los extremos y simplificada. Null si queda demasiado corta. */
export function shareable(line: Point[]): Point[] | null {
  if (line.length < 2) return null;
  const first = line[0];
  const last = line[line.length - 1];
  let from = 0;
  while (from < line.length && meters(first, line[from]) < HIDDEN_M) from++;
  let to = line.length;
  while (to > from && meters(last, line[to - 1]) < HIDDEN_M) to--;
  const cut = line.slice(from, to);
  return cut.length >= 2 && lineLength(cut) >= MIN_SHARED_M ? simplify(cut, 600) : null;
}

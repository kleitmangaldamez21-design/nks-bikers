/** Punto GPS: [latitud, longitud, epoch ms, velocidad m/s o -1, precisión m] */
export type TrackPoint = [number, number, number, number, number];

export type RideStats = { distance_m: number; moving_s: number; max_speed_kmh: number };

const MAX_ACCURACY_M = 50;
const MAX_PLAUSIBLE_MPS = 70; // ~250 km/h: por encima se considera salto del GPS
const MOVING_MPS = 1.5;
const MAX_GAP_S = 60;

export function haversine(a: TrackPoint, b: TrackPoint): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Descarta lecturas imprecisas, fuera de orden o con saltos imposibles. */
export function cleanTrack(points: TrackPoint[]): TrackPoint[] {
  const out: TrackPoint[] = [];
  for (const p of [...points].sort((a, b) => a[2] - b[2])) {
    if (p[4] > MAX_ACCURACY_M) continue;
    const prev = out[out.length - 1];
    if (prev) {
      const dt = (p[2] - prev[2]) / 1000;
      if (dt <= 0 || haversine(prev, p) / dt > MAX_PLAUSIBLE_MPS) continue;
    }
    out.push(p);
  }
  return out;
}

export function rideStats(points: TrackPoint[]): RideStats {
  const track = cleanTrack(points);
  let distance = 0;
  let moving = 0;
  let max = 0;
  for (let i = 1; i < track.length; i++) {
    const prev = track[i - 1];
    const p = track[i];
    const d = haversine(prev, p);
    const dt = (p[2] - prev[2]) / 1000;
    if (dt <= MAX_GAP_S && d / dt >= MOVING_MPS) {
      distance += d;
      moving += dt;
    } else if (dt > MAX_GAP_S) {
      distance += d; // hueco sin señal: cuenta la distancia en línea recta, no el tiempo
    }
    if (p[3] >= 0 && p[3] <= MAX_PLAUSIBLE_MPS) max = Math.max(max, p[3]);
  }
  return { distance_m: distance, moving_s: moving, max_speed_kmh: max * 3.6 };
}

export const formatKm = (m: number) => `${(m / 1000).toFixed(1)} km`;

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds / 60));
  const h = Math.floor(total / 60);
  return h ? `${h} h ${total % 60} min` : `${total} min`;
}

/** Límites [oeste, sur, este, norte] para encuadrar una línea [lon, lat]. */
export function bounds(line: [number, number][]): [number, number, number, number] {
  let [w, s, e, n] = [180, 90, -180, -90];
  for (const [lon, lat] of line) {
    w = Math.min(w, lon); e = Math.max(e, lon);
    s = Math.min(s, lat); n = Math.max(n, lat);
  }
  return [w, s, e, n];
}

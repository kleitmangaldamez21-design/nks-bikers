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

/** Pausas del recorrido: [inicio, fin] en epoch ms. */
export type Pause = [number, number];

export function rideStats(points: TrackPoint[], pauses: Pause[] = []): RideStats {
  const track = cleanTrack(points);
  let distance = 0;
  let moving = 0;
  let max = 0;
  for (let i = 1; i < track.length; i++) {
    const prev = track[i - 1];
    const p = track[i];
    if (pauses.some(([from]) => from >= prev[2] && from < p[2])) continue; // el tramo en pausa no cuenta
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

/** Distancia en metros de un punto [lon, lat] a una línea, y metros que faltan hasta el final. */
export function alongLine(point: [number, number], line: [number, number][]): { off_m: number; left_m: number } {
  const k = 111320;
  const cos = Math.cos((point[1] * Math.PI) / 180);
  const xy = line.map(([lon, lat]) => [(lon - point[0]) * k * cos, (lat - point[1]) * k]);
  let off = Infinity;
  let left = 0;
  let tail = 0; // longitud desde el final del segmento actual hasta el destino
  for (let i = xy.length - 1; i > 0; i--) {
    const [ax, ay] = xy[i - 1];
    const [bx, by] = xy[i];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (len * len))) : 0;
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < off) { off = d; left = tail + (1 - t) * len; }
    tail += len;
  }
  return { off_m: off, left_m: left };
}

/** "ahora", "hace 5 min", "hace 2 h" */
export function ago(iso: string, now = Date.now()): string {
  const min = Math.floor((now - Date.parse(iso)) / 60000);
  if (min < 1) return 'ahora';
  return min < 60 ? `hace ${min} min` : `hace ${Math.floor(min / 60)} h`;
}

const RECENT_MS = 5 * 60 * 1000;

/**
 * Segundos que faltan según la velocidad de los últimos 5 minutos en movimiento.
 * Con menos de un minuto de datos usa la velocidad estimada al planear la ruta.
 */
export function etaSeconds(points: TrackPoint[], leftM: number, plannedMps: number, pauses: Pause[] = []) {
  const last = points[points.length - 1];
  const recent = last ? rideStats(points.filter((p) => p[2] >= last[2] - RECENT_MS), pauses) : null;
  const live = !!recent && recent.moving_s >= 60;
  const mps = live ? recent.distance_m / recent.moving_s : plannedMps;
  return { seconds: mps > 0 ? leftM / mps : 0, live };
}

/** Reduce una línea [lon, lat] sin desviarse de su forma (Douglas-Peucker). */
export function simplify(line: [number, number][], max: number): [number, number][] {
  if (line.length <= max) return line;
  for (let tolerance = 5; ; tolerance *= 2) {
    const keep = new Set([0, line.length - 1]);
    const stack: [number, number][] = [[0, line.length - 1]];
    while (stack.length) {
      const [a, b] = stack.pop()!;
      let far = 0;
      let index = -1;
      for (let i = a + 1; i < b; i++) {
        const d = alongLine(line[i], [line[a], line[b]]).off_m;
        if (d > far) { far = d; index = i; }
      }
      if (far > tolerance) { keep.add(index); stack.push([a, index], [index, b]); }
    }
    if (keep.size <= max) return [...keep].sort((x, y) => x - y).map((i) => line[i]);
  }
}

/** Fecha y hora locales como las pide el selector: AAAA-MM-DDTHH:MM. */
export function localDateTime(iso: string): string {
  const d = new Date(iso);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}

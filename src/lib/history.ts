// Análisis del historial: paradas, reproducción y rutas frecuentes.
import { haversine, TrackPoint } from './geo';

export type Stop = { lat: number; lon: number; from: number; seconds: number };

const STOP_RADIUS_M = 40;

/** Lugares donde el recorrido se quedó al menos `minSeconds` sin alejarse. */
export function stops(track: TrackPoint[], minSeconds = 120): Stop[] {
  const out: Stop[] = [];
  let i = 0;
  while (i < track.length - 1) {
    let j = i + 1;
    while (j < track.length && haversine(track[i], track[j]) <= STOP_RADIUS_M) j++;
    const seconds = (track[j - 1][2] - track[i][2]) / 1000;
    if (seconds >= minSeconds) {
      out.push({ lat: track[i][0], lon: track[i][1], from: track[i][2], seconds });
      i = j;
    } else i++;
  }
  return out;
}

/** Punto donde iba en un momento dado (epoch ms). */
export function pointAt(track: TrackPoint[], time: number): TrackPoint {
  let lo = 0;
  let hi = track.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (track[mid][2] <= time) lo = mid; else hi = mid - 1;
  }
  return track[lo];
}

export type Ends = { start: [number, number]; end: [number, number]; distance_m: number };

const near = (a: [number, number], b: [number, number]) =>
  haversine([a[0], a[1], 0, 0, 0], [b[0], b[1], 0, 0, 0]) <= 500;

/** Recorridos repetidos: misma salida y llegada (a menos de 500 m). Coordenadas [lat, lon]. */
export function frequentRoutes<T extends Ends>(rides: T[], top = 3): { sample: T; times: number }[] {
  const groups: { sample: T; times: number }[] = [];
  for (const r of rides) {
    const same = groups.find((g) => near(g.sample.start, r.start) && near(g.sample.end, r.end)
      && Math.abs(g.sample.distance_m - r.distance_m) <= 0.25 * g.sample.distance_m);
    if (same) same.times++; else groups.push({ sample: r, times: 1 });
  }
  return groups.filter((g) => g.times > 1).sort((a, b) => b.times - a.times).slice(0, top);
}

/** Puntos de una línea [lon, lat] cada `everyM` metros, para sugerir paradas. */
export function pointsEvery(line: [number, number][], everyM: number): { km: number; lngLat: [number, number] }[] {
  const out: { km: number; lngLat: [number, number] }[] = [];
  if (everyM <= 0) return out;
  let done = 0;
  for (let i = 1; i < line.length && out.length < 20; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const length = haversine([a[1], a[0], 0, 0, 0], [b[1], b[0], 0, 0, 0]);
    while (length > 0 && done + length >= everyM * (out.length + 1) && out.length < 20) {
      const t = (everyM * (out.length + 1) - done) / length;
      out.push({ km: Math.round((everyM * (out.length + 1)) / 1000), lngLat: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] });
    }
    done += length;
  }
  return out;
}

// Repetición de la rodada: dónde iba cada quien y cuándo se separaron.
import { GroupRider, separated } from './group';

export type TrackPointG = [number, number, number]; // lat, lon, epoch ms
export type RiderTrack = { user_id: string; name: string; points: TrackPointG[] };

const STALE_MS = 120_000;

/** Posición en un momento dado; null si aún no empezaba o llevaba más de 2 minutos sin señal. */
export function positionAt(points: TrackPointG[], time: number): TrackPointG | null {
  if (!points.length || time < points[0][2]) return null;
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (points[mid][2] <= time) lo = mid; else hi = mid - 1;
  }
  return time - points[lo][2] > STALE_MS ? null : points[lo];
}

export function timeRange(tracks: RiderTrack[]): [number, number] | null {
  const ends = tracks.filter((t) => t.points.length).flatMap((t) => [t.points[0][2], t.points[t.points.length - 1][2]]);
  return ends.length ? [Math.min(...ends), Math.max(...ends)] : null;
}

export type Split = { user_id: string; name: string; from: number; to: number };

/** Momentos en que alguien quedó a más de `gapM` del grupo durante un minuto o más. */
export function splits(tracks: RiderTrack[], leaderId: string | null, gapM = 1000, stepMs = 30_000): Split[] {
  const range = timeRange(tracks);
  if (!range) return [];
  const open = new Map<string, Split>();
  const out: Split[] = [];
  const close = (s: Split) => { if (s.to - s.from >= 60_000) out.push(s); open.delete(s.user_id); };
  for (let time = range[0]; time <= range[1]; time += stepMs) {
    const riders: GroupRider[] = [];
    for (const t of tracks) {
      const at = positionAt(t.points, time);
      if (at) riders.push({ user_id: t.user_id, name: t.name, bike: '', status: 'ok', lat: at[0], lon: at[1], speed_kmh: 0, battery: null, age_s: 0, still_s: 0 });
    }
    const away = separated(riders, gapM, 120, leaderId);
    for (const s of [...open.values()]) if (!away.has(s.user_id)) close(s);
    for (const id of away) {
      const s = open.get(id);
      if (s) s.to = time;
      else open.set(id, { user_id: id, name: tracks.find((t) => t.user_id === id)!.name, from: time, to: time });
    }
  }
  for (const s of [...open.values()]) close(s);
  return out.sort((a, b) => a.from - b.from);
}

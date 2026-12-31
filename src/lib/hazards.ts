// Qué reportes de carretera le importan a quien va rodando.
import { alongLine, haversine, TrackPoint } from './geo';

export const KINDS = {
  pothole: { label: 'Bache', icon: '🕳️' },
  accident: { label: 'Accidente', icon: '💥' },
  closure: { label: 'Vía cerrada', icon: '⛔' },
  obstacle: { label: 'Derrumbe u obstáculo', icon: '🪨' },
  flood: { label: 'Inundación', icon: '🌊' },
} as const;
export type Kind = keyof typeof KINDS;

export type Report = {
  id: string; kind: Kind; lat: number; lon: number; note: string;
  age_s: number; confirmations: number; mine: boolean; my_vote: boolean | null;
};
export type Hazard = Report & { distance_m: number | null };

const gap = (a: [number, number], r: Report) => haversine([a[1], a[0], 0, 0, 0] as TrackPoint, [r.lat, r.lon, 0, 0, 0] as TrackPoint);

/**
 * Con ruta: los que están sobre ella y, si hay posición sobre la ruta, solo los que faltan por pasar.
 * Sin ruta: los que quedan a menos de `radiusM`. Ordenados del más cercano al más lejano.
 */
export function relevant(reports: Report[], me: [number, number] | null, route: [number, number][] | null, radiusM = 1000): Hazard[] {
  const nearby = () => (me ? reports.map((r) => ({ ...r, distance_m: gap(me, r) })).filter((r) => r.distance_m <= radiusM) : []);
  let out: Hazard[];
  if (route && route.length > 1) {
    const mine = me ? alongLine(me, route) : null;
    const onRoute = mine !== null && mine.off_m <= 150;
    out = reports.flatMap((r) => {
      const at = alongLine([r.lon, r.lat], route);
      if (at.off_m > 80 || (onRoute && at.left_m > mine!.left_m + 30)) return [];
      return [{ ...r, distance_m: onRoute ? Math.max(0, mine!.left_m - at.left_m) : me ? gap(me, r) : null }];
    });
    if (mine && !onRoute) out = nearby(); // fuera de la ruta importa lo que haya alrededor
  } else out = nearby();
  return out.sort((a, b) => (a.distance_m ?? 0) - (b.distance_m ?? 0));
}

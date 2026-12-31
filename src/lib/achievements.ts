// Retos del mes y logros, calculados de recorridos reales.
// A propósito no hay premios por velocidad ni por rodar sin descanso.
import { haversine, TrackPoint } from './geo';
import { RideLike, startOfMonth, totals } from './stats';

export type Goal = { id: string; title: string; icon: string; value: number; target: number; unit: 'km' | '' };

const days = (rides: RideLike[]) => new Set(rides.map((r) => new Date(r.started_at).toDateString())).size;
const goal = (id: string, icon: string, title: string, value: number, target: number, unit: Goal['unit'] = ''): Goal =>
  ({ id, icon, title, value: Math.min(value, target), target, unit });

export const MONTH_TARGETS = [100, 250, 500] as const;

export function monthChallenges(rides: RideLike[], now: Date, kmTarget: number): Goal[] {
  const from = startOfMonth(now);
  const month = rides.filter((r) => Date.parse(r.started_at) >= from.getTime());
  const t = totals(month, from);
  return [
    goal('month-km', '🛣️', `Rodar ${kmTarget} km este mes`, t.distance_m / 1000, kmTarget, 'km'),
    goal('month-days', '📅', 'Salir 4 días distintos', days(month), 4),
    goal('month-long', '🧭', 'Un recorrido de 50 km o más', t.longest_m / 1000, 50, 'km'),
  ];
}

export function achievements(rides: RideLike[], routesDone: number): Goal[] {
  const t = totals(rides, new Date(0));
  const km = t.distance_m / 1000;
  const longest = t.longest_m / 1000;
  return [
    goal('first', '🏁', 'Primer recorrido', t.count, 1),
    goal('km-100', '🥉', '100 km en total', km, 100, 'km'),
    goal('km-500', '🥈', '500 km en total', km, 500, 'km'),
    goal('km-1000', '🥇', '1,000 km en total', km, 1000, 'km'),
    goal('km-5000', '🏆', '5,000 km en total', km, 5000, 'km'),
    goal('long-50', '⛰️', 'Recorrido de 50 km', longest, 50, 'km'),
    goal('long-100', '🏔️', 'Recorrido de 100 km', longest, 100, 'km'),
    goal('rides-10', '🔥', '10 recorridos', t.count, 10),
    goal('rides-50', '🦅', '50 recorridos', t.count, 50),
    goal('days-30', '🗓️', '30 días sobre la moto', days(rides), 30),
    goal('route-1', '🗺️', 'Primera ruta completada', routesDone, 1),
    goal('route-5', '🧩', '5 rutas completadas', routesDone, 5),
  ];
}

export const reached = (g: Goal) => g.value >= g.target;

/** ¿El recorrido pasó por (casi) toda la ruta guardada? Al menos el 90 %, con salida y llegada. */
export function completedRoute(track: TrackPoint[], route: [number, number][]): boolean {
  if (track.length < 2 || route.length < 2) return false;
  const samples = 40;
  const at = (i: number): [number, number] => {
    const pos = (i / samples) * (route.length - 1);
    const a = route[Math.floor(pos)];
    const b = route[Math.ceil(pos)];
    const part = pos - Math.floor(pos);
    return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
  };
  const near = ([lon, lat]: [number, number]) =>
    track.some((p) => haversine(p, [lat, lon, 0, 0, 0] as TrackPoint) <= 200);
  if (!near(at(0)) || !near(at(samples))) return false;
  let hits = 0;
  for (let i = 0; i <= samples; i++) if (near(at(i))) hits++;
  return hits / (samples + 1) >= 0.9;
}

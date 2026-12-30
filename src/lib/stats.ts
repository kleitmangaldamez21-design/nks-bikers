// Totales a partir de los recorridos guardados. Los días se cuentan en hora local.
export type RideLike = {
  started_at: string; ended_at: string; distance_m: number; moving_s: number; max_speed_kmh: number;
};

export type Totals = {
  count: number; distance_m: number; moving_s: number; stopped_s: number;
  max_speed_kmh: number; avg_speed_kmh: number; longest_m: number;
};

/** Recorridos que empezaron en [from, to). */
export function totals(rides: RideLike[], from: Date, to = new Date(8.64e15)): Totals {
  const t: Totals = { count: 0, distance_m: 0, moving_s: 0, stopped_s: 0, max_speed_kmh: 0, avg_speed_kmh: 0, longest_m: 0 };
  for (const r of rides) {
    const start = Date.parse(r.started_at);
    if (start < from.getTime() || start >= to.getTime()) continue;
    t.count += 1;
    t.distance_m += r.distance_m;
    t.moving_s += r.moving_s;
    t.stopped_s += Math.max(0, (Date.parse(r.ended_at) - start) / 1000 - r.moving_s);
    t.max_speed_kmh = Math.max(t.max_speed_kmh, r.max_speed_kmh);
    t.longest_m = Math.max(t.longest_m, r.distance_m);
  }
  if (t.moving_s > 0) t.avg_speed_kmh = (t.distance_m / t.moving_s) * 3.6;
  return t;
}

export const startOfDay = (now: Date, daysAgo = 0) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);

export const startOfMonth = (now: Date, monthsAgo = 0) =>
  new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);

/** Distancia de cada uno de los últimos `days` días, del más antiguo a hoy. */
export const dailyDistance = (rides: RideLike[], now: Date, days = 7) =>
  Array.from({ length: days }, (_, i) => {
    const date = startOfDay(now, days - 1 - i);
    return { date, distance_m: totals(rides, date, startOfDay(now, days - 2 - i)).distance_m };
  });

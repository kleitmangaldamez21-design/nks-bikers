import AsyncStorage from '@react-native-async-storage/async-storage';
import { completedRoute } from '../lib/achievements';
import { getRide, listRides, RideSummary } from './rides';
import { listRoutes } from './routes';
import { supabase } from '../lib/supabase';

/** Todos los recorridos (el historial muestra solo los 100 últimos; aquí cuentan todos). */
export async function allRides(userId: string): Promise<{ rides: RideSummary[]; offline: boolean }> {
  const recent = await listRides(userId);
  const byId = new Map(recent.rides.map((r) => [r.id, r]));
  let offline = recent.offline;
  if (recent.rides.filter((r) => !r.pending).length >= 100) {
    for (let from = 100; ; from += 500) {
      const { data, error } = await supabase.from('rides')
        .select('id, started_at, ended_at, distance_m, moving_s, max_speed_kmh')
        .order('started_at', { ascending: false }).range(from, from + 499);
      if (error) { offline = true; break; }
      (data as RideSummary[]).forEach((r) => byId.set(r.id, r));
      if (data.length < 500) break;
    }
  }
  return { rides: [...byId.values()], offline };
}

type Memory = { done: string[]; checked: Record<string, string> };

/**
 * Cuántas rutas guardadas has completado. Cada recorrido se compara una sola vez
 * (hasta 15 por visita) y el resultado queda guardado en este dispositivo.
 */
export async function completedRoutes(userId: string, rides: RideSummary[]): Promise<number> {
  const key = `routes-done:${userId}`;
  const memory: Memory = JSON.parse((await AsyncStorage.getItem(key)) ?? '{"done":[],"checked":{}}');
  const routes = await listRoutes().catch(() => []);
  const done = new Set(memory.done);
  let downloads = 15;
  for (const ride of rides) {
    // Solo las rutas pendientes a las que este recorrido alcanza por distancia.
    const open = routes.filter((r) => !done.has(r.id) && ride.distance_m >= r.distance_m * 0.85);
    const signature = open.map((r) => r.id).sort().join();
    if (!open.length || memory.checked[ride.id] === signature || downloads === 0) continue;
    downloads--;
    try {
      const { track } = await getRide(userId, ride.id);
      open.filter((r) => completedRoute(track, r.geometry)).forEach((r) => done.add(r.id));
      memory.checked[ride.id] = signature;
    } catch { /* sin red: se revisa en la próxima visita */ }
  }
  memory.done = [...done];
  await AsyncStorage.setItem(key, JSON.stringify(memory));
  return done.size;
}

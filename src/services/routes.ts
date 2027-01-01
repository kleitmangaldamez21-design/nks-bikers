import { supabase } from '../lib/supabase';

export type LngLat = [number, number];
export type PlannedRoute = { coordinates: LngLat[]; distance_m: number; duration_s: number };
export type SavedRoute = {
  id: string; name: string; distance_m: number; duration_s: number; geometry: LngLat[]; favorite?: boolean;
};

export async function calculateRoute(points: LngLat[]): Promise<PlannedRoute> {
  const { data, error } = await supabase.functions.invoke('route', { body: { points } });
  if (error || !data?.coordinates) {
    throw new Error('No se pudo calcular la ruta. Revisa tu conexión o prueba otros puntos.');
  }
  return data as PlannedRoute;
}

export async function saveRoute(name: string, route: PlannedRoute): Promise<void> {
  const { error } = await supabase.from('routes').insert({
    name, geometry: route.coordinates, distance_m: route.distance_m, duration_s: route.duration_s,
  });
  if (error) throw new Error('No se pudo guardar la ruta.');
}

export async function listRoutes(): Promise<SavedRoute[]> {
  const { data, error } = await supabase
    .from('routes').select('*')
    .order('created_at', { ascending: false }).limit(50);
  if (error) throw new Error('No se pudieron cargar tus rutas.');
  return data as SavedRoute[];
}

export async function favoriteRoute(id: string, favorite: boolean): Promise<void> {
  const { error } = await supabase.from('routes').update({ favorite }).eq('id', id);
  if (error) throw new Error('No se pudo marcar. Falta ejecutar el script 0012 en Supabase o no hay conexión.');
}

export async function deleteRoute(id: string): Promise<void> {
  const { error } = await supabase.from('routes').delete().eq('id', id);
  if (error) throw new Error('No se pudo eliminar la ruta.');
}

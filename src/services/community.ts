// Clasificación voluntaria del club, rutas compartidas y lugares recomendados.
import { lineLength, PlaceKind, shareable } from '../lib/community';
import { supabase } from '../lib/supabase';
import type { LngLat, SavedRoute } from './routes';

export type Ranking = {
  joined: boolean; participants: number;
  rows: { name: string; me: boolean; distance_m: number; rides: number }[];
};
export type Scores = { scenery: number; road: number; difficulty: number };
export type ExtraScores = { safety: number | null; services: number | null; overall: number | null };
export type SharedRoute = Partial<ExtraScores> & {
  my_extra?: ExtraScores | null; extended?: boolean; // false: falta la migración 0015
  id: string; name: string; distance_m: number; duration_s: number; author: string; mine: boolean;
  ratings: number; scenery: number | null; road: number | null; difficulty: number | null; my_rating: Scores | null;
};
export type Place = {
  id: string; kind: PlaceKind; name: string; note: string; lat: number; lon: number;
  author: string; mine: boolean; likes: number; liked: boolean;
};

async function call<T>(fn: string, args: Record<string, unknown>, message: string): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(message);
  return data as T;
}

/** Null si no perteneces a un club. */
export const getRanking = (since: Date) =>
  call<Ranking | null>('club_ranking', { since: since.toISOString() }, 'No se pudo cargar la clasificación.');

export const setRanking = (joined: boolean) =>
  call<void>('set_ranking', { joined }, 'No se pudo cambiar tu participación.');

export async function publishRoute(route: SavedRoute): Promise<void> {
  const line = shareable(route.geometry);
  if (!line) throw new Error('La ruta es muy corta para compartirla: se ocultan 400 m al inicio y al final.');
  const distance = lineLength(line);
  await call('publish_route', {
    source: route.id, name: route.name, geometry: line, distance_m: distance,
    duration_s: route.distance_m ? (route.duration_s * distance) / route.distance_m : 0,
  }, 'No se pudo publicar la ruta.');
}

export async function listShared(): Promise<SharedRoute[]> {
  const [routes, extra] = await Promise.all([
    call<SharedRoute[]>('shared_routes_list', {}, 'No se pudieron cargar las rutas.'),
    supabase.rpc('shared_routes_scores'),
  ]);
  if (extra.error || !Array.isArray(extra.data)) return routes;
  const byRoute = new Map((extra.data as (ExtraScores & { route_id: string; my_extra: ExtraScores | null })[]).map((x) => [x.route_id, x]));
  return routes.map((r) => ({ ...r, ...byRoute.get(r.id), extended: true }));
}

export const sharedLine = (route: string) =>
  call<LngLat[] | null>('shared_route_line', { route }, 'No se pudo cargar el recorrido.');

export async function rateRoute(route: string, scores: Scores, extra?: ExtraScores) {
  await call<void>('rate_route', { route, ...scores }, 'No se pudo guardar tu calificación.');
  if (extra) await call<void>('rate_route_more', { route, ...extra }, 'Se guardó la calificación, pero no los puntos adicionales.');
}

export const deleteShared = (route: string) =>
  call<void>('delete_shared_route', { route }, 'No se pudo quitar la ruta.');

export const listPlaces = (near: LngLat | null) =>
  // Para ordenar basta una ubicación aproximada (cerca de 1 km).
  call<Place[]>('places_list', {
    near_lat: near ? Math.round(near[1] * 100) / 100 : null, near_lon: near ? Math.round(near[0] * 100) / 100 : null,
  }, 'No se pudieron cargar los lugares.');

export async function addPlace(kind: PlaceKind, name: string, note: string, [lon, lat]: LngLat) {
  const { error } = await supabase.rpc('add_place', { kind, name, note, lat, lon });
  if (error) {
    throw new Error(error.message.includes('places_kind_check')
      ? 'Este tipo de lugar aún no está disponible.' : 'No se pudo guardar. El máximo es 10 lugares al día.');
  }
}

export const likePlace = (place: string, liked: boolean) =>
  call<void>('like_place', { place, liked }, 'No se pudo guardar tu recomendación.');

export const deletePlace = (place: string) => call<void>('delete_place', { place }, 'No se pudo borrar el lugar.');

export const flagContent = (kind: 'route' | 'place', target: string) =>
  call<void>('flag_content', { kind, target }, 'No se pudo enviar la denuncia.');

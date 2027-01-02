// Pasaporte de Rutas: trazado por carretera (guardado en el dispositivo), sellos y fotos de evidencia.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { completedRoute } from '../lib/achievements';
import { supabase } from '../lib/supabase';
import { TourRoute } from '../lib/tour';
import { allRides } from './achievements';
import { getRide, RideSummary } from './rides';
import { calculateRoute, PlannedRoute } from './routes';

// La clave incluye los puntos: si cambia una ruta, se vuelve a calcular.
const geometryKey = (r: TourRoute) => `tour:geo:${r.id}:${r.stops.map((s) => `${s.lat},${s.lon}`).join(';')}`;

export async function savedGeometry(route: TourRoute): Promise<PlannedRoute | null> {
  const raw = await AsyncStorage.getItem(geometryKey(route));
  return raw ? JSON.parse(raw) : null;
}

export async function routeGeometry(route: TourRoute): Promise<PlannedRoute> {
  const saved = await savedGeometry(route);
  if (saved) return saved;
  const planned = await calculateRoute(route.stops.map((s) => [s.lon, s.lat]));
  await AsyncStorage.setItem(geometryKey(route), JSON.stringify(planned));
  return planned;
}

export type Stamp = {
  route_id: string; verified: boolean; ride_id: string | null; ridden_at: string;
  distance_m: number | null; photo_path: string | null;
};

const failed = (code: string | undefined, message: string) => new Error(
  code === 'PGRST202' ? 'Falta ejecutar el script 0017 en Supabase.' : message);

export async function myStamps(): Promise<Stamp[]> {
  const { data, error } = await supabase.rpc('my_tour_stamps');
  if (error) throw failed(error.code, 'No se pudieron cargar tus sellos.');
  return data as Stamp[];
}

export async function toggleVisit(routeId: string) {
  const { error } = await supabase.rpc('toggle_tour_visit', { route: routeId });
  if (error) throw failed(error.code, 'No se pudo guardar. Revisa tu conexión.');
}

/** Recorridos propios ya subidos que cubren al menos el 90 % del trazado (revisa hasta 30). */
export async function matchingRides(userId: string, planned: PlannedRoute): Promise<RideSummary[]> {
  const { rides } = await allRides(userId);
  const candidates = rides.filter((r) => !r.pending && r.distance_m >= planned.distance_m * 0.85)
    .sort((a, b) => b.started_at.localeCompare(a.started_at)).slice(0, 30);
  const found: RideSummary[] = [];
  for (const ride of candidates) {
    const { track } = await getRide(userId, ride.id);
    if (completedRoute(track, planned.coordinates)) found.push(ride);
  }
  return found;
}

const bucket = () => supabase.storage.from('tour-photos');

export async function stampRoute(userId: string, routeId: string, rideId: string, photo: Blob) {
  const upload = await bucket().upload(`${userId}/${routeId}.jpg`, photo, { contentType: 'image/jpeg', upsert: true });
  if (upload.error) throw new Error('No se pudo subir la foto. ¿Ya ejecutaste el script 0017 en Supabase?');
  const { error } = await supabase.rpc('stamp_tour', { route: routeId, ride: rideId });
  if (error) throw failed(error.code, error.code === 'P0001' ? error.message : 'No se pudo sellar. Revisa tu conexión.');
}

export async function stampPhoto(path: string): Promise<string | null> {
  const { data } = await bucket().createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

export async function removeOwnTourPhotos(userId: string) {
  const { data } = await bucket().list(userId, { limit: 200 });
  if (!data?.length) return;
  const { error } = await bucket().remove(data.map((f) => `${userId}/${f.name}`));
  if (error) throw new Error('No se pudo borrar la foto.');
}

export type TourRanking = {
  joined: boolean; participants: number;
  rows: { name: string; me: boolean; routes: number }[];
};

const failed18 = (code: string | undefined, message: string) => new Error(
  code === 'PGRST202' ? 'Falta ejecutar el script 0018 en Supabase.' : message);

export async function tourRanking(country: string): Promise<TourRanking> {
  const { data, error } = await supabase.rpc('tour_ranking', { country });
  if (error) throw failed18(error.code, 'No se pudo cargar el ranking.');
  return data as TourRanking;
}

export async function setTourRanking(joined: boolean) {
  const { error } = await supabase.rpc('set_tour_ranking', { joined });
  if (error) throw failed18(error.code, 'No se pudo cambiar tu participación.');
}

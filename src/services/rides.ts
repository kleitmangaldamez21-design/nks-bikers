import AsyncStorage from '@react-native-async-storage/async-storage';
import { cleanTrack, rideStats, RideStats, TrackPoint } from '../lib/geo';
import { supabase } from '../lib/supabase';
import { ActiveRide, clearActiveRide, getActivePoints, stopTracking } from './tracking';

export type RideSummary = RideStats & { id: string; started_at: string; ended_at: string; pending?: boolean };
export type Ride = RideSummary & { user_id: string; track: TrackPoint[] };

const prefix = (userId: string) => `ride:pending:${userId}:`;

async function pendingRides(userId: string): Promise<Ride[]> {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix(userId)));
  const raws = await Promise.all(keys.map((k) => AsyncStorage.getItem(k)));
  return raws.filter((r): r is string => r !== null).map((r) => JSON.parse(r) as Ride);
}

export async function syncRides(userId: string): Promise<void> {
  for (const { pending: _pending, ...ride } of await pendingRides(userId)) {
    const { error } = await supabase.from('rides').upsert(ride);
    if (error) return; // sin red: se reintenta después
    await AsyncStorage.removeItem(prefix(userId) + ride.id);
  }
}

/** Detiene el GPS y guarda primero en el teléfono. Devuelve null si no hubo movimiento. */
export async function finishRide(active: ActiveRide): Promise<Ride | null> {
  await stopTracking();
  const track = cleanTrack(await getActivePoints(active));
  const stats = rideStats(track, active.pausedAt ? [...(active.pauses ?? []), [active.pausedAt, Date.now()]] : active.pauses);
  if (track.length < 2 || stats.distance_m < 50) {
    await clearActiveRide(active);
    return null;
  }
  const ride: Ride = {
    id: active.id, user_id: active.userId, started_at: active.startedAt,
    ended_at: new Date().toISOString(), track, ...stats,
  };
  await AsyncStorage.setItem(prefix(active.userId) + ride.id, JSON.stringify({ ...ride, pending: true }));
  await clearActiveRide(active);
  await syncRides(active.userId);
  return ride;
}

export async function listRides(userId: string): Promise<{ rides: RideSummary[]; offline: boolean }> {
  await syncRides(userId);
  const pending = (await pendingRides(userId)).map((r) => ({ ...r, pending: true }));
  const { data, error } = await supabase
    .from('rides')
    .select('id, started_at, ended_at, distance_m, moving_s, max_speed_kmh')
    .order('started_at', { ascending: false })
    .limit(1000);
  const rides = [...pending, ...((data ?? []) as RideSummary[])];
  rides.sort((a, b) => b.started_at.localeCompare(a.started_at));
  return { rides, offline: Boolean(error) };
}

/** Salida y llegada ([lat, lon]) de cada recorrido, para las rutas frecuentes. */
export async function rideEnds() {
  const { data, error } = await supabase.rpc('my_ride_ends');
  if (error) return [];
  return (data as { id: string; started_at: string; distance_m: number; start_point: number[]; end_point: number[] }[])
    .map((r) => ({ ...r, start: [r.start_point[0], r.start_point[1]] as [number, number], end: [r.end_point[0], r.end_point[1]] as [number, number] }));
}

export async function getRide(userId: string, id: string): Promise<Ride> {
  const local = await AsyncStorage.getItem(prefix(userId) + id);
  if (local) return JSON.parse(local) as Ride;
  const { data, error } = await supabase.from('rides').select('*').eq('id', id).single();
  if (error) throw new Error('No se pudo cargar el recorrido. Revisa tu conexión.');
  return data as Ride;
}

export async function deleteRide(userId: string, id: string): Promise<void> {
  const { error } = await supabase.from('rides').delete().eq('id', id);
  if (error) throw new Error('No se pudo eliminar. Revisa tu conexión.');
  await AsyncStorage.removeItem(prefix(userId) + id);
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { TrackPoint } from '../lib/geo';
import { sample } from '../lib/poi';
import { supabase } from '../lib/supabase';

export type Club = { name: string; code: string; is_owner: boolean };
export type Rider = {
  user_id: string; display_name: string; bike: string;
  lat: number | null; lon: number | null; speed_kmh: number | null;
  track: [number, number][] | null; updated_at: string | null;
};

const fail = 'No se pudo conectar. Revisa tu conexión.';
const key = (userId: string) => `live:sharing:${userId}`;

export const isSharing = async (userId: string) => (await AsyncStorage.getItem(key(userId))) === '1';

export async function stopPublishing(userId: string) {
  await supabase.from('live_locations').delete().eq('user_id', userId);
}

export async function setSharing(userId: string, on: boolean) {
  await AsyncStorage.setItem(key(userId), on ? '1' : '0');
  if (!on) await stopPublishing(userId);
}

let lastSent = 0;

/** Envía la posición del recorrido en curso, como máximo cada 10 s y solo si se comparte. */
export async function publishLive(userId: string, points: TrackPoint[]) {
  const last = points[points.length - 1];
  if (!last || Date.now() - lastSent < 10000 || !(await isSharing(userId))) return;
  lastSent = Date.now();
  await supabase.from('live_locations').upsert({
    user_id: userId, lat: last[0], lon: last[1], speed_kmh: Math.max(0, last[3]) * 3.6,
    track: sample(points, 500).map((p) => [p[1], p[0]]),
  });
}

export async function loadClub(): Promise<Club | null> {
  const { data, error } = await supabase.rpc('my_club');
  if (error) throw new Error(fail);
  return data?.[0] ?? null;
}

export async function loadRiders(): Promise<Rider[]> {
  const { data, error } = await supabase.rpc('club_riders');
  if (error) throw new Error(fail);
  return data ?? [];
}

export async function createClub(name: string) {
  const { error } = await supabase.rpc('create_club', { club_name: name });
  if (error) throw new Error('No se pudo crear el club.');
}

export async function joinClub(code: string) {
  const { data, error } = await supabase.rpc('join_club', { club_code: code });
  if (error) throw new Error('No se pudo entrar al club.');
  if (!data) throw new Error('Ese código no existe.');
}

export async function leaveClub() {
  const { error } = await supabase.rpc('leave_club');
  if (error) throw new Error(fail);
}

export async function removeMember(member: string) {
  const { error } = await supabase.rpc('remove_member', { member });
  if (error) throw new Error('No se pudo expulsar.');
}

// Modo rodada: envía la posición cada 15 s mientras la persona participa.
// El envío vive aquí (no en la pantalla) para seguir al cambiar de pestaña.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { CheckIn, GroupRider, Helper, meters } from '../lib/group';
import type { RiderTrack } from '../lib/replay';
import type { RideReport } from '../lib/rideReport';
import { eventIncidents } from './family';
import { supabase } from '../lib/supabase';
import type { LngLat } from './routes';

export type GroupState = {
  title: string; starts_at: string; is_owner: boolean;
  leader_id: string | null; sweeper_id: string | null;
  dest_name: string | null; dest_lat: number | null; dest_lon: number | null; route: LngLat[] | null;
  regroup: { name: string; lat: number; lon: number; age_s: number } | null;
  riders: GroupRider[];
};
export type Fix = { lat: number; lon: number; accuracy: number | null; time: number };

const EVERY_MS = 15000;
const key = (userId: string) => `ride-mode:${userId}`;
const fail = 'No se pudo conectar. Revisa tu conexión.';

let timer: ReturnType<typeof setInterval> | null = null;
let current: { userId: string; eventId: string } | null = null;
let lastFix: Fix | null = null;
let lastSentAt = 0;
let problem = '';
let ticks = 0;
let sending = false;

/** Estado del envío, para mostrarlo en pantalla. */
export const sharingStatus = () => ({ eventId: current?.eventId ?? null, lastFix, lastSentAt, problem });

export async function batteryLevel(): Promise<number | null> {
  try {
    const battery = await (globalThis.navigator as any)?.getBattery?.();
    return battery ? Math.round(battery.level * 100) : null; // iPhone no lo permite desde el navegador
  } catch { return null; }
}

export function position(): Promise<Location.LocationObject> {
  return Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 12000)),
  ]);
}

async function tick() {
  if (!current || sending) return;
  sending = true;
  const { userId, eventId } = current;
  try {
    // Cada minuto se comprueba que la rodada siga abierta y que no te hayan retirado.
    if (++ticks % 4 === 0) {
      const state = await loadState(eventId).catch(() => undefined);
      if (state === null) { await stopSharing(userId); return; }
    }
    let fix: Fix;
    let speed: number;
    try {
      const { coords, timestamp } = await position();
      fix = { lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy, time: timestamp };
      const seconds = lastFix ? (timestamp - lastFix.time) / 1000 : 0;
      speed = coords.speed != null && coords.speed >= 0 ? coords.speed : seconds > 0 ? meters(lastFix!, fix) / seconds : 0;
    } catch {
      problem = 'Sin señal de GPS: tu grupo verá tu última ubicación.';
      return;
    }
    if (current?.eventId !== eventId) return; // se detuvo mientras se leía el GPS
    lastFix = fix;
    const { error } = await supabase.rpc('ride_ping', {
      event: eventId, lat: fix.lat, lon: fix.lon, speed_kmh: speed * 3.6, battery: await batteryLevel(),
    });
    if (error) problem = 'Sin conexión: se reintenta solo.';
    else { problem = ''; lastSentAt = Date.now(); }
  } finally {
    sending = false;
  }
}

function startLoop(userId: string, eventId: string) {
  if (current?.eventId === eventId && timer) return;
  stopLoop();
  current = { userId, eventId };
  timer = setInterval(tick, EVERY_MS);
  tick();
}

export function stopLoop() {
  if (timer) clearInterval(timer);
  timer = null; current = null; lastFix = null; lastSentAt = 0; problem = ''; ticks = 0;
}

export async function stopSharing(userId: string) {
  stopLoop();
  await AsyncStorage.removeItem(key(userId));
}

export const activeGroupRide = (userId: string) => AsyncStorage.getItem(key(userId));

/** Retoma el envío si la app se cerró con el modo activo. */
export async function resumeGroupRide(userId: string) {
  const eventId = await activeGroupRide(userId);
  if (eventId) startLoop(userId, eventId);
}

export async function joinGroupRide(userId: string, eventId: string) {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) throw new Error('Permite la ubicación para activar el modo rodada.');
  const { error } = await supabase.rpc('join_ride', { event: eventId });
  if (error) {
    throw new Error(error.message.includes('retiró') ? 'El organizador te retiró de esta rodada.'
      : error.message.includes('horario') ? 'El modo rodada se activa desde 3 horas antes de la salida.'
        : error.message.includes('confirma') ? 'Primero confirma que vas.' : 'No se pudo activar el modo rodada.');
  }
  await AsyncStorage.setItem(key(userId), eventId);
  startLoop(userId, eventId);
}

/** null: no participas, te retiraste o la rodada ya cerró. */
export async function loadState(eventId: string): Promise<GroupState | null> {
  const { data, error } = await supabase.rpc('ride_state', { event: eventId });
  if (error) throw new Error(fail);
  return (data as GroupState | null) ?? null;
}

export async function checkIn(userId: string, eventId: string, status: CheckIn) {
  const { error } = await supabase.rpc('ride_checkin', { event: eventId, new_status: status });
  if (error) throw new Error('No se pudo enviar tu aviso. Revisa tu conexión.');
  if (status === 'arrived' || status === 'left') await stopSharing(userId);
}

export async function setRoles(eventId: string, leader: string | null, sweeper: string | null) {
  const { error } = await supabase.rpc('set_ride_roles', { event: eventId, leader, sweeper });
  if (error) throw new Error('No se pudo asignar.');
}

export async function setRegroup(eventId: string, point: { name: string; lat: number; lon: number } | null) {
  const { error } = await supabase.rpc('set_regroup', {
    event: eventId, name: point?.name.slice(0, 200) ?? null, lat: point?.lat ?? null, lon: point?.lon ?? null,
  });
  if (error) throw new Error('No se pudo guardar el punto de reagrupamiento.');
}

export async function removeFromRide(eventId: string, member: string) {
  const { error } = await supabase.rpc('remove_from_ride', { event: eventId, member });
  if (error) throw new Error('No se pudo retirar.');
}

export type RideExtra = {
  can_manage: boolean; started_at: string | null; closed_at: string | null; started_by: string | null;
  helpers: Helper[];
  messages: { id: string; body: string; created_at: string; user_id: string; name: string }[];
};

/** null: sin acceso. undefined: no disponible ahora (sin conexión o falta la migración 0013). */
export async function loadExtra(eventId: string): Promise<RideExtra | null | undefined> {
  const { data, error } = await supabase.rpc('ride_extra', { event: eventId });
  return error ? undefined : (data as RideExtra | null) ?? null;
}

export async function sendMessage(eventId: string, body: string) {
  const { error } = await supabase.rpc('send_ride_message', { event: eventId, body: body.trim().slice(0, 200) });
  if (error) throw new Error(error.message.includes('Demasiados') ? 'Se alcanzó el máximo de mensajes de esta rodada.' : 'No se pudo enviar el mensaje.');
}

export async function offerHelp(eventId: string, target: string | null) {
  const { error } = await supabase.rpc('offer_help', { event: eventId, target });
  if (error) throw new Error('No se pudo avisar. Puede que ya no necesite ayuda.');
}

export async function closeRide(eventId: string, closed: boolean) {
  const { error } = await supabase.rpc('close_ride', { event: eventId, closed });
  if (error) throw new Error(closed ? 'No se pudo cerrar la rodada.' : 'No se pudo reabrir la rodada.');
}

export async function loadReport(eventId: string): Promise<RideReport> {
  const { data, error } = await supabase.rpc('ride_report', { event: eventId });
  if (error || !data) throw new Error('El informe no está disponible. Solo lo ven quien organiza y el líder.');
  return { ...(data as RideReport), incidents: await eventIncidents(eventId) };
}

export type TrackStatus = { consent: boolean; has_track: boolean };

/** null: sin acceso o la función aún no está disponible. */
export async function trackStatus(eventId: string): Promise<TrackStatus | null> {
  const { data, error } = await supabase.rpc('track_status', { event: eventId });
  return error || !data || Array.isArray(data) ? null : (data as TrackStatus);
}

export async function setTrackConsent(eventId: string, allowed: boolean) {
  const { error } = await supabase.rpc('set_track_consent', { event: eventId, allowed });
  if (error) throw new Error('No se pudo guardar tu decisión.');
}

export async function loadGroupTrack(eventId: string) {
  const { data, error } = await supabase.rpc('group_track', { event: eventId });
  if (error || !data) throw new Error('La repetición no está disponible.');
  return data as { title: string; leader_id: string | null; route: LngLat[] | null; riders: RiderTrack[] };
}

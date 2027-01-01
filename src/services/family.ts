// Enlace temporal para la familia e incidentes. El envío funciona con la app abierta.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { IncidentKind } from '../lib/family';
import { supabase } from '../lib/supabase';
import { batteryLevel, position } from './groupRide';

export type Link = { token: string; expires_at: string };

const EVERY_MS = 15000;
const key = (userId: string) => `family:${userId}`;
let timer: ReturnType<typeof setInterval> | null = null;
let sending = false;
let problem = '';
let lastSentAt = 0;

export const linkStatus = () => ({ problem, lastSentAt });

export async function getLink(userId: string): Promise<Link | null> {
  const raw = await AsyncStorage.getItem(key(userId));
  const link = raw ? (JSON.parse(raw) as Link) : null;
  if (link && Date.parse(link.expires_at) > Date.now()) return link;
  if (link) await forget(userId);
  return null;
}

export function stopLinkLoop() {
  if (timer) clearInterval(timer);
  timer = null; problem = ''; lastSentAt = 0;
}

async function forget(userId: string) {
  stopLinkLoop();
  await AsyncStorage.removeItem(key(userId));
}

async function tick(userId: string) {
  if (sending) return;
  sending = true;
  try {
    if (!(await getLink(userId))) return;
    let coords: Location.LocationObjectCoords;
    try { ({ coords } = await position()); } catch { problem = 'Sin señal de GPS: tu familia ve la última ubicación.'; return; }
    if (!timer) return; // se detuvo mientras se leía el GPS
    const { data, error } = await supabase.rpc('family_ping', {
      lat: coords.latitude, lon: coords.longitude,
      speed_kmh: Math.max(0, coords.speed ?? 0) * 3.6, battery: await batteryLevel(),
    });
    if (error) problem = 'Sin conexión: se reintenta solo.';
    else if (data === false) await forget(userId); // terminado desde otro dispositivo
    else { problem = ''; lastSentAt = Date.now(); }
  } finally {
    sending = false;
  }
}

function startLoop(userId: string) {
  stopLinkLoop();
  timer = setInterval(() => tick(userId), EVERY_MS);
  tick(userId);
}

export async function resumeLink(userId: string) {
  if (!timer && await getLink(userId)) startLoop(userId);
}

export async function startLink(userId: string, hours: number): Promise<Link> {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) throw new Error('Permite la ubicación para compartir con tu familia.');
  const { data, error } = await supabase.rpc('start_family_link', { hours });
  if (error || !data) throw new Error('No se pudo crear el enlace.');
  await AsyncStorage.setItem(key(userId), JSON.stringify(data));
  startLoop(userId);
  return data as Link;
}

/** Sin enlace activo no hace nada. Con arrived la familia ve que llegaste. */
export async function endLink(userId: string, arrived: boolean) {
  if (!(await getLink(userId))) return;
  const { error } = await supabase.rpc('end_family_link', { arrived });
  if (error) throw new Error('No se pudo detener el enlace. Revisa tu conexión.');
  await forget(userId);
}

/** Marca o quita la alerta en el enlace. Nunca bloquea el SOS. */
export const familySos = (active: boolean) => { supabase.rpc('family_sos', { active }).then(undefined, () => {}); };

export type FamilyView = {
  name: string; status: 'active' | 'arrived' | 'ended'; sos: boolean;
  lat: number | null; lon: number | null; speed_kmh: number | null; battery: number | null;
  age_s: number | null; ended_at: string | null; expires_at: string;
};

/** null: el enlace no existe o ya venció. */
export async function viewLink(token: string): Promise<FamilyView | null> {
  const { data, error } = await supabase.rpc('family_view', { token });
  if (error) throw new Error('No se pudo actualizar. Revisa tu conexión.');
  return (data as FamilyView | null) ?? null;
}

export type Incident = { id: string; kind: IncidentKind; note: string; at: string; lat: number | null; lon: number | null };

export async function listIncidents(): Promise<Incident[]> {
  const { data, error } = await supabase.rpc('my_incidents');
  if (error) throw new Error('El registro de incidentes no está disponible.');
  return (data as Incident[] | null) ?? [];
}

export async function addIncident(kind: IncidentKind, note: string, event: string | null, withLocation: boolean) {
  let at: Location.LocationObjectCoords | null = null;
  if (withLocation) {
    try {
      if ((await Location.requestForegroundPermissionsAsync()).granted) at = (await position()).coords;
    } catch { /* se guarda sin ubicación */ }
  }
  const { error } = await supabase.rpc('add_incident', {
    kind, note: note.trim().slice(0, 300), event, lat: at?.latitude ?? null, lon: at?.longitude ?? null,
  });
  if (error) throw new Error('No se pudo guardar el incidente.');
}

export async function deleteIncident(incident: string) {
  const { error } = await supabase.rpc('delete_incident', { incident });
  if (error) throw new Error('No se pudo borrar.');
}

/** Para el informe de la rodada; vacío si no está disponible. */
export async function eventIncidents(event: string) {
  const { data, error } = await supabase.rpc('event_incidents', { event });
  return error || !Array.isArray(data) ? [] : data;
}

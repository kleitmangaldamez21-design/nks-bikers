import { simplify } from '../lib/geo';
import { appUrl, mapLink } from '../lib/links';
import { supabase } from '../lib/supabase';
import type { LngLat, SavedRoute } from './routes';

export const LEVELS = ['Principiante', 'Intermedio', 'Avanzado'] as const;
export type Level = (typeof LEVELS)[number];

export type EventSummary = {
  id: string; title: string; starts_at: string; level: Level; meet_name: string;
  is_owner: boolean; my_going: boolean | null; going_count: number;
};
export type RideEvent = EventSummary & {
  meet_lat: number; meet_lon: number; notes: string; owner_name: string;
  route: LngLat[] | null; distance_m: number | null; duration_s: number | null;
  riders: string[];
};

export type NewEvent = {
  title: string; meetName: string; meet: LngLat; startsAt: Date; level: Level; notes: string;
  route: SavedRoute | null;
};

const fail = 'No se pudo conectar. Revisa tu conexión.';

export async function createEvent(e: NewEvent): Promise<string> {
  const { data, error } = await supabase.from('events').insert({
    title: e.title, meet_name: e.meetName.slice(0, 200), meet_lon: e.meet[0], meet_lat: e.meet[1],
    starts_at: e.startsAt.toISOString(), level: e.level, notes: e.notes,
    route: e.route ? simplify(e.route.geometry, 1500) : null,
    distance_m: e.route?.distance_m ?? null, duration_s: e.route?.duration_s ?? null,
  }).select('id').single();
  if (error) throw new Error('No se pudo crear la salida.');
  return data.id as string;
}

export async function listEvents(): Promise<EventSummary[]> {
  const { data, error } = await supabase.rpc('my_events');
  if (error) throw new Error(fail);
  return data ?? [];
}

export async function getEvent(id: string): Promise<RideEvent> {
  const { data, error } = await supabase.rpc('get_event', { event: id });
  if (error) throw new Error(fail);
  if (!data) throw new Error('Esta salida ya no existe.');
  return data as RideEvent;
}

export async function answerEvent(id: string, going: boolean) {
  const { error } = await supabase.rpc('rsvp', { event: id, is_going: going });
  if (error) throw new Error('No se pudo guardar tu respuesta.');
}

export async function deleteEvent(id: string) {
  const { error } = await supabase.from('events').delete().eq('id', id);
  if (error) throw new Error('No se pudo eliminar la salida.');
}

export const when = (iso: string) =>
  new Date(iso).toLocaleString('es', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

export function invitation(e: RideEvent, route: string): string {
  return [
    `🏍️ *${e.title}*`,
    `📅 ${when(e.starts_at)}`,
    `📍 ${e.meet_name}`,
    mapLink(e.meet_lat, e.meet_lon),
    `Nivel: ${e.level}`,
    route,
    e.notes,
    `Confirma aquí: ${appUrl()}?salida=${e.id}`,
  ].filter(Boolean).join('\n');
}

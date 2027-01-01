import { simplify } from '../lib/geo';
import { appUrl, mapLink } from '../lib/links';
import { supabase } from '../lib/supabase';
import type { LngLat, PlannedRoute } from './routes';

export const LEVELS = ['Principiante', 'Intermedio', 'Avanzado'] as const;
export type Level = (typeof LEVELS)[number];

export type EventSummary = {
  id: string; title: string; starts_at: string; level: Level; meet_name: string;
  is_owner: boolean; my_going: boolean | null; going_count: number;
};
export type RideEvent = EventSummary & {
  meet_lat: number; meet_lon: number; notes: string;
  dest_name: string | null; dest_lat: number | null; dest_lon: number | null; owner_name: string;
  route: LngLat[] | null; distance_m: number | null; duration_s: number | null;
  riders: string[];
};

export type NewEvent = {
  title: string; meetName: string; meet: LngLat; destName: string; dest: LngLat;
  startsAt: Date; level: Level; notes: string; route: PlannedRoute;
};

const fail = 'No se pudo conectar. Revisa tu conexión.';

const row = (e: NewEvent) => ({
  title: e.title, meet_name: e.meetName.slice(0, 200), meet_lon: e.meet[0], meet_lat: e.meet[1],
  starts_at: e.startsAt.toISOString(), level: e.level, notes: e.notes,
  dest_name: e.destName.slice(0, 200), dest_lon: e.dest[0], dest_lat: e.dest[1],
  route: simplify(e.route.coordinates, 1500),
  distance_m: e.route.distance_m, duration_s: e.route.duration_s,
});

export async function createEvent(e: NewEvent): Promise<string> {
  const { data, error } = await supabase.from('events').insert(row(e)).select('id').single();
  if (error) throw new Error('No se pudo crear la salida.');
  return data.id as string;
}

export async function updateEvent(id: string, e: NewEvent) {
  const { data, error } = await supabase.from('events').update(row(e)).eq('id', id).select('id');
  if (error || !data?.length) throw new Error('No se pudo guardar. Solo quien organiza puede cambiar la salida.');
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
    `📍 Salida: ${e.meet_name}`,
    mapLink(e.meet_lat, e.meet_lon),
    e.dest_name ? `🏁 Llegada: ${e.dest_name}` : '',
    e.dest_lat != null && e.dest_lon != null ? mapLink(e.dest_lat, e.dest_lon) : '',
    `Nivel: ${e.level}`,
    route,
    e.notes,
    `Confirma aquí: ${appUrl()}?salida=${e.id}`,
  ].filter(Boolean).join('\n');
}

// Fotos (Storage privado) y calificaciones de una salida.
import { uuid } from '../lib/id';
import { supabase } from '../lib/supabase';

const bucket = () => supabase.storage.from('event-photos');

export type Photo = { path: string; url: string; mine: boolean };
export type Ratings = {
  count: number; average: number | null;
  mine: { stars: number; comment: string } | null;
  all: { name: string; stars: number; comment: string }[];
};

async function paths(eventId: string): Promise<string[]> {
  const { data, error } = await bucket().list(eventId, { limit: 200, sortBy: { column: 'created_at', order: 'desc' } });
  if (error) throw new Error('No se pudieron cargar las fotos.');
  return (data ?? []).map((f) => `${eventId}/${f.name}`);
}

export async function listPhotos(eventId: string, userId: string): Promise<Photo[]> {
  const found = await paths(eventId);
  if (!found.length) return [];
  const { data, error } = await bucket().createSignedUrls(found, 3600);
  if (error) throw new Error('No se pudieron cargar las fotos.');
  return found.flatMap((path, i) => data[i]?.signedUrl
    ? [{ path, url: data[i].signedUrl, mine: path.startsWith(`${eventId}/${userId}_`) }] : []);
}

export async function uploadPhoto(eventId: string, userId: string, jpeg: Blob) {
  const { error } = await bucket().upload(`${eventId}/${userId}_${uuid()}.jpg`, jpeg, { contentType: 'image/jpeg' });
  if (error) throw new Error('No se pudo subir la foto. El máximo es 10 por persona en cada salida.');
}

async function remove(found: string[]) {
  for (let i = 0; i < found.length; i += 100) {
    const { error } = await bucket().remove(found.slice(i, i + 100));
    if (error) throw new Error('No se pudo borrar la foto.');
  }
}

export const removePhoto = (path: string) => remove([path]);

export const removeEventPhotos = async (eventId: string) => remove(await paths(eventId));

export async function removeOwnPhotos() {
  const { data, error } = await supabase.rpc('my_photo_paths');
  if (!error && data?.length) await remove(data as string[]);
}

export async function getRatings(eventId: string): Promise<Ratings> {
  const { data, error } = await supabase.rpc('get_ratings', { event: eventId });
  if (error) throw new Error('No se pudieron cargar las calificaciones.');
  return data as Ratings;
}

export async function rateEvent(eventId: string, stars: number, comment: string) {
  const { error } = await supabase.rpc('rate_event', { event: eventId, stars, comment });
  if (error) throw new Error('No se pudo guardar tu calificación.');
}

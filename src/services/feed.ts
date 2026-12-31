// Muro del club: publicaciones, reacciones y comentarios.
import type { PlaceKind } from '../lib/community';
import type { Counts, Reaction } from '../lib/feed';
import { uuid } from '../lib/id';
import { supabase } from '../lib/supabase';

export type ItemKind = 'post' | 'route' | 'place';
export type FeedItem = {
  kind: ItemKind; id: string; author: string; mine: boolean; can_delete: boolean; created_at: string;
  body: string; photo: string | null; photoUrl?: string; title: string | null; distance_m: number | null;
  place_kind: PlaceKind | null; lat: number | null; lon: number | null;
  reactions: Counts; my_reaction: Reaction | null; comments: number;
};
export type Comment = { id: string; author: string; body: string; created_at: string; mine: boolean; can_delete: boolean };

export const PAGE = 20;
const bucket = () => supabase.storage.from('post-photos');

async function call<T>(fn: string, args: Record<string, unknown>, message: string): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(message);
  return data as T;
}

/** Null si no perteneces a un club. */
export async function loadFeed(before?: string): Promise<FeedItem[] | null> {
  const items = await call<FeedItem[] | null>('club_feed', { before: before ?? null }, 'No se pudo cargar el muro.');
  const paths = items?.flatMap((i) => (i.photo ? [i.photo] : [])) ?? [];
  if (paths.length) {
    const { data } = await bucket().createSignedUrls(paths, 3600);
    for (const item of items!) item.photoUrl = data?.[paths.indexOf(item.photo!)]?.signedUrl ?? undefined;
  }
  return items;
}

export async function publish(body: string, photo: Blob | null, userId: string) {
  let path: string | null = null;
  if (photo) {
    const club = await call<string | null>('my_club_id', {}, 'No se pudo publicar.');
    path = `${club}/${userId}_${uuid()}.jpg`;
    const { error } = await bucket().upload(path, photo, { contentType: 'image/jpeg' });
    if (error) throw new Error('No se pudo subir la foto.');
  }
  try {
    await call('add_post', { body, photo: path }, 'No se pudo publicar. El máximo es 20 publicaciones al día.');
  } catch (e) {
    if (path) await bucket().remove([path]); // no dejar la foto huérfana
    throw e;
  }
}

export async function deletePost(post: string) {
  // El servidor devuelve la foto de la publicación borrada para quitar el archivo.
  const file = await call<string | null>('delete_post', { post }, 'No se pudo borrar la publicación.');
  if (file) await bucket().remove([file]);
}

export const react = (kind: ItemKind, target: string, reaction: Reaction | null) =>
  call<void>('react', { kind, target, reaction }, 'No se pudo guardar tu reacción.');

export const listComments = (kind: ItemKind, target: string) =>
  call<Comment[]>('comments_of', { kind, target }, 'No se pudieron cargar los comentarios.');

export const addComment = (kind: ItemKind, target: string, body: string) =>
  call<void>('add_comment', { kind, target, body }, 'No se pudo comentar.');

export const deleteComment = (comment: string) =>
  call<void>('delete_comment', { comment }, 'No se pudo borrar el comentario.');

export const flagItem = (kind: ItemKind | 'comment', target: string) =>
  call<void>('flag_content', { kind, target }, 'No se pudo enviar la denuncia.');

/** Antes de eliminar la cuenta: los archivos no se borran en cascada. */
export async function removeOwnPostPhotos() {
  const { data, error } = await supabase.rpc('my_post_photo_paths');
  if (!error && data?.length) await bucket().remove(data as string[]);
}

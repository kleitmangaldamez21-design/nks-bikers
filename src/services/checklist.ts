import AsyncStorage from '@react-native-async-storage/async-storage';
import { Checklist, mergeChecklist } from '../lib/checklist';
import { supabase } from '../lib/supabase';

const key = (userId: string) => `checklist:${userId}`;

async function readLocal(userId: string): Promise<Checklist | null> {
  const raw = await AsyncStorage.getItem(key(userId));
  return raw ? (JSON.parse(raw) as Checklist) : null;
}

/** Guarda siempre en el teléfono; si no hay red queda pendiente de sincronizar. */
export async function saveChecklist(userId: string, list: Checklist): Promise<Checklist> {
  await AsyncStorage.setItem(key(userId), JSON.stringify({ ...list, dirty: true }));
  const { error } = await supabase
    .from('checklists')
    .upsert({ user_id: userId, items: list.items, updated_at: list.updatedAt });
  const saved = { ...list, dirty: Boolean(error) };
  // No pisar un cambio más reciente hecho mientras se subía este.
  const current = await readLocal(userId);
  if (!current || current.updatedAt <= saved.updatedAt) {
    await AsyncStorage.setItem(key(userId), JSON.stringify(saved));
  }
  return saved;
}

export async function loadChecklist(userId: string): Promise<Checklist> {
  const local = await readLocal(userId);
  const { data, error } = await supabase.from('checklists').select('items, updated_at').maybeSingle();
  if (error) return mergeChecklist(local, local);
  const remote: Checklist | null = data
    ? { items: data.items, updatedAt: data.updated_at, dirty: false }
    : null;
  const merged = mergeChecklist(local, remote);
  if (merged.dirty) return saveChecklist(userId, merged);
  await AsyncStorage.setItem(key(userId), JSON.stringify(merged));
  return merged;
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';

export async function deleteAccount(userId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_own_account');
  if (error) throw new Error('No se pudo eliminar la cuenta. Revisa tu conexión.');
  const mine = (await AsyncStorage.getAllKeys()).filter((k) => k.includes(userId));
  await Promise.all(mine.map((k) => AsyncStorage.removeItem(k)));
  await supabase.auth.signOut({ scope: 'local' });
}

// Los contactos de emergencia quedan solo en el dispositivo.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Contact } from '../lib/family';

const key = (userId: string) => `sos:contacts:${userId}`;
const oldKey = (userId: string) => `sos:contact:${userId}`; // versión con un solo número

export async function getContacts(userId: string): Promise<Contact[]> {
  const raw = await AsyncStorage.getItem(key(userId));
  if (raw) return JSON.parse(raw) as Contact[];
  const phone = await AsyncStorage.getItem(oldKey(userId));
  return phone ? [{ name: '', phone }] : [];
}

export async function saveContacts(userId: string, list: Contact[]) {
  await AsyncStorage.setItem(key(userId), JSON.stringify(list));
  await AsyncStorage.removeItem(oldKey(userId));
}

// El contacto de emergencia queda solo en el dispositivo.
import AsyncStorage from '@react-native-async-storage/async-storage';

const key = (userId: string) => `sos:contact:${userId}`;

export const getSosContact = async (userId: string) => (await AsyncStorage.getItem(key(userId))) ?? '';

/** Guarda solo los dígitos. Vacío lo elimina; null si el número no es válido. */
export async function setSosContact(userId: string, phone: string): Promise<string | null> {
  const digits = phone.replace(/\D/g, '');
  if (digits && (digits.length < 8 || digits.length > 15)) return null;
  if (digits) await AsyncStorage.setItem(key(userId), digits);
  else await AsyncStorage.removeItem(key(userId));
  return digits;
}

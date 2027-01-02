import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Code, COUNTRIES, Country, DATA_VERSION, parseCountry, RideVisit, visitedUnits,
} from '../lib/passport';
import { allRides } from './achievements';
import { getRide } from './rides';

let loaded: Promise<Country[]> | undefined;

/** Límites de los cinco países (unos 200 KB comprimidos). Se descargan una vez por sesión. */
export function loadCountries(): Promise<Country[]> {
  loaded ??= Promise.all(COUNTRIES.map(async (code: Code) => {
    const response = await fetch(`${process.env.EXPO_BASE_URL ?? ''}/passport/${code}.json`);
    if (!response.ok) throw new Error('mapa');
    return parseCountry(await response.json());
  })).catch(() => {
    loaded = undefined;
    throw new Error('No se pudieron cargar los mapas del pasaporte. Revisa tu conexión.');
  });
  return loaded;
}

/**
 * Revisa los recorridos en este dispositivo (nada nuevo se guarda en el servidor).
 * Cada recorrido se descarga y compara una sola vez.
 */
export async function passportVisits(
  userId: string, countries: Country[], onProgress: (done: number, total: number) => void,
) {
  const key = `passport:v${DATA_VERSION}:${userId}`;
  const memory: Record<string, string[]> = JSON.parse((await AsyncStorage.getItem(key)) ?? '{}');
  const { rides, offline } = await allRides(userId);
  const pending = rides.filter((r) => !memory[r.id]);
  let failed = 0;
  for (const [i, ride] of pending.entries()) {
    onProgress(i, pending.length);
    try {
      memory[ride.id] = visitedUnits((await getRide(userId, ride.id)).track, countries);
      await AsyncStorage.setItem(key, JSON.stringify(memory));
    } catch { failed++; }
  }
  const visits: RideVisit[] = rides.filter((r) => memory[r.id])
    .map((r) => ({ started_at: r.started_at, keys: memory[r.id] }));
  return { visits, rides: rides.length, failed, offline };
}

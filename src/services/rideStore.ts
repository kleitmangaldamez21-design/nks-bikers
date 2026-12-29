// Almacenamiento del recorrido en curso, común a móvil y web.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pause, TrackPoint } from '../lib/geo';

const ACTIVE = 'ride:active';
const CHUNK_SIZE = 500; // por bloques: cada entrada tiene un límite de tamaño

export type ActiveRide = {
  id: string; userId: string; startedAt: string; chunks: number;
  pausedAt?: number; pauses?: Pause[];
};

const chunkKey = (id: string, n: number) => `ride:chunk:${id}:${n}`;

export async function getActiveRide(): Promise<ActiveRide | null> {
  const raw = await AsyncStorage.getItem(ACTIVE);
  return raw ? (JSON.parse(raw) as ActiveRide) : null;
}

export const setActiveRide = (ride: ActiveRide) => AsyncStorage.setItem(ACTIVE, JSON.stringify(ride));

export const removeActiveRide = () => AsyncStorage.removeItem(ACTIVE);

export async function getActivePoints(ride: ActiveRide): Promise<TrackPoint[]> {
  const out: TrackPoint[] = [];
  for (let n = 0; n < ride.chunks; n++) {
    const raw = await AsyncStorage.getItem(chunkKey(ride.id, n));
    if (raw) out.push(...(JSON.parse(raw) as TrackPoint[]));
  }
  return out;
}

async function append(points: TrackPoint[]) {
  const ride = await getActiveRide();
  if (!ride || ride.pausedAt) return;
  let n = Math.max(0, ride.chunks - 1);
  const raw = await AsyncStorage.getItem(chunkKey(ride.id, n));
  let chunk: TrackPoint[] = raw ? JSON.parse(raw) : [];
  if (chunk.length >= CHUNK_SIZE) { n += 1; chunk = []; }
  await AsyncStorage.setItem(chunkKey(ride.id, n), JSON.stringify(chunk.concat(points)));
  if (n + 1 !== ride.chunks) await setActiveRide({ ...ride, chunks: n + 1 });
}

let queue: Promise<void> = Promise.resolve(); // evita escrituras simultáneas

export function addPoints(points: TrackPoint[]): Promise<void> {
  queue = queue.then(() => append(points)).catch((e) => console.warn('GPS', e));
  return queue;
}

export const flushPoints = () => queue;

export async function clearActiveRide(ride: ActiveRide): Promise<void> {
  const keys = Array.from({ length: ride.chunks }, (_, n) => chunkKey(ride.id, n));
  await Promise.all([ACTIVE, ...keys].map((k) => AsyncStorage.removeItem(k)));
}

export async function setPaused(paused: boolean): Promise<ActiveRide | null> {
  await queue; // no pisar una escritura de puntos en curso
  const ride = await getActiveRide();
  if (!ride || !!ride.pausedAt === paused) return ride;
  const next: ActiveRide = paused
    ? { ...ride, pausedAt: Date.now() }
    : { ...ride, pausedAt: undefined, pauses: [...(ride.pauses ?? []), [ride.pausedAt!, Date.now()]] };
  await setActiveRide(next);
  return next;
}

/** Segundos grabando, sin contar las pausas. */
export const rideSeconds = (ride: ActiveRide, now = Date.now()) =>
  ((ride.pausedAt ?? now) - Date.parse(ride.startedAt)
    - (ride.pauses ?? []).reduce((sum, [a, b]) => sum + b - a, 0)) / 1000;

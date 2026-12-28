// Registro GPS en primer y segundo plano. Este módulo debe importarse al arrancar la app
// para que la tarea exista cuando el sistema la despierte.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { TrackPoint } from '../lib/geo';
import { uuid } from '../lib/id';
import { colors } from '../theme';

const TASK = 'nks-ride-tracking';
const ACTIVE = 'ride:active';
const CHUNK_SIZE = 500; // se guarda por bloques: AsyncStorage limita el tamaño de cada entrada

export type ActiveRide = { id: string; userId: string; startedAt: string; chunks: number };

const chunkKey = (id: string, n: number) => `ride:chunk:${id}:${n}`;

export async function getActiveRide(): Promise<ActiveRide | null> {
  const raw = await AsyncStorage.getItem(ACTIVE);
  return raw ? (JSON.parse(raw) as ActiveRide) : null;
}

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
  if (!ride) return;
  let n = Math.max(0, ride.chunks - 1);
  const raw = await AsyncStorage.getItem(chunkKey(ride.id, n));
  let chunk: TrackPoint[] = raw ? JSON.parse(raw) : [];
  if (chunk.length >= CHUNK_SIZE) { n += 1; chunk = []; }
  await AsyncStorage.setItem(chunkKey(ride.id, n), JSON.stringify(chunk.concat(points)));
  if (n + 1 !== ride.chunks) {
    await AsyncStorage.setItem(ACTIVE, JSON.stringify({ ...ride, chunks: n + 1 }));
  }
}

let queue: Promise<void> = Promise.resolve(); // evita escrituras simultáneas

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data) return;
  const points: TrackPoint[] = data.locations.map((l) => [
    l.coords.latitude, l.coords.longitude, l.timestamp,
    l.coords.speed ?? -1, l.coords.accuracy ?? 999,
  ]);
  queue = queue.then(() => append(points)).catch((e) => console.warn('GPS', e));
  await queue;
});

export async function requestTrackingPermission(): Promise<void> {
  if (!(await Location.hasServicesEnabledAsync())) throw new Error('Activa el GPS del teléfono.');
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) throw new Error('Se necesita permiso de ubicación para grabar.');
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (!bg.granted) {
    throw new Error('Permite la ubicación "todo el tiempo" en los ajustes para grabar con la pantalla apagada.');
  }
}

export async function startRide(userId: string): Promise<ActiveRide> {
  await requestTrackingPermission();
  const ride: ActiveRide = { id: uuid(), userId, startedAt: new Date().toISOString(), chunks: 0 };
  await AsyncStorage.setItem(ACTIVE, JSON.stringify(ride));
  try {
    await resumeTracking();
  } catch (e) {
    await AsyncStorage.removeItem(ACTIVE);
    throw e;
  }
  return ride;
}

export async function resumeTracking(): Promise<void> {
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) return;
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    distanceInterval: 10,
    timeInterval: 3000,
    activityType: Location.ActivityType.AutomotiveNavigation,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: "Nk's Bikers",
      notificationBody: 'Grabando tu recorrido',
      notificationColor: colors.primary,
    },
  });
}

export async function stopTracking(): Promise<void> {
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK);
  await queue;
}

export async function clearActiveRide(ride: ActiveRide): Promise<void> {
  const keys = Array.from({ length: ride.chunks }, (_, n) => chunkKey(ride.id, n));
  await Promise.all([ACTIVE, ...keys].map((k) => AsyncStorage.removeItem(k)));
}

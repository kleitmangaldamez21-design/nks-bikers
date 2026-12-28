// Registro GPS en primer y segundo plano. Este módulo debe importarse al arrancar la app
// para que la tarea exista cuando el sistema la despierte.
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { TrackPoint } from '../lib/geo';
import { uuid } from '../lib/id';
import { colors } from '../theme';
import { ActiveRide, addPoints, flushPoints, removeActiveRide, setActiveRide } from './rideStore';

export * from './rideStore';

const TASK = 'nks-ride-tracking';

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data) return;
  const points: TrackPoint[] = data.locations.map((l) => [
    l.coords.latitude, l.coords.longitude, l.timestamp,
    l.coords.speed ?? -1, l.coords.accuracy ?? 999,
  ]);
  await addPoints(points);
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
  await setActiveRide(ride);
  try {
    await resumeTracking();
  } catch (e) {
    await removeActiveRide();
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
  await flushPoints();
}

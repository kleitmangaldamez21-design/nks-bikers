// Versión web: el navegador solo entrega ubicación con la página visible.
// Se pide mantener la pantalla encendida (Wake Lock) mientras se graba.
import { uuid } from '../lib/id';
import { ActiveRide, addPoints, flushPoints, removeActiveRide, setActiveRide } from './rideStore';

export * from './rideStore';

let watchId: number | null = null;
let wakeLock: { release: () => Promise<void> } | null = null;

async function keepAwake() {
  try {
    wakeLock = (await (navigator as any).wakeLock?.request('screen')) ?? null;
  } catch {
    wakeLock = null; // no disponible (p. ej. ahorro de batería)
  }
}

const onVisible = () => {
  if (document.visibilityState === 'visible' && watchId !== null) keepAwake();
};

export function requestTrackingPermission(): Promise<void> {
  if (!navigator.geolocation) return Promise.reject(new Error('Este navegador no permite usar el GPS.'));
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      () => resolve(),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED
        ? 'Permite la ubicación en tu navegador para grabar.'
        : 'No se pudo obtener tu ubicación. Activa el GPS e intenta de nuevo.')),
      { enableHighAccuracy: true, timeout: 20000 },
    );
  });
}

export async function resumeTracking(): Promise<void> {
  if (watchId !== null) return;
  watchId = navigator.geolocation.watchPosition(
    ({ coords, timestamp }) => {
      addPoints([[coords.latitude, coords.longitude, timestamp, coords.speed ?? -1, coords.accuracy]]);
    },
    (e) => console.warn('GPS', e.message),
    { enableHighAccuracy: true, maximumAge: 0 },
  );
  document.addEventListener('visibilitychange', onVisible);
  await keepAwake();
}

export async function startRide(userId: string): Promise<ActiveRide> {
  await requestTrackingPermission();
  const ride: ActiveRide = { id: uuid(), userId, startedAt: new Date().toISOString(), chunks: 0 };
  try {
    await setActiveRide(ride);
    await resumeTracking();
  } catch (e) {
    await removeActiveRide();
    throw e;
  }
  return ride;
}

export async function stopTracking(): Promise<void> {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  document.removeEventListener('visibilitychange', onVisible);
  await wakeLock?.release().catch(() => {});
  wakeLock = null;
  await flushPoints();
}

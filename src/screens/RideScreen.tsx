import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import BikeMap from '../components/BikeMap';
import { Button, Notice, errorText, s } from '../components/ui';
import { confirm } from '../lib/confirm';
import { alongLine, formatDuration, formatKm, rideStats, TrackPoint } from '../lib/geo';
import { useUserId } from '../navigation/session';
import { publishLive, stopPublishing } from '../services/live';
import { finishRide } from '../services/rides';
import { listRoutes, SavedRoute } from '../services/routes';
import { ActiveRide, getActivePoints, getActiveRide, resumeTracking, startRide } from '../services/tracking';

const Stat = ({ value, label }: { value: string; label: string }) => (
  <View style={{ alignItems: 'center', flex: 1 }}>
    <Text style={[s.title, { fontSize: 26 }]}>{value}</Text>
    <Text style={s.muted}>{label}</Text>
  </View>
);

export default function RideScreen() {
  const userId = useUserId();
  const [ride, setRide] = useState<ActiveRide | null>(null);
  const [points, setPoints] = useState<TrackPoint[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [routes, setRoutes] = useState<SavedRoute[]>([]);
  const [guide, setGuide] = useState<SavedRoute | null>(null);
  const [picking, setPicking] = useState(false);

  // Recupera un recorrido en curso si la app se cerró.
  useFocusEffect(useCallback(() => {
    getActiveRide().then(async (active) => {
      if (active?.userId !== userId) return setRide(null);
      setRide(active);
      await resumeTracking();
    }).catch((e) => setError(errorText(e)));
  }, [userId]));

  // La ruta a seguir se conserva al recargar; sin conexión se usa la copia guardada.
  useEffect(() => {
    AsyncStorage.getItem(`ride:guide:${userId}`).then((raw) => raw && setGuide(JSON.parse(raw)));
  }, [userId]);

  const choose = (route: SavedRoute | null) => {
    setGuide(route); setPicking(false);
    const key = `ride:guide:${userId}`;
    if (route) AsyncStorage.setItem(key, JSON.stringify(route));
    else AsyncStorage.removeItem(key);
  };

  useEffect(() => {
    if (!ride) return setPoints([]);
    const refresh = async () => {
      const current = await getActiveRide();
      if (!current) return;
      const next = await getActivePoints(current);
      setPoints(next);
      publishLive(userId, next).catch(() => {}); // sin señal se reintenta en el siguiente envío
    };
    refresh();
    const timer = setInterval(refresh, 3000);
    return () => clearInterval(timer);
  }, [ride, userId]);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError(''); setInfo('');
    try { await action(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  const start = () => confirm(
    'Grabar recorrido',
    Platform.OS === 'web'
      ? 'Deja esta página abierta y la pantalla encendida: si bloqueas el teléfono o cambias de app, la grabación se interrumpe.'
      : "Nk's Bikers registra tu ubicación mientras grabas, incluso con la pantalla apagada. Se detiene al finalizar.",
    'Continuar',
    () => run(async () => setRide(await startRide(userId))),
  );

  const stop = () => run(async () => {
    const active = await getActiveRide();
    if (!active) return setRide(null);
    const saved = await finishRide(active);
    stopPublishing(userId).then(undefined, () => {});
    setRide(null);
    setInfo(saved ? `Recorrido guardado: ${formatKm(saved.distance_m)}.` : 'No se detectó movimiento; no se guardó.');
  });

  const stats = rideStats(points);
  const speed = points.length ? Math.max(0, points[points.length - 1][3]) * 3.6 : 0;

  const last = points[points.length - 1];
  const progress = guide && last ? alongLine([last[1], last[0]], guide.geometry) : null;

  return (
    <View style={s.screen}>
      <BikeMap follow showUser={!!ride} line={points.map((p) => [p[1], p[0]])} guide={guide?.geometry} />
      <ScrollView style={{ flexGrow: 0, maxHeight: '55%' }} contentContainerStyle={s.content}>
        {progress && (progress.off_m > 100
          ? <Notice text={`Estás a ${progress.off_m > 1000 ? formatKm(progress.off_m) : `${Math.round(progress.off_m)} m`} de la ruta.`} />
          : <Notice tone="success" text={`En ruta · faltan ${formatKm(progress.left_m)}`} />)}
        {guide ? (
          <Button variant="ghost" title={`Quitar ruta: ${guide.name}`} onPress={() => choose(null)} />
        ) : (
          <Button variant="ghost" title="Seguir una ruta guardada" onPress={() => {
            setError(''); setPicking(!picking);
            listRoutes().then((r) => { setRoutes(r); if (!r.length) setInfo('Guarda primero una ruta en la pestaña Rutas.'); })
              .catch((e) => setError(errorText(e)));
          }} />
        )}
        {picking && !guide && routes.map((r) => (
          <Button key={r.id} variant="ghost" title={`${r.name} · ${formatKm(r.distance_m)}`} onPress={() => choose(r)} />
        ))}
        {ride && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Stat value={String(Math.round(speed))} label="km/h" />
            <Stat value={formatKm(stats.distance_m)} label="distancia" />
            <Stat value={formatDuration((Date.now() - Date.parse(ride.startedAt)) / 1000)} label="tiempo" />
          </View>
        )}
        <Notice text={error} />
        <Notice text={info} tone="success" />
        {ride ? <Button title="Finalizar recorrido" variant="danger" onPress={stop} loading={busy} />
          : <Button title="Iniciar recorrido" onPress={start} loading={busy} />}
        <Text style={s.muted}>No manipules el teléfono mientras conduces.</Text>
      </ScrollView>
    </View>
  );
}

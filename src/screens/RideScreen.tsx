import { useCallback, useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import BikeMap from '../components/BikeMap';
import { Button, Notice, errorText, s } from '../components/ui';
import { confirm } from '../lib/confirm';
import { formatDuration, formatKm, rideStats, TrackPoint } from '../lib/geo';
import { useUserId } from '../navigation/session';
import { finishRide } from '../services/rides';
import { ActiveRide, getActivePoints, getActiveRide, resumeTracking, startRide } from '../services/tracking';

export default function RideScreen() {
  const userId = useUserId();
  const [ride, setRide] = useState<ActiveRide | null>(null);
  const [points, setPoints] = useState<TrackPoint[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Recupera un recorrido en curso si la app se cerró.
  useFocusEffect(useCallback(() => {
    getActiveRide().then(async (active) => {
      if (active?.userId !== userId) return setRide(null);
      setRide(active);
      await resumeTracking();
    }).catch((e) => setError(errorText(e)));
  }, [userId]));

  useEffect(() => {
    if (!ride) return setPoints([]);
    const refresh = async () => {
      const current = await getActiveRide();
      if (current) setPoints(await getActivePoints(current));
    };
    refresh();
    const timer = setInterval(refresh, 3000);
    return () => clearInterval(timer);
  }, [ride]);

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
    setRide(null);
    setInfo(saved ? `Recorrido guardado: ${formatKm(saved.distance_m)}.` : 'No se detectó movimiento; no se guardó.');
  });

  const stats = rideStats(points);
  const speed = points.length ? Math.max(0, points[points.length - 1][3]) * 3.6 : 0;

  return (
    <View style={s.screen}>
      <BikeMap follow showUser={!!ride} line={points.map((p) => [p[1], p[0]])} />
      <View style={s.content}>
        {ride && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={s.title}>{Math.round(speed)} km/h</Text>
            <Text style={s.title}>{formatKm(stats.distance_m)}</Text>
            <Text style={s.title}>{formatDuration((Date.now() - Date.parse(ride.startedAt)) / 1000)}</Text>
          </View>
        )}
        <Notice text={error} />
        <Notice text={info} tone="success" />
        {ride ? <Button title="Finalizar recorrido" variant="danger" onPress={stop} loading={busy} />
          : <Button title="Iniciar recorrido" onPress={start} loading={busy} />}
        <Text style={s.muted}>No manipules el teléfono mientras conduces.</Text>
      </View>
    </View>
  );
}

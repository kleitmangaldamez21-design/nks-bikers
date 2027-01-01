import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import BikeMap from '../components/BikeMap';
import { Meter } from '../components/charts';
import { Button, Card, Notice, errorText, s } from '../components/ui';
import { confirm } from '../lib/confirm';
import { downloadText } from '../lib/download';
import { formatDuration, formatKm, rideStats } from '../lib/geo';
import { toGpx } from '../lib/gpx';
import { pointAt, stops } from '../lib/history';
import type { RootStack } from '../navigation';
import { useUserId } from '../navigation/session';
import { deleteRide, getRide, Ride } from '../services/rides';
import { colors, WARNING_COLOR } from '../theme';

const FRAMES = 150; // la reproducción completa dura unos 30 segundos

export default function RideDetailScreen({ route, navigation }: NativeStackScreenProps<RootStack, 'Recorrido'>) {
  const userId = useUserId();
  const [ride, setRide] = useState<Ride | null>(null);
  const [frame, setFrame] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getRide(userId, route.params.id).then(setRide).catch((e) => setError(errorText(e)));
  }, [userId, route.params.id]);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setFrame((f) => Math.min(FRAMES, (f ?? 0) + 1)), 200);
    return () => clearInterval(timer);
  }, [playing]);
  useEffect(() => { if (frame === FRAMES) setPlaying(false); }, [frame]);

  if (!ride) return <View style={[s.screen, s.content]}>{error ? <Notice text={error} /> : <ActivityIndicator color={colors.primary} />}</View>;

  const { track } = ride;
  const line = track.map((p): [number, number] => [p[1], p[0]]);
  const start = track[0][2];
  const span = track[track.length - 1][2] - start;
  const now = frame === null ? null : pointAt(track, start + (span * frame) / FRAMES);
  const halts = stops(track);
  const so_far = now ? rideStats(track.filter((p) => p[2] <= now[2])) : null;

  const play = () => {
    if (!playing && (frame === null || frame === FRAMES)) setFrame(0);
    setPlaying(!playing);
  };
  const remove = () => confirm('Eliminar recorrido', 'Esta acción no se puede deshacer.', 'Eliminar',
    () => deleteRide(userId, ride.id).then(() => navigation.goBack()).catch((e) => setError(errorText(e))));

  return (
    <View style={s.screen}>
      <View style={{ height: '45%' }}>
        <BikeMap line={line} markers={[line[0], line[line.length - 1]]}
          pois={[
            ...halts.map((h, i) => ({ id: `stop${i}`, name: `Parada de ${formatDuration(h.seconds)}`, lngLat: [h.lon, h.lat] as [number, number], color: WARNING_COLOR })),
            ...(now ? [{ id: 'now', name: 'Tu posición', lngLat: [now[1], now[0]] as [number, number], color: '#2E9BFF' }] : []),
          ]} />
      </View>
      <ScrollView contentContainerStyle={s.content}>
        <Text style={s.title}>{formatKm(ride.distance_m)}</Text>
        <Text style={s.text}>En movimiento: {formatDuration(ride.moving_s)} · total {formatDuration(span / 1000)}</Text>
        <Text style={s.text}>Velocidad máxima: {Math.round(ride.max_speed_kmh)} km/h</Text>
        <Card>
          <Button title={playing ? 'Pausar' : 'Reproducir recorrido'} onPress={play} />
          {now && (
            <>
              <Meter label={new Date(now[2]).toLocaleTimeString('es')} value={`${formatKm(so_far!.distance_m)}${now[3] >= 0 ? ` · ${Math.round(now[3] * 3.6)} km/h` : ''}`} part={frame! / FRAMES} />
              <Button variant="ghost" title="Quitar reproducción" onPress={() => { setPlaying(false); setFrame(null); }} />
            </>
          )}
        </Card>
        <Card>
          <Text style={s.muted}>Paradas de 2 minutos o más: {halts.length}</Text>
          {halts.map((h) => (
            <Text key={h.from} style={s.text}>{new Date(h.from).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })} · {formatDuration(h.seconds)}</Text>
          ))}
        </Card>
        <Notice text={error} />
        <Button variant="ghost" title="Exportar GPX" onPress={() => {
          try { downloadText(`recorrido-${ride.started_at.slice(0, 10)}.gpx`, 'application/gpx+xml', toGpx("Recorrido Nk's Bikers", line, track.map((p) => p[2]))); }
          catch (e) { setError(errorText(e)); }
        }} />
        <Button variant="danger" title="Eliminar recorrido" onPress={remove} />
      </ScrollView>
    </View>
  );
}

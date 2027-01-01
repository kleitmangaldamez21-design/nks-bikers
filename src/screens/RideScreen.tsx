import { useCallback, useEffect, useState } from 'react';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStack } from '../navigation';
import BikeMap from '../components/BikeMap';
import { HazardList, hazardPins, useHazards } from '../components/Hazards';
import ReportForm from '../components/ReportForm';
import WeatherCard from '../components/WeatherCard';
import { Button, Card, Notice, errorText, s } from '../components/ui';
import { confirm } from '../lib/confirm';
import { alongLine, etaSeconds, formatDuration, formatKm, rideStats, TrackPoint } from '../lib/geo';
import { mapLink } from '../lib/links';
import { activeGroupRide, checkIn } from '../services/groupRide';
import ContactButtons from '../components/ContactButtons';
import type { Contact } from '../lib/family';
import { familySos } from '../services/family';
import { getContacts } from '../services/sos';
import { useUserId } from '../navigation/session';
import { publishLive, stopPublishing } from '../services/live';
import { finishRide } from '../services/rides';
import { listRoutes, SavedRoute } from '../services/routes';
import { ActiveRide, getActivePoints, getActiveRide, resumeTracking, rideSeconds, setPaused, startRide, stopTracking } from '../services/tracking';

const Stat = ({ value, label }: { value: string; label: string }) => (
  <View style={{ alignItems: 'center', flex: 1 }}>
    <Text style={[s.title, { fontSize: 22 }]} numberOfLines={1}>{value}</Text>
    <Text style={s.muted}>{label}</Text>
  </View>
);

export default function RideScreen() {
  const userId = useUserId();
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const [ride, setRide] = useState<ActiveRide | null>(null);
  const [points, setPoints] = useState<TrackPoint[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [routes, setRoutes] = useState<SavedRoute[]>([]);
  const [guide, setGuide] = useState<SavedRoute | null>(null);
  const [picking, setPicking] = useState(false);
  const [groupRide, setGroupRide] = useState<string | null>(null);
  const [here, setHere] = useState<[number, number] | null>(null);
  const [reporting, setReporting] = useState(false);
  const [sos, setSos] = useState<{ contacts: Contact[]; text: string } | null>(null);

  useFocusEffect(useCallback(() => { activeGroupRide(userId).then(setGroupRide); }, [userId]));

  // Recupera un recorrido en curso si la app se cerró.
  useFocusEffect(useCallback(() => {
    getActiveRide().then(async (active) => {
      if (active?.userId !== userId) return setRide(null);
      setRide(active);
      if (!active.pausedAt) await resumeTracking();
    }).catch((e) => setError(errorText(e)));
  }, [userId]));

  // La ruta a seguir se conserva al recargar (también la que llega desde una salida).
  useFocusEffect(useCallback(() => {
    AsyncStorage.getItem(`ride:guide:${userId}`).then((raw) => setGuide(raw ? JSON.parse(raw) : null));
  }, [userId]));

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

  const togglePause = () => run(async () => {
    const pausing = !ride?.pausedAt;
    if (pausing) await stopTracking();
    setRide(await setPaused(pausing));
    if (!pausing) await resumeTracking();
  });

  // Prepara el mensaje; el envío lo hace la persona en WhatsApp.
  const prepareSos = () => run(async () => {
    let fix: { lat: number; lon: number; accuracy?: number | null; time: number } | null = null;
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (granted) {
        const { coords, timestamp } = await Location.getCurrentPositionAsync({});
        fix = { lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy, time: timestamp };
      }
    } catch { /* sin señal: se usa el último punto grabado */ }
    const lastPoint = points[points.length - 1];
    if (!fix && lastPoint) fix = { lat: lastPoint[0], lon: lastPoint[1], accuracy: lastPoint[4], time: lastPoint[2] };
    const where = fix
      ? `Mi ubicación a las ${new Date(fix.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${fix.accuracy ? ` (±${Math.round(fix.accuracy)} m)` : ''}: ${mapLink(fix.lat, fix.lon)}`
      : 'No pude obtener mi ubicación.';
    const text = `SOS: necesito ayuda. ${where}`;
    // En modo rodada, el grupo también ve la alerta.
    const groupRide = await activeGroupRide(userId);
    if (groupRide) await checkIn(userId, groupRide, 'help').catch(() => {});
    familySos(true);
    setSos({ contacts: await getContacts(userId), text });
  });

  // Posición para reportes y clima cuando no se está grabando (sin pedir permiso nuevo).
  useFocusEffect(useCallback(() => {
    Location.getForegroundPermissionsAsync().then(async ({ granted }) => {
      if (!granted) return;
      const { coords } = await Location.getCurrentPositionAsync({});
      setHere([coords.longitude, coords.latitude]);
    }).catch(() => {});
  }, []));
  const tail = points[points.length - 1];
  const position: [number, number] | null = tail ? [tail[1], tail[0]] : here;
  const { reports, hazards, reload } = useHazards(position, guide?.geometry ?? null);

  const stats = rideStats(points, ride?.pauses);
  const speed = points.length && !ride?.pausedAt ? Math.max(0, points[points.length - 1][3]) * 3.6 : 0;

  const last = points[points.length - 1];
  const progress = guide && last && ride ? alongLine([last[1], last[0]], guide.geometry) : null;
  const eta = guide && progress
    ? etaSeconds(points, progress.left_m, guide.distance_m / guide.duration_s, ride?.pauses)
    : null;
  // Formato corto ("6:32 pm") para que la hora quepa en una línea.
  const clock = (ms: number) => {
    const d = new Date(ms);
    return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'am' : 'pm'}`;
  };

  // Rodando van arriba, a la vista; detenido, debajo del botón para iniciar.
  const road = (
    <>
      <HazardList hazards={hazards} onChange={reload} alert={!!ride} />
      {position && <WeatherCard title="Clima cercano" onlyWarnings points={[
        { label: 'Ahora', lat: position[1], lon: position[0] },
        { label: 'En 2 horas', lat: position[1], lon: position[0], at: Date.now() + 2 * 3600_000 },
      ]} />}
    </>
  );

  return (
    <View style={s.screen}>
      <View style={{ flex: 1 }}>
        <BikeMap follow showUser={!!ride} line={points.map((p) => [p[1], p[0]])} guide={guide?.geometry} pois={hazardPins(reports)} />
        <Pressable accessibilityRole="button" accessibilityLabel="SOS: enviar mi ubicación" onPress={prepareSos} disabled={busy}
          style={({ pressed }) => [st.sos, pressed && { opacity: 0.7 }]}>
          <Text style={st.sosText}>SOS</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Reportar en la carretera" onPress={() => { setInfo(''); setReporting(true); }}
          style={({ pressed }) => [st.sos, st.report, pressed && { opacity: 0.7 }]}>
          <Text style={{ fontSize: 24 }}>⚠️</Text>
        </Pressable>
      </View>
      <ScrollView style={{ flexGrow: 0, maxHeight: '55%' }} contentContainerStyle={s.content}>
        {groupRide && <Button title="🏍️ Modo rodada activo: ver grupo" onPress={() => nav.navigate('Rodada', { id: groupRide })} />}
        <Button title="Seguridad y familia" variant="ghost" onPress={() => nav.navigate('Seguridad')} />
        {reporting && <ReportForm moving={!!ride && !ride.pausedAt && speed > 10}
          onDone={(sent) => { setReporting(false); if (sent) { setInfo('Reporte enviado. Gracias por avisar.'); reload(); } }} />}
        {ride && road}
        {sos && (
          <Card>
            <Text style={s.text}>{sos.text}</Text>
            <Text style={s.muted}>
              Debes tocar enviar en WhatsApp. No avisa a servicios de emergencia.
            </Text>
            <ContactButtons contacts={sos.contacts} text={sos.text} />
            <Button title="Cancelar" variant="ghost" onPress={() => { setSos(null); familySos(false); }} />
          </Card>
        )}
        {progress && eta && (progress.off_m > 100
          ? <Notice text={`Estás a ${progress.off_m > 1000 ? formatKm(progress.off_m) : `${Math.round(progress.off_m)} m`} de la ruta.`} />
          : progress.left_m < 60
            ? <Notice tone="success" text="Llegaste a tu destino." />
            : (
              <Card>
                <View style={{ flexDirection: 'row' }}>
                  <Stat value={formatDuration(eta.seconds)} label="falta" />
                  <Stat value={formatKm(progress.left_m)} label="por recorrer" />
                  <Stat value={ride?.pausedAt ? '--' : clock(Date.now() + eta.seconds * 1000)} label="llegada" />
                </View>
                <Text style={[s.muted, { textAlign: 'center' }]}>
                  {eta.live ? 'Según tu velocidad de los últimos minutos.' : 'Estimado de la ruta; se ajusta con tu velocidad.'}
                </Text>
              </Card>
            ))}
        {guide && !ride && <Notice tone="muted" text={`Ruta completa: ${formatKm(guide.distance_m)} · ${formatDuration(guide.duration_s)} estimados`} />}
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
            <Stat value={formatDuration(rideSeconds(ride))} label="tiempo" />
          </View>
        )}
        <Notice text={error} />
        <Notice text={info} tone="success" />
        {ride?.pausedAt && <Notice tone="muted" text="Recorrido en pausa: no se está grabando." />}
        {ride ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button variant="ghost" title={ride.pausedAt ? 'Reanudar' : 'Pausar'} onPress={togglePause} disabled={busy} /></View>
            <View style={{ flex: 1 }}><Button title="Finalizar" variant="danger" onPress={stop} loading={busy} /></View>
          </View>
        ) : <Button title="Iniciar recorrido" onPress={start} loading={busy} />}
        {!ride && road}
        <Text style={s.muted}>No manipules el teléfono mientras conduces.</Text>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  sos: { position: 'absolute', right: 12, top: 12, width: 56, height: 56, borderRadius: 28, backgroundColor: '#C42B1C', borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  report: { top: 80, backgroundColor: '#fff', borderColor: '#B26A00' },
  sosText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});

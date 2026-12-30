import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Card, Notice, errorText, s } from '../components/ui';
import { ago, formatDuration, formatKm } from '../lib/geo';
import { dailyDistance, startOfDay, startOfMonth, totals } from '../lib/stats';
import type { RootStack } from '../navigation';
import { useUserId } from '../navigation/session';
import { loadChecklist } from '../services/checklist';
import { EventSummary, listEvents, when } from '../services/events';
import { Club, loadClub, loadRiders, Rider } from '../services/live';
import { listRides, RideSummary } from '../services/rides';
import { getActiveRide } from '../services/tracking';
import { colors } from '../theme';

type Period = 'day' | 'week' | 'month';
const PERIODS: [Period, string][] = [['day', 'Hoy'], ['week', '7 días'], ['month', 'Mes']];
const THRESHOLDS = [2, 5, 10];
const THRESHOLD_KEY = 'home:lost-after-min';

const Figure = ({ value, label }: { value: string; label: string }) => (
  <View style={{ width: '50%', paddingVertical: 8 }}>
    <Text style={[s.title, { fontSize: 22 }]}>{value}</Text>
    <Text style={s.muted}>{label}</Text>
  </View>
);

export default function HomeScreen() {
  const userId = useUserId();
  const nav = useNavigation<NativeStackNavigationProp<RootStack & { Rodar: undefined; 'En vivo': undefined; Salidas: undefined }>>();
  const [period, setPeriod] = useState<Period>('week');
  const [rides, setRides] = useState<RideSummary[] | null>(null);
  const [club, setClub] = useState<Club | null>(null);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [next, setNext] = useState<EventSummary | null>(null);
  const [checklist, setChecklist] = useState('');
  const [lostAfter, setLostAfter] = useState(5);
  const [error, setError] = useState('');

  // Si la app se reabre con un recorrido en curso, vuelve a Rodar para seguir grabando.
  useEffect(() => {
    getActiveRide().then((active) => { if (active?.userId === userId) nav.navigate('Rodar'); });
    AsyncStorage.getItem(THRESHOLD_KEY).then((v) => v && setLostAfter(Number(v)));
  }, [userId, nav]);

  // Cada bloque carga por separado: si uno falla, los demás se muestran.
  const loadGroup = useCallback(async () => {
    try {
      const current = await loadClub();
      setClub(current);
      setRiders(current ? await loadRiders() : []);
      setError('');
    } catch (e) { setError(errorText(e)); }
  }, []);

  useFocusEffect(useCallback(() => {
    listRides(userId).then((r) => setRides(r.rides)).catch((e) => setError(errorText(e)));
    listEvents().then((list) => setNext(list.find((e) => Date.parse(e.starts_at) > Date.now() - 12 * 3600_000 && e.my_going) ?? null)).catch(() => {});
    loadChecklist(userId).then((l) => setChecklist(`${l.items.filter((i) => i.done).length} de ${l.items.length}`)).catch(() => {});
    loadGroup();
    const timer = setInterval(loadGroup, 15000);
    return () => clearInterval(timer);
  }, [userId, loadGroup]));

  const chooseThreshold = (min: number) => {
    setLostAfter(min);
    AsyncStorage.setItem(THRESHOLD_KEY, String(min));
  };

  const now = new Date();
  const from = period === 'day' ? startOfDay(now) : period === 'week' ? startOfDay(now, 6) : startOfMonth(now);
  const mine = totals(rides ?? [], from);
  const days = dailyDistance(rides ?? [], now);
  const max = Math.max(1, ...days.map((d) => d.distance_m));
  const thisMonth = totals(rides ?? [], startOfMonth(now)).distance_m;
  const lastMonth = totals(rides ?? [], startOfMonth(now, 1), startOfMonth(now)).distance_m;

  // La ubicación se borra al finalizar: si hay una antigua, ese miembro dejó de transmitir.
  const minutes = (r: Rider) => (Date.now() - Date.parse(r.updated_at!)) / 60000;
  const located = riders.filter((r) => r.updated_at);
  const riding = located.filter((r) => minutes(r) < lostAfter);
  const stopped = riding.filter((r) => (r.speed_kmh ?? 0) < 3);
  const lost = located.filter((r) => minutes(r) >= lostAfter);
  const name = (r: Rider) => r.display_name || 'Sin nombre';

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Button title="Iniciar recorrido" onPress={() => nav.navigate('Rodar')} />
      <Notice text={error} />

      <Card>
        <Text style={s.title}>Mi actividad</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {PERIODS.map(([key, label]) => (
            <View key={key} style={{ flex: 1 }}>
              <Button title={label} variant={period === key ? 'primary' : 'ghost'} onPress={() => setPeriod(key)} />
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Figure value={formatKm(mine.distance_m)} label="distancia" />
          <Figure value={String(mine.count)} label={mine.count === 1 ? 'recorrido' : 'recorridos'} />
          <Figure value={formatDuration(mine.moving_s)} label="en movimiento" />
          <Figure value={formatDuration(mine.stopped_s)} label="detenido o sin señal" />
          <Figure value={`${Math.round(mine.avg_speed_kmh)} km/h`} label="velocidad promedio" />
          <Figure value={`${Math.round(mine.max_speed_kmh)} km/h`} label="velocidad máxima" />
          <Figure value={formatKm(mine.longest_m)} label="recorrido más largo" />
        </View>
      </Card>

      <Card>
        <Text style={s.muted}>Kilómetros de los últimos 7 días</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 6 }}>
          {days.map((d) => (
            <View key={d.date.getTime()} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}
              accessibilityLabel={`${d.date.toLocaleDateString('es')}: ${formatKm(d.distance_m)}`}>
              <Text style={[s.muted, { fontSize: 10 }]}>{d.distance_m ? (d.distance_m / 1000).toFixed(d.distance_m < 9950 ? 1 : 0) : ''}</Text>
              <View style={{ width: '100%', borderRadius: 4, height: Math.max(3, (d.distance_m / max) * 80), backgroundColor: d.distance_m ? colors.primary : colors.soft }} />
              <Text style={[s.muted, { fontSize: 10 }]}>{d.date.toLocaleDateString('es', { weekday: 'short' })}</Text>
            </View>
          ))}
        </View>
        <Text style={s.muted}>Este mes {formatKm(thisMonth)} · mes anterior {formatKm(lastMonth)}</Text>
        {rides?.length === 0 && <Text style={s.muted}>Graba tu primer recorrido para ver tus estadísticas.</Text>}
      </Card>

      <Card>
        <Text style={s.title}>Mi club ahora</Text>
        {!club ? <Text style={s.muted}>Aún no estás en un club.</Text> : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              <Figure value={String(riders.length + 1)} label="miembros" />
              <Figure value={String(riding.length)} label="en ruta compartiendo" />
              <Figure value={String(stopped.length)} label="detenidos" />
              <Figure value={String(lost.length)} label="sin señal" />
            </View>
            {lost.map((r) => <Text key={r.user_id} style={{ color: colors.danger }}>Sin señal: {name(r)} · {ago(r.updated_at!)}</Text>)}
            {stopped.map((r) => <Text key={r.user_id} style={s.text}>Detenido: {name(r)}</Text>)}
            <Text style={s.muted}>Avisar “sin señal” después de:</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {THRESHOLDS.map((m) => (
                <View key={m} style={{ flex: 1 }}>
                  <Button title={`${m} min`} variant={lostAfter === m ? 'primary' : 'ghost'} onPress={() => chooseThreshold(m)} />
                </View>
              ))}
            </View>
          </>
        )}
        <Button variant="ghost" title={club ? 'Ver mapa en vivo' : 'Crear o unirme a un club'} onPress={() => nav.navigate('En vivo')} />
      </Card>

      <Pressable accessibilityRole="button" onPress={() => (next ? nav.navigate('Salida', { id: next.id }) : nav.navigate('Salidas'))}>
        <Card>
          <Text style={s.muted}>Próxima salida</Text>
          <Text style={s.text}>{next ? `${next.title} · ${when(next.starts_at)}` : 'No tienes salidas confirmadas. Toca para ver o crear.'}</Text>
        </Card>
      </Pressable>
      <Button variant="ghost" title={`Checklist antes de salir${checklist ? ` · ${checklist}` : ''}`} onPress={() => nav.navigate('Checklist')} />
    </ScrollView>
  );
}

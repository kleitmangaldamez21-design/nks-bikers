import { useCallback, useEffect, useState } from 'react';
import Feather from '@expo/vector-icons/Feather';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, ScrollView, Text, View } from 'react-native';
import AlertsCard from '../components/AlertsCard';
import { Columns, Heading, Meter, Split, Tile } from '../components/charts';
import { Button, Card, Notice, errorText, s } from '../components/ui';
import { ago, formatDuration, formatKm } from '../lib/geo';
import { dailyDistance, startOfDay, startOfMonth, totals } from '../lib/stats';
import type { RootStack } from '../navigation';
import { useUserId } from '../navigation/session';
import { loadChecklist } from '../services/checklist';
import { MONTH_TARGETS } from '../lib/achievements';
import { targetKey } from './AchievementsScreen';
import { activeGroupRide } from '../services/groupRide';
import { EventSummary, listEvents, when } from '../services/events';
import { Club, loadClub, loadRiders, Rider } from '../services/live';
import { listRides, RideSummary } from '../services/rides';
import { getActiveRide } from '../services/tracking';
import { colors, WARNING_COLOR } from '../theme';

type Period = 'day' | 'week' | 'month';
const PERIODS: [Period, string][] = [['day', 'Hoy'], ['week', '7 días'], ['month', 'Mes']];
const THRESHOLDS = [2, 5, 10];
const THRESHOLD_KEY = 'home:lost-after-min';

export default function HomeScreen() {
  const userId = useUserId();
  const nav = useNavigation<NativeStackNavigationProp<RootStack & { Rodar: undefined; 'En vivo': undefined; Salidas: undefined }>>();
  const [period, setPeriod] = useState<Period>('week');
  const [rides, setRides] = useState<RideSummary[] | null>(null);
  const [club, setClub] = useState<Club | null>(null);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [next, setNext] = useState<EventSummary | null>(null);
  const [checklist, setChecklist] = useState({ done: 0, total: 0 });
  const [day, setDay] = useState(6);
  const [monthTarget, setMonthTarget] = useState<number>(MONTH_TARGETS[0]);
  const [groupRide, setGroupRide] = useState<string | null>(null);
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
    loadChecklist(userId).then((l) => setChecklist({ done: l.items.filter((i) => i.done).length, total: l.items.length })).catch(() => {});
    activeGroupRide(userId).then(setGroupRide);
    AsyncStorage.getItem(targetKey(userId)).then((v) => v && setMonthTarget(Number(v)));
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
  const thisMonth = totals(rides ?? [], startOfMonth(now)).distance_m;
  const lastMonth = totals(rides ?? [], startOfMonth(now, 1), startOfMonth(now)).distance_m;

  // La ubicación se borra al finalizar: si hay una antigua, ese miembro dejó de transmitir.
  const minutes = (r: Rider) => (Date.now() - Date.parse(r.updated_at!)) / 60000;
  const located = riders.filter((r) => r.updated_at);
  const riding = located.filter((r) => minutes(r) < lostAfter);
  const stopped = riding.filter((r) => (r.speed_kmh ?? 0) < 3);
  const lost = located.filter((r) => minutes(r) >= lostAfter);
  const name = (r: Rider) => r.display_name || 'Sin nombre';
  const others = riders.length - located.length;
  const status = (r: Rider) => !r.updated_at ? { color: colors.border, text: 'sin compartir' }
    : minutes(r) >= lostAfter ? { color: colors.danger, text: `sin señal · ${ago(r.updated_at)}` }
      : (r.speed_kmh ?? 0) < 3 ? { color: WARNING_COLOR, text: 'detenido' }
        : { color: colors.success, text: `en ruta · ${Math.round(r.speed_kmh ?? 0)} km/h` };
  const kmText = (m: number) => (m ? (m / 1000).toFixed(m < 9950 ? 1 : 0) : '0');
  const monthMax = Math.max(1, thisMonth, lastMonth);
  const speedMax = Math.max(1, mine.max_speed_kmh, mine.avg_speed_kmh);
  const startsAt = next ? new Date(next.starts_at) : null;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      {groupRide && <Button title="🏍️ Modo rodada activo: ver grupo" onPress={() => nav.navigate('Rodada', { id: groupRide })} />}
      <Button title="Iniciar recorrido" onPress={() => nav.navigate('Rodar')} />
      <Notice text={error} />
      <AlertsCard />

      <Card>
        <Heading icon="activity" title="Mi actividad" />
        <View style={{ flexDirection: 'row', backgroundColor: colors.soft, borderRadius: 22, padding: 4 }}>
          {PERIODS.map(([key, label]) => (
            <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: period === key }} onPress={() => setPeriod(key)}
              style={{ flex: 1, paddingVertical: 8, borderRadius: 18, alignItems: 'center', backgroundColor: period === key ? colors.ink : 'transparent' }}>
              <Text style={{ fontWeight: '600', color: period === key ? colors.inkText : colors.muted }}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ alignItems: 'center', paddingVertical: 8 }}>
          <Text style={{ color: colors.text, fontSize: 48, fontWeight: '800', letterSpacing: -1.5 }}>{formatKm(mine.distance_m)}</Text>
          <Text style={s.muted}>distancia recorrida</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Tile icon="flag" value={String(mine.count)} label={mine.count === 1 ? 'recorrido' : 'recorridos'} />
          <Tile icon="trending-up" value={formatKm(mine.longest_m)} label="el más largo" />
        </View>
        <Text style={[s.muted, { marginTop: 4 }]}>Tiempo</Text>
        <Split segments={[
          { label: 'en movimiento', value: mine.moving_s, text: formatDuration(mine.moving_s), color: colors.primary, icon: 'navigation' },
          { label: 'detenido o sin señal', value: mine.stopped_s, text: formatDuration(mine.stopped_s), color: colors.muted, icon: 'pause' },
        ]} />
        <Text style={[s.muted, { marginTop: 4 }]}>Velocidad</Text>
        <Meter label="Promedio" value={`${Math.round(mine.avg_speed_kmh)} km/h`} part={mine.avg_speed_kmh / speedMax} />
        <Meter label="Máxima" value={`${Math.round(mine.max_speed_kmh)} km/h`} part={mine.max_speed_kmh / speedMax} />
      </Card>

      <Card>
        <Heading icon="bar-chart-2" title="Kilómetros" />
        <Text style={s.muted}>Últimos 7 días · toca una columna</Text>
        <Columns selected={day} onSelect={setDay} data={days.map((d) => ({
          label: d.date.toLocaleDateString('es', { weekday: 'short' }).replace('.', ''),
          full: d.date.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }),
          value: d.distance_m, text: kmText(d.distance_m),
        }))} />
        <Meter label="Este mes" value={formatKm(thisMonth)} part={thisMonth / monthMax} />
        <Meter label="Mes anterior" value={formatKm(lastMonth)} part={lastMonth / monthMax} color={colors.muted} />
        {rides?.length === 0 && <Text style={s.muted}>Graba tu primer recorrido para ver tus estadísticas.</Text>}
      </Card>

      <Pressable accessibilityRole="button" accessibilityLabel="Viajes y gastos" onPress={() => nav.navigate('Viajes')}>
        <Card>
          <Heading icon="briefcase" title="Viajes y gastos" />
          <Text style={s.muted}>Etapas, presupuesto, gastos divididos e informe.</Text>
        </Card>
      </Pressable>

      <Pressable accessibilityRole="button" accessibilityLabel="Mi garaje" onPress={() => nav.navigate('Mi garaje')}>
        <Card>
          <Heading icon="tool" title="Mi garaje" />
          <Text style={s.muted}>Motos, mantenimiento y documentos.</Text>
        </Card>
      </Pressable>

      <Pressable accessibilityRole="button" accessibilityLabel="Retos y logros" onPress={() => nav.navigate('Retos')}>
        <Card>
          <Heading icon="award" title="Retos y logros" />
          <Meter label={`Meta del mes: ${monthTarget} km`} value={`${Math.floor(thisMonth / 1000)} km`}
            part={thisMonth / 1000 / monthTarget} color={thisMonth / 1000 >= monthTarget ? colors.success : colors.primary} />
          <Text style={s.muted}>Toca para ver tus retos y medallas.</Text>
        </Card>
      </Pressable>

      <Pressable accessibilityRole="button" accessibilityLabel="Pasaporte de Rutas" onPress={() => nav.navigate('Misiones')}>
        <Card>
          <Heading icon="flag" title="Pasaporte de Rutas" />
          <Text style={s.muted}>Misiones en moto por Centroamérica: complétalas y junta sellos.</Text>
        </Card>
      </Pressable>

      <Pressable accessibilityRole="button" accessibilityLabel="Pasaporte motociclista" onPress={() => nav.navigate('Pasaporte')}>
        <Card>
          <Heading icon="map" title="Pasaporte motociclista" />
          <Text style={s.muted}>Los municipios que ya recorriste en El Salvador, Guatemala, Honduras, Nicaragua y Costa Rica.</Text>
        </Card>
      </Pressable>

      <Pressable accessibilityRole="button" accessibilityLabel="Comunidad" onPress={() => nav.navigate('Comunidad')}>
        <Card>
          <Heading icon="globe" title="Comunidad" />
          <Text style={s.muted}>Muro del club, clasificación, rutas, lugares y fotos.</Text>
        </Card>
      </Pressable>

      <Card>
        <Heading icon="users" title="Mi club ahora" />
        {!club ? <Text style={s.muted}>Aún no estás en un club.</Text> : (
          <>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Tile icon="users" value={String(riders.length + 1)} label="miembros" />
              <Tile icon="radio" value={String(riding.length)} label="en ruta compartiendo" />
            </View>
            <Split segments={[
              { label: 'en movimiento', value: riding.length - stopped.length, text: String(riding.length - stopped.length), color: colors.success, icon: 'navigation' },
              { label: 'detenidos', value: stopped.length, text: String(stopped.length), color: WARNING_COLOR, icon: 'pause-circle' },
              { label: 'sin señal', value: lost.length, text: String(lost.length), color: colors.danger, icon: 'wifi-off' },
              { label: 'sin compartir', value: others, text: String(others), color: colors.border, icon: 'eye-off' },
            ]} />
            {riders.map((r) => (
              <View key={r.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 38, height: 38, borderRadius: 19, borderWidth: 3, borderColor: status(r).color, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{name(r).charAt(0).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.text}>{name(r)}</Text>
                  <Text style={s.muted}>{status(r).text}</Text>
                </View>
              </View>
            ))}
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
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 56, height: 56, borderRadius: 14, backgroundColor: startsAt ? colors.primary : colors.soft, alignItems: 'center', justifyContent: 'center' }}>
            {startsAt ? (
              <>
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 20 }}>{startsAt.getDate()}</Text>
                <Text style={{ color: '#fff', fontSize: 11 }}>{startsAt.toLocaleDateString('es', { month: 'short' }).replace('.', '')}</Text>
              </>
            ) : <Feather name="calendar" size={22} color={colors.muted} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.muted}>Próxima salida</Text>
            <Text style={s.text}>{next ? `${next.title} · ${when(next.starts_at)}` : 'No tienes salidas confirmadas. Toca para ver o crear.'}</Text>
          </View>
          <Feather name="chevron-right" size={20} color={colors.muted} />
        </Card>
      </Pressable>

      <Pressable accessibilityRole="button" accessibilityLabel="Checklist antes de salir" onPress={() => nav.navigate('Checklist')}>
        <Card>
          <Heading icon="check-square" title="Checklist antes de salir" />
          <Meter label={checklist.total && checklist.done === checklist.total ? 'Listo para rodar' : 'Revisado'} value={`${checklist.done} de ${checklist.total}`}
            part={checklist.total ? checklist.done / checklist.total : 0}
            color={checklist.total && checklist.done === checklist.total ? colors.success : colors.primary} />
        </Card>
      </Pressable>
    </ScrollView>
  );
}

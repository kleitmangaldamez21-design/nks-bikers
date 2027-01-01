// Estadísticas del año, rutas frecuentes y rendimiento de combustible.
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { formatDuration, formatKm } from '../lib/geo';
import { frequentRoutes } from '../lib/history';
import { realKmPerL } from '../lib/money';
import { totals } from '../lib/stats';
import type { RootStack } from '../navigation';
import { rideEnds, RideSummary } from '../services/rides';
import { MyExpense, myExpenses } from '../services/trips';
import { Columns, Heading, Tile } from './charts';
import { Card, s } from './ui';

export default function RideSummaryCard({ rides }: { rides: RideSummary[] }) {
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [ends, setEnds] = useState<Awaited<ReturnType<typeof rideEnds>>>([]);
  const [fuel, setFuel] = useState<MyExpense[]>([]);

  useFocusEffect(useCallback(() => {
    rideEnds().then(setEnds).catch(() => {});
    myExpenses().then((list) => setFuel(list.filter((e) => e.category === 'fuel' && e.liters))).catch(() => {});
  }, []));

  const t = totals(rides, new Date(year, 0, 1), new Date(year + 1, 0, 1));
  const months = Array.from({ length: 12 }, (_, i) => {
    const distance = totals(rides, new Date(year, i, 1), new Date(year, i + 1, 1)).distance_m;
    const date = new Date(year, i, 1);
    return {
      label: date.toLocaleDateString('es', { month: 'narrow' }), full: date.toLocaleDateString('es', { month: 'long', year: 'numeric' }),
      value: distance, text: distance ? String(Math.round(distance / 1000)) : '0',
    };
  });
  const frequent = frequentRoutes(ends);

  // Rendimiento: desde la primera carga anotada, los litros siguientes cubren los km grabados.
  const loads = [...fuel].sort((a, b) => a.spent_on.localeCompare(b.spent_on));
  const since = loads.length > 1 ? new Date(`${loads[0].spent_on}T00:00:00`) : null;
  const kmPerL = since ? realKmPerL(totals(rides, since).distance_m / 1000, loads.slice(1).map((e) => ({ liters: Number(e.liters) }))) : null;

  const step = (delta: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={delta < 0 ? 'Año anterior' : 'Año siguiente'} hitSlop={12}
      disabled={delta > 0 && year >= now.getFullYear()} onPress={() => setYear(year + delta)}>
      <Text style={[s.title, delta > 0 && year >= now.getFullYear() && { opacity: 0.3 }]}>{delta < 0 ? '‹' : '›'}</Text>
    </Pressable>
  );

  return (
    <Card>
      <Heading icon="bar-chart-2" title="Resumen anual" />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        {step(-1)}<Text style={s.text}>{year}</Text>{step(1)}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Tile icon="map" value={formatKm(t.distance_m)} label="en el año" />
        <Tile icon="flag" value={String(t.count)} label={t.count === 1 ? 'recorrido' : 'recorridos'} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Tile icon="clock" value={formatDuration(t.moving_s)} label="en movimiento" />
        <Tile icon="pause" value={formatDuration(t.stopped_s)} label="detenido o sin señal" />
      </View>
      <Text style={s.muted}>Promedio {Math.round(t.avg_speed_kmh)} km/h · máxima {Math.round(t.max_speed_kmh)} km/h</Text>
      <Columns selected={month} onSelect={setMonth} data={months} />
      {kmPerL !== null && <Text style={s.text}>Rendimiento aproximado: {kmPerL.toFixed(1)} km por litro</Text>}
      {frequent.length > 0 && <Text style={s.muted}>Rutas que más repites</Text>}
      {frequent.map((f) => (
        <Pressable key={f.sample.id} accessibilityRole="button" onPress={() => nav.navigate('Recorrido', { id: f.sample.id })}>
          <Text style={s.text}>{f.times} veces · {formatKm(f.sample.distance_m)} · última {new Date(f.sample.started_at).toLocaleDateString('es')}</Text>
        </Pressable>
      ))}
    </Card>
  );
}

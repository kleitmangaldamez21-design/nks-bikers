import { useCallback, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, Text } from 'react-native';
import { formatDuration, formatKm } from '../../lib/geo';
import type { RootStack } from '../../navigation';
import { listShared, SharedRoute } from '../../services/community';
import Chips from '../Chips';
import { Card, Notice, errorText, s } from '../ui';

type Order = 'recent' | 'scenery' | 'road' | 'overall';

export const scoreLine = (r: SharedRoute) => (r.ratings
  ? [`🏞️ ${r.scenery}`, `🛣️ ${r.road}`, `⛰️ ${r.difficulty}`,
    r.safety != null && `🛡️ ${r.safety}`, r.services != null && `⛽ ${r.services}`, r.overall != null && `⭐ ${r.overall}`,
  ].filter(Boolean).join('  ·  ') + `  (${r.ratings})`
  : 'Sin calificaciones todavía');

export default function SharedRoutes() {
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const [routes, setRoutes] = useState<SharedRoute[]>();
  const [order, setOrder] = useState<Order>('recent');
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    listShared().then((r) => { setRoutes(r); setError(''); }).catch((e) => setError(errorText(e)));
  }, []));

  if (!routes) return <Notice text={error || 'Cargando…'} tone={error ? 'danger' : 'muted'} />;
  const shown = order === 'recent' ? routes : [...routes].sort((a, b) => (b[order] ?? 0) - (a[order] ?? 0));

  return (
    <>
      <Notice text={error} />
      <Chips<Order> value={order} onChange={setOrder} options={[['recent', 'Recientes'], ['scenery', 'Mejor paisaje'], ['road', 'Mejor carretera'],
        ...(routes.some((r) => r.extended) ? [['overall', 'Mejor experiencia'] as [Order, string]] : [])]} />
      <Text style={s.muted}>🏞️ paisaje · 🛣️ estado de la carretera · ⛰️ dificultad · 🛡️ seguridad · ⛽ servicios · ⭐ experiencia (1 a 5)</Text>
      {shown.length === 0 && <Text style={s.text}>Aún no hay rutas compartidas. Publica la primera desde la pestaña Rutas.</Text>}
      {shown.map((r) => (
        <Pressable key={r.id} accessibilityRole="button" onPress={() => nav.navigate('Ruta compartida', { id: r.id })}>
          <Card>
            <Text style={s.text}>{r.name}</Text>
            <Text style={s.muted}>{formatKm(r.distance_m)} · {formatDuration(r.duration_s)} · de {r.mine ? 'ti' : r.author}</Text>
            <Text style={s.muted}>{scoreLine(r)}</Text>
          </Card>
        </Pressable>
      ))}
    </>
  );
}

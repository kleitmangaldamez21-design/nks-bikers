import { useCallback, useState } from 'react';
import { FlatList, Pressable, Text } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import RideSummaryCard from '../components/RideSummaryCard';
import { Card, Notice, errorText, s } from '../components/ui';
import { formatDuration, formatKm } from '../lib/geo';
import { useUserId } from '../navigation/session';
import type { RootStack } from '../navigation';
import { listRides, RideSummary } from '../services/rides';

export default function HistoryScreen() {
  const userId = useUserId();
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const [rides, setRides] = useState<RideSummary[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    listRides(userId)
      .then((r) => { setRides(r.rides); setMessage(r.offline ? 'Sin conexión: solo se muestran recorridos pendientes.' : ''); })
      .catch((e) => setMessage(errorText(e)))
      .finally(() => setLoading(false));
  }, [userId]);
  useFocusEffect(load);

  return (
    <FlatList style={s.screen} contentContainerStyle={s.content} data={rides} keyExtractor={(r) => r.id}
      refreshing={loading} onRefresh={load}
      ListHeaderComponent={<><Notice text={message} tone="muted" />{rides.length > 0 && <RideSummaryCard rides={rides} />}</>}
      ListEmptyComponent={loading ? <></> : <Text style={s.muted}>Aún no tienes recorridos.</Text>}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" onPress={() => nav.navigate('Recorrido', { id: item.id })}>
          <Card>
            <Text style={s.text}>{new Date(item.started_at).toLocaleString()}</Text>
            <Text style={s.muted}>{formatKm(item.distance_m)} · {formatDuration(item.moving_s)} en movimiento{item.pending ? ' · pendiente de subir' : ''}</Text>
          </Card>
        </Pressable>
      )} />
  );
}

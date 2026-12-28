import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import BikeMap from '../components/BikeMap';
import { Button, Notice, errorText, s } from '../components/ui';
import { formatDuration, formatKm } from '../lib/geo';
import type { RootStack } from '../navigation';
import { useUserId } from '../navigation/session';
import { deleteRide, getRide, Ride } from '../services/rides';
import { colors } from '../theme';

export default function RideDetailScreen({ route, navigation }: NativeStackScreenProps<RootStack, 'Recorrido'>) {
  const userId = useUserId();
  const [ride, setRide] = useState<Ride | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getRide(userId, route.params.id).then(setRide).catch((e) => setError(errorText(e)));
  }, [userId, route.params.id]);

  if (!ride) return <View style={[s.screen, s.content]}>{error ? <Notice text={error} /> : <ActivityIndicator color={colors.primary} />}</View>;

  const line = ride.track.map((p): [number, number] => [p[1], p[0]]);
  const remove = () => Alert.alert('Eliminar recorrido', 'Esta acción no se puede deshacer.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Eliminar', style: 'destructive', onPress: () => deleteRide(userId, ride.id).then(() => navigation.goBack()).catch((e) => setError(errorText(e))) },
  ]);

  return (
    <View style={s.screen}>
      <BikeMap line={line} markers={[line[0], line[line.length - 1]]} />
      <View style={s.content}>
        <Text style={s.title}>{formatKm(ride.distance_m)}</Text>
        <Text style={s.text}>En movimiento: {formatDuration(ride.moving_s)}</Text>
        <Text style={s.text}>Velocidad máxima: {Math.round(ride.max_speed_kmh)} km/h</Text>
        <Notice text={error} />
        <Button variant="danger" title="Eliminar recorrido" onPress={remove} />
      </View>
    </View>
  );
}

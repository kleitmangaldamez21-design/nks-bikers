import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Location from 'expo-location';
import BikeMap from '../components/BikeMap';
import { Button, Card, Field, Notice, errorText, s } from '../components/ui';
import { formatDuration, formatKm } from '../lib/geo';
import { calculateRoute, deleteRoute, listRoutes, LngLat, PlannedRoute, saveRoute, SavedRoute } from '../services/routes';

export default function RoutesScreen() {
  const [points, setPoints] = useState<LngLat[]>([]);
  const [route, setRoute] = useState<PlannedRoute | null>(null);
  const [saved, setSaved] = useState<SavedRoute[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(() => {
    listRoutes().then(setSaved).catch((e) => setError(errorText(e)));
  }, []);
  useFocusEffect(refresh);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  const addPoint = (p: LngLat) => {
    if (points.length >= 25) return setError('Máximo 25 puntos.');
    setPoints([...points, p]); setRoute(null);
  };

  const useMyLocation = () => run(async () => {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) throw new Error('Permite la ubicación para usar tu posición.');
    const { coords } = await Location.getCurrentPositionAsync({});
    setPoints([[coords.longitude, coords.latitude], ...points].slice(0, 25) as LngLat[]);
    setRoute(null);
  });

  return (
    <View style={s.screen}>
      <View style={{ height: '45%' }}>
        <BikeMap line={route?.coordinates} markers={points} onLongPress={addPoint} />
      </View>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Text style={s.muted}>Mantén presionado el mapa para marcar inicio, paradas y destino. Puntos: {points.length}</Text>
        <Notice text={error} />
        <Button variant="ghost" title="Agregar mi ubicación como inicio" onPress={useMyLocation} disabled={busy} />
        <Button title="Calcular ruta" loading={busy} disabled={points.length < 2}
          onPress={() => run(async () => setRoute(await calculateRoute(points)))} />
        {points.length > 0 && <Button variant="ghost" title="Limpiar" onPress={() => { setPoints([]); setRoute(null); }} />}
        {route && (
          <Card>
            <Text style={s.title}>{formatKm(route.distance_m)} · {formatDuration(route.duration_s)}</Text>
            <Text style={s.muted}>Estimado con perfil de automóvil.</Text>
            <Field label="Nombre de la ruta" value={name} onChangeText={setName} maxLength={80} />
            <Button title="Guardar ruta" disabled={!name.trim()} loading={busy}
              onPress={() => run(async () => { await saveRoute(name.trim(), route); setName(''); refresh(); })} />
          </Card>
        )}
        {saved.map((r) => (
          <Card key={r.id}>
            <Pressable accessibilityRole="button" onPress={() => {
              setPoints([r.geometry[0], r.geometry[r.geometry.length - 1]]);
              setRoute({ coordinates: r.geometry, distance_m: r.distance_m, duration_s: r.duration_s });
            }}>
              <Text style={s.text}>{r.name}</Text>
              <Text style={s.muted}>{formatKm(r.distance_m)} · {formatDuration(r.duration_s)} · toca para ver</Text>
            </Pressable>
            <Button variant="danger" title="Eliminar" onPress={() => Alert.alert('Eliminar ruta', r.name, [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Eliminar', style: 'destructive', onPress: () => run(async () => { await deleteRoute(r.id); refresh(); }) },
            ])} />
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}

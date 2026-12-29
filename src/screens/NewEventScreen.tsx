import { useEffect, useState } from 'react';
import * as Location from 'expo-location';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScrollView, Text, View } from 'react-native';
import DateTimeField from '../components/DateTimeField';
import { Button, Card, Field, Notice, errorText, s } from '../components/ui';
import { formatKm } from '../lib/geo';
import type { RootStack } from '../navigation';
import { createEvent, Level, LEVELS } from '../services/events';
import { Place, searchPlaces } from '../services/places';
import { listRoutes, LngLat, SavedRoute } from '../services/routes';

export default function NewEventScreen({ navigation }: NativeStackScreenProps<RootStack, 'Nueva salida'>) {
  const [title, setTitle] = useState('');
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<Place[]>([]);
  const [meet, setMeet] = useState<{ name: string; lngLat: LngLat } | null>(null);
  const [date, setDate] = useState('');
  const [level, setLevel] = useState<Level>('Principiante');
  const [notes, setNotes] = useState('');
  const [routes, setRoutes] = useState<SavedRoute[]>([]);
  const [route, setRoute] = useState<SavedRoute | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { listRoutes().then(setRoutes).catch((e) => setError(errorText(e))); }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  const search = () => run(async () => {
    const found = await searchPlaces(query.trim(), [-89.2182, 13.6929]);
    setPlaces(found);
    if (!found.length) setError('No se encontraron lugares con ese nombre.');
  });

  const useMyLocation = () => run(async () => {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) throw new Error('Permite la ubicación para usar tu posición.');
    const { coords } = await Location.getCurrentPositionAsync({});
    setMeet({ name: 'Ubicación marcada', lngLat: [coords.longitude, coords.latitude] });
    setPlaces([]);
  });

  const save = () => run(async () => {
    const startsAt = new Date(date);
    if (!title.trim()) throw new Error('Ponle un nombre a la salida.');
    if (!meet) throw new Error('Elige el punto de encuentro.');
    if (Number.isNaN(startsAt.getTime())) throw new Error('Indica el día y la hora.');
    if (startsAt.getTime() < Date.now()) throw new Error('La fecha ya pasó.');
    const id = await createEvent({
      title: title.trim(), meetName: meet.name.trim() || 'Punto de encuentro', meet: meet.lngLat,
      startsAt, level, notes: notes.trim(), route,
    });
    navigation.replace('Salida', { id });
  });

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Field label="Nombre de la salida" value={title} onChangeText={setTitle} maxLength={80} />
      {meet ? (
        <Card>
          <Field label="Punto de encuentro" value={meet.name} onChangeText={(name) => setMeet({ ...meet, name })} maxLength={200} />
          <Button variant="ghost" title="Cambiar punto" onPress={() => setMeet(null)} />
        </Card>
      ) : (
        <>
          <Field label="Punto de encuentro: busca un lugar" value={query} onChangeText={setQuery} onSubmitEditing={() => query.trim() && search()} returnKeyType="search" maxLength={120} />
          <Button variant="ghost" title="Buscar lugar" onPress={search} disabled={busy || !query.trim()} />
          {places.map((p) => (
            <Button key={p.id} variant="ghost" title={p.label} onPress={() => { setMeet({ name: p.label, lngLat: p.lngLat }); setPlaces([]); }} />
          ))}
          <Button variant="ghost" title="Usar mi ubicación actual" onPress={useMyLocation} disabled={busy} />
        </>
      )}
      <DateTimeField label="Día y hora" value={date} onChange={setDate} />
      <Text style={s.muted}>Nivel</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {LEVELS.map((l) => (
          <View key={l} style={{ flexGrow: 1 }}>
            <Button title={l} variant={level === l ? 'primary' : 'ghost'} onPress={() => setLevel(l)} />
          </View>
        ))}
      </View>
      <Text style={s.muted}>Ruta (opcional)</Text>
      {routes.length === 0 && <Notice tone="muted" text="No tienes rutas guardadas. Puedes crear una en la pestaña Rutas." />}
      {routes.map((r) => (
        <Button key={r.id} title={`${r.name} · ${formatKm(r.distance_m)}`} variant={route?.id === r.id ? 'primary' : 'ghost'}
          onPress={() => setRoute(route?.id === r.id ? null : r)} />
      ))}
      <Field label="Notas (opcional)" value={notes} onChangeText={setNotes} maxLength={500} multiline />
      <Notice text={error} />
      <Button title="Crear salida" onPress={save} loading={busy} />
    </ScrollView>
  );
}

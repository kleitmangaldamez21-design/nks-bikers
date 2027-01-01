import { useEffect, useState } from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScrollView, Text, View } from 'react-native';
import DateTimeField from '../components/DateTimeField';
import PlacePicker, { Spot } from '../components/PlacePicker';
import { Button, Field, Notice, errorText, s } from '../components/ui';
import { formatKm, localDateTime } from '../lib/geo';
import type { RootStack } from '../navigation';
import { createEvent, getEvent, Level, LEVELS, RideEvent, updateEvent } from '../services/events';
import { calculateRoute, listRoutes, PlannedRoute, SavedRoute } from '../services/routes';
import { END_COLOR, START_COLOR } from '../theme';

export default function NewEventScreen({ route: nav, navigation }: NativeStackScreenProps<RootStack, 'Nueva salida'>) {
  const [title, setTitle] = useState('');
  const [meet, setMeet] = useState<Spot | null>(null);
  const [dest, setDest] = useState<Spot | null>(null);
  const [date, setDate] = useState('');
  const [level, setLevel] = useState<Level>('Principiante');
  const [notes, setNotes] = useState('');
  const [routes, setRoutes] = useState<SavedRoute[]>([]);
  const [route, setRoute] = useState<SavedRoute | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const editing = nav.params?.id;
  const [original, setOriginal] = useState<RideEvent>();

  // Al editar se parte de los datos actuales.
  useEffect(() => {
    if (!editing) return;
    navigation.setOptions({ title: 'Editar salida' });
    getEvent(editing).then((e) => {
      setOriginal(e); setTitle(e.title); setLevel(e.level); setNotes(e.notes); setDate(localDateTime(e.starts_at));
      setMeet({ name: e.meet_name, lngLat: [e.meet_lon, e.meet_lat] });
      if (e.dest_lat != null && e.dest_lon != null) setDest({ name: e.dest_name ?? 'Llegada', lngLat: [e.dest_lon, e.dest_lat] });
    }).catch((e) => setError(errorText(e)));
  }, [editing, navigation]);

  useEffect(() => { listRoutes().then(setRoutes).catch((e) => setError(errorText(e))); }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  // Una ruta guardada fija los dos puntos; cambiar un punto descarta esa ruta.
  const applySaved = (r: SavedRoute) => {
    if (route?.id === r.id) return setRoute(null);
    setRoute(r);
    setMeet({ name: `Inicio de ${r.name}`, lngLat: r.geometry[0] });
    setDest({ name: `Final de ${r.name}`, lngLat: r.geometry[r.geometry.length - 1] });
  };

  const save = () => run(async () => {
    const startsAt = new Date(date);
    if (!title.trim()) throw new Error('Ponle un nombre a la salida.');
    if (!meet) throw new Error('Elige el punto de salida.');
    if (!dest) throw new Error('Elige el punto de llegada.');
    if (Number.isNaN(startsAt.getTime())) throw new Error('Indica el día y la hora.');
    const sameDate = original && localDateTime(original.starts_at) === date;
    if (!sameDate && startsAt.getTime() < Date.now()) throw new Error('La fecha ya pasó.');
    // La ruta se conserva mientras no cambien los puntos.
    const samePoints = original?.route && original.distance_m != null && original.duration_s != null
      && String(meet.lngLat) === String([original.meet_lon, original.meet_lat])
      && String(dest.lngLat) === String([original.dest_lon, original.dest_lat]);
    const planned: PlannedRoute = route
      ? { coordinates: route.geometry, distance_m: route.distance_m, duration_s: route.duration_s }
      : samePoints
        ? { coordinates: original.route!, distance_m: original.distance_m!, duration_s: original.duration_s! }
        : await calculateRoute([meet.lngLat, dest.lngLat]);
    // "Mi ubicación" no le sirve a quien recibe la invitación.
    const shared = (spot: Spot, fallback: string) => (spot.name === 'Mi ubicación' ? fallback : spot.name);
    const data = {
      title: title.trim(), startsAt, level, notes: notes.trim(), route: planned,
      meet: meet.lngLat, meetName: shared(meet, 'Punto marcado en el mapa'),
      dest: dest.lngLat, destName: shared(dest, 'Punto marcado en el mapa'),
    };
    if (editing) {
      await updateEvent(editing, data);
      navigation.goBack();
    } else navigation.replace('Salida', { id: await createEvent(data) });
  });

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Field label="Nombre de la salida" value={title} onChangeText={setTitle} maxLength={80} />
      <PlacePicker label="Punto de salida" color={START_COLOR} value={meet} near={dest?.lngLat}
        onChange={(spot) => { setMeet(spot); setRoute(null); }} />
      <PlacePicker label="Punto de llegada" color={END_COLOR} value={dest} near={meet?.lngLat}
        onChange={(spot) => { setDest(spot); setRoute(null); }} />
      <DateTimeField label="Día y hora" value={date} onChange={setDate} />
      <Text style={s.muted}>Nivel</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {LEVELS.map((l) => (
          <View key={l} style={{ flexGrow: 1 }}>
            <Button title={l} variant={level === l ? 'primary' : 'ghost'} onPress={() => setLevel(l)} />
          </View>
        ))}
      </View>
      {routes.length > 0 && <Text style={s.muted}>O usa una ruta guardada (conserva sus paradas)</Text>}
      {routes.map((r) => (
        <Button key={r.id} title={`${r.name} · ${formatKm(r.distance_m)}`} variant={route?.id === r.id ? 'primary' : 'ghost'}
          onPress={() => applySaved(r)} />
      ))}
      <Field label="Notas (opcional)" value={notes} onChangeText={setNotes} maxLength={500} multiline />
      <Notice text={error} />
      {!!editing && <Text style={s.muted}>La app no avisa sola: después de guardar, comparte de nuevo la salida por WhatsApp.</Text>}
      <Button title={editing ? 'Guardar cambios' : 'Crear salida'} onPress={save} loading={busy} disabled={!!editing && !original} />
    </ScrollView>
  );
}

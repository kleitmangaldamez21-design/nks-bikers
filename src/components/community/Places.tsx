import { useCallback, useState } from 'react';
import * as Location from 'expo-location';
import { useFocusEffect } from '@react-navigation/native';
import { Text, View } from 'react-native';
import { PLACE_KINDS, PlaceKind } from '../../lib/community';
import { confirm } from '../../lib/confirm';
import { mapLink, openExternal } from '../../lib/links';
import { addPlace, deletePlace, flagContent, likePlace, listPlaces, Place } from '../../services/community';
import type { LngLat } from '../../services/routes';
import BikeMap from '../BikeMap';
import Chips from '../Chips';
import PlacePicker, { Spot } from '../PlacePicker';
import { Button, Card, Field, Notice, errorText, s } from '../ui';

const KINDS = Object.entries(PLACE_KINDS).map(([k, v]) => [k, `${v.icon} ${v.label}`] as [PlaceKind, string]);

async function position(): Promise<LngLat | null> {
  try {
    const { granted } = await Location.getForegroundPermissionsAsync();
    if (!granted) return null;
    // Sin señal no se espera: la lista se ordena por recomendaciones.
    const found = await Promise.race([
      Location.getCurrentPositionAsync({}),
      new Promise<null>((done) => setTimeout(done, 4000, null)),
    ]);
    return found ? [found.coords.longitude, found.coords.latitude] : null;
  } catch { return null; }
}

export default function Places() {
  const [places, setPlaces] = useState<Place[]>();
  const [filter, setFilter] = useState<PlaceKind | 'all'>('all');
  const [center, setCenter] = useState<LngLat>();
  const [adding, setAdding] = useState(false);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [kind, setKind] = useState<PlaceKind>('food');
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try { setPlaces(await listPlaces(await position())); setError(''); } catch (e) { setError(errorText(e)); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function run(action: () => Promise<void>) {
    setBusy(true); setError('');
    try { await action(); await load(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  const save = () => run(async () => {
    await addPlace(kind, name.trim(), note.trim(), spot!.lngLat);
    setAdding(false); setSpot(null); setName(''); setNote('');
  });

  if (!places) return <Notice text={error || 'Cargando…'} tone={error ? 'danger' : 'muted'} />;
  const shown = places.filter((p) => filter === 'all' || p.kind === filter);

  return (
    <>
      <Button title={adding ? 'Cancelar' : '+ Recomendar un lugar'} variant={adding ? 'ghost' : 'primary'} onPress={() => setAdding(!adding)} />
      {adding && (
        <>
          <PlacePicker label="Ubicación del lugar" color={PLACE_KINDS[kind].color} value={spot} onChange={setSpot} />
          <Card>
            <Chips<PlaceKind> value={kind} onChange={setKind} options={KINDS} />
            <Field label="Nombre del lugar" value={name} onChangeText={setName} maxLength={80} />
            <Field label="¿Por qué lo recomiendas? (opcional)" value={note} onChangeText={setNote} maxLength={200} multiline />
            <Text style={s.muted}>Lo verán todos los usuarios, con tu nombre. Recomienda lugares públicos, no casas particulares.</Text>
            <Button title="Publicar lugar" loading={busy} disabled={!spot || !name.trim()} onPress={save} />
          </Card>
        </>
      )}
      <Notice text={error} />
      <Chips<PlaceKind | 'all'> value={filter} onChange={setFilter} options={[['all', 'Todos'], ...KINDS]} />
      {shown.length === 0 ? <Text style={s.text}>Aún no hay lugares recomendados aquí.</Text> : (
        <View style={{ height: 260, borderRadius: 20, overflow: 'hidden' }}>
          <BikeMap center={center ?? [shown[0].lon, shown[0].lat]}
            pois={shown.map((p) => ({ id: p.id, name: p.name, lngLat: [p.lon, p.lat], color: PLACE_KINDS[p.kind].color }))} />
        </View>
      )}
      {shown.map((p) => (
        <Card key={p.id}>
          <Text style={s.text}>{PLACE_KINDS[p.kind].icon} {p.name}</Text>
          {!!p.note && <Text style={s.text}>{p.note}</Text>}
          <Text style={s.muted}>De {p.mine ? 'ti' : p.author} · 👍 {p.likes}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button variant="ghost" title="Ver en mapa" onPress={() => setCenter([p.lon, p.lat])} /></View>
            <View style={{ flex: 1 }}><Button variant="ghost" title="Cómo llegar" onPress={() => openExternal(mapLink(p.lat, p.lon))} /></View>
          </View>
          {p.mine ? (
            <Button variant="danger" title="Eliminar" onPress={() => confirm('Eliminar lugar', p.name, 'Eliminar', () => run(() => deletePlace(p.id)))} />
          ) : (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button variant={p.liked ? 'primary' : 'ghost'} title={p.liked ? '👍 Te gusta' : '👍 Me gusta'} disabled={busy} onPress={() => run(() => likePlace(p.id, !p.liked))} /></View>
              <View style={{ flex: 1 }}><Button variant="ghost" title="Denunciar" onPress={() => confirm('Denunciar lugar', 'Si es falso, ofensivo o un domicilio particular. Dejarás de verlo.', 'Denunciar', () => run(() => flagContent('place', p.id)))} /></View>
            </View>
          )}
        </Card>
      ))}
    </>
  );
}

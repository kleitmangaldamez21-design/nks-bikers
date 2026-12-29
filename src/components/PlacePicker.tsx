import { useState } from 'react';
import * as Location from 'expo-location';
import { Text, View } from 'react-native';
import { searchPlaces } from '../services/places';
import type { Place } from '../services/places';
import type { LngLat } from '../services/routes';
import { Button, Card, Field, Notice, errorText, s } from './ui';

export type Spot = { name: string; lngLat: LngLat };

const SAN_SALVADOR: LngLat = [-89.2182, 13.6929];

/** Elige un punto buscándolo por nombre o con la ubicación actual. */
export default function PlacePicker({ label, color, value, onChange, near = SAN_SALVADOR }: {
  label: string; color: string; value: Spot | null; onChange: (spot: Spot | null) => void; near?: LngLat;
}) {
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: () => Promise<void>) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  const pick = (spot: Spot) => { setPlaces([]); setQuery(''); setError(''); onChange(spot); };

  const search = () => run(async () => {
    const found = await searchPlaces(query.trim(), near);
    setPlaces(found);
    if (!found.length) setError('No se encontraron lugares con ese nombre.');
  });

  const mine = () => run(async () => {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) throw new Error('Permite la ubicación para usar tu posición.');
    const { coords } = await Location.getCurrentPositionAsync({});
    pick({ name: 'Mi ubicación', lngLat: [coords.longitude, coords.latitude] });
  });

  return (
    <Card>
      <Text style={s.muted}><Text style={{ color }}>● </Text>{label}</Text>
      {value ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={[s.text, { flex: 1 }]}>{value.name}</Text>
          <Button variant="ghost" title="Cambiar" onPress={() => onChange(null)} />
        </View>
      ) : (
        <>
          <Field label={`Buscar ${label.toLowerCase()}`} value={query} onChangeText={setQuery}
            onSubmitEditing={() => query.trim() && search()} returnKeyType="search" maxLength={120} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button variant="ghost" title="Buscar" onPress={search} disabled={busy || !query.trim()} /></View>
            <View style={{ flex: 1 }}><Button variant="ghost" title="Mi ubicación" onPress={mine} disabled={busy} /></View>
          </View>
          {places.map((p) => (
            <Button key={p.id} variant="ghost" title={p.label} onPress={() => pick({ name: p.label, lngLat: p.lngLat })} />
          ))}
        </>
      )}
      <Notice text={error} />
    </Card>
  );
}

import { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Location from 'expo-location';
import BikeMap from '../components/BikeMap';
import { Button, Card, Field, Notice, errorText, s } from '../components/ui';
import { confirm } from '../lib/confirm';
import { formatDuration, formatKm } from '../lib/geo';
import { Poi, POI_COLOR, POI_LABEL, PoiKind } from '../lib/poi';
import { findPois, Place, searchPlaces } from '../services/places';
import { calculateRoute, deleteRoute, listRoutes, LngLat, PlannedRoute, saveRoute, SavedRoute } from '../services/routes';

export default function RoutesScreen() {
  const [points, setPoints] = useState<LngLat[]>([]);
  const [route, setRoute] = useState<PlannedRoute | null>(null);
  const [saved, setSaved] = useState<SavedRoute[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<Place[]>([]);
  const [center, setCenter] = useState<LngLat>();
  const [pois, setPois] = useState<Poi[]>([]);
  const [notice, setNotice] = useState('');
  const [marking, setMarking] = useState(false); // apagado: tocar el mapa no deja puntos

  const refresh = useCallback(() => {
    listRoutes().then(setSaved).catch((e) => setError(errorText(e)));
  }, []);
  useFocusEffect(refresh);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError(''); setNotice('');
    try { await action(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  const addPoint = (p: LngLat) => {
    if (points.length >= 25) return setError('Máximo 25 puntos.');
    setPoints([...points, p]); setRoute(null); setPois([]);
  };

  const undo = () => { setPoints(points.slice(0, -1)); setRoute(null); setPois([]); setError(''); };
  const clear = () => {
    setPoints([]); setRoute(null); setPois([]); setPlaces([]);
    setMarking(false); setError(''); setNotice('');
  };
  const calculate = (next: LngLat[]) => run(async () => {
    setRoute(await calculateRoute(next));
    setMarking(false);
  });

  const search = () => run(async () => {
    const found = await searchPlaces(query.trim(), points[points.length - 1] ?? [-89.2182, 13.6929]);
    setPlaces(found);
    if (!found.length) setNotice('No se encontraron lugares con ese nombre.');
  });

  const nearby = (kind: PoiKind) => run(async () => {
    let line = route?.coordinates ?? points.slice(-1);
    if (!line.length) {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) throw new Error('Permite la ubicación o marca un punto en el mapa.');
      const { coords } = await Location.getCurrentPositionAsync({});
      line = [[coords.longitude, coords.latitude]];
      setCenter(line[0]);
    }
    const found = await findPois(kind, line);
    setPois(found);
    setNotice(found.length ? '' : `No hay ${POI_LABEL[kind].toLowerCase()} registradas en esa zona.`);
  });

  // Destino desde la búsqueda: parte de tu ubicación (o del primer punto) y calcula la ruta.
  const goTo = (dest: LngLat) => run(async () => {
    let from = points.length > 1 ? points.slice(0, -1) : points;
    if (!from.length) {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) throw new Error('Permite la ubicación o marca el punto de partida en el mapa.');
      const { coords } = await Location.getCurrentPositionAsync({});
      from = [[coords.longitude, coords.latitude]];
    }
    const next = [...from.slice(0, 24), dest];
    setPoints(next); setPlaces([]); setQuery(''); setPois([]); setRoute(null);
    setRoute(await calculateRoute(next));
    setMarking(false);
  });

  // La parada se inserta antes del destino.
  const addStop = (p: LngLat) => {
    if (points.length >= 25) return setError('Máximo 25 puntos.');
    setPoints(points.length > 1 ? [...points.slice(0, -1), p, points[points.length - 1]] : [...points, p]);
    setRoute(null);
    setNotice('Parada agregada. Toca "Calcular ruta".');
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
        <BikeMap line={route?.coordinates} markers={points} onLongPress={marking ? addPoint : undefined} pois={pois} center={center} />
      </View>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Button variant={marking ? 'primary' : 'ghost'} title={marking ? 'Terminar de marcar' : 'Marcar puntos en el mapa'}
          onPress={() => setMarking(!marking)} />
        {marking && <Text style={s.muted}>{Platform.OS === 'web' ? 'Toca' : 'Mantén presionado'} el mapa para marcar inicio, paradas y destino. Puntos: {points.length}</Text>}
        {(points.length > 0 || pois.length > 0) && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {points.length > 0 && <View style={{ flex: 1 }}><Button variant="ghost" title="Quitar último punto" onPress={undo} disabled={busy} /></View>}
            <View style={{ flex: 1 }}><Button variant="ghost" title="Limpiar mapa" onPress={clear} disabled={busy} /></View>
          </View>
        )}
        {route && <Text style={s.title}>{formatKm(route.distance_m)} · {formatDuration(route.duration_s)}</Text>}
        {!route && points.length > 1 && <Button title="Calcular ruta" loading={busy} onPress={() => calculate(points)} />}
        <Field label="¿A dónde vas? Busca un lugar o dirección" value={query} onChangeText={setQuery} onSubmitEditing={() => query.trim() && search()} returnKeyType="search" maxLength={120} />
        <Button variant="ghost" title="Buscar" onPress={search} disabled={busy || !query.trim()} />
        {places.map((p) => (
          <Card key={p.id}>
            <Text style={s.text}>{p.label}</Text>
            <Button title="Ir aquí" onPress={() => goTo(p.lngLat)} disabled={busy} />
            <Button variant="ghost" title="Agregar como punto" onPress={() => { addPoint(p.lngLat); setCenter(p.lngLat); setPlaces([]); setQuery(''); }} />
          </Card>
        ))}
        <Text style={s.muted}>{route ? 'Lugares a lo largo de la ruta' : 'Lugares cerca del último punto o de ti'}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(Object.keys(POI_LABEL) as PoiKind[]).map((k) => (
            <View key={k} style={{ flexGrow: 1 }}>
              <Button variant="ghost" title={`● ${POI_LABEL[k]}`} onPress={() => nearby(k)} disabled={busy} />
            </View>
          ))}
        </View>
        <Notice text={error} />
        <Notice text={notice} tone="muted" />
        {pois.slice(0, 15).map((p) => (
          <Card key={p.id}>
            <Pressable accessibilityRole="button" onPress={() => setCenter(p.lngLat)}>
              <Text style={s.text}><Text style={{ color: POI_COLOR[p.kind] }}>● </Text>{p.name}</Text>
            </Pressable>
            <Button variant="ghost" title="Agregar como parada" onPress={() => addStop(p.lngLat)} />
          </Card>
        ))}
        {pois.length > 0 && <Button variant="ghost" title="Ocultar lugares" onPress={() => setPois([])} />}
        <Button variant="ghost" title="Agregar mi ubicación como inicio" onPress={useMyLocation} disabled={busy} />
        {route && (
          <Card>
            <Text style={s.muted}>Estimado con perfil de automóvil.</Text>
            <Field label="Nombre de la ruta" value={name} onChangeText={setName} maxLength={80} />
            <Button title="Guardar ruta" disabled={!name.trim()} loading={busy}
              onPress={() => run(async () => { await saveRoute(name.trim(), route); setName(''); refresh(); })} />
          </Card>
        )}
        {saved.map((r) => (
          <Card key={r.id}>
            <Pressable accessibilityRole="button" onPress={() => {
              setMarking(false); setPois([]);
              setPoints([r.geometry[0], r.geometry[r.geometry.length - 1]]);
              setRoute({ coordinates: r.geometry, distance_m: r.distance_m, duration_s: r.duration_s });
            }}>
              <Text style={s.text}>{r.name}</Text>
              <Text style={s.muted}>{formatKm(r.distance_m)} · {formatDuration(r.duration_s)} · toca para ver</Text>
            </Pressable>
            <Button variant="danger" title="Eliminar" onPress={() => confirm('Eliminar ruta', r.name, 'Eliminar', () => run(async () => { await deleteRoute(r.id); refresh(); }))} />
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}

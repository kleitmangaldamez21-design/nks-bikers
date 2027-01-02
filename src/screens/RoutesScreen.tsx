import { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Location from 'expo-location';
import BikeMap from '../components/BikeMap';
import { HazardList, hazardPins, useHazards } from '../components/Hazards';
import WeatherCard, { routeWeather } from '../components/WeatherCard';
import PlacePicker, { Spot } from '../components/PlacePicker';
import { Button, Card, Field, Notice, errorText, s } from '../components/ui';
import GpxImport from '../components/GpxImport';
import StopPlanner from '../components/StopPlanner';
import { confirm } from '../lib/confirm';
import { downloadText } from '../lib/download';
import { toGpx } from '../lib/gpx';
import { formatDuration, formatKm } from '../lib/geo';
import { Poi, POI_COLOR, POI_LABEL, PoiKind } from '../lib/poi';
import { findPois } from '../services/places';
import { END_COLOR, START_COLOR } from '../theme';
import { publishRoute } from '../services/community';
import { calculateRoute, deleteRoute, favoriteRoute, listRoutes, LngLat, PlannedRoute, saveRoute, SavedRoute } from '../services/routes';

export default function RoutesScreen() {
  const [start, setStart] = useState<Spot | null>(null);
  const [end, setEnd] = useState<Spot | null>(null);
  const [stops, setStops] = useState<LngLat[]>([]);
  const [route, setRoute] = useState<PlannedRoute | null>(null);
  const [saved, setSaved] = useState<SavedRoute[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [center, setCenter] = useState<LngLat>();
  const [pois, setPois] = useState<Poi[]>([]);
  const [notice, setNotice] = useState('');
  const [marking, setMarking] = useState(false); // apagado: tocar el mapa no deja puntos

  const count = stops.length + (start ? 1 : 0) + (end ? 1 : 0);
  const path = start && end ? [start.lngLat, ...stops, end.lngLat] : null;

  const refresh = useCallback(() => {
    listRoutes().then(setSaved).catch((e) => setError(errorText(e)));
  }, []);
  useFocusEffect(refresh);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError(''); setNotice('');
    try { await action(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  const reset = () => { setRoute(null); setPois([]); setError(''); setNotice(''); };

  const calculate = (points: LngLat[]) => run(async () => {
    setRoute(await calculateRoute(points));
    setMarking(false);
  });

  // Al completar salida y llegada desde el buscador se calcula la ruta de una vez.
  const chooseStart = (spot: Spot | null) => {
    setStart(spot); reset();
    if (!spot) return;
    setCenter(spot.lngLat);
    if (end) calculate([spot.lngLat, ...stops, end.lngLat]);
  };

  const chooseEnd = (spot: Spot | null) => {
    setEnd(spot); reset();
    if (!spot) return;
    setCenter(spot.lngLat);
    if (start) calculate([start.lngLat, ...stops, spot.lngLat]);
  };

  // En el mapa: el primer toque es la salida, el segundo la llegada; luego la llegada anterior pasa a parada.
  const mark = (p: LngLat) => {
    if (count >= 25) return setError('Máximo 25 puntos.');
    const spot = { name: 'Punto marcado en el mapa', lngLat: p };
    reset();
    if (!start) return setStart(spot);
    if (end) setStops([...stops, end.lngLat]);
    setEnd(spot);
  };

  const undo = () => {
    reset();
    if (end && stops.length) {
      setEnd({ name: 'Punto marcado en el mapa', lngLat: stops[stops.length - 1] });
      setStops(stops.slice(0, -1));
    } else if (end) setEnd(null);
    else if (stops.length) setStops(stops.slice(0, -1));
    else setStart(null);
  };

  const clear = () => { setStart(null); setEnd(null); setStops([]); setMarking(false); reset(); };

  const nearby = (kind: PoiKind) => run(async () => {
    const last = end ?? start;
    let line = route?.coordinates ?? (last ? [last.lngLat] : []);
    if (!line.length) {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) throw new Error('Permite la ubicación o elige un punto de salida.');
      const { coords } = await Location.getCurrentPositionAsync({});
      line = [[coords.longitude, coords.latitude]];
      setCenter(line[0]);
    }
    const found = await findPois(kind, line);
    setPois(found);
    setNotice(found.length ? '' : `No hay ${POI_LABEL[kind].toLowerCase()} registradas en esa zona.`);
  });

  const addStop = (p: LngLat) => {
    if (count >= 25) return setError('Máximo 25 puntos.');
    setStops([...stops, p]);
    setRoute(null); setError('');
    setNotice(path ? 'Parada agregada. Toca "Calcular ruta".' : 'Parada agregada. Falta elegir salida y llegada.');
  };

  const road = useHazards(start?.lngLat ?? null, route?.coordinates ?? null);

  const pins = [
    ...(route ? hazardPins(road.reports) : []),
    ...pois,
    ...(start ? [{ id: 'start', name: `Salida: ${start.name}`, lngLat: start.lngLat, color: START_COLOR }] : []),
    ...(end ? [{ id: 'end', name: `Llegada: ${end.name}`, lngLat: end.lngLat, color: END_COLOR }] : []),
  ];

  return (
    <View style={s.screen}>
      <View style={{ height: '45%' }}>
        <BikeMap line={route?.coordinates} markers={stops} onLongPress={marking ? mark : undefined} pois={pins} center={center} />
      </View>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <PlacePicker label="Punto de salida" color={START_COLOR} value={start} onChange={chooseStart} near={end?.lngLat} />
        <PlacePicker label="Punto de llegada" color={END_COLOR} value={end} onChange={chooseEnd} near={start?.lngLat} />
        {route && <Text style={s.title}>{formatKm(route.distance_m)} · {formatDuration(route.duration_s)}</Text>}
        {route && <StopPlanner route={route} onShow={setCenter} />}
        {route && <WeatherCard title="Clima si sales ahora" points={routeWeather(route.coordinates, Date.now(), route.duration_s)} />}
        {route && road.hazards.length > 0 && <Text style={s.muted}>Reportes en tu ruta</Text>}
        {route && <HazardList hazards={road.hazards} onChange={road.reload} />}
        {!route && path && <Button title="Calcular ruta" loading={busy} onPress={() => calculate(path)} />}
        <Notice text={error} />
        <Button variant={marking ? 'primary' : 'ghost'} title={marking ? 'Terminar de marcar' : 'Marcar puntos en el mapa'}
          onPress={() => setMarking(!marking)} />
        {marking && <Text style={s.muted}>{Platform.OS === 'web' ? 'Toca' : 'Mantén presionado'} el mapa: primero la salida y luego la llegada.</Text>}
        {(count > 0 || pois.length > 0) && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {count > 0 && <View style={{ flex: 1 }}><Button variant="ghost" title="Quitar último punto" onPress={undo} disabled={busy} /></View>}
            <View style={{ flex: 1 }}><Button variant="ghost" title="Limpiar mapa" onPress={clear} disabled={busy} /></View>
          </View>
        )}
        <Text style={s.muted}>{route ? 'Lugares a lo largo de la ruta' : 'Lugares cerca del punto elegido o de ti'}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(['fuel', 'workshop', 'stop'] as PoiKind[]).map((k) => (
            <View key={k} style={{ flexGrow: 1 }}>
              <Button variant="ghost" title={`● ${POI_LABEL[k]}`} onPress={() => nearby(k)} disabled={busy} />
            </View>
          ))}
        </View>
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
        {route && (
          <Card>
            <Text style={s.muted}>Estimado con perfil de automóvil.</Text>
            <Field label="Nombre de la ruta" value={name} onChangeText={setName} maxLength={80} />
            <Button title="Guardar ruta" disabled={!name.trim()} loading={busy}
              onPress={() => run(async () => { await saveRoute(name.trim(), route); setName(''); refresh(); })} />
          </Card>
        )}
        <GpxImport onImported={(text) => { setNotice(text); refresh(); }} />
        {[...saved].sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite)).map((r) => (
          <Card key={r.id}>
            <Pressable accessibilityRole="button" onPress={() => {
              setMarking(false); setPois([]);
              setStart({ name: `Inicio de ${r.name}`, lngLat: r.geometry[0] });
              setEnd({ name: `Final de ${r.name}`, lngLat: r.geometry[r.geometry.length - 1] });
              setStops([]);
              setRoute({ coordinates: r.geometry, distance_m: r.distance_m, duration_s: r.duration_s });
            }}>
              <Text style={s.text}>{r.favorite ? '★ ' : ''}{r.name}</Text>
              <Text style={s.muted}>{formatKm(r.distance_m)} · {formatDuration(r.duration_s)} · toca para ver</Text>
            </Pressable>
            <Button variant="ghost" title={r.favorite ? 'Quitar de favoritas' : '☆ Marcar como favorita'} disabled={busy}
              onPress={() => run(async () => { await favoriteRoute(r.id, !r.favorite); refresh(); })} />
            <Button variant="ghost" title="Exportar GPX" onPress={() => {
              try { downloadText(`${r.name.replace(/[^\p{L}\p{N} _-]/gu, '')}.gpx`, 'application/gpx+xml', toGpx(r.name, r.geometry)); }
              catch (e) { setNotice(errorText(e)); }
            }} />
            <Button variant="ghost" title="Compartir con la comunidad" disabled={busy} onPress={() => confirm('Compartir ruta',
              `"${r.name}" la verán todos los usuarios con tu nombre. Se ocultan 400 m al inicio y al final para no mostrar dónde vives.`, 'Compartir',
              () => run(async () => {
                // El aviso va junto a la lista, donde está el botón.
                try { await publishRoute(r); setNotice('Ruta publicada en Comunidad.'); } catch (e) { setNotice(errorText(e)); }
              }))} />
            <Button variant="danger" title="Eliminar" onPress={() => confirm('Eliminar ruta', r.name, 'Eliminar', () => run(async () => { await deleteRoute(r.id); refresh(); }))} />
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}

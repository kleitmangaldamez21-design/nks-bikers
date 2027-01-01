import { useCallback, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScrollView, Text, View } from 'react-native';
import BikeMap from '../components/BikeMap';
import { HazardList, hazardPins, useHazards } from '../components/Hazards';
import WeatherCard, { routeWeather } from '../components/WeatherCard';
import EventMemories from '../components/EventMemories';
import { Button, Card, Notice, errorText, s } from '../components/ui';
import { confirm } from '../lib/confirm';
import { formatDuration, formatKm } from '../lib/geo';
import { mapLink, openExternal, whatsappLink } from '../lib/links';
import type { RootStack } from '../navigation';
import { useUserId } from '../navigation/session';
import { answerEvent, deleteEvent, getEvent, invitation, RideEvent, when } from '../services/events';
import { removeEventPhotos } from '../services/memories';
import { loadExtra, trackStatus } from '../services/groupRide';
import type { SavedRoute } from '../services/routes';
import { END_COLOR, START_COLOR } from '../theme';

export default function EventScreen({ route, navigation }: NativeStackScreenProps<RootStack, 'Salida'>) {
  const { id } = route.params;
  const userId = useUserId();
  const [event, setEvent] = useState<RideEvent | null>(null);
  const [busy, setBusy] = useState(false);
  const [hasReport, setHasReport] = useState(false);
  const [hasTrack, setHasTrack] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => getEvent(id).then(setEvent).catch((e) => setError(errorText(e))), [id]);
  useFocusEffect(useCallback(() => {
    load();
    loadExtra(id).then((x) => setHasReport(!!x?.can_manage && !!x.started_at));
    trackStatus(id).then((t) => setHasTrack(!!t?.has_track));
  }, [id, load]));

  async function run(action: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  const road = useHazards(event ? [event.meet_lon, event.meet_lat] : null, event?.route ?? null);

  if (!event) return <View style={[s.screen, s.content]}><Notice text={error || 'Cargando…'} tone={error ? 'danger' : 'muted'} /></View>;

  const summary = event.distance_m != null && event.duration_s != null
    ? `Ruta: ${formatKm(event.distance_m)} · ${formatDuration(event.duration_s)} aprox.` : '';

  const follow = () => run(async () => {
    const guide: SavedRoute = {
      id: event.id, name: event.title, geometry: event.route!,
      distance_m: event.distance_m!, duration_s: event.duration_s!,
    };
    await AsyncStorage.setItem(`ride:guide:${userId}`, JSON.stringify(guide));
    navigation.popTo('Principal', { screen: 'Rodar' });
  });

  // El clima es el de la hora de salida; los reportes solo sirven para salidas cercanas.
  const startsIn = Date.parse(event.starts_at) - Date.now();
  const soon = startsIn < 48 * 3600_000 && startsIn > -18 * 3600_000;
  const weather = startsIn < -18 * 3600_000 ? [] : event.route
    ? routeWeather(event.route, Date.parse(event.starts_at), event.duration_s ?? 0)
    : [{ label: event.meet_name, lat: event.meet_lat, lon: event.meet_lon, at: Date.parse(event.starts_at) }];

  return (
    <View style={s.screen}>
      <View style={{ height: '35%' }}>
        <BikeMap guide={event.route ?? undefined}
          pois={[
            ...(soon ? hazardPins(road.reports) : []),
            { id: 'start', name: `Salida: ${event.meet_name}`, lngLat: [event.meet_lon, event.meet_lat], color: START_COLOR },
            ...(event.dest_lat != null && event.dest_lon != null
              ? [{ id: 'end', name: `Llegada: ${event.dest_name}`, lngLat: [event.dest_lon, event.dest_lat] as [number, number], color: END_COLOR }]
              : []),
          ]}
          center={event.route ? undefined : [event.meet_lon, event.meet_lat]} />
      </View>
      <ScrollView contentContainerStyle={s.content}>
        <Text style={s.title}>{event.title}</Text>
        <Text style={s.text}>{when(event.starts_at)}</Text>
        <Text style={s.text}><Text style={{ color: START_COLOR }}>● </Text>Salida: {event.meet_name}</Text>
        {!!event.dest_name && <Text style={s.text}><Text style={{ color: END_COLOR }}>● </Text>Llegada: {event.dest_name}</Text>}
        <Text style={s.muted}>Nivel {event.level} · organiza {event.is_owner ? 'tú' : event.owner_name || 'un motociclista'}</Text>
        {!!summary && <Text style={s.muted}>{summary}</Text>}
        {!!event.notes && <Text style={s.text}>{event.notes}</Text>}
        <Notice text={error} />
        {weather.length > 0 && <WeatherCard title="Clima a la hora de la salida" points={weather} />}
        {soon && road.hazards.length > 0 && <Text style={s.muted}>Reportes en el camino</Text>}
        {soon && <HazardList hazards={road.hazards} onChange={road.reload} />}
        {!event.is_owner && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button title="Voy" variant={event.my_going ? 'primary' : 'ghost'} disabled={busy}
                onPress={() => run(async () => { await answerEvent(id, true); await load(); })} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="No voy" variant={event.my_going === false ? 'primary' : 'ghost'} disabled={busy}
                onPress={() => run(async () => { await answerEvent(id, false); await load(); })} />
            </View>
          </View>
        )}
        {event.my_going && (Date.now() >= Date.parse(event.starts_at) - 3 * 3600_000
          ? Date.now() <= Date.parse(event.starts_at) + 18 * 3600_000 && <Button title="🏍️ Modo rodada" onPress={() => navigation.navigate('Rodada', { id })} />
          : <Notice tone="muted" text="El modo rodada (grupo en vivo y avisos) se activa 3 horas antes de la salida." />)}
        <Card>
          <Text style={s.muted}>Confirmados ({event.riders.length})</Text>
          {event.riders.map((name, i) => <Text key={i} style={s.text}>{name || 'Motociclista'}</Text>)}
        </Card>
        {hasTrack && <Button title="Repetición de la rodada" variant="ghost" onPress={() => navigation.navigate('Repetición', { id })} />}
        {hasReport && <Button title="Informe de participación" variant="ghost" onPress={() => navigation.navigate('Informe rodada', { id })} />}
        {event.my_going && (
          <EventMemories eventId={id} userId={userId} isOwner={event.is_owner} started={Date.parse(event.starts_at) <= Date.now()} />
        )}
        {event.is_owner && <Button title="Editar salida" variant="ghost" onPress={() => navigation.navigate('Nueva salida', { id })} />}
        <Button title="Compartir por WhatsApp" onPress={() => openExternal(whatsappLink(invitation(event, summary)))} />
        <Button variant="ghost" title="Cómo llegar al punto de salida" onPress={() => openExternal(mapLink(event.meet_lat, event.meet_lon))} />
        {event.route && <Button variant="ghost" title="Seguir esta ruta en Rodar" onPress={follow} disabled={busy} />}
        {event.is_owner && (
          <Button variant="danger" title="Cancelar salida" disabled={busy}
            onPress={() => confirm('Cancelar salida', 'Se eliminará para todos.', 'Eliminar',
              () => run(async () => {
                await removeEventPhotos(id).catch(() => {}); // sin fotos o sin almacenamiento configurado
                await deleteEvent(id);
                navigation.goBack();
              }))} />
        )}
      </ScrollView>
    </View>
  );
}

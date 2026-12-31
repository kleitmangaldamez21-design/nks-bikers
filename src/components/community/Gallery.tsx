import { useCallback, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image, Pressable, Text, View } from 'react-native';
import type { RootStack } from '../../navigation';
import { useUserId } from '../../navigation/session';
import { EventSummary, listEvents, when } from '../../services/events';
import { listPhotos, Photo } from '../../services/memories';
import { colors } from '../../theme';
import { Card, Notice, errorText, s } from '../ui';

const TRIPS = 10;
type Album = { event: EventSummary; photos: Photo[] };

export default function Gallery() {
  const userId = useUserId();
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const [albums, setAlbums] = useState<Album[]>();
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    (async () => {
      const past = (await listEvents())
        .filter((e) => (e.my_going || e.is_owner) && Date.parse(e.starts_at) <= Date.now())
        .reverse().slice(0, TRIPS);
      const found = await Promise.all(past.map(async (event) => ({ event, photos: await listPhotos(event.id, userId) })));
      setAlbums(found.filter((a) => a.photos.length));
      setError('');
    })().catch((e) => setError(errorText(e)));
  }, [userId]));

  if (!albums) return <Notice text={error || 'Cargando…'} tone={error ? 'danger' : 'muted'} />;

  return (
    <>
      <Notice text={error} />
      <Text style={s.muted}>Fotos de tus salidas. Solo las ven quienes confirmaron cada salida.</Text>
      {albums.length === 0 && <Text style={s.text}>Aún no hay fotos. Súbelas desde una salida que ya empezó.</Text>}
      {albums.map(({ event, photos }) => (
        <Pressable key={event.id} accessibilityRole="button" onPress={() => nav.navigate('Salida', { id: event.id })}>
          <Card>
            <Text style={s.text}>{event.title}</Text>
            <Text style={s.muted}>{when(event.starts_at)} · {photos.length} {photos.length === 1 ? 'foto' : 'fotos'}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {photos.slice(0, 6).map((p) => (
                <Image key={p.path} source={{ uri: p.url }} style={{ width: '32%', aspectRatio: 1, borderRadius: 10, backgroundColor: colors.soft }} />
              ))}
            </View>
          </Card>
        </Pressable>
      ))}
    </>
  );
}

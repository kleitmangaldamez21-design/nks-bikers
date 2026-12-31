import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Text, View } from 'react-native';
import { useUserId } from '../../navigation/session';
import { FeedItem, loadFeed, PAGE, publish } from '../../services/feed';
import PhotoPicker from '../PhotoPicker';
import { Button, Card, Field, Notice, errorText, s } from '../ui';
import PostCard from './PostCard';

export default function Feed() {
  const userId = useUserId();
  const [items, setItems] = useState<FeedItem[] | null>();
  const [more, setMore] = useState(false);
  const [body, setBody] = useState('');
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0); // al recargar, las tarjetas toman los datos nuevos

  const load = useCallback(async () => {
    try {
      const found = await loadFeed();
      setItems(found); setMore(found?.length === PAGE); setVersion((v) => v + 1); setError('');
    } catch (e) { setError(errorText(e)); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function run(action: () => Promise<void>) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  if (items === undefined) return <Notice text={error || 'Cargando…'} tone={error ? 'danger' : 'muted'} />;
  if (items === null) return <Text style={s.text}>Únete a un club en la pestaña En vivo para ver su muro.</Text>;

  return (
    <>
      <Card>
        <Field label="Comparte algo con tu club" value={body} onChangeText={setBody} maxLength={1000} multiline />
        {photo ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[s.text, { flex: 1 }]}>📷 Foto lista para publicar</Text>
            <Button variant="ghost" title="Quitar foto" onPress={() => setPhoto(null)} />
          </View>
        ) : <PhotoPicker single title="Agregar una foto" disabled={busy} onPick={(photos) => (photos[0] ? setPhoto(photos[0]) : setError('No se pudo leer la foto.'))} />}
        <Button title="Publicar" loading={busy} disabled={!body.trim() && !photo}
          onPress={() => run(async () => { await publish(body.trim(), photo, userId); setBody(''); setPhoto(null); await load(); })} />
        <Text style={s.muted}>Solo lo ven los miembros de tu club.</Text>
      </Card>
      <Notice text={error} />
      {items.length === 0 && <Text style={s.text}>Todavía no hay publicaciones. ¡Escribe la primera!</Text>}
      {items.map((item, i) => <PostCard key={`${version}-${item.kind}-${item.id}`} item={item} latest={i === 0} onRemoved={load} />)}
      {more && (
        <Button variant="ghost" title="Ver publicaciones anteriores" disabled={busy} onPress={() => run(async () => {
          const next = (await loadFeed(items[items.length - 1].created_at)) ?? [];
          setItems([...items, ...next]); setMore(next.length === PAGE);
        })} />
      )}
    </>
  );
}

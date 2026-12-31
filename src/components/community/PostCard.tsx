import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image, Pressable, Text, View } from 'react-native';
import { PLACE_KINDS } from '../../lib/community';
import { confirm } from '../../lib/confirm';
import { applyReaction, Reaction, REACTIONS } from '../../lib/feed';
import { ago, formatKm } from '../../lib/geo';
import { mapLink, openExternal } from '../../lib/links';
import type { RootStack } from '../../navigation';
import * as feed from '../../services/feed';
import { colors } from '../../theme';
import { Button, Card, Field, Notice, errorText, s } from '../ui';

const when = (iso: string) => (Date.now() - Date.parse(iso) < 86_400_000
  ? ago(iso)
  : new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'long' }));

const Link = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6}>
    <Text style={[s.muted, { textDecorationLine: 'underline' }]}>{label}</Text>
  </Pressable>
);

export default function PostCard({ item, latest, onRemoved }: { item: feed.FeedItem; latest: boolean; onRemoved: () => void }) {
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const [mine, setMine] = useState(item.my_reaction);
  const [counts, setCounts] = useState(item.reactions);
  const [total, setTotal] = useState(item.comments);
  const [comments, setComments] = useState<feed.Comment[] | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: () => Promise<void>) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  const reload = async () => {
    const list = await feed.listComments(item.kind, item.id);
    setComments(list); setTotal(list.length);
  };

  const choose = (reaction: Reaction) => run(async () => {
    const next = mine === reaction ? null : reaction;
    const before = { mine, counts };
    setMine(next); setCounts(applyReaction(counts, mine, next));
    try { await feed.react(item.kind, item.id, next); } catch (e) {
      setMine(before.mine); setCounts(before.counts);
      throw e;
    }
  });

  const headline = item.kind === 'route' ? 'compartió una ruta' : item.kind === 'place' ? 'recomendó un lugar' : 'publicó';

  return (
    <Card style={latest ? { borderColor: colors.primary, borderWidth: 2 } : undefined}>
      {latest && <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>✨ Última publicación</Text>}
      <Text style={s.muted}>
        <Text style={{ color: colors.text, fontWeight: '700' }}>{item.mine ? 'Tú' : item.author}</Text> {headline} · {when(item.created_at)}
      </Text>

      {item.kind === 'route' && (
        <Pressable accessibilityRole="button" onPress={() => nav.navigate('Ruta compartida', { id: item.id })}>
          <Text style={s.text}>🛣️ {item.title} · {formatKm(item.distance_m ?? 0)}</Text>
          <Text style={s.muted}>Toca para ver el recorrido.</Text>
        </Pressable>
      )}
      {item.kind === 'place' && (
        <Pressable accessibilityRole="button" onPress={() => openExternal(mapLink(item.lat!, item.lon!))}>
          <Text style={s.text}>{PLACE_KINDS[item.place_kind!].icon} {item.title}</Text>
          <Text style={s.muted}>Toca para ver cómo llegar.</Text>
        </Pressable>
      )}
      {!!item.body && <Text style={[s.text, latest && { fontSize: 18 }]}>{item.body}</Text>}
      {!!item.photoUrl && (
        <Pressable accessibilityRole="imagebutton" accessibilityLabel="Ver foto" onPress={() => openExternal(item.photoUrl!)}>
          <Image source={{ uri: item.photoUrl }} style={{ width: '100%', aspectRatio: latest ? 4 / 3 : 16 / 9, borderRadius: 14, backgroundColor: colors.soft }} />
        </Pressable>
      )}

      <View style={{ flexDirection: 'row', gap: 6 }}>
        {REACTIONS.map(([key, icon, label]) => (
          <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: mine === key }}
            disabled={busy} onPress={() => choose(key)}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 14, backgroundColor: colors.soft, borderWidth: 2, borderColor: mine === key ? colors.primary : 'transparent' }}>
            <Text style={{ fontSize: 17, color: colors.text }}>{icon}{counts[key] ? ` ${counts[key]}` : ''}</Text>
            <Text numberOfLines={2} style={{ fontSize: 10, color: mine === key ? colors.text : colors.muted, textAlign: 'center' }}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Link label={comments ? 'Ocultar comentarios' : total ? `💬 ${total} ${total === 1 ? 'comentario' : 'comentarios'}` : '💬 Comentar'}
          onPress={() => (comments ? setComments(null) : run(reload))} />
        {item.can_delete ? (
          <Link label="Borrar" onPress={() => confirm('Borrar publicación', 'No se puede deshacer.', 'Borrar',
            () => run(async () => { await feed.deletePost(item.id); onRemoved(); }))} />
        ) : !item.mine && (
          <Link label="Denunciar" onPress={() => confirm('Denunciar publicación', 'Si es ofensiva o no debería estar aquí. Dejarás de verla.', 'Denunciar',
            () => run(async () => { await feed.flagItem(item.kind, item.id); onRemoved(); }))} />
        )}
      </View>

      {comments && (
        <>
          {comments.map((c) => (
            <View key={c.id} style={{ backgroundColor: colors.soft, borderRadius: 14, padding: 10, gap: 4 }}>
              <Text style={s.text}><Text style={{ fontWeight: '700' }}>{c.mine ? 'Tú' : c.author}:</Text> {c.body}</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={s.muted}>{when(c.created_at)}</Text>
                {c.can_delete
                  ? <Link label="Borrar comentario" onPress={() => run(async () => { await feed.deleteComment(c.id); await reload(); })} />
                  : <Link label="Denunciar comentario" onPress={() => confirm('Denunciar comentario', 'Dejarás de verlo.', 'Denunciar',
                    () => run(async () => { await feed.flagItem('comment', c.id); await reload(); }))} />}
              </View>
            </View>
          ))}
          <Field label="Tu comentario" value={draft} onChangeText={setDraft} maxLength={300} />
          <Button variant="ghost" title="Enviar" disabled={busy || !draft.trim()}
            onPress={() => run(async () => { await feed.addComment(item.kind, item.id, draft.trim()); setDraft(''); await reload(); })} />
        </>
      )}
      <Notice text={error} />
    </Card>
  );
}

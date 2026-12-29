import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { confirm } from '../lib/confirm';
import { openExternal } from '../lib/links';
import * as memories from '../services/memories';
import { colors } from '../theme';
import PhotoPicker from './PhotoPicker';
import { Button, Card, Field, Notice, errorText, s } from './ui';

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

/** Fotos y calificaciones: se muestra a quienes confirmaron la salida. */
export default function EventMemories({ eventId, userId, started, isOwner }: {
  eventId: string; userId: string; started: boolean; isOwner: boolean;
}) {
  const [photos, setPhotos] = useState<memories.Photo[]>([]);
  const [ratings, setRatings] = useState<memories.Ratings | null>(null);
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setPhotos(await memories.listPhotos(eventId, userId));
      if (!started) return;
      const next = await memories.getRatings(eventId);
      setRatings(next);
      if (next.mine) { setScore(next.mine.stars); setComment(next.mine.comment); }
    } catch (e) { setError(errorText(e)); }
  }, [eventId, userId, started]);
  useEffect(() => { load(); }, [load]);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(errorText(e)); }
    await load();
    setBusy(false);
  }

  return (
    <>
      {started && (
        <Card>
          <Text style={s.muted}>
            {ratings?.count ? `Calificación: ${ratings.average} de 5 (${ratings.count})` : 'Califica la salida'}
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} estrellas`} onPress={() => setScore(n)} style={{ padding: 6 }}>
                <Text style={{ fontSize: 32, color: n <= score ? colors.primary : colors.muted }}>{n <= score ? '★' : '☆'}</Text>
              </Pressable>
            ))}
          </View>
          <Field label="Comentario (opcional)" value={comment} onChangeText={setComment} maxLength={300} multiline />
          <Button title={ratings?.mine ? 'Actualizar calificación' : 'Calificar'} disabled={busy || !score}
            onPress={() => run(() => memories.rateEvent(eventId, score, comment))} />
          {ratings?.all.map((r, i) => (
            <Text key={i} style={s.text}>
              <Text style={{ color: colors.primary }}>{stars(r.stars)}</Text> {r.name || 'Motociclista'}{r.comment ? `: ${r.comment}` : ''}
            </Text>
          ))}
        </Card>
      )}
      <Card>
        <Text style={s.muted}>Fotos ({photos.length}) · las ven quienes confirmaron</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {photos.map((p) => (
            <View key={p.path} style={{ width: '31%', gap: 4 }}>
              <Pressable accessibilityRole="imagebutton" accessibilityLabel="Ver foto" onPress={() => openExternal(p.url)}>
                <Image source={{ uri: p.url }} style={{ width: '100%', aspectRatio: 1, borderRadius: 12, backgroundColor: colors.soft }} />
              </Pressable>
              {(p.mine || isOwner) && (
                <Pressable accessibilityRole="button" accessibilityLabel="Borrar foto"
                  onPress={() => confirm('Borrar foto', 'No se puede deshacer.', 'Borrar', () => run(() => memories.removePhoto(p.path)))}>
                  <Text style={[s.muted, { textAlign: 'center' }]}>Borrar</Text>
                </Pressable>
              )}
            </View>
          ))}
        </View>
        <PhotoPicker disabled={busy} onPick={(blobs) => run(async () => {
          if (!blobs.length) throw new Error('No se pudo leer la foto.');
          for (const blob of blobs) await memories.uploadPhoto(eventId, userId, blob);
        })} />
        {busy && <Notice tone="muted" text="Un momento…" />}
        <Notice text={error} />
      </Card>
    </>
  );
}

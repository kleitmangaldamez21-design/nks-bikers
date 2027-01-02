import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Text } from 'react-native';
import { CountryId, TOUR_COUNTRIES } from '../lib/tour';
import { setTourRanking, TourRanking, tourRanking } from '../services/tour';
import { Button, Card, Notice, errorText, s } from './ui';

/** Ranking voluntario de sellos verificados en un país. */
export default function TourRankingCard({ country }: { country: CountryId }) {
  const [ranking, setRanking] = useState<TourRanking>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try { setRanking(await tourRanking(country)); setError(''); }
    catch (e) { setRanking(undefined); setError(errorText(e)); }
  }, [country]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggle = async () => {
    setBusy(true);
    try { await setTourRanking(!ranking!.joined); await load(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };

  return (
    <Card>
      <Text style={s.title}>Ranking · {TOUR_COUNTRIES[country]}</Text>
      <Notice text={error} tone="muted" />
      {ranking && !ranking.joined && (
        <Text style={s.muted}>Si participas, los demás participantes verán tu nombre y cuántas rutas has sellado en cada país. Nada más.</Text>
      )}
      {ranking?.joined && (ranking.rows.length === 0
        ? <Text style={s.muted}>Nadie tiene sellos en este país todavía.</Text>
        : ranking.rows.map((r, i) => (
          <Text key={i} style={[s.text, r.me && { fontWeight: '700' }]}>
            {i + 1}. {r.name}{r.me ? ' (tú)' : ''} · {r.routes} {r.routes === 1 ? 'ruta' : 'rutas'}
          </Text>
        )))}
      {ranking && (
        <Button variant={ranking.joined ? 'ghost' : 'primary'} loading={busy}
          title={ranking.joined ? 'Salir del ranking' : 'Participar en el ranking'} onPress={toggle} />
      )}
    </Card>
  );
}

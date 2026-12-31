import { useState } from 'react';
import * as Location from 'expo-location';
import { Text, View } from 'react-native';
import { Kind, KINDS } from '../lib/hazards';
import { addReport } from '../services/reports';
import { Button, Card, Field, Notice, errorText, s } from './ui';

/** Reporta en la ubicación actual, solo estando detenido. */
export default function ReportForm({ moving, onDone }: { moving: boolean; onDone: (sent: boolean) => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send(kind: Kind) {
    setBusy(true); setError('');
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) throw new Error('Permite la ubicación para reportar.');
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      if ((coords.speed ?? 0) > 3) throw new Error('Detente en un lugar seguro antes de reportar.');
      await addReport(kind, coords.latitude, coords.longitude, note.trim());
      onDone(true);
    } catch (e) { setError(errorText(e)); setBusy(false); }
  }

  return (
    <Card>
      <Text style={s.text}>¿Qué hay aquí?</Text>
      {moving ? <Notice text="Detente en un lugar seguro antes de reportar." /> : (
        <>
          <Field label="Detalle (opcional)" value={note} onChangeText={setNote} maxLength={140} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(Object.keys(KINDS) as Kind[]).map((k) => (
              <View key={k} style={{ flexGrow: 1, flexBasis: '45%' }}>
                <Button variant="ghost" title={`${KINDS[k].icon} ${KINDS[k].label}`} disabled={busy} onPress={() => send(k)} />
              </View>
            ))}
          </View>
          <Text style={s.muted}>Se marca en tu ubicación actual y lo ven todos los usuarios, sin tu nombre.</Text>
        </>
      )}
      <Notice text={error} />
      <Button variant="ghost" title="Cancelar" onPress={() => onDone(false)} />
    </Card>
  );
}

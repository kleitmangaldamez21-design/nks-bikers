import { useCallback, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Button, Card, Field, Notice, errorText, s } from '../components/ui';
import { confirm } from '../lib/confirm';
import { kmLeft, Service, serviceTone } from '../lib/garage';
import { useUserId } from '../navigation/session';
import { addService, deleteService, loadGarage, setOdometer, updateService } from '../services/garage';

const toKm = (text: string) => (/^\d{1,6}$/.test(text.trim()) ? Number(text) : null);

export default function GarageScreen() {
  const userId = useUserId();
  const [km, setKm] = useState<number | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [odometer, setOdometerText] = useState('');
  const [kind, setKind] = useState('');
  const [every, setEvery] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    loadGarage(userId)
      .then((g) => { setKm(g.currentKm); setServices(g.services); })
      .catch((e) => setError(errorText(e)));
  }, [userId]);
  useFocusEffect(load);

  const run = (action: () => Promise<void>) => {
    setError('');
    action().then(load).catch((e) => setError(errorText(e)));
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Notice text={error} />
      <Card>
        <Text style={s.title}>{km === null ? '…' : `${km} km`}</Text>
        <Text style={s.muted}>Odómetro anotado más los recorridos grabados después. Corrígelo cuando quieras.</Text>
        <Field label="Kilometraje actual del tablero" value={odometer} onChangeText={setOdometerText} keyboardType="number-pad" maxLength={6} />
        <Button variant="ghost" title="Actualizar kilometraje" disabled={toKm(odometer) === null}
          onPress={() => run(async () => { await setOdometer(userId, toKm(odometer)!); setOdometerText(''); })} />
      </Card>
      {km !== null && services.map((item) => {
        const left = kmLeft(item, km);
        return (
          <Card key={item.id}>
            <Text style={s.text}>{item.kind}</Text>
            <Notice tone={serviceTone(left)} text={left <= 0 ? `Vencido hace ${-left} km` : `Faltan ${left} km`} />
            <Text style={s.muted}>Último a los {item.done_km} km · cada {item.every_km} km</Text>
            <Button variant="ghost" title="Hecho hoy" onPress={() => confirm('Registrar servicio', `${item.kind} a los ${km} km`, 'Registrar', () => run(() => updateService(item.id, km)))} />
            <Button variant="danger" title="Eliminar" onPress={() => confirm('Eliminar', item.kind, 'Eliminar', () => run(() => deleteService(item.id)))} />
          </Card>
        );
      })}
      <Card>
        <Text style={s.text}>Nuevo mantenimiento</Text>
        <Field label="Qué (aceite, llantas, cadena…)" value={kind} onChangeText={setKind} maxLength={60} />
        <Field label="Cada cuántos km" value={every} onChangeText={setEvery} keyboardType="number-pad" maxLength={6} />
        <Text style={s.muted}>Usa el intervalo del manual de tu moto. Se cuenta desde el kilometraje actual.</Text>
        <Button title="Agregar" disabled={km === null || !kind.trim() || !toKm(every)}
          onPress={() => run(async () => { await addService({ kind: kind.trim(), every_km: toKm(every)!, done_km: km! }); setKind(''); setEvery(''); })} />
      </Card>
    </ScrollView>
  );
}

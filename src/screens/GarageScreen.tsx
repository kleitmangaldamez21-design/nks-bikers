import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Chips from '../components/Chips';
import DateField from '../components/DateField';
import { Button, Card, Field, Notice, errorText, s } from '../components/ui';
import { confirm } from '../lib/confirm';
import { Bike, bikeName, daysLeft, isoDate, kmLeft, serviceTone, showDate } from '../lib/garage';
import { money, parseAmount } from '../lib/money';
import { addRideKm, Garage, insert, loadGarage, pendingMeters, remove, setOdometer, update } from '../services/garage';

const toInt = (text: string) => (/^\d{1,7}$/.test(text.trim()) ? Number(text) : null);
const emptyBike = { brand: '', model: '', year: '', cc: '', kml: '', km: '' };

export default function GarageScreen() {
  const [data, setData] = useState<Garage | null>(null);
  const [selected, setSelected] = useState('');
  const [tab, setTab] = useState<'service' | 'log' | 'doc' | 'bike'>('service');
  const [pending, setPending] = useState(0);
  const [form, setForm] = useState(emptyBike);
  const [odometer, setOdometerText] = useState('');
  const [kind, setKind] = useState('');
  const [every, setEvery] = useState('');
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState(isoDate());
  const [expires, setExpires] = useState('');
  const [round, setRound] = useState(0); // reinicia los campos de fecha
  const [error, setError] = useState('');

  const bike = data?.bikes.find((b) => b.id === selected) ?? data?.bikes[0];

  const load = useCallback(async () => {
    try {
      const next = await loadGarage();
      setData(next);
      const current = next.bikes.find((b) => b.id === selected) ?? next.bikes[0];
      setPending(current ? await pendingMeters(current.id) : 0);
    } catch (e) { setError(errorText(e)); }
  }, [selected]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const run = (action: () => Promise<unknown>) => {
    setError('');
    action().then(load).catch((e) => setError(errorText(e)));
  };

  const addBike = () => run(async () => {
    await insert('bikes', {
      brand: form.brand.trim(), model: form.model.trim(), year: toInt(form.year), cc: toInt(form.cc),
      km_per_l: parseAmount(form.kml), odometer_km: toInt(form.km) ?? 0,
    });
    setForm(emptyBike); setTab('service');
  });

  const bikeForm = (
    <Card>
      <Text style={s.text}>Agregar moto</Text>
      <Field label="Marca" value={form.brand} onChangeText={(brand) => setForm({ ...form, brand })} maxLength={40} />
      <Field label="Modelo" value={form.model} onChangeText={(model) => setForm({ ...form, model })} maxLength={60} />
      <Field label="Año (opcional)" value={form.year} onChangeText={(year) => setForm({ ...form, year })} keyboardType="number-pad" maxLength={4} />
      <Field label="Cilindraje en cc (opcional)" value={form.cc} onChangeText={(cc) => setForm({ ...form, cc })} keyboardType="number-pad" maxLength={4} />
      <Field label="Rendimiento en km por litro (opcional)" value={form.kml} onChangeText={(kml) => setForm({ ...form, kml })} keyboardType="decimal-pad" maxLength={5} />
      <Field label="Kilometraje actual" value={form.km} onChangeText={(km) => setForm({ ...form, km })} keyboardType="number-pad" maxLength={7} />
      <Button title="Guardar moto" disabled={!form.model.trim()} onPress={addBike} />
    </Card>
  );

  if (!data || !bike) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Notice text={error} />
        {!data ? !error && <Text style={s.muted}>Cargando…</Text> : bikeForm}
      </ScrollView>
    );
  }

  const services = data.services.filter((x) => x.bike_id === bike.id);
  const logs = data.logs.filter((x) => x.bike_id === bike.id);
  const docs = data.docs.filter((x) => x.bike_id === bike.id);
  const spent = logs.reduce((sum, x) => sum + Number(x.cost), 0);
  const describe = (b: Bike) => [b.year, b.cc && `${b.cc} cc`, b.km_per_l && `${Number(b.km_per_l)} km/l`].filter(Boolean).join(' · ');

  const register = (what: string, km: number) => insert('bike_logs', {
    bike_id: bike.id, kind: what, done_on: date || isoDate(), km, cost: parseAmount(cost) ?? 0, notes: notes.trim(),
  });

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Notice text={error} />
      {data.bikes.length > 1 && <Chips options={data.bikes.map((b) => [b.id, bikeName(b)])} value={bike.id} onChange={setSelected} />}
      <Card>
        <Text style={s.muted}>{bikeName(bike)}{describe(bike) ? ` · ${describe(bike)}` : ''}</Text>
        <Text style={s.title}>{bike.odometer_km} km</Text>
        {pending >= 1000 && (
          <>
            <Text style={s.muted}>Grabaste {Math.round(pending / 1000)} km que aún no están sumados. Súmalos solo si los hiciste en esta moto.</Text>
            <Button title={`Sumar ${Math.round(pending / 1000)} km a esta moto`} onPress={() => run(() => addRideKm(bike.id))} />
          </>
        )}
        <Field label="Kilometraje del tablero" value={odometer} onChangeText={setOdometerText} keyboardType="number-pad" maxLength={7} />
        <Button variant="ghost" title="Actualizar kilometraje" disabled={toInt(odometer) === null}
          onPress={() => run(async () => { await setOdometer(bike.id, toInt(odometer)!); setOdometerText(''); })} />
        <Text style={s.muted}>Gastado en mantenimiento registrado: {money(spent)}</Text>
      </Card>

      <Chips options={[['service', 'Recordatorios'], ['log', 'Historial'], ['doc', 'Documentos'], ['bike', 'Motos']]} value={tab} onChange={setTab} />

      {tab === 'service' && (
        <>
          {services.map((item) => {
            const left = kmLeft(item, bike.odometer_km);
            return (
              <Card key={item.id}>
                <Text style={s.text}>{item.kind}</Text>
                <Notice tone={serviceTone(left)} text={left <= 0 ? `Vencido hace ${-left} km` : `Faltan ${left} km`} />
                <Text style={s.muted}>Último a los {item.done_km} km · cada {item.every_km} km</Text>
                <Button variant="ghost" title="Hecho hoy" onPress={() => confirm('Registrar servicio',
                  `${item.kind} a los ${bike.odometer_km} km. Queda en el historial; allí puedes anotar costos.`, 'Registrar',
                  () => run(async () => {
                    await insert('bike_logs', { bike_id: bike.id, kind: item.kind, done_on: isoDate(), km: bike.odometer_km });
                    await update('services', item.id, { done_km: bike.odometer_km });
                  }))} />
                <Button variant="danger" title="Eliminar" onPress={() => confirm('Eliminar', item.kind, 'Eliminar', () => run(() => remove('services', item.id)))} />
              </Card>
            );
          })}
          <Card>
            <Text style={s.text}>Nuevo recordatorio</Text>
            <Chips options={['Aceite', 'Llantas', 'Frenos', 'Cadena'].map((k) => [k, k])} value={kind} onChange={setKind} />
            <Field label="Qué mantenimiento" value={kind} onChangeText={setKind} maxLength={60} />
            <Field label="Cada cuántos km" value={every} onChangeText={setEvery} keyboardType="number-pad" maxLength={6} />
            <Text style={s.muted}>Usa el intervalo del manual de tu moto. Se cuenta desde el kilometraje actual.</Text>
            <Button title="Agregar" disabled={!kind.trim() || !toInt(every)}
              onPress={() => run(async () => {
                await insert('services', { bike_id: bike.id, kind: kind.trim(), every_km: toInt(every)!, done_km: bike.odometer_km });
                setKind(''); setEvery('');
              })} />
          </Card>
        </>
      )}

      {tab === 'log' && (
        <>
          <Card>
            <Text style={s.text}>Anotar mantenimiento</Text>
            <Field label="Qué se hizo" value={kind} onChangeText={setKind} maxLength={60} />
            <DateField key={round} label="Fecha" value={date} onChange={setDate} />
            <Field label="Costo en $ (opcional)" value={cost} onChangeText={setCost} keyboardType="decimal-pad" maxLength={10} />
            <Field label="Notas (taller, repuesto…)" value={notes} onChangeText={setNotes} maxLength={300} />
            <Button title="Guardar en el historial" disabled={!kind.trim() || !date || (!!cost.trim() && parseAmount(cost) === null)}
              onPress={() => run(async () => { await register(kind.trim(), bike.odometer_km); setKind(''); setCost(''); setNotes(''); setRound(round + 1); })} />
          </Card>
          {logs.length === 0 && <Text style={s.muted}>Sin mantenimientos anotados.</Text>}
          {logs.map((x) => (
            <Card key={x.id}>
              <Text style={s.text}>{x.kind}{Number(x.cost) > 0 ? ` · ${money(Number(x.cost))}` : ''}</Text>
              <Text style={s.muted}>{showDate(x.done_on)} · {x.km} km{x.notes ? ` · ${x.notes}` : ''}</Text>
              <Button variant="danger" title="Eliminar" onPress={() => confirm('Eliminar registro', x.kind, 'Eliminar', () => run(() => remove('bike_logs', x.id)))} />
            </Card>
          ))}
        </>
      )}

      {tab === 'doc' && (
        <>
          {docs.map((x) => {
            const left = daysLeft(x.expires_on);
            return (
              <Card key={x.id}>
                <Text style={s.text}>{x.name}</Text>
                <Notice tone={left < 0 ? 'danger' : left <= 30 ? 'muted' : 'success'}
                  text={left < 0 ? `Venció el ${showDate(x.expires_on)}` : `Vence el ${showDate(x.expires_on)} (${left} días)`} />
                <Button variant="danger" title="Eliminar" onPress={() => confirm('Eliminar documento', x.name, 'Eliminar', () => run(() => remove('bike_docs', x.id)))} />
              </Card>
            );
          })}
          <Card>
            <Text style={s.text}>Nuevo documento</Text>
            <Chips options={['Circulación', 'Seguro', 'Licencia'].map((k) => [k, k])} value={kind} onChange={setKind} />
            <Field label="Documento" value={kind} onChangeText={setKind} maxLength={60} />
            <DateField key={round} label="Fecha de vencimiento" value={expires} onChange={setExpires} />
            <Text style={s.muted}>Solo se guarda el nombre y la fecha, no el documento ni su número.</Text>
            <Button title="Agregar" disabled={!kind.trim() || !expires}
              onPress={() => run(async () => { await insert('bike_docs', { bike_id: bike.id, name: kind.trim(), expires_on: expires }); setKind(''); setExpires(''); setRound(round + 1); })} />
          </Card>
        </>
      )}

      {tab === 'bike' && (
        <View style={{ gap: 16 }}>
          {bikeForm}
          <Button variant="danger" title={`Eliminar ${bikeName(bike)}`} onPress={() => confirm('Eliminar moto',
            'Se borran sus recordatorios, historial y documentos.', 'Eliminar', () => run(async () => { await remove('bikes', bike.id); setSelected(''); }))} />
        </View>
      )}
    </ScrollView>
  );
}

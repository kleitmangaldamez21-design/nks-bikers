import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import Chips from '../Chips';
import DateField from '../DateField';
import { Button, Card, Field, Notice, errorText, s } from '../ui';
import { isoDate } from '../../lib/garage';
import { fuelEstimate, money, parseAmount } from '../../lib/money';
import { listEvents, EventSummary } from '../../services/events';
import { loadGarage } from '../../services/garage';
import { saveTrip, TripDetail } from '../../services/trips';

/** Crear o editar un viaje. Puede ligarse a una salida propia para compartir gastos con quienes confirmaron. */
export default function TripForm({ trip, onSaved, onCancel }: { trip?: TripDetail; onSaved: (id: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(trip?.name ?? '');
  const [starts, setStarts] = useState(trip?.starts_on ?? isoDate());
  const [ends, setEnds] = useState(trip?.ends_on ?? isoDate());
  const [budget, setBudget] = useState(trip?.budget ? String(Number(trip.budget)) : '');
  const [km, setKm] = useState(trip?.distance_km ? String(trip.distance_km) : '');
  const [event, setEvent] = useState(trip?.event_id ?? '');
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [kmPerL, setKmPerL] = useState('');
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    listEvents().then((list) => setEvents(list.filter((e) => e.is_owner).slice(-6))).catch(() => {});
    loadGarage().then((g) => { const b = g.bikes.find((x) => x.km_per_l); if (b) setKmPerL(String(Number(b.km_per_l))); }).catch(() => {});
  }, []);

  const distance = /^\d{1,5}$/.test(km.trim()) ? Number(km) : 0;
  const yieldKm = parseAmount(kmPerL), liter = parseAmount(price);
  const estimate = distance && yieldKm && liter ? fuelEstimate(distance, yieldKm, liter) : null;
  const valid = name.trim() && starts && ends && ends >= starts && (!budget.trim() || parseAmount(budget) !== null);

  async function save() {
    setBusy(true); setError('');
    try {
      onSaved(await saveTrip({
        trip: trip?.id ?? null, name: name.trim(), starts_on: starts, ends_on: ends,
        budget: parseAmount(budget) ?? 0, distance_km: distance, event: event || null,
      }));
    } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  return (
    <Card>
      <Text style={s.text}>{trip ? 'Editar viaje' : 'Nuevo viaje'}</Text>
      <Field label="Nombre del viaje" value={name} onChangeText={setName} maxLength={80} />
      <DateField label="Empieza" value={starts} onChange={(v) => { setStarts(v); if (v && ends < v) setEnds(v); }} />
      <DateField key={starts} label="Termina" value={ends} onChange={setEnds} />
      <Field label="Distancia total en km (opcional)" value={km} onChangeText={setKm} keyboardType="number-pad" maxLength={5} />
      <Field label="Presupuesto en $ (opcional)" value={budget} onChangeText={setBudget} keyboardType="decimal-pad" maxLength={10} />
      <Text style={s.muted}>Calcular combustible</Text>
      <Field label="Rendimiento de la moto (km por litro)" value={kmPerL} onChangeText={setKmPerL} keyboardType="decimal-pad" maxLength={5} />
      <Field label="Precio del litro en $" value={price} onChangeText={setPrice} keyboardType="decimal-pad" maxLength={6} />
      {estimate && <Text style={s.text}>Aprox. {estimate.liters.toFixed(1)} L · {money(estimate.cost)} por moto</Text>}
      {events.length > 0 && (
        <>
          <Text style={s.muted}>Ligar a una salida tuya: quienes confirmaron verán el viaje y podrán dividir gastos.</Text>
          <Chips options={[['', 'Ninguna'], ...events.map((e): [string, string] => [e.id, e.title])]} value={event} onChange={setEvent} />
        </>
      )}
      <Notice text={error} />
      <Button title="Guardar viaje" loading={busy} disabled={!valid} onPress={save} />
      <Button variant="ghost" title="Cancelar" onPress={onCancel} />
    </Card>
  );
}

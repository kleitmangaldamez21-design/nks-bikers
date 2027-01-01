import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Meter } from '../components/charts';
import Chips from '../components/Chips';
import DateField from '../components/DateField';
import ExpenseForm from '../components/trips/ExpenseForm';
import TripForm from '../components/trips/TripForm';
import { Button, Card, Field, Notice, errorText, s } from '../components/ui';
import { confirm } from '../lib/confirm';
import { downloadText, printHtml } from '../lib/download';
import { showDate } from '../lib/garage';
import { openExternal } from '../lib/links';
import { balances, budgetStatus, byCategory, CATEGORIES, money, settlements, total } from '../lib/money';
import { ReportData, reportCsv, reportHtml } from '../lib/report';
import { getEvent } from '../services/events';
import type { RootStack } from '../navigation';
import { useUserId } from '../navigation/session';
import { listRides, RideSummary } from '../services/rides';
import * as api from '../services/trips';
import { colors, WARNING_COLOR } from '../theme';

const BUDGET_COLOR = { ok: colors.primary, warn: WARNING_COLOR, over: colors.danger };

export default function TripScreen({ route, navigation }: NativeStackScreenProps<RootStack, 'Viaje'>) {
  const { id } = route.params;
  const userId = useUserId();
  const [trip, setTrip] = useState<api.TripDetail | null>();
  const [rides, setRides] = useState<RideSummary[]>([]);
  const [tab, setTab] = useState<'expenses' | 'stages' | 'balance' | 'report'>('expenses');
  const [editing, setEditing] = useState(false);
  const [day, setDay] = useState('');
  const [title, setTitle] = useState('');
  const [lodging, setLodging] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [line, setLine] = useState<[number, number][] | null>(null);
  const eventId = trip?.event_id;

  // Ruta de la salida del viaje, para dibujarla en el informe.
  useEffect(() => {
    if (!eventId) return setLine(null);
    getEvent(eventId).then((e) => setLine(e.route)).catch(() => setLine(null));
  }, [eventId]);

  const load = useCallback(() => api.tripDetail(id).then(setTrip).catch((e) => setError(errorText(e))), [id]);
  useFocusEffect(useCallback(() => {
    load();
    listRides(userId).then((r) => setRides(r.rides)).catch(() => {});
  }, [load, userId]));

  const run = (action: () => Promise<unknown>) => {
    setError('');
    action().then(load).catch((e) => setError(errorText(e)));
  };

  if (!trip) {
    return <View style={[s.screen, s.content]}><Notice tone={error ? 'danger' : 'muted'}
      text={error || (trip === null ? 'Este viaje no existe o no participas en él.' : 'Cargando…')} /></View>;
  }

  const expenses = trip.expenses.map((e) => ({ ...e, amount: Number(e.amount), liters: e.liters === null ? null : Number(e.liters) }));
  const payments = trip.payments.map((p) => ({ ...p, amount: Number(p.amount) }));
  const spent = total(expenses);
  const budget = Number(trip.budget);
  const status = budgetStatus(spent, budget);
  const name = (uid: string) => (uid === userId ? 'Tú' : trip.members.find((m) => m.id === uid)?.name || 'Motociclista');
  const balance = balances(trip.members, expenses, payments);
  const due = settlements(balance);

  // Recorridos propios grabados entre las fechas del viaje (hora local).
  const from = new Date(`${trip.starts_on}T00:00:00`).getTime();
  const to = new Date(`${trip.ends_on}T23:59:59`).getTime();
  const during = rides.filter((r) => Date.parse(r.started_at) >= from && Date.parse(r.started_at) <= to);
  const report: ReportData = {
    ...trip, budget, expenses, payments, route: line,
    ride: { count: during.length, km: during.reduce((a, r) => a + r.distance_m, 0) / 1000, moving_s: during.reduce((a, r) => a + r.moving_s, 0) },
  };
  const km = trip.distance_km || Math.round(report.ride.km);
  const safe = (action: () => void) => { setError(''); try { action(); } catch (e) { setError(errorText(e)); } };

  if (editing) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <TripForm trip={trip} onSaved={() => { setEditing(false); load(); }} onCancel={() => setEditing(false)} />
        <Button variant="danger" title="Eliminar viaje" onPress={() => confirm('Eliminar viaje',
          'Se borran etapas y pagos. Los gastos quedan en el historial de quien los anotó.', 'Eliminar',
          () => api.deleteTrip(id).then(() => navigation.goBack()).catch((e) => setError(errorText(e))))} />
        <Notice text={error} />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Notice text={error} />
      <Card>
        <Text style={s.title}>{trip.name}</Text>
        <Text style={s.muted}>{showDate(trip.starts_on)}{trip.ends_on !== trip.starts_on ? ` a ${showDate(trip.ends_on)}` : ''} · {trip.members.length} {trip.members.length === 1 ? 'participante' : 'participantes'}</Text>
        <Text style={s.title}>{money(spent)}</Text>
        {budget > 0 && <Meter label={`Presupuesto ${money(budget)}`} value={`${Math.floor(status.part * 100)} %`} part={status.part} color={BUDGET_COLOR[status.level]} />}
        <Notice text={status.level === 'over' ? `Presupuesto superado por ${money(spent - budget)}.` : status.level === 'warn' ? 'Ya usaste más del 80 % del presupuesto.' : ''} tone={status.level === 'over' ? 'danger' : 'muted'} />
        {km > 0 && <Text style={s.muted}>{km} km · {money(spent / km)} por km</Text>}
        {trip.is_owner && <Button variant="ghost" title="Editar viaje" onPress={() => setEditing(true)} />}
        {!!trip.event_id && <Button variant="ghost" title="Ver la salida" onPress={() => navigation.navigate('Salida', { id: trip.event_id! })} />}
      </Card>

      <Chips options={[['expenses', 'Gastos'], ['stages', 'Etapas'], ['balance', 'Saldos'], ['report', 'Informe']]} value={tab} onChange={setTab} />

      {tab === 'expenses' && (
        <>
          <ExpenseForm tripId={id} canShare={trip.members.length > 1} onSaved={load} />
          {byCategory(expenses).length > 0 && (
            <Card>
              {byCategory(expenses).map((c) => <Meter key={c.category} label={CATEGORIES[c.category]} value={money(c.amount)} part={c.amount / spent} />)}
            </Card>
          )}
          {expenses.map((e) => (
            <Card key={e.id}>
              <Text style={s.text}>{money(e.amount)} · {CATEGORIES[e.category]}</Text>
              <Text style={s.muted}>{[showDate(e.spent_on), `pagó ${name(e.user_id)}`, e.shared ? 'dividido' : 'solo suyo', e.note].filter(Boolean).join(' · ')}</Text>
              {!!e.receipt_path && <Button variant="ghost" title="Ver comprobante"
                onPress={() => api.receiptUrl(e.receipt_path!).then(openExternal).catch((x) => setError(errorText(x)))} />}
              {e.user_id === userId && <Button variant="danger" title="Eliminar" onPress={() => confirm('Eliminar gasto', money(e.amount), 'Eliminar', () => run(() => api.deleteExpense(e.id)))} />}
            </Card>
          ))}
        </>
      )}

      {tab === 'stages' && (
        <>
          {trip.stages.length === 0 && <Text style={s.muted}>Sin etapas. Úsalas para los días, descansos y hospedaje.</Text>}
          {trip.stages.map((x) => (
            <Card key={x.id}>
              <Text style={s.muted}>{showDate(x.day)}</Text>
              <Text style={s.text}>{x.title}</Text>
              {!!x.lodging && <Text style={s.muted}>Hospedaje: {x.lodging}</Text>}
              {!!x.notes && <Text style={s.muted}>{x.notes}</Text>}
              {trip.is_owner && <Button variant="danger" title="Eliminar" onPress={() => confirm('Eliminar etapa', x.title, 'Eliminar', () => run(() => api.deleteStage(x.id)))} />}
            </Card>
          ))}
          {trip.is_owner && (
            <Card>
              <Text style={s.text}>Nueva etapa</Text>
              <DateField key={trip.stages.length} label="Día" value={day || trip.starts_on} onChange={setDay} />
              <Field label="Tramo (ej. San Salvador a Suchitoto)" value={title} onChangeText={setTitle} maxLength={80} />
              <Field label="Hospedaje (opcional)" value={lodging} onChangeText={setLodging} maxLength={120} />
              <Field label="Descansos y notas (opcional)" value={notes} onChangeText={setNotes} maxLength={300} />
              <Button title="Agregar etapa" disabled={!title.trim()} onPress={() => run(async () => {
                await api.addStage(id, { day: day || trip.starts_on, title, lodging, notes });
                setTitle(''); setLodging(''); setNotes(''); setDay('');
              })} />
            </Card>
          )}
        </>
      )}

      {tab === 'balance' && (
        <>
          <Card>
            <Text style={s.muted}>Los gastos divididos se reparten en partes iguales entre los participantes actuales.</Text>
            {balance.map((m) => (
              <Text key={m.id} style={s.text}>{name(m.id)}: {m.balance === 0 ? 'al día' : m.balance > 0 ? `le deben ${money(m.balance)}` : `debe ${money(-m.balance)}`}</Text>
            ))}
          </Card>
          {due.map((p) => (
            <Card key={`${p.from.id}-${p.to.id}`}>
              <Text style={s.text}>{name(p.from.id)} → {name(p.to.id)}: {money(p.amount)}</Text>
              {(p.from.id === userId || p.to.id === userId) && <Button variant="ghost" title="Marcar como pagado"
                onPress={() => confirm('Registrar pago', `${money(p.amount)} de ${name(p.from.id)} a ${name(p.to.id)}`, 'Registrar',
                  () => run(() => api.addPayment(id, p.from.id, p.to.id, p.amount)))} />}
            </Card>
          ))}
          {payments.map((p) => (
            <Card key={p.id}>
              <Text style={s.muted}>Pagado: {name(p.from_user)} → {name(p.to_user)} · {money(p.amount)}</Text>
              {(p.from_user === userId || p.to_user === userId) && <Button variant="danger" title="Anular pago"
                onPress={() => confirm('Anular pago', money(p.amount), 'Anular', () => run(() => api.deletePayment(p.id)))} />}
            </Card>
          ))}
        </>
      )}

      {tab === 'report' && (
        <Card>
          <Text style={s.text}>Informe final</Text>
          <Text style={s.muted}>Incluye fechas, kilómetros, participantes, gastos, costo por km, presupuesto, etapas y saldos. Solo ves los gastos divididos y los tuyos.</Text>
          <Button title="Guardar como PDF" onPress={() => safe(() => printHtml(reportHtml(report)))} />
          <Button variant="ghost" title="Descargar para Excel (CSV)" onPress={() => safe(() => downloadText(`viaje-${trip.starts_on}.csv`, 'text/csv;charset=utf-8', reportCsv(report)))} />
        </Card>
      )}
    </ScrollView>
  );
}

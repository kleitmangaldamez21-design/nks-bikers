// Centro de avisos: mantenimiento, documentos y presupuestos que necesitan atención.
import { Bike, bikeName, daysLeft, Doc, kmLeft, Service, showDate } from './garage';
import { budgetStatus, money } from './money';

export type AppAlert = { key: string; level: 'danger' | 'warn'; text: string; screen: 'Mi garaje' | 'Viaje'; id?: string };

export function appAlerts(d: {
  bikes: Bike[]; services: Service[]; docs: Doc[];
  trips: { id: string; name: string; budget: number; spent: number; ends_on: string }[];
}, today: string): AppAlert[] {
  const out: AppAlert[] = [];
  const bike = (id: string) => { const b = d.bikes.find((x) => x.id === id); return b ? bikeName(b) : 'Tu moto'; };
  for (const s of d.services) {
    const b = d.bikes.find((x) => x.id === s.bike_id);
    if (!b) continue;
    const left = kmLeft(s, b.odometer_km);
    if (left <= 300) out.push({ key: s.id, level: left <= 0 ? 'danger' : 'warn', screen: 'Mi garaje',
      text: `${bikeName(b)}: ${s.kind} ${left <= 0 ? `vencido hace ${-left} km` : `en ${left} km`}` });
  }
  for (const doc of d.docs) {
    const left = daysLeft(doc.expires_on, today);
    if (left <= 30) out.push({ key: doc.id, level: left < 0 ? 'danger' : 'warn', screen: 'Mi garaje',
      text: `${bike(doc.bike_id)}: ${doc.name} ${left < 0 ? 'venció' : 'vence'} el ${showDate(doc.expires_on)}` });
  }
  for (const t of d.trips) {
    // Los viajes terminados hace más de un mes ya no avisan.
    if (daysLeft(t.ends_on, today) < -30) continue;
    const { level, part } = budgetStatus(t.spent, t.budget);
    if (level !== 'ok') out.push({ key: t.id, level: level === 'over' ? 'danger' : 'warn', screen: 'Viaje', id: t.id,
      text: `${t.name}: ${Math.floor(part * 100)} % del presupuesto (${money(t.spent)} de ${money(t.budget)})` });
  }
  return out.sort((a, b) => Number(b.level === 'danger') - Number(a.level === 'danger'));
}

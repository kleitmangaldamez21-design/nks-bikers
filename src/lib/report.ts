// Informe final de un viaje: tabla para Excel (CSV) y página para guardar como PDF.
import { formatDuration } from './geo';
import { showDate } from './garage';
import { balances, byCategory, CATEGORIES, Expense, Member, money, Payment, settlements, total } from './money';

export type ReportData = {
  name: string; starts_on: string; ends_on: string; budget: number; distance_km: number;
  members: Member[]; expenses: Expense[]; payments: Payment[];
  stages: { day: string; title: string; lodging: string }[];
  ride: { count: number; km: number; moving_s: number }; // recorridos grabados por quien genera el informe
  route?: [number, number][] | null; // [longitud, latitud] de la salida del viaje
};

function summary(d: ReportData) {
  const shared = d.expenses.filter((e) => e.shared);
  const all = total(d.expenses);
  const km = d.distance_km || Math.round(d.ride.km);
  return {
    all, shared: total(shared), own: total(d.expenses.filter((e) => !e.shared)), km,
    perKm: km > 0 ? all / km : null,
    perMember: d.members.length ? total(shared) / d.members.length : 0,
  };
}

function facts(d: ReportData): [string, string][] {
  const x = summary(d);
  return [
    ['Fechas', d.starts_on === d.ends_on ? showDate(d.starts_on) : `${showDate(d.starts_on)} a ${showDate(d.ends_on)}`],
    ['Kilómetros del viaje', x.km ? `${x.km}` : 'Sin datos'],
    ['Grabado en la app', d.ride.count ? `${d.ride.km.toFixed(1)} km · ${formatDuration(d.ride.moving_s)}` : 'Sin recorridos en esas fechas'],
    ['Participantes', d.members.map((m) => m.name || 'Motociclista').join(', ')],
    ['Gasto total', money(x.all)],
    ['Gastos compartidos', money(x.shared)],
    ['Gastos propios', money(x.own)],
    ['Promedio compartido por participante', money(x.perMember)],
    ['Costo por km', x.perKm === null ? 'Sin datos' : money(x.perKm)],
    ['Presupuesto', d.budget > 0 ? `${money(d.budget)} (${x.all <= d.budget ? `quedan ${money(d.budget - x.all)}` : `excedido por ${money(x.all - d.budget)}`})` : 'Sin presupuesto'],
  ];
}

// Las celdas que empiezan como fórmula se neutralizan para que Excel no las ejecute.
export const cell = (v: string | number) => {
  const text = typeof v === 'number' ? String(v) : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${text.replace(/"/g, '""')}"`;
};

export function reportCsv(d: ReportData): string {
  const name = (id: string) => d.members.find((m) => m.id === id)?.name || 'Motociclista';
  const rows: (string | number)[][] = [
    ['Informe del viaje', d.name], ...facts(d), [],
    ['Fecha', 'Categoría', 'Monto', 'Pagó', 'Compartido', 'Descripción'],
    ...d.expenses.map((e) => [showDate(e.spent_on), CATEGORIES[e.category], e.amount, name(e.user_id), e.shared ? 'Sí' : 'No', e.note]),
    [], ['Categoría', 'Total'], ...byCategory(d.expenses).map((c) => [CATEGORIES[c.category], c.amount]),
    [], ['Etapa', 'Fecha', 'Hospedaje'], ...d.stages.map((s) => [s.title, showDate(s.day), s.lodging]),
  ];
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

export const escape = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const table = (head: string[], rows: string[][]) => rows.length
  ? `<table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${escape(c)}</td>`).join('')}</tr>`).join('')}</table>`
  : '<p>Sin registros.</p>';

/** Dibujo de la ruta sin mapa de fondo, para que el informe no dependa de internet. */
export function routeSvg(line: [number, number][], width = 640, height = 260): string {
  if (line.length < 2) return '';
  // La longitud se encoge según la latitud para no deformar el trazo.
  const k = Math.cos((line[0][1] * Math.PI) / 180);
  const xs = line.map((p) => p[0] * k), ys = line.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pad = 12;
  const scale = Math.min((width - pad * 2) / (maxX - minX || 1e-9), (height - pad * 2) / (maxY - minY || 1e-9));
  const at = (i: number): [string, string] => [
    ((width - (maxX - minX) * scale) / 2 + (xs[i] - minX) * scale).toFixed(1),
    ((height - (maxY - minY) * scale) / 2 + (maxY - ys[i]) * scale).toFixed(1),
  ];
  const dot = (i: number, color: string) => `<circle cx="${at(i)[0]}" cy="${at(i)[1]}" r="6" fill="${color}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" style="border:1px solid #ddd">`
    + `<polyline fill="none" stroke="#c94f06" stroke-width="3" stroke-linejoin="round" points="${line.map((_, i) => at(i).join(',')).join(' ')}"/>`
    + `${dot(0, '#1f9d55')}${dot(line.length - 1, '#c42b1c')}</svg>`;
}

export function reportHtml(d: ReportData): string {
  const name = (id: string) => d.members.find((m) => m.id === id)?.name || 'Motociclista';
  const due = settlements(balances(d.members, d.expenses, d.payments));
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escape(d.name)}</title><style>
body{font:13px system-ui,sans-serif;color:#17161a;margin:32px}h1{margin:0;color:#c94f06}h2{font-size:15px;margin:22px 0 8px}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #ddd;padding:5px 8px;text-align:left;vertical-align:top}th{background:#f4f2ee}
</style></head><body><h1>${escape(d.name)}</h1><p>Informe final · Nk's Bikers</p>
${table(['Dato', 'Valor'], facts(d))}
${d.route && d.route.length > 1 ? `<h2>Trazo de la ruta</h2>${routeSvg(d.route)}<p>Verde: salida. Rojo: llegada.</p>` : ''}
<h2>Gasto por categoría</h2>${table(['Categoría', 'Total'], byCategory(d.expenses).map((c) => [CATEGORIES[c.category], money(c.amount)]))}
<h2>Detalle de gastos</h2>${table(['Fecha', 'Categoría', 'Monto', 'Pagó', 'Compartido', 'Descripción'],
    d.expenses.map((e) => [showDate(e.spent_on), CATEGORIES[e.category], money(e.amount), name(e.user_id), e.shared ? 'Sí' : 'No', e.note]))}
<h2>Etapas y hospedaje</h2>${table(['Fecha', 'Etapa', 'Hospedaje'], d.stages.map((s) => [showDate(s.day), s.title, s.lodging]))}
<h2>Saldos pendientes</h2>${table(['Quién paga', 'A quién', 'Monto'], due.map((p) => [p.from.name || 'Motociclista', p.to.name || 'Motociclista', money(p.amount)]))}
</body></html>`;
}

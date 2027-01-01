// Informe de participación de una rodada: quién fue, a qué hora llegó y qué pasó.
import { INCIDENTS, IncidentKind } from './family';
import type { CheckIn } from './group';
import { cell, escape, table } from './report';

export type RideReport = {
  title: string; starts_at: string; started_at: string | null; closed_at: string | null; started_by: string | null;
  riders: { name: string; status: CheckIn | 'removed' | null; joined_at: string | null; finished_at: string | null }[];
  log: { name: string; status: string; at: string }[];
  incidents?: { name: string; kind: IncidentKind; note: string; at: string }[];
};

const who = (name: string) => name || 'Motociclista';
export const clock = (iso: string | null) =>
  (iso ? new Date(iso).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }) : '—');
export const day = (iso: string) => new Date(iso).toLocaleDateString('es');

export function outcome(status: RideReport['riders'][number]['status']): string {
  if (status === null) return 'No activó el modo rodada';
  if (status === 'arrived') return 'Llegó';
  if (status === 'left') return 'Se retiró';
  if (status === 'removed') return 'Retirado por el organizador';
  return 'Sin confirmar llegada';
}

const EVENTS: Record<string, string> = {
  ok: 'En ruta', fuel: 'Necesita combustible', mechanic: 'Falla mecánica', help: 'Pidió ayuda (SOS)',
  arrived: 'Llegó', left: 'Se retiró', removed: 'Retirado por el organizador',
};
export const eventText = (status: string) => EVENTS[status] ?? status;

export function counts(d: RideReport) {
  const of = (...s: RideReport['riders'][number]['status'][]) => d.riders.filter((r) => s.includes(r.status)).length;
  const total = d.riders.length;
  return { total, activated: total - of(null), arrived: of('arrived'), left: of('left', 'removed'), helps: d.log.filter((l) => l.status === 'help').length };
}

function facts(d: RideReport): [string, string][] {
  const c = counts(d);
  return [
    ['Salida', `${day(d.starts_at)} ${clock(d.starts_at)}`],
    ['Inició', d.started_at ? `${who(d.started_by ?? '')} a las ${clock(d.started_at)}` : 'Nadie activó el modo rodada'],
    ['Cierre', d.closed_at ? `${day(d.closed_at)} ${clock(d.closed_at)}` : 'Sin cerrar'],
    ['Confirmados', `${c.total}`],
    ['Activaron el modo rodada', `${c.activated}`],
    ['Llegaron', `${c.arrived}`],
    ['Se retiraron', `${c.left}`],
    ['Alertas SOS', `${c.helps}`],
  ];
}

const riderRows = (d: RideReport) => d.riders.map((r) => [who(r.name), outcome(r.status), clock(r.joined_at), clock(r.finished_at)]);
const logRows = (d: RideReport) => d.log.map((l) => [clock(l.at), who(l.name), eventText(l.status)]);
const RIDER_HEAD = ['Participante', 'Resultado', 'Activó', 'Terminó'];
const LOG_HEAD = ['Hora', 'Participante', 'Aviso'];
const incidentRows = (d: RideReport) => (d.incidents ?? []).map((i) => [clock(i.at), who(i.name), INCIDENTS[i.kind], i.note]);
const INCIDENT_HEAD = ['Hora', 'Participante', 'Incidente', 'Detalle'];

export function rideReportCsv(d: RideReport): string {
  const rows = [['Informe de participación', d.title], ...facts(d), [], RIDER_HEAD, ...riderRows(d), [], LOG_HEAD, ...logRows(d), [], INCIDENT_HEAD, ...incidentRows(d)];
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

export function rideReportHtml(d: RideReport): string {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escape(d.title)}</title><style>
body{font:13px system-ui,sans-serif;color:#17161a;margin:32px}h1{margin:0;color:#c94f06}h2{font-size:15px;margin:22px 0 8px}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #ddd;padding:5px 8px;text-align:left;vertical-align:top}th{background:#f4f2ee}
</style></head><body><h1>${escape(d.title)}</h1><p>Informe de participación · Nk's Bikers</p>
${table(['Dato', 'Valor'], facts(d))}
<h2>Participantes</h2>${table(RIDER_HEAD, riderRows(d))}
<h2>Bitácora de avisos</h2>${table(LOG_HEAD, logRows(d))}
<h2>Incidentes registrados</h2>${table(INCIDENT_HEAD, incidentRows(d))}
</body></html>`;
}

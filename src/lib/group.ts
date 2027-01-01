// Lógica del modo rodada: semáforo, quién se separó del grupo y qué avisar.
import { haversine, TrackPoint } from './geo';

export type CheckIn = 'ok' | 'fuel' | 'mechanic' | 'help' | 'arrived' | 'left';

export type GroupRider = {
  user_id: string; name: string; bike: string;
  status: CheckIn | null; // null: confirmó pero no ha activado el modo rodada
  lat: number | null; lon: number | null; speed_kmh: number | null; battery: number | null;
  age_s: number | null;   // segundos desde su última posición
  still_s: number | null; // segundos que llevaba sin moverse al enviarla
};

export type Light = 'riding' | 'stopped' | 'sos' | 'lost' | 'arrived' | 'left' | 'pending';

export const LOW_BATTERY = 20;
const STOPPED_AFTER_S = 120;

/** Distingue una parada real (sigue enviando, sin moverse) de una ubicación desactualizada. */
export function light(r: GroupRider, lostAfterS: number): Light {
  if (r.status === null) return 'pending';
  if (r.status === 'arrived' || r.status === 'left') return r.status;
  if (r.status === 'help') return 'sos';
  if (r.lat === null || r.age_s === null || r.age_s > lostAfterS) return 'lost';
  if (r.status === 'fuel' || r.status === 'mechanic' || (r.still_s ?? 0) >= STOPPED_AFTER_S) return 'stopped';
  return 'riding';
}

export const meters = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  haversine([a.lat, a.lon, 0, 0, 0] as TrackPoint, [b.lat, b.lon, 0, 0, 0] as TrackPoint);

type Located = GroupRider & { lat: number; lon: number };

/** Participantes con posición reciente y que siguen en la rodada. */
export const connected = (riders: GroupRider[], lostAfterS: number) =>
  riders.filter((r): r is Located => ['riding', 'stopped', 'sos'].includes(light(r, lostAfterS)) && r.lat !== null
    && r.age_s !== null && r.age_s <= lostAfterS);

/**
 * Quiénes quedaron fuera del grupo. Se agrupa a quienes están encadenados a menos de `gapM`;
 * el grupo principal es el más numeroso (en empate, el del líder).
 */
export function separated(riders: GroupRider[], gapM: number, lostAfterS: number, leaderId: string | null): Set<string> {
  const left = connected(riders, lostAfterS);
  const groups: Located[][] = [];
  while (left.length) {
    const group = [left.pop()!];
    for (let i = 0; i < group.length; i++) {
      for (let j = left.length - 1; j >= 0; j--) {
        if (meters(group[i], left[j]) <= gapM) group.push(...left.splice(j, 1));
      }
    }
    groups.push(group);
  }
  const leads = (g: Located[]) => (g.some((r) => r.user_id === leaderId) ? 1 : 0);
  groups.sort((a, b) => b.length - a.length || leads(b) - leads(a));
  // Con dos motociclistas sin líder no se sabe quién se quedó: se marcan los dos.
  const tie = groups.length > 1 && groups[0].length === groups[1].length && !leads(groups[0]);
  return new Set(groups.slice(tie ? 0 : 1).flat().map((r) => r.user_id));
}

export type Alert = { key: string; userId: string; level: 'danger' | 'warn'; text: string };

export type Helper = { helper: string; target: string };

const nameOf = (riders: GroupRider[], id: string) => riders.find((r) => r.user_id === id)?.name || 'Motociclista';

/** Nombres de quienes dijeron "voy a ayudar" a esta persona. */
export const helpersOf = (helpers: Helper[], riders: GroupRider[], target: string) =>
  helpers.filter((h) => h.target === target).map((h) => nameOf(riders, h.helper));

/** Resumen para quien organiza: quién falta por llegar, quién no ha activado y quién se fue. */
export function tally(riders: GroupRider[]) {
  const names = (test: (r: GroupRider) => boolean) => riders.filter(test).map((r) => r.name || 'Motociclista');
  return {
    onRoad: names((r) => r.status !== null && r.status !== 'arrived' && r.status !== 'left'),
    arrived: names((r) => r.status === 'arrived'),
    left: names((r) => r.status === 'left'),
    inactive: names((r) => r.status === null),
  };
}

export function rideAlerts(riders: GroupRider[], o: { me: string; gapM: number; lostAfterS: number; leaderId: string | null; helpers?: Helper[] }): Alert[] {
  const away = separated(riders, o.gapM, o.lostAfterS, o.leaderId);
  const out: Alert[] = [];
  const add = (r: GroupRider, kind: string, level: Alert['level'], text: string) =>
    out.push({ key: `${kind}:${r.user_id}`, userId: r.user_id, level, text });
  for (const r of riders) {
    const mine = r.user_id === o.me;
    const who = mine ? 'Tú' : r.name || 'Motociclista';
    const state = light(r, o.lostAfterS);
    if (mine) for (const h of o.helpers?.filter((x) => x.target === o.me) ?? []) {
      out.push({ key: `helping:${h.helper}`, userId: h.helper, level: 'warn', text: `${nameOf(riders, h.helper)} va a ayudarte.` });
    }
    if (state === 'pending' || state === 'arrived') continue;
    if (state === 'left') { if (!mine) add(r, 'left', 'warn', `${who} se retiró de la rodada.`); continue; }
    if (state === 'sos') add(r, 'sos', 'danger', mine ? 'Pediste ayuda: tu grupo lo está viendo.' : `${who} necesita ayuda (SOS).`);
    if (state === 'lost') add(r, 'lost', 'danger', mine ? 'El grupo no está recibiendo tu ubicación.' : `${who} sin señal.`);
    if (away.has(r.user_id)) add(r, 'away', 'warn', mine ? 'Te alejaste del grupo.' : `${who} se separó del grupo.`);
    if (r.status === 'fuel') add(r, 'fuel', 'warn', `${who}: necesita combustible.`);
    if (r.status === 'mechanic') add(r, 'mechanic', 'warn', `${who}: problema mecánico.`);
    if (r.battery !== null && r.battery <= LOW_BATTERY) add(r, 'battery', 'warn', mine ? `Tu batería está al ${r.battery}%.` : `${who}: batería al ${r.battery}%.`);
  }
  return out.sort((a, b) => Number(b.level === 'danger') - Number(a.level === 'danger'));
}

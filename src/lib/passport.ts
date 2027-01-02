// Pasaporte motociclista: qué municipios (o distritos/cantones) tocan los recorridos grabados.
// Los límites vienen de public/passport/*.json (ver scripts/passport/build.py).
import type { TrackPoint } from './geo';
import { haversine } from './geo';

export const COUNTRIES = ['sv', 'gt', 'hn', 'ni', 'cr'] as const;
export type Code = (typeof COUNTRIES)[number];
/** Cambiar si se regeneran los límites: obliga a revisar de nuevo los recorridos. */
export const DATA_VERSION = 1;

/** Anillo como enteros (lon, lat × 10000); cada par es la diferencia con el anterior. */
type Encoded = number[][][];
export type CountryFile = {
  code: Code; name: string; levels: string[]; departments: string[];
  groups: string[]; // municipios de El Salvador (agrupan distritos)
  units: [name: string, department: number, group: number, polygons: Encoded][];
};

type Box = [minLon: number, minLat: number, maxLon: number, maxLat: number];
export type Unit = {
  name: string; department: number; group: number;
  polygons: number[][][]; // anillos planos [lon, lat, lon, lat…]
  boxes: Box[];
};
export type Country = Omit<CountryFile, 'units'> & { units: Unit[] };

const decode = (ring: number[]): number[] => {
  const out = new Array<number>(ring.length);
  let x = 0, y = 0;
  for (let i = 0; i < ring.length; i += 2) {
    x += ring[i]; y += ring[i + 1];
    out[i] = x / 10000; out[i + 1] = y / 10000;
  }
  return out;
};

const boxOf = (ring: number[]): Box => {
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < ring.length; i += 2) {
    box[0] = Math.min(box[0], ring[i]); box[1] = Math.min(box[1], ring[i + 1]);
    box[2] = Math.max(box[2], ring[i]); box[3] = Math.max(box[3], ring[i + 1]);
  }
  return box;
};

export function parseCountry(file: CountryFile): Country {
  return {
    ...file,
    units: file.units.map(([name, department, group, encoded]) => {
      const polygons = encoded.map((rings) => rings.map(decode));
      return { name, department, group, polygons, boxes: polygons.map((rings) => boxOf(rings[0])) };
    }),
  };
}

function inRing(lon: number, lat: number, ring: number[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    if (ring[i + 1] > lat !== ring[j + 1] > lat
      && lon < ((ring[j] - ring[i]) * (lat - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) inside = !inside;
  }
  return inside;
}

/** El primer anillo de cada polígono es el borde; los siguientes, huecos. */
export function contains(unit: Unit, lat: number, lon: number): boolean {
  return unit.polygons.some((rings, p) => {
    const [minLon, minLat, maxLon, maxLat] = unit.boxes[p];
    if (lon < minLon || lon > maxLon || lat < minLat || lat > maxLat) return false;
    return rings.reduce((inside, ring) => inside !== inRing(lon, lat, ring), false);
  });
}

export const unitKey = (code: Code, index: number) => `${code}:${index}`;

const SAMPLE_M = 100;
const MIN_SAMPLES = 3; // evita contar al vecino por una carretera que va sobre el límite

/**
 * Unidades visitadas en un recorrido. Se toma un punto cada ~100 m y una unidad cuenta con
 * 3 puntos dentro, o si el recorrido empezó o terminó en ella.
 */
export function visitedUnits(track: TrackPoint[], countries: Country[]): string[] {
  const hits = new Map<string, number>();
  let last: TrackPoint | undefined;
  let previous: { key: string; unit: Unit } | undefined;
  track.forEach((point, i) => {
    const end = i === 0 || i === track.length - 1;
    if (!end && last && haversine(last, point) < SAMPLE_M) return;
    last = point;
    const [lat, lon] = point;
    if (!previous || !contains(previous.unit, lat, lon)) { // casi siempre seguimos en la misma
      previous = undefined;
      for (const country of countries) {
        const index = country.units.findIndex((u) => contains(u, lat, lon));
        if (index >= 0) { previous = { key: unitKey(country.code, index), unit: country.units[index] }; break; }
      }
    }
    if (previous) hits.set(previous.key, (hits.get(previous.key) ?? 0) + (end ? MIN_SAMPLES : 1));
  });
  return [...hits].filter(([, count]) => count >= MIN_SAMPLES).map(([key]) => key);
}

export type RideVisit = { started_at: string; keys: string[] };

/** Primera fecha en que se visitó cada unidad. */
export function firstVisits(rides: RideVisit[]): Map<string, string> {
  const first = new Map<string, string>();
  for (const ride of rides) {
    for (const key of ride.keys) {
      const known = first.get(key);
      if (!known || ride.started_at < known) first.set(key, ride.started_at);
    }
  }
  return first;
}

export type Place = { name: string; date?: string };
export type Group = { name: string; places: Place[] };
export type Department = { name: string; done: number; total: number; groups: Group[] };

/** Departamentos con sus municipios (y distritos, en El Salvador) y lo visitado en cada uno. */
export function summarize(country: Country, visits: Map<string, string>) {
  const departments: Department[] = country.departments.map((name) => ({ name, done: 0, total: 0, groups: [] }));
  const groups = new Map<string, Group>();
  const doneGroups = new Set<number>();
  country.units.forEach((unit, index) => {
    const department = departments[unit.department];
    const id = `${unit.department}:${unit.group}`;
    let group = groups.get(id);
    if (!group) {
      group = { name: unit.group >= 0 ? country.groups[unit.group] : '', places: [] };
      groups.set(id, group);
      department.groups.push(group);
    }
    const date = visits.get(unitKey(country.code, index));
    group.places.push({ name: unit.name, date });
    department.total++;
    if (date) { department.done++; doneGroups.add(unit.group); }
  });
  return {
    departments,
    done: departments.reduce((n, d) => n + d.done, 0),
    total: country.units.length,
    departmentsDone: departments.filter((d) => d.done > 0).length,
    groupsDone: country.groups.length ? doneGroups.size : 0,
  };
}

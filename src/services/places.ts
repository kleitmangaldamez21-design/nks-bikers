// Búsqueda de direcciones (Photon) y puntos de interés (Overpass), ambos con datos de OpenStreetMap.
// Son servidores públicos de uso moderado: solo se consulta cuando la persona lo pide.
import { parsePois, Poi, PoiKind, poiQuery } from '../lib/poi';
import type { LngLat } from './routes';

export type Place = { id: string; label: string; lngLat: LngLat };

export async function searchPlaces(text: string, near: LngLat): Promise<Place[]> {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(text)}&lon=${near[0]}&lat=${near[1]}&limit=5`;
  const res = await fetch(url).catch(() => null);
  if (!res?.ok) throw new Error('No se pudo buscar. Intenta de nuevo en un momento.');
  return ((await res.json()).features ?? []).map((f: any, i: number): Place => {
    const p = f.properties ?? {};
    const label = [p.name, p.street, p.city, p.state, p.country].filter(Boolean);
    return { id: `${p.osm_id}-${i}`, label: [...new Set(label)].join(', '), lngLat: f.geometry.coordinates };
  });
}

export async function findPois(kind: PoiKind, line: LngLat[]): Promise<Poi[]> {
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `data=${encodeURIComponent(poiQuery(kind, line))}`,
  }).catch(() => null);
  if (!res?.ok) throw new Error('El servicio de lugares está ocupado. Intenta en un minuto.');
  return parsePois(kind, await res.json());
}

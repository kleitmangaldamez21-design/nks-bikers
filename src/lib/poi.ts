export type PoiKind = 'fuel' | 'workshop' | 'stop' | 'lodging';
export type Poi = { id: string; kind: PoiKind; name: string; lngLat: [number, number] };

/** Marca en el mapa: un lugar (color según tipo) o un motociclista. */
export type MapPin = { id: string; name: string; lngLat: [number, number]; kind?: PoiKind; color?: string; label?: string };

export const POI_LABEL: Record<PoiKind, string> = { fuel: 'Gasolineras', workshop: 'Talleres', stop: 'Paradas', lodging: 'Hoteles' };
export const POI_COLOR: Record<PoiKind, string> = { fuel: '#2E9BFF', workshop: '#B36BFF', stop: '#4CCB7A', lodging: '#F2B233' };

const FILTERS: Record<PoiKind, string[]> = {
  fuel: ['["amenity"="fuel"]'],
  workshop: ['["shop"~"^(motorcycle|motorcycle_repair|tyres)$"]'],
  lodging: ['["tourism"~"^(hotel|hostel|guest_house|motel)$"]'],
  stop: ['["amenity"~"^(restaurant|cafe)$"]', '["tourism"="viewpoint"]', '["highway"="rest_area"]'],
};

/** Toma como máximo `max` puntos de la línea, conservando inicio y fin. */
export function sample<T>(line: T[], max: number): T[] {
  if (line.length <= max) return line;
  return Array.from({ length: max }, (_, i) => line[Math.round((i * (line.length - 1)) / (max - 1))]);
}

/** Consulta Overpass alrededor de un punto o a lo largo de una ruta. */
export function poiQuery(kind: PoiKind, line: [number, number][]): string {
  const radius = line.length > 1 ? 500 : 5000;
  const coords = sample(line, 80).map(([lon, lat]) => `${lat.toFixed(5)},${lon.toFixed(5)}`).join(',');
  const parts = FILTERS[kind].map((f) => `nwr${f}(around:${radius},${coords});`).join('');
  return `[out:json][timeout:25];(${parts});out center 60;`;
}

export function parsePois(kind: PoiKind, json: any): Poi[] {
  return (json?.elements ?? []).flatMap((e: any): Poi[] => {
    const lat = e.lat ?? e.center?.lat;
    const lon = e.lon ?? e.center?.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') return [];
    const name = e.tags?.name || e.tags?.brand || 'Sin nombre registrado';
    return [{ id: `${e.type}/${e.id}`, kind, name, lngLat: [lon, lat] }];
  });
}

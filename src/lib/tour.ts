// Pasaporte de Rutas: catálogo de misiones y reglas de niveles.
// Los puntos son aproximados y la ficha es orientativa: ninguna ruta está validada en carretera.
// El trazado, la distancia y el tiempo se calculan por carretera al abrir la app.

export type Collection = 'volcanes' | 'pacifico' | 'playas' | 'maya' | 'pueblos';
export const COLLECTIONS: Record<Collection, string> = {
  volcanes: '🌋 Volcanes', pacifico: '🌊 Pacífico', playas: '🏝️ Playas escondidas', maya: '🏛️ Ruta Maya', pueblos: '🏘️ Pueblos con encanto',
};
export type Difficulty = 'Fácil' | 'Media' | 'Exigente';
export type Terrain = 'Asfalto' | 'Asfalto y tierra';
export type Stop = { name: string; lat: number; lon: number };
export type TourRoute = {
  id: string; country: 'SV'; collection: Collection; name: string; summary: string;
  difficulty: Difficulty; curves: 'Pocas' | 'Algunas' | 'Muchas'; terrain: Terrain; bike: string; season: string;
  alerts: string[]; stops: Stop[];
};

const stop = (name: string, lat: number, lon: number): Stop => ({ name, lat, lon });
const DRY = 'Noviembre a abril (época seca)';
const ANY = 'Cualquier motocicleta';
const DUAL = 'Doble propósito o con buena suspensión';
const MOUNTAIN = 'Neblina y frío en la parte alta';
const route = (r: Omit<TourRoute, 'country'>): TourRoute => ({ country: 'SV', ...r });

export const ROUTES: TourRoute[] = [
  route({ id: 'sv-cerro-verde', collection: 'volcanes', name: 'Cerro Verde y lago de Coatepeque', summary: 'Subida entre el lago y los volcanes.',
    difficulty: 'Media', curves: 'Muchas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: [MOUNTAIN],
    stops: [stop('El Congo', 13.9089, -89.4958), stop('Cerro Verde', 13.8322, -89.6336)] }),
  route({ id: 'sv-boqueron', collection: 'volcanes', name: 'El Boquerón', summary: 'Del valle al cráter del volcán de San Salvador.',
    difficulty: 'Fácil', curves: 'Muchas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: [MOUNTAIN, 'Tráfico los fines de semana'],
    stops: [stop('Santa Tecla', 13.6769, -89.2797), stop('El Boquerón', 13.7342, -89.2944)] }),
  route({ id: 'sv-conchagua', collection: 'volcanes', name: 'Conchagua y golfo de Fonseca', summary: 'Hacia el volcán que mira al golfo.',
    difficulty: 'Media', curves: 'Algunas', terrain: 'Asfalto y tierra', bike: DUAL, season: DRY, alerts: ['El ascenso al mirador puede ser de tierra y piedra'],
    stops: [stop('La Unión', 13.3369, -87.8439), stop('Conchagua', 13.3078, -87.8647)] }),
  route({ id: 'sv-alegria', collection: 'volcanes', name: 'Laguna de Alegría', summary: 'Pueblo de montaña y laguna en un cráter.',
    difficulty: 'Media', curves: 'Muchas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: [MOUNTAIN],
    stops: [stop('Santiago de María', 13.4833, -88.4667), stop('Alegría', 13.505, -88.488)] }),
  route({ id: 'sv-surf-city', collection: 'pacifico', name: 'La Libertad, El Tunco y El Zonte', summary: 'Carretera del Litoral frente al mar.',
    difficulty: 'Fácil', curves: 'Algunas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Túneles y camiones en la carretera del Litoral'],
    stops: [stop('La Libertad', 13.4883, -89.3222), stop('El Tunco', 13.4945, -89.383), stop('El Zonte', 13.4975, -89.4395)] }),
  route({ id: 'sv-cobanos', collection: 'pacifico', name: 'Los Cóbanos', summary: 'De Sonsonate a la costa de arrecifes.',
    difficulty: 'Fácil', curves: 'Pocas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Calor fuerte a mediodía'],
    stops: [stop('Sonsonate', 13.7189, -89.7242), stop('Los Cóbanos', 13.525, -89.806)] }),
  route({ id: 'sv-jiquilisco', collection: 'pacifico', name: 'Bahía de Jiquilisco', summary: 'Del valle de Usulután a los manglares.',
    difficulty: 'Fácil', curves: 'Pocas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Calor fuerte a mediodía'],
    stops: [stop('Usulután', 13.35, -88.45), stop('Jiquilisco', 13.3167, -88.5833), stop('Puerto El Triunfo', 13.2833, -88.55)] }),
  route({ id: 'sv-barra-santiago', collection: 'playas', name: 'Barra de Santiago', summary: 'Costa occidental hasta el estero.',
    difficulty: 'Media', curves: 'Pocas', terrain: 'Asfalto y tierra', bike: ANY, season: DRY, alerts: ['El acceso final puede tener tramos en mal estado', 'Cobertura irregular'],
    stops: [stop('Acajutla', 13.5928, -89.8275), stop('Barra de Santiago', 13.6906, -89.9992)] }),
  route({ id: 'sv-el-cuco', collection: 'playas', name: 'San Miguel a El Cuco', summary: 'De la ciudad a la playa de oriente.',
    difficulty: 'Fácil', curves: 'Algunas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Calor fuerte a mediodía'],
    stops: [stop('San Miguel', 13.4833, -88.1833), stop('El Cuco', 13.18, -88.12)] }),
  route({ id: 'sv-joya-ceren', collection: 'maya', name: 'San Andrés y Joya de Cerén', summary: 'Dos sitios arqueológicos del valle de Zapotitán.',
    difficulty: 'Fácil', curves: 'Pocas', terrain: 'Asfalto', bike: ANY, season: 'Todo el año', alerts: ['Carretera Panamericana: tráfico pesado', 'Revisa el horario de los sitios'],
    stops: [stop('Santa Tecla', 13.6769, -89.2797), stop('San Andrés', 13.8005, -89.389), stop('Joya de Cerén', 13.8276, -89.3569)] }),
  route({ id: 'sv-tazumal', collection: 'maya', name: 'Tazumal y Casa Blanca', summary: 'De Santa Ana a las ruinas de Chalchuapa.',
    difficulty: 'Fácil', curves: 'Pocas', terrain: 'Asfalto', bike: ANY, season: 'Todo el año', alerts: ['Revisa el horario de los sitios'],
    stops: [stop('Santa Ana', 13.9942, -89.5597), stop('Casa Blanca', 13.9885, -89.6715), stop('Tazumal', 13.9795, -89.6741)] }),
  route({ id: 'sv-flores', collection: 'pueblos', name: 'Ruta de las Flores', summary: 'Pueblos cafetaleros de Sonsonate a Ahuachapán.',
    difficulty: 'Media', curves: 'Muchas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: [MOUNTAIN, 'Mucha gente los fines de semana'],
    stops: [stop('Sonsonate', 13.7189, -89.7242), stop('Nahuizalco', 13.7775, -89.7367), stop('Juayúa', 13.8414, -89.7456), stop('Apaneca', 13.86, -89.8011), stop('Ataco', 13.8703, -89.8486), stop('Ahuachapán', 13.9214, -89.845)] }),
  route({ id: 'sv-suchitoto', collection: 'pueblos', name: 'Suchitoto', summary: 'Pueblo colonial junto al lago Suchitlán.',
    difficulty: 'Fácil', curves: 'Algunas', terrain: 'Asfalto', bike: ANY, season: 'Todo el año', alerts: [],
    stops: [stop('San Martín', 13.739, -89.057), stop('Suchitoto', 13.9381, -89.0278)] }),
  route({ id: 'sv-pital', collection: 'pueblos', name: 'La Palma y las faldas de El Pital', summary: 'Artesanías y montaña en el norte.',
    difficulty: 'Exigente', curves: 'Muchas', terrain: 'Asfalto y tierra', bike: DUAL, season: DRY, alerts: [MOUNTAIN, 'Pendientes fuertes', 'Cerca de la frontera con Honduras', 'Cobertura irregular'],
    stops: [stop('La Palma', 14.3167, -89.1667), stop('San Ignacio', 14.3333, -89.1833), stop('Subida a El Pital', 14.35, -89.12)] }),
  route({ id: 'sv-perquin', collection: 'pueblos', name: 'Perquín y la Ruta de Paz', summary: 'Montaña e historia en Morazán.',
    difficulty: 'Media', curves: 'Muchas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: [MOUNTAIN],
    stops: [stop('San Francisco Gotera', 13.695, -88.1056), stop('Perquín', 13.95, -88.1667)] }),
];

export const TOTAL_PLANNED = 100;

/** Solo cuentan los sellos verificados (GPS y foto). */
export type StampInfo = { route_id: string; verified: boolean };

export const LEVELS = [
  { icon: '🥉', name: 'Explorador SV', routes: 5, countries: 1 },
  { icon: '🥈', name: 'Mototurista CA', routes: 25, countries: 2 },
  { icon: '🥇', name: 'Leyenda CA', routes: 75, countries: 4 },
];

export function progress(stamps: StampInfo[]) {
  const done = new Set(stamps.filter((s) => s.verified).map((s) => s.route_id));
  const countries = new Set(ROUTES.filter((r) => done.has(r.id)).map((r) => r.country)).size;
  return {
    done,
    levels: LEVELS.map((l) => ({ ...l, reached: done.size >= l.routes && countries >= l.countries })),
    collections: (Object.keys(COLLECTIONS) as Collection[]).map((id) => {
      const routes = ROUTES.filter((r) => r.collection === id);
      return { id, name: COLLECTIONS[id], done: routes.filter((r) => done.has(r.id)).length, total: routes.length };
    }),
  };
}

const at = (s: Stop) => `${s.lat},${s.lon}`;
export function googleMapsUrl(r: TourRoute): string {
  const via = r.stops.slice(1, -1).map(at).join('|');
  return `https://www.google.com/maps/dir/?api=1&origin=${at(r.stops[0])}&destination=${at(r.stops[r.stops.length - 1])}`
    + `${via ? `&waypoints=${encodeURIComponent(via)}` : ''}&travelmode=driving`;
}
/** Waze solo admite un destino: lleva al inicio de la ruta. */
export const wazeUrl = (r: TourRoute) => `https://waze.com/ul?ll=${at(r.stops[0])}&navigate=yes`;

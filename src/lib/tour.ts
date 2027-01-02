// Pasaporte de Rutas: catálogo de misiones y reglas de niveles.
// Los puntos son aproximados y la ficha es orientativa: ninguna ruta está validada en carretera.
// El trazado, la distancia y el tiempo se calculan por carretera al abrir la app.

export type Collection = 'volcanes' | 'pacifico' | 'playas' | 'maya' | 'pueblos';
export const COLLECTIONS: Record<Collection, string> = {
  volcanes: '🌋 Volcanes', pacifico: '🌊 Pacífico', playas: '🏝️ Playas escondidas', maya: '🏛️ Ruta Maya', pueblos: '🏘️ Pueblos con encanto',
};
export type Difficulty = 'Fácil' | 'Media' | 'Exigente';
export type Terrain = 'Asfalto' | 'Asfalto y tierra';
export type CountryId = 'SV' | 'GT' | 'HN' | 'NI';
export const TOUR_COUNTRIES: Record<CountryId, string> = { SV: 'El Salvador', GT: 'Guatemala', HN: 'Honduras', NI: 'Nicaragua' };
export const COUNTRY_IDS = Object.keys(TOUR_COUNTRIES) as CountryId[];
export type Stop = { name: string; lat: number; lon: number };
export type TourRoute = {
  id: string; country: CountryId; collection: Collection; name: string; summary: string;
  difficulty: Difficulty; curves: 'Pocas' | 'Algunas' | 'Muchas'; terrain: Terrain; bike: string; season: string;
  alerts: string[]; stops: Stop[];
};

const stop = (name: string, lat: number, lon: number): Stop => ({ name, lat, lon });
const DRY = 'Noviembre a abril (época seca)';
const ANY = 'Cualquier motocicleta';
const DUAL = 'Doble propósito o con buena suspensión';
const MOUNTAIN = 'Neblina y frío en la parte alta';
// El país sale del prefijo del identificador (igual que en el ranking del servidor).
const route = (r: Omit<TourRoute, 'country'>): TourRoute => ({ country: r.id.slice(0, 2).toUpperCase() as CountryId, ...r });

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
  // Guatemala
  route({ id: 'gt-antigua', collection: 'pueblos', name: 'Ciudad de Guatemala a Antigua', summary: 'De la capital a la ciudad colonial.',
    difficulty: 'Fácil', curves: 'Algunas', terrain: 'Asfalto', bike: ANY, season: 'Todo el año', alerts: ['Tráfico pesado al salir de la capital'],
    stops: [stop('Ciudad de Guatemala', 14.64072, -90.51327), stop('Antigua Guatemala', 14.56111, -90.73444)] }),
  route({ id: 'gt-pacaya', collection: 'volcanes', name: 'Amatitlán y volcán de Pacaya', summary: 'Del lago a las faldas del volcán.',
    difficulty: 'Media', curves: 'Muchas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Volcán activo: revisa los avisos antes de ir'],
    stops: [stop('Amatitlán', 14.4774, -90.63489), stop('San Vicente Pacaya', 14.41466, -90.63613)] }),
  route({ id: 'gt-atitlan', collection: 'volcanes', name: 'Lago de Atitlán', summary: 'Por el altiplano hasta la orilla del lago.',
    difficulty: 'Exigente', curves: 'Muchas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: [MOUNTAIN, 'Bajada fuerte hacia el lago'],
    stops: [stop('Chimaltenango', 14.66111, -90.81944), stop('Sololá', 14.77222, -91.18333), stop('Panajachel', 14.74185, -91.15676)] }),
  route({ id: 'gt-zunil', collection: 'volcanes', name: 'Quetzaltenango a Zunil', summary: 'Valle entre volcanes en el occidente.',
    difficulty: 'Media', curves: 'Algunas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: [MOUNTAIN],
    stops: [stop('Quetzaltenango', 14.83472, -91.51806), stop('Zunil', 14.78463, -91.48345)] }),
  route({ id: 'gt-chichi', collection: 'pueblos', name: 'Altiplano de Quiché', summary: 'Mercados y pueblos del altiplano.',
    difficulty: 'Media', curves: 'Muchas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: [MOUNTAIN, 'Mucha gente en días de mercado'],
    stops: [stop('Tecpán', 14.76181, -90.99247), stop('Chichicastenango', 14.94333, -91.11116), stop('Santa Cruz del Quiché', 15.03085, -91.14871)] }),
  route({ id: 'gt-semuc', collection: 'pueblos', name: 'Cobán a Lanquín', summary: 'Montaña verde camino a Semuc Champey.',
    difficulty: 'Exigente', curves: 'Muchas', terrain: 'Asfalto y tierra', bike: DUAL, season: DRY, alerts: [MOUNTAIN, 'Lluvia frecuente y derrumbes', 'Cobertura irregular'],
    stops: [stop('Cobán', 15.47083, -90.37083), stop('Lanquín', 15.575, -89.979)] }),
  route({ id: 'gt-tikal', collection: 'maya', name: 'Flores a Tikal', summary: 'Por la selva de Petén hasta la gran ciudad maya.',
    difficulty: 'Fácil', curves: 'Pocas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Fauna en la carretera', 'Revisa el horario y las reglas de ingreso al parque'],
    stops: [stop('Flores', 16.92258, -89.89941), stop('Tikal', 17.225, -89.6133)] }),
  route({ id: 'gt-quirigua', collection: 'maya', name: 'Puerto Barrios a Quiriguá', summary: 'Entre bananeras hasta las estelas mayas.',
    difficulty: 'Fácil', curves: 'Pocas', terrain: 'Asfalto', bike: ANY, season: 'Todo el año', alerts: ['Camiones en la carretera al Atlántico', 'Calor fuerte a mediodía'],
    stops: [stop('Puerto Barrios', 15.72778, -88.59444), stop('Quiriguá', 15.2696, -89.0406)] }),
  route({ id: 'gt-monterrico', collection: 'pacifico', name: 'Escuintla a Monterrico', summary: 'Hacia las playas de arena volcánica.',
    difficulty: 'Fácil', curves: 'Pocas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Calor fuerte a mediodía', 'Puede haber peaje'],
    stops: [stop('Escuintla', 14.3009, -90.78581), stop('Puerto San José', 13.9274, -90.82166), stop('Monterrico', 13.8942, -90.48)] }),
  route({ id: 'gt-champerico', collection: 'pacifico', name: 'Retalhuleu a Champerico', summary: 'Recta al mar en la costa sur.',
    difficulty: 'Fácil', curves: 'Pocas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Calor fuerte a mediodía'],
    stops: [stop('Retalhuleu', 14.53611, -91.67778), stop('Champerico', 14.29337, -91.91214)] }),
  // Honduras
  route({ id: 'hn-copan', collection: 'maya', name: 'Santa Rosa a Copán Ruinas', summary: 'Montañas de occidente hasta las ruinas.',
    difficulty: 'Media', curves: 'Muchas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Cerca de la frontera con Guatemala', 'Revisa el horario del sitio'],
    stops: [stop('Santa Rosa de Copán', 14.76667, -88.77917), stop('Copán Ruinas', 14.8403, -89.1551)] }),
  route({ id: 'hn-gracias', collection: 'pueblos', name: 'Santa Rosa a Gracias', summary: 'Ruta lenca entre pinos.',
    difficulty: 'Media', curves: 'Muchas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: [MOUNTAIN],
    stops: [stop('Santa Rosa de Copán', 14.76667, -88.77917), stop('Gracias', 14.59028, -88.58194)] }),
  route({ id: 'hn-valle-angeles', collection: 'pueblos', name: 'Valle de Ángeles', summary: 'Escapada de montaña desde la capital.',
    difficulty: 'Fácil', curves: 'Muchas', terrain: 'Asfalto', bike: ANY, season: 'Todo el año', alerts: ['Mucha gente los fines de semana'],
    stops: [stop('Tegucigalpa', 14.0818, -87.20681), stop('Valle de Ángeles', 14.1583, -87.04)] }),
  route({ id: 'hn-san-juancito', collection: 'pueblos', name: 'Valle de Ángeles a San Juancito', summary: 'Antiguo pueblo minero junto a La Tigra.',
    difficulty: 'Media', curves: 'Muchas', terrain: 'Asfalto y tierra', bike: ANY, season: DRY, alerts: [MOUNTAIN, 'El acceso al pueblo puede estar en mal estado'],
    stops: [stop('Valle de Ángeles', 14.1583, -87.04), stop('San Juancito', 14.22, -87.068)] }),
  route({ id: 'hn-ojojona', collection: 'pueblos', name: 'Tegucigalpa a Ojojona', summary: 'Pueblo colonial y artesanías al sur.',
    difficulty: 'Fácil', curves: 'Algunas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Tráfico al salir de la capital'],
    stops: [stop('Tegucigalpa', 14.0818, -87.20681), stop('Ojojona', 13.93389, -87.29583)] }),
  route({ id: 'hn-comayagua', collection: 'pueblos', name: 'Tegucigalpa a Comayagua', summary: 'De la capital a la antigua capital.',
    difficulty: 'Media', curves: 'Muchas', terrain: 'Asfalto', bike: ANY, season: 'Todo el año', alerts: ['Camiones en la carretera principal', 'Puede haber peaje'],
    stops: [stop('Tegucigalpa', 14.0818, -87.20681), stop('Comayagua', 14.45139, -87.6375)] }),
  route({ id: 'hn-cedeno', collection: 'pacifico', name: 'Choluteca a Cedeño', summary: 'Del sur caluroso al golfo de Fonseca.',
    difficulty: 'Fácil', curves: 'Pocas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Calor fuerte a mediodía', 'El tramo final puede tener baches'],
    stops: [stop('Choluteca', 13.30028, -87.19083), stop('Cedeño', 13.1727, -87.4317)] }),
  route({ id: 'hn-tela', collection: 'playas', name: 'La Ceiba a Tela', summary: 'Costa del Caribe entre palmeras.',
    difficulty: 'Fácil', curves: 'Pocas', terrain: 'Asfalto', bike: ANY, season: 'Febrero a septiembre', alerts: ['Lluvias fuertes e inundaciones en temporada'],
    stops: [stop('La Ceiba', 15.75971, -86.78221), stop('Tela', 15.77425, -87.46731)] }),
  route({ id: 'hn-trujillo', collection: 'playas', name: 'La Ceiba a Trujillo', summary: 'Largo tramo hacia una bahía histórica.',
    difficulty: 'Media', curves: 'Algunas', terrain: 'Asfalto', bike: ANY, season: 'Febrero a septiembre', alerts: ['Gasolineras separadas: sal con el tanque lleno', 'Infórmate sobre la seguridad del tramo'],
    stops: [stop('La Ceiba', 15.75971, -86.78221), stop('Trujillo', 15.91667, -85.95417)] }),
  route({ id: 'hn-omoa', collection: 'playas', name: 'San Pedro Sula a Omoa', summary: 'Hasta la fortaleza junto al mar.',
    difficulty: 'Fácil', curves: 'Algunas', terrain: 'Asfalto', bike: ANY, season: 'Todo el año', alerts: ['Camiones hacia Puerto Cortés'],
    stops: [stop('San Pedro Sula', 15.50417, -88.025), stop('Omoa', 15.774, -88.037)] }),
  // Nicaragua
  route({ id: 'ni-masaya', collection: 'volcanes', name: 'Managua a Masaya', summary: 'Junto al volcán más famoso de Nicaragua.',
    difficulty: 'Fácil', curves: 'Pocas', terrain: 'Asfalto', bike: ANY, season: 'Todo el año', alerts: ['Tráfico en la salida de Managua', 'Volcán activo: revisa los avisos'],
    stops: [stop('Managua', 12.13282, -86.2504), stop('Masaya', 11.97444, -86.09417)] }),
  route({ id: 'ni-mombacho', collection: 'volcanes', name: 'Granada a Nandaime', summary: 'Bordeando el volcán Mombacho.',
    difficulty: 'Fácil', curves: 'Algunas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Viento lateral'],
    stops: [stop('Granada', 11.92988, -85.95602), stop('Nandaime', 11.75696, -86.05286)] }),
  route({ id: 'ni-pueblos-blancos', collection: 'pueblos', name: 'Pueblos Blancos', summary: 'Miradores y artesanías de la meseta.',
    difficulty: 'Fácil', curves: 'Algunas', terrain: 'Asfalto', bike: ANY, season: 'Todo el año', alerts: ['Mucha gente los fines de semana'],
    stops: [stop('Masaya', 11.97444, -86.09417), stop('Catarina', 11.91197, -86.07383), stop('San Juan de Oriente', 11.90624, -86.07343), stop('Niquinohomo', 11.90518, -86.09446)] }),
  route({ id: 'ni-granada', collection: 'pueblos', name: 'Masaya a Granada', summary: 'Hasta la ciudad colonial junto al lago.',
    difficulty: 'Fácil', curves: 'Pocas', terrain: 'Asfalto', bike: ANY, season: 'Todo el año', alerts: ['Tráfico y peatones en las entradas'],
    stops: [stop('Masaya', 11.97444, -86.09417), stop('Granada', 11.92988, -85.95602)] }),
  route({ id: 'ni-matagalpa', collection: 'pueblos', name: 'Matagalpa a Jinotega', summary: 'Tierra de café y neblina.',
    difficulty: 'Media', curves: 'Muchas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: [MOUNTAIN],
    stops: [stop('Matagalpa', 12.92559, -85.91747), stop('Jinotega', 13.09103, -86.00234)] }),
  route({ id: 'ni-somoto', collection: 'pueblos', name: 'Estelí a Somoto', summary: 'Valles del norte camino al cañón.',
    difficulty: 'Fácil', curves: 'Algunas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Cerca de la frontera con Honduras'],
    stops: [stop('Estelí', 13.09185, -86.35384), stop('Condega', 13.36502, -86.39846), stop('Somoto', 13.48082, -86.58208)] }),
  route({ id: 'ni-sjds', collection: 'pacifico', name: 'Rivas a San Juan del Sur', summary: 'Del gran lago al océano.',
    difficulty: 'Fácil', curves: 'Algunas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Viento lateral fuerte', 'Calor fuerte a mediodía'],
    stops: [stop('Rivas', 11.43716, -85.82632), stop('San Juan del Sur', 11.25292, -85.87049)] }),
  route({ id: 'ni-penitas', collection: 'pacifico', name: 'León a Las Peñitas', summary: 'De la ciudad colonial al mar.',
    difficulty: 'Fácil', curves: 'Pocas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Calor fuerte a mediodía'],
    stops: [stop('León', 12.43787, -86.87804), stop('Las Peñitas', 12.3622, -87.0208)] }),
  route({ id: 'ni-corinto', collection: 'pacifico', name: 'Chinandega a Corinto', summary: 'Hacia el principal puerto del Pacífico.',
    difficulty: 'Fácil', curves: 'Pocas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Camiones hacia el puerto', 'Calor fuerte a mediodía'],
    stops: [stop('Chinandega', 12.62937, -87.13105), stop('Corinto', 12.4825, -87.17304)] }),
  route({ id: 'ni-boquita', collection: 'playas', name: 'Diriamba a La Boquita', summary: 'Bajada a playas tranquilas.',
    difficulty: 'Fácil', curves: 'Algunas', terrain: 'Asfalto', bike: ANY, season: DRY, alerts: ['Calor fuerte a mediodía', 'Cobertura irregular'],
    stops: [stop('Diriamba', 11.85812, -86.23922), stop('Casares', 11.648, -86.353), stop('La Boquita', 11.682, -86.384)] }),
];

export const TOTAL_PLANNED = 100;

/** Solo cuentan los sellos verificados (GPS y foto). */
export type StampInfo = { route_id: string; verified: boolean };

export const LEVELS = [
  { icon: '🥉', name: 'Explorador SV', routes: 5, countries: 1, only: 'SV' as CountryId },
  { icon: '🥈', name: 'Mototurista CA', routes: 25, countries: 2 },
  { icon: '🥇', name: 'Leyenda CA', routes: 75, countries: 4 },
];

export function progress(stamps: StampInfo[]) {
  const done = new Set(stamps.filter((s) => s.verified).map((s) => s.route_id));
  const ridden = ROUTES.filter((r) => done.has(r.id));
  const visited = new Set(ridden.map((r) => r.country)).size;
  const tally = (routes: TourRoute[]) => ({ done: routes.filter((r) => done.has(r.id)).length, total: routes.length });
  return {
    done,
    levels: LEVELS.map((l) => {
      const count = l.only ? ridden.filter((r) => r.country === l.only).length : ridden.length;
      return { ...l, reached: count >= l.routes && visited >= l.countries };
    }),
    collections: (Object.keys(COLLECTIONS) as Collection[]).map((id) => (
      { id, name: COLLECTIONS[id], ...tally(ROUTES.filter((r) => r.collection === id)) })),
    countries: COUNTRY_IDS.map((id) => ({ id, name: TOUR_COUNTRIES[id], ...tally(ROUTES.filter((r) => r.country === id)) })),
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

"""Genera public/passport/{sv,gt,hn,ni,cr}.json para el pasaporte motociclista.

Uso:  pip install shapely
      python3 scripts/passport/build.py

Fuentes:
- Límites: geoBoundaries (gbOpen, versión simplificada). Licencia por país y nivel en LICENSES.md.
- El Salvador, 44 municipios y 262 distritos (Decreto 762): sv-division.json, extraído del
  paquete npm dir-sv 0.1.0 (licencia MIT). El mapa libre trae la división anterior, cuyos
  municipios equivalen a los distritos actuales, y se cruzan por nombre.
"""
import json
import pathlib
import unicodedata
import urllib.request

from shapely import make_valid
from shapely.geometry import shape
from shapely.ops import unary_union

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent.parent / 'public' / 'passport'
CACHE = HERE / '.cache'
BASE = ('https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/'
        '{iso}/{adm}/geoBoundaries-{iso}-{adm}_simplified.geojson')
TOLERANCE = 0.0008  # grados, unos 90 m
SCALE = 10000       # las coordenadas se guardan como enteros (unos 11 m)


def load(iso, adm):
    CACHE.mkdir(exist_ok=True)
    path = CACHE / f'{iso}-{adm}.json'
    if not path.exists():
        urllib.request.urlretrieve(BASE.format(iso=iso, adm=adm), path)
    features = json.loads(path.read_text(encoding='utf-8'))['features']
    return [(f['properties']['shapeName'], make_valid(shape(f['geometry']))) for f in features]


def norm(text):
    return ''.join(c for c in unicodedata.normalize('NFD', text.lower()) if c.isalnum())


# Nombres sin tilde o mal escritos en la fuente (Honduras y Costa Rica).
WORDS = dict(pair.split(':') for pair in (
    'Concepcion:Concepción Jose:José Copan:Copán Maria:María Jeronimo:Jerónimo Sebastian:Sebastián '
    'Nicolas:Nicolás Andres:Andrés Agustin:Agustín Matias:Matías Ramon:Ramón Nispero:Níspero '
    'Paraiso:Paraíso Belen:Belén Cabana:Cabañas Cabanas:Cabañas Danli:Danlí Union:Unión '
    'Proteccion:Protección Encarnacion:Encarnación Intibuca:Intibucá Goascoran:Goascorán '
    'Guinope:Güinope Lamani:Lamaní Lejamani:Lejamaní Limon:Limón Morazan:Morazán Moroceli:Morocelí '
    'Oropoli:Oropolí Quimistan:Quimistán Roatan:Roatán Utila:Útila Cortes:Cortés Colon:Colón '
    'Curaren:Curarén Corquin:Corquín Saba:Sabá Salama:Salamá Tomala:Tomalá Taulabe:Taulabé '
    'Yocon:Yocón Yuscaran:Yuscarán Aguan:Aguán Barbara:Bárbara Angeles:Ángeles Lucia:Lucía '
    'Culmi:Culmí Jocon:Jocón Esquias:Esquías Merendon:Merendón Escazu:Escazú Aserri:Aserrí '
    'Tarrazu:Tarrazú Poas:Poás Perez:Pérez Zeledon:Zeledón Leon:León Pococi:Pococí Guacimo:Guácimo '
    'Jimenez:Jiménez Sarchi:Sarchí Sarapiqui:Sarapiquí Vazquez:Vázquez Tibas:Tibás Canas:Cañas '
    'Tilaran:Tilarán Rio:Río Palmeras:Palmares'
).split())

NI_NAMES = {
    'Ciudad Darco': 'Ciudad Darío', 'Sebaco': 'Sébaco', 'San Ramon': 'San Ramón', 'El Jacaro': 'El Jícaro',
    'San Nicolas': 'San Nicolás', 'Monzonte': 'Mozonte', 'Dipilito': 'Dipilto', 'Leon': 'León',
    'Rio San Juan': 'Río San Juan', 'North Carribean Coast Autonomous Region': 'Costa Caribe Norte',
    'South Atlantic Autonomous Region': 'Costa Caribe Sur', 'Jinotega (Departamento)': 'Jinotega',
    'Matagalpa (Departemento)': 'Matagalpa',
}


def clean(iso, name):
    if iso == 'NIC':
        for junk in (' (Municipio)', ' (Muncipio)', 'Muncipio ', 'Municipio de ', 'Municipio '):
            name = name.replace(junk, '')
        return NI_NAMES.get(name, name)
    if iso in ('HND', 'CRI'):
        name = name.replace('Provincia ', '')
        name = 'Islas de la Bahía' if name == 'Bay Islands' else name
        return ' '.join(WORDS.get(w, w) for w in name.split())
    return name.replace('Departamento de ', '')


def encode(geom):
    """Polígonos -> anillos de enteros; cada punto es la diferencia con el anterior (lon, lat)."""
    geom = geom.simplify(TOLERANCE, preserve_topology=True)
    parts = [g for g in getattr(geom, 'geoms', [geom]) if g.geom_type == 'Polygon' and not g.is_empty]
    parts.sort(key=lambda g: -g.area)
    out = []
    for i, polygon in enumerate(parts):
        if i and polygon.area < 1e-5:  # islotes de menos de ~0.1 km²
            continue
        rings = []
        for ring in [polygon.exterior, *polygon.interiors]:
            flat, px, py = [], 0, 0
            for x, y in ring.coords:
                ix, iy = round(x * SCALE), round(y * SCALE)
                flat += [ix - px, iy - py]
                px, py = ix, iy
            rings.append(flat)
        out.append(rings)
    return out


def parent(geom, departments):
    return max(range(len(departments)), key=lambda i: departments[i][1].intersection(geom).area)


def country(code, iso, name, levels, skip=(), missing=()):
    departments = sorted(load(iso, 'ADM1'), key=lambda d: norm(clean(iso, d[0])))
    names = [clean(iso, d[0]) for d in departments]
    units = []
    for raw, geom in load(iso, 'ADM2'):
        if raw in skip:
            continue
        units.append([clean(iso, raw), parent(geom, departments), -1, encode(geom)])
    units += [[unit, names.index(dep), -1, []] for unit, dep in missing]
    write(code, name, levels, names, [], units)


# Nombre en el mapa -> nombre oficial del distrito.
SV_ALIASES = {
    'San Ingnacio': 'San Ignacio', 'Ahuachpan': 'Ahuachapán', 'Santo Domingo@Sonsonate': 'Santo Domingo de Guzmán',
    'Opico': 'San Juan Opico', 'Chalatenago': 'Chalatenango', 'Delgado': 'Ciudad Delgado',
    'San Antonia Los Ranchos': 'San Antonio Los Ranchos', 'San Francsico Chinameca': 'San Francisco Chinameca',
    'Teujutepeque': 'Tejutepeque', 'Guacoteci': 'Guacotecti', 'Ciudad Ilobasco': 'Ilobasco',
    'Jerusalen': 'Jerusalén', 'San Emigdo': 'San Emigdio', 'San Antonio': 'San Antonio del Mosco',
    'San Francisco': 'San Francisco Gotera', 'San Jose': 'San José La Fuente',
    'San Rafael@San Miguel': 'San Rafael Oriente',
}


def el_salvador():
    division = json.loads((HERE / 'sv-division.json').read_text(encoding='utf-8'))
    official = division['departments']
    departments = load('SLV', 'ADM1')
    shapes = [[] for _ in division['districts']]
    for raw, geom in load('SLV', 'ADM2'):
        if raw == 'Null':
            # Sin nombre en la fuente: el grande es el sur del distrito de Sonsonate; el resto son islas y lagos.
            if geom.area * 111 * 111 > 150:
                shapes[[d[0] for d in division['districts']].index('Sonsonate')].append(geom)
            continue
        found = norm(departments[parent(geom, departments)][0])
        dep = next(i for i, d in enumerate(official) if norm(d) in found)
        wanted = SV_ALIASES.get(f'{raw}@{official[dep]}') or SV_ALIASES.get(raw, raw)
        matches = [i for i, (n, m) in enumerate(division['districts'])
                   if norm(n) == norm(wanted) and division['municipalities'][m][1] == dep]
        if not matches and raw == 'Jerusalen':  # es de La Paz, pero el mapa libre lo ubica en Cuscatlán
            matches = [i for i, (n, _) in enumerate(division['districts']) if norm(n) == norm(wanted)]
        if len(matches) != 1:
            raise SystemExit(f'Distrito sin cruzar: {raw} ({official[dep]})')
        shapes[matches[0]].append(geom)
    units = []
    for (unit, group), found in zip(division['districts'], shapes):
        geom = unary_union(found) if found else None
        units.append([unit, division['municipalities'][group][1], group, encode(geom) if geom else []])
    write('sv', 'El Salvador', ['Departamento', 'Municipio', 'Distrito'], official,
          [m[0] for m in division['municipalities']], units)


def write(code, name, levels, departments, groups, units):
    OUT.mkdir(parents=True, exist_ok=True)
    units.sort(key=lambda u: (u[1], u[2], norm(u[0])))
    data = {'code': code, 'name': name, 'levels': levels, 'departments': departments, 'groups': groups, 'units': units}
    (OUT / f'{code}.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    empty = [u[0] for u in units if not u[3]]
    print(f'{code}: {len(departments)} departamentos, {len(groups) or "-"} grupos, {len(units)} unidades, sin límite: {empty}')


if __name__ == '__main__':
    el_salvador()
    country('gt', 'GTM', 'Guatemala', ['Departamento', 'Municipio'], skip=('Lago De Amatitlan', 'Lago De Atitlan'))
    country('hn', 'HND', 'Honduras', ['Departamento', 'Municipio'], skip=('Lago de Yojoa',))
    country('ni', 'NIC', 'Nicaragua', ['Departamento', 'Municipio'])
    country('cr', 'CRI', 'Costa Rica', ['Provincia', 'Cantón'], missing=(('Monteverde', 'Puntarenas'),))

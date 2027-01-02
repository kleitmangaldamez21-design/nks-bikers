import type { Country } from '../lib/passport';
import { colors } from '../theme';

/** Silueta del país con lo visitado pintado. */
export default function PassportMap({ country, visited }: { country: Country; visited: Set<number> }) {
  // El encuadre usa el polígono principal de cada unidad (deja fuera islas lejanas como la del Coco).
  const main = country.units.flatMap((u) => u.boxes.slice(0, 1));
  const minLon = Math.min(...main.map((b) => b[0])), maxLon = Math.max(...main.map((b) => b[2]));
  const minLat = Math.min(...main.map((b) => b[1])), maxLat = Math.max(...main.map((b) => b[3]));
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const width = 1000, scale = width / ((maxLon - minLon) * k), height = (maxLat - minLat) * scale;
  const path = (rings: number[][]) => rings.map((r) => {
    let d = '';
    for (let i = 0; i < r.length; i += 2) {
      d += `${i ? 'L' : 'M'}${((r[i] - minLon) * k * scale).toFixed(1)},${((maxLat - r[i + 1]) * scale).toFixed(1)}`;
    }
    return `${d}Z`;
  }).join('');
  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Mapa de ${country.name}: ${visited.size} visitados`}
      style={{ width: '100%', maxHeight: 320 }}>
      {country.units.map((u, i) => (
        <path key={i} d={u.polygons.map(path).join('')} fillRule="evenodd"
          fill={visited.has(i) ? colors.primary : colors.soft} stroke={colors.muted} strokeWidth={0.7} />
      ))}
    </svg>
  );
}

// Lectura y escritura de archivos GPX (rutas y recorridos).
type LngLat = [number, number];

const escape = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unescape = (t: string) => t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

export function toGpx(name: string, line: LngLat[], times?: number[]): string {
  const points = line.map(([lon, lat], i) =>
    `<trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}">${times ? `<time>${new Date(times[i]).toISOString()}</time>` : ''}</trkpt>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Nk's Bikers" xmlns="http://www.topografix.com/GPX/1/1">
<trk><name>${escape(name)}</name><trkseg>
${points.join('\n')}
</trkseg></trk></gpx>`;
}

/** Toma los puntos del recorrido (trkpt) o, si no hay, los de la ruta (rtept). */
export function parseGpx(xml: string): { name: string; line: LngLat[] } {
  const read = (tag: string) => [...xml.matchAll(new RegExp(`<${tag}\\b([^>]*)>`, 'g'))].flatMap((m) => {
    const lat = /\blat\s*=\s*["']([^"']+)["']/.exec(m[1]);
    const lon = /\blon\s*=\s*["']([^"']+)["']/.exec(m[1]);
    const p: LngLat = [Number(lon?.[1]), Number(lat?.[1])];
    return lat && lon && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90 ? [p] : [];
  });
  let line = read('trkpt');
  if (line.length < 2) line = read('rtept');
  if (line.length < 2) throw new Error('El archivo no tiene un recorrido GPX válido.');
  const name = /<name>([\s\S]*?)<\/name>/.exec(xml);
  return { name: name ? unescape(name[1]).trim().slice(0, 80) : '', line };
}

import { useRef } from 'react';
import { haversine, simplify } from '../lib/geo';
import { parseGpx } from '../lib/gpx';
import { saveRoute } from '../services/routes';
import { Button, errorText } from './ui';

export default function GpxImport({ onImported }: { onImported: (message: string) => void }) {
  const input = useRef<HTMLInputElement>(null);

  async function load(file: File) {
    if (file.size > 5_000_000) throw new Error('El archivo supera los 5 MB.');
    const { name, line } = parseGpx(await file.text());
    let distance = 0;
    for (let i = 1; i < line.length; i++) {
      distance += haversine([line[i - 1][1], line[i - 1][0], 0, 0, 0], [line[i][1], line[i][0], 0, 0, 0]);
    }
    // El GPX no trae duración de ruta: se estima a 45 km/h.
    await saveRoute(name || file.name.replace(/\.gpx$/i, '').slice(0, 80) || 'Ruta importada',
      { coordinates: simplify(line, 1500), distance_m: distance, duration_s: distance / 12.5 });
    return 'Ruta importada. La duración es una estimación a 45 km/h.';
  }

  return (
    <>
      <input ref={input} type="file" accept=".gpx,application/gpx+xml" hidden onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (file) load(file).then(onImported).catch((x) => onImported(errorText(x)));
      }} />
      <Button variant="ghost" title="Importar ruta GPX" onPress={() => input.current?.click()} />
    </>
  );
}

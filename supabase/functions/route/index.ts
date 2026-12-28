// Calcula rutas con OpenRouteService sin exponer la clave en la app.
// Secreto requerido: supabase secrets set ORS_API_KEY=...
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const isPoint = (p: unknown): p is [number, number] =>
  Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) &&
  Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  // La clave pública llega en la petición: sirve con claves "publishable" y con las "anon" antiguas.
  const apikey = req.headers.get('apikey') ?? Deno.env.get('SUPABASE_ANON_KEY');
  if (!apikey) return json({ error: 'No autorizado' }, 401);
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, apikey, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return json({ error: 'No autorizado' }, 401);

  const body = await req.json().catch(() => null);
  const points = body?.points;
  if (!Array.isArray(points) || points.length < 2 || points.length > 25 || !points.every(isPoint)) {
    return json({ error: 'Se requieren de 2 a 25 puntos [longitud, latitud]' }, 400);
  }

  const key = Deno.env.get('ORS_API_KEY');
  if (!key) return json({ error: 'Servicio de rutas sin configurar' }, 503);

  // ORS no tiene perfil de motocicleta: se usa el de automóvil.
  const res = await fetch('https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson', {
    method: 'POST',
    headers: { Authorization: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ coordinates: points }),
  });
  if (!res.ok) return json({ error: 'No se pudo calcular la ruta entre esos puntos' }, 502);

  const feature = (await res.json()).features?.[0];
  if (!feature) return json({ error: 'No se encontró una ruta' }, 404);
  return json({
    coordinates: feature.geometry.coordinates,
    distance_m: feature.properties.summary.distance ?? 0,
    duration_s: feature.properties.summary.duration ?? 0,
  });
});

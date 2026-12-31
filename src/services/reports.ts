import { Kind, Report } from '../lib/hazards';
import { supabase } from '../lib/supabase';

/** Reportes vigentes en el rectángulo que cubre los puntos [lon, lat], con un margen de ~3 km. */
export async function loadReports(points: [number, number][]): Promise<Report[]> {
  if (!points.length) return [];
  const lats = points.map((p) => p[1]);
  const lons = points.map((p) => p[0]);
  const m = 0.03;
  const { data, error } = await supabase.rpc('reports_in', {
    min_lat: Math.min(...lats) - m, max_lat: Math.max(...lats) + m,
    min_lon: Math.min(...lons) - m, max_lon: Math.max(...lons) + m,
  });
  if (error) throw new Error('No se pudieron cargar los reportes.');
  return (data ?? []) as Report[];
}

export async function addReport(kind: Kind, lat: number, lon: number, note: string) {
  const { error } = await supabase.rpc('add_report', { kind, lat, lon, note });
  if (error) throw new Error(error.message.includes('Límite') ? 'Llegaste al límite de reportes de hoy.' : 'No se pudo enviar el reporte.');
}

export async function voteReport(report: string, still: boolean) {
  const { error } = await supabase.rpc('vote_report', { report, still });
  if (error) throw new Error('No se pudo guardar tu respuesta.');
}

export async function deleteReport(report: string) {
  const { error } = await supabase.rpc('delete_report', { report });
  if (error) throw new Error('No se pudo borrar.');
}

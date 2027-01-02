import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { bounds } from '../lib/geo';
import { MapPin, POI_COLOR } from '../lib/poi';
import type { LngLat } from '../services/routes';
import { colors, MAP_STYLE, MAP_STYLE_LIGHT } from '../theme';

const SAN_SALVADOR: LngLat = [-89.2182, 13.6929];

/** Marcador plano: círculo con borde blanco. */
function dot(color: string, size: number, label?: string) {
  const el = document.createElement('div');
  el.style.cssText = `width:${size}px;height:${size}px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.3);cursor:pointer`;
  if (label) {
    el.textContent = label;
    el.style.cssText += ';color:#fff;font:800 11px/1 system-ui,sans-serif;display:flex;align-items:center;justify-content:center;box-sizing:content-box;text-shadow:0 0 3px rgba(0,0,0,.6)';
  }
  return el;
}

export default function BikeMap({ line = [], markers = [], follow = false, showUser = false, onLongPress, guide = [], pois = [], center, fitGuide = true, fit, onPin }: {
  line?: LngLat[]; markers?: LngLat[]; follow?: boolean; showUser?: boolean;
  onLongPress?: (point: LngLat) => void;
  guide?: LngLat[]; pois?: MapPin[]; center?: LngLat; fitGuide?: boolean;
  fit?: LngLat[]; onPin?: (id: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const press = useRef(onLongPress);
  press.current = onLongPress;
  const pin = useRef(onPin);
  pin.current = onPin;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let instance: maplibregl.Map;
    try {
      instance = new maplibregl.Map({ container: box.current!, style: MAP_STYLE, center: SAN_SALVADOR, zoom: 11 });
    } catch {
      setFailed(true); // navegador sin WebGL
      return;
    }
    map.current = instance;
    // Si el estilo oscuro no carga, se usa el claro.
    let styled = false;
    let fellBack = MAP_STYLE === MAP_STYLE_LIGHT;
    instance.once('styledata', () => { styled = true; });
    instance.on('error', () => {
      if (styled || fellBack) return;
      fellBack = true;
      instance.setStyle(MAP_STYLE_LIGHT);
    });
    instance.on('load', () => setReady(true));
    instance.on('click', (e) => press.current?.([e.lngLat.lng, e.lngLat.lat]));
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(box.current!);
    return () => { observer.disconnect(); instance.remove(); map.current = null; };
  }, []);

  const lineKey = `${line.length}:${line[line.length - 1]}`;
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const data = { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: line } };
    const source = m.getSource('line') as maplibregl.GeoJSONSource | undefined;
    if (source) source.setData(data);
    else {
      m.addSource('line', { type: 'geojson', data });
      m.addLayer({ id: 'line', type: 'line', source: 'line', paint: { 'line-color': colors.primary, 'line-width': 5 } });
    }
    if (follow && line.length) m.easeTo({ center: line[line.length - 1], zoom: 15 });
    else if (line.length > 1) m.fitBounds(bounds(line), { padding: 40 });
  }, [ready, follow, lineKey]);

  const guideKey = `${guide.length}:${guide[0]}:${guide[guide.length - 1]}`;
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const data = { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: guide } };
    const source = m.getSource('guide') as maplibregl.GeoJSONSource | undefined;
    if (source) source.setData(data);
    else {
      m.addSource('guide', { type: 'geojson', data });
      // Debajo del trazado grabado.
      m.addLayer({ id: 'guide', type: 'line', source: 'guide', paint: { 'line-color': '#2E9BFF', 'line-width': 7, 'line-opacity': 0.7 } },
        m.getLayer('line') ? 'line' : undefined);
    }
    if (fitGuide && guide.length > 1 && !line.length) m.fitBounds(bounds(guide), { padding: 40 });
  }, [ready, guideKey]);

  const poiKey = JSON.stringify(pois);
  useEffect(() => {
    if (!map.current) return;
    const created = pois.map((p) => {
      const marker = new maplibregl.Marker({ element: dot(p.color ?? POI_COLOR[p.kind!], p.label ? 20 : 16, p.label) })
        .setLngLat(p.lngLat).setPopup(new maplibregl.Popup().setText(p.name)).addTo(map.current!);
      marker.getElement().addEventListener('click', (e) => { e.stopPropagation(); marker.togglePopup(); pin.current?.(p.id); });
      return marker;
    });
    return () => created.forEach((c) => c.remove());
  }, [ready, poiKey]);

  useEffect(() => {
    if (center) map.current?.easeTo({ center, zoom: 13 });
  }, [center?.[0], center?.[1]]);

  const fitKey = JSON.stringify(fit);
  useEffect(() => {
    if (ready && fit && fit.length > 1) map.current?.fitBounds(bounds(fit), { padding: 30, duration: 0 });
  }, [ready, fitKey]);

  const points = showUser && line.length ? [...markers, line[line.length - 1]] : markers;
  const pointsKey = JSON.stringify(points);
  useEffect(() => {
    if (!map.current) return;
    const created = points.map((p) => new maplibregl.Marker({ element: dot(colors.primary, 18) }).setLngLat(p).addTo(map.current!));
    return () => created.forEach((c) => c.remove());
  }, [ready, pointsKey]);

  if (failed) return <p style={{ color: colors.muted, padding: 16 }}>Tu navegador no puede mostrar el mapa.</p>;
  // Contenedor relativo + hijo absoluto: el mapa necesita un tamaño definido.
  return (
    <div style={{ position: 'relative', flex: 1, minHeight: 0, alignSelf: 'stretch' }}>
      <div style={{ position: 'absolute', inset: 0 }}><div ref={box} style={{ width: '100%', height: '100%' }} /></div>
    </div>
  );
}

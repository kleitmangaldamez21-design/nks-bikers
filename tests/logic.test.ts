import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultChecklist, mergeChecklist } from '../src/lib/checklist';
import { bounds, cleanTrack, formatDuration, haversine, rideStats, TrackPoint } from '../src/lib/geo';
import { uuid } from '../src/lib/id';

// 0.001° de latitud ≈ 111 m
const p = (i: number, t: number, speed = 11, acc = 5): TrackPoint => [13.7 + i * 0.001, -89.2, t * 1000, speed, acc];

test('distancia haversine', () => assert.ok(Math.abs(haversine(p(0, 0), p(1, 10)) - 111.2) < 1));

test('estadísticas de un recorrido normal', () => {
  const r = rideStats([p(0, 0), p(1, 10), p(2, 20, 15)]);
  assert.ok(Math.abs(r.distance_m - 222.4) < 2);
  assert.equal(r.moving_s, 20);
  assert.equal(r.max_speed_kmh, 54);
});

test('descarta lecturas imprecisas, duplicadas y saltos del GPS', () => {
  const t = cleanTrack([p(0, 0), p(1, 10, 11, 200), p(500, 11), p(1, 12), p(1, 12)]);
  assert.equal(t.length, 2);
});

test('estar detenido no suma distancia ni tiempo', () => {
  const r = rideStats([p(0, 0), p(0.01, 10, 0), p(0, 20, 0)]);
  assert.equal(r.distance_m, 0);
  assert.equal(r.moving_s, 0);
});

test('un hueco sin señal suma distancia pero no tiempo', () => {
  const r = rideStats([p(0, 0), p(10, 300)]);
  assert.ok(r.distance_m > 1000);
  assert.equal(r.moving_s, 0);
});

test('formatos y límites', () => {
  assert.equal(formatDuration(3720), '1 h 2 min');
  assert.deepEqual(bounds([[-89, 13], [-88, 14]]), [-89, 13, -88, 14]);
  assert.match(uuid(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('checklist: un cambio local más nuevo sin subir no se pierde', () => {
  const remote = { ...defaultChecklist(), updatedAt: '2026-01-01T00:00:00Z' };
  const local = { ...remote, updatedAt: '2026-01-02T00:00:00Z', dirty: true };
  assert.equal(mergeChecklist(local, remote), local);
  assert.equal(mergeChecklist({ ...local, dirty: false }, remote), remote);
  assert.equal(mergeChecklist(null, null).items.length, 10);
});

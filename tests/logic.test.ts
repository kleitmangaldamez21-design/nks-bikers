import { COUNTRY_IDS, googleMapsUrl, progress, ROUTES, TOTAL_PLANNED } from '../src/lib/tour';
import { readFileSync } from 'node:fs';
import { contains, COUNTRIES, firstVisits, parseCountry, summarize, visitedUnits } from '../src/lib/passport';
import { appAlerts } from '../src/lib/alerts';
import { groupOf } from '../src/lib/checklist';
import { parseDate } from '../src/lib/garage';
import { parseGpx, toGpx } from '../src/lib/gpx';
import { frequentRoutes, pointAt, pointsEvery, stops } from '../src/lib/history';
import { balances, budgetStatus, parseAmount, settlements } from '../src/lib/money';
import { reportCsv } from '../src/lib/report';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultChecklist, mergeChecklist } from '../src/lib/checklist';
import { kmLeft, serviceTone } from '../src/lib/garage';
import { parsePois, poiQuery, sample } from '../src/lib/poi';
import { ago, alongLine, bounds, cleanTrack, etaSeconds, formatDuration, haversine, rideStats, simplify, TrackPoint } from '../src/lib/geo';
import { GroupRider, helpersOf, light, rideAlerts, separated, tally } from '../src/lib/group';
import { familyUrl, tokenFromHash, withContact } from '../src/lib/family';
import { positionAt, splits } from '../src/lib/replay';
import { localDateTime } from '../src/lib/geo';
import { routeSvg } from '../src/lib/report';
import { counts, outcome, RideReport, rideReportCsv, rideReportHtml } from '../src/lib/rideReport';
import { conditionsAt } from '../src/lib/weather';
import { relevant, Report } from '../src/lib/hazards';
import { achievements, completedRoute, monthChallenges, reached } from '../src/lib/achievements';
import { uuid } from '../src/lib/id';
import { lineLength, shareable } from '../src/lib/community';
import { applyReaction } from '../src/lib/feed';
import { dailyDistance, startOfDay, startOfMonth, totals } from '../src/lib/stats';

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
  assert.equal(mergeChecklist(null, null).items.length, 11);
});

test('distancia a la ruta y lo que falta', () => {
  const line: [number, number][] = [[-89.2, 13.7], [-89.2, 13.71], [-89.2, 13.72]];
  const on = alongLine([-89.2, 13.705], line);
  assert.ok(on.off_m < 1 && Math.abs(on.left_m - 1670) < 10);
  assert.ok(Math.abs(alongLine([-89.199, 13.705], line).off_m - 108) < 3);
});

test('consulta y lectura de puntos de interés', () => {
  assert.match(poiQuery('fuel', [[-89.2, 13.7]]), /around:5000,13.70000,-89.20000/);
  assert.equal(sample(Array.from({ length: 500 }, (_, i) => i), 80).length, 80);
  const pois = parsePois('fuel', { elements: [{ type: 'way', id: 1, center: { lat: 13, lon: -89 }, tags: { brand: 'X' } }, { id: 2 }] });
  assert.deepEqual(pois, [{ id: 'way/1', kind: 'fuel', name: 'X', lngLat: [-89, 13] }]);
});

test('mantenimiento: kilómetros restantes', () => {
  const s = { id: '1', kind: 'Aceite', done_km: 1000, every_km: 3000 };
  assert.equal(kmLeft(s, 3800), 200);
  assert.equal(serviceTone(kmLeft(s, 4100)), 'danger');
});

test('antigüedad de una ubicación', () => {
  const now = Date.parse('2026-01-01T12:00:00Z');
  assert.equal(ago('2026-01-01T11:59:30Z', now), 'ahora');
  assert.equal(ago('2026-01-01T11:55:00Z', now), 'hace 5 min');
  assert.equal(ago('2026-01-01T09:00:00Z', now), 'hace 3 h');
});

test('la pausa no cuenta distancia ni tiempo', () => {
  const r = rideStats([p(0, 0), p(1, 10), p(5, 40), p(6, 50)], [[15000, 35000]]);
  assert.ok(Math.abs(r.distance_m - 222.4) < 2);
  assert.equal(r.moving_s, 20);
});

test('tiempo restante: velocidad real o, sin datos suficientes, la planeada', () => {
  const few = etaSeconds([p(0, 0), p(1, 10)], 1000, 10);
  assert.deepEqual(few, { seconds: 100, live: false });
  const riding = etaSeconds(Array.from({ length: 13 }, (_, i) => p(i, i * 10)), 1112, 5);
  assert.ok(riding.live && Math.abs(riding.seconds - 100) < 2);
});

test('simplificar una línea conserva extremos y forma', () => {
  const line = Array.from({ length: 3000 }, (_, i): [number, number] => [-89.2 + i * 0.0001, 13.7 + Math.sin(i / 100) * 0.01]);
  const out = simplify(line, 500);
  assert.ok(out.length <= 500);
  assert.deepEqual([out[0], out[out.length - 1]], [line[0], line[line.length - 1]]);
  assert.ok(line.every((q, i) => i % 50 || alongLine(q, out).off_m < 50));
});

test('estadísticas por periodo', () => {
  const now = new Date(2026, 11, 29, 18);
  const ride = (d: number, km: number, max: number) => ({
    started_at: new Date(2026, 11, d, 8).toISOString(), ended_at: new Date(2026, 11, d, 9).toISOString(),
    distance_m: km * 1000, moving_s: 3000, max_speed_kmh: max,
  });
  const rides = [ride(29, 30, 80), ride(27, 60, 95), ride(1, 10, 120)];
  const week = totals(rides, startOfDay(now, 6));
  assert.deepEqual([week.count, week.distance_m, week.stopped_s, week.max_speed_kmh, week.longest_m], [2, 90000, 1200, 95, 60000]);
  assert.equal(week.avg_speed_kmh, 54);
  assert.equal(totals(rides, startOfMonth(now)).count, 3);
  assert.deepEqual(dailyDistance(rides, now).map((d) => d.distance_m), [0, 0, 0, 0, 60000, 0, 30000]);
});

const rider = (id: string, northKm: number, extra: Partial<GroupRider> = {}): GroupRider => ({
  user_id: id, name: id, bike: '', status: 'ok', lat: 13.7 + northKm / 111.2, lon: -89.2,
  speed_kmh: 40, battery: null, age_s: 5, still_s: 0, ...extra,
});

test('semáforo: parada real frente a ubicación desactualizada', () => {
  assert.equal(light(rider('a', 0), 120), 'riding');
  assert.equal(light(rider('a', 0, { still_s: 300 }), 120), 'stopped');
  assert.equal(light(rider('a', 0, { still_s: 300, age_s: 300 }), 120), 'lost');
  assert.equal(light(rider('a', 0, { status: 'help', age_s: 999 }), 120), 'sos');
  assert.equal(light(rider('a', 0, { status: null }), 120), 'pending');
});

test('separación: solo queda fuera quien se alejó del grupo', () => {
  const group = [rider('lider', 2), rider('b', 1.3), rider('c', 0.6), rider('rezagado', -3)];
  assert.deepEqual([...separated(group, 1000, 120, 'lider')], ['rezagado']);
});

test('separación: dos solos, gana el grupo del líder', () => {
  const two = [rider('lider', 5), rider('b', 0)];
  assert.deepEqual([...separated(two, 1000, 120, 'lider')], ['b']);
  assert.equal(separated(two, 1000, 120, null).size, 2);
});

test('avisos: SOS primero, sin señal, batería y retiro', () => {
  const list = rideAlerts([rider('yo', 0, { battery: 10 }), rider('b', 0, { age_s: 500 }),
    rider('c', 0, { status: 'help' }), rider('d', 0, { status: 'left', lat: null }), rider('e', 0, { status: null, lat: null })],
    { me: 'yo', gapM: 1000, lostAfterS: 120, leaderId: null });
  assert.deepEqual(list.map((a) => a.key).sort(), ['battery:yo', 'left:d', 'lost:b', 'sos:c']);
  assert.equal(list[0].level, 'danger');
});

const entry = (hour: number, code: string, rain: number, wind = 2) => ({
  time: new Date(Date.UTC(2026, 0, 1, hour)).toISOString(),
  data: { instant: { details: { air_temperature: 28, wind_speed: wind } },
    next_1_hours: { summary: { symbol_code: code }, details: { precipitation_amount: rain } } },
});

test('clima: elige la hora correcta y avisa lo peligroso', () => {
  const series = [entry(10, 'clearsky_day', 0), entry(11, 'heavyrainandthunder', 6, 15)];
  assert.deepEqual(conditionsAt(series, Date.UTC(2026, 0, 1, 10, 30))!.warnings, []);
  const storm = conditionsAt(series, Date.UTC(2026, 0, 1, 11, 10))!;
  assert.equal(storm.severe, true);
  assert.deepEqual(storm.warnings, ['Riesgo de tormenta eléctrica', 'Lluvia fuerte', 'Viento muy fuerte']);
  assert.equal(conditionsAt(series, Date.UTC(2026, 0, 3)), null);
});

const report = (id: string, lat: number, lon = -89.2): Report => ({
  id, kind: 'pothole', lat, lon, note: '', age_s: 1, confirmations: 0, mine: false, my_vote: null,
});

test('reportes: en ruta solo los que faltan por pasar', () => {
  const line: [number, number][] = [[-89.2, 13.7], [-89.2, 13.8]];
  const list = [report('atras', 13.72), report('adelante', 13.77), report('lejos', 13.76, -89.25)];
  assert.deepEqual(relevant(list, [-89.2, 13.74], line).map((h) => h.id), ['adelante']);
  assert.deepEqual(relevant(list, null, line).map((h) => h.id).sort(), ['adelante', 'atras']);
  assert.deepEqual(relevant(list, [-89.2, 13.721], null).map((h) => h.id), ['atras']);
});

const past = (day: number, km: number) => ({
  started_at: new Date(2026, 4, day, 10).toISOString(), ended_at: new Date(2026, 4, day, 12).toISOString(),
  distance_m: km * 1000, moving_s: 3600, max_speed_kmh: 80,
});

test('retos y logros desde recorridos', () => {
  const rides = [past(2, 60), past(2, 20), past(5, 30)];
  const month = monthChallenges(rides, new Date(2026, 4, 20), 100);
  assert.deepEqual(month.map((g) => [g.value, reached(g)]), [[100, true], [2, false], [50, true]]);
  assert.equal(monthChallenges(rides, new Date(2026, 5, 1), 100)[0].value, 0);
  assert.deepEqual(achievements(rides, 0).filter(reached).map((g) => g.id), ['first', 'km-100', 'long-50']);
});

test('ruta completada solo si se recorre casi entera', () => {
  const route: [number, number][] = [[-89.2, 13.7], [-89.2, 13.8]];
  const track = (until: number) => Array.from({ length: 101 }, (_, i) => [13.7 + (until * i) / 100, -89.2, i, 0, 0] as never);
  assert.equal(completedRoute(track(0.1), route), true);
  assert.equal(completedRoute(track(0.05), route), false);
});

test('una ruta compartida oculta los extremos', () => {
  // 3 km hacia el norte, un punto cada ~111 m
  const line = Array.from({ length: 28 }, (_, i): [number, number] => [-89.2, 13.7 + i * 0.001]);
  const cut = shareable(line)!;
  assert.ok(lineLength([line[0], cut[0]]) >= 400);
  assert.ok(lineLength([cut[cut.length - 1], line[27]]) >= 400);
  assert.ok(Math.abs(lineLength(cut) - 2112) < 120);
  assert.equal(shareable(line.slice(0, 12)), null); // muy corta tras recortar
  assert.equal(shareable([...line, ...[...line].reverse()])![0][1] > 13.703, true); // ida y vuelta
});

test('cambiar de reacción ajusta los conteos', () => {
  assert.deepEqual(applyReaction({ love: 2 }, null, 'love'), { love: 3 });
  assert.deepEqual(applyReaction({ love: 3, fun: 1 }, 'love', 'fun'), { love: 2, fun: 2 });
  assert.deepEqual(applyReaction({ fun: 1 }, 'fun', null), { fun: 0 });
});

test('gastos: reparto en centavos, pagos y avisos de presupuesto', () => {
  const m = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
  const e = (user_id: string, amount: number, shared = true) =>
    ({ id: 'x', user_id, category: 'fuel' as const, amount, spent_on: '2026-12-01', note: '', liters: null, shared, receipt_path: null });
  const net = balances(m, [e('a', 10), e('b', 0.01), e('c', 99, false)], []);
  assert.equal(Math.round(net.reduce((s, x) => s + x.balance, 0) * 100), 0);
  assert.equal(net[0].balance > 6.6 && net[0].balance < 6.7, true);
  const due = settlements(net);
  const paid = due.map((d, i) => ({ id: String(i), from_user: d.from.id, to_user: d.to.id, amount: d.amount }));
  assert.equal(balances(m, [e('a', 10), e('b', 0.01)], paid).every((x) => x.balance === 0), true);
  assert.equal(budgetStatus(79, 100).level, 'ok');
  assert.equal(budgetStatus(80, 100).level, 'warn');
  assert.equal(budgetStatus(100, 100).level, 'over');
  assert.equal(budgetStatus(50, 0).level, 'ok');
  assert.equal(parseAmount('12,50'), 12.5);
  assert.equal(parseAmount('-1'), null);
  assert.equal(parseAmount('abc'), null);
});

test('avisos: mantenimiento, documentos y presupuesto', () => {
  const alerts = appAlerts({
    bikes: [{ id: 'b', brand: 'X', model: 'Y', year: null, cc: null, km_per_l: null, odometer_km: 5000, odometer_at: '' }],
    services: [{ id: 's', bike_id: 'b', kind: 'Aceite', done_km: 2000, every_km: 2500 }],
    docs: [{ id: 'd', bike_id: 'b', name: 'Seguro', expires_on: '2027-01-15' }, { id: 'd2', bike_id: 'b', name: 'Lejano', expires_on: '2027-06-01' }],
    trips: [{ id: 't', name: 'Playa', budget: 100, spent: 85, ends_on: '2026-12-31' }],
  }, '2026-12-31');
  assert.deepEqual(alerts.map((a) => a.key), ['s', 'd', 't']);
  assert.equal(alerts[0].level, 'danger');
});

test('fechas, GPX, paradas, rutas frecuentes y checklist', () => {
  assert.equal(parseDate('31/12/2026'), '2026-12-31');
  assert.equal(parseDate('31/02/2026'), null);
  const xml = toGpx('A & B', [[-89.2, 13.7], [-89.1, 13.8]]);
  assert.deepEqual(parseGpx(xml), { name: 'A & B', line: [[-89.2, 13.7], [-89.1, 13.8]] });
  assert.throws(() => parseGpx('<html></html>'));
  const track: TrackPoint[] = [[13.7, -89.2, 0, -1, 5], [13.71, -89.2, 60000, -1, 5], [13.71, -89.2, 240000, -1, 5], [13.72, -89.2, 300000, -1, 5]];
  assert.deepEqual(stops(track).map((x) => x.seconds), [180]);
  assert.equal(pointAt(track, 100000)[2], 60000);
  const ride = { start: [13.7, -89.2] as [number, number], end: [13.8, -89.2] as [number, number], distance_m: 12000 };
  assert.equal(frequentRoutes([ride, { ...ride }, { ...ride, end: [14, -89] as [number, number] }])[0].times, 2);
  assert.deepEqual(pointsEvery([[-89.2, 13.7], [-89.2, 13.8]], 5000).map((p) => p.km), [5, 10]);
  assert.equal(groupOf({ id: '1', label: 'Casco y correa', done: false }), 'equipo');
  assert.equal(groupOf({ id: '2', label: 'Nivel de aceite', done: false }), 'moto');
  assert.equal(reportCsv({ name: '=1+1', starts_on: '2026-12-01', ends_on: '2026-12-01', budget: 0, distance_km: 0, members: [], expenses: [], payments: [], stages: [], ride: { count: 0, km: 0, moving_s: 0 } }).includes(`"'=1+1"`), true);
});

test('trazo de ruta del informe y fecha local', () => {
  const svg = routeSvg([[-89.2, 13.7], [-89.1, 13.8]]);
  assert.ok(svg.startsWith('<svg') && svg.includes('polyline') && !svg.includes('NaN'));
  assert.equal(routeSvg([[-89.2, 13.7]]), '');
  assert.ok(!routeSvg([[-89.2, 13.7], [-89.2, 13.7]]).includes('NaN'));
  const local = localDateTime(new Date(2027, 0, 9, 7, 5).toISOString());
  assert.equal(local, '2027-01-09T07:05');
});

test('repetición: posición en el tiempo y separaciones', () => {
  const at = (lat: number, s: number): [number, number, number] => [lat, -89.2, s * 1000];
  const near = (id: string, lats: number[]) => ({ user_id: id, name: id, points: lats.map((l, i) => at(l, i * 30)) });
  assert.equal(positionAt([at(13.7, 10)], 0), null);
  assert.equal(positionAt([at(13.7, 0)], 121_000), null);
  assert.equal(positionAt([at(13.7, 0), at(13.8, 30)], 45_000)![0], 13.8);
  const tracks = [near('a', [13.7, 13.7, 13.7, 13.7, 13.7]), near('b', [13.7, 13.7, 13.7, 13.7, 13.7]), near('c', [13.7, 13.75, 13.75, 13.75, 13.7])];
  assert.deepEqual(splits(tracks, 'a'), [{ user_id: 'c', name: 'c', from: 30_000, to: 90_000 }]);
  assert.deepEqual(splits([], null), []);
});

test('control de rodada: quién ayuda, quién falta e informe', () => {
  const rider = (user_id: string, name: string, status: GroupRider['status']): GroupRider =>
    ({ user_id, name, bike: '', status, lat: null, lon: null, speed_kmh: null, battery: null, age_s: null, still_s: null });
  const riders = [rider('a', 'Ana', 'help'), rider('b', 'Beto', 'ok'), rider('c', 'Carla', 'arrived'), rider('d', 'Dani', null)];
  const helpers = [{ helper: 'b', target: 'a' }];
  assert.deepEqual(helpersOf(helpers, riders, 'a'), ['Beto']);
  assert.deepEqual(tally(riders), { onRoad: ['Ana', 'Beto'], arrived: ['Carla'], left: [], inactive: ['Dani'] });
  const alerts = rideAlerts(riders, { me: 'a', gapM: 1000, lostAfterS: 120, leaderId: null, helpers });
  assert.ok(alerts.some((x) => x.text === 'Beto va a ayudarte.'));

  const report: RideReport = {
    title: '<b>Ruta</b>', starts_at: '2027-01-01T14:00:00Z', started_at: null, closed_at: null, started_by: null,
    riders: [
      { name: '=1+1', status: 'arrived', joined_at: null, finished_at: null },
      { name: 'B', status: null, joined_at: null, finished_at: null },
    ],
    log: [{ name: 'B', status: 'help', at: '2027-01-01T15:00:00Z' }],
  };
  assert.deepEqual(counts(report), { total: 2, activated: 1, arrived: 1, left: 0, helps: 1 });
  assert.equal(outcome('ok'), 'Sin confirmar llegada');
  assert.ok(rideReportCsv(report).includes(`"'=1+1"`));
  assert.ok(!rideReportHtml(report).includes('<b>Ruta'));
});

test('enlace familiar y contactos de emergencia', () => {
  const token = 'a'.repeat(64);
  const url = familyUrl('https://x.io/app/?a=1#b', token);
  assert.equal(url, `https://x.io/app/#seguir=${token}`);
  assert.equal(tokenFromHash(new URL(url).hash), token);
  assert.equal(tokenFromHash('#type=recovery'), null);
  assert.equal(tokenFromHash('#seguir=abc'), null);
  let list = withContact([], ' Ana ', '+503 7000-0000');
  assert.deepEqual(list, [{ name: 'Ana', phone: '50370000000' }]);
  assert.equal(withContact(list, 'Ana M', '50370000000').length, 1);
  assert.throws(() => withContact(list, 'x', '123'));
  for (let i = 1; i < 5; i++) list = withContact(list, '', `5037000000${i}`);
  assert.throws(() => withContact(list, '', '50379999999'));
});

test('pasaporte: límites reales y recorridos', () => {
  const read = (code: string) => parseCountry(JSON.parse(readFileSync(`public/passport/${code}.json`, 'utf8')));
  const countries = COUNTRIES.map(read);
  const where = (lat: number, lon: number) => countries.flatMap((c) => c.units
    .filter((u) => contains(u, lat, lon)).map((u) => `${c.code}:${u.name}`));
  assert.deepEqual(where(13.6989, -89.1914), ['sv:San Salvador']);
  assert.deepEqual(where(13.4883, -89.3222), ['sv:La Libertad']);
  assert.deepEqual(where(14.6407, -90.5133), ['gt:Guatemala']);
  assert.deepEqual(where(14.0818, -87.2068), ['hn:Distrito Central']);
  assert.deepEqual(where(12.1364, -86.2514), ['ni:Managua']);
  assert.deepEqual(where(9.9333, -84.0833), ['cr:San José']);
  assert.deepEqual(where(13.0, -90.5), []);

  const sv = countries[0];
  assert.equal(sv.units.length, 262);
  assert.equal(sv.groups.length, 44);
  const track = (points: [number, number][]) => points.map(([lat, lon], i) => [lat, lon, i * 1000, 10, 5] as TrackPoint);
  // De San Salvador a Santa Tecla.
  const keys = visitedUnits(track([[13.6989, -89.1914], [13.69, -89.22], [13.6769, -89.2797]]), countries);
  const names = keys.map((k) => sv.units[Number(k.split(':')[1])].name);
  assert.ok(names.includes('San Salvador') && names.includes('Santa Tecla'), names.join());

  const visits = firstVisits([
    { started_at: '2026-05-02', keys }, { started_at: '2026-03-01', keys: [keys[0]] },
  ]);
  assert.equal(visits.get(keys[0]), '2026-03-01');
  const sum = summarize(sv, visits);
  assert.equal(sum.done, keys.length);
  assert.equal(sum.total, 262);
  assert.ok(sum.departmentsDone >= 2);
});

test('pasaporte: los distritos de El Salvador se agrupan por municipio', () => {
  const sv = parseCountry(JSON.parse(readFileSync('public/passport/sv.json', 'utf8')));
  const libertad = summarize(sv, new Map()).departments.find((d) => d.name === 'La Libertad')!;
  assert.equal(libertad.groups.length, 6);
  assert.ok(libertad.groups.every((g) => g.name.startsWith('La Libertad ')));
});

test('pasaporte de rutas: catálogo, niveles y puntos de control', () => {
  assert.equal(ROUTES.length, TOTAL_PLANNED);
  assert.equal(new Set(ROUTES.map((r) => r.id)).size, TOTAL_PLANNED);
  const sql = ['0017_tour_passport', '0018_tour_phase2', '0019_tour_phase3'].map((f) => readFileSync(`supabase/migrations/${f}.sql`, 'utf8')).join('');
  for (const code of COUNTRY_IDS) {
    // De Panamá no hay límites en el repositorio: se comprueba con un rectángulo.
    const country = code === 'PA' ? null : parseCountry(JSON.parse(readFileSync(`public/passport/${code.toLowerCase()}.json`, 'utf8')));
    const routes = ROUTES.filter((r) => r.country === code);
    assert.equal(routes.length, { SV: 20, GT: 15, HN: 15, NI: 15, CR: 20, PA: 15 }[code]);
    for (const r of routes) {
      assert.ok(r.stops.length >= 2);
      r.stops.forEach((p, i) => {
        assert.ok(country ? country.units.some((u) => contains(u, p.lat, p.lon)) : p.lat > 7.1 && p.lat < 9.7 && p.lon > -83.1 && p.lon < -77.1, `${r.id}: ${p.name} fuera de ${code}`);
        assert.ok(sql.includes(`('${r.id}', ${i}, ${p.lat}, ${p.lon})`), `${r.id}: falta el punto ${p.name} en el SQL`);
      });
    }
  }
  // El nivel de El Salvador no se consigue con rutas de otros países.
  const abroad = ROUTES.filter((r) => r.country === 'GT').map((r) => ({ route_id: r.id, verified: true }));
  assert.equal(progress(abroad).levels[0].reached, false);
  assert.equal(progress(abroad).countries[1].done, 15);
  const everything = progress(ROUTES.map((r) => ({ route_id: r.id, verified: true })));
  assert.ok([...everything.awards, ...everything.levels].every((a) => a.reached));
  assert.equal(progress(abroad).awards.at(-1)!.reached, false);
  const stamps = ROUTES.slice(0, 5).map((r) => ({ route_id: r.id, verified: true }));
  assert.equal(progress(stamps).levels[0].reached, true);
  assert.equal(progress(stamps.map((x) => ({ ...x, verified: false }))).done.size, 0);
  assert.equal(progress(stamps).levels[1].reached, false);
  assert.ok(googleMapsUrl(ROUTES[11 - 0]).startsWith('https://www.google.com/maps/dir/?api=1&origin='));
});

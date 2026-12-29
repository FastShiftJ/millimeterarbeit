/* Fahrphysik, Kollision und Level-Daten. Kein Three.js, läuft auch in Node (für den Level-Test).
   Koordinaten: x nach rechts, z nach unten (Draufsicht). Winkel a: Blickrichtung = (cos a, sin a). */
(function (root) {
  const PI = Math.PI, N = -PI / 2, S = PI / 2, E = 0, W = PI;
  const CAR = { l: 4.0, w: 1.76, wb: 2.5, steer: 0.62, vmax: 5.6, vrev: 3.2 };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const toward = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));

  /* ---------- Physik: kinematisches Einspurmodell um den Fahrzeugmittelpunkt ---------- */
  function step(c, inp, dt) {
    const t = inp.gas, braking = t * c.v < 0;
    if (inp.brake) c.v = toward(c.v, 0, 11 * dt);
    else if (braking) c.v = toward(c.v, 0, 8 * dt);
    else if (t > 0) c.v = toward(c.v, CAR.vmax * t, (c.v > CAR.vmax * t ? 3 : 2.5) * dt);
    else if (t < 0) c.v = toward(c.v, CAR.vrev * t, (c.v < CAR.vrev * t ? 3 : 2.1) * dt);
    else c.v = toward(c.v, 0, 3.4 * dt);
    const goal = inp.steer * CAR.steer;
    const back = Math.abs(goal) < Math.abs(c.s) || goal * c.s < 0;
    c.s = toward(c.s, goal, (back ? 2.2 : 1.35) * dt);
    move(c, c.v * dt);
  }
  function move(c, d) {
    const b = Math.atan(0.5 * Math.tan(c.s));
    c.x += d * Math.cos(c.a + b);
    c.z += d * Math.sin(c.a + b);
    c.a += (d / (CAR.wb / 2)) * Math.sin(b);
  }

  /* ---------- Rechtecke ---------- */
  function corners(o, grow = 0) {
    const c = Math.cos(o.a), s = Math.sin(o.a), l = o.l / 2 + grow, w = o.w / 2 + grow;
    return [[l, w], [l, -w], [-l, -w], [-l, w]].map(([p, q]) => [o.x + p * c - q * s, o.z + p * s + q * c]);
  }
  function hit(A, B) { // Trennachsen-Test
    for (const o of [A, B]) for (const t of [o.a, o.a + PI / 2]) {
      const x = Math.cos(t), z = Math.sin(t);
      const r = (q) => (q.l / 2) * Math.abs(Math.cos(q.a) * x + Math.sin(q.a) * z) + (q.w / 2) * Math.abs(-Math.sin(q.a) * x + Math.cos(q.a) * z);
      if (Math.abs((B.x - A.x) * x + (B.z - A.z) * z) > r(A) + r(B)) return false;
    }
    return true;
  }
  const local = (o, x, z) => {
    const c = Math.cos(o.a), s = Math.sin(o.a), dx = x - o.x, dz = z - o.z;
    return [dx * c + dz * s, -dx * s + dz * c];
  };
  /* kürzester Abstand vom Auto zu einem Hindernis, mit Berührpunkt im Auto-System */
  function gap(car, o) {
    let best = { d: 1e9, x: 0, z: 0 };
    const inBox = (b, p) => [clamp(p[0], -b.l / 2, b.l / 2), clamp(p[1], -b.w / 2, b.w / 2)];
    for (const p of corners(o)) {
      const q = local(car, p[0], p[1]), n = inBox(car, q), d = Math.hypot(q[0] - n[0], q[1] - n[1]);
      if (d < best.d) best = { d, x: q[0], z: q[1] };
    }
    for (const p of corners(car)) {
      const q = local(o, p[0], p[1]), n = inBox(o, q), d = Math.hypot(q[0] - n[0], q[1] - n[1]);
      if (d < best.d) { const k = local(car, p[0], p[1]); best = { d, x: k[0], z: k[1] }; }
    }
    return best;
  }
  function parked(car, bay) {
    const ok = corners(car).every((p) => {
      const q = local(bay, p[0], p[1]);
      return Math.abs(q[0]) <= bay.l / 2 && Math.abs(q[1]) <= bay.w / 2;
    });
    const facing = Math.cos(car.a - bay.a) > 0;
    return { inside: ok, wrongWay: ok && bay.dir && !facing, ok: ok && (!bay.dir || facing) };
  }

  /* ---------- Level-Baukasten ---------- */
  const TYPES = { h: { l: 3.9, w: 1.76 }, s: { l: 4.5, w: 1.82 }, u: { l: 4.5, w: 1.88 }, v: { l: 4.9, w: 1.98 } };
  const PAINT = ['#e9ecef', '#23272e', '#2f6db5', '#8d99a6', '#e2b13c', '#3f7d5b', '#b8bec6', '#5b4a8a', '#d9d2c4', '#1f4e79'];
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const mk = (sd) => { seed = sd; return { ob: [], lines: [], decor: [], movers: [] }; };
  const box = (L, t, x, z, l, w, a = 0, more = {}) => L.ob.push({ t, x, z, l, w, a, ...more });
  const car = (L, k, x, z, a, color) => box(L, 'car', x, z, TYPES[k].l, TYPES[k].w, a, { k, c: color || PAINT[Math.floor(rnd() * PAINT.length)] });
  const line = (L, x, z, l, a, w = 0.11, c = '#f4f6f8') => L.lines.push({ x, z, l, w, a, c });
  /* Reihe von Parkplätzen; cars z.B. 'hs.Tuv': Buchstabe = Auto, T = Ziel, . = frei */
  function row(L, x0, z, w, l, a, cars) {
    const pitch = w / Math.abs(Math.sin(a)); let bay = null;
    [...cars].forEach((k, i) => {
      const x = x0 + i * pitch;
      line(L, x - pitch / 2, z, l, a);
      if (k === 'T') bay = { x, z, a, w, l };
      else if (k !== '.') car(L, k, x + (rnd() - 0.5) * 0.08, z + (rnd() - 0.5) * 0.12, a + (rnd() < 0.4 ? PI : 0));
    });
    line(L, x0 + (cars.length - 0.5) * pitch, z, l, a);
    return bay;
  }
  /* Umrandung: Seiten n/s/w/e weglassen möglich */
  function fence(L, t, [x0, z0, x1, z1], skip = '', th = 0.5) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, lx = x1 - x0, lz = z1 - z0;
    if (!skip.includes('n')) box(L, t, cx, z0 - th / 2, lx + th * 2, th);
    if (!skip.includes('s')) box(L, t, cx, z1 + th / 2, lx + th * 2, th);
    if (!skip.includes('w')) box(L, t, x0 - th / 2, cz, lz, th, S);
    if (!skip.includes('e')) box(L, t, x1 + th / 2, cz, lz, th, S);
  }
  const cone = (L, x, z) => box(L, 'cone', x, z, 0.36, 0.36);
  const LEVELS = [];
  const add = (L, o) => LEVELS.push(Object.assign(L, o));

  { // 1
    const L = mk(11), A = [-13, -9.2, 13, 9.6];
    const bay = row(L, -9.6, -6.2, 3.2, 5.2, N, 'sh.Tush');
    row(L, -9.6, 6.6, 3.2, 5.2, S, 'us...hs');
    fence(L, 'hedge', A);
    add(L, { name: 'Supermarkt', hint: 'Fahr vorwärts in die blaue Lücke und halte an.', theme: 'day', ground: 'lot', area: A, start: { x: 3.2, z: 6.2, a: N }, bay, sign: 'SUPERMARKT' });
  }
  { // 2
    const L = mk(27), A = [-14, -9, 14, 9];
    const bay = row(L, -8.7, -6.1, 2.9, 5.1, N, 'hsuTshu');
    row(L, -8.7, 6.1, 2.9, 5.1, S, 'uh.svhs');
    fence(L, 'hedge', A);
    box(L, 'planter', 12.4, -6.2, 4, 1.6, S);
    box(L, 'trolley', 12.6, 5.6, 4.2, 1.2, S);
    add(L, { name: 'Um die Ecke', hint: 'Hol weit aus, bevor du links einbiegst.', theme: 'day', ground: 'lot', area: A, start: { x: -11.4, z: 0.6, a: E }, bay, sign: 'BAUMARKT' });
  }
  { // 3
    const L = mk(5), A = [-14, -7.4, 14, 5.2];
    const bay = row(L, -9.2, -4.2, 2.7, 5.2, -PI / 3, 'hsuhTsh');
    for (let i = 0; i < 4; i++) car(L, 'hsuh'[i], -7.2 + i * 5.4, 3.9, E);
    fence(L, 'hedge', A);
    add(L, { name: 'Schräg geparkt', hint: 'Die Lücken stehen schräg. Lenk früh gegen.', theme: 'morning', ground: 'lot', area: A, start: { x: -11.6, z: 1.0, a: E }, bay, sign: 'BÄCKEREI' });
  }
  { // 4
    const L = mk(41), A = [-13, -8.8, 13, 8.8];
    const bay = row(L, -8.1, -6, 2.7, 5, N, 'shuhTsh');
    row(L, -8.1, 6, 2.7, 5, S, 'hus.hus');
    fence(L, 'wall', A, '', 0.4);
    box(L, 'planter', 11.4, -5.8, 4, 1.6, S);
    add(L, { name: 'Rückwärts rein', hint: 'Fahr an der Lücke vorbei und park rückwärts ein. Die Schnauze zeigt nach vorn raus.', theme: 'day', ground: 'lot', area: A, start: { x: -10.6, z: 0.4, a: E }, bay: { ...bay, a: S, dir: 1 }, sign: 'RATHAUS' });
  }
  { // 5
    const L = mk(19), A = [-20, -5.4, 15, 4.2];
    ['h', 's', null, 'u', 'h'].forEach((k, i) => { const x = [-11.6, -6.4, 0, 6.3, 11.6][i]; if (k) car(L, k, x, 3.0, E); });
    ['s', 'h', 'u', 's', 'h'].forEach((k, i) => car(L, k, -11 + i * 5.5, -4.2, W));
    box(L, 'kerb', 0, 4.35, 60, 0.3); box(L, 'kerb', 0, -5.55, 60, 0.3);
    box(L, 'barrier', -20.4, -0.6, 4.6, 0.3, S); box(L, 'barrier', 14.8, -0.6, 4.6, 0.3, S);
    line(L, 0, 1.9, 6.2, E); line(L, -3.1, 3, 2.2, S); line(L, 3.1, 3, 2.2, S);
    add(L, { name: 'Längs am Straßenrand', hint: 'Zieh neben das vordere Auto und setz rückwärts in die Lücke.', theme: 'day', ground: 'street', area: A, start: { x: -11, z: 0.2, a: E }, bay: { x: 0, z: 3.02, a: E, w: 2.2, l: 6.1 } });
  }
  { // 6
    const L = mk(33), A = [-14, -8.5, 14, 8.5];
    fence(L, 'barrier', A, '', 0.3);
    box(L, 'barrier', -6.4, 3.6, 9.4, 0.3, S);
    box(L, 'barrier', 0.2, -3.6, 9.4, 0.3, S);
    box(L, 'barrier', 6.6, 4.0, 8.6, 0.3, S);
    cone(L, -3.1, 4.4); cone(L, -9.4, 0.4); cone(L, 3.4, -5.4); cone(L, -3.2, -6.4); cone(L, 3.5, 6.6);
    box(L, 'pallet', -12.2, -7, 2.4, 1.6); box(L, 'pallet', 12.4, -7.1, 1.8, 1.6);
    const bx = 10.3, bz = 5.2;
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) cone(L, bx + s * 1.52, bz - 2.3 + i * 1.5);
    line(L, bx - 1.3, bz, 5, S, 0.11, '#ffd23f'); line(L, bx + 1.3, bz, 5, S, 0.11, '#ffd23f');
    add(L, { name: 'Baustelle', crane: 1, hint: 'Slalom durch die Absperrungen, dann zwischen die Kegel.', theme: 'morning', ground: 'dirt', area: A, start: { x: -11.6, z: 5.6, a: N }, bay: { x: bx, z: bz, a: S, w: 2.6, l: 5 } });
  }
  { // 7
    const L = mk(71), A = [-13.5, -12, 13.5, 9.6];
    const bay = row(L, -8.75, -9.4, 2.5, 5, N, 'hshuThsh');
    row(L, -3.5, 1.2, 2.5, 5, N, 'shuhshh');
    fence(L, 'wall', A, '', 0.4);
    for (const x of [bay.x - 1.45, bay.x + 1.45, bay.x - 8.95, bay.x + 8.95]) box(L, 'pillar', x, -7.8, 0.4, 0.4);
    box(L, 'pillar', -5.1, -1.1, 0.4, 0.4); box(L, 'pillar', -5.1, 3.5, 0.4, 0.4);
    add(L, { name: 'Parkhaus', hint: 'Einmal um die Reihe herum. Achte auf die Pfeiler.', theme: 'garage', ground: 'garage', area: A, start: { x: 10.6, z: 6.6, a: W }, bay });
  }
  { // 8
    const L = mk(88), A = [-14, -10, 12, 10.2], C = ['#c4472f', '#2a6f97', '#d99a2b', '#3d7a5a', '#8b3f5c', '#5d6b78'];
    const ct = (x, z, a, i, n = 1) => box(L, 'container', x, z, 6.1, 2.44, a, { c: C[i % 6], n });
    ct(-10.9, 4.4, E, 0, 2); ct(-4.75, 4.4, E, 1); ct(1.4, 4.4, E, 2, 2);
    const T = -4.2;
    [-2, -1, 0, 1, 2, 3].forEach((k, i) => { if (k) ct(T + Math.sign(k) * (1.23 + 1.22) + (k - Math.sign(k)) * 2.5, -6.6, S, i + 3, i % 2 + 1); });
    ct(10.8, 5.6, S, 4); ct(10.8, -0.9, S, 5, 2);
    fence(L, 'wall', A, '', 0.4);
    line(L, T - 1.23, -6.4, 5.2, S, 0.08, '#ffd23f'); line(L, T + 1.23, -6.4, 5.2, S, 0.08, '#ffd23f');
    L.movers.push({ t: 'forklift', l: 2.6, w: 1.2, path: [[1, -2.0], [1, 1.7]], a: S, v: 1.3, wait: 2.6 });
    add(L, { name: 'Container\u00adhafen', hint: 'Der Gabelstapler wartet nicht lange. Warte seine Pause ab.', theme: 'harbor', ground: 'dock', area: A, start: { x: -11, z: 8, a: E }, bay: { x: T, z: -6.4, a: N, w: 2.46, l: 5.2 } });
  }
  { // 9
    const L = mk(93), A = [-17, -13, 17, 4.2];
    [['h', -13.4], ['s', -8.7], ['u', -3.6], ['s', 6.72], ['h', 11.3]].forEach(([k, x]) => car(L, k, x, 3.05, E));
    // Lücke: zwischen -1.35 und 4.47
    box(L, 'kerb', 0, 4.35, 80, 0.3);
    box(L, 'kerb', -26.2, -4.35, 27.6, 0.3); box(L, 'kerb', 17.8, -4.35, 44.4, 0.3);
    box(L, 'hedge', -12.65, -8.8, 8.6, 0.5, S); box(L, 'hedge', -4.15, -8.8, 8.6, 0.5, S);
    box(L, 'bollard', -12.2, -5.0, 0.24, 0.24); box(L, 'bollard', -4.6, -5.0, 0.24, 0.24);
    const gx = 1.6; line(L, gx, 1.9, 5.4, E); line(L, gx - 2.7, 3.02, 2.24, S); line(L, gx + 2.7, 3.02, 2.24, S);
    for (let x = -40; x < 44; x += 4) line(L, x, -1.35, 2, E);
    L.movers.push({ t: 'car', k: 's', l: 4.5, w: 1.82, path: [[34, -2.85], [-34, -2.85]], a: W, v: 6, loop: 1, wait: 2.2, c: '#e2b13c' });
    L.movers.push({ t: 'car', k: 'v', l: 4.9, w: 1.98, path: [[34, -2.85], [-34, -2.85]], a: W, v: 6, loop: 1, wait: 2.2, c: '#e9ecef', at: 34 });
    add(L, { name: 'Feierabend\u00adverkehr', hint: 'Lass den Gegenverkehr vorbei, bieg links ab und park rückwärts am Rand ein.', theme: 'sunset', ground: 'street', area: A, side: [-12.4, -4.4], start: { x: -8.4, z: -9.6, a: S }, bay: { x: gx, z: 3.03, a: E, w: 2.24, l: 5.4 } });
  }
  { // 10
    const L = mk(107), A = [-10, -8, 10, 14.5];
    fence(L, 'wall', A, 's', 0.4);
    box(L, 'wall', 0, 14.7, 20.8, 0.4);
    box(L, 'wall', -8.3, 6.6, 3.4, 0.4); box(L, 'wall', 3.1, 6.6, 13.8, 0.4); // Tor: -6.6 … -3.8
    const w = 2.24, T = 4.2;
    row(L, T - 3 * w, -5.35, w, 4.9, N, 'hhs');
    line(L, T + w / 2, -5.35, 4.9, S);
    box(L, 'wall', T + w / 2 + 0.28, -5.6, 4.8, 0.3, S);
    for (let i = 0; i < 3; i++) box(L, 'bin', 6.5 + i * 0.95, -7.3, 0.7, 0.7, 0, { c: ['#2f6db5', '#d9b52f', '#4a4f55'][i] });
    car(L, 'h', 1.6, 5.3, E); car(L, 'h', 6.4, 5.3, E);
    box(L, 'planter', -8.4, -1.6, 3, 1.4, S); cone(L, 8.9, 2.9);
    add(L, { name: 'Hinterhof bei Nacht', hint: 'Durch das Tor, dann rückwärts neben die Mauer. Links und rechts bleibt fast nichts.', theme: 'night', ground: 'yard', area: A, start: { x: -5.2, z: 11.6, a: N }, bay: { x: T, z: -5.35, a: S, w, l: 4.9, dir: 1 } });
  }

  const api = { CAR, LEVELS, TYPES, step, move, corners, hit, gap, parked, local, clamp, toward, kit: { mk, box, car, line, fence, add, rnd } };
  root.SIM = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

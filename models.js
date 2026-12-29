/* 3D-Modelle: alles aus Code gebaut, je Level zu wenigen Meshes zusammengefasst. */
const MODELS = (() => {
  const T = THREE, PI = Math.PI;
  const M4 = T.Matrix4, V3 = T.Vector3;
  const lerp = (a, b, t) => a + (b - a) * t, smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

  /* ---------- Materialien (Farbe steckt in den Vertices) ---------- */
  const std = (o) => new T.MeshStandardMaterial({ vertexColors: true, ...o });
  const MAT = {
    matte: std({ roughness: 0.92 }),
    paint: new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.15, clearcoat: 0.9, clearcoatRoughness: 0.08, side: T.DoubleSide }),
    glass: std({ roughness: 0.06, metalness: 0.55, envMapIntensity: 1.3 }),
    metal: std({ roughness: 0.3, metalness: 0.85 }),
    glow: new T.MeshBasicMaterial({ vertexColors: true }),
    mark: std({ roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  };
  const GHOST = new Map();
  const ghost = (m) => {
    if (!GHOST.has(m)) { const g = m.clone(); g.transparent = true; g.opacity = 0.16; g.depthWrite = false; GHOST.set(m, g); }
    return GHOST.get(m);
  };

  /* ---------- Sammler: viele Teile, wenige Zeichenaufrufe ---------- */
  class Batch {
    constructor() { this.b = {}; this.base = new M4(); }
    at(x, y, z, ry = 0) { this.base.makeRotationY(ry).setPosition(x, y, z); return this; }
    add(geo, mat, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
      const m = new M4().compose(new V3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new V3(sx, sy, sz)).premultiply(this.base);
      const nm = new T.Matrix3().getNormalMatrix(m), c = new T.Color(color);
      const t = this.b[mat] || (this.b[mat] = { p: [], n: [], c: [] });
      const P = geo.attributes.position, Q = geo.attributes.normal, I = geo.index, v = new V3();
      const count = I ? I.count : P.count;
      for (let i = 0; i < count; i++) {
        const k = I ? I.getX(i) : i;
        v.fromBufferAttribute(P, k).applyMatrix4(m); t.p.push(v.x, v.y, v.z);
        v.fromBufferAttribute(Q, k).applyMatrix3(nm).normalize(); t.n.push(v.x, v.y, v.z);
        t.c.push(c.r, c.g, c.b);
      }
      return this;
    }
    box(mat, color, l, h, w, x, y, z, ry = 0, rz = 0, rx = 0) { return this.add(BOX, mat, color, x, y, z, rx, ry, rz, l, h, w); }
    build(shadow = true) {
      const g = new T.Group();
      for (const k in this.b) {
        const t = this.b[k], geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(t.p, 3));
        geo.setAttribute('normal', new T.Float32BufferAttribute(t.n, 3));
        geo.setAttribute('color', new T.Float32BufferAttribute(t.c, 3));
        const m = new T.Mesh(geo, MAT[k]);
        m.castShadow = shadow && k !== 'glow' && k !== 'mark'; m.receiveShadow = k !== 'glow';
        g.add(m);
      }
      return g;
    }
  }
  const BOX = new T.BoxGeometry(1, 1, 1), CYL = new T.CylinderGeometry(1, 1, 1, 20), SPH = new T.SphereGeometry(1, 18, 12);
  const CONE = new T.CylinderGeometry(0.16, 1, 1, 18), ICO = new T.IcosahedronGeometry(1, 2), QUAD = new T.PlaneGeometry(1, 1).rotateX(-PI / 2);
  const BALL = new T.SphereGeometry(1, 10, 6), LUMP = new T.IcosahedronGeometry(1, 1), CAP = new T.CapsuleGeometry(1, 1, 5, 14), RING = new T.TorusGeometry(1, 0.1, 8, 28);
  { // Laub leicht verbeulen
    const p = ICO.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.09 * Math.sin(x * 7 + y * 5) * Math.cos(z * 6 - y * 4); p.setXYZ(i, x * k, y * k, z * k); }
  }

  /* ---------- Karosserie: Querschnitte entlang der Länge ---------- */
  function loft(xs, section, pick) {
    const pos = [], rows = xs.length; let J = 0;
    for (const x of xs) {
      const half = section(x), ring = half.concat(half.slice(0, -1).reverse().map(([z, y]) => [-z, y]));
      J = ring.length; for (const [z, y] of ring) pos.push(x, y, z);
    }
    const idx = [], by = {};
    const quad = (a, b, c, d, k) => { idx.push(a, b, c, b, d, c); if (k) (by[k] || (by[k] = [])).push(a, b, c, b, d, c); };
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < J - 1; j++)
      quad(i * J + j, (i + 1) * J + j, i * J + j + 1, (i + 1) * J + j + 1, pick((xs[i] + xs[i + 1]) / 2, Math.min(j, J - 2 - j), j));
    const full = new T.BufferGeometry();
    full.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); full.setIndex(idx); full.computeVertexNormals();
    const out = {};
    for (const k in by) { const g = new T.BufferGeometry(); g.setAttribute('position', full.attributes.position); g.setAttribute('normal', full.attributes.normal); g.setIndex(by[k]); out[k] = g; }
    // Stirnflächen
    for (const [i, s] of [[0, -1], [rows - 1, 1]]) {
      const p = [], n = [], P = (j) => p.push(pos[(i * J + j) * 3], pos[(i * J + j) * 3 + 1], pos[(i * J + j) * 3 + 2]);
      for (let j = 0; j < (J - 1) / 2; j++) { const a = j, b = j + 1, c = J - 1 - j, d = J - 2 - j; for (const q of s > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]) { P(q); n.push(s, 0, 0); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
      out['cap' + s] = g;
    }
    return out;
  }
  const curve = (pts) => (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], smooth((x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])));
    return pts[pts.length - 1][1];
  };
  const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));

  const SPEC = {
    h: { l: 3.9, w: 1.76, r: 0.33, ax: 1.22, top: [[-1.95, 0.86], [0.75, 0.9], [1.3, 0.84], [1.95, 0.62]], cab: [-1.86, 1.02], roof: 1.46, ws: 0.72, rs: 0.42, pil: [0.12, -0.95] },
    s: { l: 4.5, w: 1.82, r: 0.34, ax: 1.36, top: [[-2.25, 0.84], [-1.5, 0.94], [0.8, 0.9], [1.5, 0.83], [2.25, 0.62]], cab: [-1.72, 1.05], roof: 1.42, ws: 0.78, rs: 0.78, pil: [0.1, -0.85] },
    u: { l: 4.5, w: 1.88, r: 0.38, ax: 1.36, top: [[-2.25, 0.98], [0.9, 1.02], [1.6, 0.96], [2.25, 0.74]], cab: [-2.16, 1.12], roof: 1.7, ws: 0.62, rs: 0.34, pil: [0.22, -0.8] },
    v: { l: 4.9, w: 1.98, r: 0.35, ax: 1.5, top: [[-2.45, 1.0], [1.4, 1.04], [1.9, 0.98], [2.45, 0.74]], cab: [-2.42, 1.95], roof: 2.12, ws: 0.72, rs: 0.1, pil: [0.72, 0.72], cargo: 0.72 },
    p: { l: 4.0, w: 1.76, r: 0.33, ax: 1.25, top: [[-2, 0.8], [-1.5, 0.92], [0.4, 0.9], [1.1, 0.85], [2, 0.6]], open: [-1.12, 0.42] },
  };
  const geoCache = {};
  function carGeo(k) {
    if (geoCache[k]) return geoCache[k];
    const s = SPEC[k], L = s.l / 2 - 0.05, W = s.w / 2 - 0.05, top = curve(s.top), arch = s.r + 0.075;
    const sill = (x) => { const d = Math.min(Math.abs(x - s.ax), Math.abs(x + s.ax)); return d < arch ? Math.max(0.22, s.r + Math.sqrt(arch * arch - d * d)) : 0.22; };
    const wid = (x) => W * (1 - 0.13 * Math.pow(Math.abs(x) / L, 7));
    const xs = [...range(-L, L, k === 'p' ? 84 : 50)];
    const body = loft(xs, (x) => {
      const w = wid(x), a = sill(x), t = Math.max(a + 0.06, top(x) - 0.05 * Math.pow(Math.abs(x) / L, 12));
      return [[0.9, 0], [0.975, 0.1], [1, 0.3], [0.995, 0.62], [0.97, 0.84], [0.92, 0.95], [0.8, 1], [0.4, 1.012], [0, 1.016]].map(([z, y]) => [z * w, lerp(a, t, y)]);
    }, (x, j) => (s.open && x > s.open[0] && x < s.open[1] && j >= 6 ? null : j < 1 ? 'trim' : 'paint'));
    let cab = null;
    if (s.cab) {
      const [b, f] = s.cab, H = s.roof;
      cab = loft(range(b, f, 28), (x) => {
        const base = top(x) - 0.03, up = smooth((f - x) / s.ws) * smooth((x - b) / s.rs + 0.08), t = Math.max(base + 0.01, lerp(base, H, Math.min(1, up)));
        const w0 = wid(x) * 0.95, w1 = lerp(w0, W * (k === 'v' ? 0.86 : 0.76), Math.min(1, up));
        return [[w0, base], [lerp(w0, w1, 0.88), lerp(base, t, 0.86)], [w1 * 0.93, lerp(base, t, 0.98)], [w1 * 0.5, t + 0.012 * up], [0, t + 0.018 * up]];
      }, (x, j) => {
        const inFront = x > f - s.ws, inRear = x < b + s.rs;
        if (j === 0) return s.cargo && x < s.cargo ? 'paint' : s.pil.some((p) => Math.abs(x - p) < 0.055) || x < b + s.rs * 0.75 || x > f - 0.1 ? 'paint' : 'glass';
        if (j === 1) return 'paint';
        return (inFront && x < f - 0.02) || (inRear && !s.cargo) ? 'glass' : 'paint';
      });
    }
    return (geoCache[k] = { body, cab, s, top, L, W, wid });
  }
  function wheel(B, x, z, r, side, rim = '#c9ced4') {
    B.add(CYL, 'matte', '#17181a', x, r, z, PI / 2, 0, 0, r, 0.2, r);
    B.add(CYL, 'metal', '#50555c', x, r, z + side * 0.092, PI / 2, 0, 0, r * 0.7, 0.03, r * 0.7);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; B.box('metal', rim, r * 0.6, 0.075, 0.03, x + Math.cos(a) * r * 0.36, r + Math.sin(a) * r * 0.36, z + side * 0.112, 0, a); }
    B.add(CYL, 'metal', rim, x, r, z + side * 0.112, PI / 2, 0, 0, r * 0.2, 0.05, r * 0.2);
  }
  /* Karosserie in den Sammler legen. Blickrichtung +x. */
  function putCar(B, k, color, opt = {}) {
    const { body, cab, s, top, L, W } = carGeo(k);
    B.add(body.paint, 'paint', color); B.add(body.trim, 'matte', '#26292d');
    for (const c of ['cap-1', 'cap1']) B.add(body[c], 'paint', color);
    if (cab) { for (const c of ['cap-1', 'cap1']) B.add(cab[c], 'paint', color); if (cab.paint) B.add(cab.paint, 'paint', color); B.add(cab.glass, 'glass', '#1c252d'); }
    B.box('matte', '#131416', s.l - 0.5, 0.34, s.w - 0.62, 0, 0.38, 0);
    // Front und Heck
    const hy = top(L) - 0.1, ry = top(-L) - 0.2, lit = opt.lit;
    for (const z of [-1, 1]) {
      B.add(BALL, lit ? 'glow' : 'metal', lit ? '#fff6dc' : '#eef3f7', L - 0.09, hy, z * (W - 0.27), 0, z * -0.35, 0, 0.1, 0.075, 0.17);
      B.box(lit ? 'glow' : 'paint', lit ? '#ff3b2e' : '#b3161b', 0.05, k === 'v' ? 0.36 : 0.13, k === 'v' ? 0.13 : 0.32, -L - 0.005, ry, z * (W - 0.3));
      B.add(BALL, 'paint', color, k === 'v' ? 1.42 : s.cab ? s.cab[1] - 0.28 : 0.5, top(0.6) + 0.1, z * (s.w / 2 - 0.07), 0, 0, 0, 0.07, 0.07, 0.085);
      if (cab || k === 'p') B.box('metal', '#d6dade', 0.16, 0.025, 0.03, k === 'v' ? 0.95 : -0.1, 0.76, z * (W + 0.002));
    }
    B.box('matte', '#1b1d20', 0.05, 0.12, W * 1.05, L - 0.002, hy - 0.16, 0);
    B.box('matte', '#2b2e33', 0.05, 0.13, W * 1.6, -L + 0.0, 0.34, 0); B.box('matte', '#2b2e33', 0.05, 0.1, W * 1.6, L - 0.002, 0.3, 0);
    B.box('matte', '#f5f5f0', 0.02, 0.11, 0.5, -L - 0.022, 0.5, 0); B.box('matte', '#2456b8', 0.022, 0.11, 0.05, -L - 0.024, 0.5, -0.23);
    if (!opt.noWheels) for (const x of [-s.ax, s.ax]) for (const z of [-1, 1]) wheel(B, x, z * (s.w / 2 - 0.16), s.r, z);
  }

  /* ---------- Spielerauto: rotes Cabrio mit Fahrer ---------- */
  function player() {
    const root = new T.Group(), tilt = new T.Group(); root.add(tilt);
    const B = new Batch(), RED = '#d3202a', { s, W } = carGeo('p');
    putCar(B, 'p', RED, { noWheels: true });
    // Innenraum
    B.box('matte', '#2a211d', 1.56, 0.04, 1.3, -0.35, 0.56, 0);
    for (const z of [-1, 1]) B.box('matte', '#3a2c25', 1.56, 0.36, 0.05, -0.35, 0.73, z * 0.66);
    B.box('matte', '#3a2c25', 0.05, 0.36, 1.3, -1.13, 0.73, 0);
    B.box('matte', '#241c19', 0.3, 0.2, 1.32, 0.38, 0.84, 0); B.add(CYL, 'matte', '#241c19', 0.26, 0.92, 0, PI / 2, 0, 0, 0.09, 1.3, 0.09);
    const LEA = '#e8d3ae';
    for (const z of [-0.34, 0.34]) {
      B.add(CAP, 'matte', LEA, -0.42, 0.66, z, 0, 0, PI / 2, 0.11, 0.3, 0.23); B.box('matte', LEA, 0.44, 0.1, 0.44, -0.4, 0.68, z);
      B.add(CAP, 'matte', LEA, -0.76, 0.93, z, 0, 0, 0.16, 0.09, 0.3, 0.23); B.add(CAP, 'matte', LEA, -0.83, 1.22, z, PI / 2, 0, 0, 0.055, 0.12, 0.07);
    }
    B.add(CYL, 'matte', '#3a2c25', -1.24, 0.97, 0, PI / 2, 0, 0, 0.13, 1.24, 0.13); // Verdeck
    for (const z of [-1, 1]) { // Scheibenrahmen
      B.add(CYL, 'metal', '#dfe3e7', 0.36, 1.1, z * 0.63, z * -0.08, 0, 0.55, 0.022, 0.5, 0.022);
      B.box('metal', '#dfe3e7', 1.5, 0.02, 0.03, -0.35, 0.925, z * (W - 0.13));
    }
    B.add(CYL, 'metal', '#dfe3e7', 0.23, 1.31, 0, PI / 2, 0, 0, 0.022, 1.24, 0.022);
    B.box('matte', '#15171a', 0.03, 0.06, 0.2, 0.2, 1.25, 0);
    B.box('metal', '#e6e9ec', 0.03, 0.04, W * 1.1, 1.93, 0.5, 0);
    tilt.add(B.build());
    const ws = new T.Mesh(new T.PlaneGeometry(1.22, 0.48), new T.MeshStandardMaterial({ color: '#bfe0ee', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.3, side: T.DoubleSide, depthWrite: false }));
    ws.rotation.set(0, PI / 2, 0); ws.rotateX(-0.55); ws.position.set(0.36, 1.1, 0); tilt.add(ws);

    // Fahrer (sitzt links, in Fahrtrichtung +x also bei z = -0.34)
    const man = new T.Group(); man.position.set(-0.56, 0.72, -0.34); tilt.add(man);
    const SKIN = '#d9a07a', SHIRT = '#f3efe4', HAIR = '#3b2618', D = new Batch();
    D.add(CAP, 'matte', '#2e6f8e', 0.02, 0.27, 0, 0, 0, 0.08, 0.15, 0.24, 0.2);
    D.add(CAP, 'matte', '#2b3a55', 0.24, 0.03, -0.1, 0, 0, PI / 2 - 0.1, 0.075, 0.28, 0.08); D.add(CAP, 'matte', '#2b3a55', 0.24, 0.03, 0.1, 0, 0, PI / 2 - 0.1, 0.075, 0.28, 0.08);
    D.add(CYL, 'matte', SKIN, 0.0, 0.53, 0, 0, 0, 0, 0.055, 0.12, 0.06); D.add(RING, 'matte', SHIRT, 0.0, 0.48, 0, PI / 2, 0, 0, 0.075, 0.08, 0.3);
    man.add(D.build());
    const head = new T.Group(); head.position.set(0.02, 0.66, 0); man.add(head);
    const H = new Batch();
    H.add(SPH, 'matte', SKIN, 0, 0.03, 0, 0, 0, 0, 0.115, 0.145, 0.108); H.add(SPH, 'matte', SKIN, 0.115, 0.01, 0, 0, 0, 0, 0.03, 0.028, 0.02);
    H.add(SPH, 'matte', HAIR, -0.022, 0.06, 0, 0, 0, 0, 0.122, 0.135, 0.117);
    for (const z of [-1, 1]) { H.add(SPH, 'matte', SKIN, 0, 0.02, z * 0.112, 0, 0, 0, 0.026, 0.036, 0.016); H.add(SPH, 'glass', '#111111', 0.1, 0.05, z * 0.045, 0, 0, 0, 0.022, 0.026, 0.037); H.box('matte', '#111111', 0.1, 0.012, 0.01, 0.05, 0.058, z * 0.108); }
    H.box('matte', HAIR, 0.03, 0.02, 0.085, 0.108, -0.03, 0); // Schnurrbart
    H.add(CYL, 'matte', '#c9b48a', -0.005, 0.135, 0, 0, 0, -0.06, 0.133, 0.07, 0.127); H.add(SPH, 'matte', '#c9b48a', -0.01, 0.165, 0, 0, 0, 0, 0.13, 0.05, 0.124); H.add(CYL, 'matte', '#b39b6c', 0.1, 0.115, 0, 0, 0, -0.14, 0.085, 0.018, 0.095);
    head.add(H.build());
    const wheelG = new T.Group(); wheelG.position.set(0.1, 1.0, -0.34); wheelG.rotation.z = 0.42; tilt.add(wheelG);
    const SW = new T.Group(); wheelG.add(SW);
    const R = new Batch(); R.add(RING, 'matte', '#1c1512', 0, 0, 0, 0, PI / 2, 0, 0.17, 0.17, 0.17); R.box('metal', '#c9ced4', 0.015, 0.03, 0.32, 0, 0, 0); R.box('metal', '#c9ced4', 0.015, 0.16, 0.03, 0, -0.08, 0); R.add(SPH, 'matte', '#1c1512', 0, 0, 0, 0, 0, 0, 0.02, 0.045, 0.045);
    SW.add(R.build());
    const arms = [-1, 1].map((z) => {
      const parts = ['#2e6f8e', SKIN].map((c, i) => { const m = new T.Mesh(CAP, new T.MeshStandardMaterial({ color: c, roughness: 0.9 })); m.castShadow = true; tilt.add(m); return m; });
      const hand = new T.Mesh(SPH, parts[1].material); hand.scale.setScalar(0.045); tilt.add(hand);
      return { z, parts, hand };
    });
    const bone = (m, a, b, r) => { const d = b.clone().sub(a), l = d.length(); m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize()); m.scale.set(r, l / 3 * 1.15, r); };

    // Räder einzeln, vorne lenkbar
    const wheels = [];
    for (const x of [-s.ax, s.ax]) for (const z of [-1, 1]) {
      const st = new T.Group(), sp = new T.Group(), w = new Batch(); st.position.set(x, s.r, z * (s.w / 2 - 0.15)); w.base.makeTranslation(0, -s.r, 0); wheel(w, 0, 0, s.r, z, '#eceff1');
      sp.add(w.build()); st.add(sp); root.add(st); wheels.push({ st, sp, front: x > 0 });
    }
    // Lichter
    const lamp = (c, x, y, z, sx, sy, sz) => { const m = new T.Mesh(BOX, new T.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); m.scale.set(sx, sy, sz); tilt.add(m); return m; };
    const brake = [-1, 1].map((z) => lamp('#ff2a1f', -1.985, 0.56, z * 0.56, 0.02, 0.1, 0.28));
    const rev = [-1, 1].map((z) => lamp('#ffffff', -1.985, 0.44, z * 0.56, 0.02, 0.07, 0.16));

    let roll = 0;
    function pose(c, dt, o) {
      root.position.set(c.x, 0, c.z); root.rotation.y = -c.a;
      roll += (c.v * dt) / s.r;
      for (const w of wheels) { w.sp.rotation.z = -roll; if (w.front) w.st.rotation.y = -c.s; }
      SW.rotation.x = c.s * 2.6;
      const e = 1 - Math.exp(-dt * 7);
      const look = o.reverse ? 2.35 : -c.s * 0.8; // beim Rückwärtsfahren über die rechte Schulter
      head.rotation.y += ((o.reverse ? -look : look) - head.rotation.y) * e;
      man.rotation.y += ((o.reverse ? -0.4 : 0) - man.rotation.y) * e;
      tilt.rotation.z += (Math.max(-1, Math.min(1, -o.acc * 0.12)) * -0.06 - tilt.rotation.z) * e;
      tilt.rotation.x += (Math.sin(c.s) * c.v * 0.012 - tilt.rotation.x) * e;
      SW.updateMatrix(); wheelG.updateMatrix(); man.updateMatrix();
      for (const a of arms) {
        const sh = new V3(0.02, 0.41, a.z * 0.2).applyMatrix4(man.matrix);
        const hd = new V3(-0.01, 0.04, a.z * 0.17).applyMatrix4(SW.matrix).applyMatrix4(wheelG.matrix);
        const el = sh.clone().lerp(hd, 0.48).add(new V3(0, -0.12, a.z * 0.06));
        bone(a.parts[0], sh, el, 0.055); bone(a.parts[1], el, hd, 0.036); a.hand.position.copy(hd);
      }
      brake.forEach((m) => (m.visible = o.braking)); rev.forEach((m) => (m.visible = o.reverse));
    }
    return { root, tilt, pose };
  }

  /* ---------- Hindernisse (lokal: x = Länge, z = Breite) ---------- */
  const TALL = new Set(['container', 'pillar', 'wall', 'garage', 'stall']);
  const HEIGHT = { pillar: 2.6, wall: 2.0, garage: 2.7, stall: 2.7 };
  const grid = (l, w, s, f) => { const a = Math.max(1, Math.round(l / s)), b = Math.max(1, Math.round(w / s)); for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) f(-l / 2 + ((i + 0.5) * l) / a, -w / 2 + ((j + 0.5) * w) / b, l / a, w / b, i, j); };
  function prop(B, o) {
    const { l, w } = o;
    switch (o.t) {
      case 'car': putCar(B, o.k, o.c, { lit: o.lit }); break;
      case 'wall':
        B.box('matte', '#b9a48e', l, 1.9, w * 0.86, 0, 0.95, 0); B.box('matte', '#8c7763', l, 0.12, w, 0, 1.95, 0); B.box('matte', '#8f7a67', l, 0.28, w * 0.96, 0, 0.14, 0); break;
      case 'hedge': {
        const n = Math.max(2, Math.round(l / 0.6));
        B.box('matte', '#35602f', l, 0.72, w * 0.82, 0, 0.42, 0);
        if (w < 1) for (let i = 0; i < n; i++) B.add(ICO, 'matte', ['#3f7237', '#47803d', '#39692f'][i % 3], -l / 2 + (i + 0.5) * (l / n), 0.62 + 0.05 * Math.sin(i * 2.4), 0, 0, i, 0, (l / n) * 0.55, 0.34, w * 0.49);
        else grid(l, w, 0.95, (x, z, a, b, i, j) => B.add(LUMP, 'matte', ['#3f7237', '#47803d', '#39692f'][(i + j * 2) % 3], x, 0.66 + 0.06 * Math.sin(i * 2.4 + j), z, 0, i + j, 0, a * 0.5, 0.4, b * 0.5)); break;
      }
      case 'cone':
        B.box('matte', '#23262a', 0.36, 0.05, 0.36, 0, 0.025, 0); B.add(CONE, 'matte', '#f0531c', 0, 0.35, 0, 0, 0, 0, 0.14, 0.62, 0.14); B.add(CYL, 'matte', '#ffffff', 0, 0.4, 0, 0, 0, 0, 0.092, 0.1, 0.092); break;
      case 'barrier': {
        const n = Math.max(3, Math.round(l / 0.5));
        for (const y of [0.45, 0.85]) for (let i = 0; i < n; i++) B.box('matte', i % 2 ? '#f6f6f2' : '#d8232a', l / n, 0.22, 0.06, -l / 2 + (i + 0.5) * (l / n), y, 0);
        for (let x = -l / 2 + 0.3; x <= l / 2 - 0.25; x += Math.max(1.5, (l - 0.6) / Math.max(1, Math.round((l - 0.6) / 2.4)))) { B.box('matte', '#4a4f55', 0.07, 1.0, 0.07, x, 0.5, 0); B.box('matte', '#2b2e33', 0.24, 0.1, w, x, 0.05, 0); B.add(SPH, 'glow', '#ffb21a', x, 1.07, 0, 0, 0, 0, 0.075, 0.09, 0.05); }
        break;
      }
      case 'pillar':
        B.box('matte', '#c9ccce', l, 2.6, w, 0, 1.3, 0); for (let i = 0; i < 6; i++) B.box('matte', i % 2 ? '#17181a' : '#f3c614', l + 0.02, 0.18, w + 0.02, 0, 0.2 + i * 0.18, 0); break;
      case 'container':
        for (let n = 0; n < o.n; n++) {
          const y = n * 2.6, c = n ? ['#b5b9bd', '#2a6f97', '#c4472f'][Math.abs(Math.round(o.x)) % 3] : o.c, d = new T.Color(c).multiplyScalar(0.72);
          B.box('matte', d, l - 0.06, 2.5, w - 0.1, 0, y + 1.3, 0);
          for (let i = 0; i < 22; i++) for (const z of [-1, 1]) B.box('matte', c, 0.15, 2.3, 0.05, -l / 2 + 0.2 + (i * (l - 0.4)) / 21, y + 1.3, z * (w / 2 - 0.025));
          for (const yy of [0.08, 2.52]) { for (const z of [-1, 1]) B.box('matte', c, l, 0.14, 0.08, 0, y + yy, z * (w / 2 - 0.04)); for (const x of [-1, 1]) B.box('matte', c, 0.08, 0.14, w, x * (l / 2 - 0.04), y + yy, 0); }
          for (const x of [-1, 1]) { for (const z of [-1, 1]) B.box('matte', c, 0.1, 2.5, 0.1, x * (l / 2 - 0.05), y + 1.3, z * (w / 2 - 0.05)); for (const z of [-0.6, -0.2, 0.2, 0.6]) B.add(CYL, 'metal', '#cfd3d6', x * (l / 2 - 0.02), y + 1.3, z, 0, 0, 0, 0.022, 2.3, 0.022); }
        } break;
      case 'kerb': B.box('matte', '#c3c6c6', l, 0.14, w, 0, 0.07, 0); break;
      case 'bollard': B.add(CYL, 'matte', '#d8232a', 0, 0.45, 0, 0, 0, 0, 0.1, 0.9, 0.1); B.add(CYL, 'matte', '#ffffff', 0, 0.66, 0, 0, 0, 0, 0.104, 0.16, 0.104); B.add(SPH, 'matte', '#d8232a', 0, 0.9, 0, 0, 0, 0, 0.1, 0.06, 0.1); break;
      case 'bin': B.box('matte', '#474d54', l * 0.9, 0.95, w * 0.88, 0, 0.55, 0); B.box('matte', o.c, l * 0.98, 0.09, w, 0, 1.07, 0); B.add(CYL, 'matte', '#17181a', -0.2, 0.1, 0, PI / 2, 0, 0, 0.1, w * 0.95, 0.1); break;
      case 'planter':
        B.box('matte', '#a9a39a', l, 0.46, w, 0, 0.23, 0); B.box('matte', '#4b3829', l - 0.16, 0.04, w - 0.16, 0, 0.47, 0);
        for (let i = 0; i < Math.round(l / 0.55); i++) { const x = -l / 2 + 0.4 + i * 0.55; B.add(ICO, 'matte', i % 2 ? '#4a8240' : '#3f7237', x, 0.68, 0.12 * Math.sin(i * 3), 0, i, 0, 0.36, 0.33, w * 0.36); for (let q = 0; q < 3; q++) B.add(SPH, 'matte', ['#e85d75', '#ffd23f', '#ffffff'][(i + q) % 3], x + 0.2 * Math.cos(q * 2 + i), 0.95, 0.25 * Math.sin(q * 2.3 + i), 0, 0, 0, 0.06, 0.05, 0.06); } break;
      case 'garage': {
        const n = Math.max(1, Math.round(l / 2.9)), g = l / n; B.box('matte', '#d8cdb9', l, 2.4, w, 0, 1.2, 0); B.box('matte', '#5b5f64', l, 0.16, w, 0, 2.48, 0); B.box('matte', '#8f8677', l, 0.25, w, 0, 0.13, 0);
        if (l > 1.8) for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const c = ['#4d6f8c', '#8a4b3c', '#5d7a5a', '#b9bec2'][(i + Math.abs(Math.round(o.x)) + s + 1) % 4], x = -l / 2 + (i + 0.5) * g; B.box('matte', c, g * 0.82, 1.95, 0.02, x, 1.02, s * w / 2); for (const y of [0.5, 1, 1.5]) B.box('matte', '#2b2e33', g * 0.82, 0.025, 0.03, x, y, s * w / 2); }
        break;
      }
      case 'stall': {
        const c = ['#c8322f', '#2d6da8', '#d98a24', '#3e8453'][Math.abs(Math.round(o.x + o.z)) % 4], n = Math.max(2, Math.round(l / 0.5));
        B.box('matte', '#8a6440', l, 0.85, w, 0, 0.45, 0); B.box('matte', '#a87d52', l, 0.07, w, 0, 0.9, 0);
        for (const x of [-1, 1]) for (const z of [-1, 1]) B.box('matte', '#6b4a2f', 0.09, 2.2, 0.09, x * (l / 2 - 0.06), 1.1, z * (w / 2 - 0.06));
        for (let i = 0; i < n; i++) for (const s of [-1, 1]) B.box('matte', i % 2 ? '#f6f1e6' : c, l / n, 0.05, w * 0.53, -l / 2 + (i + 0.5) * (l / n), 2.4, s * w * 0.245, 0, 0, s * 0.28);
        grid(l - 0.3, w - 0.3, 0.62, (x, z, a, b, i, j) => { if (Math.abs(x) > l / 2 - 0.9 || Math.abs(z) > w / 2 - 0.9) for (let q = 0; q < 2; q++) B.add(LUMP, 'matte', ['#d8402f', '#f0b429', '#6fa53a', '#e2762b', '#8d4aa0'][(i * 2 + j) % 5], x + (q - 0.5) * a * 0.45, 1.0, z, 0, q, 0, a * 0.23, 0.13, b * 0.3); });
        if (o.lit) for (let i = 0; i <= n; i++) for (const s of [-1, 1]) B.add(LUMP, 'glow', i % 2 ? '#ffd98a' : '#fff1c9', -l / 2 + (i * l) / n, 2.16, s * w * 0.49, 0, 0, 0, 0.05, 0.07, 0.05);
        break;
      }
      case 'bale':
        B.box('matte', '#b98f3f', l - 0.1, 0.9, w - 0.1, 0, 0.5, 0);
        grid(l, w, 1.25, (x, z, a, b, i, j) => { const c = ['#dcb35a', '#d2a64c', '#e4bd68'][(i + j) % 3]; B.box('matte', c, a - 0.04, 0.72, b - 0.04, x, 0.38, z); B.box('matte', c, a - 0.08, 0.6, b - 0.08, x, 1.05, z); for (const e of [-0.28, 0.28]) B.box('matte', '#8a5a2c', 0.03, 0.73, b - 0.03, x + e * a, 0.38, z); }); break;
      case 'crate':
        grid(l, w, 1.3, (x, z, a, b, i, j) => { const h = (i * 7 + j * 3 + Math.abs(Math.round(o.x))) % 4 ? 1 : 2; for (let y = 0; y < h; y++) { const s = 1 - y * 0.12; B.box('matte', ['#b98b54', '#a97a45', '#c79a62'][(i + j + y) % 3], (a - 0.05) * s, 0.85, (b - 0.05) * s, x, 0.45 + y * 0.87, z); for (const e of [0.12, 0.78]) B.box('matte', '#8a6236', (a - 0.02) * s, 0.1, (b - 0.02) * s, x, e + y * 0.87, z); } }); break;
      case 'snow': case 'rock': {
        const C = o.t === 'snow' ? ['#f6f9fc', '#e6eef5', '#ffffff'] : ['#a9825c', '#96714e', '#b98f66']; B.box('matte', C[1], l - 0.2, 0.5, w - 0.2, 0, 0.25, 0);
        grid(l, w, 1.35, (x, z, a, b, i, j) => B.add(o.t === 'snow' ? ICO : LUMP, 'matte', C[(i + j) % 3], x, 0.35, z, 0, i * 2 + j, 0, Math.min(a, b) * 0.5, 0.55 + 0.45 * Math.abs(Math.sin(i * 2.1 + j * 1.3 + o.x)), Math.min(a, b) * 0.5)); break;
      }
      case 'trolley':
        for (let i = 0; i < 9; i++) { const x = -l / 2 + 0.45 + i * 0.4; for (const z of [-0.26, 0.26]) B.box('metal', '#c7ccd1', 0.5, 0.36, 0.03, x, 0.72, z, 0, 0.06); B.box('metal', '#c7ccd1', 0.03, 0.36, 0.52, x + 0.26, 0.72, 0); B.box('matte', '#0f6bb8', 0.05, 0.05, 0.6, x - 0.32, 1.0, 0); B.box('metal', '#9aa0a6', 0.5, 0.04, 0.4, x, 0.25, 0); }
        for (const z of [-1, 1]) { B.box('metal', '#8a9097', l, 0.06, 0.06, 0, 0.95, z * (w / 2 - 0.04)); for (const x of [-1, 1]) B.box('metal', '#8a9097', 0.06, 0.95, 0.06, x * (l / 2 - 0.05), 0.48, z * (w / 2 - 0.04)); } break;
      case 'pallet':
        B.box('matte', '#b98b54', l, 0.14, w, 0, 0.07, 0); for (let y = 0; y < 4; y++) for (let i = 0; i < 4; i++) B.box('matte', (i + y) % 2 ? '#a9563c' : '#b8644a', l / 4 - 0.05, 0.17, w - 0.16, -l / 2 + (i + 0.5) * (l / 4), 0.24 + y * 0.19, 0); break;
      case 'forklift':
        B.box('paint', '#f0a818', 1.35, 0.55, 1.0, -0.4, 0.55, 0); B.box('matte', '#26292d', 0.4, 0.35, 1.02, -1.02, 0.95, 0); B.box('matte', '#26292d', 0.4, 0.12, 0.5, -0.5, 0.9, 0);
        for (const x of [-0.95, 0.15]) for (const z of [-0.46, 0.46]) B.box('matte', '#26292d', 0.06, 1.2, 0.06, x, 1.4, z); B.box('matte', '#26292d', 1.2, 0.06, 1.0, -0.4, 2.0, 0);
        for (const z of [-0.3, 0.3]) { B.box('metal', '#5a6068', 0.08, 2.1, 0.1, 0.38, 1.1, z); B.box('metal', '#8b9198', 0.9, 0.05, 0.12, 0.84, 0.16, z); }
        B.box('matte', '#b98b54', 0.8, 0.6, 1.0, 0.86, 0.5, 0); B.add(SPH, 'glow', '#ff8a1a', -0.4, 2.1, 0, 0, 0, 0, 0.08, 0.1, 0.08);
        B.add(CAP, 'matte', '#e8e23a', -0.55, 1.2, 0, 0, 0, 0, 0.14, 0.2, 0.19); B.add(SPH, 'matte', '#c98d68', -0.53, 1.58, 0, 0, 0, 0, 0.1, 0.12, 0.1); B.add(SPH, 'matte', '#ffffff', -0.53, 1.65, 0, 0, 0, 0, 0.12, 0.09, 0.12);
        for (const x of [-0.85, 0.1]) for (const z of [-1, 1]) B.add(CYL, 'matte', '#17181a', x, 0.24, z * 0.46, PI / 2, 0, 0, 0.24, 0.2, 0.24); break;
    }
  }

  /* ---------- Texturen ---------- */
  function canvas(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
  const texCache = {};
  const memo = (k, f) => texCache[k] || (texCache[k] = f());
  const GROUND = { lot: ['#5d6166', 34], street: ['#54585d', 34], dirt: ['#a78a68', 40], garage: ['#74797e', 18], dock: ['#7d8285', 26], yard: ['#6c625b', 30], snow: ['#dfe7ee', 12], sand: ['#d3ab74', 26] };
  const ground = (k) => memo('g' + k, () => {
    const [c, n] = GROUND[k];
    const t = canvas(512, 512, (x) => {
      x.fillStyle = c; x.fillRect(0, 0, 512, 512);
      const d = x.getImageData(0, 0, 512, 512); for (let i = 0; i < d.data.length; i += 4) { const r = (Math.random() - 0.5) * n; d.data[i] += r; d.data[i + 1] += r; d.data[i + 2] += r; } x.putImageData(d, 0, 0);
      if (k === 'yard') { x.strokeStyle = 'rgba(30,24,20,.5)'; x.lineWidth = 3; for (let y = 0; y < 16; y++) for (let i = 0; i < 9; i++) x.strokeRect(i * 64 - (y % 2) * 32, y * 32, 64, 32); }
      if (k === 'dock' || k === 'garage') { x.strokeStyle = 'rgba(20,24,28,.4)'; x.lineWidth = 3; x.strokeRect(0, 0, 512, 512); }
      if (k !== 'yard') for (let i = 0; i < 9; i++) { x.fillStyle = `rgba(20,20,22,${0.03 + Math.random() * 0.05})`; x.beginPath(); x.ellipse(Math.random() * 512, Math.random() * 512, 14 + Math.random() * 44, 10 + Math.random() * 26, Math.random() * 3, 0, 7); x.fill(); }
      if (k === 'dirt' || k === 'snow' || k === 'sand') { x.strokeStyle = 'rgba(70,50,34,.18)'; x.lineWidth = 12; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(0, 60 + i * 95); x.bezierCurveTo(170, 20 + i * 95, 340, 110 + i * 95, 512, 60 + i * 95); x.stroke(); } }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  });
  const FACADE = [['#d9b48c', '#f4ead9'], ['#c96f55', '#f1e2d2'], ['#e8dcc2', '#ffffff'], ['#8fa7b3', '#eef3f5'], ['#b7564a', '#e9d8c4'], ['#dfc36c', '#fbf5e4']];
  const facade = (i, night) => memo('f' + i + night, () => {
    const pick = Array.from({ length: 16 }, (_, k) => (k * 7 + i * 3) % 5 < 2);
    const draw = (emit) => canvas(256, 256, (x) => {
      x.fillStyle = emit ? '#000' : FACADE[i][0]; x.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
        const X = c * 128 + 36, Y = r * 128 + 22, on = pick[r * 2 + c + i];
        if (emit) { x.fillStyle = on ? '#ffc46b' : '#000'; x.fillRect(X, Y, 56, 78); if (on) { x.fillStyle = '#000'; x.fillRect(X + 26, Y, 4, 78); } continue; }
        x.fillStyle = FACADE[i][1]; x.fillRect(X - 7, Y - 7, 70, 92); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(X - 10, Y + 82, 76, 7);
        const g = x.createLinearGradient(X, Y, X + 40, Y + 78); g.addColorStop(0, '#5f87a0'); g.addColorStop(1, '#2b3f4f'); x.fillStyle = g; x.fillRect(X, Y, 56, 78);
        x.fillStyle = FACADE[i][1]; x.fillRect(X + 26, Y, 4, 78); x.fillRect(X, Y + 24, 56, 4);
      }
    });
    const map = draw(false), m = new T.MeshStandardMaterial({ map, roughness: 0.95 });
    map.wrapS = map.wrapT = T.RepeatWrapping;
    if (night) { const e = draw(true); e.wrapS = e.wrapT = T.RepeatWrapping; m.emissiveMap = e; m.emissive = new T.Color('#ffffff'); m.emissiveIntensity = night; }
    return m;
  });
  const signTex = (txt, bg, fg, w = 1024, h = 160) => memo('s' + txt + bg, () => canvas(w, h, (x) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.font = `700 ${h * 0.66}px "Barlow Semi Condensed", "Arial Narrow", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, w / 2, h * 0.54); }));

  function building(x, z, l, d, floors, i, ry, night, sign) {
    const g = new T.Group(), h = floors * 3 + 0.4, geo = new T.BoxGeometry(l, h, d), uv = geo.attributes.uv;
    const nx = Math.max(1, Math.round(l / 5.5)), nz = Math.max(1, Math.round(d / 5.5));
    for (let k = 0; k < uv.count; k++) { const side = Math.floor(k / 4); uv.setXY(k, uv.getX(k) * (side < 2 ? nz : nx), uv.getY(k) * (floors / 2)); }
    const m = new T.Mesh(geo, facade(i, night)); m.position.y = h / 2; m.castShadow = m.receiveShadow = true; g.add(m);
    const B = new Batch(); B.box('matte', '#6d5a50', l + 0.7, 0.35, d + 0.7, 0, h + 0.17, 0);
    if (floors < 5) B.add(prism(), 'matte', ['#9b4a38', '#7a4438', '#5a5f66'][i % 3], 0, h + 0.34, 0, 0, 0, 0, l + 0.6, 2.2, d + 0.6);
    B.box('matte', '#4a4541', l + 0.06, 0.5, d + 0.06, 0, 0.25, 0);
    g.add(B.build());
    if (sign) { const s = new T.Mesh(new T.PlaneGeometry(Math.min(l - 1, 11), 1.7), new T.MeshBasicMaterial({ map: signTex(sign, '#0b57a4', '#ffffff') })); s.position.set(0, 4.1, d / 2 + 0.08); g.add(s); }
    g.position.set(x, 0, z); g.rotation.y = ry; return g;
  }
  const prism = () => memo('prism', () => { const s = new T.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.closePath(); return new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(PI / 2); });
  function tree(s, i, kind) {
    if (kind === 'cactus') { const B = new Batch(), c = '#5f8a4a'; B.add(CAP, 'matte', c, 0, 1.2, 0, 0, 0, 0, 0.26, 0.85, 0.26); for (const e of [-1, 1]) { B.add(CAP, 'matte', c, e * 0.42, 1.2 + e * 0.2, 0, 0, 0, PI / 2, 0.14, 0.22, 0.14); B.add(CAP, 'matte', c, e * 0.66, 1.65 + e * 0.2, 0, 0, 0, 0, 0.14, 0.34, 0.14); } return B.build(); }
    if (kind === 'fir' || kind === 'xmas') { const B = new Batch(); B.add(CYL, 'matte', '#5a4030', 0, 0.5, 0, 0, 0, 0, 0.14, 1, 0.14); for (let k = 0; k < 4; k++) { const r = 1.35 - k * 0.3; B.add(CONE, 'matte', '#2f5d48', 0, 1.35 + k * 0.85, 0, 0, k, 0, r, 1.25, r); B.add(CONE, 'matte', '#f4f8fb', 0, 1.55 + k * 0.85, 0, 0, k, 0, r * 0.72, 0.95, r * 0.72); if (kind === 'xmas') for (let q = 0; q < 6; q++) B.add(LUMP, 'glow', q % 2 ? '#ffd98a' : '#ff6a5a', Math.cos(q + k) * r * 0.93, 0.92 + k * 0.85, Math.sin(q + k) * r * 0.93, 0, 0, 0, 0.07, 0.07, 0.07); } const g = B.build(); g.scale.setScalar(s); return g; }
    const B = new Batch(), c = i % 4 === 3 ? ['#c98a35', '#d9a144', '#b87328'] : ['#4c8a3f', '#5b9c49', '#3f7636'];
    B.add(CYL, 'matte', '#6b4a33', 0, 1.1, 0, 0, 0, 0, 0.14, 2.2, 0.14);
    [[0, 3.1, 0, 1.25], [0.75, 2.75, 0.3, 0.85], [-0.7, 2.8, -0.25, 0.9], [0.1, 2.7, -0.75, 0.8], [-0.1, 3.9, 0.15, 0.85]].forEach(([x, y, z, r], k) => B.add(ICO, 'matte', c[k % 3], x, y, z, k, i, 0, r, r * 0.9, r));
    const g = B.build(); g.scale.setScalar(s); return g;
  }
  function lampPost(on) {
    const B = new Batch(); B.add(CYL, 'matte', '#3a4047', 0, 2.5, 0, 0, 0, 0, 0.06, 5, 0.06); B.box('matte', '#3a4047', 1.3, 0.08, 0.08, 0.6, 5, 0); B.box('matte', '#3a4047', 0.6, 0.12, 0.22, 1.2, 5, 0); B.box(on ? 'glow' : 'metal', on ? '#ffe2a6' : '#e9eef2', 0.5, 0.03, 0.18, 1.2, 4.92, 0); return B.build();
  }
  const cloud = () => { const B = new Batch(); [[0, 0, 0, 3], [3, -0.4, 0.5, 2.2], [-3, -0.5, 0, 2.3], [1.2, 0.9, -0.6, 2.1], [5, -0.8, 0, 1.4]].forEach(([x, y, z, r]) => B.add(ICO, 'glow', '#ffffff', x, y, z, 0, x, 0, r, r * 0.55, r)); const g = B.build(false); g.traverse((m) => { if (m.isMesh) m.material = CLOUD; }); return g; };
  const CLOUD = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, fog: false });

  return { Batch, MAT, GHOST, ghost, player, prop, TALL, HEIGHT, ground, building, tree, lampPost, cloud, CLOUD, canvas, QUAD, carGeo };
})();

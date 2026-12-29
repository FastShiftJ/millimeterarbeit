{
  const T = THREE, PI = Math.PI, { LEVELS, CAR, clamp } = SIM, $ = (i) => document.getElementById(i), body = document.body;
  const { Batch, prop, ground, building, tree, lampPost, cloud, ghost, GHOST, MAT, QUAD, canvas } = MODELS;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (matchMedia('(pointer: coarse)').matches) body.classList.add('coarse');
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') body.classList.add('coarse'); });

  /* ---------- Spielstand ---------- */
  const KEY = 'millimeterarbeit-1';
  const save = Object.assign({ open: 1, best: {}, mute: false, cam: 0 }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
  if (save.open < LEVELS.length) for (const i in save.best) save.open = Math.max(save.open, Math.min(LEVELS.length, +i + 2)); // ältere Spielstände kannten nur 10 Level
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };

  /* ---------- Renderer ---------- */
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); }
  catch { $('play').textContent = '3D wird von diesem Browser nicht unterstützt'; throw new Error('WebGL fehlt'); }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.autoClear = false;
  let ratio = Math.min(devicePixelRatio || 1, 2);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(52, 1, 0.1, 420), rcam = new T.PerspectiveCamera(74, 16 / 9, 0.06, 420);
  const sun = new T.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  const hemi = new T.HemisphereLight('#fff', '#888', 1); scene.add(sun, sun.target, hemi);
  const rt = new T.WebGLRenderTarget(560, 315, { type: T.HalfFloatType, samples: 4 });
  const hudScene = new T.Scene(), hudCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  { const g = new T.PlaneGeometry(2, 2), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, 1 - uv.getX(i)); hudScene.add(new T.Mesh(g, new T.MeshBasicMaterial({ map: rt.texture, depthTest: false }))); } // gespiegelt wie ein Rückspiegel

  /* ---------- Stimmungen ---------- */
  const THEME = {
    day: { top: '#2f86d6', hor: '#d3ecf7', sun: '#fff1d6', si: 3.4, pos: [-14, 24, 12], hs: '#cfe6f7', hg: '#8d8676', hi: 1.15, ex: 0.95, land: '#7fa35a', walk: '#c9c2b4', fog: [70, 230] },
    morning: { top: '#5aa3d8', hor: '#ffe3bd', sun: '#ffdca6', si: 3.4, pos: [-22, 16, 14], hs: '#dfe6ea', hg: '#a08a6c', hi: 1.0, ex: 0.98, land: '#93a35c', walk: '#d0c3ab', fog: [60, 210] },
    sunset: { top: '#4a4f93', hor: '#ff9d64', sun: '#ff9a55', si: 3.6, pos: [-26, 12, 9], hs: '#d3c3d6', hg: '#94786a', hi: 1.9, ex: 1.08, land: '#6f7a45', walk: '#a8968a', fog: [50, 180], lamps: 1, night: 0.9 },
    harbor: { top: '#5f8fa0', hor: '#dbe9e6', sun: '#fff4e0', si: 2.6, pos: [16, 24, 12], hs: '#d7e8ea', hg: '#7d8788', hi: 1.3, ex: 0.95, land: '#8b9294', walk: '#8b9294', fog: [60, 220] },
    garage: { top: '#15181c', hor: '#23282e', sun: '#eaf2ff', si: 1.5, pos: [3, 26, 4], hs: '#dfe9f2', hg: '#6b6f73', hi: 1.15, ex: 0.98, land: '#4b5055', walk: '#4b5055', fog: [26, 62], dark: 1 },
    snow: { top: '#86aed0', hor: '#eaf1f6', sun: '#fff0dc', si: 2.5, pos: [-16, 22, 12], hs: '#dfeaf5', hg: '#aab6c4', hi: 1.1, ex: 0.88, land: '#e8eef3', walk: '#d5dde4', fog: [45, 170], tree: 'fir', flakes: 1 },
    xmas: { top: '#0a1130', hor: '#33406f', sun: '#b9caff', si: 1.0, pos: [12, 22, 10], hs: '#7d93cc', hg: '#4a4658', hi: 0.95, ex: 1.05, land: '#8593b4', walk: '#7a87a6', fog: [40, 140], lamps: 1, night: 1.3, dark: 1, tree: 'xmas', flakes: 1 },
    mist: { top: '#b4bec4', hor: '#c2cace', sun: '#ffffff', si: 0.9, pos: [-10, 26, 10], hs: '#dde5e8', hg: '#8f9590', hi: 1.7, ex: 0.92, land: '#8b9a7f', walk: '#a9aca6', fog: [7, 27] },
    desert: { top: '#3c8fd4', hor: '#ffe2b4', sun: '#ffe9c2', si: 3.8, pos: [-18, 20, 12], hs: '#e8e2d2', hg: '#b08a58', hi: 1.05, ex: 0.92, land: '#d3a86c', walk: '#cda168', fog: [70, 230], tree: 'cactus' },
    night: { top: '#050a1c', hor: '#23305c', sun: '#9db8ff', si: 0.85, pos: [12, 22, 10], hs: '#5a73b8', hg: '#2f2a35', hi: 0.8, ex: 1.12, land: '#2c3440', walk: '#5b5660', fog: [40, 150], lamps: 1, night: 1.3, dark: 1 },
  };
  const sky = new T.Mesh(new T.SphereGeometry(380, 24, 16), new T.MeshBasicMaterial({ side: T.BackSide, fog: false, toneMapped: false, depthWrite: false })); scene.add(sky);
  const skyTex = {}, envs = {}, pmrem = new T.PMREMGenerator(renderer);
  function setTheme(k) {
    const t = THEME[k];
    skyTex[k] ||= canvas(4, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, t.top); g.addColorStop(0.32, t.top); g.addColorStop(0.5, t.hor); g.addColorStop(1, t.hor); x.fillStyle = g; x.fillRect(0, 0, w, h); });
    sky.material.map = skyTex[k]; sky.material.needsUpdate = true;
    if (!envs[k]) {
      const s = new T.Scene(); s.add(new T.Mesh(new T.SphereGeometry(50, 24, 16), new T.MeshBasicMaterial({ side: T.BackSide, map: skyTex[k] })));
      const g = new T.Mesh(new T.CircleGeometry(50, 24).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: t.walk })); g.position.y = -2; g.material.color.multiplyScalar(t.dark ? 0.35 : 0.6); s.add(g);
      const l = new T.Mesh(new T.SphereGeometry(4), new T.MeshBasicMaterial({ color: new T.Color(t.sun).multiplyScalar(t.dark ? 3 : 14) })); l.position.fromArray(t.pos).normalize().multiplyScalar(38); s.add(l);
      if (k === 'garage') for (let i = -2; i < 3; i++) { const b = new T.Mesh(new T.BoxGeometry(26, 0.3, 1.2), new T.MeshBasicMaterial({ color: new T.Color('#fff').multiplyScalar(6) })); b.position.set(0, 12, i * 8); s.add(b); }
      envs[k] = pmrem.fromScene(s, 0.02).texture;
    }
    scene.environment = envs[k]; scene.fog = new T.Fog(t.hor, ...t.fog); renderer.toneMappingExposure = t.ex;
    sun.color.set(t.sun); sun.intensity = t.si; hemi.color.set(t.hs); hemi.groundColor.set(t.hg); hemi.intensity = t.hi;
    head.forEach((h) => (h.intensity = t.dark ? 60 : 0)); head.forEach((h) => (h.visible = !!t.dark)); return t;
  }

  /* ---------- Spieler ---------- */
  const me = MODELS.player(); scene.add(me.root);
  const head = [-0.6, 0.6].map((z) => { const s = new T.SpotLight('#fff0cf', 0, 24, 0.5, 0.6, 1.6); s.position.set(1.9, 0.62, z); s.target.position.set(9, 0, z * 1.4); me.root.add(s, s.target); return s; });
  const flat = (c, o) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const sensors = [[2.32, 0, 0.14, 1.6], [-2.32, 0, 0.14, 1.6], [0, -1.2, 3.2, 0.14], [0, 1.2, 3.2, 0.14]].map(([x, z, l, w]) => { const m = new T.Mesh(QUAD, flat('#ffd23f', 0)); m.position.set(x, 0.05, z); m.scale.set(l, 1, w); me.root.add(m); return m; });
  const SEG = 26, guide = new T.Mesh(new T.BufferGeometry(), flat('#ffd23f', 0.75));
  { const idx = []; for (let r = 0; r < 2; r++) for (let i = 0; i < SEG - 1; i++) { const a = r * SEG * 2 + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } guide.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(SEG * 12), 3)); guide.geometry.setIndex(idx); guide.frustumCulled = false; scene.add(guide); }
  function drawGuide(back) {
    const p = guide.geometry.attributes.position, d = back ? -1 : 1, c = { ...car };
    for (let i = 0; i < SEG; i++) {
      const co = Math.cos(c.a), si = Math.sin(c.a), X = d * (CAR.l / 2 + 0.05);
      for (let r = 0; r < 2; r++) for (let e = 0; e < 2; e++) { const Z = (r ? 1 : -1) * (CAR.w / 2 - e * 0.07); p.setXYZ(r * SEG * 2 + i * 2 + e, c.x + X * co - Z * si, 0.035, c.z + X * si + Z * co); }
      SIM.move(c, d * 0.17);
    }
    p.needsUpdate = true;
  }

  /* ---------- Welt je Level ---------- */
  let big = false, flakes = null, world = null, L = null, li = 0, occ = [], movers = [], bayM = null, theme = null;
  const owned = new Set([QUAD]);
  function clearWorld() { if (!world) return; scene.remove(world); world.traverse((o) => { if (o.geometry && !owned.has(o.geometry)) o.geometry.dispose(); }); world = null; }
  function buildWorld(i) {
    clearWorld(); L = LEVELS[i]; li = i; occ = []; movers = []; flakes = null; world = new T.Group(); scene.add(world);
    const t = (theme = setTheme(L.theme)), A = L.area, cx = (A[0] + A[2]) / 2, cz = (A[1] + A[3]) / 2, street = L.ground === 'street';
    sun.position.set(cx + t.pos[0], t.pos[1], cz + t.pos[2]); sun.target.position.set(cx, 0, cz);
    big = Math.max(A[2] - A[0], A[3] - A[1]) > 36; const R = big ? 25 : Math.max(A[2] - A[0], A[3] - A[1]) / 2 + 9, sc = sun.shadow.camera; sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 1; sc.far = 80; sc.updateProjectionMatrix();
    const slab = (x0, z0, x1, z1, y, kind) => {
      const g = new T.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-PI / 2), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * (x1 - x0) / 7, uv.getY(k) * (z1 - z0) / 7);
      const m = new T.Mesh(g, kind[0] === '#' ? new T.MeshStandardMaterial({ color: kind, roughness: 1 }) : new T.MeshStandardMaterial({ map: ground(kind), roughness: kind === 'garage' ? 0.55 : 0.93, envMapIntensity: 0.5 }));
      m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = true; world.add(m); return m;
    };
    slab(-200, -200, 200, 200, -0.06, t.land);
    if (street) { slab(-90, -40, 90, 40, -0.03, t.walk); slab(-90, L.side ? -4.35 : A[1], 90, 4.35, 0, 'street'); if (L.side) slab(L.side[0], -60, L.side[1], -4.3, 0, 'street'); }
    else if (L.ground === 'garage') slab(A[0] - 34, A[1] - 32, A[2] + 34, A[3] + 32, 0, 'garage');
    else { slab(A[0] - 7, A[1] - 7, A[2] + 7, A[3] + 7, -0.03, t.walk); slab(A[0] - 0.3, A[1] - 0.3, A[2] + 0.3, A[3] + 0.3, 0, L.ground); if (L.ground === 'dock') L.theme === 'harbor' && slab(A[0] - 32, A[1] - 24, A[2] + 32, A[3] + 30, -0.02, 'dock'); }

    // Hindernisse und Markierungen
    const B = new Batch(), cells = {}, cell = (o) => (cells[Math.floor(o.x / 15) + ',' + Math.floor(o.z / 15)] ||= new Batch()); // Kacheln, damit nur Sichtbares gezeichnet wird
    for (const o of L.ob) {
      if (MODELS.TALL.has(o.t)) { const b = new Batch(); b.at(o.x, 0, o.z, -o.a); prop(b, { ...o, lit: !!t.lamps }); addOcc(b.build(), o, 0, o.t === 'container' ? 2.6 * o.n : MODELS.HEIGHT[o.t]); }
      else { const b = cell(o); b.at(o.x, 0, o.z, -o.a); prop(b, o); }
    }
    for (const l of L.lines) { B.at(l.x, 0.012, l.z, -l.a); B.add(QUAD, 'mark', l.c, 0, 0, 0, 0, 0, 0, l.l, 1, l.w); }
    if (street) { // Bäume und Laternen an der Straße
      for (let x = -50; x <= 50; x += 11) for (const z of [L.side ? -6.6 : A[1] - 2.3, 6.9]) if (!(L.side && z < 0 && x > L.side[0] - 3 && x < L.side[1] + 3)) putTree(x + 3, z, 1, x + z);
    }
    B.at(0, 0, 0); world.add(B.build()); for (const k in cells) world.add(cells[k].build());
    surroundings(t, A, cx, cz, street);

    // Bewegliche Hindernisse
    for (const m of L.movers) {
      if (m.t === 'boom') { movers.push(boom(m)); continue; }
      const b = new Batch(); prop(b, { ...m, lit: !!t.lamps }); const g = b.build(); world.add(g);
      const len = Math.hypot(m.path[1][0] - m.path[0][0], m.path[1][1] - m.path[0][1]);
      movers.push({ ...m, g, len, s: m.at || 0, dir: 1, vel: 0, rest: 0, stuck: 0, mover: true, a: m.a, x: 0, z: 0 });
    }
    placeMovers(0);

    // Ziel-Lücke
    const b = L.bay, G = new T.Group(); G.position.set(b.x, 0, b.z); G.rotation.y = -b.a;
    const fill = new T.Mesh(QUAD, flat('#1f7be0', 0.45)); fill.scale.set(b.l - 0.1, 1, b.w - 0.12); fill.position.y = 0.02; G.add(fill);
    const edge = flat('#ffffff', 0.95), bar = (x, z, l, w) => { const m = new T.Mesh(QUAD, edge); m.position.set(x, 0.026, z); m.scale.set(l, 1, w); G.add(m); };
    for (const s of [-1, 1]) { bar(0, s * (b.w / 2 - 0.05), b.l, 0.09); bar(s * (b.l / 2 - 0.05), 0, 0.09, b.w); }
    const decal = new T.Mesh(QUAD, new T.MeshBasicMaterial({ map: b.dir ? arrowTex() : pTex(), transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    decal.rotation.y = -PI / 2; decal.scale.set(b.w * 0.8, 1, b.w * 1.6); decal.position.y = 0.03; G.add(decal);
    const pin = new T.Sprite(new T.SpriteMaterial({ map: signTex(), transparent: true, toneMapped: false, fog: false, depthTest: false })); pin.scale.set(1.05, 1.4, 1); pin.position.y = 3.2; pin.renderOrder = 5; G.add(pin);
    world.add(G); bayM = { fill, edge, pin };
    scene.updateMatrixWorld(true); sun.shadow.needsUpdate = true;
  }
  function boom(m) {
    const g = new T.Group(), P = new Batch(), arm = new Batch(), n = Math.round(m.l / 0.55), e = m.l / 2;
    P.box('matte', '#4a4f55', 0.3, 1.05, 0.34, -e - 0.02, 0.53, 0); P.box('matte', '#f0a818', 0.32, 0.18, 0.36, -e - 0.02, 1.0, 0);
    for (let i = 0; i < n; i++) arm.box('matte', i % 2 ? '#f6f6f2' : '#d8232a', m.l / n, 0.13, 0.07, (i + 0.5) * (m.l / n), 0, 0); arm.add(new T.SphereGeometry(1, 8, 6), 'glow', '#ff3b2e', m.l * 0.5, 0.12, 0, 0, 0, 0, 0.07, 0.07, 0.07);
    const A = arm.build(); A.position.set(-e, 0.95, 0); g.add(P.build(), A); g.position.set(m.x, 0, m.z); g.rotation.y = -m.a; world.add(g);
    return { ...m, g, arm: A, s: 0, phase: 'open', clk: m.at, mover: true, solid: false, stuck: 0 };
  }
  function stepBoom(m, dt) {
    const near = dt && SIM.hit({ x: m.x, z: m.z, a: m.a, l: m.l, w: 5.4 }, me2()); m.clk += dt;
    if (m.phase === 'open') { if (m.clk > m.open && !near) m.phase = 'closing'; }
    else if (m.phase === 'closing') { if (near && m.s < 0.4) m.phase = 'opening'; else { m.s += dt / 1.1; if (m.s >= 1) { m.s = 1; m.phase = 'shut'; m.clk = 0; } } }
    else if (m.phase === 'shut') { if (m.clk > m.shut) m.phase = 'opening'; }
    else { m.s -= dt / 0.9; if (m.s <= 0) { m.s = 0; m.phase = 'open'; m.clk = 0; } }
    m.solid = m.s > 0.4; m.arm.rotation.z = (1 - m.s) * 1.4;
  }
  function addOcc(g, o, lo, hi) { if (!g.parent) { world.add(g); } const parts = []; g.traverse((m) => m.isMesh && m.material !== MODELS.CLOUD && parts.push([m, m.material])); occ.push({ parts, box: { x: o.x, z: o.z, a: o.a, l: o.l + 0.1, w: o.w + 0.1 }, lo, hi: hi + 0.1, on: false }); }
  function putTree(x, z, s, i) { const g = tree(s * (0.9 + 0.2 * Math.abs(Math.sin(i * 1.7))), Math.abs(Math.round(i)), theme.tree); g.position.set(x, 0, z); g.rotation.y = i; world.add(g); addOcc(g, { x, z, a: 0, l: 2.6, w: 2.6 }, 1.7, 4.9); }
  function putHouse(x, z, l, d, f, i, ry, night, sign) { const g = building(x, z, l, d, f, i, ry, night, sign); world.add(g); addOcc(g, { x, z, a: -ry, l, w: d }, 0, f * 3 + 2.6); }
  function surroundings(t, A, cx, cz, street) {
    let n = 1; const r = () => ((n = (n * 48271 + li * 7919 + 13) % 2147483647) / 2147483647), nt = t.night || 0;
    if (L.theme === 'garage') {
      const B = new Batch();
      const x0 = A[0] - 26, x1 = A[2] + 26, z0 = A[1] - 26, z1 = A[3] + 28;
      for (let x = x0; x <= x1; x += 10) for (let z = z0; z <= z1; z += 9) if (x < A[0] - 1 || x > A[2] + 1 || z < A[1] - 1 || z > A[3] + 1) { B.at(x, 0, z); prop(B, { t: 'pillar', l: 0.6, w: 0.6 }); }
      for (let x = x0; x <= x1; x += 12) for (let z = z0; z <= z1; z += 9) { B.at(x, 0, z); B.box('glow', '#f4f9ff', 4.4, 0.08, 0.28, 0, 8.4, 0); B.box('matte', '#3a4047', 4.6, 0.12, 0.44, 0, 8.52, 0); }
      for (const s of [-1, 1]) for (let i = 0; i * 6 < x1 - x0 - 6; i++) if (r() < 0.75) { B.at(x0 + 3 + i * 6, 0, s < 0 ? A[1] - 9 : A[3] + 9.4, PI / 2); prop(B, { t: 'car', k: 'hsuv'[Math.floor(r() * 4)], c: ['#8d99a6', '#2f6db5', '#e9ecef', '#5b4a8a'][i % 4] }); }
      world.add(B.build()); return;
    }
    if (t.flakes) { const p = []; for (let i = 0; i < 700; i++) p.push((r() - 0.5) * 44, r() * 16, (r() - 0.5) * 44); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); flakes = new T.Points(g, new T.PointsMaterial({ color: '#ffffff', size: 0.09, transparent: true, opacity: 0.9, depthWrite: false })); flakes.frustumCulled = false; world.add(flakes); }
    if (L.theme === 'desert') { // Tafelberge und Kakteen
      const B = new Batch(), g = new T.CylinderGeometry(0.72, 1, 1, 9); for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283, d = 62 + r() * 46, h = 9 + r() * 20, w = 9 + r() * 13; B.at(cx + Math.cos(a) * d, 0, cz + Math.sin(a) * d, r() * 3); B.add(g, 'matte', '#c07d4c', 0, h / 2, 0, 0, 0, 0, w, h, w * 0.8); B.add(g, 'matte', '#a9643b', 0, h * 0.28, 0, 0, 0, 0, w * 1.12, h * 0.56, w * 0.9); } world.add(B.build());
      for (let k = 0; k < 22; k++) { const s = k % 4, f = r(); putTree(s < 2 ? A[0] + f * (A[2] - A[0]) : s === 2 ? A[0] - 3.5 - r() * 9 : A[2] + 3.5 + r() * 9, s < 2 ? (s ? A[1] - 3.5 - r() * 9 : A[3] + 3.5 + r() * 9) : A[1] + f * (A[3] - A[1]), 1, k); }
      clouds(3); return;
    }
    if (L.theme === 'harbor') {
      const sea = new T.Mesh(new T.PlaneGeometry(400, 160).rotateX(-PI / 2), new T.MeshStandardMaterial({ color: '#2f7286', roughness: 0.16, metalness: 0.3 })); sea.position.set(0, -0.01, A[1] - 104); world.add(sea);
      const B = new Batch(), C = ['#c4472f', '#2a6f97', '#d99a2b', '#3d7a5a', '#8b3f5c', '#5d6b78'];
      for (let s = 0; s < 14; s++) { const side = s % 2 ? 1 : -1; for (let y = 0; y < 1 + Math.floor(r() * 4); y++) B.box('matte', C[Math.floor(r() * 6)], 2.4, 2.5, 6, cx + side * ((A[2] - A[0]) / 2 + 11 + (s % 3) * 3.4), 1.28 + y * 2.58, A[1] - 10 + Math.floor(s / 2) * 7); }
      for (const x of [-26, 8, 38]) { // Portalkräne
        B.at(x, 0, A[1] - 20); const c = '#d4502e';
        for (const a of [-5, 5]) for (const z of [-4, 4]) B.box('matte', c, 0.9, 22, 0.9, a, 11, z);
        for (const z of [-4, 4]) B.box('matte', c, 11, 1, 0.9, 0, 9, z); for (const a of [-5, 5]) B.box('matte', c, 0.9, 1.2, 40, a * 0.4, 22, -8); B.box('matte', '#f2f2ee', 3, 2.4, 3.4, 0, 20, 2); for (const a of [-2, 2]) B.box('matte', c, 0.5, 12, 0.5, a, 28, 3); B.box('matte', c, 0.3, 0.3, 26, 0, 28, -9, 0, 0, -0.42);
      }
      B.at(-4, 0, A[1] - 52); B.box('matte', '#24394d', 92, 7, 15, 0, 3, 0); B.box('matte', '#b3392b', 92.200, 1.6, 15.200, 0, 0.4, 0); B.box('matte', '#f1f1ec', 9, 15, 13, 36, 13, 0);
      for (let x = -42; x < 28; x += 6.4) for (let y = 0; y < 2 + Math.floor(r() * 4); y++) B.box('matte', C[Math.floor(r() * 6)], 6, 2.5, 13, x, 7.8 + y * 2.55, 0);
      world.add(B.build()); clouds(4); return;
    }
    const far = L.ground === 'dirt' ? 17 : 13;
    const line = (from, to, place, skip) => { let p = from, k = 0; while (p < to) { const l = 9 + Math.floor(r() * 3) * 2.5, d = 9 + r() * 3, f = 2 + Math.floor(r() * 3); if (!(skip && skip(p, p + l))) place(p + l / 2, l, d, f, Math.floor(r() * 6), k++); p += l + (r() < 0.35 ? 4 : 0.6); } };
    if (street) {
      const zn = L.side ? -9 : A[1] - 4.8, gap = L.side ? (a, b) => b > L.side[0] - 2.2 && a < L.side[1] + 2.2 : null;
      const place = (p, l, d, f, i, k) => putHouse(p, zn - d / 2, l, d, f, i, 0, nt, ['BÄCKEREI', '', 'CAFÉ MARTHA', '', 'BLUMEN'][k % 5]);
      if (gap) { line(-56, L.side[0] - 15, place); putHouse(L.side[0] - 8.4, zn - 5, 11.5, 10, 3, 1, 0, nt, 'BÄCKEREI'); putHouse(L.side[1] + 8.4, zn - 5, 11.5, 10, 4, 5, 0, nt, 'CAFÉ MARTHA'); line(L.side[1] + 16, 56, place); }
      else line(-56, 56, place);
      line(-56, 56, (p, l, d, f, i, k) => putHouse(p, 9.6 + d / 2, l, d, f, i, PI, nt, ['', 'APOTHEKE', '', 'BUCHLADEN'][k % 4]));
    } else {
      line(A[0] - 26, A[2] + 26, (p, l, d, f, i) => { if (L.sign && Math.abs(p - cx) < 17) return; putHouse(p, A[1] - far - d / 2, l, d, f, i, 0, nt); });
      if (L.sign) putHouse(cx, A[1] - far - 6, 30, 11, 2, 2, 0, nt, L.sign);
      line(A[0] - 26, A[2] + 26, (p, l, d, f, i) => putHouse(p, A[3] + far + 3 + d / 2, l, d, f, i, PI, nt));
      line(A[1] - 8, A[3] + 10, (p, l, d, f, i) => putHouse(A[0] - far - 2 - d / 2, p, l, d, f, i, PI / 2, nt));
      line(A[1] - 8, A[3] + 10, (p, l, d, f, i) => putHouse(A[2] + far + 2 + d / 2, p, l, d, f, i, -PI / 2, nt));
      for (let x = A[0] + 2; x < A[2]; x += 6.5) { if (!L.sign || Math.abs(x + 1 - cx) > 7.5) putTree(x + r() * 2, A[1] - 3.4, 1, x); if (L.theme !== 'night') putTree(x + r() * 2, A[3] + 3.6, 0.95, x + 3); }
      for (let z = A[1] + 3; z < A[3]; z += 7) { putTree(A[0] - 3.6, z, 1, z); putTree(A[2] + 3.6, z + 1, 1, z + 5); }
      if (L.crane) { const B = new Batch(), y = '#f0a818'; B.at(A[2] + 7, 0, A[1] - 6); for (let h = 0; h < 24; h += 2) { for (const x of [-0.8, 0.8]) for (const z of [-0.8, 0.8]) B.box('matte', y, 0.16, 2, 0.16, x, h + 1, z); B.box('matte', y, 2.2, 0.1, 0.1, 0, h + 1, 0.8, 0, 0.8); B.box('matte', y, 0.1, 0.1, 2.2, 0.8, h + 1, 0, 0, 0, 0.8); } B.box('matte', y, 34, 0.9, 0.9, -8, 24.4, 0); B.box('matte', '#8d8f91', 3, 2, 1.6, 7, 23.4, 0); B.box('matte', '#ffffff', 1.8, 2, 1.8, 0, 23.2, 1.6); world.add(B.build()); }
    }
    if (t.lamps) {
      const spots = L.length ? [[A[0] - 0.9, cz, 0], [A[2] + 0.9, cz, PI], [cx, A[1] - 0.9, PI / 2], [cx, A[3] + 0.9, -PI / 2]] : street ? [[-15, 6, -PI / 2], [1.5, 6, -PI / 2], [15, 6, -PI / 2]] : [[A[0] + 0.4, 2.5, 0], [A[2] - 0.4, 0.5, PI], [A[0] + 0.4, 9.2, 0]];
      for (const [x, z, ry] of spots) { const g = lampPost(true); g.position.set(x, 0, z); g.rotation.y = -ry; world.add(g); const p = new T.PointLight('#ffc27a', t.dark ? 55 : 30, L.length ? 24 : 17, 1.7); p.position.set(x + Math.cos(ry) * 1.4, 4.7, z + Math.sin(ry) * 1.4); world.add(p); }
    }
    if (t.dark && !t.flakes) { const g = new T.BufferGeometry(), p = []; for (let i = 0; i < 350; i++) { const a = r() * 7, e = 0.12 + r() * 1.3; p.push(300 * Math.cos(a) * Math.cos(e), 300 * Math.sin(e), 300 * Math.sin(a) * Math.cos(e)); } g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); world.add(new T.Points(g, new T.PointsMaterial({ color: '#cfdcff', size: 1.6, sizeAttenuation: false, fog: false }))); }
    else if (!t.dark && L.theme !== 'mist') clouds(6);
  }
  function clouds(n) { MODELS.CLOUD.color.set(L.theme === 'sunset' ? '#ffc7a8' : '#ffffff'); for (let i = 0; i < n; i++) { const g = cloud(), a = (i / n) * 6.28 + li; g.position.set(Math.cos(a) * 130, 42 + (i % 3) * 13, Math.sin(a) * 130); g.scale.setScalar(2.6 + (i % 2)); g.rotation.y = a; world.add(g); } }
  const memo = {}, tex = (k, w, h, f) => (memo[k] ||= canvas(w, h, f));
  const pText = (x, X, Y, s) => { x.font = `700 ${s}px "Barlow Semi Condensed","Arial Narrow",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('P', X, Y); };
  const pTex = () => tex('p', 256, 512, (x) => { x.fillStyle = '#fff'; pText(x, 128, 270, 330); });
  const arrowTex = () => tex('a', 256, 512, (x) => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(128, 30); x.lineTo(226, 170); x.lineTo(162, 170); x.lineTo(162, 280); x.lineTo(94, 280); x.lineTo(94, 170); x.lineTo(30, 170); x.fill(); pText(x, 128, 405, 190); });
  const signTex = () => tex('s', 192, 256, (x) => { x.fillStyle = '#fff'; x.beginPath(); x.roundRect(4, 4, 184, 184, 26); x.fill(); x.fillStyle = '#0b57a4'; x.beginPath(); x.roundRect(13, 13, 166, 166, 19); x.fill(); x.fillStyle = '#fff'; pText(x, 96, 104, 150); x.beginPath(); x.moveTo(62, 200); x.lineTo(130, 200); x.lineTo(96, 248); x.fill(); });

  /* ---------- Bewegliche Hindernisse ---------- */
  const me2 = () => ({ x: car.x, z: car.z, a: car.a, l: CAR.l, w: CAR.w });
  function placeMovers(dt) {
    for (const m of movers) {
      if (m.t === 'boom') { stepBoom(m, dt); continue; }
      const go = m.a + (m.dir < 0 ? PI : 0), reach = 1.6 + m.v * 0.95;
      const zone = { a: m.a, w: m.w + 0.5, l: m.l / 2 + reach, x: m.x + Math.cos(go) * (m.l / 2 + reach) / 2, z: m.z + Math.sin(go) * (m.l / 2 + reach) / 2 };
      const blocked = dt && (SIM.hit(zone, me2()) || movers.some((q) => q !== m && q.t !== 'boom' && SIM.hit(zone, q)));
      m.stuck = blocked ? m.stuck + dt : 0;
      if (m.stuck > 1.4 && m.stuck - dt <= 1.4 && state === 'play') snd.honk(m.t === 'car');
      if (m.pop && m.dir > 0 && m.stuck > 1.2) { m.dir = -1; m.stuck = 0; m.vel = 0; } // macht Platz, statt die Gasse zu blockieren
      if (m.rest > 0) m.rest -= dt;
      else {
        m.vel = SIM.toward(m.vel, blocked ? 0 : m.v, (blocked ? 9 : 3) * dt); m.s += m.vel * m.dir * dt;
        if (m.s >= m.len || m.s <= 0 && m.dir < 0) { if (m.loop) m.s = 0; else { m.s = clamp(m.s, 0, m.len); m.dir *= -1; } m.vel = 0; m.rest = m.pop && m.dir < 0 ? 1.4 : m.wait; }
      }
      const k = m.s / m.len, [p, q] = m.path; m.x = p[0] + (q[0] - p[0]) * k; m.z = p[1] + (q[1] - p[1]) * k; m.g.position.set(m.x, 0, m.z); m.g.rotation.y = -m.a;
    }
  }

  /* ---------- Klang ---------- */
  const snd = (() => {
    let ac, out, eng, eg, lp;
    const init = () => {
      if (ac) { ac.resume(); return; }
      try { ac = new (self.AudioContext || self.webkitAudioContext)(); } catch { return; }
      out = ac.createGain(); out.gain.value = save.mute ? 0 : 0.5; out.connect(ac.destination);
      lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; eg = ac.createGain(); eg.gain.value = 0; lp.connect(eg).connect(out);
      eng = [1, 0.502].map((k) => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.connect(lp); o.start(); o.k = k; return o; });
    };
    const tone = (f, d, v = 0.2, type = 'sine', at = 0) => { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.05); };
    return {
      init, tone,
      mute(m) { if (out) out.gain.value = m ? 0 : 0.5; },
      engine(v, gas, on) { if (!ac) return; const t = ac.currentTime, f = 46 + Math.abs(v) * 15 + Math.abs(gas) * 12; for (const o of eng) o.frequency.setTargetAtTime(f * o.k, t, 0.08); lp.frequency.setTargetAtTime(210 + Math.abs(v) * 60 + Math.abs(gas) * 170, t, 0.1); eg.gain.setTargetAtTime(on ? 0.16 + Math.abs(gas) * 0.08 : 0, t, 0.1); },
      crash() { if (!ac) return; const n = ac.sampleRate * 0.5, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'lowpass'; f.frequency.value = 1500; g.gain.value = 0.8; s.connect(f).connect(g).connect(out); s.start(); tone(68, 0.35, 0.6, 'triangle'); },
      win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.45, 0.22, 'triangle', i * 0.11)); }, lose() { [392, 330, 262].forEach((f, i) => tone(f, 0.5, 0.22, 'triangle', i * 0.18)); },
      honk(c) { tone(c ? 392 : 880, 0.35, 0.14, 'square'); tone(c ? 494 : 880, 0.35, 0.12, 'square'); },
    };
  })();

  /* ---------- Teilchen: Funken und Konfetti ---------- */
  const bits = [], bitG = new T.BoxGeometry(1, 1, 1);
  function burst(x, y, z, n, colors, up, size, life) { for (let i = 0; i < n; i++) { const m = new T.Mesh(bitG, new T.MeshBasicMaterial({ color: colors[i % colors.length], toneMapped: false })); const a = Math.random() * 6.28, s = 0.6 + Math.random() * 2.6; m.position.set(x, y, z); m.scale.set(size, size * 0.3, size * 0.6); scene.add(m); bits.push({ m, v: [Math.cos(a) * s, up * (0.5 + Math.random()), Math.sin(a) * s], t: life * (0.6 + Math.random() * 0.6), w: Math.random() * 9 }); } }
  function stepBits(dt) { for (let i = bits.length; i--;) { const b = bits[i]; b.t -= dt; b.v[1] -= 6 * dt; if (b.m.position.y < 0.03) { b.v = [0, 0, 0]; b.m.position.y = 0.03; } b.m.position.x += b.v[0] * dt; b.m.position.y += b.v[1] * dt; b.m.position.z += b.v[2] * dt; b.m.rotation.x += b.w * dt; b.m.rotation.y += b.w * dt; if (b.t <= 0) { scene.remove(b.m); b.m.material.dispose(); bits.splice(i, 1); } } }
  const alarm = new T.LineSegments(new T.EdgesGeometry(bitG), new T.LineBasicMaterial({ color: '#ff2a2a', toneMapped: false, depthTest: false })); alarm.visible = false; alarm.renderOrder = 9; scene.add(alarm);

  /* ---------- Ablauf ---------- */
  let state = 'load', lives = 3, time = 0, hold = 0, wait = 0, moved = false, prevV = 0, shake = 0, near = 9, beep = 0, gearBack = false;
  const car = { x: 0, z: 0, a: 0, v: 0, s: 0 };
  const NAMES = { car: 'geparktes Auto', wall: 'Mauer', hedge: 'Hecke', cone: 'Leitkegel', barrier: 'Absperrung', pillar: 'Pfeiler', container: 'Container', kerb: 'Bordstein', bollard: 'Poller', bin: 'Mülltonne', planter: 'Blumenkübel', trolley: 'Einkaufswagen', pallet: 'Ziegelpalette', forklift: 'Gabelstapler', garage: 'Garage', stall: 'Marktstand', bale: 'Strohballen', crate: 'Holzkiste', snow: 'Schneehaufen', rock: 'Felsen', boom: 'Schranke' };
  const setState = (s) => { state = s; body.dataset.state = s; };
  const HEART = 'M12 20.500C5 15.300 3 12 3 8.700 3 6 5 4.200 7.400 4.200c1.900 0 3.500 1 4.600 2.900 1.100-1.900 2.700-2.900 4.600-2.900C19 4.200 21 6 21 8.700c0 3.300-2 6.600-9 11.800z', STAR = 'M12 2.500l2.900 6.200 6.700.800-5 4.600 1.300 6.700L12 17.500l-5.900 3.300 1.300-6.700-5-4.600 6.700-.800z';
  const stars = (n) => `<span class="stars" role="img" aria-label="${n} von 3 Sternen">${[0, 1, 2].map((i) => `<svg viewBox="0 0 24 24" class="${i < n ? 'y' : ''}"><path d="${STAR}"/></svg>`).join('')}</span>`;
  const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const showLives = () => { $('lives').innerHTML = [0, 1, 2].map((i) => `<svg viewBox="0 0 24 24" class="${i < lives ? '' : 'x'}"><path d="${HEART}"/></svg>`).join(''); $('lives').setAttribute('aria-label', lives + ' Leben'); };
  let toastT = 0; const toast = (m, k = '', s = 3) => { $('toast').textContent = m; $('toast').className = 'show ' + k; toastT = s; };
  function spawn() {
    Object.assign(car, L.start, { v: 0, s: 0 }); hold = 0; gearBack = false; alarm.visible = false; moved = false; camYaw = car.a; orbit = 0; tiltO = 0; camSnap = true; bayColor(0); $('toast').className = '';
    if (movers.some((m) => SIM.hit(m, { ...me2(), l: 8, w: 4 }))) movers.forEach((m) => m.t !== 'boom' && (m.s = m.at || 0));
  }
  function startLevel(i, keep) { if (!world || li !== i || L !== LEVELS[i]) buildWorld(i); lives = keep || 3; time = 0; $('num').textContent = i + 1; $('lvname').textContent = L.name; showLives(); spawn(); setState('play'); clearView(); toast(L.hint, '', 7); document.activeElement?.blur?.(); }
  function crash(o, p) {
    lives--; showLives(); setState('crash'); wait = 1.5; shake = calm ? 0 : 0.35; car.v = 0; snd.crash(); snd.engine(0, 0, false);
    const c = Math.cos(car.a), s = Math.sin(car.a); burst(car.x + p.x * c - p.z * s, 0.6, car.z + p.x * s + p.z * c, 16, ['#ffd23f', '#ff7a1a', '#ffffff'], 2.4, 0.07, 0.8);
    const h = { container: 2.6 * (o.n || 1), wall: 2, pillar: 2.6, car: 1.5, hedge: 1, kerb: 0.2, forklift: 2, garage: 2.5, stall: 2.6, bale: 1.4, crate: 1.4 }[o.t] || 1; alarm.position.set(o.x, h / 2, o.z); alarm.rotation.y = -o.a; alarm.scale.set(o.l + 0.06, h, o.w + 0.06); alarm.visible = true;
    toast(`Berührt: ${o.mover && o.t === 'car' ? 'fahrendes Auto' : NAMES[o.t]}. ${lives ? `Noch ${lives} Leben` : 'Kein Leben mehr'}`, 'bad', 1.6);
  }
  function win() {
    setState('win'); snd.win(); snd.engine(0, 0, false); const b = save.best[li], t = Math.round(time * 10) / 10, rec = b && t < b.t;
    save.best[li] = { s: Math.max(lives, b ? b.s : 0), t: b ? Math.min(b.t, t) : t }; save.open = Math.max(save.open, Math.min(LEVELS.length, li + 2)); store();
    if (!calm) burst(car.x, 1.6, car.z, 70, ['#d3202a', '#ffd23f', '#ffffff', '#1f7be0', '#25a55f'], 4.6, 0.14, 2.4);
    const last = li === LEVELS.length - 1, all = Object.keys(save.best).length === LEVELS.length, sum = Object.values(save.best).reduce((a, q) => a + q.s, 0);
    card(last && all ? 'Alle Level geschafft' : 'Eingeparkt', stars(lives), `${clock(time)} Minuten, ${lives === 3 ? 'ohne einen Kratzer' : lives === 1 ? 'mit dem letzten Leben' : 'noch 2 Leben übrig'}.${rec ? ' Neue Bestzeit.' : ''}${last && all ? ` Du hast ${sum} von ${LEVELS.length * 3} Sternen.` : ''}`,
      last ? [['Zur Levelauswahl', menu], ['Nochmal fahren', () => startLevel(li)]] : [['Weiter zu Level ' + (li + 2), () => startLevel(li + 1)], ['Nochmal fahren', () => startLevel(li)], ['Levelauswahl', menu]]);
  }
  function fail() { setState('fail'); snd.lose(); card('Leben aufgebraucht', '', `Level ${li + 1} beginnt von vorn, wieder mit drei Leben.`, [['Neuer Versuch', () => startLevel(li)], ['Levelauswahl', menu]]); }
  function pause() { if (state === 'play') { setState('pause'); snd.engine(0, 0, false); card('Pause', '', L.hint, [['Weiterfahren', resume], ['Level neu starten', () => startLevel(li)], ['Levelauswahl', menu]]); } else if (state === 'pause') resume(); }
  function resume() { setState('play'); document.activeElement?.blur?.(); }
  function card(t, s, p, btns) { $('ctitle').textContent = t; $('cstars').innerHTML = s; $('ctext').textContent = p; $('cbtn').replaceChildren(...btns.map(([l, f], i) => { const b = document.createElement('button'); b.textContent = l; if (!i) b.className = 'big'; b.onclick = () => { snd.init(); f(); }; return b; })); $('cbtn').firstChild.focus({ preventScroll: true }); }
  function menu() {
    const next = Math.min(save.open, LEVELS.length) - 1; buildWorld(next); spawn(); setState('menu'); snd.engine(0, 0, false);
    $('play').disabled = false; $('play').textContent = Object.keys(save.best).length ? `Weiter mit Level ${next + 1}` : 'Losfahren'; $('play').onclick = () => { snd.init(); startLevel(next); };
    chapter(Math.floor(next / 10));
    $('unlock').hidden = save.open >= LEVELS.length;
  }
  function chapter(c) {
    $('tabs').innerHTML = [0, 1, 2, 3].map((k) => `<button data-c="${k}" aria-pressed="${k === c}">${k * 10 + 1}–${k * 10 + 10}</button>`).join('');
    $('levels').innerHTML = LEVELS.map((l, i) => { if (Math.floor(i / 10) !== c) return ''; const b = save.best[i]; return `<button data-i="${i}" class="${b ? 'done' : ''}" ${i < save.open ? '' : 'disabled aria-label="Level ' + (i + 1) + ', gesperrt"'}><b>${i + 1}</b><span>${l.name}</span><small>${b ? stars(b.s) : ''}</small></button>`; }).join('');
  }
  $('tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) { chapter(+b.dataset.c); $('tabs').children[+b.dataset.c].focus(); } };
  $('levels').onclick = (e) => { const b = e.target.closest('button'); if (b && !b.disabled) { snd.init(); startLevel(+b.dataset.i); } };
  $('unlock').onclick = () => { save.open = LEVELS.length; store();menu();};

  /* ---------- Eingabe ---------- */
  const keys = new Set(), touch = { steer: 0, gas: 0, rev: 0 }, USE = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
  addEventListener('keydown', (e) => {
    if (state === 'menu' || state === 'load') return;
    if (USE.includes(e.code) && (state === 'play' || state === 'crash')) { keys.add(e.code); e.preventDefault(); }
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyP') pause(); if (e.code === 'KeyC') nextCam(); if (e.code === 'KeyM') toggleSound(); if (e.code === 'KeyR' && state === 'pause') startLevel(li);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  const letGo = () => { keys.clear(); touch.gas = touch.rev = 0; }; addEventListener('blur', letGo); document.addEventListener('visibilitychange', () => { if (document.hidden) { letGo(); if (state === 'play') pause(); } });
  for (const [id, k] of [['pgas', 'gas'], ['prev', 'rev']]) { const b = $(id), up = () => { touch[k] = 0; b.classList.remove('hold'); }; b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); touch[k] = 1; b.classList.add('hold'); }); for (const x of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(x, up); b.addEventListener('contextmenu', (e) => e.preventDefault()); }
  { const w = $('wheel'), g = w.firstElementChild; let id = null, last = 0, ang = 0; const at = (e) => { const r = w.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
    w.addEventListener('pointerdown', (e) => { e.preventDefault(); id = e.pointerId; w.setPointerCapture(id); last = at(e); });
    w.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const n = at(e); let d = n - last; if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; last = n; ang = clamp(ang + d, -1.9, 1.9); touch.steer = ang / 1.9; });
    const up = (e) => { if (e.pointerId === id) id = null; }; w.addEventListener('pointerup', up); w.addEventListener('pointercancel', up);
    touch.tick = (dt) => { if (id === null && ang) { ang = SIM.toward(ang, 0, 5 * dt); touch.steer = ang / 1.9; } g.style.transform = `rotate(${ang}rad)`; }; }
  function input() {
    const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
    return { gas: clamp(k('ArrowUp', 'KeyW') + touch.gas - k('ArrowDown', 'KeyS') - touch.rev, -1, 1), steer: clamp(k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA') + touch.steer, -1, 1), brake: keys.has('Space') };
  }
  $('bpause').onclick = pause; $('bcam').onclick = nextCam; $('bsnd').onclick = toggleSound;
  function toggleSound() { save.mute = !save.mute; store(); snd.mute(save.mute); $('bsnd').classList.toggle('muted', save.mute); } $('bsnd').classList.toggle('muted', save.mute);
  function nextCam() { save.cam = (save.cam + 1) % 3; store(); orbit = 0; toast(['Kamera: Verfolger', 'Kamera: erhöht', 'Kamera: von oben'][save.cam], '', 1.4); }

  /* ---------- Kamera ---------- */
  let camYaw = 0, orbit = 0, tiltO = 0, camSnap = true, idle = 0, dragId = null, dx0 = 0, dy0 = 0, turn = 0.7;
  const look = new T.Vector3(), eye = new T.Vector3();
  $('view').addEventListener('pointerdown', (e) => { dragId = e.pointerId; dx0 = e.clientX; dy0 = e.clientY; $('view').setPointerCapture(dragId); });
  $('view').addEventListener('pointermove', (e) => { if (e.pointerId !== dragId) return; orbit += (e.clientX - dx0) * 0.006; tiltO = clamp(tiltO + (e.clientY - dy0) * 0.004, -0.25, 0.7); dx0 = e.clientX; dy0 = e.clientY; idle = 0; });
  for (const x of ['pointerup', 'pointercancel']) $('view').addEventListener(x, () => (dragId = null));
  const clearView = () => cam.clearViewOffset();
  function camera(dt) {
    const W = innerWidth, H = innerHeight, tall = cam.aspect < 0.9; let dist, el, yaw, ty = 0.9;
    if (state === 'menu' || state === 'win') {
      if (!calm) turn += dt * (state === 'win' ? 0.35 : 0.07); yaw = car.a + PI + (state === 'win' ? turn : 0.5 + Math.sin(turn * 0.9) * 0.22) ; dist = tall ? 9 : state === 'win' ? 7.5 : 6.6; el = state === 'win' ? 0.5 : 0.34; ty = 0.75;
      if (state === 'menu') { const wide = W > 760; cam.setViewOffset(W, H, wide ? -Math.min(250, W * 0.26) : 0, wide ? 0 : H * 0.33, W, H); } else if (H < 620 && W > 700) cam.setViewOffset(W, H, 170, 0, W, H); else cam.setViewOffset(W, H, 0, H * 0.2, W, H);
      camSnap = true;
    } else {
      const m = save.cam; let d = car.a - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); camYaw = camSnap ? car.a : camYaw + d * (1 - Math.exp(-dt * 3.6));
      if (dragId === null) { idle += dt; if (idle > 1.6 && Math.abs(car.v) > 0.4) { const e = Math.exp(-dt * 2); orbit *= e; tiltO *= e; } }
      yaw = camYaw + orbit; dist = [7.6, 11, 15][m] * (tall ? 1.22 : 1); el = clamp([0.42, 0.85, 1.45][m] + tiltO, 0.12, 1.5); ty = m ? 0.2 : 1.0;
    }
    const fx = Math.cos(yaw), fz = Math.sin(yaw), ahead = state === 'menu' || state === 'win' ? 0 : [1.1, 0.8, 0][save.cam];
    const tx = car.x + fx * ahead, tz = car.z + fz * ahead;
    eye.set(tx - fx * dist * Math.cos(el), ty + dist * Math.sin(el), tz - fz * dist * Math.cos(el)); look.set(tx, ty, tz);
    if (camSnap && state !== 'menu' && state !== 'win') { camSnap = false; cam.position.copy(eye); } else cam.position.lerp(eye, state === 'menu' || state === 'win' ? 1 : 1 - Math.exp(-dt * 9));
    if (shake > 0) { shake -= dt; cam.position.x += (Math.random() - 0.5) * shake * 0.6; cam.position.y += (Math.random() - 0.5) * shake * 0.6; }
    cam.lookAt(look); sky.position.copy(cam.position);
    // Verdeckendes wird durchsichtig
    const aim = [[0, 1, 0], [-1.9, 0.25, -0.8], [-1.9, 0.25, 0.8], [1.9, 0.4, 0]].map(([u, y, v]) => [car.x + u * Math.cos(car.a) - v * Math.sin(car.a), y, car.z + u * Math.sin(car.a) + v * Math.cos(car.a)]);
    for (const o of occ) {
      let on = false;
      const c0 = SIM.local(o.box, cam.position.x, cam.position.z), pad = o.lo ? 2.6 : 0.3;
      on = cam.position.y < o.hi + 0.5 && Math.abs(c0[0]) < o.box.l / 2 + pad && Math.abs(c0[1]) < o.box.w / 2 + pad;
      for (const [px, py, pz] of aim) for (let i = 1; i <= 24 && !on; i++) { const k = i / 24, x = cam.position.x + (px - cam.position.x) * k, y = cam.position.y + (py - cam.position.y) * k, z = cam.position.z + (pz - cam.position.z) * k; if (y > o.hi || y < o.lo) continue; const q = SIM.local(o.box, x, z); on = Math.abs(q[0]) < o.box.l / 2 && Math.abs(q[1]) < o.box.w / 2; }
      if (on !== o.on) { o.on = on; for (const [m, mat] of o.parts) m.material = on ? ghost(mat) : mat; }
    }
  }

  /* ---------- Takt ---------- */
  function bayColor(k) { if (!bayM) return; const c = ['#1f7be0', '#ffb21a', '#25c46b'][k]; bayM.fill.material.color.set(c); bayM.edge.color.set(k === 2 ? '#c9ffe0' : '#ffffff'); bayM.pin.visible = k !== 2; }
  let lastBay = 0;
  function sim(dt) {
    const inp = input(), v0 = car.v; SIM.step(car, inp, dt); placeMovers(dt);
    if (inp.gas || moved) { moved = true; time += dt; }
    if (car.v < -0.05 || (Math.abs(car.v) < 0.05 && inp.gas < 0)) gearBack = true; else if (car.v > 0.05 || inp.gas > 0) gearBack = false;
    const box = me2(), side = [9, 9, 9, 9]; near = 9;
    for (const o of [...L.ob, ...movers]) {
      if (o.t === 'boom' && !o.solid) continue;
      if (Math.hypot(o.x - car.x, o.z - car.z) > (o.l + o.w) / 2 + 5) continue;
      if (SIM.hit(box, o)) return crash(o, SIM.gap(box, o));
      const g = SIM.gap(box, o); if (o.t !== 'kerb') near = Math.min(near, g.d);
      const i = Math.abs(g.x) >= CAR.l / 2 - 0.02 ? (g.x > 0 ? 0 : 1) : g.z < 0 ? 2 : 3; side[i] = Math.min(side[i], g.d);
    }
    side.forEach((d, i) => { const m = sensors[i].material; m.color.set(d < 0.25 ? '#ff2a2a' : d < 0.55 ? '#ff8a1a' : '#ffd23f'); m.opacity = d < 1.1 ? 0.25 + 0.7 * (1 - d / 1.1) : 0; });
    beep -= dt; if (near < 0.9 && Math.abs(car.v) > 0.05 && beep <= 0) { snd.tone(near < 0.25 ? 1250 : 1050, 0.09, 0.1, 'square'); beep = 0.1 + near * 0.7; }
    const A = L.area, s = L.side ? 6 : 1.5; if (car.x < A[0] - s || car.x > A[2] + s || car.z < A[1] - s || car.z > A[3] + s) { spawn(); toast('Du hast das Gelände verlassen. Zurück zum Start, ohne Lebensverlust.', '', 3.5); return; }
    const p = SIM.parked(box, L.bay), k = p.ok ? 2 : p.wrongWay ? 1 : 0; if (k !== lastBay) { bayColor(k); if (k === 1) toast('Falsch herum. Hier musst du rückwärts einparken.', '', 3); if (k === 2) snd.tone(880, 0.15, 0.15); lastBay = k; }
    if (p.ok && Math.abs(car.v) < 0.06) { hold += dt; if (hold > 0.8) return win(); } else { hold = 0; if (p.ok && !inp.brake && inp.gas === 0) car.v = SIM.toward(car.v, 0, 2 * dt); }
    const acc = (car.v - v0) / dt; accS += (acc - accS) * 0.12; braking = inp.brake || inp.gas * v0 < 0; snd.engine(car.v, inp.gas, true);
  }
  let accS = 0, braking = false, last = 0, slow = 0, acc = 0;
  const shown = {}; const put = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } };
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000; last = now; const dt = Math.min(raw, 0.05); if (!L) return;
    if (raw < 0.2 && state === 'play') { slow = slow * 0.97 + raw * 0.03; if (slow > 0.027 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.85); slow = 0.016; resize(); } }
    if (state === 'play') { acc += dt; while (acc >= 1 / 120 && state === 'play') { sim(1 / 120); acc -= 1 / 120; } touch.tick(dt); }
    else if (state === 'crash') { wait -= dt; if (!calm) alarm.visible = Math.sin(wait * 16) > -0.3; if (wait <= 0) { if (lives) { spawn(); setState('play'); } else fail(); } }
    else if (state === 'menu' || state === 'win') placeMovers(dt);
    render(dt, now);
  }
  const pinP = new T.Vector3();
  function render(dt, now) {
    const live = state === 'play' || state === 'pause' || state === 'crash', rev = live && gearBack;
    me.pose(car, state === 'play' ? dt : 0.0001, { reverse: rev, braking, acc: accS });
    if (big) { const x = Math.round(car.x), z = Math.round(car.z); sun.position.set(x + theme.pos[0], theme.pos[1], z + theme.pos[2]); sun.target.position.set(x, 0, z); }
    if (flakes) { flakes.position.set(car.x, 0, car.z); if (!calm) { const p = flakes.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * (1.1 + (i % 5) * 0.2); if (y < 0) y += 16; p.setY(i, y); } p.needsUpdate = true; } }
    stepBits(dt); camera(dt); bayM.pin.position.y = 3.1 + (calm ? 0 : Math.sin(now / 420) * 0.15); bayM.pin.material.visible = state !== 'menu'; bayM.pin.material.opacity = clamp((Math.min(Math.hypot(car.x - L.bay.x, car.z - L.bay.z) - 5, cam.position.distanceTo(bayM.pin.getWorldPosition(pinP)) - 8)) / 2.5, 0, 1); bayM.fill.material.opacity = 0.42 + (calm ? 0 : 0.14 * Math.sin(now / 300));
    guide.visible = live && state !== 'crash'; if (guide.visible) drawGuide(gearBack); if (!live) sensors.forEach((s) => (s.material.opacity = 0));
    renderer.setRenderTarget(null); renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.shadowMap.autoUpdate = true; renderer.clear(); renderer.render(scene, cam);
    $('rear').classList.toggle('show', rev);
    if (rev) {
      const c = Math.cos(car.a), s = Math.sin(car.a); rcam.position.set(car.x - 2.02 * c, 1.0, car.z - 2.02 * s); rcam.lookAt(car.x - 5.2 * c, 0, car.z - 5.2 * s);
      const pinV = bayM.pin.visible; bayM.pin.visible = false; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, rcam); renderer.setRenderTarget(null); bayM.pin.visible = pinV;
      const r = $('rear').getBoundingClientRect(), y = innerHeight - r.bottom; renderer.setScissorTest(true); renderer.setScissor(r.left + 3, y + 3, r.width - 6, r.height - 6); renderer.setViewport(r.left + 3, y + 3, r.width - 6, r.height - 6); renderer.render(hudScene, hudCam); renderer.setScissorTest(false);
    }
    if (live) { put('gear', gearBack ? 'R' : Math.abs(car.v) > 0.05 || moved ? 'D' : 'P'); put('kmh', String(Math.round(Math.abs(car.v) * 3.6))); put('clock', clock(time)); put('near', near < 3 ? near.toFixed(2).replace('.', ',') + ' m' : 'frei'); $('near').className = near < 0.25 ? 'r' : near < 0.6 ? 'y' : ''; }
    if (toastT > 0 && state !== 'pause') { toastT -= dt; if (toastT <= 0) $('toast').className = ''; }
  }
  function resize() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 0.9 ? 62 : 52; cam.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();

  /* ---------- Start; bei neuer Version geht das laufende Level weiter ---------- */
  function boot(d) { menu(); if (d && Number.isInteger(d.li) && LEVELS[d.li] && d.lives > 0) { startLevel(d.li, d.lives); pause(); } requestAnimationFrame((t) => { last = t; frame(t); }); }
  const hot = window.claude?.hot; hot?.snapshot?.(() => (['play', 'pause', 'crash'].includes(state) ? { li, lives: Math.max(1, lives) } : {}));
  const go = () => (hot?.ready ? hot.ready(boot) : boot(hot?.data ?? {}));
  Promise.race([document.fonts?.load?.('700 40px "Barlow Semi Condensed"') ?? 0, new Promise((r) => setTimeout(r, 1200))]).catch(() => {}).then(go);
  window.game = { car, save, start: startLevel, menu, keys, tick: (n) => { for (let i = 0; i < n && state === 'play'; i++) sim(1 / 120); }, get s() { return { state, lives, near, hold, time, li, movers, ratio, info: renderer.info.render }; } };
}

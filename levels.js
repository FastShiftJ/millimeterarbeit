/* Level 11 bis 40. Jedes Level ist eine Route durch ein Gitter: Was die Route nicht berührt, wird mit Hindernissen gefüllt.
   Gassenbreite und Lückenbreite werden mit der Levelnummer automatisch enger.

   go:   Start-Spalte, Start-Zeile und Fahrt, z.B. 'E3 N1 W3' (N/S/E/W = Himmelsrichtung, Zahl = Felder)
   fill: Hindernis-Sorte, dx/dz: Dicke der Trennstreifen
   bay:  Seite + Art: row = quer vorwärts, rev = quer rückwärts, para = längs
   ex:   Gefahren an Teilstück k: tor (enges Tor), zig (Slalom), kegel, boom (Schranke), lift (Gabelstapler), out (ausparkendes Auto) */
(function (root) {
  const SIM = root.SIM || require('./sim.js'), { mk, box, car, line, add, rnd } = SIM.kit, PI = Math.PI;
  const DIR = { E: [1, 0, 0], S: [0, 1, PI / 2], W: [-1, 0, PI], N: [0, -1, -PI / 2] };
  const FIRST = 11, COUNT = 30, mix = (a, b, t) => a + (b - a) * t;

  function build(q, idx) {
    const t = idx / (COUNT - 1), n = FIRST + idx, L = mk(1000 + n * 37), [N, M] = q.grid;
    const u = q.u || mix(5.4, 4.3, t), dx = q.dx || 2.6, dz = q.dz || 2.6, bw = q.w || mix(2.4, 2.12, t);
    const X = (i) => i * (u + dx) - ((N - 1) * (u + dx)) / 2, Z = (j) => j * (u + dz) - ((M - 1) * (u + dz)) / 2;
    const A = [X(0) - u / 2, Z(0) - u / 2, X(N - 1) + u / 2, Z(M - 1) + u / 2];

    // Route abfahren
    let [i, j] = q.go; const nodes = [[i, j]], moves = [], open = new Set([2 * i + ',' + 2 * j]);
    for (const w of q.go[2].split(' ')) for (let k = +w.slice(1) || 1; k--;) {
      const d = DIR[w[0]]; open.add(2 * i + d[0] + ',' + (2 * j + d[1])); moves.push({ d, x: (X(i) + X(i + d[0])) / 2, z: (Z(j) + Z(j + d[1])) / 2 });
      i += d[0]; j += d[1]; const key = 2 * i + ',' + 2 * j;
      if (i < 0 || j < 0 || i >= N || j >= M || open.has(key)) throw new Error(`Level ${n}: Route ungültig bei ${key}`);
      open.add(key); nodes.push([i, j]);
    }
    const length = moves.reduce((s, m) => s + (m.d[0] ? u + dx : u + dz), 0);

    // Gefahren
    const holes = [], at = (m, along, side) => [m.x + m.d[0] * along - m.d[1] * side, m.z + m.d[1] * along + m.d[0] * side];
    for (const [k, i0, v] of q.ex || []) {
      const m = moves[i0], ang = m.d[2], across = ang + PI / 2, s = v < 0 ? -1 : 1;
      if (k === 'tor') { const g = v || mix(2.9, 2.5, t), wl = (u - g) / 2; for (const e of [-1, 1]) { const [x, z] = at(m, 0, e * (g / 2 + wl / 2)); box(L, q.tor || 'wall', x, z, wl, 0.4, across); } }
      if (k === 'zig') { const c = u * (0.36 + 0.02 * t); [[m, s], [moves[i0 + 1], -s]].forEach(([a, e]) => { const [x, z] = at(a, 0, e * (u / 2 - c / 2)); box(L, 'barrier', x, z, c, 0.3, across); }); }
      if (k === 'kegel') { const [x, z] = at(m, 0, s * u * 0.17); box(L, 'cone', x, z, 0.36, 0.36); }
      if (k === 'boom') { const [x, z] = at(m, 0, 0); L.movers.push({ t: 'boom', l: u - 0.1, w: 0.16, a: across, x, z, path: [[x, z], [x, z]], open: mix(5.5, 4.2, t), shut: 2.4, at: (i0 * 1.7) % 4 }); }
      if (k === 'lift' || k === 'out') {
        const len = k === 'lift' ? 2.6 : 4.5, wid = k === 'lift' ? 1.2 : 1.82, home = at(m, 0, s * (u / 2 + len / 2 + 0.12)), end = at(m, 0, -s * Math.max(-0.3, u / 2 - len / 2 - 0.3));
        const hx = m.d[0] ? wid / 2 + 0.3 : len / 2 + 0.2, hz = m.d[0] ? len / 2 + 0.2 : wid / 2 + 0.3; holes.push([home[0] - hx, home[1] - hz, home[0] + hx, home[1] + hz]);
        L.movers.push({ t: k === 'lift' ? 'forklift' : 'car', k: 's', c: '#e2b13c', l: len, w: wid, path: [home, end], a: across + (s > 0 ? PI : 0), v: k === 'lift' ? 1.5 : 1.8, wait: 3.4, pop: 1 });
      }
    }

    // Trennstreifen füllen
    const piece = (T, x0, z0, x1, z1) => {
      const wide = x1 - x0 >= z1 - z0, l = wide ? x1 - x0 : z1 - z0, w = wide ? z1 - z0 : x1 - x0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, a = wide ? 0 : PI / 2;
      const put = (type, p, r, pl, pw, pa = a, more) => box(L, type, cx + (wide ? p : -r), cz + (wide ? r : p), pl, pw, pa, more);
      if (l < 0.35) return;
      if (T === 'cars') {
        const perp = w >= 4.3, k = Math.floor(l / (perp ? 2.4 : 5)); if (w < 1.95 || (w > 2.9 && !perp) || !k) return put('planter', 0, 0, l, w);
        for (let c = 0; c < k; c++) { const p = (c + 0.5) * (l / k) - l / 2; car(L, perp ? (w > 4.6 ? 'hsus'[Math.floor(rnd() * 4)] : 'h') : 'hs'[Math.floor(rnd() * 2)], cx + (wide ? p : 0), cz + (wide ? 0 : p), a + (perp ? PI / 2 : 0) + (rnd() < 0.5 ? PI : 0)); }
        return;
      }
      const seg = T === 'container' ? 6.4 : T === 'stall' ? 4.2 : 8.5, k = Math.max(1, Math.round(l / seg)), rows = T === 'container' ? Math.max(1, Math.round(w / 2.5)) : 1;
      for (let c = 0; c < k; c++) for (let r = 0; r < rows; r++) put(T, (c + 0.5) * (l / k) - l / 2, (r + 0.5) * (w / rows) - w / 2, l / k, w / rows, a, { c: ['#c4472f', '#2a6f97', '#d99a2b', '#3d7a5a', '#8b3f5c', '#5d6b78'][Math.floor(rnd() * 6)], n: rnd() < 0.3 ? 2 : 1 });
    };
    const cut = (T, x0, z0, x1, z1) => {
      const h = holes.find((h) => h[0] < x1 - 0.01 && h[2] > x0 + 0.01 && h[1] < z1 - 0.01 && h[3] > z0 + 0.01); if (!h) return piece(T, x0, z0, x1, z1);
      if (x1 - x0 >= z1 - z0) { if (h[0] > x0) cut(T, x0, z0, h[0], z1); if (h[2] < x1) cut(T, h[2], z0, x1, z1); } else { if (h[1] > z0) cut(T, x0, z0, x1, h[1]); if (h[3] < z1) cut(T, x0, h[3], x1, z1); }
    };
    const ex = (a) => (a % 2 ? [X((a - 1) / 2) + u / 2, X((a + 1) / 2) - u / 2] : [X(a / 2) - u / 2, X(a / 2) + u / 2]), ez = (b) => (b % 2 ? [Z((b - 1) / 2) + u / 2, Z((b + 1) / 2) - u / 2] : [Z(b / 2) - u / 2, Z(b / 2) + u / 2]);
    const [P, Q] = q.vert ? [2 * M - 1, 2 * N - 1] : [2 * N - 1, 2 * M - 1], blocked = (a, b) => !open.has(q.vert ? b + ',' + a : a + ',' + b);
    for (let b = 0; b < Q; b++) for (let a = 0; a < P; a++) {
      if (!blocked(a, b)) continue; const a0 = a; while (a + 1 < P && blocked(a + 1, b)) a++;
      const T = b % 2 ? q.fill : q.fill2 || q.fill;
      if (q.vert) cut(T, ex(b)[0], ez(a0)[0], ex(b)[1], ez(a)[1]); else cut(T, ex(a0)[0], ez(b)[0], ex(a)[1], ez(b)[1]);
    }

    // Parkstreifen an einer Außenseite, Ziel-Lücke darin
    const [sideKey, kind] = q.bay, inn = DIR[sideKey], end = nodes[nodes.length - 1 - (q.back ?? 1)], hor = inn[0] === 0;
    if (end[hor ? 1 : 0] !== (inn[0] + inn[1] > 0 ? (hor ? M : N) - 1 : 0)) throw new Error(`Level ${n}: Lücke liegt nicht am Rand`);
    const depth = kind === 'para' ? 2.3 : 5.1, edge = hor ? (inn[1] < 0 ? A[1] : A[3]) : inn[0] < 0 ? A[0] : A[2], sg = inn[0] + inn[1];
    const lo = hor ? A[0] : A[1], hi = hor ? A[2] : A[3], tp = (hor ? X(end[0]) : Z(end[1])) + (q.off || 0), W = (p, r) => (hor ? [p, edge + sg * r] : [edge + sg * r, p]);
    let bay;
    if (kind === 'para') {
      const gl = mix(6.0, 5.65, t), last = moves[moves.length - 1].d[2], la = hor ? 0 : PI / 2; const [x, z] = W(tp, 1.12); bay = { x, z, a: last, w: 2.2, l: gl };
      for (const e of [-1, 1]) for (let p = tp + e * (gl / 2 + 0.12); ;) { const k = 'hs'[Math.floor(rnd() * 2)], cl = SIM.TYPES[k].l; if (e > 0 ? p + cl > hi - 0.2 : p - cl < lo + 0.2) break; const [x, z] = W(p + (e * cl) / 2, 1.15); car(L, k, x, z, la + (rnd() < 0.5 ? PI : 0)); p += e * (cl + 0.8); }
      for (const e of [-1, 1]) { const [x, z] = W(tp + (e * gl) / 2, 1.12); line(L, x, z, 2.2, inn[2]); }
    } else {
      const [x, z] = W(tp, 2.6), l = 4.9; bay = { x, z, a: kind === 'rev' ? inn[2] + PI : inn[2], w: bw, l }; if (kind === 'rev') bay.dir = 1;
      const pitch = Math.max(bw, 2.3);
      for (const e of [-1, 1]) for (let c = 0; ; c++) {
        const p = tp + e * (bw / 2 + pitch * (c + 0.5)); { const [lx, lz] = W(tp + e * (bw / 2 + pitch * c), 2.6); line(L, lx, lz, l, inn[2]); }
        if (p + pitch / 2 > hi || p - pitch / 2 < lo) break; if (c > 1 && rnd() < 0.18) continue;
        const [cx, cz] = W(p, 2.62 + (rnd() - 0.5) * 0.1); car(L, 'hsuh'[Math.floor(rnd() * 4)], cx, cz, inn[2] + (rnd() < 0.45 ? PI : 0));
      }
    }
    if (hor) A[inn[1] < 0 ? 1 : 3] += sg * depth; else A[inn[0] < 0 ? 0 : 2] += sg * depth;

    // Umrandung in Stücken, Pfeile auf dem Boden
    const F = q.fence || 'wall', th = F === 'hedge' ? 0.6 : 0.4;
    for (const [x0, z0, x1, z1, sk] of [[A[0], A[1] - th, A[2], A[1], 'N'], [A[0], A[3], A[2], A[3] + th, 'S'], [A[0] - th, A[1], A[0], A[3], 'W'], [A[2], A[1], A[2] + th, A[3], 'E']]) { const T = kind === 'para' && sk === sideKey ? 'kerb' : F; const wide = sk === 'N' || sk === 'S', l = wide ? x1 - x0 : z1 - z0, k = Math.ceil(l / 9); for (let c = 0; c < k; c++) { const p = (c + 0.5) * (l / k); box(L, T, wide ? x0 + p : (x0 + x1) / 2, wide ? (z0 + z1) / 2 : z0 + p, l / k, th, wide ? 0 : PI / 2); } }
    moves.forEach((m, k) => { if (k % 2 && !(q.ex || []).some((e) => e[1] === k)) { const [x, z] = at(m, 0, 0), a = m.d[2]; line(L, x - m.d[0] * 0.3, z - m.d[1] * 0.3, 1.4, a, 0.16); for (const e of [-1, 1]) { const [hx, hz] = at(m, 0.38, e * 0.24); line(L, hx, hz, 0.75, a - e * 0.78, 0.16); } } });
    const s = nodes[0]; add(L, { name: q.name, hint: q.hint, theme: q.theme, ground: q.ground, area: A, start: { x: X(s[0]) + moves[0].d[0] * 0.5, z: Z(s[1]) + moves[0].d[1] * 0.5, a: moves[0].d[2] }, bay, sign: q.sign, crane: q.crane, length: Math.round(length), lane: u });
  }

  const D = [
    { name: 'Wochenmarkt', hint: 'Kurv um die Stände und park vorwärts ein.', theme: 'day', ground: 'yard', fill: 'stall', dz: 3, grid: [4, 2], go: [0, 1, 'E3 N1 W3'], bay: ['N', 'row'], fence: 'hedge', sign: 'MARKTHALLE' },
    { name: 'Bauernhof', hint: 'Zwischen den Strohballen durch, dann rückwärts in die Lücke.', theme: 'morning', ground: 'dirt', fill: 'bale', grid: [3, 3], go: [0, 0, 'E2 S1 W2 S1 E2'], bay: ['S', 'rev'], fence: 'hedge' },
    { name: 'Garagenhof', hint: 'Das Tor ist schmal. Fahr gerade hindurch.', theme: 'day', ground: 'yard', fill: 'garage', dx: 3, dz: 2.9, vert: 1, grid: [3, 3], go: [0, 2, 'N2 E1 S2 E1 N2'], bay: ['E', 'row'], ex: [['tor', 4]] },
    { name: 'Tiefgarage', hint: 'Pfeiler verengen die Fahrgasse.', theme: 'garage', ground: 'garage', fill: 'cars', dx: 3.2, dz: 4.7, grid: [3, 3], go: [2, 2, 'W2 N1 E2 N1 W2'], bay: ['N', 'rev'], tor: 'pillar', ex: [['tor', 3]] },
    { name: 'Skigebiet', hint: 'Von der Mitte nach außen um die Schneehaufen.', theme: 'snow', ground: 'snow', fill: 'snow', grid: [4, 3], go: [1, 1, 'E2 S1 W3 N2 E2'], bay: ['N', 'row'], ex: [['kegel', 4, 1]] },
    { name: 'Fähranleger', hint: 'Der Gabelstapler kreuzt. Fahr, wenn er zurücksetzt.', theme: 'harbor', ground: 'dock', fill: 'container', dz: 2.7, grid: [4, 3], go: [3, 0, 'W3 S1 E3 S1 W3'], bay: ['S', 'para'], ex: [['lift', 5, 1]] },
    { name: 'Gartenstadt', hint: 'Slalom zwischen den Hecken, dann rückwärts einparken.', theme: 'sunset', ground: 'lot', fill: 'hedge', dz: 1.8, grid: [5, 3], go: [0, 0, 'E4 S1 W4 S1 E2'], bay: ['S', 'rev'], fence: 'hedge', ex: [['zig', 1, 1]] },
    { name: 'Frachtzentrum', hint: 'Warte an der Schranke, bis sie offen ist.', theme: 'day', ground: 'dock', fill: 'crate', vert: 1, grid: [4, 4], go: [3, 3, 'N3 W1 S3 W1 N3 W1 S1'], bay: ['W', 'row'], back: 0, sign: 'FRACHT', ex: [['boom', 5]] },
    { name: 'Autofabrik', hint: 'Frisch vom Band: überall stehen neue Autos.', theme: 'day', ground: 'lot', fill: 'cars', dz: 2.1, grid: [5, 3], go: [0, 2, 'E4 N1 W4 N1 E4'], bay: ['N', 'rev'], sign: 'AUTOWERK', ex: [['tor', 6], ['kegel', 2, -1]] },
    { name: 'Parkhaus, Etage 3', hint: 'Ein Auto parkt immer wieder aus. Pass es ab.', theme: 'garage', ground: 'garage', fill: 'cars', dz: 4.7, grid: [5, 3], go: [4, 2, 'W4 N1 E4 N1 W4'], bay: ['N', 'rev'], tor: 'pillar', ex: [['out', 6, 1], ['tor', 11]] },
    { name: 'Nebelbank', hint: 'Du siehst nur ein paar Meter weit. Folge den Pfeilen.', theme: 'mist', ground: 'lot', fill: 'hedge', dx: 2, vert: 1, grid: [4, 4], go: [0, 0, 'S3 E1 N3 E1 S3 E1 N3'], bay: ['E', 'para'], fence: 'hedge', ex: [['tor', 9]] },
    { name: 'Weihnachtsmarkt', hint: 'Eng, dunkel und voller Buden.', theme: 'xmas', ground: 'snow', fill: 'stall', dz: 2.8, grid: [4, 4], go: [3, 3, 'W3 N1 E3 N1 W3 N1 E3'], bay: ['N', 'row'], ex: [['zig', 4, -1], ['kegel', 9, 1]] },
    { name: 'Terminal West', hint: 'Zwei Stapler, eine lange Strecke.', theme: 'harbor', ground: 'dock', fill: 'container', dz: 2.7, grid: [5, 4], go: [0, 0, 'E4 S1 W4 S1 E4 S1 W2'], bay: ['S', 'rev'], ex: [['lift', 2, 1], ['lift', 12, -1]] },
    { name: 'Steinbruch', hint: 'In Spiralen nach außen. Zwischen den Felsen ist wenig Platz.', theme: 'desert', ground: 'sand', fill: 'rock', grid: [5, 4], go: [1, 1, 'E2 S1 W3 N2 E4 S3 W3'], bay: ['S', 'row'], ex: [['kegel', 9, 1], ['zig', 10, 1]] },
    { name: 'Campingplatz', hint: 'Erst Schranke, dann viele Kehren.', theme: 'sunset', ground: 'dirt', fill: 'hedge', dx: 2, vert: 1, grid: [5, 4], go: [0, 3, 'N3 E1 S3 E1 N3 E1 S3 E1 N3'], bay: ['E', 'para'], fence: 'hedge', ex: [['boom', 1], ['tor', 9]] },
    { name: 'Hochregallager', hint: 'Schranke, Stapler, Schranke. Bleib geduldig.', theme: 'garage', ground: 'garage', fill: 'crate', vert: 1, grid: [4, 5], go: [3, 4, 'N4 W1 S4 W1 N4 W1 S4'], bay: ['W', 'row'], ex: [['boom', 2], ['lift', 7, 1], ['boom', 12]] },
    { name: 'Altstadtgassen', hint: 'Kurze Gassen, viele Ecken, enge Tore.', theme: 'night', ground: 'yard', fill: 'garage', dx: 3.1, dz: 3.1, grid: [5, 4], go: [0, 0, 'E1 S1 W1 S2 E2 N3 E2 S1 W1 S1 E1 S1 W1'], bay: ['S', 'rev'], back: 0, ex: [['tor', 6], ['tor', 9]] },
    { name: 'Bergpass', hint: 'Lange Geraden mit Slalom im Schnee.', theme: 'snow', ground: 'snow', fill: 'rock', dx: 2.9, dz: 2.8, grid: [7, 3], go: [0, 2, 'E6 N1 W6 N1 E5'], bay: ['N', 'rev'], ex: [['zig', 1, 1], ['zig', 8, -1], ['tor', 12]] },
    { name: 'Großmarkt um vier', hint: 'Vor Sonnenaufgang wird überall rangiert.', theme: 'night', ground: 'lot', fill: 'crate', grid: [6, 4], go: [5, 0, 'W5 S1 E5 S1 W5 S1 E3'], bay: ['S', 'rev'], ex: [['lift', 3, -1], ['tor', 8], ['lift', 15, 1]] },
    { name: 'Autokino', hint: 'Alle Reihen sind voll, nur eine Lücke ist frei.', theme: 'sunset', ground: 'lot', fill: 'cars', dz: 4.7, grid: [6, 4], go: [0, 3, 'E5 N1 W5 N1 E5 N1 W3'], bay: ['N', 'para'], sign: 'AUTOKINO', ex: [['out', 2, 1], ['zig', 8, 1], ['tor', 15]] },
    { name: 'Wüstenrallye', hint: 'Eine große Spirale durch die Felsen.', theme: 'desert', ground: 'sand', fill: 'rock', grid: [5, 5], go: [2, 2, 'E1 N1 W2 S2 E3 N3 W4 S4 E3'], bay: ['S', 'row'], ex: [['kegel', 7, -1], ['tor', 12], ['zig', 14, 1]] },
    { name: 'Tiefgarage, Ebene 4', hint: 'Lange Reihen, zwei Ausparker, enge Pfeiler.', theme: 'garage', ground: 'garage', fill: 'cars', dz: 4.7, grid: [6, 4], go: [5, 3, 'W5 N1 E5 N1 W5 N1 E5'], bay: ['N', 'rev'], tor: 'pillar', ex: [['out', 3, 1], ['tor', 8], ['out', 14, 1], ['tor', 20]] },
    { name: 'Nebelhafen', hint: 'Container im Nebel. Der Stapler taucht spät auf.', theme: 'mist', ground: 'dock', fill: 'container', dx: 2.7, dz: 2.8, vert: 1, grid: [5, 5], go: [0, 4, 'N4 E1 S4 E1 N4 E1 S4 E1 N4'], bay: ['E', 'row'], ex: [['lift', 6, 1], ['tor', 12], ['lift', 17, 1]] },
    { name: 'Winterdienst', hint: 'Slalom, Schranke und Schnee bis zur letzten Lücke.', theme: 'snow', ground: 'snow', fill: 'snow', grid: [7, 4], go: [0, 0, 'E6 S1 W6 S1 E6 S1 W5'], bay: ['S', 'para'], ex: [['zig', 1, 1], ['boom', 10], ['zig', 16, -1], ['tor', 22]] },
    { name: 'Terminal Ost', hint: 'Drei Stapler arbeiten hier. Keiner wartet lange.', theme: 'harbor', ground: 'dock', fill: 'container', dz: 2.7, grid: [7, 4], go: [6, 3, 'W6 N1 E6 N1 W6 N1 E6'], bay: ['N', 'rev'], ex: [['lift', 2, 1], ['lift', 10, -1], ['tor', 15], ['lift', 18, 1]] },
    { name: 'Großbaustelle', crane: 1, hint: 'Alles auf einmal: Slalom, Schranken, Stapler.', theme: 'morning', ground: 'dirt', fill: 'crate', grid: [7, 5], go: [3, 2, 'W1 N1 E3 S2 W4 N3 E5 S4 W5'], bay: ['S', 'para'], ex: [['kegel', 3, 1], ['lift', 8, 1], ['boom', 15], ['zig', 16, 1], ['tor', 25]] },
    { name: 'Silvesternacht', hint: 'Buden, Tore und kaum Licht.', theme: 'xmas', ground: 'snow', fill: 'stall', dz: 3, grid: [6, 5], go: [0, 4, 'E5 N1 W5 N1 E5 N1 W5 N1 E4'], bay: ['N', 'rev'], ex: [['tor', 2], ['zig', 7, 1], ['boom', 14], ['tor', 20]] },
    { name: 'Schmuggler\u00adbucht', hint: 'Nacht, Felsen und über 200 Meter Gassen.', theme: 'night', ground: 'sand', fill: 'rock', dx: 2.6, dz: 2.8, vert: 1, grid: [6, 5], go: [5, 0, 'S4 W1 N4 W1 S4 W1 N4 W1 S4 W1 N4'], bay: ['W', 'rev'], ex: [['tor', 2], ['zig', 6, 1], ['boom', 12], ['tor', 17], ['zig', 21, -1]] },
    { name: 'Maislabyrinth', hint: 'Viele Ecken. Halte dich an die Pfeile.', theme: 'morning', ground: 'dirt', fill: 'bale', u: 4.75, dx: 2.8, dz: 2.8, grid: [6, 5], go: [0, 0, 'S2 E1 N2 E2 S1 W1 S2 W2 S1 E3 N1 E1 N3 E1 S4 W1'], bay: ['S', 'rev'], back: 0, fence: 'hedge', ex: [['kegel', 1, 1], ['tor', 20]] },
    { name: 'Meisterprüfung', hint: 'Das längste und engste Level. Lass dir Zeit.', theme: 'sunset', ground: 'lot', fill: 'cars', dz: 4.7, fill2: 'cars', grid: [7, 5], go: [0, 0, 'E6 S1 W6 S1 E6 S1 W6 S1 E5'], bay: ['S', 'rev'], sign: 'FAHRSCHULE', ex: [['tor', 2], ['out', 4, 1], ['zig', 8, 1], ['boom', 12], ['out', 17, -1], ['zig', 22, -1], ['tor', 30]] },
  ];
  D.forEach((d, i) => { if (SIM.LEVELS.length < 10 + D.length) build(d, i); });
  if (typeof module !== 'undefined') module.exports = SIM;
})(typeof globalThis !== 'undefined' ? globalThis : this);

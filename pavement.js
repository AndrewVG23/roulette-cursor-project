// Night Drive sidewalks and asphalt. The wear on the concrete (speckle, stains, cracks,
// patches, gum) is painted once as light and dark marks on clear sheets, then
// laid along both sides of the street in perspective. The page draws the curb
// and the joints between slabs itself, as exact lines.
(function (root) {
  const WIDE = 62;               // curb to building, in road units (16 to a metre)
  const SLAB = 27;               // one poured square
  const CURB = 7;                // curb and gutter strip
  const COUNT = 8;               // slabs along one sheet
  const LONG = SLAB * COUNT;
  const PX = 6;                  // sheet pixels per road unit
  const SHEETS = 3;

  function rng(seed) {
    let a = seed | 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const canvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  };

  // Which slab got replaced, and which has an iron cover in it
  function paint(n) {
    const r = rng(n * 97 + 11);
    const w = WIDE * PX, h = LONG * PX;
    const c = canvas(w, h), g = c.getContext('2d');
    const half = (WIDE - CURB) / 2;
    const dark = (a) => `rgba(34,30,26,${a})`;
    const pale = (a) => `rgba(255,250,238,${a})`;
    const blot = (x, y, rx, ry, colour, a) => {
      g.save();
      g.translate(x, y);
      g.rotate(r() * 3);
      g.scale(rx, ry);
      const s = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      s.addColorStop(0, colour(a));
      s.addColorStop(0.7, colour(a * 0.6));
      s.addColorStop(1, colour(0));
      g.fillStyle = s;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    };

    // Every slab was poured on its own day
    const patched = Math.floor(r() * COUNT), across = r() < 0.5 ? 0 : 1;
    for (let i = 0; i < COUNT; i++) {
      for (let j = 0; j < 2; j++) {
        const x = (CURB + j * half) * PX, y = i * SLAB * PX, sw = half * PX, sh = SLAB * PX;
        const t = r();
        g.fillStyle = i === patched && j === across ? pale(0.17) : t < 0.55 ? dark(0.02 + t * 0.17) : pale((t - 0.55) * 0.16);
        g.fillRect(x, y, sw, sh);
        // Broom marks, pulled across the walk while it was wet
        for (let k = 0; k < 26; k++) {
          g.fillStyle = r() < 0.5 ? dark(0.05) : pale(0.05);
          g.fillRect(x + 4, y + r() * sh, sw - 8, 1 + r() * 1.5);
        }
        // Dirt gathers along the edges
        g.fillStyle = dark(0.05);
        for (const e of [3, 7, 12]) {
          g.fillRect(x, y, sw, e);
          g.fillRect(x, y + sh - e, sw, e);
          g.fillRect(x, y, e, sh);
          g.fillRect(x + sw - e, y, e, sh);
        }
      }
    }
    // The curb is older and rougher
    g.fillStyle = dark(0.05);
    g.fillRect(0, 0, CURB * PX, h);

    // Damp and dirt
    for (let i = 0; i < 26; i++) blot((CURB + r() * half * 2) * PX, r() * h, 24 + r() * 90, 14 + r() * 46, dark, 0.05 + r() * 0.12);
    for (let i = 0; i < 12; i++) blot((CURB + r() * half * 2) * PX, r() * h, 20 + r() * 60, 12 + r() * 40, pale, 0.05 + r() * 0.07);
    // Grime along the building line
    const wall = g.createLinearGradient(w - 13 * PX, 0, w, 0);
    wall.addColorStop(0, dark(0));
    wall.addColorStop(1, dark(0.34));
    g.fillStyle = wall;
    g.fillRect(w - 13 * PX, 0, 13 * PX, h);

    // Sand and stones in the mix
    for (let i = 0; i < 15000; i++) {
      const s = 1 + r() * r() * 2.6;
      g.fillStyle = r() < 0.6 ? dark(0.1 + r() * 0.24) : pale(0.1 + r() * 0.26);
      g.fillRect(r() * w, r() * h, s, s);
    }
    // Old gum, trodden flat
    for (let i = 0; i < 46; i++) {
      g.fillStyle = dark(0.24 + r() * 0.24);
      g.beginPath();
      g.ellipse((CURB + 2 + r() * (half * 2 - 4)) * PX, r() * h, 2 + r() * 3, 2 + r() * 2.4, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    // Hairline cracks, each with a pale lip
    for (let i = 0; i < 4; i++) {
      const j = r() < 0.5 ? 0 : 1, slab = Math.floor(r() * COUNT);
      let x = (CURB + j * half) * PX + r() * half * PX, y = slab * SLAB * PX;
      let lean = (r() - 0.5) * 1.6;
      const pts = [[x, y]];
      while (y < (slab + 1) * SLAB * PX) {
        lean += (r() - 0.5) * 0.9;
        x += lean * 7;
        y += 5 + r() * 9;
        x = Math.max((CURB + j * half) * PX, Math.min((CURB + (j + 1) * half) * PX, x));
        pts.push([x, y]);
      }
      for (const [off, colour, wide] of [[2, pale(0.22), 1.6], [0, dark(0.6), 2.5]]) {
        g.strokeStyle = colour;
        g.lineWidth = wide;
        g.lineJoin = 'round';
        g.beginPath();
        pts.forEach(([a, b], k) => (k ? g.lineTo(a + off, b) : g.moveTo(a + off, b)));
        g.stroke();
      }
    }
    // A chipped corner or two
    for (let i = 0; i < 3; i++) {
      const x = (CURB + half) * PX, y = Math.floor(1 + r() * (COUNT - 1)) * SLAB * PX, e = r() < 0.5 ? -1 : 1;
      g.fillStyle = dark(0.34);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + e * (14 + r() * 16), y);
      g.lineTo(x + e * (5 + r() * 6), y + 7 + r() * 8);
      g.lineTo(x, y + 12 + r() * 14);
      g.fill();
    }
    // Iron water-valve cover
    if (n !== 1) {
      const x = (CURB + half * (n ? 0.55 : 1.4)) * PX, y = (Math.floor(r() * COUNT) + 0.5) * SLAB * PX, d = 4.6 * PX;
      blot(x, y, d * 1.7, d * 1.7, dark, 0.4);
      g.fillStyle = 'rgba(48,46,46,0.92)';
      g.beginPath();
      g.arc(x, y, d, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(150,146,138,0.55)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, d * 0.8, 0, Math.PI * 2);
      g.stroke();
      for (let k = -2; k <= 2; k++) {
        g.fillStyle = 'rgba(128,124,118,0.5)';
        g.fillRect(x - d * 0.55, y + k * d * 0.24 - 1.5, d * 1.1, 3);
      }
    }
    return c;
  }

  // Far away the walk is squashed much more along its length than across it, so
  // the smaller copies are too. That keeps the speckle from shimmering.
  function shrink(from, w, h) {
    let c = from;
    while (c.width > w || c.height > h) {
      const next = canvas(Math.max(w, c.width >> 1), Math.max(h, c.height >> 1)), g = next.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(c, 0, 0, next.width, next.height);
      c = next;
    }
    return c;
  }

  const made = [];
  function sheet(n) {
    if (made[n]) return made[n];
    const big = paint(n), w = big.width, h = big.height;
    return (made[n] = [big, shrink(big, w, h >> 1), shrink(big, w >> 1, h >> 2), shrink(big, w >> 2, h >> 3), shrink(big, w >> 2, h >> 4)]);
  }

  // seat(across, z): a spot on this side's walk on screen, across in units from
  // the edge of the road. from/to: distances ahead of the camera at camZ. fine:
  // how short the pieces are; shorter bends less at the edges but costs more.
  function draw(ctx, { side, seat, camZ, from, to, right, dots, fine = 0.00022, alpha = 1 }) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    let rel = from;
    let a = seat(0, camZ + rel), b = seat(WIDE, camZ + rel);
    while (rel < to) {
      const z0 = camZ + rel;
      const tile = Math.floor(z0 / LONG);
      // Short pieces up close, where the walk widens fastest
      const next = Math.min(rel + Math.max(0.6, rel * rel * fine), (tile + 1) * LONG - camZ + 0.001, to);
      const z1 = camZ + next;
      const c = seat(0, z1), d = seat(WIDE, z1);
      const seen = side < 0 ? Math.max(a.x, c.x) > 0 : Math.min(a.x, c.x) < right;
      if (seen && a.y > c.y) {
        const pick = ((Math.imul(tile, 7) + (side > 0 ? 5 : 0)) % SHEETS + SHEETS) % SHEETS;
        const squash = (a.y - c.y) * dots / ((z1 - z0) * PX);
        const pics = sheet(pick);
        const pic = pics[squash > 0.7 ? 0 : squash > 0.35 ? 1 : squash > 0.17 ? 2 : squash > 0.08 ? 3 : 4];
        const v0 = (z0 - tile * LONG) / LONG * pic.height, v1 = Math.min(pic.height, (z1 - tile * LONG) / LONG * pic.height);
        const rows = v1 - v0;
        if (rows > 0.001) {
          // Split the difference between the near width and the far one
          const wx = (b.x - a.x + d.x - c.x) / 2, wy = (b.y - a.y + d.y - c.y) / 2;
          const ox = (a.x + b.x - wx) / 2, oy = (a.y + b.y - wy) / 2;
          const ex = (c.x + d.x - wx) / 2, ey = (c.y + d.y - wy) / 2;
          ctx.save();
          ctx.globalAlpha = alpha * Math.min(1, (to - rel) / (to * 0.6));
          ctx.transform(wx / pic.width, wy / pic.width, (ex - ox) / rows, (ey - oy) / rows, ox, oy);
          ctx.drawImage(pic, 0, v0, pic.width, rows, 0, 0, pic.width, rows);
          ctx.restore();
        }
      }
      rel = next;
      a = c;
      b = d;
    }
    ctx.restore();
  }

  // Asphalt: stone chips in tar, two darker tracks per lane where tyres have
  // polished it, oil down the middle of the lanes, cracks sealed with tar and a
  // patch or two. Laid over the paint as well, so the lines wear with the road.
  const TAR = { WIDE: 200, LONG: 260, PX: 7, SHEETS: 2, LANES: [-71, -21, 21, 71] };
  function* paintTar(n) { // in short steps, so painting never holds up a frame
    const r = rng(n * 131 + 29);
    const w = TAR.WIDE * TAR.PX, h = TAR.LONG * TAR.PX;
    const c = canvas(w, h), g = c.getContext('2d');
    const dark = (a) => `rgba(12,12,16,${a})`;
    const pale = (a) => `rgba(236,232,224,${a})`;
    const X = (u) => (u + TAR.WIDE / 2) * TAR.PX; // from the middle of the road

    // Tyre tracks and the oily strip between them, the same all along
    const strip = (mid, half, a) => {
      const s = g.createLinearGradient(X(mid - half), 0, X(mid + half), 0);
      for (const [t, k] of [[0, 0], [0.3, 0.8], [0.5, 1], [0.7, 0.8], [1, 0]]) s.addColorStop(t, dark(a * k));
      g.fillStyle = s;
      g.fillRect(X(mid - half), 0, half * 2 * TAR.PX, h);
    };
    for (const lane of TAR.LANES) {
      strip(lane - 11, 8, 0.15);
      strip(lane + 11, 8, 0.15);
      strip(lane, 5, 0.1);
    }

    // Uneven tar, light and dark. Kept off the ends, where sheets meet.
    const blot = (x, y, rx, ry, colour, a) => {
      g.save();
      g.translate(x, Math.max(ry, Math.min(h - ry, y)));
      g.scale(rx, ry);
      const s = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      s.addColorStop(0, colour(a));
      s.addColorStop(0.6, colour(a * 0.55));
      s.addColorStop(1, colour(0));
      g.fillStyle = s;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    };
    for (let i = 0; i < 60; i++) blot(r() * w, r() * h, 42 + r() * 150, 56 + r() * 210, r() < 0.6 ? dark : pale, 0.04 + r() * 0.07);
    for (let i = 0; i < 9; i++) blot(X(TAR.LANES[Math.floor(r() * 4)] + (r() - 0.5) * 5), r() * h, 11 + r() * 20, 20 + r() * 42, dark, 0.16 + r() * 0.16);

    // A trench dug up and filled in again
    const px = X(n ? 30 : -84), py = h * (n ? 0.22 : 0.58), pw = (n ? 34 : 46) * TAR.PX, ph = (n ? 62 : 40) * TAR.PX;
    g.fillStyle = dark(0.2);
    g.fillRect(px, py, pw, ph);
    g.strokeStyle = dark(0.5);
    g.lineWidth = 5;
    g.strokeRect(px, py, pw, ph);

    // Fine wear along the way everyone drives, which still shows at speed
    for (let i = 0; i < 900; i++) {
      const long = (18 + r() * 70) * TAR.PX, y = r() * (h - long);
      const s = g.createLinearGradient(0, y, 0, y + long), ink = r() < 0.5 ? pale : dark, a = ink === pale ? 0.03 + r() * 0.06 : 0.06 + r() * 0.1;
      s.addColorStop(0, ink(0));
      s.addColorStop(0.5, ink(a));
      s.addColorStop(1, ink(0));
      g.fillStyle = s;
      g.fillRect(r() * w, y, 1.5 + r() * 4, long);
    }
    yield;

    // The stones
    for (let i = 0; i < 120000; i++) {
      if (i % 8000 === 7999) yield;
      const s = 1.2 + r() * r() * r() * 3.6, light = r() < 0.54;
      g.fillStyle = light ? pale(0.05 + r() * r() * 0.32) : dark(0.12 + r() * 0.28);
      g.fillRect(r() * w, r() * h, s, s * (0.7 + r() * 0.5));
    }

    // Cracks, some wandering along the road and some across, sealed with tar
    const crack = (x, y, along, long, wide, a) => {
      let lean = 0;
      const pts = [[x, y]];
      for (let gone = 0; gone < long;) {
        const step = 10 + r() * 20;
        lean = lean * 0.8 + (r() - 0.5) * 1.1;
        if (along) { x += lean * step * 0.7; y += step; } else { x += step; y += lean * step * 0.7; }
        if (y < 8 || y > h - 8 || x < 0 || x > w) break;
        pts.push([x, y]);
        gone += step;
      }
      g.lineJoin = g.lineCap = 'round';
      for (const [colour, more, off] of [[pale(a * 0.16), 2.5, 1.5], [dark(a), 0, 0]]) {
        g.strokeStyle = colour;
        g.lineWidth = wide + more;
        g.beginPath();
        pts.forEach(([p, q], k) => (k ? g.lineTo(p + off, q + off) : g.moveTo(p + off, q + off)));
        g.stroke();
      }
    };
    for (let i = 0; i < 3; i++) crack(X(-90 + r() * 180), h * (0.05 + r() * 0.5), true, h * (0.2 + r() * 0.35), 5 + r() * 4, 0.5);
    for (let i = 0; i < 3; i++) crack(X(-96 + r() * 110), h * (0.1 + r() * 0.8), false, w * (0.2 + r() * 0.4), 5 + r() * 4, 0.46);
    for (let i = 0; i < 9; i++) crack(r() * w, h * (0.05 + r() * 0.85), r() < 0.5, 80 + r() * 220, 2.2, 0.5);
    return c;
  }

  // Smaller copies, squashed separately across and along. Squashing it along the
  // road is also what the eye does at speed, so fast driving uses those copies
  // too: the stones run together into streaks instead of flickering.
  const tar = [];
  let tarSince = 0; // when the last sheet was ready; until then the road stays plain
  function tarAt(n, across, along) {
    const kept = tar[n];
    const row = kept[across] || (kept[across] = []);
    return row[along] || (row[along] = shrink(kept[0][0], (TAR.WIDE * TAR.PX) >> across, (TAR.LONG * TAR.PX) >> along));
  }

  // Laid in strips that meet under the painted lines, so each one leans its own
  // way toward the horizon, and in slices that start on whole rows of the screen,
  // so no seams show. seat(across, z): across in units from the middle of the
  // road. travel: road units covered since the last frame.
  const CUTS = [-100, -42, 0, 42, 100];
  function asphalt(ctx, { seat, camZ, from, to, dots, travel = 0, fine = 0.0002, alpha = 1 }) {
    if (!tarSince) return;
    alpha *= Math.min(1, (performance.now() - tarSince) / 700);
    const m = ctx.getTransform();
    const line = (z, whole) => CUTS.map((u) => {
      const p = seat(u, z);
      const y = m.b * p.x + m.d * p.y + m.f;
      return { x: m.a * p.x + m.c * p.y + m.e, y: whole ? Math.round(y) : y, scale: p.scale };
    });
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    let rel = from, near = line(camZ + rel, true);
    while (rel < to) {
      const z0 = camZ + rel, tile = Math.floor(z0 / TAR.LONG + 1e-6);
      const next = Math.min(rel + Math.max(0.5, rel * rel * fine), (tile + 1) * TAR.LONG - camZ, to);
      const z1 = camZ + next, far = line(z1, true);
      if (near[2].y - far[2].y < 1 && next < to && next < (tile + 1) * TAR.LONG - camZ) {
        // Less than a row high: take a longer slice
        fine *= 1.5;
        continue;
      }
      const wide = near[2].scale * dots / TAR.PX;                         // screen dots per sheet dot
      const tall = Math.min((near[2].y - far[2].y) / ((z1 - z0) * TAR.PX), 3.2 / (travel * TAR.PX || 1));
      const across = Math.max(0, Math.min(4, Math.floor(-Math.log2(wide) + 0.3)));
      const level = Math.max(0, Math.min(7, -Math.log2(Math.max(1e-3, tall)) + 0.3)), along = Math.floor(level);
      // Each copy melts into the next, so there is no line where they change
      const melt = along < 7 ? Math.max(0, (level - along - 0.5) * 2) : 0;
      for (const [more, share] of melt > 0.02 ? [[0, 1 - melt], [1, melt]] : [[0, 1]]) {
        const pic = tarAt(((tile % TAR.SHEETS) + TAR.SHEETS) % TAR.SHEETS, across, along + more);
        const v0 = Math.max(0, (z0 - tile * TAR.LONG) / TAR.LONG * pic.height);
        const rows = Math.min(pic.height, (z1 - tile * TAR.LONG) / TAR.LONG * pic.height) - v0;
        if (rows <= 0.0005) continue;
        // Every other pair is turned over, so the same patch is slow to return
        const turn = Math.floor(tile / TAR.SHEETS) & 1, k = pic.width / TAR.WIDE;
        ctx.globalAlpha = alpha * share * Math.min(1, (to - rel) / (to * 0.6));
        for (let i = 0; i < CUTS.length - 1; i++) {
          const a = near[i], b = near[i + 1], c = far[i], d = far[i + 1];
          if (a.y <= c.y && b.y <= d.y) continue;
          const u = CUTS[i] + TAR.WIDE / 2, w = (CUTS[i + 1] - CUTS[i]) * k;
          const wx = (b.x - a.x + d.x - c.x) / 2, wy = (b.y - a.y + d.y - c.y) / 2;
          const ox = (a.x + b.x - wx) / 2, oy = (a.y + b.y - wy) / 2, ex = (c.x + d.x - wx) / 2, ey = (c.y + d.y - wy) / 2;
          ctx.setTransform(wx / w, wy / w, (ex - ox) / rows, (ey - oy) / rows, ox, oy);
          if (turn) {
            ctx.transform(-1, 0, 0, 1, w, 0);
            ctx.drawImage(pic, (TAR.WIDE - u) * k - w, v0, w, rows, 0, 0, w, rows);
          } else ctx.drawImage(pic, u * k, v0, w, rows, 0, 0, w, rows);
        }
      }
      rel = next;
      near = far;
    }
    ctx.restore();
  }

  // Paint the sheets while the page is idle, so a drive never waits for them.
  function paintQuietly() {
    const later = root.requestIdleCallback ? (f) => root.requestIdleCallback(f, { timeout: 2500 }) : (f) => setTimeout(f, 90);
    let n = 0, tarring = null;
    const next = () => {
      if (n < TAR.SHEETS) {
        tarring = tarring || paintTar(n);
        const step = tarring.next();
        if (!step.done) return later(next);
        tar[n] = [[step.value]];
        tarring = null;
        for (let along = 1; along < 8; along++) tarAt(n, 0, along);
        if (n === TAR.SHEETS - 1) tarSince = performance.now();
      } else if (n < TAR.SHEETS + SHEETS) sheet(n - TAR.SHEETS);
      else return;
      n++;
      later(next);
    };
    later(next);
  }

  root.Pavement = { draw, asphalt, sheet, WIDE, SLAB, CURB, LONG };
  if (document.readyState === 'complete') paintQuietly();
  else root.addEventListener('load', paintQuietly, { once: true });
})(window);

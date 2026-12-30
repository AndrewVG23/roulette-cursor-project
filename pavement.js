// Night Drive sidewalks. The wear on the concrete (speckle, stains, cracks,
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

  // Paint the sheets while the page is idle, so a drive never waits for them.
  function paintQuietly() {
    const later = root.requestIdleCallback ? (f) => root.requestIdleCallback(f, { timeout: 2500 }) : (f) => setTimeout(f, 90);
    let n = 0;
    const next = () => {
      if (n >= SHEETS) return;
      sheet(n++);
      later(next);
    };
    later(next);
  }

  root.Pavement = { draw, sheet, WIDE, SLAB, CURB, LONG };
  if (document.readyState === 'complete') paintQuietly();
  else root.addEventListener('load', paintQuietly, { once: true });
})(window);

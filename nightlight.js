// One light for the whole Night Drive. The ground is drawn in its daytime
// colours, then a small picture of the light falling on it is laid over the top
// and multiplied in: dim blue night, warm pools under the street lamps, shop
// windows spilling onto the sidewalk and your own low beams. Asphalt, concrete,
// grass and sand all get the same light. Cars and buildings ask the same lamps.
(function (root) {
  'use strict';

  const HAZE = [64, 60, 63];        // the glow over the city, where all distance ends
  const NIGHT = [98, 103, 122];     // light left where no lamp reaches
  const LAMP = [255, 196, 132];
  const GLOW = [255, 226, 168];     // many lamps together, spread thin
  const SHOP = [255, 184, 112];
  const BEAM = [255, 238, 208];
  const REACH = 448;                // how far along the street one lamp carries
  const WIDE = 128;                 // and how far across it, in road units
  const COLS = 288;
  const PAD = 40;

  let sheet = null;
  let g = null;

  function pool(at, x, z, wide, long, near, rgb, a) {
    // Seen low across the ground a round pool is a flat oval, longer toward you
    const z0 = Math.max(near, z - long), z1 = z + long;
    if (z1 <= z0) return;
    const front = at(x, z0), back = at(x, z1), mid = at(x, Math.max(z0, z));
    const ry = (front.y - back.y) / 2;
    if (!(ry > 0.4)) return;
    const cy = (front.y + back.y) / 2, rx = wide * (front.scale + back.scale) / 2;
    g.save();
    g.translate(mid.x, cy);
    g.scale(rx, ry);
    const fy = Math.max(-0.85, Math.min(0.85, (mid.y - cy) / ry));
    const glow = g.createRadialGradient(0, fy, 0, 0, 0, 1);
    for (const [t, k] of [[0, 1], [0.25, 0.72], [0.5, 0.38], [0.75, 0.12], [1, 0]]) glow.addColorStop(t, `rgba(${rgb},${(a * k).toFixed(3)})`);
    g.fillStyle = glow;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }

  // How much lamplight reaches a spot along the street from each side. Every
  // lamp swells and fades over several lamp gaps, so together they add up to a
  // steady level and nothing blinks as you drive under them.
  function steady(lamps, z, side) {
    let sum = 0;
    for (const l of lamps) {
      if (l.x * side < 0) continue;
      const t = Math.abs(l.z - z) / REACH;
      if (t < 1) sum += 0.5 + 0.5 * Math.cos(Math.PI * t);
    }
    return Math.min(1, sum / 2);
  }

  // That steady light as a soft-edged band down one side of the street
  function band(o, side, near, a) {
    if (a < 0.01) return;
    const mid = side * 0.95, spots = [];
    for (let i = 0; i <= 9; i++) spots.push(near + 1000 * (i / 9) ** 2);
    // Whole steps of plain colour: see-through layers round off into stripes.
    // Far off the haze has already taken over, so no fade is needed.
    const layers = 8;
    g.fillStyle = `rgb(${GLOW.map((c) => Math.round(c * a / layers))})`;
    for (let n = 1; n <= layers; n++) {
      const half = WIDE / 100 * 1.5 * n / layers;
      g.beginPath();
      spots.forEach((z, i) => { const p = o.at(mid - half, z); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); });
      for (let i = spots.length - 1; i >= 0; i--) { const p = o.at(mid + half, spots[i]); g.lineTo(p.x, p.y); }
      g.fill();
    }
  }

  // o: ctx, W, H, top (where the ground meets the sky), at(x, z) => screen spot,
  // clear(y) => 0 far .. 1 near, camZ, z, x (your car), lamps, shops [{x, z, half}]
  function ground(o) {
    const { ctx, W, H, top, at, camZ } = o;
    const wide = W + PAD * 2, tall = H + PAD - top;
    if (tall < 8) return;
    const k = COLS / wide, rows = Math.max(24, Math.ceil(tall * k));
    if (!sheet) { sheet = root.document.createElement('canvas'); g = sheet.getContext('2d'); }
    if (sheet.width !== COLS || sheet.height !== rows) { sheet.width = COLS; sheet.height = rows; }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    // Haze is already the right colour, so the light goes plain with distance
    const base = g.createLinearGradient(0, 0, 0, rows);
    for (const t of [0, 0.02, 0.05, 0.1, 0.18, 0.3, 0.5, 1]) {
      const n = o.clear(top + tall * t);
      base.addColorStop(t, `rgb(${NIGHT.map((c) => Math.round(255 + (c - 255) * n))})`);
    }
    g.fillStyle = base;
    g.fillRect(0, 0, COLS, rows);

    g.setTransform(k, 0, 0, rows / tall, PAD * k, -top * rows / tall);
    g.globalCompositeOperation = 'lighter';
    const near = camZ + 26;
    for (const side of [-1, 1]) band(o, side, near, 0.32 * steady(o.lamps, o.z, side));
    // Single pools only show well ahead, where they drift slowly, and melt into
    // the steady light long before you reach them
    for (const l of o.lamps) {
      const far = l.z - camZ;
      if (far < 300 || far > 1000) continue;
      const seen = Math.min(1, (far - 300) / 320);
      pool(at, l.x, l.z, WIDE, 95, near, LAMP, 0.42 * seen * seen * Math.min(1, (1000 - far) / 350));
    }
    for (const s of o.shops) {
      const far = s.z - camZ;
      if (far > 560) continue;
      pool(at, s.x, s.z, 50, s.half + 45, near, SHOP, 0.2 * Math.min(1, (560 - far) / 260));
    }
    // Low beams: two soft lobes that run together a few car lengths ahead
    for (const [ahead, half, spread, long, a] of [[70, 36, 0.13, 42, 0.36], [140, 56, 0.16, 80, 0.46], [270, 84, 0.18, 150, 0.4]]) {
      for (const side of [-1, 1]) pool(at, o.x + side * spread, o.z + ahead, half, long, near, BEAM, a);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sheet, -PAD, top, wide, tall);
    ctx.restore();
  }

  // How brightly something standing in the street is lit, about 0.4 to 1.
  function on(lamps, x, z, car) {
    let sum = 0.46;
    for (const side of [-1, 1]) sum += 0.2 * steady(lamps, z, side) * Math.max(0, 1 - Math.abs(x - side * 0.95) / 2.4);
    if (car) {
      const ahead = z - car.z;
      if (ahead > 20 && ahead < 320) sum += 0.34 * (1 - ahead / 320) * Math.max(0, 1 - Math.abs(x - car.x) / 0.9);
    }
    return Math.min(1, sum);
  }

  // A colour under that light: dim goes blue, bright stays true.
  const kept = new Map();
  function tint(hex, light) {
    const step = Math.round(light * 24), key = hex + step;
    let out = kept.get(key);
    if (out) return out;
    const n = parseInt(hex.slice(1), 16), k = step / 24;
    out = '#' + [[n >> 16 & 255, 0.96], [n >> 8 & 255, 0.98], [n & 255, 1.08]]
      .map(([c, cool]) => Math.min(255, Math.round(c * k * (cool + (1 - cool) * k))).toString(16).padStart(2, '0')).join('');
    if (kept.size > 1500) kept.clear();
    kept.set(key, out);
    return out;
  }

  root.NightLight = { HAZE, ground, on, tint };
})(window);

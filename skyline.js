/* The city beyond the street on the Night Drive. Every tower stands at its real
   place with its real outline and height, so it turns, steps back and slides
   behind its neighbours the way it does from a car. Built from
   assets/chicago-skyline.js; index.html says where the car is. */
(function () {
  'use strict';

  // Walls after dark: black steel, blue glass, pale glass, limestone, tan
  // brick, red brick, concrete, white stone, bronze
  const TONES = [[20, 23, 29], [31, 41, 55], [44, 53, 65], [70, 64, 57], [61, 52, 44], [58, 41, 36], [56, 56, 59], [80, 79, 79], [38, 33, 30]];
  const HAZE_CITY = [55, 50, 53], HAZE_LAKE = [27, 32, 44];
  const FLOOR = 3.7, BAY = 3.4, COLS = 64, ROWS = 128, PX = 4;
  const LAKE = 80 * Math.PI / 180; // the lake lies this way, east by north

  const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const ease = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const css = (c, k = 1) => `rgb(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)})`;
  function dice(seed) {
    let s = seed >>> 0 || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // Windows on clear film: offices keep whole runs of a floor on,
  // homes light up one room at a time. Each comes at full, half and quarter size.
  function windows(kind) {
    const c = sheet(COLS * PX, ROWS * PX), g = c.getContext('2d'), rnd = dice(kind ? 77123 : 40961);
    for (let r = 0; r < ROWS; r++) {
      let on = false, left = 0, tint = '';
      const busy = kind ? 0.3 : rnd() < 0.24 ? 0.72 : 0.16;
      for (let k = 0; k < COLS; k++) {
        if (left-- <= 0) {
          on = rnd() < busy;
          left = kind ? (rnd() < 0.35 ? 1 : 0) : 1 + (rnd() * 7 | 0);
          const t = rnd();
          tint = kind ? (t < 0.68 ? '255,205,138' : t < 0.9 ? '255,228,186' : '206,220,240') : (t < 0.6 ? '248,230,194' : t < 0.85 ? '224,232,236' : '255,208,142');
        }
        if (!on) {
          g.fillStyle = 'rgba(6,9,15,0.34)'; // dark glass
          g.fillRect(k * PX + 0.5, r * PX + 1, kind ? 2.4 : 3.2, 2);
          continue;
        }
        g.fillStyle = `rgba(${tint},${(0.45 + rnd() * 0.55).toFixed(2)})`;
        g.fillRect(k * PX + 0.5, r * PX + 1, kind ? 2.4 : 3.2, 2);
      }
    }
    const out = [c];
    for (let i = 0; i < 2; i++) {
      const from = out[i], small = sheet(from.width / 2, from.height / 2), m = small.getContext('2d');
      m.drawImage(from, 0, 0, small.width, small.height);
      // Halving thins the light out, so lay it down again
      m.globalAlpha = 0.6;
      m.drawImage(from, 0, 0, small.width, small.height);
      out.push(small);
    }
    return out;
  }

  // Soft round light, stretched to whatever shape is needed
  function puff(rgb) {
    const c = sheet(128, 64), g = c.getContext('2d');
    g.scale(1, 0.5);
    const f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    f.addColorStop(0, `rgba(${rgb},1)`); f.addColorStop(0.45, `rgba(${rgb},0.42)`); f.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = f; g.fillRect(0, 0, 128, 128);
    return c;
  }

  // route: the streets driven, as [[lat, lon], ...] lines to keep clear
  function create(data, route = []) {
    const towers = data.towers.map((t, i) => {
      const rnd = dice(i * 7919 + 13);
      for (let k = 0; k < 4; k++) rnd();
      const boxes = t.boxes.map(([o, z0, z1, top]) => {
        const p = [];
        for (let k = 0; k < o.length; k += 2) p.push([o[k], o[k + 1]]);
        const cx = p.reduce((a, q) => a + q[0], 0) / p.length, cy = p.reduce((a, q) => a + q[1], 0) / p.length;
        return { p, z0, z1, top, cx, cy };
      });
      // Lift motors and tanks on an ordinary flat roof
      if (boxes.length < 3 && !t.name && t.h > 45 && rnd() < 0.75) {
        const b = boxes[boxes.length - 1], k = 0.35 + rnd() * 0.3;
        boxes.push({ p: b.p.map(([x, y]) => [b.cx + (x - b.cx) * k, b.cy + (y - b.cy) * k]), z0: b.z1, z1: b.z1 + 4 + rnd() * 4, top: 1, cx: b.cx, cy: b.cy, plain: true });
      }
      const wide = Math.max(...boxes.flatMap((b) => b.p.map(([x, y]) => Math.hypot(x, y))));
      const shade = 0.86 + rnd() * 0.28, tone = TONES[t.tone].map((v) => v * shade);
      return { ...t, boxes, wide, tone, lit: 0.55 + rnd() * 0.45, seed: rnd() * 1e6 | 0, peak: Math.max(t.h, ...(t.masts || []).map((m) => m[3])) };
    });
    for (const [lat, lon, h] of data.spires) {
      const box = (r, z0, z1, top) => ({ p: [[-r, -r], [r, -r], [r, r], [-r, r]], z0, z1, top, cx: 0, cy: 0, plain: true });
      towers.push({ at: [lat, lon], h, peak: h, use: 1, boxes: [box(5, 0, h * 0.56, 1), box(4.6, h * 0.56, h, 0.04)], wide: 7, tone: TONES[4], lit: 0, seed: 1, small: true });
    }
    // The low city: roofs and trees for each real block, and trees in the parks
    const low = [], { s, w, size, cols, rows } = data.blocks;
    rows.forEach((row, r) => {
      for (let c = 0; c < cols; c++) {
        if (row[c] === ' ') continue;
        const park = row[c] === 'p', full = park ? 0 : +row[c], rnd = dice(r * 4099 + c * 131 + 7);
        for (let k = 0; k < 4; k++) rnd();
        const n = full > 1 ? 3 : full ? 2 : 0;
        for (let k = 0; k < n; k++) {
          const half = 10 + full * 1.6 + rnd() * 10;
          low.push({ e: (c + rnd()) * size, n: (r + rnd()) * size, half, h: 7 + rnd() * 6 + (rnd() < 0.18 ? 9 : 0), tone: TONES[[4, 5, 5, 3, 6][rnd() * 5 | 0]], tree: false, seed: rnd() * 1e6 | 0, lit: rnd() });
        }
        for (let k = park ? 4 : full < 6 ? 2 : 0; k > 0; k--) low.push({ e: (c + rnd()) * size, n: (r + rnd()) * size, half: 5 + rnd() * 5, h: 9 + rnd() * 6, tree: true, seed: rnd() * 1e6 | 0 });
      }
    });
    // Nothing stands in the road, or in front of the wheel at the end of Grand
    const M_LAT = 110540, M_LON = 82850, lines = [...route, [data.wheel, [data.wheel[0], -87.6145]]].flatMap((pts) => pts.slice(1).map((q, i) => [pts[i], q].map((p) => [(p[1] - w) * M_LON, (p[0] - s) * M_LAT])));
    const clear = low.filter((b) => lines.every(([p, q]) => {
      const dx = q[0] - p[0], dy = q[1] - p[1], f = clamp(((b.e - p[0]) * dx + (b.n - p[1]) * dy) / (dx * dx + dy * dy || 1));
      return Math.hypot(b.e - p[0] - dx * f, b.n - p[1] - dy * f) > b.half + 14;
    }));
    return { towers, low: clear, lowAt: [s, w], wheel: data.wheel, harborLight: data.harborLight, film: [windows(0), windows(1)], warm: puff('168,112,66'), dark: puff('8,13,24'), glint: puff('255,238,208') };
  }

  // v: { W, H, y (horizon), sway, focal, heading, here: [lat, lon], mLat, mLon,
  //      px (canvas dots per unit), lite, time, hide(tower) -> 0..1 }
  // Returns a job for step(), which paints it far to near a little at a time.
  function begin(ctx, sky, v) {
    const { W, H, y: base, focal, heading } = v, mid = W / 2 + v.sway;
    const up = H * 1.15, edge = Math.min(1.35, Math.atan((W / 2 + 70) / focal));
    const sinH = Math.sin(heading), cosH = Math.cos(heading);
    const across = (e, n) => {
      const deep = e * sinH + n * cosH, side = e * cosH - n * sinH;
      return mid + (deep > 8 ? side / deep : Math.sign(side) * 40) * focal;
    };

    // The city's own light on the low sky, and the dark over open water
    const loopE = (-87.631 - v.here[1]) * v.mLon, loopN = (41.882 - v.here[0]) * v.mLat;
    const glow = (img, bearing, wide, tall, a) => {
      const rel = wrap(bearing - heading);
      if (Math.abs(rel) > 1.5) return;
      const x = mid + Math.tan(Math.max(-1.3, Math.min(1.3, rel))) * focal;
      ctx.globalAlpha = a;
      ctx.drawImage(img, x - wide / 2, base - tall / 2, wide, tall);
    };
    glow(sky.dark, LAKE, focal * 3.4, H * 0.62, 0.62);
    glow(sky.warm, Math.atan2(loopE, loopN), focal * 2.6, H * 0.6, 0.3);
    glow(sky.warm, -Math.PI / 2, focal * 4, H * 0.34, 0.24);
    glow(sky.warm, 0, focal * 2.4, H * 0.24, 0.14);
    ctx.globalAlpha = 1;

    // Only what is near enough to matter, looked up again every 150 m or so
    const reach = v.lite ? 1000 : 1900, mark = sky.near;
    if (!mark || mark.reach !== reach || Math.hypot((mark.at[0] - v.here[0]) * v.mLat, (mark.at[1] - v.here[1]) * v.mLon) > 150) {
      const e0 = (v.here[1] - sky.lowAt[1]) * v.mLon, n0 = (v.here[0] - sky.lowAt[0]) * v.mLat;
      sky.near = { at: v.here, reach, low: sky.low.filter((b) => Math.hypot(b.e - e0, b.n - n0) < reach + 160) };
    }
    const least = v.lite ? 6 : 3, list = [];
    for (const t of sky.towers) {
      const e = (t.at[1] - v.here[1]) * v.mLon, n = (t.at[0] - v.here[0]) * v.mLat, dist = Math.hypot(e, n);
      if (dist < 120 || dist > 12500 || (t.small && dist > 3500)) continue;
      const deep = e * sinH + n * cosH, side = e * cosH - n * sinH;
      if (deep < 40) continue;
      const rel = Math.atan2(side, deep), half = Math.atan(t.wide / dist);
      if (Math.abs(rel) - half > edge) continue;
      const show = ease((dist - 130) / 110) * (1 - v.hide(t));
      if (show < 0.02) continue;
      // Near towers level off, so roofs and masts end below the title bar
      const most = H * 0.355 * t.h / t.peak, knee = most * 0.65, tall = up * Math.atan(t.h / dist);
      const h = tall <= knee ? tall : knee + (most - knee) * (1 - Math.exp((knee - tall) / (most - knee)));
      if (h < least) continue;
      const span = focal * t.wide / deep, x = mid + focal * side / deep;
      list.push({ t, e, n, dist, deep, show, k: h / t.h, top: base - h, x0: x - span, x1: x + span });
    }
    for (const b of sky.near.low) {
      const e = b.e + (sky.lowAt[1] - v.here[1]) * v.mLon, n = b.n + (sky.lowAt[0] - v.here[0]) * v.mLat;
      const deep = e * sinH + n * cosH, side = e * cosH - n * sinH;
      if (deep < 130 || deep > reach || Math.abs(side / deep) > W / 2 / focal + 0.1) continue;
      const x = mid + focal * side / deep, span = focal * b.half / deep, h = up * b.h / Math.hypot(deep, side);
      list.push({ low: b, dist: Math.hypot(deep, side), deep, show: ease((deep - 130) / 90), top: base - h, x0: x - span, x1: x + span });
    }
    list.sort((a, b) => a.dist - b.dist);

    // Walk outward from the car and leave out whatever nearer walls already hide
    const STEP = 6, roof = new Float32Array(Math.ceil((W + 200) / STEP)).fill(base + 1), seen = [];
    for (const it of list) {
      const a = Math.max(0, Math.floor((it.x0 + 100) / STEP)), z = Math.min(roof.length - 1, Math.ceil((it.x1 + 100) / STEP));
      const peak = it.t ? base - it.t.peak * it.k : it.top;
      let open = false;
      for (let i = a; i <= z && !open; i++) open = roof[i] > peak;
      if (!open) continue;
      seen.push(it);
      // Only a plain solid block is sure to cover its whole width
      if (it.t && it.show > 0.98 && it.t.boxes[0].top === 1 && !it.t.boxes[0].z0) {
        const xs = it.t.boxes[0].p.map(([px, py]) => across(it.e + px, it.n + py));
        const l = Math.ceil((Math.min(...xs) + 100) / STEP), r = Math.floor((Math.max(...xs) + 100) / STEP), y = base - it.t.boxes[0].z1 * it.k;
        for (let i = Math.max(0, l); i < Math.min(roof.length, r); i++) roof[i] = Math.min(roof[i], y);
      }
    }

    lakeLights(ctx, sky, v, across);
    const highest = seen.reduce((y, it) => (it.t ? Math.min(y, base - it.t.peak * it.k - 8) : y), base - 112);
    return { sky, v, across, seen, left: seen.length, top: Math.max(0, highest) };
  }

  // Paints for about ms milliseconds. True once the whole skyline is down.
  function step(ctx, job, ms = Infinity) {
    const { sky, v, across, seen } = job, end = performance.now() + ms;
    while (job.left > 0) {
      const it = seen[--job.left];
      if (it.low) paintLow(ctx, it, v.y, v);
      else paintTower(ctx, sky, it, v.y, v, across);
      if (job.left % 4 === 0 && performance.now() > end) break;
    }
    ctx.globalAlpha = 1;
    return job.left === 0;
  }

  function paint(ctx, sky, v) {
    const job = begin(ctx, sky, v);
    step(ctx, job);
    return job.top;
  }

  function air(it, v) {
    const lake = ease((Math.cos(v.heading - LAKE) - 0.2) / 0.7);
    return { far: 1 - Math.exp(-Math.max(0, it.dist - 250) / 5200), haze: mix(HAZE_CITY, HAZE_LAKE, lake) };
  }

  // The ground falls away below the horizon close to the car
  const drop = (it, v) => Math.min(v.H * 0.05, 6700 / it.deep);

  function paintLow(ctx, it, base, v) {
    const b = it.low, { far, haze } = air(it, v), w = it.x1 - it.x0, h = base - it.top, foot = drop(it, v);
    ctx.globalAlpha = it.show;
    if (b.tree) {
      ctx.fillStyle = css(mix([24, 25, 24], haze, far));
      const x = (it.x0 + it.x1) / 2, y = base - h * 0.56 + foot * 0.4, r = Math.min(w * 0.3, h * 0.36), lean = (b.seed % 7 - 3) * 0.04;
      ctx.beginPath();
      if (v.lite || h < 9) ctx.ellipse(x, y, w * 0.46, h * 0.44, 0, 0, Math.PI * 2);
      else for (const [dx, dy, s] of [[-0.3, 0.14, 0.86], [0.31, 0.1, 0.8], [lean, -0.26, 1], [0.02, 0.2, 0.95]]) {
        ctx.moveTo(x + dx * w + r * s, y + dy * h);
        ctx.arc(x + dx * w, y + dy * h, r * s, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.fillRect((it.x0 + it.x1) / 2 - w * 0.04, base - h * 0.2, w * 0.08, h * 0.2 + foot);
      return;
    }
    ctx.fillStyle = css(mix(b.tone, haze, far), 0.72);
    ctx.fillRect(it.x0, it.top, w, h + foot);
    if (h < 5 || v.lite) return;
    // A few rooms with the lights on
    const n = Math.min(6, 1 + w / 9 | 0);
    ctx.fillStyle = 'rgb(236,190,124)';
    for (let i = 0; i < n; i++) {
      const q = (b.seed >> i) & 15;
      if (q > 6) continue;
      ctx.globalAlpha = it.show * (0.25 + b.lit * 0.35) * (1 - far * 0.6);
      ctx.fillRect(it.x0 + w * (i + 0.35) / n, it.top + h * (q & 1 ? 0.28 : 0.56), Math.max(0.8, w * 0.05), Math.max(0.8, h * 0.12));
    }
  }

  function paintTower(ctx, sky, it, base, v, across) {
    const { t, k } = it, { far, haze } = air(it, v), body = mix(t.tone, haze, far * 0.85);
    const film = sky.film[t.use], floorPx = Math.max(FLOOR * k, v.focal * BAY / it.deep * 0.95) * v.px, size = floorPx > 3 ? 0 : floorPx > 1.4 ? 1 : 2;
    const pic = film[size], cell = PX / (1 << size);
    const boxes = t.boxes.length > 1
      ? [...t.boxes].sort((a, b) => (b.cx * it.e + b.cy * it.n) - (a.cx * it.e + a.cy * it.n) || a.z1 - b.z1) : t.boxes;
    ctx.globalAlpha = it.show;
    for (const b of boxes) {
      const y0 = b.z0 ? base - b.z0 * k : base + drop(it, v), y1 = base - b.z1 * k, h = y0 - y1;
      const n = b.p.length;
      for (let i = 0; i < n; i++) {
        const p = b.p[i], q = b.p[(i + 1) % n];
        // Walls run anticlockwise, so this one faces out to the right of p → q
        const ox = q[1] - p[1], oy = p[0] - q[0];
        if ((it.e + p[0]) * ox + (it.n + p[1]) * oy >= 0) continue;
        const xa = across(it.e + p[0], it.n + p[1]), xb = across(it.e + q[0], it.n + q[1]);
        const l = Math.min(xa, xb), w = Math.abs(xb - xa);
        if (w < 0.15) continue;
        // Moonlight and the lake sky from the south-east; the west sides are darkest
        const len = Math.hypot(ox, oy), face = 0.86 + 0.26 * ((ox * 0.8 - oy * 0.6) / len);
        ctx.fillStyle = css(body, face * (b.plain ? 0.85 : 1));
        if (b.top === 1) ctx.fillRect(l, y1, w + 0.4, h);
        else {
          const ta = across(it.e + b.cx + (p[0] - b.cx) * b.top, it.n + b.cy + (p[1] - b.cy) * b.top);
          const tb = across(it.e + b.cx + (q[0] - b.cx) * b.top, it.n + b.cy + (q[1] - b.cy) * b.top);
          ctx.beginPath(); ctx.moveTo(xa, y0); ctx.lineTo(xb, y0); ctx.lineTo(tb, y1); ctx.lineTo(ta, y1); ctx.closePath(); ctx.fill();
          if (t.braces && w > 7) braces(ctx, xa, xb, ta, tb, y0, y1, it.show * (1 - far));
        }
        if (b.plain || w < (v.lite ? 2.5 : 1.2) || h < 5) continue;
        const cols = Math.max(1, Math.round(len / BAY)), rows = Math.min(ROWS, Math.max(2, Math.round(Math.min((b.z1 - b.z0) / FLOOR, h / (v.focal * BAY / it.deep * 0.95)))));
        const c0 = (t.seed + i * 17) % Math.max(1, COLS - cols), r0 = (t.seed >> 5) % Math.max(1, ROWS - rows + 1);
        // Tapered walls keep their lights inside the narrow end
        const inset = b.top === 1 ? 0 : w * (1 - b.top) / 2;
        ctx.globalAlpha = it.show * t.lit * (1 - far * 0.55);
        ctx.drawImage(pic, c0 * cell, r0 * cell, Math.min(cols, COLS) * cell, rows * cell, l + inset, y1 + h * 0.012, w - inset * 2, h * 0.97);
        ctx.globalAlpha = it.show;
      }
    }
    if (t.masts) masts(ctx, it, base, v, across, far);
    if (t.light) crown(ctx, sky, it, base, across, far);
    // One slow red lamp on the tallest roofs, as pilots see them
    if (t.peak > 190 && !t.masts) {
      const x = across(it.e, it.n);
      ctx.globalAlpha = it.show * (1 - far * 0.5) * (0.35 + 0.3 * Math.sin(v.time * 1.6 + t.seed));
      ctx.fillStyle = 'rgb(226,64,52)';
      ctx.fillRect(x - 0.8, base - t.h * k - 1.6, 1.6, 1.6);
      ctx.globalAlpha = it.show;
    }
  }

  // Out on the water: the wheel at Navy Pier and the harbor lighthouse
  function lakeLights(ctx, sky, v, across) {
    const spot = (at) => {
      const e = (at[1] - v.here[1]) * v.mLon, n = (at[0] - v.here[0]) * v.mLat, dist = Math.hypot(e, n);
      const deep = e * Math.sin(v.heading) + n * Math.cos(v.heading);
      return deep > dist * 0.55 && dist > 250 ? { x: across(e, n), up: v.H * 1.15 * Math.atan(at[2] / dist), dist } : null;
    };
    const lamp = spot(sky.harborLight);
    if (lamp) {
      const beat = v.time ? Math.max(0, Math.sin(v.time * 1.25)) : 0.6;
      ctx.globalAlpha = 0.25 + 0.6 * beat * beat;
      ctx.fillStyle = 'rgb(238,86,66)';
      ctx.fillRect(lamp.x - 1, v.y - lamp.up - 1, 2, 2);
    }
    const wheel = spot(sky.wheel);
    if (!wheel) { ctx.globalAlpha = 1; return; }
    const r = wheel.up * 0.46, y = v.y - wheel.up + r;
    ctx.globalAlpha = 0.16;
    ctx.drawImage(sky.glint, wheel.x - r * 2, y - r * 2, r * 4, r * 4);
    // It faces the city, so from the street you see it nearly round
    ctx.save();
    ctx.translate(wheel.x, y);
    ctx.scale(0.92, 1);
    ctx.strokeStyle = 'rgb(226,218,204)';
    ctx.lineWidth = Math.max(0.5, r * 0.018);
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    for (let i = 0; i < 21; i++) {
      const a = i / 21 * Math.PI * 2 + v.time * 0.012;
      ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.stroke();
    ctx.globalAlpha = 0.86;
    ctx.lineWidth = Math.max(0.9, r * 0.045);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = Math.max(0.8, r * 0.05);
    ctx.beginPath(); ctx.moveTo(-r * 0.42, wheel.up - r); ctx.lineTo(0, 0); ctx.lineTo(r * 0.42, wheel.up - r); ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function braces(ctx, xa, xb, ta, tb, y0, y1, a) {
    ctx.strokeStyle = `rgba(112,120,132,${(0.42 * a).toFixed(2)})`;
    ctx.lineWidth = Math.max(0.6, Math.abs(xb - xa) * 0.025);
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const at = (x, t, f) => x + (t - x) * f, f = i / 5, g = (i + 1) / 5, ya = y0 + (y1 - y0) * f, yb = y0 + (y1 - y0) * g;
      ctx.moveTo(at(xa, ta, f), ya); ctx.lineTo(at(xb, tb, g), yb);
      ctx.moveTo(at(xb, tb, f), ya); ctx.lineTo(at(xa, ta, g), yb);
    }
    ctx.stroke();
  }

  function masts(ctx, it, base, v, across, far) {
    const { t, k } = it;
    for (const [x, y, z0, z1] of t.masts) {
      const at = across(it.e + x, it.n + y), w = Math.max(0.9, v.focal * 2.4 / it.deep), y1 = base - z1 * k, h = (z1 - z0) * k;
      ctx.globalAlpha = it.show * (1 - far * 0.5);
      ctx.fillStyle = t.light === 'masts' ? 'rgb(206,210,216)' : 'rgb(122,126,134)';
      ctx.fillRect(at - w / 2, y1 + h * 0.4, w, h * 0.6);
      ctx.fillRect(at - w / 4, y1, w / 2, h * 0.45);
      ctx.globalAlpha *= 0.45 + 0.35 * Math.sin(v.time * 1.6 + x);
      ctx.fillStyle = 'rgb(232,66,52)';
      ctx.fillRect(at - 0.9, y1 - 1, 1.8, 1.8);
    }
    ctx.globalAlpha = it.show;
  }

  // The lit tops people know the skyline by, kept low
  function crown(ctx, sky, it, base, across, far) {
    const { t, k } = it, a = it.show * (1 - far * 0.45), b = t.boxes.reduce((m, c) => (c.z1 > m.z1 && !c.plain ? c : m));
    const xs = b.p.map(([x, y]) => across(it.e + b.cx + (x - b.cx) * b.top, it.n + b.cy + (y - b.cy) * b.top));
    const l = Math.min(...xs), w = Math.max(...xs) - l, y = base - b.z1 * k, h = Math.min(t.h * k * 0.1, (b.z1 - b.z0) * k);
    const halo = (img, wide, tall, s) => { ctx.globalAlpha = a * s; ctx.drawImage(img, l + w / 2 - wide / 2, y + h / 2 - tall / 2, wide, tall); };
    const wash = (rgb, top, tall, s) => { ctx.globalAlpha = a * s; ctx.fillStyle = `rgb(${rgb})`; ctx.fillRect(l, y + top, w, tall); };
    if (t.light === 'band') wash('238,240,244', t.h * k * 0.02, Math.max(1, t.h * k * 0.016), 0.8);
    else if (t.light === 'top') wash('236,232,220', 0, h * 0.55, 0.34);
    else if (t.light === 'crown') { wash('240,214,164', 0, h, 0.34); halo(sky.glint, w * 2, h * 3, 0.14); }
    else if (t.light === 'gold') wash('214,164,74', 0, h, 0.5);
    else if (t.light === 'edge') wash('232,234,240', 0, Math.max(1, h * 0.12), 0.6);
    else if (t.light === 'flood') { ctx.globalAlpha = a * 0.2; ctx.fillStyle = 'rgb(244,232,204)'; const q = t.boxes[0].p.map(([x, z]) => across(it.e + x, it.n + z)), ql = Math.min(...q); ctx.fillRect(ql, base - t.boxes[0].z1 * k, Math.max(...q) - ql, t.boxes[0].z1 * k); wash('246,236,212', 0, h, 0.4); }
    else if (t.light === 'beacon') { wash('244,228,190', 0, Math.max(1, h * 0.3), 0.5); halo(sky.glint, w * 1.6, h * 2, 0.16); }
    else if (t.light === 'lanterns') {
      for (const f of [0.08, 0.92]) { ctx.globalAlpha = a * 0.6; ctx.fillStyle = 'rgb(246,220,166)'; ctx.fillRect(l + w * f - w * 0.07, y - h * 0.4, w * 0.14, h * 0.4); }
    }
    ctx.globalAlpha = it.show;
  }

  window.Skyline = { create, begin, step, paint };
})();

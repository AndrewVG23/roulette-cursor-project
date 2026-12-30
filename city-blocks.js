// Night Drive street fronts. Turns the real buildings, businesses and cross
// streets in assets/chicago-blocks.js into solid walls along the road.
//
// Units are the road's: x is lateral (1 = half the road), y is height, z is
// distance along the route. Everything is painted once into a small picture
// per building, then laid onto the wall in thin slices.
(function (root) {
  'use strict';

  const GROUND = 30;   // height of the street floor
  const FLOOR = 11;    // every floor above it
  const BAY = 14;      // width of one window bay
  const FACE = 1.78;   // lot line
  const PX = { floor: 14, bay: 14, ground: 38 };
  const SEE = 1500;
  const KEEP = 130;    // pictures held at once
  const HAZE = '64,60,63';

  // wall, trim, glass, window style
  const LOOKS = {
    brick: ['#543229', '#7a6552', '#161a22', 'hole'],
    tan: ['#665540', '#85745b', '#171b22', 'hole'],
    limestone: ['#747066', '#928d80', '#181c24', 'hole'],
    granite: ['#6b5148', '#8a7064', '#15181f', 'arch'],
    concrete: ['#5d5b57', '#777469', '#1a2029', 'band'],
    glass: ['#26343f', '#3f5260', '#1a2731', 'curtain'],
    darkglass: ['#1d2329', '#353d44', '#141b22', 'curtain'],
    steel: ['#131417', '#2c2e33', '#18202a', 'curtain'],
    bronze: ['#54392b', '#6e4d3a', '#1d1a1a', 'curtain'],
    parking: ['#55534f', '#6d6a64', '#0d0e11', 'deck'],
    vacant: ['#4a4238', '#5f5547', '#4b3d2c', 'board']
  };
  const SIGNS = {
    bar: ['#1d2a22', '#ead9a8'], food: ['#3a1f1b', '#f0e2c6'], hotel: ['#20232c', '#e8e2d2'],
    shop: ['#24282d', '#e6e3dc'], car: ['#1b1d21', '#dfe3e6'], church: ['#4d4a42', '#efe9da']
  };
  const AWNINGS = { bar: '#27402f', food: '#5d2a24', shop: '#2c3946' };

  function seeded(n) {
    let s = (n * 2654435761) >>> 0 || 1;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  function create(data) {
    const lots = data.lots.map((r, i) => {
      const [z0, z1, side, floors, set, depth, look, roof, home, name] = r;
      return { block: true, id: i, z: z0, z0, z1, side, floors, set, depth, look, roof, home, name, h: GROUND + Math.max(0, floors - 1) * FLOOR, shops: [] };
    });
    const shops = data.shops.map(([z, side, half, name, kind, addr]) => ({ z, side, half, name, kind, addr }));
    for (const s of shops) {
      const lot = lots.find((l) => l.side === s.side && l.z0 <= s.z + 1 && l.z1 >= s.z - 1);
      if (lot) { s.set = lot.set; lot.shops.push(s); }
    }
    // Furthest first, so a nearer sign covers the ones behind it
    for (const l of lots) l.shops.sort((a, b) => b.z - a.z);
    // The near end of a wall only shows where the next building is lower,
    // further back, or missing.
    for (const l of lots) {
      const near = lots.find((k) => k !== l && k.side === l.side && Math.abs(k.z1 - l.z0) < 7);
      l.endFrom = near && near.set <= l.set + 0.05 ? near.h : 0;
    }
    const cross = data.cross.map(([z, label, no, left]) => ({ cross: true, z, label, no, left: !!left }));
    const subway = data.subway.map(([z, side]) => ({ z, side }));
    const mich = cross.find((c) => c.z > 23356 && /Michigan/.test(c.label));
    const made = { lots, shops, cross, subway, over: mich ? [{ over: true, z: mich.z - 24, z1: mich.z + 24 }] : [], pictures: new Map() };
    const fonts = root.document && root.document.fonts;
    if (fonts && fonts.load) fonts.load('700 20px "General Sans"').then(() => letteringIn(made), () => letteringIn(made));
    return made;
  }

  // One picture per wall: the front, or the plain end that faces the driver.
  function picture(city, l, end, v) {
    const key = l.id * 2 + (end ? 1 : 0);
    let pic = city.pictures.get(key);
    // After a change of detail the old picture stays up until its turn comes
    if (pic && (pic.fine === v.fine || v.made >= 3)) {
      city.pictures.delete(key);
      city.pictures.set(key, pic);
      return pic;
    }
    // A few new pictures a frame; until its turn comes a wall is one flat colour
    if (v.made >= 3 && city.started > 3) return { fill: (LOOKS[l.look] || LOOKS.tan)[0] };
    v.made = (v.made || 0) + 1;
    const wide = end ? l.depth * 100 : l.z1 - l.z0;
    const bays = Math.max(2, Math.min(end ? 9 : 26, Math.round(wide / BAY)));
    const w = bays * PX.bay, h = PX.ground + (l.floors - 1) * PX.floor;
    const c = root.document.createElement('canvas');
    const fine = Math.min(v.fine, Math.max(0.6, Math.sqrt(1.1e6 / (w * h))));
    c.width = Math.ceil(w * fine);
    c.height = Math.ceil(h * fine);
    const g = c.getContext('2d');
    g.scale(c.width / w, c.height / h);
    const [wall, trim, glass, style] = LOOKS[l.look] || LOOKS.tan;
    const rnd = seeded(l.id * 2 + 11 + (end ? 1 : 0));
    g.fillStyle = wall;
    g.fillRect(0, 0, w, h);
    // Weathering: slightly different courses, darker toward the roof
    for (let y = 0; y < h; y += 7) {
      g.fillStyle = `rgba(0,0,0,${(rnd() * 0.07).toFixed(3)})`;
      g.fillRect(0, y, w, 7);
    }
    // Anything that glows is kept back and painted after the night goes on
    const glows = [];
    const glow = (colour, x, y, wide, high, a = 1, bar = false) => glows.push([colour, x, y, wide, high, a, bar]);
    const lit = l.look === 'vacant' ? 0 : l.home ? 0.27 : 0.15;
    const warm = ['#c99a58', '#b98a52', '#d6b27a', '#8f7a5c', '#a7a08c'];
    for (let f = 1; f < l.floors; f++) {
      const y = h - PX.ground - f * PX.floor;
      if (style === 'band') {
        g.fillStyle = trim;
        g.fillRect(0, y + PX.floor - 3, w, 3);
      } else if (style === 'curtain') {
        g.fillStyle = trim;
        g.fillRect(0, y + PX.floor - 1.5, w, 1.5);
      } else if (style === 'deck') {
        g.fillStyle = glass;
        g.fillRect(0, y + 2, w, PX.floor - 7);
        g.fillStyle = 'rgba(214,190,140,0.16)';
        g.fillRect(0, y + 2, w, 2);
        continue;
      }
      for (let b = 0; b < bays; b++) {
        const x = b * PX.bay, on = rnd() < lit;
        const inset = style === 'curtain' ? 1 : style === 'band' ? 1.5 : 3.5;
        const ww = PX.bay - inset * 2, wy = y + (style === 'curtain' ? 1 : 2), wh = style === 'curtain' ? PX.floor - 3 : style === 'band' ? PX.floor - 6 : PX.floor - 5;
        const shine = on ? [warm[(rnd() * warm.length) | 0], 0.6 + rnd() * 0.4] : null;
        if (on && style !== 'arch') glow(shine[0], x + inset, wy, ww, wh, shine[1], style === 'hole' || style === 'board');
        g.fillStyle = on && style === 'arch' ? shine[0] : glass;
        if (style === 'arch') {
          g.beginPath();
          g.arc(x + PX.bay / 2, wy + ww / 2, ww / 2, Math.PI, 0);
          g.lineTo(x + inset + ww, wy + wh + 1);
          g.lineTo(x + inset, wy + wh + 1);
          g.fill();
        } else g.fillRect(x + inset, wy, ww, wh);
        g.globalAlpha = 1;
        if (!on) {
          g.fillStyle = 'rgba(150,170,195,0.10)';
          g.fillRect(x + inset, wy, ww, 2);
        }
        if (style === 'hole' || style === 'board') {
          g.fillStyle = trim;
          g.fillRect(x + inset - 1, wy + wh, ww + 2, 1.2);
          g.fillStyle = 'rgba(0,0,0,0.35)';
          g.fillRect(x + PX.bay / 2 - 0.5, wy, 1, wh);
        }
      }
    }
    // Street floor
    const gy = h - PX.ground;
    g.fillStyle = trim;
    g.fillRect(0, gy, w, 3);
    if (end) {
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillRect(0, gy + 3, w, PX.ground);
    } else if (l.look === 'vacant') {
      for (let b = 0; b < bays; b++) {
        g.fillStyle = b % 2 ? '#5a4a34' : '#54452f';
        g.fillRect(b * PX.bay + 1.5, gy + 9, PX.bay - 3, PX.ground - 13);
      }
    } else if (l.look === 'parking') {
      g.fillStyle = '#0c0d10';
      g.fillRect(3, gy + 10, w - 6, PX.ground - 10);
      g.fillStyle = 'rgba(214,190,140,0.2)';
      g.fillRect(3, gy + 10, w - 6, 3);
    } else {
      const small = l.home && l.floors < 7;
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.fillRect(0, gy + 3, w, PX.ground);
      const door = (bays / 2) | 0;
      for (let b = 0; b < bays; b++) {
        const x = b * PX.bay;
        const open = small ? rnd() < 0.3 : b === door || (!l.home && rnd() < 0.5);
        g.fillStyle = '#1b2027';
        const pane = small ? [x + 4, gy + 11, PX.bay - 8, 13] : [x + 1.5, gy + 11, PX.bay - 3, PX.ground - 14];
        g.fillRect(...pane);
        if (open && b !== door) glow('#b38c58', ...pane, 0.85);
        if (b === door) {
          g.fillStyle = small ? '#2a1a14' : '#c39e68';
          g.fillRect(x + 4, gy + 14, PX.bay - 8, PX.ground - 14);
          if (!small) glow('#d8b27a', x + 4, gy + 14, PX.bay - 8, PX.ground - 14);
        }
      }
      for (const s of l.shops) {
        const mid = (s.z - l.z0) / (l.z1 - l.z0) * w, hw = s.half / (l.z1 - l.z0) * w;
        g.fillStyle = '#121418';
        g.fillRect(mid - hw, gy + 3, hw * 2, PX.ground - 3);
        const n = Math.max(2, Math.round(hw / 6));
        for (let i = 0; i < n; i++) {
          glow(i === (n >> 1) ? '#8e7048' : ['#d2a566', '#deb478', '#c09764'][i % 3], mid - hw + 1.5 + i * (hw * 2 - 3) / n, gy + 16, (hw * 2 - 3) / n - 1.2, PX.ground - 19);
        }
        for (let i = 0; i < n * 2; i++) glow('#14100e', mid - hw + 2 + rnd() * (hw * 2 - 5), h - 9 - rnd() * 6, 2.4, 9, 0.45);
      }
    }
    if (l.roof === 'cornice' || l.roof === 'mansard') {
      g.fillStyle = trim;
      g.fillRect(0, 0, w, 4);
      g.fillStyle = 'rgba(0,0,0,0.4)';
      g.fillRect(0, 4, w, 1.5);
      for (let x = 1; x < w; x += 5) g.fillRect(x, 1.5, 2, 2.5);
    }
    // Night: street lamps reach the first few floors, the rest is dim and blue
    const span = Math.max(h, 190), night = g.createLinearGradient(0, h, 0, h - span);
    const dim = end ? 0.8 : 1;
    for (const [px, r, gr, b] of [[0, 255, 226, 190], [34, 240, 210, 178], [78, 186, 172, 164], [140, 138, 142, 160], [190, 122, 130, 156]]) {
      night.addColorStop(px / span, `rgb(${[r, gr, b].map((c) => Math.round(c * dim))})`);
    }
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = night;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
    for (const [colour, x, y, wide, high, a, bar] of glows) {
      g.globalAlpha = a;
      g.fillStyle = colour;
      g.fillRect(x, y, wide, high);
      if (!bar) continue;
      g.fillStyle = 'rgba(20,14,10,0.55)';
      g.fillRect(x + wide / 2 - 0.5, y, 1, high);
    }
    g.globalAlpha = 1;
    pic = { c, w: c.width, h: c.height, fine: v.fine };
    city.pictures.set(key, pic);
    if (city.pictures.size > KEEP) city.pictures.delete(city.pictures.keys().next().value);
    return pic;
  }

  // Paint the next walls before they come into view, one a frame
  function warm(city, v, ahead) {
    city.started = (city.started || 0) + 1;
    if (v.made) return;
    for (const l of city.lots) {
      if (city.pictures.has(l.id * 2)) continue;
      const s = ahead(l.z0);
      if (s > 0 && s < v.see + 450) { picture(city, l, false, v); return; }
    }
  }

  // Lay a picture on an upright wall. a and b run along the foot of the wall.
  // Each slice leans with the wall, so a few wide ones do the work of many.
  function hang(v, pic, ends, y0, y1, sx0, sx1, haze, share) {
    const { ctx, base: B } = v;
    const pts = ends.map((p) => ({ x: p.x, top: p.y - y1 * p.scale, foot: p.y - y0 * p.scale, u: p.u, k: p.scale }));
    let min = Infinity, max = -Infinity;
    for (const p of pts) { min = Math.min(min, p.x); max = Math.max(max, p.x); }
    if (max < 0 || min > v.W || max - min < 0.6) return;
    const outline = () => {
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.top) : ctx.moveTo(p.x, p.top)));
      for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i].x, pts[i].foot);
      ctx.closePath();
    };
    if (pic.fill) { ctx.fillStyle = pic.fill; outline(); ctx.fill(); }
    if (pic.c) {
      const sh = pic.h * (share || 1);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], span = b.x - a.x;
        if (Math.max(a.x, b.x) < 0 || Math.min(a.x, b.x) > v.W || Math.abs(span) < 0.2) continue;
        // How far the lean varies over the part in view, and how fast the wall recedes
        const seen = (p) => (Math.min(v.H, p.foot) - Math.max(0, p.top)) / (p.foot - p.top || 1);
        const change = Math.abs((a.foot - a.top) - (b.foot - b.top)) * Math.max(0, seen(a), seen(b));
        const recede = Math.abs(Math.log(b.k / a.k));
        const n = Math.max(1, Math.min(v.sharp > 1.5 ? 170 : 90, Math.ceil(Math.abs(span) / (3 + v.rough) * Math.max(1, v.sharp / 1.3)), Math.ceil(Math.max(change * v.sharp / (2.4 * v.rough), recede / (0.1 * v.rough)))));
        const slopeTop = (b.top - a.top) / span, slopeFoot = (b.foot - a.foot) / span;
        const ka = a.k, kb = b.k;
        for (let k = 0; k < n; k++) {
          const t0 = k / n, t1 = (k + 1) / n;
          const xa = a.x + span * t0, xb = a.x + span * t1;
          if (Math.max(xa, xb) < 0 || Math.min(xa, xb) > v.W) continue;
          // Equal steps on the wall are not equal steps on screen
          const w0 = ka + (kb - ka) * t0, w1 = ka + (kb - ka) * t1;
          const u0 = (a.u * ka + (b.u * kb - a.u * ka) * t0) / w0, u1 = (a.u * ka + (b.u * kb - a.u * ka) * t1) / w1;
          const sa = sx0 + (sx1 - sx0) * u0, sb = sx0 + (sx1 - sx0) * u1, s0 = Math.min(sa, sb), s1 = Math.max(sa, sb);
          const tm = (t0 + t1) / 2, top = a.top + (b.top - a.top) * tm, foot = a.foot + (b.foot - a.foot) * tm;
          const left = Math.min(xa, xb) - 0.35, width = Math.abs(xb - xa) + 0.7, tall = foot - top;
          // Lean to match a spot low in the part you can see: the sidewalk edge
          // is where a step would show most
          const seenTop = Math.max(0, top), low = seenTop + (Math.min(v.H, foot) - seenTop) * 0.75;
          const lean = slopeTop + (slopeFoot - slopeTop) * Math.max(0, Math.min(1, (low - top) / (tall || 1))), y = top - lean * width / 2;
          ctx.setTransform(B.a + B.c * lean, B.b + B.d * lean, B.c, B.d, B.a * left + B.c * y + B.e, B.b * left + B.d * y + B.f);
          ctx.drawImage(pic.c, s0, 0, Math.max(0.5, s1 - s0), sh, 0, 0, width, tall);
        }
      }
      ctx.setTransform(B);
    }
    if (haze > 0.03) {
      ctx.fillStyle = `rgba(${HAZE},${haze.toFixed(3)})`;
      outline();
      ctx.fill();
    }
  }

  function wallEnds(v, x, z0, z1) {
    // Close in, more points keep the wall straight as the road bends
    const from = Math.max(z0, v.camZ + 26);
    if (from >= z1) return null;
    const n = Math.max(1, Math.min(6, Math.ceil((z1 - from) / 90)));
    const out = [];
    for (let i = 0; i <= n; i++) {
      const z = from + (z1 - from) * i / n, p = v.at(x, z);
      out.push({ x: p.x, y: p.y, scale: p.scale, relZ: p.relZ, u: (z - z0) / (z1 - z0) });
    }
    return out;
  }

  function drawLot(city, l, v, ahead) {
    // ahead: distance from the car to the wall's near end
    const z0 = v.z + ahead, z1 = z0 + (l.z1 - l.z0);
    if (z0 - v.camZ > v.see || z1 < v.camZ + 30) return;
    const { ctx } = v, x = l.side * (FACE + l.set);
    const ends = wallEnds(v, x, z0, z1);
    if (!ends) return;
    const far = ends[0].relZ, fade = Math.min(1, (v.see - far) / 260);
    if (fade <= 0) return;
    const haze = Math.min(0.62, Math.pow(Math.max(0, far - 160) / 1300, 1.1) * 0.8);
    ctx.save();
    ctx.globalAlpha = fade;
    const front = picture(city, l, false, v);
    hang(v, front, ends, 0, l.h, 0, front.w, haze);

    // The end that faces you, where nothing hides it
    if (z0 > v.camZ + 40 && l.endFrom < l.h - 4) {
      const a = v.at(x, z0), b = v.at(x + l.side * l.depth, z0);
      const pic = picture(city, l, true, v);
      // Only the part above the building in front of it
      const low = Math.max(0, l.endFrom - 3);
      hang(v, pic, [{ ...a, u: 0 }, { ...b, u: 1 }], low, l.h, 0, pic.w, Math.min(0.7, haze + 0.12), 1 - low / l.h);
      if (a.scale > 0.12 && l.roof !== 'mansard') roof(v, l, a, b, haze);
    }
    if (l.roof === 'mansard') mansard(v, l, x, z0, z1, haze);
    if (l.roof === 'chimneys') chimneys(v, l, x, z0, z1);
    if (ends[0].scale > 0.16) for (const s of l.shops) drawShop(s, v, z0 + (s.z - l.z0), x);
    if (l.home && l.floors > 11 && ends[0].scale > 0.16) canopy(v, x, l.side, (z0 + z1) / 2);
    ctx.restore();
  }

  function roof(v, l, a, b, haze) {
    // Plant rooms on towers, a wooden water tank on a few older walk-ups
    const { ctx } = v, s = a.scale, y = a.y - l.h * s, mid = (a.x * 0.45 + b.x * 0.55), wide = Math.abs(b.x - a.x);
    if (y < -40) return;
    if (l.floors >= 9) {
      ctx.fillStyle = shadeOf(l, haze);
      ctx.fillRect(mid - wide * 0.22, y - 13 * s, wide * 0.44, 13.5 * s);
    } else if (l.look === 'brick' && l.id % 4 === 0) {
      const r = 8 * s;
      ctx.fillStyle = '#1f1a17';
      ctx.fillRect(mid - r * 0.8, y - 8 * s, 1.5 * s, 8 * s);
      ctx.fillRect(mid + r * 0.6, y - 8 * s, 1.5 * s, 8 * s);
      ctx.fillStyle = '#3a2d24';
      ctx.fillRect(mid - r, y - 22 * s, r * 2, 14 * s);
      ctx.beginPath();
      ctx.moveTo(mid - r * 1.1, y - 22 * s);
      ctx.lineTo(mid, y - 28 * s);
      ctx.lineTo(mid + r * 1.1, y - 22 * s);
      ctx.fill();
    }
  }

  function shadeOf(l) {
    return l.look === 'glass' || l.look === 'steel' || l.look === 'darkglass' ? '#1b2127' : '#3d3b39';
  }

  function band(v, x, z0, z1, y0, y1, x2, colour) {
    // A strip from (x, y0) to (x2, y1): awnings and sloped roofs
    const from = Math.max(z0, v.camZ + 26);
    if (from >= z1) return;
    const { ctx } = v, a = v.at(x, from), b = v.at(x, z1), c = v.at(x2, z1), d = v.at(x2, from);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - y0 * a.scale);
    ctx.lineTo(b.x, b.y - y0 * b.scale);
    ctx.lineTo(c.x, c.y - y1 * c.scale);
    ctx.lineTo(d.x, d.y - y1 * d.scale);
    ctx.closePath();
    ctx.fill();
  }

  function mansard(v, l, x, z0, z1) {
    band(v, x, z0, z1, l.h, l.h + 20, x + l.side * 0.1, '#2b3136');
    const from = Math.max(z0, v.camZ + 40), { ctx } = v;
    for (let i = 0; i < 6; i++) {
      const z = z0 + (z1 - z0) * (i + 0.5) / 6;
      if (z < from) continue;
      const p = v.at(x, z), s = p.scale;
      if (s < 0.14) continue;
      ctx.fillStyle = '#6f6350';
      ctx.fillRect(p.x - 2.6 * s, p.y - (l.h + 14) * s, 5.2 * s, 12 * s);
      ctx.fillStyle = '#1a1d22';
      ctx.fillRect(p.x - 1.6 * s, p.y - (l.h + 12) * s, 3.2 * s, 8 * s);
    }
  }

  function chimneys(v, l, x, z0, z1) {
    // The Archbishop's House is known for its row of chimneys
    const { ctx } = v;
    band(v, x, z0, z1, l.h, l.h + 13, x + l.side * 0.2, '#30292a');
    for (let i = 0; i < 9; i++) {
      const z = z0 + (z1 - z0) * (i + 0.5) / 9;
      if (z < v.camZ + 40) continue;
      const p = v.at(x + l.side * (i % 2 ? 0.1 : 0.24), z), s = p.scale;
      ctx.fillStyle = '#5c372c';
      ctx.fillRect(p.x - 2.6 * s, p.y - (l.h + 27) * s, 5.2 * s, 25 * s);
      ctx.fillStyle = '#7a6552';
      ctx.fillRect(p.x - 3.2 * s, p.y - (l.h + 28) * s, 6.4 * s, 2 * s);
    }
  }

  function canopy(v, x, side, z) {
    // Doorman canopy of an apartment tower
    if (z - 7 < v.camZ + 40) return;
    band(v, x, z - 7, z + 7, 19, 17, x - side * 0.3, '#23382f');
    band(v, x - side * 0.3, z - 7, z + 7, 17, 13.5, x - side * 0.3, '#2d473b');
  }

  const widths = new Map();
  function fit(ctx, text, size, max, weight) {
    const key = `${weight || 700}|${text}`;
    let w = widths.get(key);
    if (w == null) {
      ctx.font = `${weight || 700} 100px "General Sans", Helvetica, Arial, sans-serif`;
      w = ctx.measureText(text).width / 100;
      if (fontsIn) widths.set(key, w);
    }
    if (w * size > max) size = max / w;
    ctx.font = `${weight || 700} ${size}px "General Sans", Helvetica, Arial, sans-serif`;
    return size;
  }

  // Signs are lettered once at a few sizes and drawn as pictures after that
  let fontsIn = false;
  const signs = new Map();
  function sign(id, wide, high, k, paint) {
    const size = k <= 0.8 ? 1 : k <= 1.8 ? 2 : k <= 3.6 ? 4 : 8;
    const key = `${id}|${size}`;
    let c = signs.get(key);
    if (c) return c;
    c = root.document.createElement('canvas');
    c.width = Math.ceil(wide * size);
    c.height = Math.ceil(high * size);
    const g = c.getContext('2d');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.scale(c.width / wide, c.height / high);
    paint(g);
    signs.set(key, c);
    if (signs.size > 160) signs.delete(signs.keys().next().value);
    return c;
  }
  // Start over once the real lettering has loaded
  function letteringIn(city) {
    if (fontsIn) return;
    fontsIn = true;
    signs.clear();
    widths.clear();
    for (const s of city.shops) s.pic = null;
  }

  function twoLines(name) {
    const words = name.split(' ');
    if (words.length < 2 || name.length < 12) return [name];
    let best = null;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), m = Math.max(a.length, b.length);
      if (!best || m < best.m) best = { m, rows: [a, b] };
    }
    return best.rows;
  }

  // Name board along the wall, painted once and laid on like the wall itself
  function board(s) {
    if (s.pic) return s.pic;
    const c = root.document.createElement('canvas');
    c.width = 768;
    c.height = 156;
    const g = c.getContext('2d'), [back, ink] = SIGNS[s.kind] || SIGNS.shop;
    g.scale(3, 3);
    g.fillStyle = back;
    g.fillRect(0, 0, 256, 52);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.fillRect(0, 0, 256, 2);
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fit(g, s.name, 34, 238);
    g.fillText(s.name, 128, 28);
    s.pic = { c, w: 768, h: 156 };
    return s.pic;
  }

  function drawShop(s, v, z, x) {
    const { ctx } = v, z0 = z - s.half, z1 = z + s.half;
    const ends = wallEnds(v, x - s.side * 0.015, z0, z1);
    if (!ends) return;
    // On the left the wall runs away to the right, so the words read the
    // right way round; on the right the picture has to be turned.
    const pic = board(s);
    hang(v, pic, ends, 20, 28, s.side < 0 ? 0 : pic.w, s.side < 0 ? pic.w : 0, 0);
    if (AWNINGS[s.kind]) {
      band(v, x, z0 + 1, z1 - 1, 20, 15, x - s.side * 0.2, AWNINGS[s.kind]);
      band(v, x - s.side * 0.2, z0 + 1, z1 - 1, 15, 13, x - s.side * 0.2, 'rgba(230,220,196,0.4)');
    }
    // Blade sign square to the traffic, which is the one you can read
    if (z < v.camZ + 60) return;
    const a = v.at(x - s.side * 0.06, z0 + 2), k = a.scale;
    if (k < 0.2 || k > 6) return;
    const rows = twoLines(s.name), [back, ink] = SIGNS[s.kind] || SIGNS.shop;
    const high = rows.length > 1 ? 17 : 11, wide = Math.min(40, 14 + Math.max(...rows.map((t) => t.length)) * 3.4);
    const left = s.side < 0 ? a.x : a.x - wide * k, top = a.y - (33 + high) * k;
    ctx.fillStyle = '#17181b';
    ctx.fillRect(left - (s.side > 0 ? 0 : 3 * k), top - 1.5 * k, (wide + 3) * k, 1.4 * k);
    const blade = sign(`shop|${s.name}`, wide, high, k * v.sharp, (g) => {
      g.fillStyle = back;
      g.fillRect(0, 0, wide, high);
      g.strokeStyle = 'rgba(225,212,180,0.45)';
      g.lineWidth = 0.7;
      g.strokeRect(1, 1, wide - 2, high - 2);
      g.fillStyle = ink;
      rows.forEach((t, i) => {
        fit(g, t, 7, wide - 5);
        g.fillText(t, wide / 2, high * (rows.length > 1 ? 0.3 + i * 0.42 : 0.53));
      });
    });
    ctx.drawImage(blade, left, top, wide * k, high * k);
  }

  // The side street itself: asphalt through the sidewalk on both sides
  function drawCrossRoad(c, v, ahead) {
    const z = v.z + ahead;
    if (z - 12 < v.camZ + 30 || z - v.camZ > 1000) return;
    const { ctx } = v;
    ctx.fillStyle = `rgba(80,78,78,${Math.min(1, (1000 - (z - v.camZ)) / 300)})`;
    for (const side of c.left ? [-1] : [-1, 1]) {
      const a = v.at(side * 1.0, z - 12), b = v.at(side * 5.5, z - 12), e = v.at(side * 5.5, z + 12), f = v.at(side * 1.0, z + 12);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(e.x, e.y);
      ctx.lineTo(f.x, f.y);
      ctx.fill();
    }
  }

  // Green street sign on the near corner
  function drawStreetSign(c, v, ahead) {
    const z = v.z + ahead - 15;
    if (z < v.camZ + 60) return;
    const side = c.left ? -1 : 1, p = v.at(side * 1.3, z), k = p.scale;
    if (k < 0.24 || p.relZ > 1000) return;
    const { ctx } = v, high = c.no ? 17 : 12, wide = 46, top = p.y - 66 * k, left = p.x - wide * k / 2;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (k - 0.24) / 0.12);
    ctx.fillStyle = '#3b3d42';
    ctx.fillRect(p.x - 0.9 * k, top, 1.8 * k, 66 * k);
    const pic = sign(`street|${c.label}|${c.no}`, wide, high, k * v.sharp, (g) => {
      g.fillStyle = '#17553a';
      g.fillRect(0, 0, wide, high);
      g.strokeStyle = 'rgba(232,238,232,0.75)';
      g.lineWidth = 0.6;
      g.strokeRect(0.9, 0.9, wide - 1.8, high - 1.8);
      g.fillStyle = '#eef2ea';
      fit(g, c.label, 7, wide - 6);
      g.fillText(c.label, wide / 2, c.no ? 6.4 : 6.3);
      if (c.no) {
        fit(g, c.no, 4.6, wide - 6, 600);
        g.fillText(c.no, wide / 2, 12.8);
      }
    });
    ctx.drawImage(pic, left, top, wide * k, high * k);
    ctx.restore();
  }

  function drawSubway(s, v, ahead) {
    // Red Line stairs: railing and a lit station marker
    const z = v.z + ahead;
    if (z < v.camZ + 60) return;
    const p = v.at(s.side * 1.42, z), k = p.scale, { ctx } = v;
    if (k < 0.2 || p.relZ > 1000) return;
    ctx.fillStyle = '#26282d';
    ctx.fillRect(p.x - 13 * k, p.y - 15 * k, 26 * k, 1.6 * k);
    for (let i = 0; i < 7; i++) ctx.fillRect(p.x + (-13 + i * 4.1) * k, p.y - 15 * k, 1.1 * k, 15 * k);
    ctx.fillRect(p.x - 1 * k, p.y - 42 * k, 2 * k, 42 * k);
    ctx.fillStyle = '#8f2a30';
    ctx.fillRect(p.x - 15 * k, p.y - 50 * k, 30 * k, 10 * k);
    ctx.fillStyle = '#efe7dc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    fit(ctx, 'RED LINE', 6 * k, 27 * k);
    ctx.fillText('RED LINE', p.x, p.y - 44.8 * k);
  }

  // Michigan Avenue crosses over Grand on a viaduct
  function drawOver(o, v, ahead) {
    const z0 = v.z + ahead, z1 = z0 + (o.z1 - o.z);
    if (z0 < v.camZ + 30 || z0 - v.camZ > v.see) return;
    const { ctx } = v, L = v.at(-4.5, z0), R = v.at(4.5, z0), s = L.scale;
    const l2 = v.at(-4.5, z1), r2 = v.at(4.5, z1);
    ctx.save();
    ctx.globalAlpha = Math.min(1, (v.see - L.relZ) / 260);
    const low = 74, high = 96;
    ctx.fillStyle = '#121316';
    ctx.beginPath();
    ctx.moveTo(L.x, L.y - low * s);
    ctx.lineTo(R.x, R.y - low * R.scale);
    ctx.lineTo(r2.x, r2.y - low * r2.scale);
    ctx.lineTo(l2.x, l2.y - low * l2.scale);
    ctx.fill();
    ctx.fillStyle = '#5b574f';
    ctx.beginPath();
    ctx.moveTo(L.x, L.y - high * s);
    ctx.lineTo(R.x, R.y - high * R.scale);
    ctx.lineTo(R.x, R.y - low * R.scale);
    ctx.lineTo(L.x, L.y - low * s);
    ctx.fill();
    ctx.fillStyle = '#7b766b';
    ctx.fillRect(Math.min(L.x, R.x), L.y - (high + 3) * s, Math.abs(R.x - L.x), 3 * s);
    ctx.fillStyle = '#4c4943';
    for (const x of [-1.5, 1.5]) {
      const p = v.at(x, z0);
      ctx.fillRect(p.x - 5 * s, p.y - low * s, 10 * s, low * s);
    }
    if (s > 0.18) {
      const c = v.at(0, z0);
      ctx.fillStyle = '#e9e3d3';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      fit(ctx, 'MICHIGAN AVENUE', 9 * s, 150 * s);
      ctx.fillText('MICHIGAN AVENUE', c.x, c.y - 84 * s);
    }
    ctx.restore();
  }

  // ---- Phone map ----
  const LAT0 = 41.88, LON0 = -87.65;
  const ON = [[8878, 'Lake Shore Dr'], [11528, 'North Ave'], [15128, 'Clark St'], [16632, 'Division St'], [17352, 'Lake Shore Dr'],
    [18056, 'Cedar St'], [18856, 'Maple St'], [23356, 'Clark St'], [Infinity, 'Grand Ave']];

  // "Clark St at Huron St" for a spot on the route
  function whereAt(city, z) {
    const on = ON.find((r) => z < r[0])[1];
    const plain = (c) => c.label.replace(/^[NSEW] /, '');
    const near = city.cross.filter((c) => plain(c) !== on).sort((a, b) => Math.abs(a.z - z) - Math.abs(b.z - z))[0];
    return near && Math.abs(near.z - z) < 420 ? `${on} at ${plain(near)}` : on;
  }

  function mapPaths(city, data) {
    if (city.paths) return city.paths;
    const homes = new root.Path2D(), small = new root.Path2D(), big = new root.Path2D();
    for (const o of data.outlines) {
      for (let i = 0; i < o.length; i += 2) (i ? homes.lineTo(o[i + 1], -o[i]) : homes.moveTo(o[1], -o[0]));
      homes.closePath();
    }
    for (const [, main, p] of data.streets) {
      const to = main ? big : small;
      for (let i = 0; i < p.length; i += 2) (i ? to.lineTo(p[i + 1], -p[i]) : to.moveTo(p[1], -p[0]));
    }
    city.paths = { homes, small, big };
    return city.paths;
  }

  function drawMapStreets(city, data, m) {
    // m: ctx, project(lat, lon) -> {px, py}, box {x, y, w, h}, u
    const { ctx, u } = m, paths = mapPaths(city, data);
    const o = m.project(LAT0, LON0), e = m.project(LAT0 + 0.01, LON0 + 0.01);
    const kx = (e.px - o.px) / 1000, ky = (o.py - e.py) / 1000;
    ctx.save();
    ctx.transform(kx, 0, 0, ky, o.px, o.py);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(120,128,132,0.42)';
    ctx.lineWidth = 2.6 * u / kx;
    ctx.stroke(paths.small);
    ctx.strokeStyle = 'rgba(168,172,170,0.6)';
    ctx.lineWidth = 3.6 * u / kx;
    ctx.stroke(paths.big);
    ctx.fillStyle = 'rgba(74,78,76,0.92)';
    ctx.fill(paths.homes);
    ctx.restore();
  }

  function drawMapNames(city, data, m) {
    const { ctx, u, box } = m, used = [], big = m.text || 1;
    const inside = (x, y, w, h) => x > box.x + 1 && x + w < box.x + box.w - 1 && y > box.y + 1 && y + h < box.y + box.h - 1;
    const free = (x, y, w, h) => inside(x, y, w, h) && used.every((b) => x > b[0] + b[2] || x + w < b[0] || y > b[1] + b[3] || y + h < b[1]);
    const put = (text, x, y, colour, size, align, bold) => {
      size *= big;
      ctx.font = `${bold ? 700 : 600} ${size * u}px "General Sans", Helvetica, Arial, sans-serif`;
      const w = ctx.measureText(text).width, h = size * u * 1.05;
      const left = align === 'left' ? x : align === 'right' ? x - w : x - w / 2, top = y - h / 2;
      if (!free(left, top, w, h)) return false;
      used.push([left - 2, top, w + 4, h]);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.4 * u;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(14,18,18,0.9)';
      ctx.strokeText(text, left, y);
      ctx.fillStyle = colour;
      ctx.fillText(text, left, y);
      return true;
    };
    ctx.save();
    const me = m.me;
    used.push([me.px - 6 * u, me.py - 6 * u, 12 * u, 12 * u], [box.x + box.w - 25 * u, box.y - 4 * u, 25 * u, 28 * u]);
    ctx.font = `500 ${5.6 * u}px "General Sans", Helvetica, Arial, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(214,220,216,0.62)';
    ctx.fillText('© OpenStreetMap', box.x + box.w - 4 * u, box.y + box.h - 3.5 * u);
    used.push([box.x + box.w - 56 * u, box.y + box.h - 10 * u, 56 * u, 10 * u]);
    for (const l of m.landmarks) {
      const p = m.project(l.lat, l.lon);
      if (!inside(p.px - 2, p.py - 2, 4, 4)) continue;
      ctx.fillStyle = '#e2c069';
      ctx.beginPath();
      ctx.moveTo(p.px, p.py - 3.4 * u);
      ctx.lineTo(p.px + 3.4 * u, p.py);
      ctx.lineTo(p.px, p.py + 3.4 * u);
      ctx.lineTo(p.px - 3.4 * u, p.py);
      ctx.fill();
      put(l.label, p.px + 5.5 * u, p.py, '#efd690', 7.4, 'left', true) || put(l.label, p.px - 5.5 * u, p.py, '#efd690', 7.4, 'right', true)
        || put(l.label, p.px, p.py - 8 * u, '#efd690', 7.4, 'center', true);
    }
    // The next few fronts on this block
    const ahead = city.shops.map((s) => ({ s, gap: s.z - m.z })).filter((r) => r.gap > -40 && r.gap < 620).sort((a, b) => a.gap - b.gap);
    for (const { s } of ahead) {
      const a = m.at(s.z), b = m.at(s.z + 12), p = m.project(a[0], a[1]), q = m.project(b[0], b[1]);
      const n = Math.hypot(q.px - p.px, q.py - p.py) || 1, ox = -(q.py - p.py) / n * s.side, oy = (q.px - p.px) / n * s.side;
      const x = p.px + ox * 6 * u, y = p.py + oy * 6 * u;
      if (!inside(x - 2, y - 2, 4, 4)) continue;
      ctx.fillStyle = '#c98f5a';
      ctx.beginPath();
      ctx.arc(x, y, 1.7 * u, 0, Math.PI * 2);
      ctx.fill();
      const wide = Math.abs(ox) > Math.abs(oy);
      put(s.name, x + (wide ? Math.sign(ox) * 4 * u : 0), y + (wide ? 0 : Math.sign(oy) * 7 * u), '#e8d9c3', 6.6, wide ? (ox > 0 ? 'left' : 'right') : 'center');
    }
    // Street names, once each, wherever there is room
    const done = new Set();
    for (const main of big > 1 ? [1] : [1, 0]) {
      for (const [name, wide, p] of data.streets) {
        if (wide !== main || done.has(name)) continue;
        for (let i = 2; i < p.length; i += 2) {
          const x = m.project(LAT0 + (p[i] + p[i - 2]) / 2e5, LON0 + (p[i + 1] + p[i - 1]) / 2e5);
          if (put(name.replace(/ (Street|Avenue|Place|Boulevard|Parkway|Court|Drive)$/, ''), x.px, x.py, main ? '#dfe3df' : '#aab2ae', main ? 7.2 : 6.4, 'center')) { done.add(name); break; }
        }
      }
    }
    ctx.restore();
  }

  root.CityBlocks = { create, warm, whereAt, drawMapStreets, drawMapNames, drawLot, drawCrossRoad, drawStreetSign, drawSubway, drawOver, FACE, SEE };
})(typeof window !== 'undefined' ? window : globalThis);

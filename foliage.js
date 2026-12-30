// Night Drive greenery. Each plant is grown once from a seed (trunk, branches,
// then thousands of leaves lit from the moon's side), kept as a picture in three
// sizes, and stamped along the road.
(function (root) {
  const SIZE = 512;
  const FOOT = 0.955;            // where the ground sits in a picture, from the top
  const MOON = [0.52, -0.85];    // the moon hangs up and to the right

  function rng(seed) {
    let a = seed | 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const sheet = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  // Dark to light. Leaves pick a spot on this ramp by how the moon reaches them.
  function ramp(stops, t) {
    const at = Math.max(0, Math.min(0.999, t)) * (stops.length - 1);
    const i = Math.floor(at);
    return mix(stops[i], stops[i + 1], at - i);
  }

  const GREENS = {
    maple: [[12, 24, 20], [24, 46, 32], [42, 74, 44], [72, 104, 62], [122, 142, 100]],
    elm: [[12, 22, 20], [26, 44, 30], [46, 70, 42], [78, 100, 60], [126, 138, 98]],
    locust: [[16, 28, 20], [34, 54, 30], [62, 84, 42], [96, 116, 62], [146, 156, 106]],
    shrub: [[12, 24, 20], [24, 46, 32], [42, 72, 46], [70, 98, 64], [108, 128, 92]]
  };
  // spread: how far limbs lean out. rise: how much they climb. puff: leaf cluster
  // size. leaves: per cluster. fill: clusters added inside the crown. round: how
  // full the bottom of the crown is.
  const KINDS = {
    maple: { stem: 0.2, limbs: 6, spread: 0.72, rise: 0.95, deep: 4, puff: 31, leaves: 80, leaf: 3.9, fill: 74, round: 0.8 },
    elm: { stem: 0.25, limbs: 5, spread: 0.62, rise: 1.05, deep: 4, puff: 29, leaves: 74, leaf: 3.5, fill: 58, round: 0.35 },
    locust: { stem: 0.25, limbs: 5, spread: 0.8, rise: 0.85, deep: 4, puff: 29, leaves: 50, leaf: 3, fill: 44, round: 0.55 }
  };

  function groundShade(g, x, y, rx, ry, a) {
    g.save();
    g.translate(x, y);
    g.scale(rx, ry);
    const s = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    s.addColorStop(0, `rgba(6,10,12,${a})`);
    s.addColorStop(0.55, `rgba(6,10,12,${a * 0.5})`);
    s.addColorStop(1, 'rgba(6,10,12,0)');
    g.fillStyle = s;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }

  function limb(g, a, b, wa, wb, bend) {
    const nx = -(b[1] - a[1]), ny = b[0] - a[0];
    const n = Math.hypot(nx, ny) || 1;
    const mx = (a[0] + b[0]) / 2 + nx * bend, my = (a[1] + b[1]) / 2 + ny * bend;
    const ux = nx / n, uy = ny / n;
    g.beginPath();
    g.moveTo(a[0] + ux * wa, a[1] + uy * wa);
    g.quadraticCurveTo(mx + ux * (wa + wb) / 2, my + uy * (wa + wb) / 2, b[0] + ux * wb, b[1] + uy * wb);
    g.lineTo(b[0] - ux * wb, b[1] - uy * wb);
    g.quadraticCurveTo(mx - ux * (wa + wb) / 2, my - uy * (wa + wb) / 2, a[0] - ux * wa, a[1] - uy * wa);
    g.closePath();
    g.fill();
  }

  // One leaf cluster. cx/cy/crown place it in the tree, so the side away from the
  // moon and the inside stay dark.
  function cluster(g, r, k, greens, c, box, depth) {
    const across = (c.x - box.x) / box.rx, up = (c.y - box.y) / box.ry;
    const facing = across * MOON[0] + up * MOON[1];
    const tone = (r() - 0.5) * 0.16;
    for (let i = 0; i < k.leaves; i++) {
      const ang = r() * Math.PI * 2;
      const far = Math.sqrt(r()) * (0.75 + r() * 0.5);
      const dx = Math.cos(ang) * far, dy = Math.sin(ang) * far * 0.74;
      const lit = 0.31 + tone + facing * 0.2 + (dx * MOON[0] + dy * MOON[1]) * 0.42 + depth * 0.18 + (r() - 0.5) * 0.22;
      const col = ramp(greens, lit);
      g.fillStyle = `rgba(${col.map(Math.round)},${0.82 + r() * 0.18})`;
      const s = k.leaf * (0.65 + r() * 0.75);
      g.beginPath();
      g.ellipse(c.x + dx * c.r, c.y + dy * c.r, s, s * (0.42 + r() * 0.3), r() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
  }

  function growTree(kind, seed) {
    const k = KINDS[kind], greens = GREENS[kind], r = rng(seed);
    const c = sheet(SIZE, SIZE), g = c.getContext('2d');
    const x0 = SIZE / 2, y0 = SIZE * FOOT;
    groundShade(g, x0 - 14, y0 + 1, 120, 17, 0.6);
    const limbs = [], tips = [];
    const fork = (p, lean, len, wide, left) => {
      const ang = Math.max(-1.2, Math.min(1.2, lean));
      const q = [p[0] + Math.sin(ang) * len, p[1] - Math.cos(ang) * len * (0.82 + k.rise * 0.2)];
      limbs.push([p, q, wide, wide * 0.62, (r() - 0.5) * 0.22]);
      if (left <= 2) tips.push(q);
      if (left <= 0) return;
      const many = left > 2 || r() < 0.45 ? 3 : 2;
      for (let i = 0; i < many; i++) {
        const turn = (i - (many - 1) / 2) * (0.62 + r() * 0.3) + (r() - 0.5) * 0.3;
        // Limbs reach out, then up toward the light
        fork(q, (ang + turn) * (left > 1 ? 0.94 : 0.86), len * (0.68 + r() * 0.14), wide * 0.6, left - 1);
      }
    };
    const top = [x0 + (r() - 0.5) * 16, y0 - SIZE * k.stem];
    limbs.push([[x0, y0], top, 11.5, 8.5, (r() - 0.5) * 0.1]);
    for (let i = 0; i < k.limbs; i++) {
      const t = k.limbs === 1 ? 0 : i / (k.limbs - 1) - 0.5;
      const from = [top[0], top[1] + (1 - Math.abs(t) * 2) * -14 + r() * 8];
      fork(from, t * 2 * k.spread + (r() - 0.5) * 0.2, SIZE * (0.125 + r() * 0.03) * (1.1 - Math.abs(t) * 0.25), 5.6, k.deep - 1);
    }
    // Fit the crown inside the picture
    const edge = k.puff * 1.25;
    const xs = tips.map((t) => t[0]), ys = tips.map((t) => t[1]);
    const wide = Math.max(Math.max(...xs) - x0, x0 - Math.min(...xs));
    const sx = Math.min(1, (SIZE / 2 - edge) / wide), sy = Math.min(1.12, (top[1] - edge) / (top[1] - Math.min(...ys)));
    const fit = (p) => (p[1] >= top[1] ? p : [x0 + (p[0] - x0) * sx, top[1] + (p[1] - top[1]) * sy]);

    const puffs = tips.map((t) => {
      const [x, y] = fit(t);
      return { x: x + (r() - 0.5) * 12, y: y + (r() - 0.5) * 12, r: k.puff * (0.7 + r() * 0.5), front: r() };
    });
    // Fill the crown out: an egg shape with a ragged edge, open near the bottom
    const peak = Math.min(...puffs.map((p) => p.y)), floor = top[1] - SIZE * 0.015;
    const cy = peak + (floor - peak) * 0.56, half = wide * sx * 0.96;
    for (let i = 0; i < k.fill; i++) {
      const ang = r() * Math.PI * 2, far = 0.35 + Math.sqrt(r()) * 0.63;
      const dy = Math.sin(ang) * far;
      const under = dy > 0 ? k.round : 1;
      puffs.push({
        x: x0 + Math.cos(ang) * far * half * (dy > 0 ? 1 - dy * 0.3 : 1), y: cy + dy * (dy > 0 ? floor - cy : cy - peak) * under,
        r: k.puff * (0.6 + r() * 0.65), front: r()
      });
    }
    const lo = Math.max(...puffs.map((p) => p.y)), hi = Math.min(...puffs.map((p) => p.y));
    const box = { x: x0, y: (lo + hi) / 2, rx: wide * sx + 12, ry: (lo - hi) / 2 + 12 };
    puffs.sort((a, b) => a.front - b.front);
    const back = Math.floor(puffs.length * 0.42);
    for (const p of puffs.slice(0, back)) cluster(g, r, k, greens, p, box, -0.95);
    const root0 = '#1d1813', bark = '#3a3128';
    for (const [a, b, wa, wb, bend] of limbs) {
      const p = fit(a), q = fit(b);
      g.fillStyle = root0;
      limb(g, p, q, wa, wb, bend);
      g.fillStyle = bark;
      limb(g, [p[0] + wa * 0.35, p[1]], [q[0] + wb * 0.35, q[1]], wa * 0.45, wb * 0.45, bend);
    }
    // Roots flare into the ground, bark runs up the trunk
    g.fillStyle = root0;
    g.beginPath();
    g.moveTo(x0 - 21, y0 + 4);
    g.quadraticCurveTo(x0 - 10, y0 - 5, x0 - 9, y0 - 34);
    g.lineTo(x0 + 9, y0 - 34);
    g.quadraticCurveTo(x0 + 11, y0 - 5, x0 + 20, y0 + 4);
    g.closePath();
    g.fill();
    for (let i = 0; i < 46; i++) {
      const x = x0 - 9 + r() * 18, y = y0 - r() * SIZE * k.stem * 0.95;
      g.strokeStyle = x > x0 ? 'rgba(112,100,84,0.5)' : 'rgba(10,8,8,0.5)';
      g.lineWidth = 1 + r();
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 3, y - 8 - r() * 14);
      g.stroke();
    }
    for (const p of puffs.slice(back)) cluster(g, r, k, greens, p, box, (p.front - 0.42) * 0.8);
    return c;
  }

  function growShrub(seed) {
    const r = rng(seed), c = sheet(256, 256), g = c.getContext('2d');
    const y0 = 256 * FOOT;
    groundShade(g, 124, y0, 112, 13, 0.6);
    const k = { leaves: 120, leaf: 3.6 };
    const box = { x: 128, y: y0 - 52, rx: 92, ry: 56 };
    for (let i = 0; i < 26; i++) {
      const t = r() * 2 - 1;
      const high = Math.sqrt(1 - t * t) * (0.45 + r() * 0.5);
      const p = { x: 128 + t * 80, y: y0 - 16 - high * 82, r: 21 + r() * 9 };
      cluster(g, r, k, GREENS.shrub, p, box, i / 26 - 0.6);
    }
    return c;
  }

  function blade(g, x, y, lean, high, wide, colour) {
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(x - wide, y);
    g.quadraticCurveTo(x - wide * 0.4 + lean * 0.3, y - high * 0.6, x + lean, y - high);
    g.quadraticCurveTo(x + wide * 0.9 + lean * 0.3, y - high * 0.55, x + wide, y);
    g.closePath();
    g.fill();
  }

  // Marram grass, the kind that holds the sand along the lakefront
  function growReeds(seed) {
    const r = rng(seed), c = sheet(256, 256), g = c.getContext('2d');
    const y0 = 256 * FOOT;
    groundShade(g, 124, y0, 84, 10, 0.42);
    const tones = [[44, 54, 36], [78, 86, 54], [118, 118, 74], [160, 152, 104]];
    for (let i = 0; i < 150; i++) {
      const t = (r() + r() + r()) / 1.5 - 1;
      const col = ramp(tones, 0.15 + i / 150 * 0.55 + t * 0.15 + (r() - 0.5) * 0.25);
      blade(g, 128 + t * 46, y0 + (r() - 0.5) * 7, t * 92 + (r() - 0.35) * 40, 96 + r() * 122 * (1 - Math.abs(t) * 0.45), 1.5 + r() * 1.4, `rgb(${col.map(Math.round)})`);
    }
    return c;
  }

  // A strip of lawn seen from the side. Rows of these make the ground look mown.
  function growTurf(seed) {
    const r = rng(seed), c = sheet(384, 48), g = c.getContext('2d');
    const tones = [[34, 62, 42], [48, 86, 54], [66, 106, 64], [96, 130, 82]];
    for (let i = 0; i < 520; i++) {
      const x = 5 + r() * 374;
      const col = ramp(tones, 0.1 + r() * 0.75 + Math.sin(x * 0.045 + seed) * 0.13);
      blade(g, x, 48, (r() - 0.45) * 12, 12 + r() * r() * 34, 1 + r() * 1.1, `rgba(${col.map(Math.round)},0.85)`);
    }
    return c;
  }

  // Night over a plant: blue and dim up top, a little lamplight lower down.
  function night(c, low, high) {
    const g = c.getContext('2d'), f = g.createLinearGradient(0, 0, 0, c.height);
    f.addColorStop(0, `rgba(10,15,30,${1 - high})`);
    f.addColorStop(0.75, `rgba(16,16,22,${1 - low})`);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = f;
    g.fillRect(0, 0, c.width, c.height);
    g.restore();
  }

  // Three sizes, so far trees do not sparkle, and a flat haze-coloured copy.
  function finish(big, haze) {
    night(big, 0.62, 0.5);
    const sizes = [big];
    for (let n = 0; n < 2; n++) {
      let from = sizes[sizes.length - 1];
      for (let halve = 0; halve < (n ? 1 : 2); halve++) {
        const c = sheet(Math.max(1, from.width >> 1), Math.max(1, from.height >> 1)), g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(from, 0, 0, c.width, c.height);
        from = c;
      }
      sizes.push(from);
    }
    const fog = sheet(sizes[1].width, sizes[1].height), g = fog.getContext('2d');
    g.drawImage(sizes[1], 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = `rgb(${haze})`;
    g.fillRect(0, 0, fog.width, fog.height);
    return { sizes, fog };
  }

  const TREES = [['maple', 11], ['locust', 24], ['elm', 37], ['locust', 58], ['maple', 71]];
  const HAZE = [64, 60, 63];
  const BEDS = {
    tree: TREES.map(([kind, seed]) => () => finish(growTree(kind, seed), HAZE)),
    shrub: [5, 19].map((seed) => () => finish(growShrub(seed), HAZE)),
    reeds: [3, 14].map((seed) => () => finish(growReeds(seed), HAZE)),
    turf: [2, 9, 21].map((seed) => () => growTurf(seed))
  };
  const made = { tree: [], shrub: [], reeds: [], turf: [] };
  const plant = (kind, i) => made[kind][i] || (made[kind][i] = BEDS[kind][i]());
  function grow() {
    for (const kind in BEDS) BEDS[kind].forEach((_, i) => plant(kind, i));
    return made;
  }
  // Grow one plant at a time while the page is idle, so starting a drive never
  // waits for all of them. One that is needed sooner is grown on the spot.
  function growQuietly() {
    const todo = Object.keys(BEDS).flatMap((kind) => BEDS[kind].map((_, i) => [kind, i]));
    const later = root.requestIdleCallback ? (f) => root.requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 60);
    const next = () => {
      const job = todo.shift();
      if (!job) return;
      plant(job[0], job[1]);
      later(next);
    };
    later(next);
  }

  // Heights in road units (a street lamp is 61). sway: how much wind moves it.
  const TALL = { tree: [54, 16], shrub: [15, 6], reeds: [13, 6] };
  const SWAY = { tree: 0.011, shrub: 0.012, reeds: 0.05 };

  // at: spot on the ground on screen. z picks the plant, so a spot always looks
  // the same. fog 0..1, dots: canvas pixels per unit, time: seconds, 0 for still.
  function draw(ctx, kind, at, z, fog, dots, time) {
    const r = rng(Math.round(z) * 7 + 13);
    const pick = plant(kind, Math.floor(r() * BEDS[kind].length));
    const [low, more] = TALL[kind];
    const h = (low + r() * more) * at.scale / FOOT;
    const w = h * (0.94 + r() * 0.16) * (r() < 0.5 ? -1 : 1);
    const need = h * dots;
    const pic = pick.sizes.find((c, i) => i === pick.sizes.length - 1 || pick.sizes[i + 1].height < need * 0.9);
    const lean = time ? (Math.sin(time * 1.1 + z) + 0.45 * Math.sin(time * 2.7 + z * 1.7)) * SWAY[kind] : 0;
    const alpha = ctx.globalAlpha;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.translate(at.x, at.y);
    ctx.transform(w / h, 0, lean, 1, 0, 0);
    ctx.drawImage(pic, -h / 2, -h * FOOT, h, h);
    if (fog > 0.03) {
      ctx.globalAlpha = alpha * Math.min(0.85, fog);
      ctx.drawImage(pick.fog, -h / 2, -h * FOOT, h, h);
    }
    ctx.restore();
  }

  // One row of blades across the lawn. n is the row's number along the road.
  function drawTurf(ctx, at, wide, high, n) {
    const many = BEDS.turf.length;
    const pic = plant('turf', ((n % many) + many) % many);
    ctx.drawImage(pic, at.x, at.y - high, wide, high);
  }

  root.Foliage = { grow, draw, drawTurf };
  if (document.readyState === 'complete') growQuietly();
  else root.addEventListener('load', growQuietly, { once: true });
})(window);

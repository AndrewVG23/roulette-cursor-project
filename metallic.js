// Metallic paint for the photo WRX, lit as a 3D surface. Every painted pixel
// gets a direction it faces. That direction is looked up in two pictures of a
// night street: a blurry one the metal flakes reflect, tinted by the paint, and
// a sharp one the clear coat mirrors on top.
(() => {
  'use strict';

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const ease = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const blob = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);

  // The street around the car, by direction: x right, y up, z toward you.
  function street(x, y, z, out) {
    const up = Math.max(0, y);
    const sky = 0.045 + 0.34 * Math.exp(-up * 7);
    const road = 0.03 + 0.05 * Math.exp(Math.min(0, y) * 7);
    const t = ease(-0.05, 0.04, y);
    // Street lamps: one behind the car, and a row up each side.
    const lamp = z > -0.3
      ? 1.9 * blob(x, y, 0, 0.74, 0.42, 0.17) + 1.2 * (blob(x, y, -0.78, 0.4, 0.13, 0.16) + blob(x, y, 0.78, 0.4, 0.13, 0.16))
      : 0;
    out[0] = road * (1 - t) + sky * 1.0 * t + lamp * 1.0;
    out[1] = road * (1 - t) + sky * 0.97 * t + lamp * 0.94;
    out[2] = road * 1.05 * (1 - t) + sky * 1.0 * t + lamp * 0.84;
  }

  // Both pictures, looked up by which way the surface faces.
  const N = 192;
  let balls = null;
  function light() {
    if (balls) return balls;
    const metal = new Float32Array(N * N * 3);
    const clear = new Float32Array(N * N * 3);
    const c = [0, 0, 0];
    const spread = [];
    for (let i = 0; i < 24; i++) {
      const r = Math.sqrt((i + 0.5) / 24) * 0.17;
      spread.push([Math.cos(i * 2.39996) * r, Math.sin(i * 2.39996) * r]);
    }
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        let nx = (i / (N - 1)) * 2 - 1;
        let ny = (j / (N - 1)) * 2 - 1;
        const m = Math.hypot(nx, ny);
        if (m > 0.995) { nx *= 0.995 / m; ny *= 0.995 / m; }
        const nz = Math.sqrt(1 - nx * nx - ny * ny);
        const o = (j * N + i) * 3;
        street(2 * nz * nx, 2 * nz * ny, 2 * nz * nz - 1, c);
        const fresnel = 0.05 + 0.6 * Math.pow(1 - nz, 4);
        for (let k = 0; k < 3; k++) clear[o + k] = c[k] * fresnel;
        for (const [a, b] of spread) {
          let hx = nx + a;
          let hy = ny + b;
          const h = Math.hypot(hx, hy);
          if (h > 0.99) { hx *= 0.99 / h; hy *= 0.99 / h; }
          const hz = Math.sqrt(1 - hx * hx - hy * hy);
          street(2 * hz * hx, 2 * hz * hy, 2 * hz * hz - 1, c);
          for (let k = 0; k < 3; k++) metal[o + k] += c[k] / spread.length;
        }
        // Flakes lie flat in the paint, so it goes dark as it turns away.
        for (let k = 0; k < 3; k++) metal[o + k] *= 0.3 + 0.7 * nz;
      }
    }
    balls = { metal, clear };
    return balls;
  }

  // How far each height on the car leans back, in degrees: roof, wing blade,
  // boot lid, the boot's upright face, then the bumper rolling under.
  const LEAN = [
    [[10, 46], [48, 34], [100, 30], [108, 40], [124, 12], [142, 8], [156, 36], [185, 34], [203, 30],
      [211, 27], [240, 17], [285, 8], [321, 3], [327, 46], [337, 30], [352, 12], [376, -4], [400, -20], [430, -32]],
    [[70, 46], [100, 38], [108, 40], [122, 14], [142, 10], [160, 34], [182, 35], [203, 30],
      [211, 27], [240, 17], [285, 8], [321, 3], [327, 46], [337, 30], [352, 12], [376, -4], [400, -20], [430, -32]]
  ];
  function lean(list, y) {
    let i = 1;
    while (i < list.length - 1 && list[i][0] < y) i++;
    const [y0, a] = list[i - 1];
    const [y1, b] = list[i];
    return (a + (b - a) * ease(y0, y1, y)) * Math.PI / 180;
  }

  // The same flake sits in the same spot in both views, so they can crossfade.
  function grain(x, y, salt) {
    let n = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  // Average of v over the painted pixels nearby, r each way.
  function blur(v, w, W, H, r) {
    const run = (src, len, lines, step, jump) => {
      const out = new Float32Array(src.length);
      for (let q = 0; q < lines; q++) {
        let sum = 0;
        for (let p = -r; p < len; p++) {
          if (p + r < len) sum += src[q * jump + (p + r) * step];
          if (p - r - 1 >= 0) sum -= src[q * jump + (p - r - 1) * step];
          if (p >= 0) out[q * jump + p * step] = sum;
        }
      }
      return out;
    };
    const both = (a) => run(run(a, W, H, 1, W), H, W, W, 1);
    const top = both(v.map((n, i) => n * w[i]));
    const under = both(w);
    return top.map((n, i) => (under[i] > 0.01 ? n / under[i] : v[i]));
  }

  // Repaints the photo's pixels in place. map: blue = how much is paint.
  function coat(d, map, W, H, target, view) {
    const { metal, clear } = light();
    const size = W * H;
    const paint = new Float32Array(size);
    const luma = new Float32Array(size);
    for (let p = 0; p < size; p++) {
      paint[p] = map[p * 4 + 2] / 255;
      luma[p] = (0.2126 * d[p * 4] + 0.7152 * d[p * 4 + 1] + 0.0722 * d[p * 4 + 2]) / 255;
    }
    const near = blur(luma, paint, W, H, 9);
    const list = LEAN[view];
    const tint = target.map((c) => Math.pow(c / 255, 2.2));
    const pale = ease(205, 238, Math.min(...target));      // pearl
    // Half the car's width on each row, evened out so the lamps leave no step.
    const wide = new Float32Array(H);
    for (let y = 0; y < H; y++) {
      let lo = -1;
      let hi = -1;
      for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 128) { if (lo < 0) lo = x; hi = x; }
      wide[y] = lo < 0 ? 0 : (hi - lo) / 2;
    }
    const mid = W / 2;
    for (let y = 0; y < H; y++) {
      if (!wide[y]) continue;
      let sum = 0;
      let rows = 0;
      for (let q = Math.max(0, y - 6); q <= Math.min(H - 1, y + 6); q++) if (wide[q]) { sum += wide[q]; rows++; }
      const half = Math.max(1, sum / rows);
      const tilt = lean(list, y);
      for (let x = 0; x < W; x++) {
        const p = y * W + x;
        const k = paint[p];
        if (k < 0.02) continue;
        const i = p * 4;
        // Nearly flat across the middle, rolling round at the corners.
        const u = clamp((x - mid) / half, -1, 1);
        const turn = Math.sign(u) * (Math.abs(u) * 0.16 + 1.05 * Math.pow(Math.abs(u), 7));
        const n = grain(x, y, 1) - 0.5;
        const m = grain(x >> 1, y >> 1, 2) - 0.5;
        const look = (jx, jy) => {
          const nx = Math.sin(turn) * Math.cos(tilt) + jx;
          const ny = Math.sin(tilt) + jy;
          return (clamp(Math.round((ny + 1) / 2 * (N - 1)), 0, N - 1) * N + clamp(Math.round((nx + 1) / 2 * (N - 1)), 0, N - 1)) * 3;
        };
        // Each flake lies at its own slight angle, so each catches its own light.
        const a = look(m * 0.03, n * 0.05);
        const b = look(0, 0);
        // Seams, dents and shadows come from the photo.
        // The spoiler and lid overlap, so up there the photo says which is which.
        const above = 1 - ease(196, 214, y);
        const crease = clamp(luma[p] / Math.max(0.05, near[p]), 0.2, 1.5);
        const shade = Math.pow(crease, 1.3) * (above * Math.pow(near[p] / 0.7, 1.7) + (1 - above) * (0.62 + 0.55 * near[p]));
        const hot = Math.max(0, crease - 1.18) * 0.9;
        const spark = grain(x, y, 3) > 0.985 ? 0.7 * grain(x, y, 4) : 0;
        for (let j = 0; j < 3; j++) {
          const flakes = metal[a + j] * (1 + spark + n * 0.16) * 1.35;
          const under = 0.16 * pale;
          let v = (tint[j] * (flakes + under) + clear[b + j] * 1.5) * shade + hot * 0.5;
          v = 255 * Math.pow(1 - Math.exp(-1.5 * v), 1 / 1.7);
          d[i + j] += (Math.min(255, v) - d[i + j]) * k;
        }
      }
    }
  }

  // Where a passing lamp shows up: broken into flakes on paint, smooth on glass.
  function glint(shine, paint, x, y) {
    const k = paint / 255;
    const flake = 0.6 + 0.6 * grain(x, y, 1) + (grain(x, y, 3) > 0.97 ? 0.7 : 0);
    return Math.min(255, shine * (1 - k) + Math.min(255, shine + 30) * flake * k);
  }

  window.Metallic = { coat, glint };
})();

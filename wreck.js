// A wrecked police car in Night Drive: a solid 3D body that tumbles, bounces on
// whichever corner lands first, dents there, and scrapes to a stop.
// Units match the road: 16 to a metre. x is right, y is up, z is down the road.
// Nothing here touches the game; step() returns what happened so the page can
// add the sparks and the noise.

(function () {
  const GRAVITY = 157; // 9.8 m/s² at 16 units to the metre
  const STEP = 1 / 240;
  const MASS_Y = 8.5; // height of the centre of mass on its wheels
  const HALF_LEN = 37;
  const WHEEL_R = 5.2;
  const MAX_DENT = 7;
  const MAX_SPIN = 9; // about a turn and a half a second
  const MAX_RISE = 88; // no bounce climbs more than a metre and a half

  // ---- small vector and rotation helpers
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const size = (a) => Math.hypot(a[0], a[1], a[2]);
  const unit = (a) => { const l = size(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  // Rotation as three columns: where the car's own x, y and z point.
  function axes(q) {
    const [w, x, y, z] = q;
    return [
      [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
      [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
      [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]
    ];
  }
  const toWorld = (m, p) => [
    m[0][0] * p[0] + m[1][0] * p[1] + m[2][0] * p[2],
    m[0][1] * p[0] + m[1][1] * p[1] + m[2][1] * p[2],
    m[0][2] * p[0] + m[1][2] * p[1] + m[2][2] * p[2]
  ];
  const toBody = (m, p) => [dot(m[0], p), dot(m[1], p), dot(m[2], p)];

  function spin(q, w, dt) {
    const [a, b, c, d] = q;
    const h = dt / 2;
    const out = [
      a - h * (w[0] * b + w[1] * c + w[2] * d),
      b + h * (w[0] * a + w[1] * d - w[2] * c),
      c + h * (w[1] * a + w[2] * b - w[0] * d),
      d + h * (w[2] * a + w[0] * c - w[1] * b)
    ];
    const l = Math.hypot(...out);
    return out.map((n) => n / l);
  }

  // ---- the car's shape. Heights here are above the road; shape() recentres them.
  // Each station along the body: z, then half-width and height of sill, side, shoulder.
  const STATIONS = [
    [-36, 13.3, 1.6, 15.5, 7, 14.3, 12.8],
    [-22, 14.4, 3, 16, 9, 14.6, 16.3],
    [-4, 14.4, 3, 16, 9, 14.6, 16.3],
    [14, 14.4, 3, 16, 9, 14.4, 16],
    [31, 14.2, 3, 15.8, 8.5, 13.8, 13.8],
    [37, 12.6, 2.4, 14.4, 7, 12.4, 11.4]
  ];
  // Left then right of each: sill, side, shoulder.
  const at = (station, level, right) => station * 6 + level * 2 + (right ? 1 : 0);
  const CABIN = STATIONS.length * 6; // eight points: base back, base front, roof back, roof front
  const cabin = (row, right) => CABIN + row * 2 + (right ? 1 : 0);

  function shape() {
    const v = [];
    for (const [z, sw, sh, mw, mh, tw, th] of STATIONS) {
      for (const [w, h] of [[sw, sh], [mw, mh], [tw, th]]) v.push([-w, h - MASS_Y, z], [w, h - MASS_Y, z]);
    }
    for (const [w, h, z] of [[12.4, 16.3, -22], [12.6, 16, 14], [9.4, 24.3, -12], [9.6, 24.3, 3]]) {
      v.push([-w, h - MASS_Y, z], [w, h - MASS_Y, z]);
    }
    return v;
  }
  const SHAPE = shape();
  // Points that can touch the road: every corner of the body and the roof.
  const TOUCH = [0, 1, 3, 4, 5].flatMap((s) => [0, 1, 2].flatMap((l) => [at(s, l, false), at(s, l, true)]))
    .concat([2, 3].flatMap((r) => [cabin(r, false), cabin(r, true)]));
  const WHEELS = [[-15.4, -23], [15.4, -23], [-15.4, 24], [15.4, 24]].map(([x, z]) => [x, WHEEL_R - MASS_Y, z]);

  const box = (hx, hy, hz) => {
    const v = [];
    for (const x of [-hx, hx]) for (const y of [-hy, hy]) for (const z of [-hz, hz]) v.push([x, y, z]);
    return v;
  };
  // Resistance to turning about each axis, for a solid box of mass 1.
  const inertia = (x, y, z) => [(y * y + z * z) / 12, (x * x + z * z) / 12, (x * x + y * y) / 12];

  // ---- physics
  function turnBy(b, m, t) {
    const local = toBody(m, t);
    return toWorld(m, [local[0] / b.i[0], local[1] / b.i[1], local[2] / b.i[2]]);
  }

  function push(b, m, r, j) {
    b.v = add(b.v, j);
    b.w = add(b.w, turnBy(b, m, cross(r, j)));
  }

  // How much a unit push along n at r moves that spot.
  const give = (b, m, r, n) => 1 + dot(n, cross(turnBy(b, m, cross(r, n)), r));

  // Everything of this body that is touching the road or a wall right now.
  function contacts(b, m, walls) {
    const list = [];
    const test = (r, extra) => {
      const y = b.p[1] + r[1];
      if (y < 0) list.push({ r, n: [0, 1, 0], deep: -y, ...extra });
      for (const wall of walls) {
        const x = b.p[0] + r[0];
        const past = (x - wall) * Math.sign(wall);
        if (past > 0) list.push({ r, n: [-Math.sign(wall), 0, 0], deep: past, wall: true, ...extra });
      }
    };
    for (const i of b.touch) test(toWorld(m, b.verts[i]), { i });
    for (const hub of b.wheels || []) {
      // Lowest point of the tyre, whichever way the car is lying
      const drop = add([0, -1, 0], m[0], m[0][1]);
      const flat = size(drop);
      const r = add(toWorld(m, hub), drop, flat > 0.05 ? WHEEL_R / flat : 0);
      test(r, { wheel: true });
    }
    return list;
  }

  function dent(b, m, hit, speed) {
    if (!b.soft || hit.i == null || speed < 24) return;
    const dir = toBody(m, hit.n);
    const from = b.verts[hit.i];
    const deep = Math.min(4.6, (speed - 24) * 0.06);
    b.verts = b.verts.map((p, i) => {
      const near = 1 - size(sub(p, from)) / 17;
      if (near <= 0) return p;
      const moved = sub(add(p, dir, deep * near), SHAPE[i]);
      const far = size(moved);
      return add(SHAPE[i], moved, far > MAX_DENT ? MAX_DENT / far : 1);
    });
  }

  function tick(b, walls, events) {
    b.v[1] -= GRAVITY * STEP;
    b.p = add(b.p, b.v, STEP);
    b.q = spin(b.q, b.w, STEP);
    const m = axes(b.q);
    const hits = contacts(b, m, walls);
    if (!hits.length) return;

    for (const hit of hits) {
      const v = add(b.v, cross(b.w, hit.r));
      hit.speed = -dot(v, hit.n);
      // Metal bounces a little, tyres more, and a gentle touch not at all.
      hit.bounce = hit.speed > 14 ? hit.speed * (hit.wheel ? 0.32 : 0.24) : 0;
      hit.sum = 0;
      hit.drag = [0, 0, 0];
    }
    for (let round = 0; round < 6; round++) {
      for (const hit of hits) {
        const { r, n } = hit;
        let v = add(b.v, cross(b.w, r));
        const before = hit.sum;
        hit.sum = Math.max(0, before + (hit.bounce - dot(v, n)) / give(b, m, r, n));
        push(b, m, r, n.map((k) => k * (hit.sum - before)));

        // Friction, never more than the grip that this much weight allows
        v = add(b.v, cross(b.w, r));
        let slide = add(v, n, -dot(v, n));
        let grip = hit.wall ? 0.3 : 0.55;
        if (hit.wheel && !hit.wall && Math.abs(m[0][1]) < 0.6) {
          // Tyres roll forward but fight going sideways
          const across = unit([m[0][0], 0, m[0][2]]);
          const along = [-across[2], 0, across[0]];
          slide = add(across.map((k) => k * dot(slide, across)), along, dot(slide, along) * 0.5);
          grip = 0.8;
        }
        const speed = size(slide);
        if (speed < 1e-4) continue;
        const t = slide.map((k) => k / speed);
        const want = add(hit.drag, t, -speed / give(b, m, r, t));
        const most = hit.sum * grip;
        const have = size(want);
        const next = have > most ? want.map((k) => k * most / have) : want;
        push(b, m, r, sub(next, hit.drag));
        hit.drag = next;
      }
    }

    // Crumpled metal and torn tyres soak up the rolling.
    const turning = size(b.w);
    const keep = Math.min(1 - 2.2 * STEP, b.soft && turning > MAX_SPIN ? MAX_SPIN / turning : 1);
    b.w = b.w.map((k) => k * keep);
    b.v[1] = Math.min(b.v[1], MAX_RISE);
    // Nearly stopped: let it settle instead of trembling.
    if (size(b.v) < 16 && turning < 0.9) {
      b.v = b.v.map((k) => k * 0.97);
      b.w = b.w.map((k) => k * 0.97);
    }

    // Lift it back out of the road so it never sinks in.
    let up = 0;
    let side = 0;
    for (const hit of hits) {
      if (hit.wall) side = Math.abs(hit.n[0] * hit.deep) > Math.abs(side) ? hit.n[0] * hit.deep : side;
      else up = Math.max(up, hit.deep);
    }
    b.p = add(b.p, [side * 0.5, Math.max(0, up - 0.05) * 0.4, 0]);

    let worst = null;
    for (const hit of hits) if (!worst || hit.speed > worst.speed) worst = hit;
    if (worst.speed > 18) {
      dent(b, m, worst, worst.speed);
      const roof = worst.i != null && worst.i >= CABIN + 4;
      events.push({ kind: 'hit', at: add(b.p, worst.r), speed: worst.speed, metal: !worst.wheel, wall: !!worst.wall, roof });
    } else {
      // Bare metal dragging along the road
      const drag = hits.find((hit) => !hit.wheel && !hit.wall);
      if (drag) {
        const v = add(b.v, cross(b.w, drag.r));
        const speed = Math.hypot(v[0], v[2]);
        if (speed > 22) events.push({ kind: 'scrape', at: add(b.p, drag.r), speed });
      }
    }
  }

  function calm(b, dt) {
    const still = size(b.v) < 6 && size(b.w) < 0.3;
    b.quiet = still ? (b.quiet || 0) + dt : 0;
    if (b.quiet > 0.35) {
      b.asleep = true;
      b.v = [0, 0, 0];
      b.w = [0, 0, 0];
    }
  }

  // x and z are where its back bumper is. side is the way it gets thrown, -1 or 1.
  function create({ x, z, side, force = 1, speed = 60, random = Math.random }) {
    const vary = (a, b) => a + random() * (b - a);
    return {
      p: [x, MASS_Y, z + HALF_LEN],
      v: [side * (30 + 22 * force) * vary(0.85, 1.2), (50 + 26 * force) * vary(0.85, 1.15), speed + 90 + 60 * force * vary(0.8, 1.2)],
      q: [1, 0, 0, 0],
      // Hit on a back corner: the tail kicks up and round, and it starts to roll.
      w: [vary(0.4, 1.6), -side * vary(0.8, 2.6), -side * (2.6 + 2.4 * force) * vary(0.8, 1.25)],
      i: inertia(31, 18, 74),
      verts: SHAPE.map((p) => p.slice()),
      touch: TOUCH,
      wheels: WHEELS,
      soft: true,
      bar: true,
      glass: true,
      loose: [],
      left: 0,
      asleep: false
    };
  }

  // Bits that come off are small solid boxes with the same physics.
  function shed(w, kind, spot, half, random = Math.random) {
    const m = axes(w.q);
    const r = toWorld(m, spot);
    w.loose.push({
      kind,
      half,
      p: add(w.p, r),
      v: add(add(w.v, cross(w.w, r)), [(random() - 0.5) * 50, 25 + random() * 45, random() * 30]),
      q: w.q.slice(),
      w: [(random() - 0.5) * 14, (random() - 0.5) * 14, (random() - 0.5) * 14],
      i: inertia(half[0] * 2, half[1] * 2, half[2] * 2),
      verts: box(...half),
      touch: [0, 1, 2, 3, 4, 5, 6, 7],
      asleep: false
    });
  }

  function step(w, dt, walls = []) {
    const events = [];
    w.left = Math.min(0.1, w.left + dt);
    while (w.left >= STEP) {
      w.left -= STEP;
      if (!w.asleep) {
        const from = events.length;
        tick(w, walls, events);
        calm(w, STEP);
        for (const e of events.slice(from)) {
          if (e.kind !== 'hit' || !e.metal) continue;
          if (e.roof && e.speed > 26 && w.glass) {
            w.glass = false;
            events.push({ kind: 'glass', at: e.at, speed: e.speed });
          }
          if (e.roof && w.bar) {
            w.bar = false;
            shed(w, 'bar', [0, 25.4 - MASS_Y, -5], [7.6, 0.9, 1.8]);
          } else if (e.speed > 60 && w.loose.length < 3) {
            shed(w, 'trim', [0, 6 - MASS_Y, w.loose.length % 2 ? HALF_LEN : -HALF_LEN], [6 + w.loose.length * 2, 0.6, 1.4]);
          }
        }
      }
      for (const b of w.loose) {
        if (b.asleep) continue;
        tick(b, walls, []);
        calm(b, STEP);
      }
    }
    return events;
  }

  // Another car drives into it. box is { x, z0, z1, half }; speed is that car's.
  function shove(w, car, speed) {
    const m = axes(w.q);
    let spot = null;
    for (const i of w.touch) {
      const r = toWorld(m, w.verts[i]);
      const p = add(w.p, r);
      if (p[1] > 24 || p[2] < car.z0 || p[2] > car.z1 || Math.abs(p[0] - car.x) > car.half) continue;
      if (!spot || p[2] < spot.p[2]) spot = { r, p };
    }
    if (!spot) return null;
    const side = Math.sign(w.p[0] - car.x) || 1;
    const n = unit([side * 0.65, 0.22, 0.9]);
    const v = add(w.v, cross(w.w, spot.r));
    const closing = speed * n[2] - dot(v, n);
    if (closing <= 0) return null;
    w.asleep = false;
    w.quiet = 0;
    push(w, m, spot.r, n.map((k) => k * 1.25 * closing / give(w, m, spot.r, n)));
    return { at: spot.p, speed: closing, side };
  }

  function copy(w) {
    const body = (b) => ({ ...b, p: b.p.slice(), v: b.v.slice(), q: b.q.slice(), w: b.w.slice() });
    return { ...body(w), loose: w.loose.map(body) };
  }

  // ---- drawing
  const LIGHT = unit([0.35, 0.85, -0.5]); // moon overhead, headlights behind
  const NAVY = [44, 74, 122];
  const DARK = [15, 17, 24];
  const GLASS = [52, 82, 108];
  const rgb = (c, k) => `rgb(${c.map((n) => Math.max(0, Math.min(255, Math.round(n * k)))).join(',')})`;
  const mix2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  // view: { cx, cy, fov, at: [x, z], eye: [right, up, ahead], ahead: [sin, cos] }
  // eye is where the road point `at` sits from the camera.
  function projector(view) {
    const [s, c] = view.ahead;
    const seen = (p) => {
      const x = p[0] - view.at[0];
      const z = p[2] - view.at[1];
      return [view.eye[0] + x * c + z * s, view.eye[1] + p[1], view.eye[2] + z * c - x * s];
    };
    const flat = (v) => [view.cx + v[0] * view.fov / v[2], view.cy - v[1] * view.fov / v[2]];
    return { seen, flat };
  }

  function path(ctx, pts) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
  }

  function fill(ctx, pts, color) {
    path(ctx, pts);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.6; // closes the hairline between neighbours
    ctx.fill();
    ctx.stroke();
  }

  // Stretch a triangle of the picture over a triangle on screen.
  function skin(ctx, img, s, d) {
    const [[x0, y0], [x1, y1], [x2, y2]] = s;
    const det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(det) < 1e-6) return;
    const solve = (k) => {
      const a = ((d[1][k] - d[0][k]) * (y2 - y0) - (d[2][k] - d[0][k]) * (y1 - y0)) / det;
      const b = ((d[2][k] - d[0][k]) * (x1 - x0) - (d[1][k] - d[0][k]) * (x2 - x0)) / det;
      return [a, b, d[0][k] - a * x0 - b * y0];
    };
    const [a, c, e] = solve(0);
    const [b, dd, f] = solve(1);
    const mid = [(d[0][0] + d[1][0] + d[2][0]) / 3, (d[0][1] + d[1][1] + d[2][1]) / 3];
    ctx.save();
    path(ctx, d.map((p) => {
      const l = Math.hypot(p[0] - mid[0], p[1] - mid[1]) || 1;
      return [p[0] + (p[0] - mid[0]) / l * 0.7, p[1] + (p[1] - mid[1]) / l * 0.7];
    }));
    ctx.clip();
    ctx.transform(a, b, c, dd, e, f);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  }

  function hull(points) {
    const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (list) => {
      const out = [];
      for (const q of list) {
        while (out.length > 1) {
          const [a, b] = out.slice(-2);
          if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
          out.pop();
        }
        out.push(q);
      }
      out.pop();
      return out;
    };
    return half(p).concat(half(p.slice().reverse()));
  }

  function drawShadow(ctx, b, view, spread) {
    const { seen, flat } = projector(view);
    const m = axes(b.q);
    const pts = b.verts.map((v) => add(b.p, toWorld(m, v)));
    const low = Math.max(0, Math.min(...pts.map((p) => p[1])));
    for (const [grow, a] of [[1 + spread + low * 0.006, 0.16], [1, 0.3]]) {
      const ground = pts.map((p) => seen([b.p[0] + (p[0] - b.p[0]) * grow, 0.1, b.p[2] + (p[2] - b.p[2]) * grow]));
      if (ground.some((v) => v[2] < 14)) return;
      path(ctx, hull(ground.map(flat)));
      ctx.fillStyle = `rgba(0,0,0,${(a / (1 + low * 0.045)).toFixed(3)})`;
      ctx.fill();
    }
  }

  function drawBox(ctx, b, view, paint) {
    const { seen, flat } = projector(view);
    const m = axes(b.q);
    const v = b.verts.map((p) => seen(add(b.p, toWorld(m, p))));
    if (v.some((p) => p[2] < 14)) return;
    const mid = seen(b.p);
    for (const [face, name] of [[[0, 1, 3, 2], 'l'], [[4, 5, 7, 6], 'r'], [[0, 1, 5, 4], 'b'], [[2, 3, 7, 6], 't'], [[0, 2, 6, 4], 'n'], [[1, 3, 7, 5], 'f']]) {
      const c = face.map((i) => v[i]);
      const centre = c.reduce((s, p) => add(s, p, 0.25), [0, 0, 0]);
      const n = sub(centre, mid);
      if (dot(n, centre) >= 0) continue;
      paint(c.map(flat), 0.5 + 0.5 * Math.max(0, dot(unit(n), LIGHT)), name);
    }
  }

  // Red one side, blue the other
  function paintBar(ctx) {
    return (q, lit, name) => {
      if (name === 'l') return fill(ctx, q, rgb([40, 90, 200], lit));
      if (name === 'r') return fill(ctx, q, rgb([190, 40, 40], lit));
      const [a, b, c, d] = q;
      // The long faces run left (first two) to right, or left-low to right-low
      const near = name === 'n' || name === 'f';
      const L = near ? [a, b] : [a, b];
      const R = near ? [d, c] : [d, c];
      const m0 = mix2(L[0], R[0], 0.5);
      const m1 = mix2(L[1], R[1], 0.5);
      fill(ctx, [L[0], m0, m1, L[1]], rgb([40, 90, 200], lit));
      fill(ctx, [m0, R[0], R[1], m1], rgb([190, 40, 40], lit));
    };
  }

  function draw(ctx, w, view, photo) {
    const { seen, flat } = projector(view);
    const m = axes(w.q);
    const place = (p) => seen(add(w.p, toWorld(m, p)));
    const v = w.verts.map(place);
    if (v.some((p) => p[2] < 14)) return false;
    const s = v.map(flat);
    const px = view.fov / place([0, 0, 0])[2]; // screen units per road unit here

    ctx.save();
    ctx.lineJoin = 'round';
    drawShadow(ctx, w, view, 0.12);
    for (const b of w.loose) drawShadow(ctx, b, view, 0.2);

    // Where the camera is, in the car's own space: decides what hides what.
    const [sn, cs] = view.ahead;
    const back = [-view.eye[0], -view.eye[1], -view.eye[2]];
    const cam = toBody(m, sub([
      view.at[0] + back[0] * cs - back[2] * sn, back[1], view.at[1] + back[0] * sn + back[2] * cs
    ], w.p));

    // Draw one panel if it faces the camera. inside is a point behind it.
    const panel = (ids, inside, color, detail) => {
      const p = ids.map((i) => w.verts[i]);
      const mid = p.reduce((a, b) => add(a, b, 1 / p.length), [0, 0, 0]);
      let n = unit(cross(sub(p[2], p[0]), sub(p[3], p[1])));
      if (dot(n, sub(mid, inside)) < 0) n = n.map((k) => -k);
      if (dot(n, sub(cam, mid)) <= 0) return;
      const lit = 0.36 + 0.64 * Math.max(0, dot(toWorld(m, n), LIGHT));
      const q = ids.map((i) => s[i]);
      fill(ctx, q, rgb(color, lit));
      if (detail) detail(q, lit);
    };
    // A smaller patch on a panel: u runs from corner 0 to 1, v from 0 to 3.
    const patch = (q, u0, v0, u1, v1, color) => {
      const on = (u, t) => mix2(mix2(q[0], q[1], u), mix2(q[3], q[2], u), t);
      fill(ctx, [on(u0, v0), on(u1, v0), on(u1, v1), on(u0, v1)], color);
    };
    const wrap = (q, lit, corners) => {
      if (!photo) return;
      skin(ctx, photo, [corners[0], corners[1], corners[2]], [q[0], q[1], q[2]]);
      skin(ctx, photo, [corners[0], corners[2], corners[3]], [q[0], q[2], q[3]]);
      if (lit < 0.95) {
        path(ctx, q);
        ctx.fillStyle = `rgba(6,8,16,${((0.95 - lit) * 0.8).toFixed(3)})`;
        ctx.fill();
      }
    };

    const middle = [0, 0, 0];
    const body = () => {
      // Underside: floor pan, exhaust and axles
      for (let i = 0; i < 5; i++) {
        panel([at(i, 0, false), at(i, 0, true), at(i + 1, 0, true), at(i + 1, 0, false)], middle, [38, 40, 46], (q, lit) => {
          patch(q, 0.44, 0, 0.56, 1, rgb([22, 23, 28], lit));
          patch(q, 0.68, 0, 0.74, 1, rgb([120, 116, 108], lit));
          if (i === 0 || i === 3) patch(q, 0.04, 0.72, 0.96, 0.86, rgb([72, 74, 80], lit));
        });
      }
      for (const right of [false, true]) {
        for (let i = 0; i < 5; i++) {
          panel([at(i, 0, right), at(i + 1, 0, right), at(i + 1, 1, right), at(i, 1, right)], middle, [27, 42, 72]);
          panel([at(i, 1, right), at(i + 1, 1, right), at(i + 1, 2, right), at(i, 2, right)], middle, NAVY, (q, lit) => {
            // Door gaps and handles
            if (i === 1 || i === 2) {
              patch(q, 0.96, 0, 1, 1, rgb([14, 20, 36], lit));
              patch(q, i === 1 ? 0.1 : 0.12, 0.7, i === 1 ? 0.26 : 0.26, 0.82, rgb([120, 138, 168], lit));
            }
          });
        }
        lettering(right);
      }
      // Trunk, the shelf under the cabin, hood
      panel([at(0, 2, false), at(0, 2, true), at(1, 2, true), at(1, 2, false)], middle, NAVY, (q, lit) => {
        wrap(q, lit, [[200, 345], [830, 345], [800, 258], [245, 258]]);
      });
      for (const i of [1, 2]) panel([at(i, 2, false), at(i, 2, true), at(i + 1, 2, true), at(i + 1, 2, false)], middle, DARK);
      for (const i of [3, 4]) {
        panel([at(i, 2, false), at(i, 2, true), at(i + 1, 2, true), at(i + 1, 2, false)], middle, NAVY, (q, lit) => {
          patch(q, 0.24, 0, 0.27, 1, rgb([62, 96, 150], lit));
          patch(q, 0.73, 0, 0.76, 1, rgb([28, 50, 90], lit));
        });
      }
      // Tail, from the picture
      panel([at(0, 1, false), at(0, 1, true), at(0, 0, true), at(0, 0, false)], middle, DARK, (q, lit) => {
        wrap(q, lit, [[137, 488], [903, 488], [850, 636], [190, 636]]);
      });
      panel([at(0, 2, false), at(0, 2, true), at(0, 1, true), at(0, 1, false)], middle, DARK, (q, lit) => {
        wrap(q, lit, [[165, 345], [872, 345], [903, 488], [137, 488]]);
      });
      // Nose: lamps, grille, bumper
      panel([at(5, 1, false), at(5, 1, true), at(5, 0, true), at(5, 0, false)], middle, [24, 32, 52], (q, lit) => {
        patch(q, 0.2, 0.35, 0.8, 0.75, rgb([10, 11, 16], lit));
      });
      panel([at(5, 2, false), at(5, 2, true), at(5, 1, true), at(5, 1, false)], middle, NAVY, (q, lit) => {
        patch(q, 0.3, 0.2, 0.7, 0.85, rgb([12, 14, 20], lit));
        patch(q, 0.04, 0.15, 0.25, 0.8, rgb([196, 198, 186], lit));
        patch(q, 0.75, 0.15, 0.96, 0.8, rgb([196, 198, 186], lit));
      });
    };

    // POLICE along the doors, reading the right way round on both sides
    const lettering = (right) => {
      const corners = [at(1, 1, right), at(3, 1, right), at(3, 2, right), at(1, 2, right)].map((i) => w.verts[i]);
      const x = right ? 1 : -1;
      if ((cam[0] - corners[0][0]) * x <= 0) return;
      const mid = corners.reduce((a, b) => add(a, b, 0.25), [0, 0, 0]);
      const o = flat(place(mid));
      const along = flat(place(add(mid, sub(corners[1], corners[0]), x / 36)));
      const up = flat(place(add(mid, sub(corners[3], corners[0]), 1 / 7.3)));
      ctx.save();
      ctx.transform(along[0] - o[0], along[1] - o[1], o[0] - up[0], o[1] - up[1], o[0], o[1]);
      ctx.fillStyle = 'rgba(222,228,236,0.82)';
      ctx.font = '800 4.6px "General Sans", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('POLICE', 0, 0.2);
      ctx.restore();
    };

    const house = () => {
      const core = [0, 19 - MASS_Y, -4];
      const pane = w.glass ? GLASS : [20, 24, 32];
      const broken = (q, lit) => {
        if (w.glass) return;
        // What's left of the glass around the frame
        const c = q.reduce((a, b) => [a[0] + b[0] / 4, a[1] + b[1] / 4], [0, 0]);
        q.forEach((p, i) => {
          const next = q[(i + 1) % 4];
          fill(ctx, [p, next, mix2(mix2(p, next, 0.6), c, 0.34), mix2(mix2(p, next, 0.35), c, 0.12)], rgb([128, 158, 176], lit));
        });
      };
      const rows = (r) => [cabin(r, false), cabin(r, true)];
      for (const right of [false, true]) {
        panel([cabin(0, right), cabin(1, right), cabin(3, right), cabin(2, right)], core, NAVY, (q, lit) => {
          patch(q, 0.08, 0.12, 0.46, 0.84, rgb(pane, lit));
          patch(q, 0.52, 0.12, 0.9, 0.84, rgb(pane, lit));
        });
      }
      panel([...rows(0), ...rows(2).reverse()], core, pane, (q, lit) => {
        if (w.glass) wrap(q, lit, [[245, 258], [800, 258], [700, 92], [345, 92]]);
        else broken(q, lit);
      });
      panel([...rows(1), ...rows(3).reverse()], core, pane, (q, lit) => {
        if (w.glass) patch(q, 0.1, 0.1, 0.45, 0.9, rgb([84, 120, 150], lit));
        else broken(q, lit);
      });
      panel([...rows(2), ...rows(3).reverse()], core, [66, 102, 160]);
    };

    const bar = () => {
      if (!w.bar) return;
      const lift = [0, 25.2 - MASS_Y, -5];
      drawBox(ctx, { q: w.q, p: add(w.p, toWorld(m, lift)), verts: box(7.6, 0.9, 1.8) }, view, paintBar(ctx));
    };

    const wheel = (hub) => {
      const x = Math.sign(hub[0]);
      const ring = (at_, r) => Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2;
        return flat(place([at_, hub[1] + Math.cos(a) * r, hub[2] + Math.sin(a) * r]));
      });
      const outer = ring(hub[0] + x * 0.5, WHEEL_R);
      const inner = ring(hub[0] - x * 4, WHEEL_R);
      fill(ctx, hull(outer.concat(inner)), '#101116');
      const shows = (cam[0] - hub[0]) * x > 0;
      fill(ctx, shows ? outer : inner, shows ? '#1b1c22' : '#24262c');
      if (shows) {
        fill(ctx, ring(hub[0] + x * 0.6, WHEEL_R * 0.62), '#6c7078');
        fill(ctx, ring(hub[0] + x * 0.7, WHEEL_R * 0.22), '#2a2c32');
      }
    };

    // Wheels on the far side go behind the body, the near ones in front.
    const under = cam[1] < 3 - MASS_Y;
    const near = (hub) => under || (cam[0] - hub[0]) * Math.sign(hub[0]) > 0;
    const far = w.wheels.filter((h) => !near(h));
    const close = w.wheels.filter(near).sort((a, b) => size(sub(b, cam)) - size(sub(a, cam)));
    const loose = w.loose.slice().sort((a, b) => b.p[2] - a.p[2]);
    const bits = (b) => drawBox(ctx, b, view, b.kind === 'bar' ? paintBar(ctx) : (q, lit) => fill(ctx, q, rgb([58, 66, 84], lit)));
    for (const b of loose) if (b.p[2] >= w.p[2]) bits(b);
    if (cam[1] < 24.3 - MASS_Y) bar();
    if (cam[1] < 16.2 - MASS_Y) house();
    far.forEach(wheel);
    body();
    close.forEach(wheel);
    if (cam[1] >= 16.2 - MASS_Y) house();
    if (cam[1] >= 24.3 - MASS_Y) bar();
    for (const b of loose) if (b.p[2] < w.p[2]) bits(b);
    ctx.restore();
    return px;
  }

  const api = { create, step, shove, copy, draw, HALF_LEN, GRAVITY, axes };
  if (typeof window !== 'undefined') window.CarWreck = api;
  else globalThis.CarWreck = api;
})();

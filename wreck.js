// A wrecked police car in Night Drive: a solid 3D body that tumbles, bounces on
// whichever corner lands first, caves in there, and scrapes to a stop. Doors,
// wheels, hood and the rest tear off along the way as solid pieces of their own.
// Units match the road: 16 to a metre. x is right, y is up, z is down the road.
// Nothing here touches the game; step() returns what happened so the page can
// add the sparks and the noise.

(function () {
  const GRAVITY = 157; // 9.8 m/s² at 16 units to the metre
  const STEP = 1 / 240;
  const MASS_Y = 8.5; // height of the centre of mass on its wheels
  const HALF_LEN = 37;
  const WHEEL_R = 5.2;
  const PART_STEP = 1 / 120; // loose pieces are small and many, so they get a coarser clock
  const MAX_DENT = 11;
  const MAX_SPIN = 12; // about two turns a second
  const MAX_RISE = 125; // no bounce climbs more than three metres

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
  const TOUCH = [0, 1, 2, 3, 4, 5].flatMap((s) => [0, 1, 2].flatMap((l) => [at(s, l, false), at(s, l, true)]))
    .concat([2, 3].flatMap((r) => [cabin(r, false), cabin(r, true)]));
  const WHEELS = [[-15.4, -23], [15.4, -23], [-15.4, 24], [15.4, 24]].map(([x, z]) => [x, WHEEL_R - MASS_Y, z]);

  const box = (hx, hy, hz) => {
    const v = [];
    for (const x of [-hx, hx]) for (const y of [-hy, hy]) for (const z of [-hz, hz]) v.push([x, y, z]);
    return v;
  };
  // Resistance to turning about each axis, for a solid box of mass 1.
  const inertia = (x, y, z) => [(y * y + z * z) / 12, (x * x + z * z) / 12, (x * x + y * y) / 12];

  // ---- what can tear off. half: half-sizes, bounce: how lively it lands.
  const slab = (hx, hy, hz, bounce) => ({
    half: [hx, hy, hz], i: inertia(hx * 2, Math.max(2, hy * 2), hz * 2), verts: box(hx, hy, hz), touch: [0, 1, 2, 3, 4, 5, 6, 7], bounce
  });
  const RIM = 8; // corners round a loose tyre
  const tyre = () => {
    const verts = [];
    for (const x of [-2.2, 2.2]) {
      for (let i = 0; i < RIM; i++) {
        const a = (i / RIM) * Math.PI * 2;
        verts.push([x, Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R]);
      }
    }
    return { i: inertia(4.4, WHEEL_R * 1.8, WHEEL_R * 1.8), verts, touch: verts.map((_, i) => i), bounce: 0.62 };
  };
  const PARTS = {
    wheel: tyre(),
    door: slab(0.7, 6, 8.6, 0.34),
    hood: slab(13, 0.5, 11, 0.36),
    trunk: slab(12.6, 0.5, 6.8, 0.36),
    roof: slab(9.6, 0.5, 7.6, 0.34),
    bumper: slab(13.4, 2.2, 1.3, 0.42),
    engine: slab(5.4, 4, 6, 0.16),
    red: slab(3.7, 0.9, 1.8, 0.5),
    blue: slab(3.7, 0.9, 1.8, 0.5),
    scrap: slab(2.6, 0.4, 1.7, 0.5)
  };
  for (const kind in PARTS) PARTS[kind].reach = Math.max(...PARTS[kind].verts.map(size));
  const shapeOf = (b) => PARTS[b.kind] || b;
  // Where each piece sits on the car. after: it can't come out until that has gone.
  const FITTED = [
    { id: 'wheel0', kind: 'wheel', at: WHEELS[0] },
    { id: 'wheel1', kind: 'wheel', at: WHEELS[1] },
    { id: 'wheel2', kind: 'wheel', at: WHEELS[2] },
    { id: 'wheel3', kind: 'wheel', at: WHEELS[3] },
    { id: 'doorBL', kind: 'door', at: [-15, 1, -13] },
    { id: 'doorBR', kind: 'door', at: [15, 1, -13] },
    { id: 'doorFL', kind: 'door', at: [-15, 1, 5] },
    { id: 'doorFR', kind: 'door', at: [15, 1, 5] },
    { id: 'hood', kind: 'hood', at: [0, 7.4, 25] },
    { id: 'trunk', kind: 'trunk', at: [0, 7, -29] },
    { id: 'back', kind: 'bumper', at: [0, -1.5, -37.5] },
    { id: 'front', kind: 'bumper', at: [0, -1.5, 38] },
    { id: 'roof', kind: 'roof', at: [0, 16.4, -4.5], after: 'bar' },
    { id: 'engine', kind: 'engine', at: [0, 3, 25], after: 'hood' },
    { id: 'spare', kind: 'wheel', at: [0, 3, -29], after: 'trunk' }
  ];

  // ---- physics
  function turnBy(b, m, t) {
    const local = toBody(m, t);
    const { i } = shapeOf(b);
    return toWorld(m, [local[0] / i[0], local[1] / i[1], local[2] / i[2]]);
  }

  function push(b, m, r, j) {
    b.v = add(b.v, j);
    b.w = add(b.w, turnBy(b, m, cross(r, j)));
  }

  // How much a unit push along n at r moves that spot.
  const give = (b, m, r, n) => 1 + dot(n, cross(turnBy(b, m, cross(r, n)), r));

  // Everything of this body that is touching the road or a wall right now.
  function contacts(b, m, walls) {
    const { verts, touch, reach } = shapeOf(b);
    // Still in the air and clear of the walls: nothing to work out
    if (reach && b.p[1] > reach && walls.every((wall) => Math.abs(wall - b.p[0]) > reach && (b.p[0] - wall) * Math.sign(wall) < 0)) return [];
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
    for (const i of touch) test(toWorld(m, verts[i]), { i });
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
    if (!b.soft || hit.i == null || speed < 20) return;
    cave(b, toBody(m, hit.n), b.verts[hit.i], Math.min(8.5, (speed - 20) * 0.11), 23);
  }

  // Push the metal round a spot inwards, up to what the body can take.
  function cave(b, dir, from, deep, reach) {
    b.verts = b.verts.map((p, i) => {
      const near = 1 - size(sub(p, from)) / reach;
      if (near <= 0) return p;
      const moved = sub(add(p, dir, deep * near), SHAPE[i]);
      const far = size(moved);
      return add(SHAPE[i], moved, far > MAX_DENT ? MAX_DENT / far : 1);
    });
  }

  function tick(b, walls, events, dt = STEP, rounds = 6) {
    b.v[1] -= GRAVITY * dt;
    b.p = add(b.p, b.v, dt);
    b.q = spin(b.q, b.w, dt);
    const m = axes(b.q);
    const hits = contacts(b, m, walls);
    if (!hits.length) {
      b.air = (b.air || 0) + dt;
      return;
    }
    // Every landing costs it some speed, and the next bounce is flatter.
    if (b.air > 0.06) {
      b.lands = (b.lands || 0) + 1;
      b.v = [b.v[0] * 0.95, b.v[1], b.v[2] * 0.95];
      if (b.kind) b.w = b.w.map((k) => k * 0.8);
    }
    b.air = 0;
    const lively = Math.max(0, 1 - (b.lands || 0) * (b.kind === 'wheel' ? 0.13 : 0.16));

    for (const hit of hits) {
      const v = add(b.v, cross(b.w, hit.r));
      hit.speed = -dot(v, hit.n);
      // Metal bounces a little, tyres more, and a gentle touch not at all.
      hit.bounce = hit.speed > 14 ? hit.speed * (hit.wheel ? 0.32 : shapeOf(b).bounce || 0.24) * lively : 0;
      hit.sum = 0;
      hit.drag = [0, 0, 0];
    }
    for (let round = 0; round < rounds; round++) {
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
    // The longer it has been grinding along, the less there is left to give.
    b.worn = (b.worn || 0) + dt;
    const tired = Math.max(0, b.worn - (b.kind === 'wheel' ? 1.2 : 0.5));
    const turning = size(b.w);
    const most = b.soft ? MAX_SPIN : 26;
    const keep = Math.min(1 - (2.2 + tired * 3) * dt, turning > most ? most / turning : 1);
    b.w = b.w.map((k) => k * keep);
    const drift = 1 - Math.min(4, tired * 0.7) * dt;
    b.v = [b.v[0] * drift, Math.min(b.v[1], MAX_RISE), b.v[2] * drift];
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
    const still = b.kind ? size(b.v) < 11 && size(b.w) < 1.4 : size(b.v) < 6 && size(b.w) < (b.worn > 1 ? 0.6 : 0.3);
    b.quiet = still ? (b.quiet || 0) + dt : 0;
    if (b.quiet > 0.35) {
      b.asleep = true;
      b.v = [0, 0, 0];
      b.w = [0, 0, 0];
    }
  }

  // x and z are where its back bumper is. side is the way it gets thrown, -1 or 1.
  // most: how many pieces may be rolling about at once (fewer on slow computers).
  function create({ x, z, side, force = 1, speed = 60, most = 26, officer = true, random = Math.random }) {
    const vary = (a, b) => a + random() * (b - a);
    const w = {
      p: [x, MASS_Y, z + HALF_LEN],
      v: [side * (26 + 20 * force) * vary(0.8, 1.2), (98 + 34 * force) * vary(0.88, 1.12), speed + 55 + 40 * force * vary(0.8, 1.2)],
      q: [1, 0, 0, 0],
      // Hit on a back corner: the tail kicks up and round, and it starts to roll.
      w: [vary(1.2, 3.4), -side * vary(1.2, 3.8), -side * (4 + 3 * force) * vary(0.8, 1.25)],
      i: inertia(31, 18, 74),
      verts: SHAPE.map((p) => p.slice()),
      touch: TOUCH,
      wheels: WHEELS.slice(),
      soft: true,
      bar: true,
      glass: true,
      gone: {},
      loose: [],
      most,
      officer, // someone is still inside
      age: 0,
      wait: 0,
      left: 0,
      partLeft: 0,
      asleep: false
    };
    // The hit itself: the tail folds in, worst on the corner you caught
    for (const right of [false, true]) {
      const caught = (right ? 1 : -1) === -side;
      for (const level of [0, 1, 2]) cave(w, [side * 0.25, 0.1, 1], w.verts[at(0, level, right)], caught ? vary(4, 6) : vary(1, 3), 24);
    }
    // ...and it bursts: tail, light bar, and the wheels and door on that side
    const near = side < 0 ? 'R' : 'L';
    for (const id of ['trunk', 'back', side < 0 ? 'wheel1' : 'wheel0', 'spare', 'doorB' + near]) tear(w, id, random);
    dropBar(w, random);
    if (force > 0.9) for (const id of ['doorF' + near, side < 0 ? 'wheel0' : 'wheel1']) tear(w, id, random);
    scraps(w, [0, 2, -HALF_LEN], 6, random);
    return w;
  }

  // A piece comes away and is flung out from the middle of the car.
  function shed(w, kind, spot, fling, random = Math.random) {
    if (w.loose.length >= w.most) return null;
    const m = axes(w.q);
    const r = toWorld(m, spot);
    // Out from the middle, but mostly sideways, so it opens up like a fan
    const out = unit([r[0] + (random() - 0.5) * 30, 0, r[2] * 0.3]);
    const kick = fling * (0.7 + random() * 0.8);
    const b = {
      kind,
      p: add(w.p, r),
      v: add(add([w.v[0] * 0.7, w.v[1] * 0.45, w.v[2] * (0.86 + random() * 0.24)], cross(w.w, r), 0.35), [out[0] * kick, 30 + kick * (0.4 + random() * 0.7), 0]),
      q: w.q.slice(),
      w: [(random() - 0.5) * 20, (random() - 0.5) * 16, (random() - 0.5) * 20],
      asleep: false
    };
    // Never start a piece under the road
    b.p[1] = Math.max(b.p[1], 6);
    w.loose.push(b);
    return b;
  }

  function scraps(w, spot, n, random = Math.random) {
    for (let i = 0; i < n; i++) shed(w, 'scrap', add(spot, [(random() - 0.5) * 22, random() * 6, (random() - 0.5) * 6]), 70, random);
  }

  // The light bar snaps into its red half and its blue half
  function dropBar(w, random = Math.random) {
    w.bar = false;
    shed(w, 'blue', [-4, 25.4 - MASS_Y, -5], 80, random);
    shed(w, 'red', [4, 25.4 - MASS_Y, -5], 80, random);
  }

  const mounted = (w, part) => !w.gone[part.id] && (!part.after || (part.after === 'bar' ? !w.bar : w.gone[part.after]));

  function tear(w, id, random) {
    const part = FITTED.find((f) => f.id === id);
    if (!part || !mounted(w, part)) return false;
    const b = shed(w, part.kind, part.at, part.kind === 'engine' ? 30 : 62, random);
    if (!b) return false;
    // Wheels leave spinning the way they were rolling
    if (part.kind === 'wheel') b.w = add(b.w.map((k) => k * 0.25), axes(w.q)[0], 22);
    w.gone = { ...w.gone, [id]: true };
    w.wheels = w.wheels.filter((hub) => hub !== part.at && (hub[0] !== part.at[0] || hub[2] !== part.at[2]));
    return true;
  }

  // A hard landing takes off whatever was nearest to it.
  function breakUp(w, e, events) {
    const spot = toBody(axes(w.q), sub(e.at, w.p));
    const near = FITTED.filter((f) => mounted(w, f)).sort((a, b) => size(sub(a.at, spot)) - size(sub(b.at, spot)));
    const take = e.speed > 95 ? 4 : e.speed > 55 ? 3 : e.speed > 34 ? 2 : 1;
    let n = 0;
    for (const f of near.slice(0, take)) if (tear(w, f.id)) n++;
    if (e.speed > 50) scraps(w, spot, 2);
    if (n) events.push({ kind: 'part', at: e.at, speed: e.speed, n });
  }

  // ---- the officer: small, round and in a hurry
  // cars: everything he should get out of the way of, { x, z, v, half }. The first
  // one is you.
  const WALK = 146; // the middle of the sidewalk
  const LANE = 60; // where he runs until then: the lane beside you
  function bail(w, cars, events) {
    const you = cars[0] || { x: 0, z: w.p[2] - 200, v: 200 };
    const side = Math.sign(w.p[0] - you.x) || 1;
    const p = [w.p[0], Math.max(w.p[1] + 6, 10), w.p[2]];
    const ahead = p[2] - you.z > 260 ? you.v * 0.7 : you.v;
    w.officer = false;
    w.cop = { kind: 'officer', p, v: [(side * LANE - p[0]) * 0.9, 84, ahead], side, act: 'fly', t: 0, turn: 0, pace: 0, ran: 0, bounced: false };
    events.push({ kind: 'cop', what: 'pop', at: p, speed: 0 });
  }

  function runOfficer(w, dt, cars, events) {
    w.age = (w.age || 0) + dt;
    // Out at the first landing, or sooner if you are about to go past
    const lead = cars.length ? w.p[2] - cars[0].z : 999;
    if (w.officer && w.age > 0.5 && ((w.lands > 0 && w.p[1] < 30) || lead < 190 || w.age > 2.4)) bail(w, cars, events);
    const c = w.cop;
    if (!c) return;
    const go = (act) => { c.act = act; c.t = 0; };
    c.t += dt;

    // Something is coming straight at him: jump for it
    if (c.act !== 'fly' && c.act !== 'dive') {
      const danger = cars.find((car) => Math.abs(c.p[0] - car.x) < car.half + 16 && c.p[2] > car.z - 10
        && c.p[2] - car.z < 40 + Math.max(0, car.v - c.v[2]) * 0.55);
      if (danger) {
        c.side = Math.sign(c.p[0] - danger.x) || c.side;
        c.v = [c.side * 135, 62, danger.v * 0.75];
        go('dive');
        events.push({ kind: 'cop', what: 'dive', at: c.p.slice(), speed: 0 });
      }
    }

    if (c.act === 'fly' || c.act === 'dive') {
      c.v[1] -= GRAVITY * dt;
      // Never let your bumper catch him in mid-air
      if (cars[0] && c.p[2] - cars[0].z < 150) c.v[2] = Math.max(c.v[2], cars[0].v * 1.04);
      c.turn += (c.act === 'fly' ? 8 : 0) * dt;
      c.p = add(c.p, c.v, dt);
      if (c.p[1] <= 0) {
        c.p[1] = 0;
        events.push({ kind: 'cop', what: 'land', at: c.p.slice(), speed: 0 });
        c.turn = 0;
        if (c.bounced) {
          c.v[1] = 0;
          go('sit');
        } else {
          // Once off his backside
          c.bounced = true;
          c.v = [c.v[0] * 0.5, 34, c.v[2] * 0.95];
          go('fly');
          c.turn = 0;
        }
      }
    } else {
      const you = cars[0] || { v: 0 };
      // Straight up the road first, then he peels off to the sidewalk
      const gone = c.ran > 1.9;
      const to = c.side * (gone ? WALK : Math.max(LANE, Math.min(WALK, c.side * c.p[0]))) - c.p[0];
      const there = Math.abs(to) < 8;
      let want = [0, 0];
      if (c.act === 'sit' && c.t > 0.28) go('run');
      if (c.act === 'run') {
        c.ran += dt;
        // Panic keeps him just ahead of you, until he runs out of breath
        const lead = you.z == null ? 0 : c.p[2] - you.z;
        const legs = gone ? 0.62 : lead > 230 ? 0.8 : lead < 190 ? 1.14 : 1;
        want = [there ? 0 : Math.sign(to) * (gone ? 95 : 50), Math.min(820, Math.max(110, you.v * legs))];
        if (there && c.ran > 2.9) go('puff');
      }
      const grip = Math.min(1, (c.act === 'run' ? 7 : 3) * dt);
      c.v = [c.v[0] + (want[0] - c.v[0]) * grip, 0, c.v[2] + (want[1] - c.v[2]) * grip];
      c.p = add(c.p, c.v, dt);
      c.pace += (c.act === 'run' ? 24 : c.act === 'puff' ? 7 : 0) * dt;
    }
    c.p[0] = Math.max(-172, Math.min(172, c.p[0]));
  }

  function step(w, dt, walls = [], cars = []) {
    const events = [];
    w.left = Math.min(0.1, w.left + dt);
    w.partLeft = Math.min(0.1, (w.partLeft || 0) + dt);
    w.gone = w.gone || {};
    w.wait = Math.max(0, (w.wait || 0) - dt);
    while (w.left >= STEP) {
      w.left -= STEP;
      if (!w.asleep) {
        const from = events.length;
        tick(w, walls, events);
        calm(w, STEP);
        for (const e of events.slice(from)) {
          if (e.kind !== 'hit') continue;
          if (!e.metal) {
            // Down hard on its wheels: something still gives
            if (e.speed > 36 && !(w.wait > 0)) {
              w.wait = 0.12;
              breakUp(w, e, events);
            }
            continue;
          }
          if (e.roof && e.speed > 26 && w.glass) {
            w.glass = false;
            events.push({ kind: 'glass', at: e.at, speed: e.speed });
          }
          if (w.bar && (e.roof || e.speed > 70)) {
            dropBar(w);
            events.push({ kind: 'part', at: e.at, speed: e.speed, n: 1 });
          }
          // One landing is many small touches; it breaks things once
          if (e.speed > 18 && !(w.wait > 0)) {
            w.wait = 0.12;
            breakUp(w, e, events);
          }
        }
      }
    }
    while (w.partLeft >= PART_STEP) {
      w.partLeft -= PART_STEP;
      for (const b of w.loose) {
        if (b.asleep) continue;
        tick(b, walls, [], PART_STEP, 3);
        calm(b, PART_STEP);
      }
    }
    runOfficer(w, dt, cars, events);
    return events;
  }

  // Your car ploughs through the pieces lying in the road. Returns where it hit.
  function kick(w, car, speed) {
    const hits = [];
    for (const b of w.loose) {
      if (b.p[1] > 16 || b.p[2] < car.z0 || b.p[2] > car.z1 || Math.abs(b.p[0] - car.x) > car.half + 4) continue;
      if (b.v[2] > speed * 0.9) continue;
      const side = Math.sign(b.p[0] - car.x) || 1;
      b.asleep = false;
      b.quiet = 0;
      b.v = [side * (50 + Math.random() * 60), 55 + Math.random() * 50, speed * (1.05 + Math.random() * 0.2)];
      b.w = [Math.random() * 16, (Math.random() - 0.5) * 14, -side * Math.random() * 16];
      hits.push(b.p.slice());
    }
    return hits;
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
    const person = (b) => (b ? { ...b, p: b.p.slice(), v: b.v.slice() } : null);
    return { ...body(w), loose: w.loose.map(body), cop: person(w.cop) };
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

  // Pieces fade out as you reach them, like everything else beside the road.
  const nearness = (depth) => Math.max(0, Math.min(1, (depth - 42) / 26));

  // A smaller patch on a panel: u runs from corner 0 to 1, v from 0 to 3.
  function patch(ctx, q, u0, v0, u1, v1, color) {
    const on = (u, t) => mix2(mix2(q[0], q[1], u), mix2(q[3], q[2], u), t);
    fill(ctx, [on(u0, v0), on(u1, v0), on(u1, v1), on(u0, v1)], color);
  }

  function drawShadow(ctx, b, view, spread) {
    const { seen, flat } = projector(view);
    const m = axes(b.q);
    const pts = shapeOf(b).verts.map((v) => add(b.p, toWorld(m, v)));
    const low = Math.max(0, Math.min(...pts.map((p) => p[1])));
    for (const [grow, a] of b.kind ? [[1.05, 0.34]] : [[1 + spread + low * 0.006, 0.16], [1, 0.3]]) {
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
    const v = shapeOf(b).verts.map((p) => seen(add(b.p, toWorld(m, p))));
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

  // A tyre with its steel rim, wherever it has rolled to
  function drawTyre(ctx, b, view) {
    const { seen, flat } = projector(view);
    const m = axes(b.q);
    const v = PARTS.wheel.verts.map((p) => seen(add(b.p, toWorld(m, p))));
    if (v.some((p) => p[2] < 14)) return;
    const s = v.map(flat);
    fill(ctx, hull(s), '#101116');
    const mid = seen(b.p);
    const axle = sub(v[RIM], v[0]);
    const right = dot(axle, mid) < 0;
    const face = right ? s.slice(RIM) : s.slice(0, RIM);
    const c = face.reduce((a, p) => [a[0] + p[0] / RIM, a[1] + p[1] / RIM], [0, 0]);
    const ring = (k) => face.map((p) => mix2(c, p, k));
    const lit = 0.55 + 0.45 * Math.abs(dot(m[0], LIGHT));
    fill(ctx, face, rgb([30, 31, 37], lit));
    fill(ctx, ring(0.64), rgb([128, 132, 140], lit));
    // Dark slots, so you can see it spin
    const r = ring(0.52);
    for (const i of [0, 2, 4, 6]) fill(ctx, [mix2(c, r[i], 0.45), r[i], r[(i + 1) % RIM], mix2(c, r[(i + 1) % RIM], 0.45)], rgb([34, 36, 42], lit));
  }

  const SHIRT = '#93b4d6', SHIRT_DARK = '#6b8bb0', PANTS = '#232f50', SKIN = '#e8b594', SHOE = '#12141b';
  const CAP = '#25335a', CAP_DARK = '#182242', HAIR = '#6b4a30';
  const OFFICER_SIZE = 0.78;
  // Drawn flat, facing the camera or away from it: mostly head and belly, with
  // stubby arms and legs. Feet at 0,0; about 32 tall with his cap on.
  function drawOfficer(ctx, c, view) {
    const { seen, flat } = projector(view);
    const spot = seen(c.p);
    const [x, y] = flat(spot);
    const k = view.fov / spot[2] * OFFICER_SIZE;
    const oval = (cx, cy, rx, ry, color, tilt = 0) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, tilt, 0, Math.PI * 2);
      ctx.fill();
    };
    const line = (color, wide, ...pts) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = wide;
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.stroke();
    };
    // Shadow stays on the road
    const floor = flat(seen([c.p[0], 0, c.p[2]]));
    oval(floor[0], floor[1], 9 * k, 2.2 * k, `rgba(0,0,0,${(0.42 / (1 + c.p[1] * 0.04)).toFixed(3)})`);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const run = c.act === 'run', sit = c.act === 'sit', puff = c.act === 'puff', dive = c.act === 'dive';
    const air = c.act === 'fly' || dive;
    if (air) {
      ctx.translate(0, -13);
      ctx.rotate(dive ? c.side * 1.25 : c.turn * c.side);
      ctx.translate(0, 13);
    }
    const s = Math.sin(c.pace), cs = Math.cos(c.pace);
    const front = !run && !dive;
    const low = sit ? 3.6 : puff ? 0.8 : 0;
    const bob = run ? Math.abs(cs) * 2 : puff ? s * 0.4 : 0;
    ctx.translate(run ? s * 0.8 : 0, low - bob);
    if (run) ctx.rotate(s * 0.12);

    // Stubby legs, big round shoes
    for (const e of [-1, 1]) {
      const up = run ? Math.max(0, s * e) * 4 : 0;
      const foot = sit ? [e * 5.4, -5] : air ? [e * 5.6, -0.6] : [e * 3.4, bob - low - up - 1.2];
      line(PANTS, 4.8, [e * 3, -6], foot);
      oval(foot[0] + e * 0.5, foot[1] + (sit ? 0 : 0.2), 2.9, sit ? 2.8 : 1.9, SHOE);
      if (sit) oval(foot[0] + e * 0.5, foot[1], 1.7, 1.6, '#2b2f3b');
    }
    const arms = () => {
      for (const e of [-1, 1]) {
        const wave = Math.sin(c.pace * 1.15 + e);
        const hand = puff ? [e * 5.4, -5.2] : sit ? [e * 9.6, -5.4] : air ? [e * 11, -16.5] : [e * (10.6 + wave), -17.5 + wave * e * 2.6];
        line(SHIRT_DARK, 4, [e * 6.4, -12], [(e * 6.4 + hand[0] * 2) / 3 + (puff ? e * 2.4 : 0), (-12 + hand[1] * 2) / 3]);
        oval(hand[0], hand[1], 2.1, 2.1, SKIN);
      }
    };
    if (!puff) arms();
    // Round little body
    const jig = run ? Math.sin(c.pace * 2) * 0.5 : 0;
    oval(0, -6.8, 7.2 + jig * 0.5, 3.8, PANTS);
    oval(0, -10.4, 8.2 + jig, 6.4 - jig * 0.6, SHIRT_DARK);
    oval(0.7, -10.8, 7.5 + jig, 5.8 - jig * 0.6, SHIRT);
    line(CAP_DARK, 1.5, [-7, -6.8], [0, -5.6], [7, -6.8]);
    if (front) {
      oval(0, -5.8, 1.2, 0.9, '#e6c25a');
      line(CAP_DARK, 1.5, [0, -14.5], [0, -10]);
      oval(3.9, -12, 1.2, 1.3, '#f0cd66');
    }
    if (puff) arms();

    // Big round head
    const hy = -20.5 + (puff ? 0.8 + s * 0.3 : 0);
    for (const e of [-1, 1]) oval(e * 6.7, hy + 0.6, 1.5, 1.7, '#d99f7e');
    oval(0, hy, 6.9, 6.3, SKIN);
    if (front) {
      const blink = puff && s > 0.55;
      for (const e of [-1, 1]) {
        oval(e * 4.6, hy + 2.3, 1.5, 1, 'rgba(236,120,110,0.55)');
        if (blink) {
          line('#2a2024', 0.7, [e * 2.6 - 1.2, hy + 0.3], [e * 2.6, hy + 0.8], [e * 2.6 + 1.2, hy + 0.3]);
        } else {
          oval(e * 2.6, hy + 0.2, 1.45, 1.8, '#1d1a20');
          oval(e * 2.6 + 0.5, hy - 0.5, 0.6, 0.7, '#ffffff');
          oval(e * 2.6 - 0.4, hy + 0.9, 0.3, 0.3, '#ffffff');
        }
      }
      oval(0, hy + 1.9, 0.9, 0.7, '#dc9a80');
      // A tiny mustache over a tiny mouth
      oval(-1.1, hy + 3, 1.4, 0.7, HAIR, 0.25);
      oval(1.1, hy + 3, 1.4, 0.7, HAIR, -0.25);
      oval(0, hy + 4.5, 0.8, sit ? 0.5 : 0.9 + (puff ? s * 0.25 : 0), '#7a2b2a');
    } else {
      ctx.fillStyle = HAIR;
      ctx.beginPath();
      ctx.ellipse(0, hy, 6.9, 5.4, 0, Math.PI * 0.94, Math.PI * 2.06);
      ctx.quadraticCurveTo(0, hy + 4.4, -6.8, hy + 1);
      ctx.fill();
    }

    // The cap hops a little with every step
    const hop = run ? Math.abs(s) * 1.1 : c.act === 'fly' ? 1.6 : 0;
    ctx.translate(0, hy - 3.2 - hop);
    ctx.rotate(sit ? 0.2 : run ? -s * 0.06 : 0);
    if (front) oval(0, 0.7, 6.2, 1.7, '#0f121b');
    ctx.fillStyle = CAP;
    ctx.beginPath();
    ctx.moveTo(-6.3, -1.6);
    ctx.bezierCurveTo(-10.6, -4.6, -8, -8, 0, -8.2);
    ctx.bezierCurveTo(8, -8, 10.6, -4.6, 6.3, -1.6);
    ctx.fill();
    oval(0.8, -6.4, 5.6, 1.2, 'rgba(120,146,200,0.35)');
    // Chicago's checkerboard band
    ctx.fillStyle = '#f2f2ee';
    ctx.fillRect(-6.4, -2.6, 12.8, 3);
    ctx.fillStyle = CAP_DARK;
    for (let i = 0; i < 8; i++) ctx.fillRect(-6.4 + i * 1.6, i % 2 ? -2.6 : -1.1, 1.6, 1.5);
    if (front) {
      oval(0, -4.6, 1.7, 1.8, '#f0cd66');
      oval(0, -4.6, 0.8, 0.9, '#c99b35');
    }
    ctx.restore();
  }

  function drawPart(ctx, b, view) {
    if (b.kind === 'officer') return drawOfficer(ctx, b, view);
    if (b.kind === 'wheel') return drawTyre(ctx, b, view);
    const steel = [92, 98, 110];
    const paint = {
      red: (q, lit) => fill(ctx, q, rgb([214, 48, 44], lit)),
      blue: (q, lit) => fill(ctx, q, rgb([48, 104, 228], lit)),
      scrap: (q, lit) => fill(ctx, q, rgb([70, 92, 130], lit)),
      door: (q, lit, name) => {
        fill(ctx, q, rgb(name === 'l' ? NAVY : name === 'r' ? [58, 66, 82] : [30, 44, 72], lit));
        if (name !== 'l' && name !== 'r') return;
        patch(ctx, q, 0.05, 0, 0.95, 0.24, rgb([24, 36, 62], lit));
        patch(ctx, q, 0.1, 0.42, 0.9, 0.62, rgb([206, 212, 222], lit));
        patch(ctx, q, 0.12, 0.76, 0.3, 0.86, rgb([140, 156, 184], lit));
      },
      hood: (q, lit, name) => {
        fill(ctx, q, rgb(name === 't' ? NAVY : name === 'b' ? [40, 46, 58] : [30, 46, 76], lit));
        if (name === 't') {
          patch(ctx, q, 0, 0.24, 1, 0.28, rgb([66, 102, 158], lit));
          patch(ctx, q, 0, 0.72, 1, 0.76, rgb([28, 50, 90], lit));
        }
        if (name === 'b') patch(ctx, q, 0.15, 0.15, 0.85, 0.85, rgb([28, 32, 42], lit));
      },
      roof: (q, lit, name) => fill(ctx, q, rgb(name === 'b' ? [120, 116, 108] : [66, 102, 160], lit)),
      bumper: (q, lit, name) => {
        fill(ctx, q, rgb([36, 54, 90], lit));
        if (name === 'n' || name === 'f') patch(ctx, q, 0.12, 0.25, 0.4, 0.75, rgb([168, 172, 176], lit));
      },
      engine: (q, lit, name) => {
        fill(ctx, q, rgb([86, 86, 90], lit));
        patch(ctx, q, 0.14, 0.18, 0.86, 0.4, rgb([44, 45, 50], lit));
        patch(ctx, q, 0.14, 0.58, 0.86, 0.8, rgb(name === 't' ? [150, 60, 44] : steel, lit));
      }
    };
    paint.trunk = paint.hood;
    paint.bar = paintBar(ctx);
    drawBox(ctx, b, view, paint[b.kind] || ((q, lit) => fill(ctx, q, rgb(steel, lit))));
  }

  // view.keep(z) says which pieces this pass should draw: the ones beyond your
  // car, or the ones between it and the camera.
  function draw(ctx, w, view, photo) {
    const keep = view.keep || (() => true);
    const { seen } = projector(view);
    const base = ctx.globalAlpha;
    const loose = w.loose.concat(w.cop || []).map((b) => ({ b, deep: seen(b.p)[2] }))
      .filter(({ b, deep }) => deep > 42 && deep < (b.kind === 'scrap' ? 600 : 1250) && keep(b.p[2]))
      .sort((a, b) => b.deep - a.deep);
    const bits = (list, shade) => {
      for (const { b, deep } of list) {
        ctx.globalAlpha = base * nearness(deep);
        if (shade) {
          if (deep < 520 && PARTS[b.kind]) drawShadow(ctx, b, view, 0.2);
        }
        else drawPart(ctx, b, view);
      }
      ctx.globalAlpha = base;
    };
    ctx.save();
    ctx.lineJoin = 'round';
    bits(loose, true);
    const deep = seen(w.p)[2];
    const whole = deep > 40 && deep < 1250 && keep(w.p[2]);
    bits(whole ? loose.filter((l) => l.b.p[2] >= w.p[2]) : loose);
    if (whole) {
      ctx.globalAlpha = base * Math.max(0, Math.min(1, (deep - 40) / 25));
      drawBody(ctx, w, view, photo);
      ctx.globalAlpha = base;
      bits(loose.filter((l) => l.b.p[2] < w.p[2]));
    }
    ctx.restore();
  }

  function drawBody(ctx, w, view, photo) {
    const gone = w.gone || {};
    const { seen, flat } = projector(view);
    const m = axes(w.q);
    const place = (p) => seen(add(w.p, toWorld(m, p)));
    const v = w.verts.map(place);
    if (v.some((p) => p[2] < 14)) return;
    const s = v.map(flat);
    ctx.save();
    ctx.lineJoin = 'round';
    drawShadow(ctx, w, view, 0.12);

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
    const mark = (q, ...rest) => patch(ctx, q, ...rest);
    const HOLE = [9, 10, 14];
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
          mark(q, 0.44, 0, 0.56, 1, rgb([22, 23, 28], lit));
          mark(q, 0.68, 0, 0.74, 1, rgb([120, 116, 108], lit));
          if (i === 0 || i === 3) mark(q, 0.04, 0.72, 0.96, 0.86, rgb([72, 74, 80], lit));
        });
      }
      for (const right of [false, true]) {
        for (let i = 0; i < 5; i++) {
          const open = (i === 1 && gone[right ? 'doorBR' : 'doorBL']) || (i === 2 && gone[right ? 'doorFR' : 'doorFL']);
          panel([at(i, 0, right), at(i + 1, 0, right), at(i + 1, 1, right), at(i, 1, right)], middle, [27, 42, 72], (q, lit) => {
            if (open) mark(q, 0.06, 0.35, 0.94, 1, rgb(HOLE, 1));
          });
          panel([at(i, 1, right), at(i + 1, 1, right), at(i + 1, 2, right), at(i, 2, right)], middle, NAVY, (q, lit) => {
            if (open) {
              // No door: a black hole with a bit of seat showing
              mark(q, 0.06, 0, 0.94, 1, rgb(HOLE, 1));
              mark(q, 0.2, 0, 0.62, 0.62, rgb([62, 54, 48], lit));
              return;
            }
            // Door gaps and handles
            if (i === 1 || i === 2) {
              mark(q, 0.96, 0, 1, 1, rgb([14, 20, 36], lit));
              mark(q, i === 1 ? 0.1 : 0.12, 0.7, i === 1 ? 0.26 : 0.26, 0.82, rgb([120, 138, 168], lit));
            }
          });
        }
        if (!gone[right ? 'doorBR' : 'doorBL'] && !gone[right ? 'doorFR' : 'doorFL']) lettering(right);
      }
      // Trunk, the shelf under the cabin, hood
      panel([at(0, 2, false), at(0, 2, true), at(1, 2, true), at(1, 2, false)], middle, NAVY, (q, lit) => {
        if (gone.trunk) {
          mark(q, 0.08, 0.06, 0.92, 0.94, rgb(HOLE, 1));
          if (!gone.spare) mark(q, 0.34, 0.25, 0.66, 0.75, rgb([48, 50, 56], lit));
          return;
        }
        wrap(q, lit, [[200, 345], [830, 345], [800, 258], [245, 258]]);
      });
      for (const i of [1, 2]) panel([at(i, 2, false), at(i, 2, true), at(i + 1, 2, true), at(i + 1, 2, false)], middle, DARK);
      for (const i of [3, 4]) {
        panel([at(i, 2, false), at(i, 2, true), at(i + 1, 2, true), at(i + 1, 2, false)], middle, NAVY, (q, lit) => {
          if (gone.hood) {
            // The engine bay, with or without an engine in it
            mark(q, 0.08, i === 3 ? 0.08 : 0, 0.92, i === 3 ? 1 : 0.7, rgb(HOLE, 1));
            if (!gone.engine && i === 3) {
              mark(q, 0.3, 0.25, 0.7, 0.9, rgb([96, 96, 100], lit));
              mark(q, 0.36, 0.38, 0.64, 0.56, rgb([150, 60, 44], lit));
            }
            return;
          }
          mark(q, 0.24, 0, 0.27, 1, rgb([62, 96, 150], lit));
          mark(q, 0.73, 0, 0.76, 1, rgb([28, 50, 90], lit));
        });
      }
      // Tail, from the picture
      panel([at(0, 1, false), at(0, 1, true), at(0, 0, true), at(0, 0, false)], middle, DARK, (q, lit) => {
        wrap(q, lit, [[137, 488], [903, 488], [850, 636], [190, 636]]);
        if (gone.back) {
          mark(q, 0.03, 0.12, 0.97, 0.9, rgb([18, 19, 24], lit));
          mark(q, 0.08, 0.38, 0.92, 0.58, rgb([104, 106, 110], lit));
        }
      });
      panel([at(0, 2, false), at(0, 2, true), at(0, 1, true), at(0, 1, false)], middle, DARK, (q, lit) => {
        wrap(q, lit, [[165, 345], [872, 345], [903, 488], [137, 488]]);
      });
      // Nose: lamps, grille, bumper
      panel([at(5, 1, false), at(5, 1, true), at(5, 0, true), at(5, 0, false)], middle, [24, 32, 52], (q, lit) => {
        mark(q, 0.2, 0.35, 0.8, 0.75, rgb([10, 11, 16], lit));
        if (gone.front) mark(q, 0.06, 0.38, 0.94, 0.6, rgb([104, 106, 110], lit));
      });
      panel([at(5, 2, false), at(5, 2, true), at(5, 1, true), at(5, 1, false)], middle, NAVY, (q, lit) => {
        mark(q, 0.3, 0.2, 0.7, 0.85, rgb([12, 14, 20], lit));
        mark(q, 0.04, 0.15, 0.25, 0.8, rgb([196, 198, 186], lit));
        mark(q, 0.75, 0.15, 0.96, 0.8, rgb([196, 198, 186], lit));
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
          mark(q, 0.08, 0.12, 0.46, 0.84, rgb(pane, lit));
          mark(q, 0.52, 0.12, 0.9, 0.84, rgb(pane, lit));
        });
      }
      panel([...rows(0), ...rows(2).reverse()], core, pane, (q, lit) => {
        if (w.glass) wrap(q, lit, [[245, 258], [800, 258], [700, 92], [345, 92]]);
        else broken(q, lit);
      });
      panel([...rows(1), ...rows(3).reverse()], core, pane, (q, lit) => {
        if (w.glass) mark(q, 0.1, 0.1, 0.45, 0.9, rgb([84, 120, 150], lit));
        else broken(q, lit);
      });
      panel([...rows(2), ...rows(3).reverse()], core, [66, 102, 160], (q, lit) => {
        if (!gone.roof) return;
        mark(q, 0.08, 0.08, 0.92, 0.92, rgb(HOLE, 1));
        mark(q, 0.16, 0.3, 0.42, 0.55, rgb([62, 54, 48], lit));
        mark(q, 0.58, 0.3, 0.84, 0.55, rgb([62, 54, 48], lit));
      });
    };

    const bar = () => {
      if (!w.bar) return;
      const lift = [0, 25.2 - MASS_Y, -5];
      drawBox(ctx, { kind: null, q: w.q, p: add(w.p, toWorld(m, lift)), verts: box(7.6, 0.9, 1.8) }, view, paintBar(ctx));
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
    if (cam[1] < 24.3 - MASS_Y) bar();
    if (cam[1] < 16.2 - MASS_Y) house();
    far.forEach(wheel);
    body();
    close.forEach(wheel);
    if (cam[1] >= 16.2 - MASS_Y) house();
    if (cam[1] >= 24.3 - MASS_Y) bar();
    ctx.restore();
  }

  const api = { create, step, shove, kick, copy, draw, HALF_LEN, GRAVITY, axes };
  if (typeof window !== 'undefined') window.CarWreck = api;
  else globalThis.CarWreck = api;
})();

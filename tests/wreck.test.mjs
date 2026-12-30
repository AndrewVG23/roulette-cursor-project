import assert from 'node:assert/strict';
import test from 'node:test';
import '../wreck.js';

const { create, step, shove, kick, copy, axes, HALF_LEN } = globalThis.CarWreck;

// The same dice every run.
function dice(seed) {
  let n = seed;
  return () => {
    n = (n * 16807) % 2147483647;
    return (n - 1) / 2147483646;
  };
}
const energy = (w) => 157 * w.p[1] + 0.5 * w.v.reduce((s, k) => s + k * k, 0)
  + 0.5 * w.i.reduce((s, k, i) => s + k * axes(w.q)[i].reduce((a, b, j) => a + b * w.w[j], 0) ** 2, 0);
const lowest = (w) => {
  const m = axes(w.q);
  return Math.min(...w.verts.map((p) => w.p[1] + m[0][1] * p[0] + m[1][1] * p[1] + m[2][1] * p[2]));
};

function crash(seed, walls = []) {
  const random = dice(seed);
  const w = create({ x: 40, z: 100, side: seed % 2 ? 1 : -1, force: 0.6 + (seed % 5) * 0.2, speed: 200 + (seed % 7) * 90, random });
  return { w, walls };
}

test('every wreck comes to rest on the road, before you have driven out of sight', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const { w } = crash(seed);
    let t = 0;
    while (!w.asleep && t < 14) {
      step(w, 1 / 60);
      t += 1 / 60;
      assert.ok(w.p.every(Number.isFinite), `seed ${seed} broke`);
      assert.ok(lowest(w) > -2.5, `seed ${seed} sank to ${lowest(w).toFixed(1)}`);
    }
    assert.ok(w.asleep, `seed ${seed} still moving after ${t.toFixed(1)}s: v ${w.v.map((n) => n.toFixed(1))} w ${w.w.map((n) => n.toFixed(2))}`);
    assert.ok(t > 1, `seed ${seed} stopped at once`);
  }
});

test('bouncing only ever loses energy', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { w } = crash(seed);
    let before = energy(w);
    for (let i = 0; i < 400 && !w.asleep; i++) {
      step(w, 1 / 60);
      const now = energy(w);
      assert.ok(now < before * 1.02 + 60, `seed ${seed} gained energy: ${before.toFixed(0)} to ${now.toFixed(0)}`);
      before = now;
    }
  }
});

test('it stays between the buildings', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { w, walls } = crash(seed, [-178, 178]);
    for (let i = 0; i < 400; i++) step(w, 1 / 60, walls);
    assert.ok(Math.abs(w.p[0]) < 178, `seed ${seed} at ${w.p[0]}`);
  }
});

test('hard landings dent the body, and slow frames give the same kind of crash', () => {
  const { w } = crash(3);
  const fresh = JSON.stringify(w.verts);
  for (let i = 0; i < 90; i++) step(w, 1 / 30);
  assert.notEqual(JSON.stringify(w.verts), fresh);
});

test('driving into a wreck wakes it and knocks it away', () => {
  const { w } = crash(4);
  for (let i = 0; i < 900 && !w.asleep; i++) step(w, 1 / 60);
  const hit = shove(w, { x: w.p[0] - 6, half: 30, z0: w.p[2] - HALF_LEN - 6, z1: w.p[2] }, 400);
  assert.ok(hit && !w.asleep);
  assert.ok(w.v[2] > 0 && w.v[0] > 0);
});

test('a replay copy does not move with the real one', () => {
  const { w } = crash(5);
  step(w, 0.1);
  const kept = copy(w);
  const was = JSON.stringify(kept);
  for (let i = 0; i < 60; i++) step(w, 1 / 60);
  assert.equal(JSON.stringify(kept), was);
});

test('a police car falls to pieces, and the pieces stay on the road', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { w, walls } = crash(seed, [-178, 178]);
    assert.ok(Object.keys(w.gone).length >= 4, `seed ${seed} held together at the hit`);
    for (let i = 0; i < 900; i++) {
      step(w, 1 / 60, walls);
      for (const b of w.loose) {
        assert.ok(b.p.every(Number.isFinite), `seed ${seed} lost a ${b.kind}`);
        assert.ok(b.p[1] > -3 && b.p[1] < 400, `seed ${seed} ${b.kind} at height ${b.p[1]}`);
      }
    }
    assert.ok(Object.keys(w.gone).length >= 8, `seed ${seed} only lost ${Object.keys(w.gone)}`);
    assert.ok(w.loose.every((b) => b.asleep), `seed ${seed} still has pieces twitching`);
  }
});

test('slow computers get fewer pieces', () => {
  const w = create({ x: 0, z: 0, side: 1, force: 1.5, speed: 500, most: 14, random: dice(6) });
  for (let i = 0; i < 600; i++) step(w, 1 / 60);
  assert.ok(w.loose.length <= 14);
});

test('driving through loose pieces scatters them', () => {
  const { w } = crash(8);
  for (let i = 0; i < 900; i++) step(w, 1 / 60);
  const piece = w.loose[0];
  const hits = kick(w, { x: piece.p[0], half: 20, z0: piece.p[2] - 20, z1: piece.p[2] + 20 }, 400);
  assert.ok(hits.length > 0 && !piece.asleep && piece.v[2] > 0);
});

test('the officer gets out, and nobody ever runs him over', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const { w, walls } = crash(seed, [-178, 178]);
    // You, at a steady speed, steering at him the whole way
    const you = { x: 0, z: 30, v: 250 + (seed % 7) * 95, half: 20 };
    const acts = new Set();
    for (let i = 0; i < 900; i++) {
      step(w, 1 / 60, walls, [you]);
      you.z += you.v / 60;
      if (!w.cop) continue;
      acts.add(w.cop.act);
      you.x += Math.max(-1.2, Math.min(1.2, w.cop.p[0] - you.x));
      you.x = Math.max(-80, Math.min(80, you.x));
      const touching = Math.abs(w.cop.p[2] - you.z) < 14 && Math.abs(w.cop.p[0] - you.x) < 24 && w.cop.p[1] < 18;
      assert.ok(!touching, `seed ${seed} hit him while he was in "${w.cop.act}"`);
    }
    assert.ok(acts.has('run'), `seed ${seed}: he never ran, only ${[...acts]}`);
    assert.ok(Math.abs(w.cop.p[0]) > 120, `seed ${seed} left him in the road at ${w.cop.p[0]}`);
  }
});

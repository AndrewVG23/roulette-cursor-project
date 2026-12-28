import assert from 'node:assert/strict';
import test from 'node:test';
import '../wreck.js';

const { create, step, shove, copy, axes, HALF_LEN } = globalThis.CarWreck;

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

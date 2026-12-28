import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const box = createContext({ window: {} });
runInContext(read('assets/gold-coast-map.js'), box);
const oldRoute = box.window.GOLD_COAST_MAP.route;
runInContext(read('assets/chicago-blocks.js'), box);
runInContext(read('city-blocks.js'), box);
const data = box.window.CHICAGO_BLOCKS;
const city = box.window.CityBlocks.create(data);
const shop = (name) => city.shops.find((s) => s.name === name);

test('the corrected route keeps the same distances and never jumps', () => {
  assert.equal(data.route.length, oldRoute.length);
  data.route.forEach((seg, i) => {
    assert.equal(seg.z0, oldRoute[i].z0);
    assert.equal(seg.z1, oldRoute[i].z1);
    if (!i) return;
    const a = data.route[i - 1].pts.at(-1), b = seg.pts[0];
    const gap = Math.hypot((a[0] - b[0]) * 110540, (a[1] - b[1]) * 82850);
    assert.ok(gap < 25, `gap of ${gap.toFixed(0)} m before ${seg.z0}`);
  });
});

test('buildings on one side never run through each other', () => {
  for (const side of [-1, 1]) {
    const row = city.lots.filter((l) => l.side === side).sort((a, b) => a.z0 - b.z0);
    for (let i = 1; i < row.length; i++) assert.ok(row[i].z0 >= row[i - 1].z1 - 4, `${row[i - 1].name} / ${row[i].name}`);
  }
  for (const l of city.lots) assert.ok(l.z1 > l.z0 && l.floors >= 1 && l.floors <= 75, l.name);
});

test('the lake side of Lake Shore Drive stays open', () => {
  assert.equal(city.lots.filter((l) => l.side === 1 && l.z0 < 8800).length, 0);
});

test('every business has a building behind it and room for its sign', () => {
  for (const s of city.shops) assert.ok(city.lots.some((l) => l.shops.includes(s)), s.name);
  for (const a of city.shops) for (const b of city.shops) {
    if (a !== b && a.side === b.side) assert.ok(Math.abs(a.z - b.z) >= Math.min(a.half, b.half), `${a.name} / ${b.name}`);
  }
});

test('known places are on the right side in the right order', () => {
  // Eastbound on Division: even numbers (north) on the left, odd on the right
  assert.equal(shop("Butch McGuire's").side, -1);
  assert.equal(shop('She-nannigans').side, -1);
  assert.equal(shop('The Lodge Tavern').side, 1);
  // Southbound on Clark: odd (east) on the left, even (west) on the right
  assert.equal(shop('The Kerryman').side, -1);
  assert.equal(shop("Portillo's").side, 1);
  assert.equal(shop('Blue Chicago').side, 1);
  const order = ['Potash Market', "Butch McGuire's", 'Perillo BMW', 'Celtic Crossing', 'The Kerryman', "Portillo's", "McDonald's", 'Blue Chicago', "Stan's Donuts", 'Whole Foods Market'];
  const at = order.map((n) => shop(n).z);
  assert.deepEqual([...at].sort((a, b) => a - b), at);
});

test('places that have closed are not on the street', () => {
  for (const gone of ['Bandera', 'Bed Bath', 'Sugar Factory', 'Eddie V', 'Devereaux', 'Rainforest', 'Hard Rock', 'Fado']) {
    assert.ok(!city.shops.some((s) => s.name.includes(gone)), gone);
  }
});

test('the map names the street you are on', () => {
  const { whereAt } = box.window.CityBlocks;
  assert.equal(whereAt(city, 21700), 'Clark St at Chicago Ave');
  assert.equal(whereAt(city, 15500), 'Division St at Dearborn St');
  assert.match(whereAt(city, 24400), /^Grand Ave at Michigan Ave$/);
});

test('OpenStreetMap is credited', () => {
  assert.match(data.credit, /OpenStreetMap/);
  assert.match(read('city-blocks.js'), /© OpenStreetMap/);
});

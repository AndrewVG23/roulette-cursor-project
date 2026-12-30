import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const box = createContext({ window: {} });
runInContext(read('assets/gold-coast-map.js'), box);
const oldRoute = box.window.GOLD_COAST_MAP.route;
runInContext(read('assets/chicago-blocks.js'), box);
runInContext(read('facades.js'), box);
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

test('every building has a way to be drawn, and heights that were wrong stay fixed', () => {
  const { LOOKS, heightOf } = box.window.Facades;
  for (const l of city.lots) {
    assert.ok(LOOKS[l.look], `${l.name}: ${l.look}`);
    assert.equal(l.h, heightOf(l.floors));
    if (l.tower) assert.ok(LOOKS[l.tower.look] && l.tower.h > l.h && l.tower.z0 > l.z0 && l.tower.z1 < l.z1, l.name);
  }
  const floors = (name) => city.lots.find((l) => l.name === name).floors;
  assert.equal(floors('The Drake Hotel'), 13);
  assert.equal(floors('Drake Tower'), 30);
  assert.equal(floors('Bush Temple of Music'), 5);
  assert.ok(floors('355 East Ohio Street') > 50);
});

test('the City of Chicago notice is on the site', () => {
  assert.match(read('privacy.html'), /data that has been modified for use from its original source, www\.cityofchicago\.org/);
});

test('the skyline has the real towers in the right places', () => {
  runInContext(read('assets/chicago-skyline.js'), box);
  const sky = box.window.CHICAGO_SKYLINE;
  const tower = (name) => sky.towers.find((t) => t.name === name);
  assert.ok(sky.towers.length > 900);
  assert.equal(tower('Willis Tower').h, 442);
  assert.ok(tower('Willis Tower').boxes.length > 6, 'Willis steps back');
  assert.equal(tower('875 N Michigan').h, 344);
  // Downtown lies south of the drive, and nothing stands in the lake
  assert.ok(tower('Aon Center').at[0] < 41.888);
  for (const t of sky.towers) assert.ok(t.at[1] < -87.605 && t.h >= 30 && t.h <= 443 && t.boxes.length, JSON.stringify(t.at));
  assert.equal(new Set(sky.blocks.rows.map((r) => r.length)).size, 1);
  assert.match(read('assets/chicago-skyline.js').slice(0, 400), /OpenStreetMap contributors[\s\S]*City of Chicago/);
});

test('the skyline paints in all four directions without covering the title bar', () => {
  const calls = { n: 0, top: Infinity };
  const pen = new Proxy({}, {
    get: (o, k) => (k in o ? o[k] : k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : (...a) => {
      calls.n++;
      if (k === 'fillRect') { assert.ok(a.every(Number.isFinite), `fillRect ${a}`); if (calls.on) calls.top = Math.min(calls.top, a[1]); }
    }),
    set: (o, k, v) => { o[k] = v; return true; }
  });
  box.document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };
  box.performance = performance;
  runInContext(read('skyline.js'), box);
  const city2 = box.window.Skyline.create(box.window.CHICAGO_SKYLINE, data.route.map((r) => r.pts));
  calls.on = true;
  for (const heading of [0, 1.57, 3.14, -1.57]) {
    calls.n = 0; calls.top = Infinity;
    box.window.Skyline.paint(pen, city2, { W: 1280, H: 800, y: 368, sway: 0, focal: 577, heading, here: [41.8985, -87.6312], mLat: 110540, mLon: 82850, px: 1, time: 1, hide: () => 0 });
    assert.ok(calls.n > 100, `something to see at ${heading}`);
    assert.ok(calls.top > 60, `nothing above ${calls.top}`);
  }
});

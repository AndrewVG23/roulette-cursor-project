// Builds assets/chicago-skyline.js: the towers seen from the Night Drive, with
// their real outlines, heights and setbacks, and how built-up each block is.
// Outlines and tower parts are from OpenStreetMap; floor counts and years that
// it lacks are from the City of Chicago's Building Footprints.
//
//   node scripts/build-skyline.mjs [folder for the downloads]
//
// Downloads are kept in the folder and reused; delete them to refresh.
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = process.argv[2] || '/tmp/chicago-blocks';
const S = 41.855, W = -87.665, N = 41.995, E = -87.6;
const BOX = `${S},${W},${N},${E}`;
const M_LAT = 110540, M_LON = 82850;
mkdirSync(CACHE, { recursive: true });

const TALL = '~"^([1-9][0-9]|1[0-9][0-9])"';
const QUERIES = {
  'skyline-osm': `[out:json][timeout:160];(way["building"]["height"](${BOX});way["building"]["building:levels"${TALL}](${BOX});relation["building"]["building:levels"${TALL}](${BOX});relation["building"]["height"](${BOX}););out geom tags;`,
  'skyline-parts': `[out:json][timeout:160];(way["building:part"](${BOX});relation["building:part"](${BOX}););out geom tags;`,
  'skyline-any': `[out:json][timeout:160];(way["building"](${BOX});relation["building"](${BOX}););out ids bb;`
};
async function load(name) {
  const file = join(CACHE, `${name}.json`);
  if (!existsSync(file)) {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'User-Agent': 'cashforcopper-map-build/1.0 (https://cashforcopper.us)', Accept: 'application/json' },
      body: new URLSearchParams({ data: QUERIES[name] })
    });
    if (!res.ok) throw new Error(`OpenStreetMap ${name}: ${res.status}`);
    writeFileSync(file, await res.text());
  }
  return JSON.parse(readFileSync(file, 'utf8')).elements;
}
async function loadCity() {
  const file = join(CACHE, 'skyline-city.json');
  if (!existsSync(file)) {
    const q = new URLSearchParams({
      $select: 'the_geom,f_add1,st_name1,stories,year_built,bldg_name1,bldg_statu',
      $where: `within_box(the_geom,${N},${W},${S},${E}) AND stories >= 10`, $limit: '20000'
    });
    const res = await fetch(`https://data.cityofchicago.org/resource/syp8-uezg.json?${q}`);
    if (!res.ok) throw new Error(`City of Chicago: ${res.status}`);
    writeFileSync(file, await res.text());
  }
  return JSON.parse(readFileSync(file, 'utf8')).filter((r) => r.the_geom && r.bldg_statu === 'ACTIVE').map((r) => {
    const ring = r.the_geom.coordinates[0][0].map(([lon, lat]) => ({ lat, lon }));
    return { ring, floors: +r.stories, year: +r.year_built > 1800 ? +r.year_built : 0, ...middle(ring) };
  });
}

const ringOf = (e) => e.geometry || (e.members || []).filter((m) => m.geometry && m.role !== 'inner').flatMap((m) => m.geometry);
function middle(ring) {
  const la = ring.map((p) => p.lat), lo = ring.map((p) => p.lon);
  return { lat: (Math.min(...la) + Math.max(...la)) / 2, lon: (Math.min(...lo) + Math.max(...lo)) / 2 };
}
// Outline in metres east and north of the middle, without its dents
function hull(ring, at) {
  const p = ring.map((q) => [(q.lon - at.lon) * M_LON, (q.lat - at.lat) * M_LAT]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
      out.push(q);
    }
    return out.slice(0, -1);
  };
  let h = [...half(p), ...half([...p].reverse())];
  // Drop the corner that matters least until only real corners are left
  while (h.length > 4) {
    let least = Infinity, at2 = 0;
    h.forEach((q, i) => {
      const a = Math.abs(turn(h[(i + h.length - 1) % h.length], q, h[(i + 1) % h.length])) / 2;
      if (a < least) { least = a; at2 = i; }
    });
    if (least > 14 && h.length <= 8) break;
    h.splice(at2, 1);
  }
  return h;
}
const area = (h) => Math.abs(h.reduce((a, p, i) => { const q = h[(i + 1) % h.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const scaled = (h, k) => {
  const cx = h.reduce((a, p) => a + p[0], 0) / h.length, cy = h.reduce((a, p) => a + p[1], 0) / h.length;
  return h.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
};
const flat = (h) => h.flat().map((v) => Math.round(v));
const metres = (t) => parseFloat(t.height) || (parseFloat(t['building:levels']) || 0) * 3.4;

// 0 black steel, 1 blue glass, 2 pale glass, 3 limestone, 4 tan brick, 5 red brick, 6 concrete, 7 white stone, 8 bronze
function toneOf(t, year, office) {
  const c = (t['building:colour'] || '').toLowerCase(), m = t['building:material'] || '';
  if (/^#[0-9a-f]{6}$/.test(c)) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), l = (r + g + b) / 3;
    if (l < 85) return r > b + 12 ? 8 : 0;
    if (b > r + 14) return l > 150 ? 2 : 1;
    if (r > b + 50) return 5;
    return l > 215 ? 7 : r > b + 14 ? 3 : 6;
  }
  if (/black/.test(c)) return 0;
  if (/white/.test(c)) return 7;
  if (/brown|maroon|red/.test(c)) return 5;
  if (/tan|beige|yellow/.test(c)) return 3;
  if (/gr[ea]y/.test(c)) return 6;
  if (/glass/.test(m)) return 1;
  if (/brick/.test(m)) return 4;
  if (/stone|granite/.test(m)) return 3;
  if (!year) return office ? 1 : 6;
  if (year < 1946) return office ? 3 : 4;
  if (year < 1984) return office ? 0 : 6;
  if (year < 2001) return office ? 8 : 6;
  return office ? 1 : 2;
}

// What the maps leave out of the best-known towers. boxes: [share of the
// outline, bottom, top, share at the top]. masts: [east, north, bottom, top].
// light: how the top is lit at night.
const KNOWN = {
  'Willis Tower': { light: 'masts', tone: 0 },
  '875 N Michigan': { boxes: [[1, 0, 344, 0.61]], masts: [[-13, 0, 344, 457], [13, 0, 344, 457]], light: 'band', tone: 0, braces: 1 },
  'Aon Center': { light: 'top', tone: 7 },
  'Two Prudential Plaza': { boxes: [[1, 0, 215], [0.82, 215, 245], [0.62, 245, 278, 0.1]], masts: [[0, 0, 274, 303]], light: 'crown', tone: 6 },
  'Franklin Center North Tower': { masts: [[-13, 0, 270, 307], [13, 0, 270, 307]], cap: 271, tone: 3 },
  '311 South Wacker Drive': { light: 'crown', tone: 3 },
  '900 N Michigan': { h: 265, light: 'lanterns', tone: 3 },
  'Park Tower': { boxes: [[1, 0, 228], [0.86, 228, 257, 0.25]], tone: 3 },
  'Chicago Board of Trade Building': { light: 'crown', tone: 3 },
  'Palmolive Building': { h: 172, boxes: [[1, 0, 84], [0.76, 84, 128], [0.5, 128, 172]], light: 'beacon', tone: 3 },
  'Tribune Tower': { h: 141, boxes: [[1, 0, 98], [0.72, 98, 124], [0.42, 124, 141, 0.5]], light: 'crown', tone: 3 },
  'Wrigley Building': { h: 130, boxes: [[1, 0, 74], [0.3, 74, 118], [0.18, 118, 130, 0.3]], light: 'flood', tone: 7 },
  'Carbide & Carbon Building': { h: 153, boxes: [[1, 0, 104], [0.58, 104, 140], [0.32, 140, 153, 0.3]], light: 'gold', tone: 0 },
  'Crain Communications Building': { light: 'edge', tone: 7 },
  'Lake Point Tower': { h: 197, tone: 8 },
  'One Prudential Plaza': { h: 183, cap: 183, masts: [[0, 0, 183, 278]], tone: 3 },
  'Trump International Hotel & Tower Chicago': { tone: 2 },
  'NBC Tower': { tone: 3 },
  'One Magnificent Mile': { h: 205, tone: 3 }, 'Water Tower Place': { h: 262, tone: 7 }, 'Olympia Centre': { tone: 5 },
  'Chase Tower': { tone: 3 }, 'Marina City': { h: 179, tone: 6 }, '330 North Wabash': { tone: 0 }
};
// The game's own close-up of a tower takes over from the skyline's as it nears
const HERO = {
  '875 N Michigan': 'hancock', '900 N Michigan': 'ninems', 'Water Tower Place': 'wtplace', 'Park Tower': 'parktower',
  'One Magnificent Mile': 'onemag', 'Palmolive Building': 'palmolive', 'Tribune Tower': 'tribune', 'Wrigley Building': 'wrigley',
  'Aon Center': 'aon', 'Marina City': 'marina', 'London House': 'london', 'LondonHouse Chicago': 'london'
};
const ALIAS = [
  [/900 North Michigan/, '900 N Michigan'], [/Palmolive/, 'Palmolive Building'], [/Carbide/, 'Carbide & Carbon Building'], [/^Tribune Tower/, 'Tribune Tower'],
  [/Wrigley Building/, 'Wrigley Building'], [/Crain Comm/, 'Crain Communications Building'], [/^Marina City|Marina Towers/, 'Marina City'], [/NBC Tower/, 'NBC Tower'],
  [/Board of Trade/, 'Chicago Board of Trade Building'], [/London ?House|London Guarantee/, 'London House']
];

const [osm, parts, any, city] = [await load('skyline-osm'), await load('skyline-parts'), await load('skyline-any'), await loadCity()];
const box = createContext({ window: {} });
for (const f of ['gold-coast-map.js', 'chicago-blocks.js']) runInContext(readFileSync(join(ROOT, 'assets', f), 'utf8'), box);
const samples = box.window.CHICAGO_BLOCKS.route.flatMap(({ z0, z1, pts }) => {
  const legs = pts.slice(1).map((q, i) => Math.hypot((q[0] - pts[i][0]) * M_LAT, (q[1] - pts[i][1]) * M_LON)), all = legs.reduce((a, b) => a + b, 0) || 1, out = [];
  let run = 0;
  legs.forEach((len, i) => {
    for (let m = 0; m < len; m += 8) out.push({ z: z0 + (z1 - z0) * (run + m) / all, lat: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * m / len, lon: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * m / len });
    run += len;
  });
  return out;
});
const off = (a, b) => Math.hypot((a.lat - b.lat) * M_LAT, (a.lon - b.lon) * M_LON);

const partList = parts.map((e) => ({ t: e.tags, ring: ringOf(e) })).filter((p) => p.ring.length > 2).map((p) => ({ ...p, ...middle(p.ring) }));
const towers = [], used = new Set();
function add(ring, t, floors, year) {
  const at = middle(ring);
  let name = t.name || '';
  for (const [re, n] of ALIAS) if (re.test(name)) name = n;
  if (!name && off(at, { lat: 41.89041, lon: -87.6237 }) < 25) name = 'Tribune Tower'; // its tower part has no name
  const known = KNOWN[name] || {};
  const base = hull(ring, at), foot = area(base);
  if (foot < 90 || towers.some((o) => off(o, at) < 12)) return;
  const home = /apartment|residential|dormitory|hotel/.test(t.building || '') || (at.lat > 41.8885 && !/office|commercial/.test(t.building || '')) || at.lat < 41.8745;
  let boxes = [], masts = known.masts || [];
  const la = ring.map((p) => p.lat), lo = ring.map((p) => p.lon);
  const mine = partList.filter((p) => p.lat > Math.min(...la) - 2e-5 && p.lat < Math.max(...la) + 2e-5 && p.lon > Math.min(...lo) - 2e-5 && p.lon < Math.max(...lo) + 2e-5);
  for (const p of mine) p.used = true;
  const h = known.h || Math.max(metres(t), ...mine.filter((p) => area(hull(p.ring, at)) >= 160).map((p) => metres(p.t))) || floors * 3.4;
  if (h < 34 || h > 460) return;
  if (known.boxes) boxes = known.boxes.map(([k, z0, z1, top]) => [flat(scaled(base, k)), z0, z1, top || 1]);
  else {
    const solid = [];
    for (const p of mine) {
      const o = hull(p.ring, at), a = area(o), z1 = metres(p.t), z0 = parseFloat(p.t.min_height) || 0;
      if (!z1 || z1 > 540 || (known.h && z1 > known.h + 30)) continue;
      if (a < 60 && z1 > h * 0.9) {
        if (!known.masts && masts.length < 4) masts = [...masts, [Math.round(o.reduce((s, q) => s + q[0], 0) / o.length), Math.round(o.reduce((s, q) => s + q[1], 0) / o.length), Math.round(Math.min(h, z1 - 12)), Math.round(z1)]];
      } else if (a >= 60 && z1 > Math.min(30, h * 0.2)) solid.push([o, z0 > z1 * 0.5 ? z0 : 0, Math.min(z1, known.cap || 999), /pyramid|hipped/.test(p.t['roof:shape'] || '') ? 0.35 : 1, a]);
    }
    // Real parts when they reach the roof; otherwise the outline, narrowed
    // above a base when it is too wide to be the tower itself
    if (solid.some((s) => s[2] > h * 0.85)) {
      boxes = solid.sort((a, b) => b[4] * b[2] - a[4] * a[2]).slice(0, 12).map(([o, z0, z1, top]) => [flat(o), Math.round(z0), Math.round(z1), top]);
    } else {
      const most = home ? 1500 : h > 120 ? 2900 : 3600;
      if (h > 60 && foot > most * 1.25) boxes = [[flat(base), 0, home ? 22 : 34, 1], [flat(scaled(base, Math.sqrt(most / foot))), 0, Math.round(known.cap || h), 1]];
      else boxes = [[flat(base), 0, Math.round(known.cap || h), 1]];
    }
  }
  const near = samples.reduce((b, s) => { const d = off(s, at); return d < b.d ? { d, z: s.z } : b; }, { d: 1e9, z: 0 });
  const reach = Math.sqrt(foot) / 2;
  const top = Math.max(...boxes.map((b) => b[2]));
  towers.push({ ...at, name, row: {
    at: [+at.lat.toFixed(5), +at.lon.toFixed(5)], h: top, tone: known.tone ?? toneOf(t, year, !home), use: home ? 1 : 0, boxes,
    ...(masts.length ? { masts } : {}), ...(known.light ? { light: known.light } : {}), ...(known.braces ? { braces: 1 } : {}),
    // Stands on the drive itself, where the street draws it up close
    ...(near.d - reach < 30 ? { z: Math.round(near.z) } : {}), ...(HERO[name] ? { hero: HERO[name] } : {}), ...(name && (known.tone != null || h > 200) ? { name } : {})
  } });
}
const byHeight = osm.map((e) => ({ t: e.tags, ring: ringOf(e) })).filter((e) => e.ring.length > 2).sort((a, b) => metres(b.t) - metres(a.t));
for (const e of byHeight) {
  const at = middle(e.ring);
  const rec = city.filter((c) => off(c, at) < 24).sort((a, b) => off(a, at) - off(b, at))[0];
  if (rec) used.add(rec);
  add(e.ring, e.t, rec ? rec.floors : 0, rec ? rec.year : 0);
}
// Towers standing on a base that has no height of its own
for (const p of [...partList].sort((a, b) => metres(b.t) - metres(a.t))) if (!p.used && metres(p.t) > 45) add(p.ring, p.t, 0, 0);
// The city's list is older: keep a building only if today's map still has one there
let extra = 0;
for (const c of city) {
  if (used.has(c)) continue;
  const still = any.some((e) => e.bounds && c.lat > e.bounds.minlat && c.lat < e.bounds.maxlat && c.lon > e.bounds.minlon && c.lon < e.bounds.maxlon
    && off({ lat: (e.bounds.minlat + e.bounds.maxlat) / 2, lon: (e.bounds.minlon + e.bounds.maxlon) / 2 }, c) < 30);
  const before = towers.length;
  if (still) add(c.ring, {}, c.floors, c.year);
  extra += towers.length - before;
}

// How much of each block is built on, 0 to 9, from the south-west corner
const CELL = 100, cols = Math.ceil((E - W) * M_LON / CELL), rows = Math.ceil((41.965 - 41.868) * M_LAT / CELL);
const built = new Float64Array(cols * rows);
for (const e of any) {
  if (!e.bounds) continue;
  const b = e.bounds, x = ((b.minlon + b.maxlon) / 2 - W) * M_LON / CELL | 0, y = ((b.minlat + b.maxlat) / 2 - 41.868) * M_LAT / CELL;
  if (y < 0 || y >= rows || x < 0 || x >= cols) continue;
  built[(y | 0) * cols + x] += Math.min(9000, (b.maxlat - b.minlat) * M_LAT * (b.maxlon - b.minlon) * M_LON);
}
// Empty land is a park (p), and everything past the shore is lake (space)
const SHORE = [[41.868, -87.6165], [41.8882, -87.6114], [41.8926, -87.6116], [41.8966, -87.614], [41.8994, -87.6171], [41.9018, -87.6219], [41.9038, -87.6236], [41.909, -87.625], [41.9154, -87.6249], [41.926, -87.6305], [41.94, -87.636], [41.965, -87.64]];
const shoreAt = (lat) => {
  const at = SHORE.findIndex((p) => p[0] >= lat), i = at < 0 ? SHORE.length - 1 : Math.max(1, at), [a, b] = [SHORE[i - 1], SHORE[i]];
  return a[1] + (b[1] - a[1]) * (lat - a[0]) / (b[0] - a[0]);
};
const blocks = Array.from({ length: rows }, (_, r) => Array.from(built.slice(r * cols, (r + 1) * cols), (v, c) => {
  const full = Math.min(9, Math.round(v / 700));
  return full || (W + (c + 1.1) * CELL / M_LON < shoreAt(41.868 + (r + 0.5) * CELL / M_LAT) ? 'p' : ' ');
}).join(''));

// Steeples over the low neighbourhoods, in metres. St. Michael's, Holy Name and
// St. Stanislaus are their published heights; the rest are estimates.
const SPIRES = [
  [41.91239, -87.64074, 88], [41.89599, -87.62756, 64], [41.90596, -87.66215, 61], [41.89899, -87.62477, 55], [41.89684, -87.65303, 40], [41.90228, -87.63692, 42],
  [41.9222, -87.65392, 45], [41.92366, -87.66282, 46], [41.91781, -87.65467, 38], [41.9248, -87.64596, 45], [41.90232, -87.66306, 40], [41.90837, -87.63596, 32]
];

const list = towers.map((t) => t.row).sort((a, b) => b.h - a.h);
writeFileSync(join(ROOT, 'assets/chicago-skyline.js'), `/* Night Drive skyline: real tower outlines, heights and setbacks.
   Map data © OpenStreetMap contributors, ODbL (openstreetmap.org/copyright).
   Some floor counts and years: City of Chicago, data.cityofchicago.org (modified).
   Built by scripts/build-skyline.mjs on ${new Date().toISOString().slice(0, 10)}. Do not edit by hand. */
window.CHICAGO_SKYLINE = {
towers: [
${list.map((t) => JSON.stringify(t).replace(/"([a-z]+)":/g, '$1:')).join(',\n')}
],
spires: ${JSON.stringify(SPIRES)},
wheel: [41.8917, -87.60747, 60],
harborLight: [41.88935, -87.59055, 25],
blocks: { s: 41.868, w: ${W}, size: ${CELL}, cols: ${cols}, rows: ${JSON.stringify(blocks)} }
};
`);
console.log(`${list.length} towers (${extra} only in the city's list, ${list.filter((t) => t.z != null).length} on the drive), ${list.filter((t) => t.boxes.length > 1).length} with setbacks; heroes: ${list.filter((t) => t.hero).map((t) => t.hero).join(' ')}; named: ${list.filter((t) => t.light).map((t) => t.name).join(', ')}`);

// Builds assets/chicago-blocks.js: the real buildings, businesses and cross
// streets along the Night Drive route, from OpenStreetMap, with floor counts
// and building years from the City of Chicago's Building Footprints.
//
//   node scripts/build-chicago-blocks.mjs [folder for the downloads]
//
// Downloads are kept in the folder and reused; delete them to refresh.
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = process.argv[2] || '/tmp/chicago-blocks';
const BOX = '41.8885,-87.6345,41.9140,-87.6100';
mkdirSync(CACHE, { recursive: true });

const QUERIES = {
  places: `[out:json][timeout:120];(
    nwr["shop"]["name"](${BOX});
    nwr["amenity"~"^(restaurant|bar|pub|cafe|fast_food|bank|theatre|cinema|nightclub|pharmacy|ice_cream|place_of_worship|library)$"]["name"](${BOX});
    nwr["tourism"~"^(hotel|museum|gallery)$"]["name"](${BOX});
    nwr["railway"="subway_entrance"](${BOX});
  );out center meta;`,
  buildings: `[out:json][timeout:180];(way["building"](${BOX});relation["building"](${BOX}););out geom tags;`,
  streets: `[out:json][timeout:120];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street)$"]["name"](${BOX});out geom tags;`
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

// City of Chicago Building Footprints: floors and year built, by outline
async function loadCity() {
  const file = join(CACHE, 'city.json');
  if (!existsSync(file)) {
    const [s, w, n, e] = BOX.split(',');
    const q = new URLSearchParams({
      $select: 'the_geom,f_add1,st_name1,stories,no_stories,year_built,bldg_name1,bldg_statu',
      $where: `within_box(the_geom,${n},${w},${s},${e})`, $limit: '20000'
    });
    const res = await fetch(`https://data.cityofchicago.org/resource/syp8-uezg.json?${q}`);
    if (!res.ok) throw new Error(`City of Chicago: ${res.status}`);
    writeFileSync(file, await res.text());
  }
  return JSON.parse(readFileSync(file, 'utf8')).filter((r) => r.the_geom && r.bldg_statu !== 'PROPOSED').map((r) => {
    const ring = r.the_geom.coordinates[0][0];
    return {
      ring, floors: Math.max(+r.stories || 0, 0), year: +r.year_built > 1800 ? +r.year_built : 0,
      lat: ring.reduce((a, p) => a + p[1], 0) / ring.length, lon: ring.reduce((a, p) => a + p[0], 0) / ring.length
    };
  });
}

// Checked by hand on Dec 28, 2026. OpenStreetMap still lists these, but they
// have closed, been renamed, or could not be confirmed.
const LEAVE_OUT = [
  'Bandera Restaurant', 'Bed Bath & Beyond', 'Sugar Factory', 'Eddie V’s Prime Seafood and Steaks', 'Devereaux',
  'Former Rainforest Cafe', 'Former Hard Rock Cafe', 'Fado Irish Pub', 'Fletcher Jones VW & Audi',
  'Honda of Downtown Chicago'
];
// Old map entries whose own sites or city licences show them open.
const CONFIRMED = ['Butch McGuire’s', 'The Kerryman', 'Blue Chicago', 'Clark Street Ale House - River North', 'Celtic Crossing'];
const SHORT = {
  'Clark Street Ale House - River North': 'Clark St Ale House',
  'Doc B\'s Fresh Kitchen - River North': 'Doc B\'s',
  'Joe\'s Seafood, Prime Steak & Stone Crab': 'Joe\'s Seafood',
  'Home2 Suites by Hilton Chicago River North': 'Home2 Suites',
  'Homewood Suites by Hilton Chicago Downtown': 'Homewood Suites',
  'Aloft Chicago City Center': 'Aloft',
  'Mr Gyros': 'Mr. Gyros',
  'Liva at Chicago Winery': 'Liva',
  'F1 Arcade Chicago': 'F1 Arcade',
  'The Church of Jesus Christ of Latter-day Saints': 'Latter-day Saints',
  'Hilton Garden Inn Chicago Downtown/Magnificent Mile': 'Hilton Garden Inn',
  'Gordon\'s Maple Ace Hardware': 'Ace Hardware',
  'PiniPico empeñadas': 'PiniPico',
  'Stan\'s Donuts & Coffee': 'Stan\'s Donuts',
  'Glass & Cup Coffee And Wine Bar': 'Glass & Cup',
  'Brown Bag Seafood Co.': 'Brown Bag Seafood',
  'Goddess and the Baker': 'Goddess & the Baker'
};
const KEEP_FIRST = [
  'Butch McGuire’s', 'The Lodge Tavern', 'She-nannigans', 'Hopsmith', 'Potash Market', 'Jewel-Osco', 'Portillo\'s',
  'McDonald\'s', 'Blue Chicago', 'The Kerryman', 'Celtic Crossing', 'Perillo BMW', 'Lamborghini Gold Coast',
  'Bentley Gold Coast', 'Stan\'s Donuts & Coffee', 'Labriola', 'Viceroy Chicago', 'Hotel Felix', 'The Shops at North Bridge',
  'Joe\'s Seafood, Prime Steak & Stone Crab', 'Whole Foods Market', 'Mastro\'s Steakhouse', 'Clark Street Ale House - River North'
];

// Floor counts that neither map has right: [floors, where it was checked]
const FLOORS = {
  'Drake Tower': [30, 'skyscrapercenter.com'], 'The Mayfair Condominiums': [18, 'skyscraperpage.com'],
  'The Drake Hotel': [13, 'City of Chicago'], 'The Sinclair': [35, 'skyscrapercenter.com'], '61 Banks Street': [8, 'draperandkramer.com'],
  'Chicago Marriott Downtown Magnificent Mile': [46, 'skydb.net'], 'Bush Temple of Music': [5, 'National Register form: five and a roof storey'],
  'The Newberry Library': [5, 'five tall storeys to the street'], 'The Shops at North Bridge': [5, 'mall front'], 'Viceroy Chicago': [18, 'gpchicago.com'], 'North Bridge Self Park': [6, 'decks only; the hotel above is its own building']
};

// Each front as it stands: how it is built (see LOOKS in facades.js), its
// roof, and a narrower tower if it has one: [floors, share of the width, roof].
// Checked against openly licensed photos on Wikimedia Commons and the state's
// 2022 North Lake Shore Drive historic survey.
const LOOK = {
  '680 North Lake Shore Drive': ['mart', '', [29, 0.3, 'spire']], '600 Lake Shore Drive': ['glassslab'], '530 Lake Shore Drive': ['postmodern'],
  '540 Lake Shore Drive': ['loft'], 'The Wade': ['concrete'], 'Abbott Hall': ['collegiate'], 'Levy Mayer Hall': ['collegiate'],
  'Arthur Rubloff Building': ['silver'], '840 North Lake Shore Drive': ['limestone'], 'Lake Shore Center': ['buffband'],
  'The Plaza on DeWitt': ['grid'], '860 Lake Shore Drive': ['steel'], '880 Lake Shore Drive': ['steel'], '257 East Delaware Place': ['buff'],
  'Esplanade Apartments I': ['darkglass'], 'Esplanade Apartments II': ['darkglass'], '990 North Lake Shore Drive': ['ribs'],
  '999 North Lake Shore Drive': ['redbay', 'mansard'], '229 East Lake Shore Drive': ['limestone'], '219 East Lake Shore Drive': ['limestone'],
  '209 East Lake Shore Drive': ['limestone'], '199 East Lake Shore Drive': ['limestone'], 'The Mayfair Condominiums': ['limestone'],
  'Drake Tower': ['tan'], 'The Drake Hotel': ['drake'], '1000 North Lake Shore Plaza': ['greenslab'], 'The Carlyle': ['slab'],
  '1100 North Lake Shore Drive': ['whitegrid'], '1110 North Lake Shore Drive': ['whitegrid'], '1120 North Lake Shore Drive': ['tan'],
  '1130 North Lake Shore Drive': ['redbay'], '1150 North Lake Shore Drive': ['buffband'], '1200 North Lake Shore Drive': ['limestone'],
  '1212 Lake Shore Drive Condominium': ['tanribs'], '1240 North Lake Shore Drive': ['grid'], '1242 North Lake Shore Drive': ['buff'],
  '1300 North Lake Shore Drive': ['glassslab'], '61 Banks Street': ['poststone'], '1350 North Lake Shore Drive': ['brickband'],
  '1360 North Lake Shore Drive': ['brickband'], 'The Deco North Lake Shore': ['buff'], '1418 North Lake Shore Drive': ['postmodern'],
  '1420 North Lake Shore Drive': ['tan'], '1430 North Lake Shore Drive': ['buff'], '1440 North Lake Shore Drive': ['brickband'],
  '1448 North Lake Shore Drive': ['tan'], '1500 North Lake Shore Drive': ['limestone'], '1540 North Lake Shore Drive': ['redbay', 'mansard'],
  '1550 North Lake Shore Drive': ['slab'], '1555 North Astor': ['tanribs'], 'International Museum of Surgical Science': ['limestone', 'cornice'],
  'International College of Surgeons': ['limestone', 'cornice'], 'Consulate General of the Republic of Poland in Chicago': ['limestone', 'cornice'],
  'Archbishop\'s House': ['mansion', 'chimneys'], '1550 North State Parkway': ['limestone', 'mansard'], 'The Constellation': ['spine'],
  'Chicago History Museum': ['museum', 'cornice'], 'Germania Club Building': ['loft', 'cornice'], 'Fortnightly of Chicago': ['redbay', 'cornice'],
  '20 East Cedar': ['gothic'], '70 East Cedar Street': ['limestone'], '33 East Cedar Street': ['buffband'],
  '40 East Cedar': ['brickband'], 'Viceroy Chicago': ['viceroy'], 'Newberry Plaza': ['tangrid'], '1111 North Dearborn': ['concrete'],
  'Gold Coast Galleria': ['postmodern'], 'The Newberry Library': ['granite', 'cornice'], 'Bush Temple of Music': ['bush', 'mansard'],
  'Perillo BMW': ['silver'], 'Fort Dearborn Post Office': ['lowmodern'], 'Portillo\'s': ['lowbrick'], 'McDonald\'s': ['glass'], 'U.S. Bank': ['brick'],
  'Hotel Felix': ['tan'], 'Former Rainforest Cafe': ['vacant'], 'Former Hard Rock Cafe': ['vacant'], 'Blue Chicago': ['loft'],
  'Grand Plaza Apartments': ['postgrey'], 'Grand Plaza': ['postgrey'], 'American Medical Association': ['ama'], 'AT&T': ['loft'],
  'Chicago Marriott Downtown Magnificent Mile': ['tangrid'], 'InterContinental Chicago Hotel': ['limestone', 'cornice', [42, 0.42, '']],
  'Michigan Terrace Condos': ['concrete'], 'Optima Signature': ['greenglass'], 'The Grand Ohio Condominiums': ['postmodern'], 'Time-Life Building': ['bronze'],
  'One Bennett Park': ['limestone', '', [69, 0.6, '']], 'The Sinclair': ['blueglass'], 'The Aurélien': ['silver'], 'Parkview West': ['glassslab'],
  'Moment': ['blueglass'], 'Streeter Place': ['glassslab'], 'The Streeter': ['glassslab'], '355 East Ohio Street': ['glass'], '500 North Lake Shore Drive': ['blueglass'],
  'Lake Shore Plaza': ['greyband'], 'River East Center': ['silver'], 'Nordstrom': ['poststone'], 'The Shops at North Bridge': ['poststone'],
  'The Church of Jesus Christ of Latter-day Saints': ['brickband']
};
for (const n of ['Faulkner', 'Alcott', 'Bryant', 'Lowell', 'Cummings', 'Dickinson', 'Eliot']) LOOK[`${n} House`] = ['whitegrid'];
LOOK['Kilmer House'] = ['greyband'];
const LOWER = { 'One Bennett Park': 55, 'InterContinental Chicago Hotel': 24, '680 North Lake Shore Drive': 16 };

// The city's record for the footprint that covers most of a building
function cityRecord(b, records) {
  const ring = b.ring, votes = new Map();
  const inside = (x, y, r) => {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
    return c;
  };
  const own = ring.map((p) => [p.lon, p.lat]), xs = own.map((p) => p[0]), ys = own.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const near = records.filter((r) => Math.abs(r.lat - b.lat) < 0.0014 && Math.abs(r.lon - b.lon) < 0.0018);
  let spots = 0;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
    const x = x0 + (x1 - x0) * (i + 0.5) / 12, y = y0 + (y1 - y0) * (j + 0.5) / 12;
    if (!inside(x, y, own)) continue;
    spots++;
    for (const r of near) if (inside(x, y, r.ring)) votes.set(r, (votes.get(r) || 0) + 1);
  }
  const best = [...votes].sort((a, c) => c[1] - a[1])[0];
  return best && best[1] > spots * 0.5 ? best[0] : null;
}

// What a building of this kind and age is made of, when it is not named above
function usualLook(b, l, floors, year, home, street) {
  const h = hash(b.id), long = l.z1 - l.z0, addr = `${b.tags['addr:street'] || ''}`;
  const pick = (...names) => [names[h % names.length]];
  if (/Sandburg|Schiller/.test(addr) && floors < 6) return ['townhouse'];
  if (/Sutton|Goethe/.test(addr) && floors < 6 || year >= 1960 && home && floors < 6) return ['townhouse80'];
  if (floors <= 2) return year && year < 1940 ? pick('lowstone', 'lowbrick', 'loft') : pick('lowmodern', 'lowbrick', 'lowstone');
  if (floors <= 5) {
    if (year >= 1950) return pick('lowbrick', 'lowstone', 'lowmodern');
    if (street === 'Cedar') return pick('greystone', 'greystone', 'redrow');
    if (street === 'Lake Shore') return pick('greystone', 'limestone', 'redrow');
    if (long > 46) return pick('loft', 'lofttan', 'loftgrey', 'loft');
    return street === 'Division' ? pick('redrow', 'greystone', 'redrow', 'brownrow') : pick('redrow', 'brownrow', 'loft', 'lofttan');
  }
  if (year >= 2000) return floors > 15 ? pick('glassslab', 'glass', 'postgrey') : pick('poststone', 'postmodern', 'glassslab');
  if (year >= 1980) return pick('postmodern', 'postgrey', 'concrete', 'postmodern');
  if (year >= 1946 || (!year && floors > 24)) return floors > 15 ? pick('grid', 'slab', 'concrete', 'brickband') : pick('buffband', 'brickband', 'greyband');
  return pick('tan', 'brick', 'buff', 'limestone');
}

const BLOCK_NO = {
  Grand: '530 N', Ohio: '600 N', Huron: '700 N', Chicago: '800 N', Delaware: '900 N', Oak: '1000 N',
  Division: '1200 N', Goethe: '1300 N', Schiller: '1400 N', Burton: '1500 N', North: '1600 N',
  State: '0 E · W', Clark: '100 W'
};

const M_LAT = 110540;
const M_LON = 111320 * Math.cos(41.901 * Math.PI / 180);

// The drive's line on the ground. Three legs in the older map file cut across
// blocks; these put them back on North, inner Lake Shore, Cedar and Maple.
export function trueRoute(route) {
  const legs = [
    { z0: 8878, z1: 11528, pts: [[41.91117, -87.62578], [41.91127, -87.62622], [41.91125, -87.6275], [41.91120, -87.6305], [41.91119, -87.63168]] },
    { z0: 16632, z1: 17352, pts: [[41.90401, -87.62496], [41.90350, -87.62484], [41.90243, -87.62457]] },
    { z0: 17352, z1: 18056, pts: [[41.90243, -87.62457], [41.90239, -87.6275], [41.90238, -87.62862]] },
    { z0: 18056, z1: 18856, pts: [[41.90238, -87.62862], [41.90188, -87.62860], [41.90186, -87.6305], [41.90185, -87.63138]] }
  ];
  return route.map((seg) => {
    const fix = legs.find((l) => Math.abs(l.z0 - seg.z0) < 2 && Math.abs(l.z1 - seg.z1) < 2);
    if (fix) return { z0: seg.z0, z1: seg.z1, pts: fix.pts };
    if (Math.abs(seg.z0 - 15928) < 2) return { ...seg, pts: [[41.90395, -87.62834], [41.90401, -87.62496]] };
    if (Math.abs(seg.z0 - 18856) < 2) return { ...seg, pts: [[41.90185, -87.63138], seg.pts[seg.pts.length - 1]] };
    return seg;
  });
}

function sampleRoute(route) {
  const out = [];
  for (const s of route) {
    const run = [0];
    for (let i = 1; i < s.pts.length; i++) {
      run.push(run[i - 1] + Math.hypot((s.pts[i][0] - s.pts[i - 1][0]) * M_LAT, (s.pts[i][1] - s.pts[i - 1][1]) * M_LON));
    }
    const total = run[run.length - 1] || 1;
    for (let z = Math.ceil(s.z0 / 4) * 4; z < s.z1; z += 4) {
      const at = total * (z - s.z0) / (s.z1 - s.z0);
      let i = 1;
      while (i < run.length - 1 && run[i] < at) i++;
      const k = (at - run[i - 1]) / ((run[i] - run[i - 1]) || 1);
      const a = s.pts[i - 1], b = s.pts[i];
      const e = (b[1] - a[1]) * M_LON, n = (b[0] - a[0]) * M_LAT, h = Math.hypot(e, n) || 1;
      out.push({ z, lat: a[0] + (b[0] - a[0]) * k, lon: a[1] + (b[1] - a[1]) * k, he: e / h, hn: n / h });
    }
  }
  return out;
}

function nearest(samples, lat, lon) {
  let best = null;
  for (const p of samples) {
    const e = (lon - p.lon) * M_LON, n = (lat - p.lat) * M_LAT, d = Math.hypot(e, n);
    if (!best || d < best.d) best = { d, z: p.z, side: p.he * n - p.hn * e < 0 ? 1 : -1 };
  }
  return best;
}

const streetOf = (z) => z < 8878 ? 'Lake Shore' : z < 11528 ? 'North' : z < 15128 ? 'Clark' : z < 16632 ? 'Division'
  : z < 17352 ? 'Lake Shore' : z < 18056 ? 'Cedar' : z < 18856 ? 'Maple' : z < 23356 ? 'Clark' : 'Grand';
const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

function buildLots(samples, elements, records) {
  const buildings = [], parts = [];
  for (const e of elements) {
    const ring = e.geometry || (e.members || []).filter((m) => m.role === 'outer' && m.geometry).flatMap((m) => m.geometry);
    const kind = e.tags.building;
    if (!ring || ring.length < 3 || ['roof', 'no', 'bridge', 'kiosk'].includes(kind)) continue;
    const lat = ring.reduce((s, p) => s + p.lat, 0) / ring.length, lon = ring.reduce((s, p) => s + p.lon, 0) / ring.length;
    // Towers drawn separately inside a larger outline only lend their height
    if (e.tags['building:part']) { parts.push({ lat, lon, floors: parseFloat(e.tags['building:levels']) || 0 }); continue; }
    buildings.push({ id: `${e.type}${e.id}`, tags: e.tags, ring, lat, lon });
  }
  const lots = [];
  for (const side of [-1, 1]) {
    let run = null;
    const close = () => {
      if (run && run.z1 - run.z0 >= 10) lots.push(run);
      run = null;
    };
    for (const p of samples) {
      const lake = p.z < 8800;
      // Lake Shore Drive's right side is the park and the lake
      if (lake && side === 1) { close(); continue; }
      const nx = p.hn * side, ny = -p.he * side, reach = lake ? (p.z > 4140 && p.z < 4440 ? 190 : 112) : 48;
      let hit = null;
      for (const b of buildings) {
        if (Math.hypot((b.lon - p.lon) * M_LON, (b.lat - p.lat) * M_LAT) > 230) continue;
        let far = 0, close0 = Infinity;
        for (let i = 0; i < b.ring.length; i++) {
          const q = b.ring[i], r = b.ring[(i + 1) % b.ring.length];
          const ax = (q.lon - p.lon) * M_LON, ay = (q.lat - p.lat) * M_LAT;
          const ex = (r.lon - q.lon) * M_LON, ey = (r.lat - q.lat) * M_LAT;
          const det = ny * ex - nx * ey;
          if (Math.abs(det) < 1e-9) continue;
          const t = (ay * ex - ax * ey) / det, u = (nx * ay - ny * ax) / det;
          if (u < 0 || u > 1 || t < 4) continue;
          close0 = Math.min(close0, t);
          far = Math.max(far, t);
        }
        if (close0 < reach && (!hit || close0 < hit.d)) hit = { d: close0, depth: far - close0, b };
      }
      if (!hit) { close(); continue; }
      const jump = run && Math.abs(run.last - hit.d) > 9;
      if (!run || run.b !== hit.b || jump || p.z - run.z1 > 8 || streetOf(p.z) !== streetOf(run.z0)) {
        close();
        run = { b: hit.b, side, z0: p.z, z1: p.z + 4, ds: [], depth: 0 };
      }
      run.z1 = p.z + 4;
      run.last = hit.d;
      run.ds.push(hit.d);
      run.depth = Math.max(run.depth, hit.depth);
    }
    close();
  }
  // A notch in a wall splits one building into slivers: join them again
  const joined = [];
  for (const l of lots.sort((a, b) => a.z0 - b.z0)) {
    const mate = joined.find((k) => k.b === l.b && k.side === l.side && l.z0 - k.z1 < 60 && streetOf(k.z0) === streetOf(l.z0));
    const between = mate && lots.some((k) => k.b !== l.b && k.side === l.side && k.z0 >= mate.z1 && k.z1 <= l.z0 && k.z1 - k.z0 > 24);
    if (mate && !between) { mate.z1 = l.z1; mate.ds.push(...l.ds); mate.depth = Math.max(mate.depth, l.depth); } else joined.push(l);
  }
  const clear = joined.filter((l) => l.z1 - l.z0 >= 14 && !joined.some((k) => k !== l && k.side === l.side && k.z0 <= l.z0 && k.z1 >= l.z1 && k.z1 - k.z0 > l.z1 - l.z0));
  let guessed = 0;
  const list = clear.map((l) => {
    const t = l.b.tags, name = t.name || '';
    const known = name || [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ');
    const deck = ['parking', 'garage'].includes(t.building) || /Self Park/.test(name);
    const rec = cityRecord(l.b, records), year = parseInt(t.start_date, 10) || (rec && rec.year) || 0;
    let floors = parseFloat(t['building:levels']);
    if (!(floors > 0) && parseFloat(t.height) > 0) floors = Math.round(parseFloat(t.height) / 3.4);
    if (!(floors > 0)) {
      const lats = l.b.ring.map((p) => p.lat), lons = l.b.ring.map((p) => p.lon);
      floors = Math.max(0, ...parts.filter((p) => p.lat > Math.min(...lats) && p.lat < Math.max(...lats) && p.lon > Math.min(...lons) && p.lon < Math.max(...lons)).map((p) => p.floors));
    }
    if (!(floors > 0) && !deck && rec) floors = rec.floors;
    if (FLOORS[known]) floors = FLOORS[known][0];
    let guess = 0;
    if (!(floors > 0)) {
      guess = 1; guessed++;
      const long = l.z1 - l.z0 > 90;
      floors = ['apartments', 'hotel', 'office'].includes(t.building) ? (long ? 14 : 5) : deck ? 5 : 3 + hash(l.b.id) % 2;
    }
    const d = l.ds.sort((a, b) => a - b)[l.ds.length >> 1];
    const set = l.z0 < 8800 ? 0.35 + Math.max(0, d - 43) / 26 : Math.max(0, d - 13) / 20;
    const home = /apartments|residential|house|terrace|dormitory/.test(t.building) ? 1 : 0;
    const look = LOOK[known] || (deck ? ['parking'] : usualLook(l.b, l, Math.round(floors), year, home, streetOf(l.z0)));
    if (LOWER[known]) floors = LOWER[known];
    const no = [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ');
    return {
      z0: l.z0, z1: l.z1, side: l.side, floors: Math.min(75, Math.round(floors)), set: +Math.min(3, set).toFixed(2),
      depth: +Math.max(0.5, Math.min(2.6, l.depth / 14)).toFixed(2), look: look[0], roof: look[1] || '', tower: look[2], name, addr: no, guess, home
    };
  }).sort((a, b) => a.z0 - b.z0 || a.side - b.side);
  return { list, guessed, total: list.length };
}

// Phone map: outlines of the buildings near the drive and every named street.
// Points are whole numbers, 1e-5 of a degree from 41.88, -87.65.
const pt = (p) => [Math.round((p.lat - 41.88) * 1e5), Math.round((p.lon + 87.65) * 1e5)];
function thin(points, metres) {
  if (points.length < 3) return points;
  const a = points[0], b = points[points.length - 1];
  let far = 0, at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i], ex = (b[1] - a[1]) * 0.829, ey = (b[0] - a[0]) * 1.105, px = (p[1] - a[1]) * 0.829, py = (p[0] - a[0]) * 1.105;
    const len = Math.hypot(ex, ey), d = len < 0.01 ? Math.hypot(px, py) : Math.abs(ex * py - ey * px) / len;
    if (d > far) { far = d; at = i; }
  }
  return far <= metres ? [a, b] : [...thin(points.slice(0, at + 1), metres).slice(0, -1), ...thin(points.slice(at), metres)];
}
function buildOutlines(samples, elements) {
  const few = samples.filter((_, i) => i % 6 === 0), out = [];
  for (const e of elements) {
    const rings = e.geometry ? [e.geometry] : (e.members || []).filter((m) => m.role === 'outer' && m.geometry).map((m) => m.geometry);
    for (const ring of rings) {
      const half = ring.length >> 1, p = ring[0], q = ring[half];
      if (ring.length < 4 || nearest(few, (p.lat + q.lat) / 2, (p.lon + q.lon) / 2).d > 190) continue;
      const line = [...thin(ring.slice(0, half + 1).map(pt), 2.5).slice(0, -1), ...thin(ring.slice(half).map(pt), 2.5).slice(0, -1)];
      if (line.length > 2) out.push(line.flat());
    }
  }
  return out;
}
function buildStreets(elements) {
  return elements.filter((e) => e.geometry && !/Lower|Alley/.test(e.tags.name)).map((e) => {
    const m = e.tags.name.replace(/^(North|South|East|West) /, '').replace('Jean Baptiste Point DuSable ', '');
    return [m, /primary|secondary|trunk|motorway/.test(e.tags.highway) ? 1 : 0, thin(e.geometry.map(pt), 3).flat()];
  });
}

function buildShops(samples, elements, lots) {
  const found = [], stations = [];
  for (const e of elements) {
    const t = e.tags, lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    if (lat == null) continue;
    const at = nearest(samples, lat, lon);
    if (t.railway === 'subway_entrance') {
      if (at.d < 26) stations.push({ z: at.z, side: at.side });
      continue;
    }
    if (at.z < 8878 || at.d > (KEEP_FIRST.includes(t.name) ? 56 : 44)) continue;
    const name = t.name.replace(/'/g, '\'');
    if (LEAVE_OUT.some((n) => n.replace(/’/g, '\'') === name.replace(/’/g, '\'')) || /^former/i.test(name) || t.shop === 'vacant') continue;
    const sure = CONFIRMED.includes(name);
    if (!sure && e.timestamp < '2023-06') continue;
    const street = streetOf(at.z), addr = t['addr:street'] || '';
    // Shops inside a mall or round the corner have no front on this street
    if (/^(520|540) North Michigan/.test(`${t['addr:housenumber'] || ''} ${addr}`) && name !== 'The Shops at North Bridge') continue;
    if (addr && !addr.includes(street) && at.d > 34) continue;
    const kind = t.shop === 'car' ? 'car' : t.shop ? 'shop' : t.tourism === 'hotel' ? 'hotel' : /bar|pub|nightclub/.test(t.amenity || '') ? 'bar'
      : /restaurant|cafe|fast_food|ice_cream/.test(t.amenity || '') ? 'food' : t.amenity === 'place_of_worship' ? 'church' : 'shop';
    const no = t['addr:housenumber'] ? `${t['addr:housenumber']} ${addr}` : '';
    found.push({
      z: at.z, side: at.side, name: SHORT[name] || name, kind, addr: no,
      rank: (KEEP_FIRST.includes(name) ? 100 : 0) + (sure ? 20 : 0) + (addr.includes(street) ? 10 : 0) - at.d * 0.2 - (name.length > 24 ? 15 : 0)
    });
  }
  const kept = [];
  for (const s of found.sort((a, b) => b.rank - a.rank)) {
    const lot = lots.filter((l) => l.side === s.side && l.set < 1.4)
      .map((l) => ({ l, gap: Math.max(l.z0 - s.z, s.z - l.z1, 0) })).sort((a, b) => a.gap - b.gap)[0];
    if (!lot || lot.gap > (s.rank > 60 ? 60 : 26) || (s.rank < 60 && streetOf(lot.l.z0) !== streetOf(s.z))) continue;
    const half = Math.min(15, (lot.l.z1 - lot.l.z0) / 2);
    // Slide along the same building until the front is clear of its neighbours
    const lo = lot.l.z0 + half, hi = lot.l.z1 - half, want = Math.max(lo, Math.min(hi, s.z));
    let z = null;
    for (let off = 0; off <= 60 && z == null; off += 4) {
      for (const c of [want - off, want + off]) {
        if (c < lo - 0.01 || c > hi + 0.01) continue;
        if (kept.every((k) => k.side !== s.side || Math.abs(k.z - c) >= half + k.half + 1)) { z = c; break; }
      }
    }
    if (z == null || kept.some((k) => k.name === s.name && Math.abs(k.z - z) < 400)) continue;
    kept.push({ z: Math.round(z), side: s.side, half: Math.round(half), name: s.name.replace(/’/g, '\''), kind: s.kind, addr: s.addr });
  }
  const subway = [];
  for (const s of stations) if (subway.every((k) => k.side !== s.side || Math.abs(k.z - s.z) > 60)) subway.push(s);
  return { shops: kept.sort((a, b) => a.z - b.z), subway: subway.sort((a, b) => a.z - b.z) };
}

function buildCross(samples, elements) {
  const best = [];
  for (const e of elements) {
    const full = e.tags.name;
    const m = full.match(/^(North|South|East|West) (.+?) (Street|Avenue|Place|Boulevard|Parkway|Drive|Court)$/);
    if (!m || /Jean Baptiste|LaSalle Drive|Wacker|Lower Michigan/.test(full)) continue;
    const base = m[2];
    const g = e.geometry;
    for (let i = 1; i < g.length; i++) {
      const len = Math.hypot((g[i].lat - g[i - 1].lat) * M_LAT, (g[i].lon - g[i - 1].lon) * M_LON);
      const steps = Math.max(1, Math.ceil(len / 5));
      for (let k = 0; k <= steps; k++) {
        const at = nearest(samples, g[i - 1].lat + (g[i].lat - g[i - 1].lat) * k / steps, g[i - 1].lon + (g[i].lon - g[i - 1].lon) * k / steps);
        if (streetOf(at.z) === base || at.d > (at.z < 8800 ? 62 : 6)) continue;
        if (at.z < 8800 && ['Lake Shore', 'Astor', 'State', 'Stone', 'Ritchie'].includes(base)) continue;
        const twin = best.find((b) => b.base === base && Math.abs(b.z - at.z) < 330);
        if (!twin) best.push({ base, z: at.z, d: at.d, label: `${m[1][0]} ${base} ${{ Street: 'St', Avenue: 'Ave', Place: 'Pl', Boulevard: 'Blvd', Parkway: 'Pkwy', Drive: 'Dr', Court: 'Ct' }[m[3]]}` });
        else if (at.d < twin.d) { twin.d = at.d; twin.z = at.z; }
      }
    }
  }
  return best.sort((a, b) => a.z - b.z).map((b) => ({ z: b.z, label: b.label, no: BLOCK_NO[b.base] || '', left: b.z < 8800 ? 1 : 0 }));
}

const box = createContext({ window: {} });
const mapFile = join(ROOT, 'assets/gold-coast-map.js');
const mapText = readFileSync(mapFile, 'utf8');
runInContext(mapText, box);
const map = box.window.GOLD_COAST_MAP;
const route = trueRoute(map.route);
const samples = sampleRoute(route);
const [places, buildings, streets] = [await load('places'), await load('buildings'), await load('streets')];
const { list: lots, guessed } = buildLots(samples, buildings, await loadCity());
const { shops, subway } = buildShops(samples, places, lots);
const cross = buildCross(samples, streets);

const pack = (rows) => `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]`;
writeFileSync(join(ROOT, 'assets/chicago-blocks.js'), `/* Night Drive street fronts: real buildings, businesses and cross streets.
   Map data © OpenStreetMap contributors, ODbL (openstreetmap.org/copyright).
   Some floor counts and years: City of Chicago, data.cityofchicago.org (modified).
   Built by scripts/build-chicago-blocks.mjs on ${new Date().toISOString().slice(0, 10)}. Do not edit by hand. */
window.CHICAGO_BLOCKS = {
credit: '© OpenStreetMap contributors',
route: ${JSON.stringify(route)},
lots: ${pack(lots.map((l) => [l.z0, l.z1, l.side, l.floors, l.set, l.depth, l.look, l.roof, l.home, l.name || l.addr, ...(l.tower ? [l.tower] : [])]))},
shops: ${pack(shops.map((s) => [s.z, s.side, s.half, s.name, s.kind, s.addr]))},
cross: ${pack(cross.map((c) => [c.z, c.label, c.no, c.left]))},
subway: ${pack(subway.map((s) => [s.z, s.side]))},
outlines: ${JSON.stringify(buildOutlines(samples, buildings))},
streets: ${JSON.stringify(buildStreets(streets))}
};
`);
console.log(`${lots.length} buildings (${guessed} without a floor count), ${shops.length} businesses, ${cross.length} cross streets, ${subway.length} subway entrances`);

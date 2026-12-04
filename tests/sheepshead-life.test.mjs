import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  assignDeck, binomialsFromRows, cleanExtract, commonNameFromTitle, lineageFromTaxon, listOrders, orderIsPlayable, pickOne, richOrderKeys, taxonFromRow,
  nextTaxonOffsets, samplePageOffsets, sampleTaxonSpecies, shuffled, sourceAnchor, sourceRankIndex, taxonSampleOffsets,
  occurrenceMapPlan, occurrenceTileUrl, occurrenceView, opaqueBounds, pageImageThumbs, photoDeckUrl, pickOffsets, speciesFromDeck, storedThumb, wikiSummaryUrl,
  wikiSummaryUsable, wikiThumbRequestUrl, wikiTitleBatches
} from '../sheepshead-life.js';

const CODES = ['7', '8', '9', '10', 'K', 'A', 'J', 'Q'].flatMap((rank) => (
  ['C', 'S', 'H', 'D'].map((suit) => rank + suit)
));

test('a source card keeps its lineage and starts at the genus', () => {
  const record = {
    kingdom: 'Animalia', kingdomKey: 1,
    phylum: 'Chordata', phylumKey: 44,
    class: 'Mammalia', classKey: 359,
    order: 'Carnivora', orderKey: 732,
    family: 'Ursidae', familyKey: 5307,
    genus: 'Melursus', genusKey: 2433394,
    species: 'Melursus ursinus', speciesKey: 2433395
  };
  const lineage = lineageFromTaxon(record);
  assert.deepEqual(lineage.map((row) => row.rank), ['kingdom', 'phylum', 'class', 'order', 'family', 'genus', 'species']);
  assert.equal(sourceRankIndex(lineage), 5);
  assert.equal(lineageFromTaxon({ order: 'Carnivora' }).length, 0);
  assert.equal(lineageFromTaxon({ class: 'Mammalia', classKey: 359 })[0].name, 'Mammalia');
  const anchor = sourceAnchor({ binomial: 'Melursus ursinus', lineage, index: 99 });
  assert.equal(anchor.index, 5);
  assert.equal(sourceAnchor({ binomial: 'not binomial', lineage, index: 5 }), null);
  assert.equal(sourceAnchor(null), null);
  const family = sourceAnchor({ lineage, index: 4 });
  assert.equal(family.binomial, '');
  assert.equal(family.lineage[family.index].rank, 'family');
  const row = taxonFromRow({
    key: 5307,
    rank: 'FAMILY',
    canonicalName: 'Ursidae',
    kingdom: 'Animalia', kingdomKey: 1,
    phylum: 'Chordata', phylumKey: 44,
    class: 'Mammalia', classKey: 359,
    order: 'Carnivora', orderKey: 732,
    family: 'Ursidae', familyKey: 5307
  });
  assert.equal(row.rank, 'family');
  assert.equal(row.lineage[row.index].name, 'Ursidae');
  assert.equal(row.binomial, '');
});

test('a dealt order needs photos for most of the deck', () => {
  assert.deepEqual(richOrderKeys({ 732: 32, 1005: 1, 691: 24, 1076: 23 }).sort((a, b) => a - b), [691, 732]);
  assert.deepEqual(richOrderKeys(null), []);
});

test('a short order uses each species once', () => {
  const deck = assignDeck({
    key: 691,
    name: 'Rosales',
    species: ['Rosa canina', 'Rosa canina', 'Ulmus glabra']
  }, CODES, () => 0);
  const names = Object.values(deck.assign).filter(Boolean);
  assert.deepEqual(names, ['Rosa canina', 'Ulmus glabra']);
  assert.equal(CODES.filter((code) => !deck.assign[code]).length, 30);
});

test('a full order gives every card its own species', () => {
  const species = Array.from({ length: 32 }, (_, index) => `Genus${String.fromCharCode(97 + (index % 26))} species${index}`);
  const deck = assignDeck({ key: 732, name: 'Carnivora', species }, CODES, () => 0.25);
  assert.equal(deck.orderName, 'Carnivora');
  assert.equal(deck.orderKey, 732);
  assert.match(deck.color, /^hsl\(/);
  assert.deepEqual(Object.keys(deck.assign).sort(), CODES.slice().sort());
  assert.equal(new Set(Object.values(deck.assign)).size, 32);
  for (const name of Object.values(deck.assign)) assert.ok(species.includes(name));
});

test('a wide order deals species from the whole list', () => {
  const species = Array.from({ length: 40 }, (_, index) => `Name ${index}`);
  const deck = assignDeck({ key: 1, name: 'Wide', species }, ['7C', '8C'], () => 0);
  assert.deepEqual(Object.values(deck.assign).filter(Boolean), ['Name 1', 'Name 2']);
  const orders = [{ key: 1, name: 'A' }, { key: 2, name: 'B' }, { key: 3, name: 'C' }];
  assert.equal(pickOne(orders, 2, () => 0).key, 1);
  assert.equal(pickOne(orders, 2, () => 0.99).key, 3);
  assert.equal(pickOne([], null, () => 0), null);
  let step = 0;
  const seq = [0.1, 0.9, 0.4, 0.7];
  const pages = samplePageOffsets(8000, 4, () => seq[step++ % seq.length]);
  assert.deepEqual(pages, [800, 7200, 3200, 5600]);
  assert.deepEqual(samplePageOffsets(10, 4, () => 0.5), [0]);
  assert.equal(shuffled([1, 2, 3], () => 0).join(','), '2,3,1');
});

test('a group is sampled in short pages across its whole list', () => {
  const seq = [0.01, 0.2, 0.4, 0.55, 0.7, 0.82, 0.93, 0.99];
  let step = 0;
  const offsets = taxonSampleOffsets(200000, {
    pages: 8,
    pageSize: 4,
    rng: () => seq[step++ % seq.length]
  });
  assert.equal(offsets.length, 8);
  assert.ok(offsets.every((offset) => offset % 4 === 0));
  assert.ok(Math.min(...offsets) < 5000);
  assert.ok(Math.max(...offsets) > 80000);
  let tinyStep = 0;
  const tiny = taxonSampleOffsets(10, {
    pages: 8,
    pageSize: 4,
    rng: () => [0.1, 0.5, 0.9][tinyStep++ % 3]
  });
  assert.ok(tiny.length <= 3);
  assert.ok(tiny.every((offset) => offset < 12));
});

test('a later draw skips pages that were already dealt', () => {
  assert.deepEqual(nextTaxonOffsets(12, new Set([0, 1, 2]), { pages: 8, pageSize: 4, rng: () => 0.2 }), []);
  const used = new Set([0]);
  const offsets = nextTaxonOffsets(20, used, { pages: 2, pageSize: 4, rng: () => 0 });
  assert.deepEqual(offsets, [4, 8]);
  assert.equal(used.has(0), true);
  assert.equal(used.size, 1);
});

function speciesWord(n) {
  let value = n + 1;
  let word = '';
  while (value > 0) {
    word = String.fromCharCode(97 + ((value - 1) % 26)) + word;
    value = Math.floor((value - 1) / 26);
  }
  return word;
}

function speciesSearchResponse(offset, count) {
  const results = offset < count
    ? [0, 1].map((slot) => ({ canonicalName: `Genus ${speciesWord(offset + slot)}` }))
    : [];
  return new Response(JSON.stringify({ count, results }), {
    status: 200,
    headers: { 'content-type': 'application/json' }
  });
}

test('a large group is spread without a separate count request', async () => {
  const calls = [];
  const pages = [];
  const original = globalThis.fetch;
  let step = 0;
  const seq = [0.01, 0.22, 0.37, 0.48, 0.61, 0.74, 0.86, 0.97];
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  globalThis.fetch = (url) => {
    const href = String(url);
    calls.push(href);
    const offset = Number(new URL(href).searchParams.get('offset'));
    const body = speciesSearchResponse(offset, 200000);
    if (calls.length === 1) return Promise.resolve(body);
    return gate.then(() => body);
  };
  try {
    const pending = sampleTaxonSpecies(716, {
      rng: () => seq[step++ % seq.length],
      onPage: (batch) => pages.push(batch.slice())
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.ok(pages.length >= 1);
    assert.equal(calls.some((href) => href.includes('limit=0')), false);
    release();
    const names = await pending;
    assert.equal(calls.length, 8);
    assert.ok(names.length >= 8);
    assert.ok(calls.every((href) => Number(new URL(href).searchParams.get('limit')) === 4));
  } finally {
    globalThis.fetch = original;
  }
});

test('a short group replaces pages that fell past its end', async () => {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = (url) => {
    const href = String(url);
    calls.push(href);
    const offset = Number(new URL(href).searchParams.get('offset'));
    return Promise.resolve(speciesSearchResponse(offset, 12));
  };
  try {
    const taken = {};
    const names = await sampleTaxonSpecies(2421446, {
      rng: () => 0.99,
      taken,
      onPage: () => {}
    });
    const offsets = calls.map((href) => Number(new URL(href).searchParams.get('offset')));
    assert.equal(calls.some((href) => href.includes('limit=0')), false);
    assert.ok(offsets.some((offset) => offset >= 12));
    assert.ok(offsets.some((offset) => offset < 12));
    assert.ok(names.length >= 4);
    assert.ok(names.every((name) => /^Genus [a-z]+$/.test(name)));
    assert.ok(taken.pages.length >= 1);
    assert.ok(taken.pages.every((page) => page * 4 < 12));
    assert.equal(taken.count, 12);
  } finally {
    globalThis.fetch = original;
  }
});

test('a known list does not guess pages past its end', async () => {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = (url) => {
    const href = String(url);
    calls.push(href);
    const offset = Number(new URL(href).searchParams.get('offset'));
    return Promise.resolve(speciesSearchResponse(offset, 16));
  };
  try {
    const names = await sampleTaxonSpecies(1, { count: 16, rng: () => 0.99 });
    const offsets = calls.map((href) => Number(new URL(href).searchParams.get('offset')));
    assert.equal(calls.length, 4);
    assert.ok(offsets.every((offset) => offset < 16));
    assert.ok(names.length >= 4);
  } finally {
    globalThis.fetch = original;
  }
});

test('order names load from the shipped catalog', async () => {
  const catalog = JSON.parse(readFileSync(new URL('../sheepshead-orders.json', import.meta.url), 'utf8'));
  const orders = await listOrders();
  const playable = catalog.filter((row) => orderIsPlayable(row[2], row[3], row[1]));
  assert.ok(catalog.length > 1500);
  assert.equal(orders.length, playable.length);
  assert.ok(orders.length > 700);
  assert.ok(orders.length < catalog.length);
  const carnivora = orders.find((order) => order.name === 'Carnivora' && order.label === 'Carnivora');
  assert.equal(carnivora.key, 732);
  for (const name of ['Bacillales', 'Halobacteriales', 'Agaricales', 'Eurotiales', 'Chlamydomonadales', 'Gloeobacterales', 'Desmidiales']) {
    assert.equal(orders.some((order) => order.name === name), false);
  }
  assert.equal(orders.some((order) => order.name === 'Rosales'), true);
  const shipped = playable
    .map(([key, name]) => [key, name])
    .sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  assert.deepEqual(orders.map((order) => [order.key, order.name]), shipped);
  const labels = orders.map((order) => order.label);
  assert.deepEqual(labels, labels.slice().sort((a, b) => a.localeCompare(b)));
  for (const order of orders) {
    assert.equal(Number.isInteger(order.key), true);
    assert.match(order.name, /^[A-Z][A-Za-z-]+$/);
    assert.equal(orderIsPlayable(order.kingdom, order.phylum, order.name), true);
  }
});

test('a species page keeps the first unique binomials', () => {
  const rows = [
    { canonicalName: 'Panthera leo' },
    { canonicalName: 'Panthera leo' },
    { canonicalName: 'not a name' },
    { canonicalName: 'Canis lupus' },
    { canonicalName: 'Vulpes vulpes' }
  ];
  assert.deepEqual(binomialsFromRows(rows, 2), ['Panthera leo', 'Canis lupus']);
});

test('species offsets stay inside the names that can be drawn', () => {
  let step = 0;
  const rng = () => {
    step += 1;
    return (step * 17 % 100) / 100;
  };
  const wide = pickOffsets(373306, 32, rng);
  assert.equal(wide.length, 32);
  for (const offset of wide) assert.ok(offset >= 0 && offset < 100000);
  const small = pickOffsets(5, 32, rng);
  assert.equal(small.length, 5);
  for (const offset of small) assert.ok(offset >= 0 && offset < 5);
});

test('binomial titles batch into short pageimages requests', () => {
  const names = Array.from({ length: 32 }, (_, index) => `Genus${index} species${index}`);
  const batches = wikiTitleBatches(names);
  assert.equal(batches.length, 1);
  assert.equal(batches[0].length, 32);
  const url = wikiThumbRequestUrl(batches[0]);
  assert.ok(url.length <= 1800);
  assert.match(url, /prop=pageimages/);
  assert.match(url, /pithumbsize=320/);
  assert.match(url, /pilimit=50/);
  assert.match(url, /redirects=1/);
  assert.match(url, /origin=\*/);
  assert.match(url, /Genus0%20species0\|Genus1%20species1/);
  const many = Array.from({ length: 60 }, (_, index) => `Genus spec${index}`);
  const capped = wikiTitleBatches(many);
  assert.deepEqual(capped.map((batch) => batch.length), [50, 10]);
  const long = Array.from({ length: 8 }, (_, index) => `${'A'.repeat(40)} ${'b'.repeat(40)}${index}`);
  const parts = wikiTitleBatches(long, 400);
  assert.ok(parts.length > 1);
  for (const part of parts) {
    if (part.length > 1) assert.ok(wikiThumbRequestUrl(part).length <= 400);
  }
});

test('pageimages payload maps redirects back to the binomial', () => {
  const payload = {
    query: {
      normalized: [{ from: 'Puma_concolor', to: 'Puma concolor' }],
      redirects: [
        { from: 'Panthera leo', to: 'Lion' },
        { from: 'Puma concolor', to: 'Cougar' }
      ],
      pages: {
        1: { title: 'Lion', thumbnail: { source: 'https://thumb.wikimedia.org/lion.jpg' } },
        2: { title: 'Cougar', thumbnail: { source: 'https://thumb.wikimedia.org/cougar.jpg' } },
        3: { title: 'Missing cat', missing: '' },
        4: { title: 'No photo' }
      }
    }
  };
  assert.deepEqual(pageImageThumbs(payload, ['Panthera leo', 'Puma concolor', 'Missing cat', 'No photo']), {
    'Panthera leo': 'https://thumb.wikimedia.org/lion.jpg',
    'Puma concolor': 'https://thumb.wikimedia.org/cougar.jpg'
  });
});

test('a species blurb stays a short paragraph and the wiki title is encoded', () => {
  assert.equal(cleanExtract('  The <i>lion</i> &amp; cub\n hunt. '), 'The lion & cub hunt.');
  assert.equal(wikiSummaryUrl('Panthera leo'), 'https://en.wikipedia.org/api/rest_v1/page/summary/Panthera_leo');
  assert.equal(
    wikiSummaryUrl('Genus species/a'),
    'https://en.wikipedia.org/api/rest_v1/page/summary/Genus_species%2Fa'
  );
  const long = `${'Alpha beta gamma. '.repeat(40)}Tail without a stop`;
  const cleaned = cleanExtract(long);
  assert.ok(cleaned.length < 560);
  assert.ok(cleaned.endsWith('.'));
  assert.equal(commonNameFromTitle('Panthera leo', 'Lion'), 'Lion');
  assert.equal(commonNameFromTitle('Panthera leo', 'Panthera leo'), '');
  assert.equal(commonNameFromTitle('Siphonocryptus zigzag', 'Siphonocryptida'), '');
  assert.equal(wikiSummaryUsable({ type: 'disambiguation', extract: 'Lion may refer to several animals.' }), false);
  assert.equal(wikiSummaryUsable({ type: 'standard', extract: 'The lion is a large cat.' }), true);
});

test('a shipped photo deck is species with ready image addresses', () => {
  assert.equal(photoDeckUrl(732), '/sheepshead-decks/732.json');
  const deck = speciesFromDeck([
    ['Panthera leo', 'https://upload.wikimedia.org/lion.jpg'],
    ['not a name', 'https://upload.wikimedia.org/nope.jpg'],
    ['Panthera leo', 'https://upload.wikimedia.org/again.jpg'],
    ['Canis lupus', '/sheepshead-img/ab/wolf.webp'],
    ['Vulpes vulpes', 'http://insecure.example/fox.jpg']
  ], 32);
  assert.deepEqual(deck.species, ['Panthera leo', 'Canis lupus', 'Vulpes vulpes']);
  assert.deepEqual(deck.thumbs, {
    'Panthera leo': 'https://upload.wikimedia.org/lion.jpg',
    'Canis lupus': '/sheepshead-img/ab/wolf.webp'
  });
  assert.equal(storedThumb('/sheepshead-img/ab/wolf.webp'), true);
  assert.equal(storedThumb('http://insecure.example/fox.jpg'), false);
  assert.deepEqual(speciesFromDeck(null), { species: [], thumbs: {} });
  const many = Array.from({ length: 40 }, (_, index) => [`Genus ${'a'.repeat(index + 1)}`, '/sheepshead-img/aa/x.webp']);
  assert.equal(speciesFromDeck(many, null).species.length, 40);
  assert.equal(speciesFromDeck(many).species.length, 32);
});

test('occurrence tiles use density points, or native adhoc hexes when the tag is reliable', () => {
  const recorded = new URL(occurrenceTileUrl(5219404, 2, 1, 1));
  assert.equal(recorded.pathname, '/v2/map/occurrence/density/2/1/1@1x.png');
  assert.equal(recorded.searchParams.get('taxonKey'), '5219404');
  assert.equal(recorded.searchParams.get('style'), 'classic.point');
  assert.equal(recorded.searchParams.get('srs'), 'EPSG:3857');
  assert.equal(occurrenceMapPlan(381, 20939).label, 'Recorded occurrences');
  assert.equal(occurrenceMapPlan(0, 120).label, 'Recorded occurrences');
  const natural = occurrenceMapPlan(80, 100);
  assert.equal(natural.label, 'Natural range');
  const native = new URL(occurrenceTileUrl(2878688, 0, 0, 0, natural.establishmentMeans));
  assert.equal(native.pathname, '/v2/map/occurrence/adhoc/0/0/0@1x.png');
  assert.equal(native.searchParams.get('establishmentMeans'), 'native');
  assert.equal(native.searchParams.get('style'), 'classic.poly');
  const pixels = new Uint8ClampedArray(4 * 4 * 4);
  pixels[((2 * 4) + 1) * 4 + 3] = 255;
  assert.deepEqual(opaqueBounds(pixels, 4, 4), {
    minX: 1, minY: 2, maxX: 1, maxY: 2, width: 4, height: 4
  });
  assert.equal(opaqueBounds(new Uint8ClampedArray(16), 2, 2), null);
  const scattered = new Uint8ClampedArray(16 * 4);
  for (let x = 0; x < 10; x += 1) scattered[x * 4 + 3] = 255;
  scattered[15 * 4 + 3] = 255;
  const core = opaqueBounds(scattered, 16, 1);
  assert.equal(core.minX, 0);
  assert.ok(core.maxX < 15);
  const tight = occurrenceView({
    minX: 10, minY: 10, maxX: 30, maxY: 30, width: 256, height: 256
  }, 320, 180, 8);
  assert.equal(tight.z, 2);
  assert.ok(tight.cx < 0.15 && tight.cy < 0.15);
  const everywhere = occurrenceView({
    minX: 0, minY: 0, maxX: 255, maxY: 255, width: 256, height: 256
  }, 320, 180, 8);
  assert.equal(everywhere.z, 0);
  const speck = occurrenceView({
    minX: 200, minY: 40, maxX: 200, maxY: 40, width: 256, height: 256
  }, 320, 180, 8);
  assert.equal(speck.z, 6);
  assert.ok(speck.cx > 0.7 && speck.cy < 0.25);
});

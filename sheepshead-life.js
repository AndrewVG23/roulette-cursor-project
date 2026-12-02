// A sheepshead deck themed as one order of life. The 32 cards are species
// drawn at random from the accepted species in that order.

const BACKBONE = 'd7dddbf4-2cf0-4f39-9b2a-bb099caae36c';
const SEARCH = 'https://api.gbif.org/v1/species/search';
const WINDOW = 100000;
const BINOMIAL = /^[A-Z][a-z]+ [a-z]+$/;

export function orderColor(name) {
  let hash = 0;
  for (const ch of name) hash = (hash * 33 + ch.charCodeAt(0)) % 360;
  return `hsl(${hash} 48% 42%)`;
}

export function pickOffsets(count, n, rng = Math.random) {
  const span = Math.min(Math.max(count, 0), WINDOW);
  const picks = new Set();
  let tries = 0;
  while (picks.size < Math.min(n, span) && tries < n * 30) {
    picks.add(Math.floor(rng() * span));
    tries += 1;
  }
  return [...picks];
}

function shuffle(list, rng) {
  const cards = list.slice();
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const swap = cards[i];
    cards[i] = cards[j];
    cards[j] = swap;
  }
  return cards;
}

export function assignDeck(order, codes, rng = Math.random) {
  const pool = order.species.length ? shuffle(order.species, rng) : [''];
  const assign = {};
  codes.forEach((code, index) => {
    assign[code] = pool[index % pool.length];
  });
  return {
    orderKey: order.key,
    orderName: order.name,
    color: order.color || orderColor(order.name || ''),
    assign
  };
}

async function gbifSearch(params) {
  const query = new URLSearchParams({ datasetKey: BACKBONE, ...params });
  const res = await fetch(`${SEARCH}?${query}`);
  if (!res.ok) throw new Error(`GBIF ${res.status}`);
  return res.json();
}

async function mapPool(items, limit, fn) {
  const out = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      out[index] = await fn(items[index]);
    }
  }
  const width = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: width }, () => worker()));
  return out;
}

function binomial(row) {
  const name = row && row.canonicalName;
  return typeof name === 'string' && BINOMIAL.test(name) ? name : '';
}

async function speciesAt(taxonKey, offset) {
  try {
    const data = await gbifSearch({
      rank: 'SPECIES',
      status: 'ACCEPTED',
      highertaxonKey: String(taxonKey),
      limit: '1',
      offset: String(offset)
    });
    return binomial(data.results && data.results[0]);
  } catch (_) {
    return '';
  }
}

async function speciesCount(taxonKey) {
  const data = await gbifSearch({
    rank: 'SPECIES',
    status: 'ACCEPTED',
    highertaxonKey: String(taxonKey),
    limit: '0'
  });
  return data.count || 0;
}

async function collectSpecies(taxonKey, count, n, rng) {
  const names = new Set();
  let round = 0;
  while (names.size < Math.min(n, count) && round < 5) {
    round += 1;
    const need = Math.min(n, count) - names.size;
    const found = await mapPool(pickOffsets(count, need + 6, rng), 6, (offset) => speciesAt(taxonKey, offset));
    for (const name of found) {
      if (name) names.add(name);
    }
  }
  return [...names];
}

async function listFamilies(orderKey) {
  const families = [];
  let offset = 0;
  while (families.length < 3000) {
    const data = await gbifSearch({
      rank: 'FAMILY',
      status: 'ACCEPTED',
      highertaxonKey: String(orderKey),
      limit: '1000',
      offset: String(offset)
    });
    const rows = data.results || [];
    for (const row of rows) {
      if (row.key) families.push(row.key);
    }
    if (data.endOfRecords || !rows.length) break;
    offset += rows.length;
  }
  return families;
}

async function sampleAcrossFamilies(orderKey, n, rng) {
  const families = shuffle(await listFamilies(orderKey), rng);
  const names = new Set();
  for (let i = 0; i < families.length && names.size < n; i += 8) {
    const batch = families.slice(i, i + 8);
    const counts = await mapPool(batch, 4, (key) => speciesCount(key).catch(() => 0));
    const jobs = [];
    batch.forEach((key, index) => {
      const count = counts[index];
      if (!count) return;
      for (const offset of pickOffsets(count, Math.min(4, n - names.size), rng)) {
        jobs.push({ key, offset });
      }
    });
    const found = await mapPool(jobs, 6, (job) => speciesAt(job.key, job.offset));
    for (const name of found) {
      if (name) names.add(name);
    }
  }
  if (names.size < n) {
    for (const name of await collectSpecies(orderKey, WINDOW, n - names.size, rng)) names.add(name);
  }
  return [...names].slice(0, n);
}

export async function listOrders() {
  const rows = [];
  let offset = 0;
  while (rows.length < 20000) {
    const data = await gbifSearch({
      rank: 'ORDER',
      status: 'ACCEPTED',
      limit: '1000',
      offset: String(offset)
    });
    const page = data.results || [];
    for (const row of page) {
      const name = row.canonicalName;
      if (!row.key || !name || !/^[A-Z][A-Za-z-]+$/.test(name)) continue;
      rows.push({ key: row.key, name, kingdom: row.kingdom || '' });
    }
    if (data.endOfRecords || !page.length) break;
    offset += page.length;
  }
  const seen = new Map();
  for (const row of rows) {
    const hit = seen.get(row.name) || { count: 0 };
    hit.count += 1;
    seen.set(row.name, hit);
  }
  return rows
    .map((row) => ({
      key: row.key,
      name: row.name,
      label: seen.get(row.name).count > 1 && row.kingdom ? `${row.name} (${row.kingdom})` : row.name
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export async function sampleOrderSpecies(orderKey, n = 32, rng = Math.random) {
  const count = await speciesCount(orderKey);
  if (!count) return [];
  if (count > WINDOW) return sampleAcrossFamilies(orderKey, n, rng);
  return (await collectSpecies(orderKey, count, n, rng)).slice(0, n);
}

async function summaryThumb(title) {
  const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
  if (!res.ok) return '';
  const data = await res.json();
  return (data.thumbnail && data.thumbnail.source) || '';
}

export async function wikiThumb(name) {
  try {
    const direct = await summaryThumb(name.replace(/ /g, '_'));
    if (direct) return direct;
    const search = await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(name)}&srlimit=1&format=json&origin=*`);
    if (!search.ok) return '';
    const data = await search.json();
    const title = data.query && data.query.search && data.query.search[0] && data.query.search[0].title;
    if (!title) return '';
    return await summaryThumb(title);
  } catch (_) {
    return '';
  }
}

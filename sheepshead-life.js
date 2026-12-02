// A sheepshead deck themed as one order of life. The 32 cards are species
// drawn at random from the accepted species in that order. Named orders ship
// in sheepshead-orders.json so the picker does not page through GBIF.

import ORDER_ROWS from './sheepshead-orders.json' with { type: 'json' };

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

function binomial(row) {
  const name = row && row.canonicalName;
  return typeof name === 'string' && BINOMIAL.test(name) ? name : '';
}

export function binomialsFromRows(rows, n) {
  const names = [];
  const seen = new Set();
  for (const row of rows) {
    const name = binomial(row);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
    if (names.length >= n) break;
  }
  return names;
}

const PAGE = 80;

async function speciesPage(taxonKey, offset) {
  const data = await gbifSearch({
    rank: 'SPECIES',
    status: 'ACCEPTED',
    highertaxonKey: String(taxonKey),
    limit: String(PAGE),
    offset: String(offset)
  });
  return data.results || [];
}

export function listOrders() {
  const rows = ORDER_ROWS.map((row) => ({
    key: row[0],
    name: row[1],
    kingdom: row[2] || ''
  }));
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
  const maxOffset = WINDOW - PAGE;
  const offset = Math.floor(rng() * (maxOffset + 1));
  const [sample, anchor] = await Promise.all([
    speciesPage(orderKey, offset).catch(() => []),
    speciesPage(orderKey, 0).catch(() => [])
  ]);
  const rows = shuffle(sample, rng).concat(shuffle(anchor, rng));
  return binomialsFromRows(rows, n);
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

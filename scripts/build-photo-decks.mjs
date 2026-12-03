// Build one small photo deck per playable order. Each file is
// [binomial, thumbnail url] for species that already have a Wikimedia picture,
// so the game can paint cards without waiting on GBIF or the Wikipedia API.
// Existing files are left in place. Run again to fill any that failed.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { binomialsFromRows, listOrders, pageImageThumbs, wikiTitleBatches } from '../sheepshead-life.js';

const BACKBONE = 'd7dddbf4-2cf0-4f39-9b2a-bb099caae36c';
const SEARCH = 'https://api.gbif.org/v1/species/search';
const WIKI = 'https://en.wikipedia.org/w/api.php';
const OUT = new URL('../sheepshead-decks/', import.meta.url);
const WORKERS = 2;
const WANT = 32;
const HEADERS = {
  'user-agent': 'SheepsheadDeckBuilder/1.0 (https://cashforcopper.us/sheepshead)'
};

mkdirSync(OUT, { recursive: true });

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function getJson(url) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(12000) });
    if (res.status === 429 || res.status >= 500) {
      const wait = Number(res.headers.get('retry-after')) || (1 + attempt) * 2;
      await sleep(wait * 1000);
      continue;
    }
    if (!res.ok) return null;
    return res.json();
  }
  return null;
}

async function speciesNames(orderKey, offset) {
  const query = new URLSearchParams({
    datasetKey: BACKBONE,
    rank: 'SPECIES',
    status: 'ACCEPTED',
    highertaxonKey: String(orderKey),
    limit: '40',
    offset: String(offset)
  });
  const data = await getJson(`${SEARCH}?${query}`);
  if (!data) throw new Error('gbif');
  return binomialsFromRows(data.results || [], 40);
}

async function thumbsFor(names) {
  const found = {};
  for (const batch of wikiTitleBatches(names)) {
    const params = new URLSearchParams({
      action: 'query',
      prop: 'pageimages',
      format: 'json',
      pithumbsize: '320',
      pilimit: '50',
      redirects: '1',
      origin: '*',
      titles: batch.join('|')
    });
    const data = await getJson(`${WIKI}?${params}`);
    if (!data) throw new Error('wiki');
    Object.assign(found, pageImageThumbs(data, batch));
    await sleep(350);
  }
  return found;
}

async function deckFor(orderKey) {
  const chosen = [];
  const seen = new Set();
  for (const offset of [0, 40, 80]) {
    if (chosen.length >= WANT) break;
    const names = await speciesNames(orderKey, offset);
    const fresh = names.filter((name) => !seen.has(name));
    fresh.forEach((name) => seen.add(name));
    if (!fresh.length) continue;
    const found = await thumbsFor(fresh);
    for (const name of fresh) {
      const url = found[name];
      if (!url || !url.startsWith('https://')) continue;
      chosen.push([name, url]);
      if (chosen.length >= WANT) break;
    }
  }
  return chosen;
}

const orders = await listOrders();
let cursor = 0;
let done = 0;
let ready = 0;
let failed = 0;

async function worker() {
  while (cursor < orders.length) {
    const order = orders[cursor];
    cursor += 1;
    const file = new URL(`${order.key}.json`, OUT);
    if (existsSync(file)) {
      done += 1;
      continue;
    }
    try {
      const deck = await deckFor(order.key);
      writeFileSync(file, JSON.stringify(deck));
      if (deck.length) ready += 1;
    } catch (_) {
      failed += 1;
    }
    done += 1;
    if (done % 25 === 0 || done === orders.length) {
      console.log(`${done}/${orders.length} decks, ${ready} with photos, ${failed} failed`);
    }
  }
}

await Promise.all(Array.from({ length: WORKERS }, () => worker()));
console.log(`finished ${done}/${orders.length} decks, ${ready} with photos, ${failed} failed`);

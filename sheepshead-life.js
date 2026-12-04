// A sheepshead deck themed as one order of life. The 32 cards are species
// drawn at random from the accepted species in that order. Named orders ship
// in sheepshead-orders.json. The picker offers animals and plants only.

let catalogPromise = null;

function loadCatalog() {
  if (!catalogPromise) {
    catalogPromise = import('./sheepshead-orders.json', { with: { type: 'json' } }).then((mod) => mod.default);
  }
  return catalogPromise;
}

const BACKBONE = 'd7dddbf4-2cf0-4f39-9b2a-bb099caae36c';
const SEARCH = 'https://api.gbif.org/v1/species/search';
const WINDOW = 100000;
const BINOMIAL = /^[A-Z][a-z]+ [a-z]+$/;
const WIKI_API = 'https://en.wikipedia.org/w/api.php';
const PAGEIMAGE_QUERY = 'action=query&prop=pageimages&format=json&pithumbsize=320&pilimit=50&redirects=1&origin=*';
const TITLE_LIMIT = 50;
const DEFAULT_MAX_URL = 1800;
const SEARCH_TIMEOUT_MS = 2500;
const THUMB_CACHE_LIMIT = 400;
const thumbCache = new Map();

export function orderColor(name) {
  let hash = 0;
  for (const ch of name) hash = (hash * 33 + ch.charCodeAt(0)) % 360;
  return `hsl(${hash} 48% 42%)`;
}

export function randomUnit() {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    cryptoObj.getRandomValues(buf);
    return buf[0] / 4294967296;
  }
  return Math.random();
}

export function pickOffsets(count, n, rng = randomUnit) {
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

export function shuffled(list, rng = randomUnit) {
  return shuffle(Array.isArray(list) ? list : [], rng);
}

export function pickOne(list, exceptKey, rng = randomUnit) {
  if (!Array.isArray(list) || !list.length) return null;
  const pool = exceptKey == null ? list : list.filter((item) => !item || item.key !== exceptKey);
  const choices = pool.length ? pool : list;
  return choices[Math.floor(rng() * choices.length)];
}

export function assignDeck(order, codes, rng = randomUnit) {
  const unique = [];
  const seen = new Set();
  for (const name of shuffle(order.species || [], rng)) {
    if (!name || seen.has(name)) continue;
    seen.add(name);
    unique.push(name);
  }
  const assign = {};
  codes.forEach((code, index) => {
    assign[code] = unique[index] || '';
  });
  return {
    orderKey: order.key,
    orderName: order.name,
    color: order.color || orderColor(order.name || ''),
    assign
  };
}

function searchSignal(signal) {
  let timeout;
  try { timeout = AbortSignal.timeout(8000); } catch (_) { timeout = undefined; }
  if (signal && timeout && typeof AbortSignal.any === 'function') return AbortSignal.any([signal, timeout]);
  return signal || timeout;
}

async function gbifSearch(params, signal) {
  const query = new URLSearchParams({ datasetKey: BACKBONE, ...params });
  const used = searchSignal(signal);
  const res = await fetch(`${SEARCH}?${query}`, used ? { signal: used } : undefined);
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

async function speciesSearch(taxonKey, offset, limit, signal) {
  const size = Number.isFinite(limit) && limit > 0 ? Math.min(Math.floor(limit), PAGE) : PAGE;
  const data = await gbifSearch({
    rank: 'SPECIES',
    status: 'ACCEPTED',
    highertaxonKey: String(taxonKey),
    limit: String(size),
    offset: String(offset)
  }, signal);
  return {
    rows: data.results || [],
    count: Number(data.count) || 0
  };
}

async function speciesPage(taxonKey, offset, limit = PAGE, signal) {
  const page = await speciesSearch(taxonKey, offset, limit, signal);
  return page.rows;
}

const PLAYABLE_KINGDOMS = new Set(['Animalia', 'Plantae']);
const SINGLE_CELL_PHYLA = new Set(['Chlorophyta', 'Glaucophyta']);
const SINGLE_CELL_ORDERS = new Set(['Desmidiales']);

export function orderIsPlayable(kingdom, phylum, name) {
  return PLAYABLE_KINGDOMS.has(kingdom)
    && !SINGLE_CELL_PHYLA.has(phylum || '')
    && !SINGLE_CELL_ORDERS.has(name || '');
}

export const PHOTO_DECK_FLOOR = 24;

export function richOrderKeys(counts, floor = PHOTO_DECK_FLOOR) {
  if (!counts || typeof counts !== 'object') return [];
  const keys = [];
  for (const [key, count] of Object.entries(counts)) {
    const orderKey = Number(key);
    if (!Number.isFinite(orderKey) || !(Number(count) >= floor)) continue;
    keys.push(orderKey);
  }
  return keys;
}

export async function listOrders() {
  const rows = (await loadCatalog()).map((row) => ({
    key: row[0],
    name: row[1],
    kingdom: row[2] || '',
    phylum: row[3] || ''
  })).filter((row) => orderIsPlayable(row.kingdom, row.phylum, row.name));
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
      kingdom: row.kingdom,
      phylum: row.phylum,
      label: seen.get(row.name).count > 1 && row.kingdom ? `${row.name} (${row.kingdom})` : row.name
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export async function moreSpecies(orderKey, offset = 0, limit = PAGE) {
  const start = Number.isFinite(offset) && offset > 0 ? Math.floor(offset) : 0;
  const size = Number.isFinite(limit) && limit > 0 ? Math.min(Math.floor(limit), PAGE) : PAGE;
  const rows = await speciesPage(orderKey, start, size);
  return { names: binomialsFromRows(rows, size), next: start + size };
}

export function samplePageOffsets(count, pagesWanted = 4, rng = randomUnit) {
  const span = Math.min(Math.max(Number(count) || 0, 0), WINDOW);
  const pages = Math.max(1, Math.ceil((span || PAGE) / PAGE));
  const wanted = Math.min(pages, Math.max(1, pagesWanted));
  return pickOffsets(pages, wanted, rng).map((page) => page * PAGE);
}

export async function sampleOrderSpecies(orderKey, n = 32, rng = randomUnit) {
  let count = 0;
  try {
    const head = await gbifSearch({
      rank: 'SPECIES',
      status: 'ACCEPTED',
      highertaxonKey: String(orderKey),
      limit: '0'
    });
    count = Number(head.count) || 0;
  } catch (_) {
    count = 0;
  }
  const offsets = samplePageOffsets(count || WINDOW, 4, rng);
  const chunks = await Promise.all(offsets.map((offset) => speciesPage(orderKey, offset).catch(() => [])));
  return binomialsFromRows(shuffle(chunks.flat(), rng), n);
}

// Eight pages of four names, spread across the whole accepted list. A kingdom
// and a genus use the same draw; the pages stay short so the phone is not
// asked for hundreds of records. Each page already carries the list length,
// so the draw does not spend a round trip asking for the count first.
export const TAXON_SAMPLE_PAGES = 8;
export const TAXON_SAMPLE_SIZE = 4;

export function nextTaxonOffsets(count, used, { pages = TAXON_SAMPLE_PAGES, pageSize = TAXON_SAMPLE_SIZE, rng = randomUnit } = {}) {
  const size = Math.min(Math.max(Math.floor(pageSize) || 1, 1), 8);
  const span = Math.min(Math.max(Number(count) || 0, 0), WINDOW);
  const pageCount = Math.max(1, Math.ceil((span || size) / size));
  const taken = used instanceof Set ? used : new Set(Array.isArray(used) ? used : []);
  const open = pageCount - taken.size;
  if (open <= 0) return [];
  const want = Math.min(Math.max(pages, 1), open);
  const chosen = [];
  const picked = new Set();
  let tries = 0;
  while (chosen.length < want && tries < want * 40) {
    const page = Math.floor(rng() * pageCount);
    tries += 1;
    if (taken.has(page) || picked.has(page)) continue;
    picked.add(page);
    chosen.push(page * size);
  }
  if (chosen.length < want) {
    let page = Math.floor(rng() * pageCount);
    let guard = 0;
    while (chosen.length < want && guard < pageCount) {
      if (!taken.has(page) && !picked.has(page)) {
        picked.add(page);
        chosen.push(page * size);
      }
      page = (page + 1) % pageCount;
      guard += 1;
    }
  }
  return chosen;
}

export function taxonSampleOffsets(count, options) {
  return nextTaxonOffsets(count, null, options);
}

function combinedSignal(parent, local) {
  if (parent && local && typeof AbortSignal.any === 'function') return AbortSignal.any([parent, local]);
  return parent || local;
}

export async function sampleTaxonSpecies(taxonKey, { names = 40, pages = TAXON_SAMPLE_PAGES, pageSize = TAXON_SAMPLE_SIZE, rng = randomUnit, signal, count = null, used = null, taken = null, onPage = null } = {}) {
  const size = Math.min(Math.max(Math.floor(pageSize) || 1, 1), 8);
  const known = Number.isFinite(count) && count > 0 ? count : 0;
  const seen = new Set();
  const delivered = [];
  const accepted = [];
  let learned = 0;
  let buffer = [];
  let firstJobs = [];
  let corrective = null;
  let filling = false;

  const emit = (rows) => {
    const fresh = [];
    for (const name of binomialsFromRows(rows, size)) {
      if (seen.has(name)) continue;
      seen.add(name);
      fresh.push(name);
      delivered.push(name);
    }
    if (fresh.length && typeof onPage === 'function') onPage(fresh.slice());
  };

  const consider = (page) => {
    if (!page || page.aborted) return;
    const total = known || learned;
    if (!total) {
      buffer.push(page);
      return;
    }
    if (page.offset >= total || accepted.includes(page.offset)) return;
    accepted.push(page.offset);
    emit(page.rows);
  };

  const learn = (total) => {
    if (known || learned || !total || filling) return;
    learned = total;
    const waiting = buffer.splice(0);
    if (total >= WINDOW) {
      for (const page of waiting) consider(page);
      return;
    }
    for (const job of firstJobs) {
      if (job.offset >= total) job.abort();
    }
    for (const page of waiting) consider(page);
    const reserved = new Set(used instanceof Set ? used : Array.isArray(used) ? used : []);
    for (const job of firstJobs) {
      if (job.offset < total) reserved.add(job.offset / size);
    }
    const missed = firstJobs.filter((job) => job.offset >= total).length;
    const more = nextTaxonOffsets(total, reserved, { pages: missed, pageSize: size, rng });
    if (!more.length) return;
    filling = true;
    corrective = pull(more);
  };

  const requestPage = (offset) => {
    const stop = typeof AbortController === 'function' ? new AbortController() : null;
    const usedSignal = combinedSignal(signal, stop ? stop.signal : undefined);
    const job = speciesSearch(taxonKey, offset, size, usedSignal).then((page) => ({
      offset,
      rows: page.rows,
      count: page.count,
      aborted: false
    })).catch((err) => {
      if (signal && signal.aborted) throw err;
      return { offset, rows: [], count: 0, aborted: Boolean(stop && stop.signal.aborted) };
    });
    return { offset, abort: stop ? () => stop.abort() : () => {}, job };
  };

  async function pull(offsets) {
    const jobs = offsets.map(requestPage);
    await Promise.all(jobs.map(async (job) => {
      const page = await job.job;
      if (page.count) learn(page.count);
      consider(page);
    }));
  }

  const offsets = nextTaxonOffsets(known || WINDOW, used, { pages, pageSize: size, rng });
  if (!offsets.length) {
    if (taken) {
      taken.count = known;
      taken.pages = [];
    }
    return [];
  }
  firstJobs = offsets.map(requestPage);
  await Promise.all(firstJobs.map(async (job) => {
    const page = await job.job;
    if (page.count) learn(page.count);
    consider(page);
  }));
  if (corrective) await corrective;
  if (taken) {
    taken.count = known || learned || 0;
    taken.pages = accepted.map((offset) => offset / size);
  }
  return shuffle(delivered, rng).slice(0, names);
}

export function storedThumb(url) {
  return typeof url === 'string' && (url.startsWith('https://') || url.startsWith('/sheepshead-img/'));
}

export function cacheThumbs(map) {
  if (!map || typeof map !== 'object') return;
  for (const [name, url] of Object.entries(map)) {
    if (typeof name !== 'string' || !name || !storedThumb(url)) continue;
    if (thumbCache.has(name)) thumbCache.delete(name);
    thumbCache.set(name, url);
  }
  while (thumbCache.size > THUMB_CACHE_LIMIT) {
    const oldest = thumbCache.keys().next().value;
    thumbCache.delete(oldest);
  }
}

export function cachedThumb(name) {
  return thumbCache.get(name) || '';
}

export function photoDeckUrl(orderKey) {
  return `/sheepshead-decks/${encodeURIComponent(orderKey)}.json`;
}

export function speciesFromDeck(rows, n = 32) {
  const species = [];
  const thumbs = {};
  if (!Array.isArray(rows)) return { species, thumbs };
  const limit = n == null ? Infinity : (Number.isFinite(n) ? n : 32);
  for (const row of rows) {
    if (!Array.isArray(row)) continue;
    const name = typeof row[0] === 'string' ? row[0].trim() : '';
    const url = typeof row[1] === 'string' ? row[1] : '';
    if (!BINOMIAL.test(name) || species.includes(name)) continue;
    species.push(name);
    if (storedThumb(url)) thumbs[name] = url;
    if (species.length >= limit) break;
  }
  return { species, thumbs };
}

export function readThumbCache() {
  return Object.fromEntries(thumbCache);
}

export function wikiThumbRequestUrl(names) {
  const titles = names.map((name) => encodeURIComponent(name)).join('|');
  return `${WIKI_API}?${PAGEIMAGE_QUERY}&titles=${titles}`;
}

export function wikiTitleBatches(names, maxUrl = DEFAULT_MAX_URL) {
  const unique = [];
  const seen = new Set();
  for (const name of names) {
    if (typeof name !== 'string' || !name || seen.has(name)) continue;
    seen.add(name);
    unique.push(name);
  }
  const batches = [];
  let batch = [];
  for (const name of unique) {
    const next = batch.concat(name);
    if (batch.length && (next.length > TITLE_LIMIT || wikiThumbRequestUrl(next).length > maxUrl)) {
      batches.push(batch);
      batch = [name];
    } else {
      batch = next;
    }
  }
  if (batch.length) batches.push(batch);
  return batches;
}

function pageList(query) {
  if (!query || query.pages == null) return [];
  return Array.isArray(query.pages) ? query.pages : Object.values(query.pages);
}

export function pageImageThumbs(payload, names) {
  const query = (payload && payload.query) || {};
  const byTitle = new Map();
  for (const page of pageList(query)) {
    const source = page && page.thumbnail && page.thumbnail.source;
    if (!page || !page.title || typeof source !== 'string' || !source) continue;
    byTitle.set(page.title, source);
    byTitle.set(page.title.replace(/ /g, '_'), source);
  }
  const hop = new Map();
  for (const row of query.normalized || []) {
    if (row && row.from && row.to) hop.set(row.from, row.to);
  }
  for (const row of query.redirects || []) {
    if (row && row.from && row.to) hop.set(row.from, row.to);
  }
  function resolve(title) {
    let current = title;
    const seen = new Set();
    while (hop.has(current) && !seen.has(current)) {
      seen.add(current);
      current = hop.get(current);
    }
    return current;
  }
  const found = {};
  for (const name of names) {
    if (!name) continue;
    const keys = [name, name.replace(/ /g, '_')];
    let url = '';
    for (const key of keys) {
      const finalTitle = resolve(key);
      url = byTitle.get(finalTitle) || byTitle.get(finalTitle.replace(/ /g, '_')) || byTitle.get(key) || '';
      if (url) break;
    }
    if (url) found[name] = url;
  }
  return found;
}

function firstThumb(payload) {
  for (const page of pageList((payload && payload.query) || {})) {
    const source = page && page.thumbnail && page.thumbnail.source;
    if (typeof source === 'string' && source.startsWith('https://')) return source;
  }
  return '';
}

export async function wikiPageImageThumbs(names, onChunk, signal) {
  const found = {};
  const pending = [];
  const seen = new Set();
  for (const name of names) {
    if (typeof name !== 'string' || !name || seen.has(name)) continue;
    seen.add(name);
    const cached = thumbCache.get(name);
    if (cached) found[name] = cached;
    else pending.push(name);
  }
  const batches = wikiTitleBatches(pending);
  await Promise.all(batches.map(async (batch) => {
    try {
      const res = await fetch(wikiThumbRequestUrl(batch), signal ? { signal } : undefined);
      if (!res.ok) return;
      const thumbs = pageImageThumbs(await res.json(), batch);
      if (!Object.keys(thumbs).length) return;
      cacheThumbs(thumbs);
      Object.assign(found, thumbs);
      if (onChunk) onChunk(thumbs);
    } catch (_) { /* this chunk can fall through to search */ }
  }));
  return found;
}

export async function wikiSearchThumb(name, timeoutMs = SEARCH_TIMEOUT_MS) {
  const cached = cachedThumb(name);
  if (cached) return cached;
  if (!name) return '';
  let signal;
  try {
    signal = AbortSignal.timeout(timeoutMs);
  } catch (_) {
    signal = undefined;
  }
  try {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      origin: '*',
      generator: 'search',
      gsrsearch: name,
      gsrlimit: '1',
      gsrnamespace: '0',
      prop: 'pageimages',
      pithumbsize: '320',
      pilimit: '1',
      redirects: '1'
    });
    const res = await fetch(`${WIKI_API}?${params}`, signal ? { signal } : undefined);
    if (!res.ok) return '';
    const url = firstThumb(await res.json());
    if (url) cacheThumbs({ [name]: url });
    return url;
  } catch (_) {
    return '';
  }
}

export async function wikiThumb(name) {
  try {
    const found = await wikiPageImageThumbs([name]);
    if (found[name]) return found[name];
    return await wikiSearchThumb(name);
  } catch (_) {
    return '';
  }
}

export function isBinomial(name) {
  return typeof name === 'string' && BINOMIAL.test(name);
}

export function wikiSummaryUrl(title) {
  const slug = String(title || '').trim().replace(/ /g, '_');
  return `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(slug)}`;
}

export function cleanExtract(extract) {
  if (typeof extract !== 'string') return '';
  const text = extract
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  const max = 520;
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const stop = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
  if (stop >= 140) return slice.slice(0, stop + 1);
  return `${slice.trim()}…`;
}

const TAXON_WORD = /(?:ales|aceae|idae|inae|oidea|ida|ini|eae|anae|formes|phyta|mycota|mycetes)$/i;

export function commonNameFromTitle(binomial, title) {
  const name = String(binomial || '').trim().toLowerCase();
  const heading = String(title || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  if (!heading || heading.toLowerCase() === name) return '';
  if (!heading.includes(' ') && TAXON_WORD.test(heading)) return '';
  return heading;
}

export function wikiSummaryUsable(summary) {
  if (!summary || typeof summary !== 'object') return false;
  if (summary.type === 'disambiguation') return false;
  const text = cleanExtract(summary.extract || '');
  if (!text) return false;
  if (/may refer to/i.test(text) && text.length < 220) return false;
  return true;
}

export function wikiImage(summary) {
  if (!summary || typeof summary !== 'object') return '';
  const original = summary.originalimage;
  const thumb = summary.thumbnail;
  if (original && original.source && (!original.width || original.width <= 1800)) return original.source;
  if (thumb && thumb.source) return thumb.source;
  if (original && original.source) return original.source;
  return '';
}

export function wikiPageUrl(summary) {
  const page = summary && summary.content_urls && summary.content_urls.desktop && summary.content_urls.desktop.page;
  return typeof page === 'string' ? page : '';
}

export function englishVernacular(rows, binomial = '') {
  if (!Array.isArray(rows)) return '';
  const names = rows.filter((row) => {
    const lang = String((row && (row.language || row.languageCode)) || '').toLowerCase();
    return (lang === 'eng' || lang === 'en') && row.vernacularName;
  });
  const open = names.filter((row) => !row.country);
  const preferred = names.find((row) => row.preferred) || open[0] || names[0];
  const name = preferred ? String(preferred.vernacularName).trim() : '';
  if (!name || name.toLowerCase() === String(binomial || '').trim().toLowerCase()) return '';
  if (/[A-Z]/.test(name)) return name;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function gbifMatchUrl(name) {
  const params = new URLSearchParams({ name: String(name || ''), rank: 'SPECIES' });
  return `https://api.gbif.org/v1/species/match?${params}`;
}

export function gbifSpeciesUrl(key) {
  return `https://api.gbif.org/v1/species/${encodeURIComponent(key)}`;
}

export const LINEAGE_RANKS = ['kingdom', 'phylum', 'class', 'order', 'family', 'genus', 'species'];

export function lineageFromTaxon(record) {
  if (!record || typeof record !== 'object') return [];
  const lineage = [];
  for (const rank of LINEAGE_RANKS) {
    const name = typeof record[rank] === 'string' ? record[rank].trim() : '';
    const key = record[`${rank}Key`];
    if (!name || !Number.isInteger(key)) continue;
    lineage.push({ rank, name, key });
  }
  return lineage;
}

export function sourceRankIndex(lineage) {
  if (!Array.isArray(lineage) || !lineage.length) return 0;
  const genus = lineage.findIndex((row) => row && row.rank === 'genus');
  if (genus >= 0) return genus;
  const species = lineage.findIndex((row) => row && row.rank === 'species');
  if (species > 0) return species - 1;
  return lineage.length - 1;
}

export function sourceAnchor(source) {
  if (!source || typeof source !== 'object') return null;
  if (source.binomial && !isBinomial(source.binomial)) return null;
  if (!Array.isArray(source.lineage)) return null;
  const lineage = [];
  for (const row of source.lineage) {
    if (!row || !LINEAGE_RANKS.includes(row.rank)) continue;
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    if (!name || !Number.isInteger(row.key)) continue;
    lineage.push({ rank: row.rank, name, key: row.key });
  }
  if (!lineage.length) return null;
  let index = source.index;
  if (!Number.isInteger(index) || index < 0 || index >= lineage.length) index = sourceRankIndex(lineage);
  const binomial = isBinomial(source.binomial) ? source.binomial : '';
  return { binomial, lineage, index };
}

export function taxonFromRow(row) {
  if (!row || typeof row !== 'object') return null;
  const key = Number.isInteger(row.key) ? row.key : row.usageKey;
  const rank = String(row.rank || '').toLowerCase();
  const name = String(row.canonicalName || row.scientificName || '').trim();
  if (!Number.isInteger(key) || !name || !LINEAGE_RANKS.includes(rank)) return null;
  const lineage = lineageFromTaxon(row);
  if (!lineage.some((item) => item.key === key)) lineage.push({ rank, name, key });
  const index = lineage.findIndex((item) => item.key === key);
  if (index < 0) return null;
  const binomial = rank === 'species' && isBinomial(name) ? name : '';
  return { key, rank, name, lineage, index, binomial };
}

function taxonIsPlayable(taxon) {
  const kingdom = taxon.lineage.find((row) => row.rank === 'kingdom');
  const phylum = taxon.lineage.find((row) => row.rank === 'phylum');
  const order = taxon.lineage.find((row) => row.rank === 'order');
  if (kingdom && !PLAYABLE_KINGDOMS.has(kingdom.name)) return false;
  if (phylum && SINGLE_CELL_PHYLA.has(phylum.name)) return false;
  if (order && SINGLE_CELL_ORDERS.has(order.name)) return false;
  return true;
}

const PLAYABLE_KINGDOM_TAXA = [
  { rank: 'kingdom', name: 'Animalia', key: 1 },
  { rank: 'kingdom', name: 'Plantae', key: 6 }
];

// A random accepted taxon at one rank. The parent, when present, is the group
// above that rank, so moving up to family makes the next draw a family.
export async function randomTaxon({ rank, parentKey = null, exceptKey = null, rng = randomUnit } = {}) {
  const level = String(rank || '').toLowerCase();
  if (!LINEAGE_RANKS.includes(level)) return null;
  if (level === 'kingdom') {
    const choices = PLAYABLE_KINGDOM_TAXA.filter((item) => item.key !== exceptKey);
    const pick = pickOne(choices, null, rng);
    if (!pick) return null;
    return { key: pick.key, rank: pick.rank, name: pick.name, lineage: [{ ...pick }], index: 0, binomial: '' };
  }
  const query = { rank: level.toUpperCase(), status: 'ACCEPTED', limit: '0' };
  if (parentKey != null) query.highertaxonKey = String(parentKey);
  let count = 0;
  try {
    const head = await gbifSearch(query);
    count = Number(head && head.count) || 0;
  } catch (_) {
    return null;
  }
  if (count < 1) return null;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const offset = Math.min(count - 1, Math.floor(rng() * count));
    let page;
    try {
      page = await gbifSearch({ ...query, limit: '1', offset: String(offset) });
    } catch (_) {
      return null;
    }
    const taxon = taxonFromRow((page && page.results && page.results[0]) || null);
    if (!taxon || taxon.key === exceptKey || !taxonIsPlayable(taxon)) continue;
    return taxon;
  }
  return null;
}

export function gbifSpeciesSearchUrl(name) {
  const params = new URLSearchParams({
    datasetKey: BACKBONE,
    q: String(name || ''),
    rank: 'SPECIES',
    status: 'ACCEPTED',
    limit: '8'
  });
  return `${SEARCH}?${params}`;
}

export function speciesKeyFromMatch(match, binomial) {
  if (!match || typeof match !== 'object') return null;
  if (match.rank !== 'SPECIES' || !Number.isInteger(match.usageKey)) return null;
  const want = String(binomial || '').trim().toLowerCase();
  const canonical = String(match.canonicalName || '').trim().toLowerCase();
  if (match.matchType === 'EXACT' && (!canonical || !want || canonical === want)) return match.usageKey;
  if (want && canonical === want) return match.usageKey;
  return null;
}

export function speciesKeyFromSearch(payload, binomial) {
  const rows = payload && Array.isArray(payload.results) ? payload.results : [];
  const want = String(binomial || '').trim().toLowerCase();
  if (!want) return null;
  for (const row of rows) {
    if (!row || row.rank !== 'SPECIES') continue;
    if (String(row.canonicalName || '').trim().toLowerCase() !== want) continue;
    const key = Number.isInteger(row.key) ? row.key : row.usageKey;
    if (Number.isInteger(key)) return key;
  }
  return null;
}

export function occurrenceCountUrl(taxonKey, establishmentMeans = '') {
  const params = new URLSearchParams({ taxonKey: String(taxonKey), limit: '0' });
  if (establishmentMeans) params.set('establishmentMeans', String(establishmentMeans));
  return `https://api.gbif.org/v1/occurrence/search?${params}`;
}

export function vernacularNamesUrl(usageKey) {
  return `https://api.gbif.org/v1/species/${encodeURIComponent(usageKey)}/vernacularNames?limit=40`;
}

// Precalculated density tiles ignore establishmentMeans. Native records use the
// adhoc tiles, and only when the tag covers most of the species' records.
export function occurrenceMapPlan(nativeCount, totalCount) {
  const native = Number.isFinite(nativeCount) ? nativeCount : 0;
  const total = Number.isFinite(totalCount) ? totalCount : 0;
  const reliable = native >= 20 && total > 0 && native / total >= 0.5;
  if (reliable) return { establishmentMeans: 'native', label: 'Natural range' };
  return { establishmentMeans: '', label: 'Recorded occurrences' };
}

export function basemapTileUrl(z, x, y) {
  return `https://tile.gbif.org/3857/omt/${z}/${x}/${y}@1x.png?style=gbif-natural`;
}

export function opaqueBounds(pixels, width, height, alpha = 20) {
  const count = width * height;
  if (!pixels || width < 1 || height < 1 || pixels.length < count * 4) return null;
  const xs = [];
  const ys = [];
  for (let i = 0; i < count; i += 1) {
    if (pixels[i * 4 + 3] < alpha) continue;
    const x = i % width;
    xs.push(x);
    ys.push((i - x) / width);
  }
  const n = xs.length;
  if (!n) return null;
  if (n < 8) {
    return {
      minX: Math.min(...xs),
      minY: Math.min(...ys),
      maxX: Math.max(...xs),
      maxY: Math.max(...ys),
      width,
      height
    };
  }
  const keep = Math.max(1, Math.round(n * 0.8));
  function tight(vals) {
    const sorted = vals.slice().sort((a, b) => a - b);
    let bestLo = sorted[0];
    let bestHi = sorted[n - 1];
    let bestSpan = bestHi - bestLo;
    for (let i = 0; i + keep <= n; i += 1) {
      const lo = sorted[i];
      const hi = sorted[i + keep - 1];
      const span = hi - lo;
      if (span < bestSpan) {
        bestSpan = span;
        bestLo = lo;
        bestHi = hi;
      }
    }
    return [bestLo, bestHi];
  }
  const [minX, maxX] = tight(xs);
  const [minY, maxY] = tight(ys);
  return { minX, minY, maxX, maxY, width, height };
}

export function occurrenceView(bounds, viewWidth, viewHeight, maxZoom = 8) {
  const world = { z: 0, cx: 0.5, cy: 0.5 };
  if (!bounds || bounds.width < 1 || bounds.height < 1) return world;
  const spanX = Math.max(bounds.maxX - bounds.minX + 1, 1) / bounds.width;
  const spanY = Math.max(bounds.maxY - bounds.minY + 1, 1) / bounds.height;
  const cx = Math.min(1, Math.max(0, (bounds.minX + bounds.maxX + 1) / 2 / bounds.width));
  const cy = Math.min(1, Math.max(0, (bounds.minY + bounds.maxY + 1) / 2 / bounds.height));
  const pad = 1.4;
  const width = viewWidth > 0 ? viewWidth : 1;
  const height = viewHeight > 0 ? viewHeight : width;
  const fitX = Math.log2(1 / (spanX * pad));
  const fitY = Math.log2((height / width) / (spanY * pad));
  let zoom = Math.floor(Math.min(fitX, fitY));
  if (!Number.isFinite(zoom)) zoom = 0;
  const limit = Number.isFinite(maxZoom) ? maxZoom : 8;
  return { z: Math.max(0, Math.min(limit, zoom)), cx, cy };
}

export function occurrenceTileUrl(taxonKey, z, x, y, establishmentMeans = '') {
  const means = establishmentMeans ? String(establishmentMeans) : '';
  if (means) {
    const params = new URLSearchParams({
      srs: 'EPSG:3857',
      taxonKey: String(taxonKey),
      establishmentMeans: means,
      bin: 'hex',
      hexPerTile: '48',
      style: 'classic.poly'
    });
    return `https://api.gbif.org/v2/map/occurrence/adhoc/${z}/${x}/${y}@1x.png?${params}`;
  }
  const params = new URLSearchParams({
    srs: 'EPSG:3857',
    taxonKey: String(taxonKey),
    style: 'classic.point'
  });
  return `https://api.gbif.org/v2/map/occurrence/density/${z}/${x}/${y}@1x.png?${params}`;
}

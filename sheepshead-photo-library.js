// Durable species photos for the sheepshead deck. The bytes live in IndexedDB
// in this browser, keyed by binomial, so a later hand can paint without Wikipedia.

export const PHOTO_DB_NAME = 'sheepshead-photo-library';
export const PHOTO_STORE = 'photos';
export const PHOTO_CAP = 400;
export const PHOTO_EDGE = 640;

const OPEN_TIMEOUT_MS = 2500;
const FETCH_TIMEOUT_MS = 12000;

const live = new Map();
const inflight = new Map();
let dbPromise = null;
let writeQueue = Promise.resolve();

export function normalizeBinomial(name) {
  return String(name == null ? '' : name).trim().replace(/\s+/g, ' ');
}

// Wikimedia only renders thumbs on these widths. 640 is rejected, so the
// nearest larger step is 960. Smaller steps are fallbacks when the file is tiny.
const THUMB_STEPS = [330, 500, 960, 1280, 1920];

function wikimediaUpload(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch (_) {
    return null;
  }
  if (!/^(upload|thumb)\.wikimedia\.org$/i.test(parsed.hostname)) return null;
  parsed.protocol = 'https:';
  parsed.hostname = 'upload.wikimedia.org';
  parsed.search = '';
  parsed.hash = '';
  return parsed;
}

function thumbWidth(pathname) {
  const last = String(pathname || '').split('/').pop() || '';
  const match = last.match(/^(\d+)px-/);
  return match ? Number(match[1]) : 0;
}

function withThumbSize(parsed, size) {
  const next = new URL(parsed);
  const parts = next.pathname.split('/');
  if (next.pathname.includes('/thumb/')) {
    const last = parts[parts.length - 1] || '';
    const match = last.match(/^(\d+)px-(.+)$/);
    if (!match) return '';
    if (size) parts[parts.length - 1] = `${size}px-${match[2]}`;
    next.pathname = parts.join('/');
    return next.toString();
  }
  const hash = next.pathname.match(/\/wikipedia\/commons\/([0-9a-f])\/([0-9a-f]{2})\/([^/]+)$/i);
  if (!hash || !size) return next.toString();
  next.pathname = `/wikipedia/commons/thumb/${hash[1]}/${hash[2]}/${hash[3]}/${size}px-${hash[3]}`;
  return next.toString();
}

export function thumbUrlsForEdge(url, edge = PHOTO_EDGE) {
  if (typeof url !== 'string' || !url) return [];
  const parsed = wikimediaUpload(url);
  if (!parsed) return [url];
  const current = thumbWidth(parsed.pathname);
  const target = Number(edge);
  const goal = THUMB_STEPS.find((size) => size >= target) || THUMB_STEPS[THUMB_STEPS.length - 1];
  const urls = [];
  const pushSize = (size) => {
    const next = withThumbSize(parsed, size);
    if (next && !urls.includes(next)) urls.push(next);
  };
  if (!(current >= goal)) pushSize(goal);
  const smaller = [...THUMB_STEPS].reverse().find((size) => size < goal && (!current || size > current));
  if (smaller) pushSize(smaller);
  pushSize(current);
  return urls.length ? urls : [url];
}

export function thumbUrlForEdge(url, edge = PHOTO_EDGE) {
  const urls = thumbUrlsForEdge(url, edge);
  return urls[0] || '';
}

export function isBetterPhoto(existing, incoming) {
  const width = Number(incoming && incoming.width);
  const height = Number(incoming && incoming.height);
  if (!(width > 1) || !(height > 1)) return false;
  if (!existing || !existing.blob) return true;
  const previous = Math.max(Number(existing.width) || 0, Number(existing.height) || 0);
  const next = Math.max(width, height);
  return next > previous;
}

export function binomialsToEvict(records, cap = PHOTO_CAP, keep = '') {
  if (!Array.isArray(records)) return [];
  const limit = Number(cap);
  if (!Number.isFinite(limit) || limit < 0) return [];
  const ranked = [];
  records.forEach((row, index) => {
    const binomial = normalizeBinomial(row && row.binomial);
    if (!binomial) return;
    const savedAt = Number(row && row.savedAt);
    ranked.push({
      binomial,
      savedAt: Number.isFinite(savedAt) ? savedAt : 0,
      index
    });
  });
  if (ranked.length <= limit) return [];
  ranked.sort((a, b) => a.savedAt - b.savedAt || a.index - b.index);
  const victims = [];
  let extra = ranked.length - limit;
  const keepName = normalizeBinomial(keep);
  for (const row of ranked) {
    if (extra <= 0) break;
    if (keepName && row.binomial === keepName) continue;
    victims.push(row.binomial);
    extra -= 1;
  }
  return victims;
}

function objectUrlFor(binomial, blob, savedAt, width, height) {
  const edge = Math.max(Number(width) || 0, Number(height) || 0);
  const current = live.get(binomial);
  if (current && current.savedAt === savedAt) return current.url;
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return '';
  const url = URL.createObjectURL(blob);
  live.set(binomial, { url, savedAt, edge });
  return url;
}

function enqueueWrite(task) {
  const run = writeQueue.then(task, task);
  writeQueue = run.then(() => {}, () => {});
  return run;
}

function finishOpen(settle, db) {
  if (!db) dbPromise = null;
  settle(db || null);
}

function ensureDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        finishOpen(resolve, null);
        return;
      }
      const request = indexedDB.open(PHOTO_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        const store = db.objectStoreNames.contains(PHOTO_STORE)
          ? request.transaction.objectStore(PHOTO_STORE)
          : db.createObjectStore(PHOTO_STORE, { keyPath: 'binomial' });
        if (!store.indexNames.contains('binomial')) {
          store.createIndex('binomial', 'binomial', { unique: true });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          try { db.close(); } catch (_) { /* the next open recreates the connection */ }
        };
        finishOpen(resolve, db);
      };
      request.onerror = () => finishOpen(resolve, null);
    } catch (_) {
      finishOpen(resolve, null);
    }
  });
  return dbPromise;
}

function openDatabase() {
  const opening = ensureDb();
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), OPEN_TIMEOUT_MS);
    opening.then((db) => {
      clearTimeout(timer);
      resolve(db || null);
    }, () => {
      clearTimeout(timer);
      resolve(null);
    });
  });
}

function fetchSignal() {
  try {
    return AbortSignal.timeout(FETCH_TIMEOUT_MS);
  } catch (_) {
    return undefined;
  }
}

async function fetchImageBlob(url) {
  const signal = fetchSignal();
  const res = await fetch(url, {
    mode: 'cors',
    credentials: 'omit',
    signal
  });
  if (!res.ok || res.type === 'opaque') return null;
  const header = res.headers.get('content-type') || '';
  const contentType = header.split(';')[0].trim().toLowerCase();
  if (contentType && !contentType.startsWith('image/')) return null;
  const blob = await res.blob();
  if (!blob || blob.size < 32) return null;
  const type = contentType || blob.type || 'image/jpeg';
  if (type && !String(type).startsWith('image/')) return null;
  const typed = blob.type === type ? blob : new Blob([blob], { type });
  return { blob: typed, contentType: type };
}

async function measureBlob(blob) {
  if (!blob || typeof createImageBitmap !== 'function') return null;
  try {
    const bitmap = await createImageBitmap(blob);
    const width = bitmap.width;
    const height = bitmap.height;
    if (typeof bitmap.close === 'function') bitmap.close();
    if (!(width > 1) || !(height > 1)) return null;
    return { width, height };
  } catch (_) {
    return null;
  }
}

async function loadCandidate(url) {
  try {
    const fetched = await fetchImageBlob(url);
    if (!fetched) return null;
    const measured = await measureBlob(fetched.blob);
    if (!measured) return null;
    return {
      blob: fetched.blob,
      contentType: fetched.contentType,
      width: measured.width,
      height: measured.height,
      sourceUrl: url
    };
  } catch (_) {
    return null;
  }
}

async function preparePhoto(binomial, remoteUrl) {
  const candidates = thumbUrlsForEdge(remoteUrl, PHOTO_EDGE);
  for (const candidate of candidates) {
    const photo = await loadCandidate(candidate);
    if (photo) return { binomial, ...photo };
  }
  return null;
}

function readRecord(db, binomial) {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PHOTO_STORE, 'readonly');
      const index = tx.objectStore(PHOTO_STORE).index('binomial');
      const request = index.get(binomial);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

function commitPhoto(photo) {
  return new Promise((resolve) => {
    openDatabase().then((db) => {
      if (!db) {
        resolve('');
        return;
      }
      let url = '';
      try {
        const tx = db.transaction(PHOTO_STORE, 'readwrite');
        const store = tx.objectStore(PHOTO_STORE);
        const index = store.index('binomial');
        const getReq = index.get(photo.binomial);
        getReq.onerror = () => {};
        getReq.onsuccess = () => {
          const existing = getReq.result || null;
          if (!isBetterPhoto(existing, photo)) {
            if (existing && existing.blob && existing.width > 1 && existing.height > 1) {
              url = objectUrlFor(existing.binomial, existing.blob, existing.savedAt, existing.width, existing.height);
            }
            return;
          }
          const savedAt = Date.now();
          const record = {
            binomial: photo.binomial,
            blob: photo.blob,
            contentType: photo.contentType,
            width: photo.width,
            height: photo.height,
            sourceUrl: photo.sourceUrl,
            savedAt
          };
          store.put(record);
          url = objectUrlFor(record.binomial, record.blob, savedAt, record.width, record.height);
          const allReq = store.getAll();
          allReq.onerror = () => {};
          allReq.onsuccess = () => {
            const doomed = binomialsToEvict(allReq.result || [], PHOTO_CAP, record.binomial);
            for (const name of doomed) store.delete(name);
          };
        };
        tx.oncomplete = () => resolve(url);
        tx.onerror = () => resolve(url);
        tx.onabort = () => resolve('');
      } catch (_) {
        resolve('');
      }
    }, () => resolve(''));
  });
}

export async function urlsFor(names) {
  const list = Array.isArray(names) ? names : [];
  if (!list.length) return {};
  try {
    const db = await openDatabase();
    if (!db) return {};
    const out = {};
    await Promise.all(list.map(async (raw) => {
      const key = normalizeBinomial(raw);
      if (!key) return;
      const row = await readRecord(db, key);
      if (!row || !row.blob || !(row.width > 1) || !(row.height > 1)) return;
      const url = objectUrlFor(key, row.blob, row.savedAt, row.width, row.height);
      if (url) out[raw] = url;
    }));
    return out;
  } catch (_) {
    return {};
  }
}

export function remember(name, remoteUrl) {
  const key = normalizeBinomial(name);
  if (!key || typeof remoteUrl !== 'string' || !remoteUrl || remoteUrl.startsWith('blob:')) {
    return Promise.resolve('');
  }
  const cached = live.get(key);
  if (cached && cached.edge >= PHOTO_EDGE) return Promise.resolve(cached.url);
  const pending = inflight.get(key);
  if (pending) return pending;
  const job = preparePhoto(key, remoteUrl)
    .then((photo) => (photo ? enqueueWrite(() => commitPhoto(photo)) : ''))
    .catch(() => '')
    .finally(() => {
      if (inflight.get(key) === job) inflight.delete(key);
    });
  inflight.set(key, job);
  return job;
}

export async function retainPhoto(name, remoteUrl) {
  try {
    const local = await remember(name, remoteUrl);
    return local || '';
  } catch (_) {
    return '';
  }
}

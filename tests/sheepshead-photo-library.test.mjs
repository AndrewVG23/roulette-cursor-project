import test from 'node:test';
import assert from 'node:assert/strict';
import {
  binomialsToEvict,
  isBetterPhoto,
  normalizeBinomial,
  thumbUrlForEdge,
  thumbUrlsForEdge
} from '../sheepshead-photo-library.js';

test('binomial keys collapse surrounding and repeated spaces', () => {
  assert.equal(normalizeBinomial('  Canis   lupus '), 'Canis lupus');
  assert.equal(normalizeBinomial('Canis lupus'), 'Canis lupus');
  assert.equal(normalizeBinomial(''), '');
  assert.equal(normalizeBinomial(null), '');
});

test('eviction keeps the newest species and only runs past the cap', () => {
  const records = [
    { binomial: 'Canis lupus', savedAt: 30 },
    { binomial: 'Panthera leo', savedAt: 10 },
    { binomial: 'Vulpes vulpes', savedAt: 20 }
  ];
  assert.deepEqual(binomialsToEvict(records, 3), []);
  assert.deepEqual(binomialsToEvict(records, 2), ['Panthera leo']);
  assert.deepEqual(binomialsToEvict(records, 1), ['Panthera leo', 'Vulpes vulpes']);
  assert.deepEqual(
    binomialsToEvict(records, 1, 'Panthera leo'),
    ['Vulpes vulpes', 'Canis lupus']
  );
});

test('a tied save time evicts the earlier record first', () => {
  const records = [
    { binomial: 'A a', savedAt: 5 },
    { binomial: 'B b', savedAt: 5 },
    { binomial: 'C c', savedAt: 5 }
  ];
  assert.deepEqual(binomialsToEvict(records, 1), ['A a', 'B b']);
});

test('wikimedia thumbs are asked for near 640 on the long edge', () => {
  const small = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Canis_lupus.jpg/330px-Canis_lupus.jpg?utm_source=en.wikipedia.org';
  const sharp = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Canis_lupus.jpg/960px-Canis_lupus.jpg';
  assert.equal(thumbUrlForEdge(small), sharp);
  assert.deepEqual(thumbUrlsForEdge(small), [
    sharp,
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Canis_lupus.jpg/500px-Canis_lupus.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Canis_lupus.jpg/330px-Canis_lupus.jpg'
  ]);
  const large = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Canis_lupus.jpg/1280px-Canis_lupus.jpg';
  assert.equal(thumbUrlForEdge(large), large);
  assert.equal(
    thumbUrlForEdge('https://upload.wikimedia.org/wikipedia/commons/a/ab/Canis_lupus.jpg'),
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Canis_lupus.jpg/960px-Canis_lupus.jpg'
  );
  assert.equal(thumbUrlForEdge('https://example.com/canis.jpg'), 'https://example.com/canis.jpg');
});

test('a larger successful photo replaces a smaller stored one', () => {
  const stored = { blob: new Uint8Array(8), width: 320, height: 240 };
  assert.equal(isBetterPhoto(null, { width: 640, height: 480 }), true);
  assert.equal(isBetterPhoto(stored, { width: 640, height: 360 }), true);
  assert.equal(isBetterPhoto(stored, { width: 320, height: 240 }), false);
  assert.equal(isBetterPhoto(stored, { width: 1, height: 1 }), false);
  assert.equal(isBetterPhoto(stored, { width: 0, height: 400 }), false);
});

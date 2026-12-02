import test from 'node:test';
import assert from 'node:assert/strict';
import { LIFE, assignDeck } from '../sheepshead-life.js';

const CODES = ['7', '8', '9', '10', 'K', 'A', 'J', 'Q'].flatMap((rank) => (
  ['C', 'S', 'H', 'D'].map((suit) => rank + suit)
));

test('each class of life fills a 32-card deck with its own species', () => {
  assert.equal(LIFE.length, 6);
  for (const life of LIFE) {
    assert.equal(life.species.length, 32, life.name);
    assert.equal(new Set(life.species).size, 32, life.name);
    for (const name of life.species) {
      assert.match(name, /^[A-Z][a-z]+ [a-z]+$/);
    }
    const deck = assignDeck(life, CODES, () => 0.5);
    assert.deepEqual(Object.keys(deck.assign).sort(), CODES.slice().sort());
    assert.equal(new Set(Object.values(deck.assign)).size, 32);
  }
});

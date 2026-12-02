import test from 'node:test';
import assert from 'node:assert/strict';
import { assignDeck, pickOffsets } from '../sheepshead-life.js';

const CODES = ['7', '8', '9', '10', 'K', 'A', 'J', 'Q'].flatMap((rank) => (
  ['C', 'S', 'H', 'D'].map((suit) => rank + suit)
));

test('a chosen order fills every card with a species from that order', () => {
  const species = Array.from({ length: 32 }, (_, index) => `Genus${String.fromCharCode(97 + (index % 26))} species${index}`);
  const deck = assignDeck({ key: 732, name: 'Carnivora', species }, CODES, () => 0.25);
  assert.equal(deck.orderName, 'Carnivora');
  assert.equal(deck.orderKey, 732);
  assert.match(deck.color, /^hsl\(/);
  assert.deepEqual(Object.keys(deck.assign).sort(), CODES.slice().sort());
  assert.equal(new Set(Object.values(deck.assign)).size, 32);
  for (const name of Object.values(deck.assign)) assert.ok(species.includes(name));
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

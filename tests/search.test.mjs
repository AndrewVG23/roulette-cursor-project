import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { study } from '../scripts/sheepshead-odds.mjs';

const read = (name) => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
const pages = (await readdir(new URL('..', import.meta.url))).filter((name) => name.endsWith('.html') && !['404.html', 'stats.html'].includes(name));
const path = (name) => (name === 'index.html' ? '/' : `/${name.replace('.html', '')}`);

test('every page has its own title, description and address, and is in the sitemap', async () => {
  const sitemap = await read('sitemap.xml');
  const titles = new Set();
  const abouts = new Set();
  for (const name of pages) {
    const html = await read(name);
    const url = `https://cashforcopper.us${path(name)}`;
    titles.add(html.match(/<title>([^<]+)</)[1]);
    abouts.add(html.match(/<meta name="description" content="([^"]+)"/)[1]);
    assert.ok(html.includes(`<link rel="canonical" href="${url}"`), name);
    assert.ok(sitemap.includes(`<loc>${url}</loc>`), name);
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(json);
  }
  assert.equal(titles.size, pages.length);
  assert.equal(abouts.size, pages.length);
});

test('links between pages go somewhere', async () => {
  for (const name of pages) {
    for (const [, link] of (await read(name)).matchAll(/<a [^>]*href="(\/[a-z][a-z-]*)"/g)) {
      await access(new URL(`..${link}.html`, import.meta.url));
    }
  }
});

test('the picking odds on the rules page still match the game', async () => {
  const html = await read('sheepshead-rules.html');
  const { byTrump } = study(40000, 7);
  for (const n of [2, 3, 4]) {
    const shown = Number(html.match(new RegExp(`<th scope="row">${n}</th><td>[\\d.]+%</td><td>(\\d+)%`))[1]);
    assert.ok(Math.abs(100 * byTrump[n].wins / byTrump[n].hands - shown) < 2.5, `${n} trump`);
  }
});

test('the privacy page has a real address to write to, and the sign-up form links to it', async () => {
  const html = await read('privacy.html');
  assert.match(html, /href="mailto:[^"@\s]+@[^"@\s]+\.[a-z]+"/);
  assert.ok(!html.includes('CONTACT_EMAIL'));
  assert.ok((await read('wallet.js')).includes('href="/privacy"'));
});

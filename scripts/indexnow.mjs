// Tells Bing, and the other search engines that share IndexNow, that pages changed.
// Run after a deploy: npm run announce. Google does not use IndexNow; it reads sitemap.xml.

import { readFile } from 'node:fs/promises';

const host = 'cashforcopper.us';
const key = '7c1f4a9be2d84d0f9a63c4c0e5b1d276'; // public on purpose: the same text is served at /7c1f4a9be2d84d0f9a63c4c0e5b1d276.txt
const sitemap = await readFile(new URL('../sitemap.xml', import.meta.url), 'utf8');
const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
const response = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host, key, keyLocation: `https://${host}/${key}.txt`, urlList })
});
console.log(`${urlList.length} pages sent, answer ${response.status} ${response.statusText}`);
if (!response.ok) process.exit(1);

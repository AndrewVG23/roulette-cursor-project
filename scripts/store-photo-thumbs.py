# Save a small WebP for each picture already named in a photo deck.
# Same remote picture is stored once. Deck files then point at the local file.

import hashlib
import io
import json
import os
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DECKS = ROOT / 'sheepshead-decks'
IMAGES = ROOT / 'sheepshead-img'
EDGE = 200
QUALITY = 48
WORKERS = 3
UA = 'SheepsheadDeckBuilder/1.0 (https://cashforcopper.us/sheepshead)'


def public_path(url):
    digest = hashlib.sha256(url.split('?', 1)[0].encode()).hexdigest()[:16]
    folder = digest[:2]
    return IMAGES / folder / f'{digest}.webp', f'/sheepshead-img/{folder}/{digest}.webp'


def shrink(url):
    path, public = public_path(url)
    if path.exists() and path.stat().st_size > 80:
        return public
    raw = None
    for attempt in range(6):
        try:
            req = Request(url, headers={'User-Agent': UA, 'Accept': 'image/jpeg,image/png,image/webp,*/*'})
            with urlopen(req, timeout=20) as res:
                raw = res.read()
            break
        except HTTPError as err:
            if err.code not in (429, 500, 502, 503, 504) or attempt == 5:
                raise
            time.sleep(int(err.headers.get('retry-after') or (1 + attempt) * 2))
        except Exception:
            if attempt == 5:
                raise
            time.sleep((1 + attempt) * 2)
    image = Image.open(io.BytesIO(raw))
    image.thumbnail((EDGE, EDGE))
    if image.mode not in ('RGB', 'L'):
        image = image.convert('RGB')
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix('.part')
    image.save(tmp, 'WEBP', quality=QUALITY, method=4)
    os.replace(tmp, path)
    return public


def main():
    decks = sorted(DECKS.glob('*.json'))
    urls = []
    seen = set()
    for deck in decks:
        for row in json.loads(deck.read_text()):
            if len(row) < 2 or not isinstance(row[1], str):
                continue
            if not row[1].startswith('http'):
                continue
            if row[1] in seen:
                continue
            seen.add(row[1])
            urls.append(row[1])
    stored = {}
    failed = 0
    reasons = {}
    done = 0
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        futures = {pool.submit(shrink, url): url for url in urls}
        for future in as_completed(futures):
            url = futures[future]
            done += 1
            try:
                stored[url] = future.result()
            except Exception as err:
                failed += 1
                key = type(err).__name__
                reasons[key] = reasons.get(key, 0) + 1
                if reasons[key] <= 3:
                    print(f'fail {key}: {err}', flush=True)
            if done % 200 == 0 or done == len(urls):
                print(f'{done}/{len(urls)} stored {len(stored)} failed {failed}', flush=True)
    rewritten = 0
    for deck in decks:
        rows = json.loads(deck.read_text())
        changed = False
        for row in rows:
            if len(row) < 2 or row[1] not in stored:
                continue
            row[1] = stored[row[1]]
            changed = True
        if changed:
            deck.write_text(json.dumps(rows, separators=(',', ':')))
            rewritten += 1
    total = sum(path.stat().st_size for path in IMAGES.rglob('*.webp'))
    print(f'rewrote {rewritten} decks, {total / 1_000_000:.1f} MB of webp, reasons {reasons}', flush=True)


if __name__ == '__main__':
    main()

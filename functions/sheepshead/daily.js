// /sheepshead/daily is the sheepshead page with its own title and link preview.
// Fetch /sheepshead, not /sheepshead.html: the html path 308s to the pretty URL.

const TITLE = 'Daily Sheepshead: Same Cards for Everyone, Beat the Computer';
const ABOUT = 'One sheepshead hand a day. Everyone gets the same cards. Can you score more than the computer did? Free, no download.';

export function dailyPage(html) {
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${TITLE} | Cash 4 Copper</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${ABOUT}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${TITLE}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${ABOUT}`)
    .replace(/(<link rel="canonical" href="|<meta property="og:url" content=")https:\/\/cashforcopper\.us\/sheepshead"/g, '$1https://cashforcopper.us/sheepshead/daily"');
}

export async function onRequest(context) {
  if (!context.env || !context.env.ASSETS) return new Response('Not found', { status: 404 });
  const url = new URL(context.request.url);
  url.pathname = '/sheepshead';
  const asset = await context.env.ASSETS.fetch(new Request(url.toString(), { method: 'GET' }));
  return new Response(dailyPage(await asset.text()), {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin'
    }
  });
}

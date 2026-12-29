// C4C_STATS_KEY=... npm run players: how many people play each day, and how many new ones return.
// The same numbers, with games and sources, are at /stats.
const site = process.argv[2] || 'https://cashforcopper.us';
const response = await fetch(`${site}/api/stats`, { headers: { 'x-c4c-stats-key': process.env.C4C_STATS_KEY || '' } });
if (response.status === 401) throw new Error('Set C4C_STATS_KEY to the key for the stats page.');
if (!response.ok) throw new Error(`${site} answered ${response.status}`);
const { days = [] } = await response.json();
const today = Date.now();
const rows = days.map((row) => {
  // A day is settled once its new players have had the full week to return.
  const settled = today - Date.parse(`${row.day}T00:00:00Z`) > 9 * 86400000;
  const rate = row.fresh ? `${Math.round((100 * row.back) / row.fresh)}%` : '-';
  return { Day: row.day, Players: row.players, New: row.fresh, 'Back within a week': row.back, Rate: settled ? rate : `${rate} so far`, 'Daily deal': row.daily || 0, 'Beat it': row.beat || 0, Shared: row.shared || 0 };
});
if (rows.length) console.table(rows);
else console.log('No players counted yet.');
const done = days.filter((row) => today - Date.parse(`${row.day}T00:00:00Z`) > 9 * 86400000);
const fresh = done.reduce((sum, row) => sum + row.fresh, 0);
const back = done.reduce((sum, row) => sum + row.back, 0);
if (fresh) console.log(`Of ${fresh} new players whose week is up, ${back} came back (${Math.round((100 * back) / fresh)}%).`);

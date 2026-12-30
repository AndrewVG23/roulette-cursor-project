// The daily deal: one hand a day, the same cards for everyone. You always pick.
// The score to beat is what the Hard computer makes with the same cards.
// The page passes in the rules engine so there is only one copy of it loaded.

export const FIRST_DAY = '2026-12-27';
export const SAVE_KEY = 'sheepshead-daily';
const LAST_OLD_DAY = '2026-12-29';
const DAY_MS = 86400000;

// seed.score, one per day. Each deal was checked: the computer wins it, a better
// score exists, and random play rarely finds one. If the Hard computer's play
// changes, the scores here change too and tests/sheepshead-daily.test.mjs fails.
const DEALS = `
21.62 74.76 75.62 91.76 a1.78 dd.78 8f30.64 f7.72 103.84 113.76 8f7c.69 13b.66 13e.79 157.74 8fd5.63 1cd.84
1da.70 8ff4.62 9003.64 2b3.64 2be.79 319.73 3d7.68 900d.70 404.78 9017.61 40b.85 9056.73 9099.64 482.82 90e5.63
4bc.85 911e.67 543.84 579.74 5e0.73 9134.63 914b.68 9178.64 708.85 780.72 9179.64 9231.78 9252.85 82f.74 87a.77
9259.77 928c.81 9296.85 92bd.76 92bf.65 957.62 98f.65 9300.66 9c1.71 9408.83 a6f.77 945c.67 ab7.63 94f8.77
c05.85 9579.69 95ca.82 c8a.63 c95.66 cd2.63 cd5.61 95de.71 9689.75 96f0.74 9729.71 e2c.67 f0b.67 9757.85 f5a.76
f73.75 f84.75 9778.72 9784.68 97b3.79 fb5.78 1024.83 103a.80 1086.81 97c4.67 10b1.72 10e0.82 97d7.83 119f.68
1211.63 1222.77 97e6.74 12ac.83 12ea.82 130c.82 132e.75 97fb.81 980f.83 13d4.65 983a.85 13e3.85 9871.63 140a.85
1412.63 1416.69 14c2.74 151a.80 989e.63 156f.66 159d.74 98bf.70 990d.84 164a.71 1660.70 166f.68 16a7.76 16b7.72
1779.64 1807.80 180c.66 1815.66 9923.61 99a7.75 190a.85 99b3.80 195b.62 9a03.78 1996.61 19c9.63 9a07.64 1a1d.77
9a13.61 9a74.72 9aa8.61 9ad5.61 1b48.81 1bb2.76 1bd5.67 1be1.83 1c26.76 1c39.77 1c89.84 1cda.63 1d45.68 1d5c.73
1d65.66 9ad9.71 1e10.68 1e23.65 9ae5.66 9af1.69 9b97.82 1ea6.74 1ece.85 1f1a.64 9c3c.70 1f8e.82 9c7f.73 9d5d.64
20ba.61 9d66.72 212f.84 2161.62 218e.72 21a8.83 21c0.76 9d7d.84 2248.63 9da0.77 9dad.65 231e.80 235e.82 9db4.85
23cd.75 23d0.79 23d7.64 23dc.69 23e4.64 23e8.65 2495.70 24bf.63 24f9.77 253f.83 25a3.85 25c1.66 9dda.66 2606.78
9df2.73 2630.70 9e0f.61 9e1f.65 9e52.64 2716.66 9ea2.83 2792.70 27ec.72 27fb.85 2825.70 28f0.69 2924.72 2936.66
2984.80 9ecd.81 29bf.61 29d2.74 9ed7.73 29ff.81 9ef9.68 9f06.66 9f08.76 9f15.77 9fed.85 2cb0.65 9ff6.79 9ffc.66
2eb8.61 2eb9.68 2ef6.84 a027.64 2f18.77 a03d.67 a08b.65 305e.64 3076.76 a0fe.70 a127.80 30bc.73 3107.82 a187.68
3141.84 a1af.74 3154.76 315b.64 3184.74 3197.67 319e.64 3205.77 a1d4.76 322b.81 3266.70 a1dd.68 a22c.68 32e7.64
32ff.71 a320.69 3352.71 33cd.82 33f9.61 a34f.84 34d0.85 3513.76 a39a.64 35b3.75 a3b1.63 a3cc.79 3657.73 36c9.74
36d9.70 36ee.68 a3e7.64 a400.64 a460.67 a4d4.71 a4eb.76 3895.73 a4f1.78 390b.62 392c.77 39b2.74 39b8.69 39dc.71
39f4.62 a51e.84 3a54.84 a532.68 3a98.79 a53d.71 3ae9.84 3af7.79 3aff.75 a58f.85 a68b.83 a6fc.68 a73e.85 3bd9.74
a77a.72 3beb.72 a813.73 a8bb.65 3c84.77 3cbb.62 3cca.73 a8e3.78 a921.79 3d35.84 a924.76 3d6d.71 3d84.71 a963.67
a9a2.67 3e09.80 a9b2.74 3ea0.70 3ec7.63 a9b5.79 3f63.78 4040.72 405b.85 a9ba.79 40db.65 40fc.71 4104.69 a9c1.67
4167.73 aa1e.79 41d8.68 aa4b.62 422d.65 4248.71 aa5b.71 aa65.62 4373.81 43dd.69 43fd.65 aa76.72 4490.64 44a4.73
44d6.74 44d9.68 ab1a.85 ab40.70 abf4.73 4540.76 4585.68 45f2.63 ac4f.62 ac95.85 4652.80 aca3.76 ad0d.65 ad4e.82
ad73.82 4740.71 adda.71 479f.81 ade3.65 47f4.61 480d.75 485a.69 4867.84 4873.68 490e.82 494a.67 ae3b.61 ae48.80
4a4c.74 ae7b.77 aea5.84 4a7e.75 4a87.82 4a98.61 4ab2.65 4abc.75 4af5.61 4b2a.81 4b41.65 4b78.75 4b88.78 af18.80
4be3.66 af1c.76 4c7c.79 af32.66 4ca4.75 4cb9.62 4cf7.79 4cf9.64 af48.79 4dd9.63 af64.79 4de9.83 4e05.79 afaa.69
4e4f.62 4e68.73 4f02.84 4f89.84 afce.85 4ffb.77 5007.74 afe4.70 506e.84 b050.71 50da.74 b08f.65 512a.68 b098.75
b0a1.81 b0fe.77 b116.80 522e.79 5232.62 52a4.84 b123.71 b164.68 53b8.65 b18a.83 53d8.73 b196.80 5401.64 b1b2.75
54cb.67 54ec.65 550d.85 553b.67 b1da.62 b266.66 55b8.75 5619.73 b284.62 569a.82 56aa.74 b2a8.82 b2e8.72 56f0.64
576c.71 577b.74 580b.74 b2f8.72 5818.85 584f.67 5866.78 5889.64 58e4.61 599e.80 59e7.62 59fd.63 5a41.69 5a89.84
b34f.82 b35b.76 5bbb.74 b3b0.63 5c37.78 5c7d.67 5ccf.79 b407.63 b41f.73 b427.65 5d40.82 5d66.70 5dc2.65 5dd0.70
5e37.76 5e38.77 5e9d.72 b429.80 b492.63 5eb5.75 5ecb.75 b4ca.63 5ee4.62 b4cc.72 5f56.71 5f61.79 b4e2.80 5fba.77
5ffa.74 6005.71 60a4.76 60a8.70 60a9.61 b50b.64 6130.61 613f.71 b50e.61 b529.76 61cc.70 620c.75 6211.77 623e.62
b554.70 627e.72 6295.82 6296.74 b563.70 62ca.74 62df.81 62e7.75 631c.67 6335.80 6385.78 63be.80 6429.63 6491.66
649d.71 64d3.62 64df.75 6525.68 b599.76 65b8.69 65b9.70 65d0.68 b5d1.70 664a.84 664b.70 6748.74 6773.82 b5e2.67
b602.84 687b.61 b63a.84 b641.70 691f.73 6962.81 6989.67 69d6.67 b651.84 b66f.74 6a4a.73 b6a9.84 6a7e.71 6a81.73
b6bc.85 6aa4.66 6aab.77 b6e2.62 6af6.76 b6ea.84 b73a.64 6b95.77 b743.85 6bdb.84 b769.66 b7b0.79 6c6c.79 6c97.64
b7cd.63 6cdb.72 6cf2.61 b7ea.85 6d30.70 6d5b.64 b858.68 6d62.82 6d85.81 6d93.76 b90f.68 6dfe.78 b971.85 b9ab.75
6f27.61 b9b4.68 b9d3.62 6f76.68 ba1a.65 ba40.74 bb0a.77 70b9.62 70bc.80 70e0.82 bb26.74 bb4a.67 720c.63 7297.67
bb50.82 bb77.70 7303.79 bbef.83 7355.83 bc9e.83 73e3.64 74b0.74 74cc.63 74f1.85 74f6.66 752d.78 759f.62 75a1.83
75c6.66 bcdc.83 75e2.78 bd07.61 bd4e.81 769a.69 76ab.81 76b1.85 76cf.76 76d9.80 76f6.66 bd52.74 7721.73 7749.76
bd7e.74 77c0.69 bda7.81 77d0.71 782f.84 bde9.75 7853.85 7888.65 be0f.84 788c.77 be47.64 78b9.70 78bf.75 be4d.66
78ee.69 790a.68 790c.78 be57.79 7922.79 7968.74 be5a.61 798b.81 be64.72 79ff.67 be6f.80 7a53.74 be87.78 7a87.68
bed3.67 7aae.73 bf27.63 7afe.73 c011.61 c0a1.77 7b8a.70 c0c7.75 c0eb.61 7c10.70 7c96.79 c108.77 7d3f.75 c114.68
7d73.69 c120.65 c170.70 7df0.68 c1a4.82 c224.76 c239.69 c26c.72 c294.68 7f2a.76 7f58.67 7f8c.69 c2a1.65 7fb3.70
c2a5.84 801d.82 804d.68 c2be.69 807f.66 c2e9.77 80e8.77 8116.68 c307.74 814d.82 817a.71 c315.75 c320.78 c333.77
826a.66 8291.66 82a0.72 832c.69 8342.72 834e.81 83a9.84 83bd.76 83c2.68 c338.69 8428.62 8433.85 8449.63 845f.72
847b.78 84df.69 c34b.64 c384.68 c39f.76 c4c4.79 86a1.73 c4cd.62 86ff.69 c535.85 c54f.68 c56c.62 885b.61 8875.66
c58e.64 c596.80 88fd.66 c5e6.67 c607.79 894c.63 895d.72 8997.84 89ad.67 89b4.85 89d2.66 89f3.68 8a52.74 c65d.73
8ad5.81 8ad9.82 c675.66 8b3b.72 8b57.80 c693.83 c6ea.72 8bc5.70 8c05.77 8c0b.70 c6f3.64 8c3c.65 c73b.66 c76f.81
8d1e.62 c775.63 8d6f.70 8d83.66 c78d.75 8de2.80 8e45.75 c7fc.62 8e7b.73 c826.82 8f0b.78
`.trim().split(/\s+/).map((entry) => {
  const [seed, score] = entry.split('.');
  return { seed: parseInt(seed, 16), score: Number(score) };
});

export const DEAL_COUNT = DEALS.length;

function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The computers got better at teamwork on December 30, 2026. Days before that keep
// the play in sheepshead-20261229.js, so everyone on a board faced the same table.
export function usesOldPlay(day) {
  return day <= LAST_OLD_DAY;
}

// The player's own calendar day, so the new deal arrives at their midnight.
export function localDay(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-');
}

export function dayGap(from, to) {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

export function dealNumber(day) {
  return Math.max(1, dayGap(FIRST_DAY, day) + 1);
}

export function dailyDeal(S, day) {
  const number = dealNumber(day);
  const { seed, score } = DEALS[(number - 1) % DEALS.length];
  const dealer = seed % 5;
  const { hands, blind } = S.deal(dealer, seeded(seed));
  return { number, day, dealer, hands, blind, score };
}

export function openSave(saved, day) {
  const old = saved && typeof saved === 'object' ? saved : {};
  if (old.day === day && Array.isArray(old.moves)) return old;
  return { day, moves: [], points: null, tricks: [], last: old.last || '', streak: Number(old.streak) || 0, name: String(old.name || '') };
}

export function finishSave(save, points, tricks) {
  if (save.points != null) return save;
  const streak = save.last && dayGap(save.last, save.day) === 1 ? save.streak + 1 : 1;
  return { ...save, points, tricks, streak, last: save.day };
}

// Plays a finished hand again from its saved moves: the two cards set aside, the
// call, then six cards. The board uses this, so a score cannot be made up.
// Returns null if any move is missing or against the rules.
export function replayDeal(S, deal, moves) {
  if (!Array.isArray(moves) || moves.length !== 8) return null;
  const [bury, call, ...plays] = moves;
  const hands = deal.hands.map((hand) => hand.slice());
  hands[0] = hands[0].concat(deal.blind);
  if (!Array.isArray(bury) || bury.length !== 2 || bury[0] === bury[1]) return null;
  const buried = hands[0].filter((card) => bury.includes(S.cardCode(card)));
  if (buried.length !== 2) return null;
  hands[0] = hands[0].filter((card) => !buried.includes(card));
  const named = call && typeof call === 'object' ? S.legalCall(hands[0], buried, call.alone === true, call.ace) : null;
  if (!named) return null;
  const holdsCalled = (card) => card.rank === 'A' && card.suit === named.ace;
  const holder = named.alone ? 0 : hands.findIndex((hand) => hand.some(holdsCalled));
  const winners = [];
  let seat = (deal.dealer + 1) % 5;
  let partner = null;
  let points = S.handPoints(buried);
  for (let n = 0; n < 6; n += 1) {
    const trick = [];
    for (let i = 0; i < 5; i += 1) {
      let card;
      if (seat === 0) {
        const legal = S.legalPlays(hands[0], trick[0] && trick[0].card, partner == null ? named.ace : null, named.ace);
        card = legal.find((item) => S.cardCode(item) === plays[n]);
        if (!card) return null;
      } else {
        card = S.choosePlay(hands[seat], trick, { seat, picker: 0, partner, calledAce: named.ace, level: 'hard' });
      }
      hands[seat] = hands[seat].filter((item) => item !== card);
      trick.push({ seat, card });
      seat = (seat + 1) % 5;
    }
    if (!named.alone && trick.some((play) => holdsCalled(play.card))) partner = holder;
    seat = S.trickWinner(trick).seat;
    winners.push(seat);
    if (seat === 0 || seat === holder) points += S.handPoints(trick.map((play) => play.card));
  }
  return { points, tricks: winners.map((who) => who === 0 || who === holder) };
}

export function verdict(points, score) {
  if (points > score) return `You beat the computer by ${points - score}.`;
  if (points === score) return `You tied the computer at ${score}.`;
  return `The computer made ${score} and beat you by ${score - points}.`;
}

export function shareText(number, save, score) {
  const gap = save.points - score;
  const how = gap > 0 ? `beat the computer by ${gap}` : (gap === 0 ? 'tied the computer' : `${-gap} short of the computer`);
  const streak = save.streak > 1 ? `\n${save.streak} days in a row` : '';
  const row = save.tricks.map((won) => (won ? '\u{1F7E9}' : '\u2B1B')).join('');
  return `Daily Sheepshead #${number}\n${save.points} points, ${how}\n${row}${streak}\nhttps://cashforcopper.us/sheepshead/daily?via=daily-share`;
}

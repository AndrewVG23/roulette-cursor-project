// The daily deal: one hand a day, the same cards for everyone. You always pick.
// The score to beat is what the Hard computer makes with the same cards.
// The page passes in the rules engine so there is only one copy of it loaded.

export const FIRST_DAY = '2026-12-27';
export const SAVE_KEY = 'sheepshead-daily';
const DAY_MS = 86400000;

// seed.score, one per day. Each deal was checked: the computer wins it, a better
// score exists, and random play rarely finds one. If the Hard computer's play
// changes, the scores here change too and tests/sheepshead-daily.test.mjs fails.
const DEALS = `
21.62 74.76 75.62 91.76 a1.80 dd.78 e1.85 f7.78 103.84 113.76 122.81 13b.76 13e.79 157.74 19c.77 1cd.84
1da.70 21a.78 290.75 2b3.64 2be.79 319.73 3d7.68 401.82 404.84 407.78 40b.85 40c.82 419.79 482.71 4a7.61
4bc.85 4ff.69 543.84 579.74 5e0.67 61b.71 659.69 68f.85 708.85 780.72 7dc.79 7e2.77 80f.84 82f.74 87a.77
87b.72 884.63 89f.77 8e2.81 92e.83 957.62 98f.65 9a5.61 9c1.78 9f0.64 a6f.77 aac.77 ab7.63 bf2.65 c05.85
c38.62 c7e.68 c8a.63 c95.66 cd2.63 cd5.61 d09.79 d4f.63 e11.82 e1b.67 e2c.78 f0b.75 f0f.68 f5a.76 f73.84
f84.79 f8a.74 f8e.68 fab.67 fb5.78 1024.83 103a.70 1086.81 1089.75 10b1.83 10e0.82 1120.84 119f.68 1211.63
1222.77 128e.85 12ac.83 12ea.82 130c.72 132e.75 1359.69 13c9.84 13d4.65 13d9.66 13e3.85 13e7.76 140a.85
1412.61 1416.69 14c2.74 151a.80 1569.63 156f.66 159d.74 15a3.84 1624.69 164a.73 1660.70 166f.72 16a7.76
16b7.72 1779.62 1807.80 180c.66 1815.66 1844.75 1856.77 190a.85 191e.65 195b.62 1988.72 1996.61 19c9.65
19cf.66 1a1d.73 1a87.74 1ac1.73 1ad1.84 1b2d.70 1b48.81 1bb2.72 1bd5.67 1be1.81 1c26.83 1c39.77 1c89.84
1cda.63 1d45.68 1d5c.73 1d65.66 1dda.69 1e10.68 1e23.65 1e78.82 1e96.61 1ea0.69 1ea6.74 1ece.85 1f1a.64
1f75.64 1f8e.82 1f9f.63 2042.72 20ba.78 2121.65 212f.84 2161.62 218e.72 21a8.83 21c0.76 2242.71 2248.65
2266.63 22b1.85 231e.80 235e.83 23c6.84 23cd.75 23d0.79 23d7.64 23dc.69 23e4.64 23e8.75 2495.70 24bf.63
24f9.77 253f.79 25a3.85 25c1.66 25d2.71 2606.78 2620.68 2630.70 2691.67 26a4.69 26fa.85 2716.66 271f.82
2792.70 27ec.67 27fb.74 2825.70 28f0.79 2924.72 2936.66 2984.80 298d.70 29bf.61 29d2.74 29f8.79 29ff.81
2a06.71 2a18.77 2b89.74 2b95.79 2bc7.84 2cb0.65 2d92.82 2dce.68 2eb8.61 2eb9.68 2ef6.84 2ef9.65 2f18.77
2f3c.84 2fc1.66 305e.66 3076.64 308a.78 30ad.83 30bc.73 3107.78 3108.82 3141.78 3144.83 3154.72 315b.64
3184.68 3197.63 319e.64 3205.77 320c.64 322b.81 3266.70 329e.76 32e2.81 32e7.61 32ff.76 331f.81 3352.71
33cd.82 33f9.62 34be.71 34d0.85 3513.72 356b.74 35b3.75 35cf.64 35e7.82 3657.73 36c9.74 36d9.70 36ee.68
3716.81 3773.82 3804.82 3819.66 3859.70 3895.69 38fe.65 390b.62 392c.77 39b2.74 39b8.80 39dc.74 39f4.62
3a0d.83 3a54.84 3a58.69 3a98.79 3acb.85 3ae9.78 3af7.79 3aff.75 3b34.65 3b3c.80 3b8a.68 3bab.68 3bd9.74
3be1.70 3beb.72 3c4b.65 3c4e.83 3c84.77 3cbb.73 3cca.73 3cf5.79 3d23.78 3d35.84 3d63.72 3d6d.62 3d84.71
3daa.66 3dbe.83 3e09.80 3e90.75 3ea0.70 3ec7.63 3f5a.74 3f63.78 4040.72 405b.85 4071.63 40db.65 40fc.71
4104.69 4114.67 4167.73 41af.70 41d8.68 421d.64 422d.69 4248.71 426f.69 4321.66 4373.81 43dd.69 43fd.65
441c.62 4490.64 44a4.73 44d6.74 44d9.68 44f2.65 44fc.80 44fe.78 4540.76 4585.68 45f2.63 4637.78 4644.64
4652.81 46b0.64 46fa.83 4715.63 4716.61 4740.71 4769.82 479f.81 47a0.61 47f4.61 480d.75 485a.69 4867.84
4873.68 490e.82 494a.67 499d.70 49c0.67 4a4c.74 4a56.72 4a78.81 4a7e.75 4a87.82 4a98.61 4ab2.65 4abc.75
4af5.61 4b2a.79 4b41.65 4b78.75 4b88.78 4bcc.83 4be3.66 4c6b.73 4c7c.81 4c9f.74 4ca4.75 4cb9.62 4cf7.79
4cf9.64 4d78.69 4dd9.63 4de8.80 4de9.83 4e05.79 4e2f.67 4e4f.62 4e68.73 4f02.74 4f89.84 4f8a.68 4ffb.83
5007.68 504b.79 506e.84 50d8.64 50da.74 5105.65 512a.68 517b.79 51f8.72 5206.80 520e.62 522e.79 5232.62
52a4.84 52bc.69 53aa.79 53b8.65 53c0.61 53d8.73 53ea.64 5401.64 5429.73 54cb.67 54ec.65 550d.85 553b.78
555c.75 5596.82 55b8.75 5619.73 5663.77 569a.82 56aa.74 56d7.69 56e0.82 56f0.64 576c.71 577b.74 580b.74
5816.84 5818.85 584f.67 5866.69 5889.64 58e4.61 599e.83 59e7.62 59fd.63 5a41.69 5a89.84 5b31.84 5bb9.78
5bbb.74 5bf9.83 5c37.78 5c7d.67 5ccf.79 5cff.83 5d21.64 5d34.76 5d40.81 5d66.70 5dc2.65 5dd0.70 5e37.76
5e38.77 5e9d.74 5ea4.80 5eaa.61 5eb5.75 5ecb.75 5edf.77 5ee4.62 5f49.62 5f56.83 5f61.79 5f7e.79 5fba.68
5ffa.74 6005.71 60a4.66 60a8.66 60a9.61 60e0.81 6130.77 613f.71 6195.79 61c7.68 61cc.70 620c.75 6211.77
623e.62 6248.62 627e.72 6295.82 6296.74 62aa.71 62ca.74 62df.81 62e7.75 631c.67 6335.80 6385.82 63be.80
6429.63 6491.66 649d.71 64d3.62 64df.75 6525.68 6541.78 65b8.69 65b9.70 65d0.75 6622.71 664a.84 664b.64
6748.74 6773.82 682f.70 6867.85 687b.61 6892.73 6910.85 691f.74 6962.81 6989.67 69d6.67 6a05.81 6a1e.83
6a4a.73 6a73.84 6a7e.71 6a81.83 6a8c.77 6aa4.70 6aab.77 6ac4.70 6af6.76 6b17.77 6b30.62 6b95.77 6bd6.82
6bdb.84 6c45.64 6c4a.63 6c6c.79 6c97.64 6ca8.77 6cdb.72 6cf2.61 6d1b.80 6d30.70 6d5b.64 6d60.82 6d62.82
6d85.81 6d93.80 6dbf.64 6dfe.78 6e1f.81 6f1d.82 6f27.67 6f56.64 6f64.67 6f76.68 6f7f.74 6fa4.73 6fd0.76
70b9.62 70bc.80 70e0.82 71c7.80 7202.62 720c.71 7297.67 72b5.73 72de.76 7303.79 7315.79 7355.83 73b2.61
73e3.64 74b0.74 74cc.63 74f1.79 74f6.66 752d.84 759f.62 75a1.83 75c6.66 75d7.72 75e2.78 75fd.62 7611.65
769a.69 76ab.81 76b1.85 76cf.76 76d9.80 76f6.72 770d.66 7721.63 7749.76 776b.65 77c0.71 77cf.82 77d0.71
782f.84 784c.62 7853.85 7888.73 788b.81 788c.77 78a0.71 78b9.70 78bf.81 78cf.68 78ee.69 790a.68 790c.78
790f.85 7922.79 7968.74 796d.67 798b.81 79b9.66 79ff.67 7a17.65 7a53.73 7a78.76 7a87.68 7a9a.65 7aae.73
7acd.67 7afe.73 7b1a.61 7b35.64 7b8a.70 7bc4.69 7c03.72 7c10.70 7c96.79 7cca.82 7d3f.75 7d40.70 7d73.69
7daa.73 7deb.74 7df0.68 7dfd.78 7e09.77 7e0e.71 7e4a.70 7ed6.84 7f2a.72 7f58.67 7f8c.64 7f92.77 7fb3.71
8003.79 801d.82 804d.68 8068.79 807f.62 80c6.73 80e8.77 8116.68 8139.76 814d.82 817a.77 81da.78 8225.66
8243.66 826a.66 8291.66 82a0.66 832c.69 8342.72 834e.77 83a9.84 83bd.76 83c2.68 840d.84 8428.62 8433.85
8449.63 845f.72 847b.78 84df.69 85a2.83 85a3.72 8637.80 8674.68 86a1.73 86a6.63 86ff.69 875a.61 883b.73
884a.84 885b.61 8875.62 88a1.82 88bd.79 88fd.66 8900.69 892d.81 894c.63 895d.76 8997.84 89ad.67 89b4.85
89d2.66 89f3.72 8a52.85 8aa1.82 8ad5.71 8ad9.82 8ae3.76 8b3b.72 8b57.75 8b74.62 8b93.71 8bc5.70 8c05.77
8c0b.70 8c35.75 8c3c.65 8cf7.82 8d0f.66 8d1e.62 8d27.66 8d6f.70 8d83.68 8dc9.73 8de2.80 8e45.75 8e53.69
8e7b.73 8ec7.65 8f0b.68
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

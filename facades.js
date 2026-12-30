// Night Drive building fronts. Each look below is a way of building (stone
// apartment house, concrete frame, steel and glass, row of greystones) with
// its own colours, drawn from how those buildings really go together. Nothing
// here is copied from a photo.
//
// Pictures are painted in the road's units: x along the wall, y down from the
// roof. Lit windows go through glow() so they are painted after the night.
(function (root) {
  'use strict';

  const GROUND = 40;   // height of the street floor
  // Low buildings get taller storeys, so a house stands over the cars
  const floorHeight = (floors) => floors <= 6 ? 21 : floors <= 20 ? 18.5 : 16;
  const heightOf = (floors) => GROUND + Math.max(0, floors - 1) * floorHeight(floors) + 4;

  // k is the construction. wall, trim, glass are its colours.
  // masonry: base = storeys of stone at the foot, pat = window groups from the
  // edge inward (1 single, 2 pair, 3 triple, 4 projecting bay).
  const LOOKS = {
    // Stone and brick apartment houses, about 1890 to 1945
    limestone: { k: 'masonry', wall: '#77756e', trim: '#918e85', glass: '#141920', base: 3, foot: '#807e77', pat: [2, 1, 1], ornate: 1 },
    drake: { k: 'masonry', wall: '#7d7a71', trim: '#949086', glass: '#141920', base: 3, foot: '#827f77', pat: [1, 1, 1], ornate: 1 },
    buff: { k: 'masonry', wall: '#7a6a51', trim: '#978b74', glass: '#151a20', base: 2, foot: '#7f7a6f', pat: [4, 1, 2], ornate: 1 },
    tan: { k: 'masonry', wall: '#6d5c44', trim: '#8d7f66', glass: '#151a20', base: 2, foot: '#7b7569', pat: [2, 1, 2], ornate: 1 },
    brick: { k: 'masonry', wall: '#5f3628', trim: '#8b7d68', glass: '#141920', base: 2, foot: '#78736a', pat: [1, 2, 1], ornate: 1 },
    redbay: { k: 'masonry', wall: '#66392a', trim: '#918370', glass: '#141920', base: 2, foot: '#7a756c', pat: [4, 1], ornate: 1 },
    mansion: { k: 'masonry', wall: '#6a3728', trim: '#8d8171', glass: '#141920', base: 1, foot: '#643326', pat: [4, 1], ornate: 1 },
    collegiate: { k: 'gothic', wall: '#77736a', trim: '#959082', glass: '#141920' },
    gothic: { k: 'gothic', wall: '#5b4434', trim: '#9a8e78', glass: '#161b22' },
    mart: { k: 'gothic', wall: '#64503a', trim: '#8f7f64', glass: '#13171d', close: 1 },
    granite: { k: 'arcade', wall: '#6e554b', trim: '#8c7468', glass: '#15181f' },
    bush: { k: 'masonry', wall: '#74634a', trim: '#a39b8a', glass: '#151a20', base: 1, foot: '#7d725f', pat: [2, 4, 1], ornate: 1 },
    museum: { k: 'masonry', wall: '#613729', trim: '#a0988a', glass: '#141920', base: 1, foot: '#663b2c', pat: [1], ornate: 1, quoins: 1 },
    // Rows of houses
    greystone: { k: 'rows', walls: ['#706f6a', '#676661', '#79766f'], trim: '#8b8880', glass: '#141920', stone: 1 },
    redrow: { k: 'rows', walls: ['#633526', '#573024', '#6d4030', '#4d2d25'], trim: '#8a7c67', glass: '#141920' },
    brownrow: { k: 'rows', walls: ['#58402f', '#634a36', '#4d392d', '#6b5038'], trim: '#81715a', glass: '#141920' },
    mixrow: { k: 'rows', walls: ['#633526', '#706f6a', '#5a4030', '#6f5e46', '#4d2d25'], trim: '#8c806c', glass: '#141920' },
    townhouse: { k: 'town', walls: ['#5a4234', '#543c30'], trim: '#6b6258', glass: '#151b22' },
    townhouse80: { k: 'town', walls: ['#6a4635', '#74543f', '#623e30'], trim: '#928775', glass: '#151b22', gables: 1 },
    // Shops with floors above, and lofts
    loft: { k: 'loft', wall: '#5b3527', trim: '#84745d', glass: '#141a21' },
    lofttan: { k: 'loft', wall: '#6d5c45', trim: '#918570', glass: '#141a21' },
    loftgrey: { k: 'loft', wall: '#67645d', trim: '#878276', glass: '#141a21' },
    lowmodern: { k: 'strip', wall: '#69645a', trim: '#827c70', glass: '#161d25' },
    lowbrick: { k: 'strip', wall: '#5a3a2d', trim: '#7d7263', glass: '#161d25' },
    lowstone: { k: 'strip', wall: '#7a7568', trim: '#928c7d', glass: '#161d25' },
    // Concrete, 1950 to 1980
    grid: { k: 'grid', wall: '#86827a', trim: '#6c6963', glass: '#161c24', cell: 11 },
    whitegrid: { k: 'grid', wall: '#969389', trim: '#6f6f6b', glass: '#18222b', cell: 9 },
    tangrid: { k: 'grid', wall: '#7c705e', trim: '#5f574b', glass: '#151b22', cell: 12 },
    ribs: { k: 'ribs', wall: '#9b968a', trim: '#2f2b29', glass: '#14181d', cell: 17 },
    tanribs: { k: 'ribs', wall: '#7f7462', trim: '#4e473d', glass: '#151a20', cell: 11 },
    spine: { k: 'spine', wall: '#97948b', trim: '#4c4d4d', glass: '#141c26' },
    slab: { k: 'slab', wall: '#8a867c', trim: '#5a5850', glass: '#161d25' },
    greenslab: { k: 'slab', wall: '#85837a', trim: '#4a4d42', glass: '#161f26' },
    glassslab: { k: 'slab', wall: '#8d8c87', trim: '#3d4a54', glass: '#1a2833', clear: 1 },
    brickband: { k: 'ribbon', wall: '#653f30', trim: '#847a6b', glass: '#151b22' },
    buffband: { k: 'ribbon', wall: '#786a55', trim: '#8f8775', glass: '#151b22' },
    greyband: { k: 'ribbon', wall: '#716e67', trim: '#8b877d', glass: '#161c24' },
    concrete: { k: 'grid', wall: '#7b776e', trim: '#625f58', glass: '#161c24', cell: 13 },
    // Brick and precast with corner glass, 1980 to 2005
    postmodern: { k: 'post', wall: '#77675a', trim: '#8f8475', glass: '#17212a' },
    postgrey: { k: 'post', wall: '#6b6b68', trim: '#84847f', glass: '#17212a' },
    poststone: { k: 'post', wall: '#837c6d', trim: '#9b9484', glass: '#161e26' },
    // Steel and glass
    steel: { k: 'mies', wall: '#121316', trim: '#27292e', glass: '#1a2129', shades: 0.6 },
    darkglass: { k: 'mies', wall: '#1d2125', trim: '#3a4046', glass: '#171d24', shades: 0.25 },
    glass: { k: 'curtain', wall: '#27394a', trim: '#4b5e6d', glass: '#1c2c3a' },
    blueglass: { k: 'curtain', wall: '#2a4258', trim: '#587083', glass: '#1d3145' },
    greenglass: { k: 'curtain', wall: '#27463f', trim: '#4f7068', glass: '#1b322f' },
    silver: { k: 'curtain', wall: '#4b5359', trim: '#78818a', glass: '#1c262e' },
    ama: { k: 'curtain', wall: '#4e565c', trim: '#7c858c', glass: '#1c262e', gap: 1 },
    viceroy: { k: 'curtain', wall: '#2a4258', trim: '#587083', glass: '#1d3145', under: [4, 'lofttan'] },
    bronze: { k: 'bronze', wall: '#231c18', trim: '#3c2f25', glass: '#6d4f24' },
    parking: { k: 'deck', wall: '#5a5852', trim: '#706d66', glass: '#0d0e11' },
    vacant: { k: 'board', wall: '#4a4238', trim: '#5f5547', glass: '#4b3d2c' }
  };
  const lookOf = (l) => LOOKS[l.look] || LOOKS.tan;
  const wallOf = (l) => { const o = lookOf(l); return o.wall || o.walls[0]; };

  const WARM = ['#c99a58', '#b98a52', '#d2ad75', '#a78758', '#ada48f', '#c0a070'];

  // Lighter (n > 0) or darker (n < 0) version of a colour
  function tone(hex, n) {
    const v = parseInt(hex.slice(1), 16), f = (c) => Math.max(0, Math.min(255, Math.round(n > 0 ? c + (255 - c) * n : c * (1 + n))));
    return `rgb(${f(v >> 16)},${f((v >> 8) & 255)},${f(v & 255)})`;
  }

  // p: g, w, h, rnd, glow(colour, x, y, w, h, alpha, bar), l, fine (detail)
  function paint(p, l, end) {
    const o = lookOf(l), fh = floorHeight(l.floors);
    const s = { ...p, l, end, o, fh, gy: p.h - GROUND, lit: l.look === 'vacant' ? 0 : l.home ? 0.2 : 0.12, detail: p.fine >= 1.2 };
    if (end && l.floors <= 6 && o.k !== 'deck') { party(s); return; }
    if (o.under && l.floors > o.under[0] + 2) {
      // A new tower standing on an old front
      const low = GROUND + (o.under[0] - 1) * floorHeight(4), cut = p.h - low;
      KINDS[o.k](s);
      p.g.save();
      p.g.beginPath();
      p.g.rect(0, cut, p.w, low);
      p.g.clip();
      p.dropGlowsBelow(cut);
      const u = LOOKS[o.under[1]];
      p.g.translate(0, cut);
      KINDS[u.k]({ ...s, o: u, h: low, gy: low - GROUND, fh: floorHeight(4), l: { ...l, floors: o.under[0] }, glow: (c, x, y, ...r) => p.glow(c, x, y + cut, ...r) });
      p.g.restore();
      return;
    }
    KINDS[o.k](s);
  }

  // ---- Shared parts ----

  function wall(s, colour, courses) {
    const { g, w, h, rnd } = s;
    g.fillStyle = colour;
    g.fillRect(0, 0, w, h);
    // Rain streaks and patches: walls are never one even colour
    const n = Math.min(26, 6 + (w * h) / 9000);
    for (let i = 0; i < n; i++) {
      const x = rnd() * w, y = rnd() * h, a = 0.03 + rnd() * 0.06;
      g.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${a.toFixed(3)})` : `rgba(255,240,215,${(a * 0.5).toFixed(3)})`;
      g.fillRect(x, y, 4 + rnd() * 16, 12 + rnd() * 50);
    }
    if (!courses || !s.detail) return;
    g.fillStyle = 'rgba(0,0,0,0.10)';
    for (let y = 0; y < h; y += courses) g.fillRect(0, y, w, 0.35);
  }

  // One window: set back in the wall, with a sash, a blind and some sky in it
  function win(s, x, y, w, h, opt = {}) {
    const { g, rnd, o } = s;
    const on = rnd() < (opt.lit == null ? s.lit : opt.lit), blind = rnd();
    if (s.detail && !opt.flush) {
      g.fillStyle = 'rgba(0,0,0,0.42)';
      g.fillRect(x - 0.4, y - 0.7, w + 0.8, h + 0.7);
    }
    g.fillStyle = o.glass;
    g.fillRect(x, y, w, h);
    if (on) {
      const c = rnd() < 0.05 ? '#7f93a8' : WARM[(rnd() * WARM.length) | 0], a = 0.42 + rnd() * 0.5;
      const drop = blind < 0.45 ? h * (0.25 + blind) : 0;
      if (drop) s.glow(c, x, y, w, drop, a * 0.55);
      s.glow(c, x, y + drop, w, h - drop, a, !!opt.sash);
    } else {
      g.fillStyle = 'rgba(150,172,200,0.13)';
      g.fillRect(x, y, w, h * 0.38);
      if (blind < 0.4 && s.detail) {
        g.fillStyle = 'rgba(190,184,168,0.22)';
        g.fillRect(x, y, w, h * (0.25 + blind * 1.4));
      }
    }
    if (opt.sash && s.detail) {
      g.fillStyle = 'rgba(12,12,14,0.65)';
      g.fillRect(x, y + h * 0.48, w, 0.7);
    }
    if (opt.sill) {
      g.fillStyle = o.trim;
      g.fillRect(x - 0.7, y + h, w + 1.4, 1.1);
    }
    if (opt.head) {
      g.fillStyle = o.trim;
      g.fillRect(x - 0.7, y - 1.9, w + 1.4, 1.5);
    }
  }

  function arch(s, x, y, w, h, on) {
    const { g, o } = s;
    const shape = (e) => {
      g.beginPath();
      g.arc(x + w / 2, y + w / 2, w / 2 + e, Math.PI, 0);
      g.lineTo(x + w + e, y + h);
      g.lineTo(x - e, y + h);
      g.fill();
    };
    g.fillStyle = o.trim;
    shape(1.1);
    g.fillStyle = o.glass;
    shape(0);
    if (on) s.glow(WARM[2], x + w * 0.1, y + w * 0.42, w * 0.8, h - w * 0.42, 0.7);
  }

  // A shelf of stone: lit on top, with its shadow on the wall below
  function course(s, y, high, colour, shade = 1.6) {
    const { g, w } = s;
    g.fillStyle = colour || s.o.trim;
    g.fillRect(0, y, w, high);
    g.fillStyle = 'rgba(255,245,225,0.14)';
    g.fillRect(0, y, w, Math.min(0.6, high / 2));
    g.fillStyle = 'rgba(0,0,0,0.36)';
    g.fillRect(0, y + high, w, shade);
  }

  function cornice(s, high = 6) {
    const { g, w, o } = s;
    course(s, 0, high, o.trim, 3.2);
    g.fillStyle = 'rgba(0,0,0,0.4)';
    if (s.detail) for (let x = 1; x < w; x += 3.4) g.fillRect(x, high - 2.4, 1.7, 2.4);
  }

  // Street floor of an apartment house or office: stone, tall windows, a lobby
  function lobby(s, colour, modern) {
    const { g, w, h, gy, rnd, o } = s;
    if (s.end) {
      g.fillStyle = colour;
      g.fillRect(0, gy, w, GROUND);
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillRect(0, gy, w, GROUND);
      // Side of the building: stone joints and a few dark service windows
      g.fillStyle = 'rgba(0,0,0,0.24)';
      for (let y = gy + 7; y < h; y += 8) g.fillRect(0, y, w, 0.5);
      for (let x = 9; x < w; x += 18) g.fillRect(x, gy, 0.5, GROUND);
      for (let x = 12; x < w - 10; x += 18) if (rnd() < 0.6) win(s, x, gy + 9, 9, 13, { lit: 0.12 });
      course(s, gy - 1, 2);
      return;
    }
    if (modern) {
      // Set back behind the columns, mostly glass
      g.fillStyle = '#14161a';
      g.fillRect(0, gy, w, GROUND);
      const a = w * 0.32, b = w * 0.68;
      for (let x = 0; x < w; x += 7) {
        g.fillStyle = '#1d242b';
        g.fillRect(x + 0.5, gy + 5, 6, GROUND - 7);
        if (x > a && x < b) s.glow(rnd() < 0.5 ? '#b79b6b' : '#a88d62', x + 0.5, gy + 7, 6, GROUND - 9, 0.7);
        else if (rnd() < 0.18) s.glow('#8f8064', x + 0.5, gy + 7, 6, GROUND - 9, 0.4);
      }
      const n = Math.max(2, Math.round(w / 26));
      g.fillStyle = colour;
      for (let i = 0; i <= n; i++) g.fillRect(i * (w - 3.4) / n, gy, 3.4, GROUND);
      g.fillRect(0, gy, w, 4);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(0, gy + 4, w, 1.4);
      return;
    }
    g.fillStyle = colour;
    g.fillRect(0, gy, w, GROUND);
    if (s.detail) {
      g.fillStyle = 'rgba(0,0,0,0.2)';
      for (let y = gy + 5; y < h; y += 5) g.fillRect(0, y, w, 0.5);
    }
    const n = Math.max(1, Math.round(w / 15)), cw = w / n, door = n >> 1;
    for (let i = 0; i < n; i++) {
      const x = i * cw + cw * 0.24, ww = cw * 0.52;
      if (i === door) {
        g.fillStyle = tone(o.trim, 0.06);
        g.fillRect(x - 2.6, gy + 6, ww + 5.2, GROUND - 6);
        g.fillStyle = '#19150f';
        g.fillRect(x - 0.6, gy + 10, ww + 1.2, GROUND - 10);
        s.glow('#c49f66', x, gy + 12, ww, GROUND - 14, 0.8, true);
      } else if (o.ornate && n > 3) arch(s, x, gy + 9, ww, GROUND - 17, rnd() < 0.3);
      else win(s, x, gy + 10, ww, GROUND - 19, { sash: 1, sill: 1 });
    }
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, h - 4, w, 4);
  }

  // The blind side wall of a low building: plain common brick, a few windows
  function party(s) {
    const { g, w, h, rnd, l, fh } = s;
    const old = /masonry|rows|loft|gothic|arcade/.test(s.o.k);
    wall(s, old ? '#574436' : tone(wallOf(l).startsWith('#') ? wallOf(l) : '#574436', -0.12), 1.9);
    for (let f = 1; f < l.floors; f++) {
      const y = s.gy - f * fh + 5;
      for (let x = 12; x < w - 14; x += 26 + rnd() * 20) if (rnd() < 0.5) win(s, x, y, 5.4, 10, { sash: 1, sill: 1, lit: s.lit * 0.7 });
    }
    // Soot below the roof, odd bricks, and a patch where a neighbour once stood
    const soot = g.createLinearGradient(0, 0, 0, h);
    soot.addColorStop(0, 'rgba(0,0,0,0.3)');
    soot.addColorStop(0.35, 'rgba(0,0,0,0.05)');
    soot.addColorStop(1, 'rgba(0,0,0,0.18)');
    g.fillStyle = soot;
    g.fillRect(0, 0, w, h);
    if (s.detail) for (let i = 0; i < w * h / 26; i++) {
      g.fillStyle = rnd() < 0.55 ? 'rgba(0,0,0,0.16)' : 'rgba(210,170,130,0.12)';
      g.fillRect(rnd() * w, ((rnd() * h / 1.9) | 0) * 1.9, 3.4, 1.5);
    }
    g.fillStyle = 'rgba(0,0,0,0.12)';
    g.fillRect(0, h * (0.4 + rnd() * 0.3), w * (0.4 + rnd() * 0.5), h);
    course(s, 0, 2, '#6f665a', 1);
  }

  // Air plant floor and parapet of a modern tower
  function crown(s, colour, high = 9) {
    const { g, w } = s;
    g.fillStyle = colour;
    g.fillRect(0, 0, w, high);
    g.fillStyle = 'rgba(0,0,0,0.45)';
    for (let x = 2; x < w - 2; x += 3) g.fillRect(x, 3, 1.6, high - 5);
  }

  const cells = (w, size, odd) => {
    let n = Math.max(1, Math.round(w / size));
    if (odd && n % 2 === 0) n++;
    return [n, w / n];
  };

  // ---- Ways of building ----

  const KINDS = {
    masonry(s) {
      const { g, w, h, l, o, fh, gy } = s, F = l.floors;
      wall(s, o.wall, 1.8);
      const base = Math.min(o.base, Math.max(1, F - 2)), top = F > 9 ? 2 : 0;
      const footY = gy - (base - 1) * fh;
      g.fillStyle = o.foot;
      g.fillRect(0, footY, w, h - footY);
      if (s.detail) {
        g.fillStyle = 'rgba(0,0,0,0.17)';
        for (let y = footY + 5; y < gy; y += 5.2) g.fillRect(0, y, w, 0.5);
      }
      const [n, cw] = cells(w, s.end ? 26 : 17, true);
      const kind = (c) => s.end ? 1 : o.pat[Math.min(c, n - 1 - c) % o.pat.length];
      // Bays that stand out from the wall catch light on one cheek
      for (let c = 0; c < n; c++) {
        if (kind(c) !== 4 || F < 3) continue;
        const x = c * cw + cw * 0.1, bw = cw * 0.8, y = 9 + top * fh * 0.4;
        g.fillStyle = 'rgba(0,0,0,0.3)';
        g.fillRect(x + bw, y, 2, footY - y);
        g.fillStyle = tone(o.wall, 0.07);
        g.fillRect(x, y, bw, footY - y);
        g.fillStyle = 'rgba(255,238,210,0.09)';
        g.fillRect(x, y, bw * 0.24, footY - y);
        g.fillStyle = 'rgba(0,0,0,0.2)';
        g.fillRect(x + bw * 0.76, y, bw * 0.24, footY - y);
      }
      for (let f = 1; f < F; f++) {
        const y = gy - f * fh + 4.4, wh = fh - 8, dress = f < base || f >= F - top || o.ornate && F < 7;
        for (let c = 0; c < n; c++) {
          const x = c * cw, k = kind(c), opt = { sash: 1, sill: 1, head: dress };
          if (k === 1) win(s, x + cw / 2 - 2.9, y, 5.8, wh, opt);
          else if (k === 2) { win(s, x + cw / 2 - 5.7, y, 5, wh, opt); win(s, x + cw / 2 + 0.7, y, 5, wh, opt); }
          else if (k === 3) { win(s, x + 2, y, 3, wh, opt); win(s, x + 5.8, y, cw - 11.6, wh, { sill: 1 }); win(s, x + cw - 5, y, 3, wh, opt); }
          else {
            win(s, x + cw * 0.15, y, cw * 0.14, wh, { sash: 1 });
            win(s, x + cw * 0.36, y, cw * 0.28, wh, { sash: 1, sill: 1 });
            win(s, x + cw * 0.71, y, cw * 0.14, wh, { sash: 1 });
            if (s.detail) { g.fillStyle = o.trim; g.fillRect(x + cw * 0.1, y + wh + 1.6, cw * 0.8, 0.9); }
          }
        }
      }
      lobby(s, o.foot);
      if (base > 1 || F > 4) course(s, footY - 1.6, 2.6);
      course(s, gy - 1, 2.2);
      if (top) course(s, gy - (F - 1 - top) * fh - 1.4, 1.8);
      if (o.quoins || (F > 9 && l.id % 3 === 0)) {
        g.fillStyle = o.trim;
        for (let y = 8; y < footY; y += 6) for (const x of [0, w - 3.4]) g.fillRect(x + (y % 12 < 6 ? 0 : 0.6), y, 2.8, 3.6);
      }
      if (l.roof !== 'mansard') cornice(s, F > 6 ? 7 : 5.5);
    },

    // Brick with tall stone-framed bays running up it, as at 20 East Cedar
    gothic(s) {
      const { g, w, h, l, o, fh, gy, rnd } = s, F = l.floors;
      wall(s, o.wall, 1.8);
      const [n, cw] = cells(w, o.close ? 13 : s.end ? 24 : 20, true);
      for (let c = 0; c < n; c++) {
        const x = c * cw, big = !o.close && !s.end && c % 2 === 0;
        const a = x + cw * (big ? 0.14 : 0.27), ww = cw * (big ? 0.72 : 0.46);
        if (big || o.close) {
          // Stone strip from the first floor to the roof, with panels between windows
          g.fillStyle = o.close ? tone(o.wall, -0.18) : o.trim;
          g.fillRect(a - 0.9, 7, ww + 1.8, gy - 7);
        }
        for (let f = 1; f < F; f++) {
          const y = gy - f * fh + (big ? 3.4 : 4.6), wh = fh - (big ? 6 : 8.6);
          if (big || o.close) {
            const k = o.close ? 2 : 3, pw = ww / k;
            for (let i = 0; i < k; i++) win(s, a + i * pw + 0.35, y, pw - 0.7, wh, { sash: 1, flush: 1 });
            if (s.detail && big) {
              g.fillStyle = 'rgba(0,0,0,0.2)';
              for (let i = 0; i < k; i++) g.fillRect(a + i * pw + 1, y + wh + 0.9, pw - 2, 1.4);
            }
          } else win(s, a, y, ww, wh, { sash: 1, sill: 1 });
        }
        if (o.close || !big) {
          // Piers between the bays
          g.fillStyle = 'rgba(255,240,212,0.10)';
          g.fillRect(x, 5, 1.7, gy - 5);
          g.fillStyle = 'rgba(0,0,0,0.25)';
          g.fillRect(x + 1.7, 5, 0.9, gy - 5);
        }
      }
      lobby(s, tone(o.trim, -0.12));
      if (!s.end) {
        // Pointed doorway
        const m = w / 2;
        g.fillStyle = o.trim;
        g.beginPath();
        g.moveTo(m - 8, h);
        g.lineTo(m - 8, gy + 12);
        g.quadraticCurveTo(m - 6, gy + 1, m, gy - 4);
        g.quadraticCurveTo(m + 6, gy + 1, m + 8, gy + 12);
        g.lineTo(m + 8, h);
        g.fill();
        g.fillStyle = '#1c150e';
        g.fillRect(m - 4.6, gy + 13, 9.2, GROUND);
        s.glow('#c49f66', m - 4, gy + 15, 8, GROUND - 16, 0.75, true);
      }
      course(s, gy - 1.4, 2.4);
      course(s, gy - Math.max(1, F - 3) * fh - 1.2, 1.7);
      course(s, 3, 4);
      g.fillStyle = o.trim;
      for (let c = 0; c <= n; c++) g.fillRect(Math.min(w - 2.4, c * cw), 0, 2.4, 8 + rnd());
    },

    // Rock-faced stone with rows of round arches: the Newberry Library
    arcade(s) {
      const { g, w, h, l, o, gy, rnd } = s;
      wall(s, o.wall);
      if (s.detail) {
        for (let y = 0; y < h; y += 4) {
          g.fillStyle = `rgba(0,0,0,${(0.08 + rnd() * 0.12).toFixed(2)})`;
          g.fillRect(0, y, w, 0.6);
          for (let x = (y % 8) + rnd() * 3; x < w; x += 8) g.fillRect(x, y, 0.5, 4);
        }
      }
      // The library has five tall storeys, whatever its stack floors count
      const rows = Math.max(1, Math.min(4, l.floors - 1)), rh = (gy - 8) / rows;
      const [n, cw] = cells(w, 19, true);
      for (let r = 0; r < rows; r++) {
        const y = gy - (r + 1) * rh + 5;
        for (let c = 0; c < n; c++) {
          const x = c * cw + cw * 0.2, ww = cw * 0.6;
          if (r === rows - 1) for (let i = 0; i < 3; i++) win(s, x + i * ww / 3 + 0.4, y + 2, ww / 3 - 0.8, rh - 12, { lit: 0.1 });
          else arch(s, x, y, ww, rh - 9, rnd() < 0.16);
        }
        course(s, y + rh - 5.6, 1.8);
      }
      lobby(s, tone(o.wall, -0.1));
      if (!s.end) {
        for (const d of [-13, 0, 13]) arch(s, w / 2 + d - 5, gy + 4, 10, GROUND - 5, true);
      }
      cornice(s, 7);
    },

    // A row of separate houses that share walls but not much else
    rows(s) {
      const { g, w, h, l, o, fh, gy, rnd } = s, F = l.floors;
      const n = Math.max(1, Math.round(w / 27)), uw = w / n;
      wall(s, o.walls[0], 1.8);
      const first = (l.id * 7) % o.walls.length;
      for (let i = 0; i < n; i++) {
        const x = i * uw, colour = o.walls[(first + i) % o.walls.length], pick = (l.id + i * 5) % 6;
        const flip = pick % 2 === 1, bay = pick < 4 && uw > 15, small = uw < 19;
        g.fillStyle = colour;
        g.fillRect(x, 0, uw, h);
        if (s.detail) {
          g.fillStyle = 'rgba(0,0,0,0.11)';
          const step = o.stone ? 5 : 1.9;
          for (let y = 0; y < h; y += step) g.fillRect(x, y, uw, 0.4);
        }
        const bx = flip ? x + uw * 0.42 : x + uw * 0.06, bw = uw * 0.52, dx = flip ? x + uw * 0.2 : x + uw * 0.8;
        if (bay) {
          g.fillStyle = 'rgba(0,0,0,0.34)';
          g.fillRect(bx + bw, 11, 1.8, h - 11);
          g.fillStyle = colour;
          g.fillRect(bx, 9, bw, h - 9);
          g.fillStyle = 'rgba(255,240,214,0.10)';
          g.fillRect(bx, 9, bw * 0.27, h - 9);
          g.fillStyle = 'rgba(0,0,0,0.24)';
          g.fillRect(bx + bw * 0.74, 9, bw * 0.26, h - 9);
        }
        for (let f = 0; f < F; f++) {
          const y = f ? gy - f * fh + 4.2 : gy + 7, wh = f ? fh - 7.4 : 15;
          if (bay) {
            win(s, bx + bw * 0.06, y, bw * 0.16, wh, { sash: 1 });
            win(s, bx + bw * 0.31, y, bw * 0.38, wh, { sash: 1, sill: 1, head: 1 });
            win(s, bx + bw * 0.79, y, bw * 0.16, wh, { sash: 1 });
            g.fillStyle = o.trim;
            g.fillRect(bx, y + wh + 1.4, bw, 0.9);
          } else {
            const m = small ? 1 : 2, a = bx + 1, step = bw / m;
            for (let k = 0; k < m; k++) win(s, a + k * step + step * 0.16, y, step * 0.6, wh, { sash: 1, sill: 1, head: 1 });
          }
          if (f) win(s, dx - uw * 0.09, y, uw * 0.18, wh, { sash: 1, sill: 1, head: 1 });
        }
        // Front door up its steps, and the garden-flat windows
        const dw = Math.min(6.4, uw * 0.3);
        g.fillStyle = o.trim;
        g.fillRect(dx - dw / 2 - 1.2, gy + 5, dw + 2.4, 24);
        g.fillStyle = ['#2b1a14', '#1a231f', '#20202a', '#30221a'][pick % 4];
        g.fillRect(dx - dw / 2, gy + 9.5, dw, 19);
        s.glow('#bd9558', dx - dw / 2, gy + 6.4, dw, 2.4, rnd() < 0.6 ? 0.8 : 0.2);
        for (let k = 0; k < 5; k++) {
          g.fillStyle = k % 2 ? '#7a756a' : '#625e55';
          g.fillRect(dx - dw / 2 - 0.8 - k * 0.5, h - 11 + k * 2.2, dw + 1.6 + k, 2.2);
        }
        if (!small) win(s, bx + bw * 0.3, h - 10, bw * 0.4, 6, { lit: 0.15 });
        // Each house ends differently at the top
        const end = pick % 3;
        if (end === 0 && uw > 17) {
          g.fillStyle = '#2b2a2c';
          g.fillRect(x, 0, uw, 13);
          g.fillStyle = colour;
          g.beginPath();
          g.moveTo(bx, 13);
          g.lineTo(bx + bw / 2, 0);
          g.lineTo(bx + bw, 13);
          g.fill();
          win(s, bx + bw * 0.38, 6, bw * 0.24, 6);
        } else {
          g.fillStyle = end === 1 ? tone(o.trim, -0.2) : o.trim;
          g.fillRect(x, 0, uw, 5);
          g.fillStyle = 'rgba(0,0,0,0.42)';
          g.fillRect(x, 5, uw, 2);
          for (let k = x + 1; k < x + uw - 1; k += 3.2) g.fillRect(k, 2.6, 1.4, 2.4);
        }
        g.fillStyle = 'rgba(0,0,0,0.38)';
        g.fillRect(x + uw - 0.6, 0, 0.6, h);
      }
    },

    // Plain brick townhouses of the 1960s to 1980s: wide windows, garages
    town(s) {
      const { g, w, h, l, o, fh, gy, rnd } = s;
      const n = Math.max(1, Math.round(w / 28)), uw = w / n;
      wall(s, o.walls[l.id % o.walls.length], 1.8);
      for (let i = 0; i < n; i++) {
        const x = i * uw, garage = (l.id + i) % 3 === 0 && uw > 20;
        g.fillStyle = `rgba(0,0,0,${(((l.id + i) * 37) % 10) / 90})`;
        g.fillRect(x, 0, uw, h);
        for (let f = 1; f < l.floors; f++) {
          const y = gy - f * fh + 5, wh = fh - 9;
          if (o.gables && f === l.floors - 1) arch(s, x + uw * 0.28, y - 1, uw * 0.44, wh + 1, rnd() < s.lit);
          else { win(s, x + uw * 0.14, y, uw * 0.44, wh, { sill: 1 }); win(s, x + uw * 0.7, y, uw * 0.16, wh, { sill: 1 }); }
          if (s.detail) { g.fillStyle = 'rgba(12,12,14,0.6)'; g.fillRect(x + uw * 0.36, y, 0.6, wh); }
          course(s, gy - f * fh - 1, 1, tone(o.trim, -0.15), 0.8);
        }
        if (garage) {
          g.fillStyle = '#55504a';
          g.fillRect(x + uw * 0.1, gy + 14, uw * 0.5, GROUND - 14);
          g.fillStyle = 'rgba(0,0,0,0.25)';
          for (let y = gy + 18; y < h; y += 4) g.fillRect(x + uw * 0.1, y, uw * 0.5, 0.6);
        } else win(s, x + uw * 0.12, gy + 11, uw * 0.42, 15, { sill: 1 });
        g.fillStyle = '#231d1a';
        g.fillRect(x + uw * 0.68, gy + 11, 5.4, GROUND - 13);
        s.glow('#c9a468', x + uw * 0.68 + 6.4, gy + 12, 1.4, 2.4, 0.9);
        g.fillStyle = 'rgba(0,0,0,0.4)';
        g.fillRect(x + uw - 0.6, 0, 0.6, h);
      }
      course(s, 0, 2.6, o.trim, 1.4);
    },

    // Brick piers, wide three-part windows and a heavy cornice over shops
    loft(s) {
      const { g, w, h, l, o, fh, gy, rnd } = s, F = l.floors;
      wall(s, o.wall, 1.8);
      const [n, cw] = cells(w, 23);
      const roundTop = l.id % 3 === 0 && F > 2;
      for (let c = 0; c < n; c++) {
        const x = c * cw, a = x + cw * 0.13, ww = cw * 0.74;
        for (let f = 1; f < F; f++) {
          const y = gy - f * fh + 4.6, wh = fh - 8.4;
          if (roundTop && f === F - 1) { arch(s, a, y - 2, ww * 0.46, wh + 2, rnd() < s.lit); arch(s, a + ww * 0.54, y - 2, ww * 0.46, wh + 2, rnd() < s.lit); continue; }
          win(s, a, y, ww * 0.22, wh, { sash: 1, sill: 1, head: 1 });
          win(s, a + ww * 0.27, y, ww * 0.46, wh, { sill: 1, head: 1 });
          win(s, a + ww * 0.78, y, ww * 0.22, wh, { sash: 1, sill: 1, head: 1 });
          if (s.detail) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(a, y + wh + 2.2, ww, 1.8); }
        }
        g.fillStyle = 'rgba(255,238,210,0.08)';
        g.fillRect(x, 6, 1.4, gy - 6);
        g.fillStyle = 'rgba(0,0,0,0.22)';
        g.fillRect(x + 1.4, 6, 0.8, gy - 6);
      }
      shopfronts(s, n, cw);
      cornice(s, 7);
    },

    // One and two storey shops: glass at the street and a plain parapet
    strip(s) {
      const { g, w, l, o, fh, gy } = s;
      wall(s, o.wall, s.o.wall === '#5a3a2d' ? 1.8 : 0);
      const [n, cw] = cells(w, 26);
      for (let f = 1; f < l.floors; f++) {
        const y = gy - f * fh + 4.4;
        for (let c = 0; c < n; c++) {
          const a = c * cw + 2.6, ww = cw - 5.2, k = Math.max(2, Math.round(ww / 6));
          for (let i = 0; i < k; i++) win(s, a + i * ww / k + 0.3, y, ww / k - 0.6, fh - 8, { flush: 1 });
          g.fillStyle = o.trim;
          g.fillRect(a - 0.6, y + fh - 8, ww + 1.2, 1.2);
        }
      }
      shopfronts(s, n, cw);
      course(s, 0, 2.6, o.trim, 1.6);
      course(s, gy - 1, 1.6);
    },

    // Concrete frame with the windows deep inside it
    grid(s) {
      const { g, w, l, o, fh, gy } = s;
      wall(s, o.wall);
      const [n, cw] = cells(w, o.cell);
      const side = cw * 0.13, first = GROUND ? 1 : 0;
      for (let f = first; f < l.floors; f++) {
        const y = gy - f * fh + 1.5, ch = fh - 3;
        for (let c = 0; c < n; c++) {
          const x = c * cw + side, ww = cw - side * 2;
          g.fillStyle = '#17181a';
          g.fillRect(x, y, ww, ch);
          // Far cheek and floor of the box still catch the street light
          g.fillStyle = o.trim;
          g.fillRect(x + ww - 1.2, y, 1.2, ch);
          g.fillRect(x, y + ch - 3.6, ww, 3.6);
          win(s, x + 0.5, y + 1.6, ww - 2, ch - 5.6, { flush: 1 });
          if (s.detail) { g.fillStyle = 'rgba(10,10,12,0.7)'; g.fillRect(x + ww * 0.5 - 0.5, y + 1.6, 0.6, ch - 5.6); }
        }
      }
      lobby(s, o.wall, true);
      crown(s, tone(o.wall, -0.1), 6);
    },

    // Unbroken white ribs with dark strips between: 990 Lake Shore Drive
    ribs(s) {
      const { g, w, l, o, fh, gy } = s;
      wall(s, o.trim);
      const [n, cw] = cells(w, o.cell), rib = cw * 0.3;
      for (let f = 1; f < l.floors; f++) {
        const y = gy - f * fh + 1;
        for (let c = 0; c < n; c++) {
          const x = c * cw + rib, ww = (cw - rib) / 2;
          win(s, x + 0.3, y, ww - 0.6, fh - 4, { flush: 1 });
          win(s, x + ww + 0.3, y, ww - 0.6, fh - 4, { flush: 1 });
        }
        g.fillStyle = 'rgba(255,240,220,0.05)';
        g.fillRect(0, y + fh - 4, w, 2.6);
      }
      lobby(s, o.wall, true);
      for (let c = 0; c <= n; c++) {
        const x = Math.min(w - rib, c * cw);
        g.fillStyle = o.wall;
        g.fillRect(x, 0, rib, gy + 6);
        g.fillStyle = 'rgba(255,248,235,0.12)';
        g.fillRect(x, 0, rib * 0.35, gy + 6);
        g.fillStyle = 'rgba(0,0,0,0.3)';
        g.fillRect(x + rib, 0, 1, gy + 4);
      }
      course(s, 0, 7, o.wall, 2);
    },

    // One broad blank strip of concrete with glass up each side
    spine(s) {
      const { g, w, l, o, fh, gy } = s;
      wall(s, o.wall);
      const a = w * 0.36, b = w * 0.64;
      for (let f = 1; f < l.floors; f++) {
        const y = gy - f * fh;
        for (const [x0, x1] of [[2, a], [b, w - 2]]) {
          const k = Math.max(2, Math.round((x1 - x0) / 8)), pw = (x1 - x0) / k;
          g.fillStyle = o.trim;
          g.fillRect(x0, y, x1 - x0, fh);
          for (let i = 0; i < k; i++) win(s, x0 + i * pw + 0.4, y + 1.4, pw - 0.8, fh - 5, { flush: 1 });
        }
      }
      lobby(s, o.wall, true);
      crown(s, tone(o.wall, -0.06), 5);
    },

    // Floor slabs showing at every storey, with stacks of balconies
    slab(s) {
      const { g, w, l, o, fh, gy, rnd } = s;
      wall(s, o.trim);
      const [n, cw] = cells(w, 22, true), odd = l.id % 2;
      for (let f = 1; f < l.floors; f++) {
        const y = gy - f * fh;
        for (let c = 0; c < n; c++) {
          const x = c * cw, deck = !s.end && c % 2 === odd, k = 3, pw = cw / k;
          for (let i = 0; i < k; i++) win(s, x + i * pw + 0.4, y + 2.2, pw - 0.8, fh - (o.clear ? 3.4 : 6), { flush: 1 });
          if (!deck) continue;
          // Balcony: the room behind is in shadow, the rail catches the light
          g.fillStyle = 'rgba(0,0,0,0.45)';
          g.fillRect(x, y + 2, cw, 5);
          g.fillStyle = o.clear ? 'rgba(150,176,190,0.32)' : o.wall;
          g.fillRect(x + 0.6, y + fh - 6.2, cw - 1.2, 5.4);
          if (s.detail && !o.clear && l.id % 3) {
            g.fillStyle = 'rgba(0,0,0,0.4)';
            for (let q = x + 1.6; q < x + cw - 1; q += 1.6) g.fillRect(q, y + fh - 5.6, 0.7, 4.6);
          }
          if (rnd() < 0.05) s.glow('#b98f55', x + cw * 0.3, y + 5, cw * 0.4, fh - 12, 0.5);
        }
        g.fillStyle = o.wall;
        g.fillRect(0, y - 0.4, w, 2.4);
        g.fillStyle = 'rgba(0,0,0,0.3)';
        g.fillRect(0, y + 2, w, 0.8);
      }
      g.fillStyle = o.wall;
      for (let c = 0; c <= n; c += 2) g.fillRect(Math.min(w - 2, c * cw), 0, 2, gy);
      lobby(s, o.wall, true);
      crown(s, tone(o.wall, -0.12), 8);
    },

    // Brick with long strips of window, as built after the war
    ribbon(s) {
      const { g, w, l, o, fh, gy } = s;
      wall(s, o.wall, 1.8);
      const [n, cw] = cells(w, 30, true);
      for (let f = 1; f < l.floors; f++) {
        const y = gy - f * fh + 3.6, wh = fh - 9;
        for (let c = 0; c < n; c++) {
          const a = c * cw + cw * 0.12, ww = cw * 0.76, k = Math.max(3, Math.round(ww / 5.5));
          for (let i = 0; i < k; i++) win(s, a + i * ww / k + 0.3, y, ww / k - 0.6, wh, { flush: 1 });
          g.fillStyle = o.trim;
          g.fillRect(a - 0.6, y + wh, ww + 1.2, 1.2);
          g.fillStyle = 'rgba(0,0,0,0.3)';
          g.fillRect(a, y - 0.8, ww, 0.8);
        }
      }
      // Some stand forward as shallow angled bays
      for (let c = 0; c < n; c += 2) {
        g.fillStyle = 'rgba(255,240,215,0.06)';
        g.fillRect(c * cw + cw * 0.06, 6, cw * 0.44, gy - 6);
        g.fillStyle = 'rgba(0,0,0,0.13)';
        g.fillRect(c * cw + cw * 0.5, 6, cw * 0.44, gy - 6);
      }
      lobby(s, tone(o.trim, -0.08), l.floors > 8);
      course(s, 0, 3.4, o.trim, 1.6);
    },

    // Punched windows in brick or precast with glass at the corners
    post(s) {
      const { g, w, l, o, fh, gy } = s, F = l.floors;
      wall(s, o.wall, 0);
      const [n, cw] = cells(w, 15, true), glassy = (c) => !s.end && w > 40 && (c === 0 || c === n - 1 || c === n >> 1);
      for (let c = 0; c < n; c++) {
        if (!glassy(c)) continue;
        g.fillStyle = tone(o.glass, 0.1);
        g.fillRect(c * cw + 0.8, 10, cw - 1.6, gy - 10);
      }
      for (let f = 1; f < F; f++) {
        const y = gy - f * fh + 3.6;
        for (let c = 0; c < n; c++) {
          const x = c * cw;
          if (glassy(c)) {
            for (let i = 0; i < 3; i++) win(s, x + 1 + i * (cw - 2) / 3 + 0.3, y - 1.8, (cw - 2) / 3 - 0.6, fh - 3.8, { flush: 1 });
            g.fillStyle = o.trim;
            g.fillRect(x + 0.6, y + fh - 5.6, cw - 1.2, 1.2);
          } else { win(s, x + cw * 0.2, y, cw * 0.6, fh - 7.4, { sill: 1 }); if (s.detail) { g.fillStyle = 'rgba(10,10,12,0.7)'; g.fillRect(x + cw * 0.5 - 0.3, y, 0.6, fh - 7.4); } }
        }
      }
      for (let f = 4; f < F - 2; f += 7) course(s, gy - f * fh - 0.6, 1.6);
      lobby(s, tone(o.trim, -0.06), true);
      cornice(s, 5);
    },

    // Black steel, thin uprights, and curtains drawn at every height
    mies(s) {
      const { g, w, l, o, fh, gy, rnd } = s;
      wall(s, o.wall);
      const [n, bay] = cells(w, 22), pw = bay / 4;
      for (let f = 1; f < l.floors; f++) {
        const y = gy - f * fh + 1.6, wh = fh - 3.4;
        for (let i = 0; i < n * 4; i++) {
          const x = i * pw + 0.45;
          if (rnd() < o.shades && s.detail) {
            g.fillStyle = o.glass;
            g.fillRect(x, y, pw - 0.9, wh);
            g.fillStyle = `rgba(176,178,172,${(0.16 + rnd() * 0.2).toFixed(2)})`;
            g.fillRect(x, y, pw - 0.9, wh * (rnd() < 0.6 ? 1 : 0.4 + rnd() * 0.4));
            if (rnd() < s.lit) s.glow(WARM[4], x, y, pw - 0.9, wh, 0.5 + rnd() * 0.3);
          } else win(s, x, y, pw - 0.9, wh, { flush: 1 });
        }
      }
      // The uprights stand out from the glass and carry a line of light
      for (let i = 0; i <= n * 4; i++) {
        g.fillStyle = o.trim;
        g.fillRect(Math.min(w - 0.7, i * pw - 0.35), 0, i % 4 ? 0.7 : 1.3, gy);
      }
      crown(s, o.wall, 7);
      lobby(s, o.wall, true);
    },

    // Glass skin. Neighbouring panes catch slightly different sky
    curtain(s) {
      const { g, w, h, l, o, fh, gy, rnd } = s;
      wall(s, o.wall);
      const [n, pw] = cells(w, 7.5);
      for (let f = 1; f < l.floors; f++) {
        const y = gy - f * fh;
        for (let i = 0; i < n; i++) {
          const x = i * pw + 0.25;
          win(s, x, y + 3, pw - 0.5, fh - 3.4, { flush: 1 });
          const q = rnd();
          if (q < 0.4) {
            g.fillStyle = `rgba(150,182,212,${(q * 0.28).toFixed(3)})`;
            g.fillRect(x, y + 3, pw - 0.5, fh - 3.4);
          }
        }
        g.fillStyle = o.wall;
        g.fillRect(0, y, w, 2.8);
        g.fillStyle = o.trim;
        g.fillRect(0, y + 2.6, w, 0.5);
      }
      if (s.detail) {
        g.fillStyle = o.trim;
        for (let i = 0; i <= n; i += 4) g.fillRect(Math.min(w - 0.6, i * pw), 0, 0.6, gy);
      }
      // A long soft reflection of the sky across the whole face
      const r = g.createLinearGradient(0, 0, w, h * 0.7);
      r.addColorStop(0, 'rgba(140,170,205,0.16)');
      r.addColorStop(0.45, 'rgba(140,170,205,0.02)');
      r.addColorStop(0.7, 'rgba(140,170,205,0.12)');
      r.addColorStop(1, 'rgba(140,170,205,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, w, gy);
      if (o.gap && !s.end) {
        // The square opening cut through the top of the building
        g.fillStyle = '#10141f';
        g.fillRect(w * 0.3, fh * 3, w * 0.4, fh * 4);
        s.dropGlowsIn(w * 0.3, fh * 3, w * 0.4, fh * 4);
      }
      lobby(s, tone(o.trim, -0.25), true);
      crown(s, o.wall, 6);
    },

    // Rust-coloured steel with gold glass in long bands
    bronze(s) {
      const { g, w, l, o, fh, gy, rnd } = s;
      wall(s, o.wall);
      const [n, cw] = cells(w, 30);
      for (let f = 1; f < l.floors; f++) {
        const y = gy - f * fh + 3;
        for (let c = 0; c < n; c++) {
          for (let i = 0; i < 5; i++) {
            const x = c * cw + 2 + i * (cw - 4) / 5, pw = (cw - 4) / 5 - 0.6;
            g.fillStyle = o.glass;
            g.fillRect(x, y, pw, fh - 7);
            g.fillStyle = `rgba(230,170,80,${(rnd() * 0.16).toFixed(2)})`;
            g.fillRect(x, y, pw, fh - 7);
            if (rnd() < s.lit) s.glow('#c49444', x, y, pw, fh - 7, 0.6);
          }
        }
        g.fillStyle = o.trim;
        g.fillRect(0, y + fh - 7, w, 1);
      }
      g.fillStyle = o.trim;
      for (let c = 0; c <= n; c++) g.fillRect(Math.min(w - 2, c * cw - 1), 0, 2, gy);
      lobby(s, o.trim, true);
      crown(s, o.wall, 12);
    },

    // Parking decks: open floors, low lamps and the tops of parked cars
    deck(s) {
      const { g, w, h, l, o, fh, gy, rnd } = s;
      wall(s, o.wall);
      for (let f = 1; f < l.floors; f++) {
        const y = gy - f * fh + 2;
        g.fillStyle = o.glass;
        g.fillRect(0, y, w, fh - 9);
        g.fillStyle = 'rgba(214,190,140,0.14)';
        g.fillRect(0, y, w, 1.6);
        if (s.detail) for (let x = rnd() * 8; x < w; x += 9 + rnd() * 12) { g.fillStyle = '#23262b'; g.fillRect(x, y + fh - 12.5, 7, 3.5); }
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fillRect(0, y + fh - 3, w, 0.8);
      }
      const [n, cw] = cells(w, 34);
      g.fillStyle = o.trim;
      for (let c = 0; c <= n; c++) g.fillRect(Math.min(w - 2.6, c * cw), 0, 2.6, h);
      if (s.end) return;
      g.fillStyle = '#0c0d10';
      g.fillRect(3, gy + 10, w - 6, GROUND - 10);
      g.fillStyle = 'rgba(214,190,140,0.2)';
      g.fillRect(3, gy + 10, w - 6, 2.4);
    },

    // Closed up, with boards over the openings
    board(s) {
      const { g, w, l, o, fh, gy } = s;
      wall(s, o.wall);
      const [n, cw] = cells(w, 16);
      for (let f = 0; f < l.floors; f++) {
        const y = f ? gy - f * fh + 4 : gy + 10, wh = f ? fh - 8 : GROUND - 14;
        for (let c = 0; c < n; c++) {
          g.fillStyle = (c + f) % 2 ? '#5a4a34' : '#54452f';
          g.fillRect(c * cw + 1.6, y, cw - 3.2, wh);
        }
      }
      course(s, 0, 2.4, o.trim, 1.4);
    }
  };

  // Shop windows between the piers, some lit, with a transom above
  function shopfronts(s, n, cw) {
    const { g, w, h, gy, rnd, o } = s;
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(0, gy + 2, w, GROUND);
    if (s.end) return;
    for (let c = 0; c < n; c++) {
      const x = c * cw + 1.8, ww = cw - 3.6, on = rnd() < 0.4, door = rnd() < 0.5 ? 0.06 : 0.72;
      g.fillStyle = '#14181d';
      g.fillRect(x, gy + 10, ww, GROUND - 12);
      g.fillStyle = 'rgba(150,172,200,0.10)';
      g.fillRect(x, gy + 10, ww, 6);
      if (on) {
        s.glow('#b08a58', x + 0.6, gy + 17, ww - 1.2, GROUND - 22, 0.5 + rnd() * 0.3);
        // Shapes of things in the window
        for (let i = 0; i < 4; i++) s.glow('#1a1410', x + 2 + rnd() * (ww - 6), h - 12 - rnd() * 7, 2.6, 8, 0.4);
      }
      g.fillStyle = o.trim;
      g.fillRect(x, gy + 16, ww, 0.9);
      g.fillStyle = '#0f1114';
      g.fillRect(x + ww * door, gy + 16, 5, GROUND - 16);
      g.fillStyle = '#3a362f';
      g.fillRect(x, h - 5, ww, 5);
    }
    g.fillStyle = tone(o.trim, -0.15);
    for (let c = 0; c <= n; c++) g.fillRect(Math.max(0, Math.min(w - 2.4, c * cw - 1.2)), gy + 2, 2.4, GROUND);
    course(s, gy - 1, 3);
  }

  root.Facades = { LOOKS, GROUND, floorHeight, heightOf, paint, wallOf, lookOf };
})(typeof window !== 'undefined' ? window : globalThis);

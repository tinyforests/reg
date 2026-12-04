// Copy of tinyforests/gardenerandson assets/hand-drawn/garden.js (canonical there).
/*
 * A garden, by itself — the hand-drawn piece.
 * One long drawing, from the sky above the house down into the soil, joined by
 * a single brass thread. Everything is drawn from a fixed seed, so it looks the
 * same on every screen of the same width class.
 *
 * Two compositions of the same drawing:
 *   wide   (1000 units across) for screens 700px and up
 *   narrow ( 500 units across) for phones: one column of names, bigger
 *          handwriting, measurement boxes two to a row (six rows), and no ink-wobble
 *          filter (phones will not render a filter on something this tall)
 *
 * The fear section's bulldozer drives across as you scroll, with the city
 * skyline appearing behind it; seeds blow off the everlastings, out of the
 * frame, and back in at the bottom to settle in the seed head.
 *
 * GardenDrawing.mount(element) draws into element, re-drawing if the screen
 * crosses 700px, and fires "gardendrawing:mount" on the element each time.
 */
(function () {
  var BREAK = 700;

  var NAMES = ['themeda triandra', 'poa labillardierei', 'eucalyptus melliodora', 'bursaria spinosa', 'acacia acinacea', 'lomandra longifolia', 'dianella revoluta', 'chrysocephalum apiculatum', 'wahlenbergia communis', 'microlaena stipoides', 'rytidosperma', 'arthropodium strictum', 'bulbine bulbosa', 'hardenbergia violacea', 'kennedia prostrata', 'goodenia ovata', 'pimelea humilis', 'craspedia variabilis', 'pelargonium australe', 'xerochrysum viscosum', 'correa reflexa', 'allocasuarina verticillata', 'eucalyptus camaldulensis', 'leptorhynchos tenuifolius', 'austrostipa', 'thysanotus', 'burchardia umbellata', 'lobelia anceps', 'einadia nutans', 'carex appressa'];

  // Handwritten notes: [text, y in drawing units, left %, extra class, colour]
  var LAYOUTS = {
    wide: {
      W: 1000, H: 7600, night: [0.785, 0.84],
      trees: [[250, 760, 190, 5, 0.5], [540, 760, 230, 6, 0.45], [800, 760, 170, 5, 0.5]],
      house: 'M405 700L405 535L500 452L595 535L595 700M405 535L595 535M482 700L482 640L518 640L518 700M430 560h40v34h-40z',
      ground: [70, 930, 702],
      wall: { top: 1140, height: 880, cols: [[6, 41], [53, 41]], lines: 30, per: 4 },
      sage: [60, 2160, 940, 3350],
      tussocks: { bases: [140, 250, 330, 640, 760, 860, 420, 700], by: 3200, h: [140, 230] },
      flowers: [[200, 2560], [300, 2470], [520, 2640], [600, 2520], [810, 2600], [880, 2700]],
      correa: { dx: 0 },
      lilies: [[478, 3222, 225], [568, 3214, 195]], violets: [[192, 3214], [600, 3218], [795, 3210]],
      blush: [100, 3450, 900, 4450],
      bees: [[260, 3720], [640, 3660], [430, 3980], [770, 4120], [320, 4260]],
      butterflies: [[560, 3820], [820, 3760], [210, 4060]],
      wren: [640, 4300],
      grid: { gx: 115, gy: 4600, cs: 120, gap: 10, cols: 6, rows: 3 },
      fear: { ground: 5560, x0: 50, x1: 950, w: [34, 82], h: [70, 300], dozer: 1.1 },
      roots: { at: [[180, 6180], [420, 6170], [610, 6190], [860, 6175]], len: [120, 170] },
      rings: [[290, 6900, 9], [700, 6980, 8]],
      specks: [6250, 7580, 260],
      seed: [500, 7300, 150],
      thread: { x: 500, bodyEnd: 7000, spread: 170 },
      notes: [
        ['i was here', 140, 6, 'seq', '', 1.2],
        ['i was here', 52, 33, 'seq', '', 2.0],
        ['i was here', 238, 78, 'seq', '', 2.8],
        ['before the house', 728, 0, 'centre seq', '', 3.6],
        ['what the ground remembers', 1078, 6],
        ['what came back', 2234, 11],
        ['who visits', 3534, 15],
        ['how we are measured', 4545, 11.5],
        ['a record, kept year after year', 5016, 11.5, 'small'],
        ['what i fear', 5153, 8],
        ['what holds me together', 6800, 55, '', '#fff0dc'],
        ['and then it starts again', 7478, 0, 'centre', '#fff0dc']
      ]
    },
    narrow: {
      W: 500, H: 8490, night: [0.8163, 0.8539], ink: false,
      trees: [[80, 760, 130, 5, 0.5], [250, 760, 160, 6, 0.45], [420, 760, 120, 5, 0.5]],
      house: 'M155 700L155 535L250 452L345 535L345 700M155 535L345 535M232 700L232 640L268 640L268 700M180 560h40v34h-40z',
      ground: [30, 470, 702],
      wall: { top: 1140, height: 1000, cols: [[6, 88]], lines: 34, per: 3 },
      sage: [20, 2210, 480, 3720],
      tussocks: { bases: [70, 170, 270, 370, 450, 120, 330], by: 3560, h: [110, 170] },
      flowers: [[90, 2560], [190, 2470], [300, 2620], [410, 2520]],
      correa: { dx: -200 },
      lilies: [[222, 3580, 200], [415, 3572, 175]], violets: [[60, 3592], [302, 3598]],
      blush: [30, 3820, 470, 4960],
      bees: [[120, 4020], [360, 3990], [230, 4300], [400, 4560], [140, 4780]],
      butterflies: [[310, 4140], [110, 4480], [300, 4700]],
      wren: [360, 4880],
      grid: { gx: 50, gy: 5160, cs: 190, gap: 20, cols: 2, rows: 6 },
      fear: { ground: 6930, x0: 20, x1: 480, w: [22, 52], h: [60, 280], dozer: 0.8 },
      roots: { at: [[70, 7070], [190, 7060], [310, 7080], [430, 7065]], len: [90, 130] },
      rings: [[140, 7720, 8], [360, 7800, 7]],
      specks: [7150, 8470, 200],
      seed: [250, 8220, 110],
      thread: { x: 250, bodyEnd: 7920, spread: 110 },
      notes: [
        ['i was here', 318, 2, 'seq', '', 1.2],
        ['i was here', 228, 37, 'seq', '', 2.0],
        ['i was here', 380, 73, 'seq', '', 2.8],
        ['before the house', 728, 0, 'centre seq', '', 3.6],
        ['what the ground remembers', 1080, 6],
        ['what came back', 2270, 8],
        ['who visits', 3880, 12],
        ['how we are measured', 5085, 8],
        ['a record, kept year after year', 6440, 8, 'small'],
        ['what i fear', 6560, 8],
        ['what holds me together', 7600, 30, '', '#fff0dc'],
        ['and then it starts again', 8415, 0, 'centre', '#fff0dc']
      ]
    }
  };

  function build(L) {
    var s = 20261201;
    var rnd = function () { s = (s + 0x6D2B79F5) | 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    var R = function (a, b) { return a + (b - a) * rnd(); };
    var f = function (n) { return n.toFixed(1); };
    var q = function (n) { return Math.round(n * 10) / 10; };
    var C = function (cx, cy, r) { return 'M' + f(cx - r) + ' ' + f(cy) + 'a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(2 * r) + ' 0a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(-2 * r) + ' 0'; };
    var E = function (cx, cy, rx, ry) { return 'M' + f(cx - rx) + ' ' + f(cy) + 'a' + f(rx) + ' ' + f(ry) + ' 0 1 0 ' + f(2 * rx) + ' 0a' + f(rx) + ' ' + f(ry) + ' 0 1 0 ' + f(-2 * rx) + ' 0'; };
    function branch(out, x, y, len, ang, depth, spread) {
      var x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      out.push('M' + f(x) + ' ' + f(y) + 'Q' + f((x + x2) / 2 + R(-7, 7)) + ' ' + f((y + y2) / 2 + R(-7, 7)) + ' ' + f(x2) + ' ' + f(y2));
      if (depth <= 0) return;
      var n = rnd() < 0.4 ? 3 : 2;
      for (var i = 0; i < n; i++) branch(out, x2, y2, len * R(0.62, 0.8), ang + R(-spread, spread), depth - 1, spread);
    }
    function torn(x0, y0, x1, y1) {
      var p = [], x, y;
      for (x = x0; x <= x1; x += 11) p.push([x, y0 + R(-4, 4) + (rnd() < 0.06 ? R(4, 12) : 0)]);
      for (y = y0; y <= y1; y += 11) p.push([x1 + R(-4, 4) - (rnd() < 0.06 ? R(4, 10) : 0), y]);
      for (x = x1; x >= x0; x -= 11) p.push([x, y1 + R(-4, 4) - (rnd() < 0.06 ? R(4, 12) : 0)]);
      for (y = y1; y >= y0; y -= 11) p.push([x0 + R(-4, 4) + (rnd() < 0.06 ? R(4, 10) : 0), y]);
      return 'M' + p.map(function (q) { return f(q[0]) + ' ' + f(q[1]); }).join('L') + 'Z';
    }
    var d = {};

    // The house, and the woodland that was there first
    var old = [];
    L.trees.forEach(function (t) { branch(old, t[0], t[1], t[2], -Math.PI / 2 + R(-0.1, 0.1), t[3], t[4]); });
    // (the calls above only keep the main random sequence steady; the eucalypts below have their own seed)
    var ts = 4242, trnd = function () { ts = (ts * 16807) % 2147483647; return (ts - 1) / 2147483646; };
    var TR = function (a, b) { return a + (b - a) * trnd(); };
    var lv = [[], [], [], []], leaves = [], leafScale = L.W < 800 ? 0.8 : 1;
    function leafAt(x, y, dir) {
      var a = dir + TR(-0.7, 0.7), l = TR(13, 24) * leafScale, w = l * 0.17, dx = Math.cos(a) * l, dy = Math.sin(a) * l, nx = -Math.sin(a), ny = Math.cos(a);
      leaves.push('M' + f(x) + ' ' + f(y) + 'Q' + f(x + dx * 0.5 - nx * w) + ' ' + f(y + dy * 0.5 - ny * w) + ' ' + f(x + dx) + ' ' + f(y + dy) + 'Q' + f(x + dx * 0.5 + nx * w) + ' ' + f(y + dy * 0.5 + ny * w) + ' ' + f(x) + ' ' + f(y) + 'Z');
    }
    function grow(x, y, len, ang, dep, maxDep, spread) {
      var x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len, bend = TR(-0.16, 0.16) * len;
      lv[Math.min(dep, 3)].push('M' + f(x) + ' ' + f(y) + 'Q' + f((x + x2) / 2 - Math.sin(ang) * bend) + ' ' + f((y + y2) / 2 + Math.cos(ang) * bend) + ' ' + f(x2) + ' ' + f(y2));
      if (dep >= maxDep || len < 10) {
        var n = 4 + Math.floor(trnd() * 4);
        for (var k = 0; k < n; k++) leafAt(x2 + TR(-4, 4), y2 + TR(-3, 3), Math.PI / 2 + TR(-1.1, 1.1));
        return;
      }
      var kids = dep === 0 ? 2 : (trnd() < 0.35 ? 3 : 2);
      for (var i = 0; i < kids; i++) {
        var na = ang + TR(-spread, spread) * (dep === 0 ? 1.3 : 1);
        na = -Math.PI / 2 + (na + Math.PI / 2) * 0.9; // keep the crown reaching up
        grow(x2, y2, len * TR(0.62, 0.8), na, dep + 1, maxDep, spread);
      }
      if (dep >= 2 && trnd() < 0.5) leafAt(x2, y2, Math.PI / 2 + TR(-1.2, 1.2));
    }
    L.trees.forEach(function (t) { grow(t[0], t[1], t[2] * 0.95, -Math.PI / 2 + TR(-0.08, 0.08), 0, t[3], t[4]); });
    d.treeTrunk = lv[0].join(''); d.treeLimbs = lv[1].join(''); d.treeBranches = lv[2].join(''); d.oldTrees = lv[3].join(''); d.treeLeaves = leaves.join('');
    d.house = L.house;
    d.ground = 'M' + L.ground[0] + ' ' + L.ground[2];
    for (var gx0 = L.ground[0] + 20; gx0 <= L.ground[1]; gx0 += 20) d.ground += 'L' + gx0 + ' ' + f(L.ground[2] + R(-3, 3));

    // The wall of remembered names
    function wall() {
      var lines = [];
      for (var i = 0; i < L.wall.lines; i++) {
        var words = [];
        for (var j = 0; j < L.wall.per; j++) words.push({ t: NAMES[Math.floor(rnd() * NAMES.length)], g: rnd() < 0.07 });
        lines.push(words);
      }
      return lines;
    }
    d.walls = L.wall.cols.map(function () { return wall(); });

    // What came back
    d.sage = torn(L.sage[0], L.sage[1], L.sage[2], L.sage[3]);
    var tus = [];
    L.tussocks.bases.forEach(function (bx) {
      var by = L.tussocks.by + R(-40, 60), h = R(L.tussocks.h[0], L.tussocks.h[1]);
      for (var i = 0; i < 30; i++) {
        var a = -Math.PI / 2 + R(-1.0, 1.0), len = h * R(0.55, 1.05), sx = bx + R(-14, 14);
        tus.push('M' + f(sx) + ' ' + f(by) + 'Q' + f(sx + Math.cos(a) * len * 0.25) + ' ' + f(by - len * 0.75) + ' ' + f(sx + Math.cos(a) * len) + ' ' + f(by + Math.sin(a) * len * 0.85));
      }
    });
    d.tussocks = tus.join('');

    // Chocolate lilies (Arthropodium strictum) standing out of the grass, and native violets (Viola hederacea) low in it.
    // Their own seed, so the rest of the drawing is unchanged.
    var ls = 3131, lr = function () { ls = (ls * 16807) % 2147483647; return (ls - 1) / 2147483646; };
    var LR = function (a, b) { return a + (b - a) * lr(); };
    var lilyStems = [], lilyFlowers = [], vLeaves = [], vFlowers = [], vEyes = [];
    function petal(out, x, y, a, l, w) {
      var dx = Math.cos(a) * l, dy = Math.sin(a) * l, nx = -Math.sin(a) * w, ny = Math.cos(a) * w;
      out.push('M' + f(x) + ' ' + f(y) + 'Q' + f(x + dx * 0.5 - nx) + ' ' + f(y + dy * 0.5 - ny) + ' ' + f(x + dx) + ' ' + f(y + dy) + 'Q' + f(x + dx * 0.5 + nx) + ' ' + f(y + dy * 0.5 + ny) + ' ' + f(x) + ' ' + f(y) + 'Z');
    }
    (L.lilies || []).forEach(function (li) {
      var x = li[0], by = li[1], h = li[2], tx = x + LR(-14, 14), ty = by - h;
      lilyStems.push('M' + f(x) + ' ' + f(by) + 'Q' + f(x + LR(-10, 10)) + ' ' + f(by - h * 0.55) + ' ' + f(tx) + ' ' + f(ty));
      for (var k = 0; k < 4; k++) { // a few grassy leaves at the base
        var la = -Math.PI / 2 + LR(-0.7, 0.7), ll = LR(30, 60);
        lilyStems.push('M' + f(x) + ' ' + f(by) + 'Q' + f(x + Math.cos(la) * ll * 0.4) + ' ' + f(by - ll * 0.7) + ' ' + f(x + Math.cos(la) * ll) + ' ' + f(by + Math.sin(la) * ll * 0.8));
      }
      var n = 4 + Math.floor(lr() * 2);
      for (var i = 0; i < n; i++) {
        var t = 0.62 + i * 0.09, sx = x + (tx - x) * t, sy = by - h * t, side = i % 2 ? 1 : -1;
        var fx = sx + side * LR(9, 14), fy = sy + LR(4, 9);
        lilyStems.push('M' + f(sx) + ' ' + f(sy) + 'Q' + f(sx + side * 8) + ' ' + f(sy - 6) + ' ' + f(fx) + ' ' + f(fy - 5));
        for (var j = 0; j < 6; j++) petal(lilyFlowers, fx, fy - 5, Math.PI / 2 + (j - 2.5) * 0.42 + LR(-0.08, 0.08), LR(9, 12), 2.6);
      }
    });
    (L.violets || []).forEach(function (v) {
      var vx = v[0], vy = v[1];
      for (var k = 0; k < 8; k++) { var lx = vx + LR(-24, 24), ly = vy + LR(-2, 4); petal(vLeaves, lx, ly, -Math.PI / 2 + LR(-0.9, 0.9), LR(8, 12), LR(4.5, 6)); }
      for (var m = 0; m < 3; m++) {
        var fx = vx + LR(-18, 18), fy = vy - LR(8, 16);
        lilyStems.push('M' + f(fx) + ' ' + f(fy) + 'Q' + f(fx + LR(-4, 4)) + ' ' + f(fy + 6) + ' ' + f(vx + LR(-8, 8)) + ' ' + f(vy));
        [-1.95, -1.2, 2.75, 0.4, 1.57].forEach(function (a, j) { petal(vFlowers, fx, fy, a + LR(-0.1, 0.1), j === 4 ? 7.5 : 6, 2.6); });
        vEyes.push(C(fx, fy, 1.6));
      }
    });
    d.lilyStems = lilyStems.join(''); d.lilyFlowers = lilyFlowers.join(''); d.violetLeaves = vLeaves.join(''); d.violetFlowers = vFlowers.join(''); d.violetEyes = vEyes.join('');
    var stems = [], petals = [], centres = [], correa = [];
    L.flowers.forEach(function (p) {
      var cx = p[0], cy = p[1];
      stems.push('M' + f(cx) + ' ' + f(cy + 8) + 'Q' + f(cx + R(-20, 20)) + ' ' + f(cy + 160) + ' ' + f(cx + R(-10, 10)) + ' ' + f(cy + R(330, 420)));
      for (var i = 0; i < 16; i++) { var a = (i / 16) * Math.PI * 2 + R(-0.08, 0.08); petals.push('M' + f(cx + Math.cos(a) * 9) + ' ' + f(cy + Math.sin(a) * 9) + 'L' + f(cx + Math.cos(a) * R(21, 26)) + ' ' + f(cy + Math.sin(a) * R(21, 26))); }
      centres.push(C(cx, cy, 7));
    });
    var cdx = L.correa.dx;
    stems.push('M' + (430 + cdx) + ' 2330Q' + (470 + cdx) + ' 2300 ' + (520 + cdx) + ' 2340Q' + (560 + cdx) + ' 2370 ' + (590 + cdx) + ' 2335');
    [[455, 2318], [495, 2326], [540, 2352], [575, 2345]].forEach(function (p) { var x = p[0] + cdx; correa.push('M' + f(x - 5) + ' ' + f(p[1]) + 'L' + f(x - 7) + ' ' + f(p[1] + 34) + 'L' + f(x + 7) + ' ' + f(p[1] + 34) + 'L' + f(x + 5) + ' ' + f(p[1]) + 'Z'); });
    d.stems = stems.join(''); d.petals = petals.join(''); d.centres = centres.join(''); d.correa = correa.join('');

    // Who visits
    d.blush = torn(L.blush[0], L.blush[1], L.blush[2], L.blush[3]);
    var bees = [], beeBodies = [], flights = [], butterflies = [];
    var beeAt = L.bees;
    beeAt.forEach(function (p) {
      var x = p[0], y = p[1];
      beeBodies.push(E(x, y, 8, 5));
      bees.push('M' + f(x - 1) + ' ' + f(y - 5) + 'v10M' + f(x + 3) + ' ' + f(y - 5) + 'v10' + C(x - 2, y - 9, 5) + C(x + 4, y - 9, 5));
    });
    for (var bi = 0; bi < beeAt.length - 1; bi++) {
      var a0 = beeAt[bi], b0 = beeAt[bi + 1];
      flights.push('M' + a0[0] + ' ' + a0[1] + 'C' + f(a0[0] + R(-160, 160)) + ' ' + f(a0[1] + R(-120, 120)) + ' ' + f(b0[0] + R(-160, 160)) + ' ' + f(b0[1] + R(-120, 120)) + ' ' + b0[0] + ' ' + b0[1]);
    }
    L.butterflies.forEach(function (p) {
      var x = p[0], y = p[1];
      butterflies.push('M' + x + ' ' + y + 'C' + (x - 26) + ' ' + (y - 34) + ' ' + (x - 40) + ' ' + (y - 4) + ' ' + x + ' ' + y + 'C' + (x + 26) + ' ' + (y - 34) + ' ' + (x + 40) + ' ' + (y - 4) + ' ' + x + ' ' + y + 'C' + (x - 20) + ' ' + (y + 24) + ' ' + (x - 30) + ' ' + (y + 6) + ' ' + x + ' ' + y + 'C' + (x + 20) + ' ' + (y + 24) + ' ' + (x + 30) + ' ' + (y + 6) + ' ' + x + ' ' + y + 'M' + x + ' ' + (y - 4) + 'l-6 -14M' + x + ' ' + (y - 4) + 'l6 -14');
    });
    d.bees = bees.join(''); d.beeBodies = beeBodies.join(''); d.flights = flights.join(''); d.butterflies = butterflies.join('');
    var wx = L.wren[0], wy = L.wren[1];
    d.wren = C(wx, wy, 13) + 'M' + (wx - 9) + ' ' + (wy - 6) + 'L' + (wx - 26) + ' ' + (wy - 44) + 'M' + (wx - 4) + ' ' + (wy + 12) + 'l-2 16M' + (wx + 4) + ' ' + (wy + 12) + 'l1 16M' + (wx + 22) + ' ' + (wy - 12) + 'l9 2';
    d.wrenHead = C(wx + 14, wy - 12, 8);

    // How we are measured (patterns drawn on a 120-unit cell, scaled by u)
    var G = L.grid, gx = G.gx, gy = G.gy, cs = G.cs, gap = G.gap, u = cs / 120;
    var gridFrame = [], gridInk = [], gridGreen = [], gridX = [];
    for (var row = 0; row < G.rows; row++) for (var col = 0; col < G.cols; col++) {
      var x = gx + col * (cs + gap), y = gy + row * (cs + gap), cx = x + cs / 2, cy = y + cs / 2, k, i, j, t, dd;
      gridFrame.push('M' + x + ' ' + y + 'h' + cs + 'v' + cs + 'h' + -cs + 'z');
      gridX.push('M' + (x - 4) + ' ' + (y - 4) + 'l8 8M' + (x + 4) + ' ' + (y - 4) + 'l-8 8');
      var out = (row * 6 + col) % 5 === 2 ? gridGreen : gridInk;
      var kind = (col * 3 + row * 5) % 8;
      if (kind === 0) for (k = 1; k <= 5; k++) out.push('M' + q(x + k * 10 * u) + ' ' + q(y + k * 10 * u) + 'h' + q(cs - k * 20 * u) + 'v' + q(cs - k * 20 * u) + 'h' + -q(cs - k * 20 * u) + 'z');
      if (kind === 1) for (k = -cs; k < cs; k += 9 * u) out.push('M' + f(Math.max(x, x + k)) + ' ' + f(Math.max(y, y - k)) + 'L' + f(Math.min(x + cs, x + cs + k)) + ' ' + f(Math.min(y + cs, y + cs - k)));
      if (kind === 2) for (i = 1; i < 7; i++) for (j = 1; j < 7; j++) out.push(C(x + i * 17 * u, y + j * 17 * u, 1.6 * u));
      if (kind === 3) { for (k = 18; k <= 110; k += 15) out.push('M' + x + ' ' + q(y + cs - k * u) + 'A' + q(k * u) + ' ' + q(k * u) + ' 0 0 1 ' + q(x + k * u) + ' ' + (y + cs)); for (i = 0; i <= 6; i++) { t = (i / 6) * Math.PI / 2; out.push('M' + x + ' ' + (y + cs) + 'L' + f(x + Math.sin(t) * 110 * u) + ' ' + f(y + cs - Math.cos(t) * 110 * u)); } }
      if (kind === 4) { dd = 'M' + cx + ' ' + cy; for (t = 0; t < 26; t += 0.3) dd += 'L' + f(cx + Math.cos(t) * t * 1.9 * u) + ' ' + f(cy + Math.sin(t) * t * 1.9 * u); out.push(dd); }
      if (kind === 5) for (k = 8; k <= 52; k += 9) out.push(C(cx, cy, k * u));
      if (kind === 6) for (j = 1; j < 8; j++) { dd = 'M' + q(x + 8 * u) + ' ' + q(y + j * 15 * u); for (i = 8; i <= 112; i += 4) dd += 'L' + q(x + i * u) + ' ' + f(y + j * 15 * u + Math.sin(i / 7) * 4 * u); out.push(dd); }
      if (kind === 7) for (i = 1; i < 6; i++) for (j = 1; j < 6; j++) { var px = q(x + i * 20 * u), py = q(y + j * 20 * u), m = q(4 * u); out.push('M' + q(px - m) + ' ' + q(py - m) + 'l' + 2 * m + ' ' + 2 * m + 'M' + q(px + m) + ' ' + q(py - m) + 'l' + -2 * m + ' ' + 2 * m); }
    }
    var gw = G.cols * cs + (G.cols - 1) * gap, gh = G.rows * cs + (G.rows - 1) * gap;
    d.gridFrame = gridFrame.join(''); d.gridInk = gridInk.join(''); d.gridGreen = gridGreen.join(''); d.gridX = gridX.join('');
    d.gridOuter = 'M' + (gx - 18) + ' ' + (gy - 18) + 'h' + (gw + 36) + 'v' + (gh + 36) + 'h' + -(gw + 36) + 'z';

    // What i fear: a city skyline (own seed, so the rest of the drawing is unchanged)
    var F = L.fear, ss = 7719, srnd = function () { ss = (ss * 16807) % 2147483647; return (ss - 1) / 2147483646; };
    var SR = function (a, b) { return a + (b - a) * srnd(); };
    var sky = [], bx = F.x0;
    while (bx < F.x1 - F.w[0]) {
      var bw = Math.min(SR(F.w[0], F.w[1]), F.x1 - bx), bh = SR(F.h[0], F.h[1]), top = F.ground - bh;
      sky.push('M' + f(bx) + ' ' + F.ground + 'V' + f(top) + 'H' + f(bx + bw) + 'V' + F.ground);
      if (srnd() < 0.25) sky.push('M' + f(bx + bw / 2) + ' ' + f(top) + 'v' + f(-SR(12, 34)));
      for (var wy = top + 12; wy < F.ground - 10; wy += 16) for (var wx = bx + 7; wx < bx + bw - 8; wx += 11) if (srnd() < 0.45) sky.push('M' + f(wx) + ' ' + f(wy) + 'h4');
      bx += bw + SR(0, 6);
    }
    d.skyline = sky.join('');
    // A bulldozer, drawn facing right with its tracks on the ground at (0,0); moved by scroll
    d.dozer = 'M0 -2H130C150 -2 150 -36 130 -36H0C-20 -36 -20 -2 0 -2Z' + C(8, -19, 11) + C(45, -19, 11) + C(85, -19, 11) + C(122, -19, 11) +
      'M5 -36V-70H125V-36M20 -70V-118H78V-70M30 -110H70V-80H30ZM100 -70V-100M95 -100H105M125 -50L170 -30M125 -66L170 -46M170 -92C186 -70 186 -20 168 0L178 0M170 -92L178 -92';

    // Underneath
    var roots = [], rings = [], specks = [], seed = [];
    L.roots.at.forEach(function (p) { branch(roots, p[0], p[1], R(L.roots.len[0], L.roots.len[1]), Math.PI / 2 + R(-0.25, 0.25), 6, 0.55); });
    L.rings.forEach(function (p) { for (var k = 1; k <= p[2]; k++) rings.push(C(p[0], p[1], k * 26)); });
    for (var si = 0; si < L.specks[2]; si++) specks.push(C(R(10, L.W - 10), R(L.specks[0], L.specks[1]), R(0.6, 1.7)));
    var sx = L.seed[0], sy = L.seed[1];
    for (var sj = 0; sj < 260; sj++) {
      var ang = R(0, Math.PI * 2), rr = Math.sqrt(rnd()) * L.seed[2] + 14, ln = R(5, 11);
      seed.push('M' + f(sx + Math.cos(ang) * rr) + ' ' + f(sy + Math.sin(ang) * rr) + 'l' + f(Math.cos(ang) * ln) + ' ' + f(Math.sin(ang) * ln));
    }
    d.roots = roots.join(''); d.rings = rings.join(''); d.specks = specks.join(''); d.seedHead = seed.join('');
    d.star = 'M' + (sx - 8) + ' ' + (sy - 8) + 'l16 16M' + (sx + 8) + ' ' + (sy - 8) + 'l-16 16M' + sx + ' ' + (sy - 15) + 'v30M' + (sx - 15) + ' ' + sy + 'h30';

    // One thread, from the door to the seed
    var T = L.thread, pts = [[T.x, 700], [T.x, 900]], ty;
    for (ty = 1250; ty <= 2050; ty += 400) pts.push([T.x + R(-12, 12), ty]);
    for (ty = 2450; ty <= T.bodyEnd; ty += 330) pts.push([T.x + R(-T.spread, T.spread), ty]);
    pts.push([sx, sy]);
    d.thread = 'M' + pts[0][0] + ' ' + pts[0][1];
    for (var pi = 0; pi < pts.length - 1; pi++) {
      var p0 = pts[Math.max(0, pi - 1)], p1 = pts[pi], p2 = pts[pi + 1], p3 = pts[Math.min(pts.length - 1, pi + 2)];
      d.thread += 'C' + f(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + f(p1[1] + (p2[1] - p0[1]) / 6) + ' ' + f(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + f(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + p2[0] + ' ' + p2[1];
    }
    return d;
  }

  // [key, fill, stroke, width, extra attributes]
  var LAYERS = [
    ['treeTrunk', 'none', '#5d5347', 5, 'opacity="0.85"'],
    ['treeLimbs', 'none', '#5d5347', 3, 'opacity="0.85"'],
    ['treeBranches', 'none', '#665c4f', 1.8, 'opacity="0.8"'],
    ['oldTrees', 'none', '#6f6556', 1, 'opacity="0.75"'],
    ['treeLeaves', '#8a9873', 'none', 0, 'opacity="0.72"'],
    ['house', 'none', '#2a2620', 2.4],
    ['ground', 'none', '#2a2620', 1, 'stroke-dasharray="2 7" opacity="0.6"'],
    ['sage', '#e3e6cf', '#c9ccb2', 1],
    ['tussocks', 'none', '#55603f', 1, 'opacity="0.85"'],
    ['violetLeaves', '#6f7f55', 'none', 0, 'opacity="0.85"'],
    ['lilyStems', 'none', '#55603f', 1],
    ['lilyFlowers', '#8e6aa6', '#5e4473', 0.5],
    ['violetFlowers', '#7a63b8', '#56468a', 0.4],
    ['violetEyes', '#fff0dc', 'none', 0],
    ['stems', 'none', '#55603f', 1.1],
    ['petals', 'none', '#c49a3a', 1.6],
    ['centres', '#c49a3a', '#8a6a24', 0.8],
    ['correa', '#b0614a', '#7d3f2e', 0.8],
    ['blush', '#f1dfd2', '#dcc5b5', 1],
    ['flights', 'none', '#2a2620', 0.9, 'stroke-dasharray="1 6" opacity="0.7"'],
    ['bees', 'none', '#2a2620', 1.1],
    ['beeBodies', '#d9a43c', '#2a2620', 1],
    ['butterflies', 'none', '#9A6A4F', 1.2],
    ['wren', 'none', '#2a2620', 1.4],
    ['wrenHead', '#4f7aa6', '#2a2620', 1],
    ['gridFrame', 'none', '#2a2620', 1, 'opacity="0.7"'],
    ['gridOuter', 'none', '#2a2620', 1, 'stroke-dasharray="4 5" opacity="0.6"'],
    ['gridInk', 'none', '#2a2620', 0.8, 'opacity="0.8"'],
    ['gridGreen', 'none', '#7C9A52', 1],
    ['gridX', 'none', '#9A6A4F', 1.2],
    ['skyline', 'none', '#2a2620', 1, 'clip-path="url(#gd-skyclip)"'],
    ['dozer', 'none', '#2a2620', 1.6, 'class="gd-dozer"'],
    ['roots', 'none', '#fff0dc', 1.2, 'opacity="0.5"'],
    ['rings', 'none', '#fff0dc', 0.8, 'opacity="0.22"'],
    ['specks', '#fff0dc', 'none', 0, 'opacity="0.35"'],
    ['seedHead', 'none', '#f6e7c1', 1.7, 'opacity="0.95"']
  ];

  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  function render(el, name) {
    var L = LAYOUTS[name], W = L.W, H = L.H, d = build(L);
    var pct = function (y) { return (y / H * 100).toFixed(3) + '%'; };
    var svg = '<svg class="gd-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMin meet" aria-hidden="true" focusable="false">' +
      '<defs><linearGradient id="gd-sky" x1="0" y1="0" x2="0" y2="' + H + '" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0" stop-color="#fff0dc"/><stop offset="' + L.night[0] + '" stop-color="#fff0dc"/><stop offset="' + L.night[1] + '" stop-color="#2b3024"/><stop offset="1" stop-color="#1c2017"/></linearGradient>' +
      '<radialGradient id="gd-glow"><stop offset="0" stop-color="#f6e7c1" stop-opacity=".28"/><stop offset="1" stop-color="#f6e7c1" stop-opacity="0"/></radialGradient>' +
      '<clipPath id="gd-skyclip"><rect class="gd-skyrect" x="0" y="0" width="' + W + '" height="' + H + '"/></clipPath>' +
      '<filter id="gd-ink" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter></defs>' +
      '<rect width="' + W + '" height="' + H + '" fill="url(#gd-sky)"/>' +
      '<g' + (L.ink === false ? '' : ' filter="url(#gd-ink)"') + ' class="gd-layers" fill="none" stroke-linecap="round" stroke-linejoin="round">';
    // The eucalypts sit outside the ink filter: their thick lines tear under it, and they are already hand-curved.
    var TREES = { treeTrunk: 1, treeLimbs: 1, treeBranches: 1, oldTrees: 1, treeLeaves: 1 };
    var pathOf = function (Ly) { return '<path data-layer="' + Ly[0] + '" d="' + d[Ly[0]] + '" fill="' + Ly[1] + '" stroke="' + Ly[2] + '" stroke-width="' + Ly[3] + '" ' + (Ly[4] || '') + '/>'; };
    LAYERS.forEach(function (Ly) { if (!TREES[Ly[0]]) svg += pathOf(Ly); });
    svg += '</g><g class="gd-trees" fill="none" stroke-linecap="round" stroke-linejoin="round">';
    LAYERS.forEach(function (Ly) { if (TREES[Ly[0]]) svg += pathOf(Ly); });
    var seedGlyph = '<path d="M0 0V-10M0 -10L-5 -15M0 -10V-17M0 -10L5 -15M0 -10L-6 -11M0 -10L6 -11" stroke="#d2b065" stroke-width="1.2" stroke-linecap="round" fill="none"/><circle cx="0" cy="1" r="2" fill="#c49a3a"/>';
    var seeds = '';
    for (var si = 0; si < L.flowers.length * 2; si++) seeds += '<g class="gd-seedfly" opacity="0">' + seedGlyph + '</g>';
    svg += '</g><g class="gd-seeds">' + seeds + '</g><path class="gd-thread" d="' + d.thread + '" fill="none" stroke="#B49A63" stroke-width="1.4" stroke-linecap="round" opacity="0.9"/>' +
      '<circle cx="' + L.seed[0] + '" cy="' + L.seed[1] + '" r="' + (L.seed[2] + 40) + '" fill="url(#gd-glow)"/>' +
      '<path d="' + d.star + '" stroke="#c9573d" stroke-width="2.6" stroke-linecap="round"/><circle cx="' + L.seed[0] + '" cy="' + L.seed[1] + '" r="4" fill="#c9573d"/></svg>';

    var walls = L.wall.cols.map(function (c, i) {
      return '<div class="gd-wall" aria-hidden="true" style="top:' + pct(L.wall.top) + ';left:' + c[0] + '%;width:' + c[1] + '%;height:' + pct(L.wall.height) + '">' +
        d.walls[i].map(function (ws) { return '<div>' + ws.map(function (w) { return '<span' + (w.g ? ' class="gd-green"' : '') + '>' + esc(w.t) + ',</span>'; }).join('  ') + '</div>'; }).join('') + '</div>';
    }).join('');
    var notes = L.notes.map(function (n) {
      var cls = 'gd-note' + (n[3] ? ' gd-' + n[3] : '');
      cls = 'gd-note' + (n[3] ? ' ' + n[3].split(' ').map(function (c) { return 'gd-' + c; }).join(' ') : '');
      return '<p class="' + cls + '" style="top:' + pct(n[1]) + ';left:' + n[2] + '%' + (n[4] ? ';color:' + n[4] : '') + (n[5] ? ';--d:' + n[5] + 's' : '') + '">' + esc(n[0]) + '</p>';
    }).join('');

    el.classList.add('gd');
    el.classList.toggle('gd-narrow', name === 'narrow');
    el.style.aspectRatio = W + ' / ' + H;
    el.innerHTML = svg + walls + notes;
    el.setAttribute('data-layout', name);
    var srn = 99, sr = function () { srn = (srn * 16807) % 2147483647; return (srn - 1) / 2147483646; };
    var seedList = [].slice.call(el.querySelectorAll('.gd-seedfly')).map(function (g, i) {
      var fl = L.flowers[i % L.flowers.length], a = sr() * Math.PI * 2, rr = L.seed[2] * (0.35 + sr() * 0.75);
      return { g: g, i: i, fx: fl[0] + (sr() - 0.5) * 20, fy: fl[1] - 6, out: fl[1] - 120 - sr() * 220,
        tx: L.seed[0] + Math.cos(a) * rr, ty: L.seed[1] + Math.sin(a) * rr, iny: L.seed[1] - 380 + sr() * 260, ph: sr() * 6 };
    });
    dozerRefs = { el: el, L: L, dozer: el.querySelector('.gd-dozer'), rect: el.querySelector('.gd-skyrect'), seeds: seedList };
    moveDozer();
    el.dispatchEvent(new CustomEvent('gardendrawing:mount', { detail: { layout: name, width: W, height: H } }));
  }

  // The bulldozer drives across as its part of the drawing scrolls past; the city follows behind it.
  var dozerRefs = null, dozerTick = false, still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function moveDozer() {
    dozerTick = false;
    var R = dozerRefs; if (!R || !R.dozer) return;
    var F = R.L.fear, r = R.el.getBoundingClientRect(), scale = r.width / R.L.W, vh = innerHeight;
    var p = still ? 1 : Math.max(0, Math.min(1, (vh * 0.9 - (r.top + F.ground * scale)) / (vh * 0.65)));
    var from = F.x0 - 210 * F.dozer, to = F.x1 + 30, x = from + (to - from) * p;
    R.dozer.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + F.ground + ') scale(' + F.dozer + ')');
    R.rect.setAttribute('width', Math.max(0, x).toFixed(1));

    // Seeds blow off the everlastings and out of the frame, then blow back in at the bottom and settle in the seed head.
    var L = R.L, W = L.W, clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; }, ease = function (v) { return v * v * (3 - 2 * v); };
    var flowerY = L.flowers.reduce(function (m, f) { return Math.min(m, f[1]); }, 1e9);
    var pOut = still ? 1 : clamp((vh * 0.62 - (r.top + flowerY * scale)) / (vh * 0.55));
    var pIn = still ? 1 : clamp((vh * 1.05 - (r.top + L.seed[1] * scale)) / (vh * 0.5));
    R.seeds.forEach(function (s, i) {
      var po = clamp(pOut * 1.5 - i * 0.04), pi = clamp(pIn * 1.5 - (R.seeds.length - i) * 0.03), x, y, rot, show;
      if (pi > 0) {
        var e = ease(pi);
        x = -40 + (s.tx + 40) * e; y = s.iny + (s.ty - s.iny) * e + Math.sin(pi * 7 + s.ph) * 22 * (1 - e);
        rot = Math.sin(pi * 9 + s.ph) * 40 * (1 - e); show = 1;
      } else if (po > 0 && po < 1) {
        var e2 = ease(po);
        x = s.fx + (W + 60 - s.fx) * e2; y = s.fy + (s.out - s.fy) * e2 + Math.sin(po * 8 + s.ph) * 18;
        rot = Math.sin(po * 10 + s.ph) * 45; show = 1;
      } else { x = s.fx; y = s.fy; rot = 0; show = 0; }
      s.g.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + rot.toFixed(1) + ') scale(' + (W < 800 ? 1.1 : 1.3) + ')');
      s.g.setAttribute('opacity', show);
    });
  }
  if (typeof addEventListener === 'function') {
    addEventListener('scroll', function () { if (!dozerTick) { dozerTick = true; requestAnimationFrame(moveDozer); } }, { passive: true });
    addEventListener('resize', function () { requestAnimationFrame(moveDozer); });
  }

  function pick(el) { return (el.clientWidth || innerWidth) < BREAK ? 'narrow' : 'wide'; }

  function mount(el) {
    var current = pick(el);
    render(el, current);
    var t;
    addEventListener('resize', function () {
      clearTimeout(t);
      t = setTimeout(function () { var next = pick(el); if (next !== current) { current = next; render(el, next); } }, 150);
    });
  }

  window.GardenDrawing = { mount: mount, layouts: LAYOUTS, LAYERS: LAYERS, build: build };
})();

/*
/* Copy of tinyforests/gardenerandson assets/hand-drawn/garden.js (canonical there). */
 * A garden, by itself — the Gardener & Son hand-drawn piece.
 * One long drawing, from the sky above the house down into the soil, joined by
 * a single brass thread. Everything is drawn from a fixed seed, so it looks the
 * same on every screen. See docs/HAND-DRAWN.md for the style rules.
 *
 * GardenDrawing.mount(element)  → draws into element (it becomes the scroll).
 */
(function () {
  var W = 1000, H = 7600;

  var NAMES = ['themeda triandra', 'poa labillardierei', 'eucalyptus melliodora', 'bursaria spinosa', 'acacia acinacea', 'lomandra longifolia', 'dianella revoluta', 'chrysocephalum apiculatum', 'wahlenbergia communis', 'microlaena stipoides', 'rytidosperma', 'arthropodium strictum', 'bulbine bulbosa', 'hardenbergia violacea', 'kennedia prostrata', 'goodenia ovata', 'pimelea humilis', 'craspedia variabilis', 'pelargonium australe', 'xerochrysum viscosum', 'correa reflexa', 'allocasuarina verticillata', 'eucalyptus camaldulensis', 'leptorhynchos tenuifolius', 'austrostipa', 'thysanotus', 'burchardia umbellata', 'lobelia anceps', 'einadia nutans', 'carex appressa'];

  // Handwritten notes: [text, y in drawing units, left %, extra class, colour]
  var NOTES = [
    ['i was here before the house', 860, 18],
    ['what the ground remembers', 2052, 6],
    ['what came back', 2234, 11],
    ['who visits', 3534, 15],
    ['how we are measured', 4545, 11.5],
    ['a record, kept year after year', 5016, 11.5, 'small'],
    ['what i fear', 5153, 20],
    ['being tidied', 5556, 20, 'small'],
    ['concrete', 5426, 62, 'small'],
    ['the blower', 5426, 78.5, 'small'],
    ['what holds me together', 6560, 57, '', '#fff0dc'],
    ['and then it starts again', 7478, 0, 'centre', '#fff0dc']
  ];

  function build() {
    var s = 20261201;
    var rnd = function () { s = (s + 0x6D2B79F5) | 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    var R = function (a, b) { return a + (b - a) * rnd(); };
    var f = function (n) { return n.toFixed(1); };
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
    branch(old, 250, 760, 190, -Math.PI / 2 + R(-0.1, 0.1), 5, 0.5);
    branch(old, 540, 760, 230, -Math.PI / 2 + R(-0.1, 0.1), 6, 0.45);
    branch(old, 800, 760, 170, -Math.PI / 2 + R(-0.1, 0.1), 5, 0.5);
    d.oldTrees = old.join('');
    d.house = 'M405 700L405 535L500 452L595 535L595 700M405 535L595 535M482 700L482 640L518 640L518 700M430 560h40v34h-40z';
    d.ground = 'M70 702';
    for (var gx0 = 90; gx0 <= 930; gx0 += 20) d.ground += 'L' + gx0 + ' ' + f(702 + R(-3, 3));

    // The wall of remembered names
    function wall() {
      var lines = [];
      for (var i = 0; i < 30; i++) {
        var words = [];
        for (var j = 0; j < 4; j++) words.push({ t: NAMES[Math.floor(rnd() * NAMES.length)], g: rnd() < 0.07 });
        lines.push(words);
      }
      return lines;
    }
    d.wallL = wall(); d.wallR = wall();

    // What came back
    d.sage = torn(60, 2160, 940, 3350);
    var tus = [];
    [140, 250, 330, 640, 760, 860, 420, 700].forEach(function (bx) {
      var by = 3200 + R(-40, 60), h = R(140, 230);
      for (var i = 0; i < 30; i++) {
        var a = -Math.PI / 2 + R(-1.0, 1.0), len = h * R(0.55, 1.05), sx = bx + R(-14, 14);
        tus.push('M' + f(sx) + ' ' + f(by) + 'Q' + f(sx + Math.cos(a) * len * 0.25) + ' ' + f(by - len * 0.75) + ' ' + f(sx + Math.cos(a) * len) + ' ' + f(by + Math.sin(a) * len * 0.85));
      }
    });
    d.tussocks = tus.join('');
    var stems = [], petals = [], centres = [], correa = [];
    [[200, 2560], [300, 2470], [520, 2640], [600, 2520], [810, 2600], [880, 2700]].forEach(function (p) {
      var cx = p[0], cy = p[1];
      stems.push('M' + f(cx) + ' ' + f(cy + 8) + 'Q' + f(cx + R(-20, 20)) + ' ' + f(cy + 160) + ' ' + f(cx + R(-10, 10)) + ' ' + f(cy + R(330, 420)));
      for (var i = 0; i < 16; i++) { var a = (i / 16) * Math.PI * 2 + R(-0.08, 0.08); petals.push('M' + f(cx + Math.cos(a) * 9) + ' ' + f(cy + Math.sin(a) * 9) + 'L' + f(cx + Math.cos(a) * R(21, 26)) + ' ' + f(cy + Math.sin(a) * R(21, 26))); }
      centres.push(C(cx, cy, 7));
    });
    stems.push('M430 2330Q470 2300 520 2340Q560 2370 590 2335');
    [[455, 2318], [495, 2326], [540, 2352], [575, 2345]].forEach(function (p) { correa.push('M' + f(p[0] - 5) + ' ' + f(p[1]) + 'L' + f(p[0] - 7) + ' ' + f(p[1] + 34) + 'L' + f(p[0] + 7) + ' ' + f(p[1] + 34) + 'L' + f(p[0] + 5) + ' ' + f(p[1]) + 'Z'); });
    d.stems = stems.join(''); d.petals = petals.join(''); d.centres = centres.join(''); d.correa = correa.join('');

    // Who visits
    d.blush = torn(100, 3450, 900, 4450);
    var bees = [], beeBodies = [], flights = [], butterflies = [];
    var beeAt = [[260, 3720], [640, 3660], [430, 3980], [770, 4120], [320, 4260]];
    beeAt.forEach(function (p) {
      var x = p[0], y = p[1];
      beeBodies.push(E(x, y, 8, 5));
      bees.push('M' + f(x - 1) + ' ' + f(y - 5) + 'v10M' + f(x + 3) + ' ' + f(y - 5) + 'v10' + C(x - 2, y - 9, 5) + C(x + 4, y - 9, 5));
    });
    for (var bi = 0; bi < beeAt.length - 1; bi++) {
      var a0 = beeAt[bi], b0 = beeAt[bi + 1];
      flights.push('M' + a0[0] + ' ' + a0[1] + 'C' + f(a0[0] + R(-160, 160)) + ' ' + f(a0[1] + R(-120, 120)) + ' ' + f(b0[0] + R(-160, 160)) + ' ' + f(b0[1] + R(-120, 120)) + ' ' + b0[0] + ' ' + b0[1]);
    }
    [[560, 3820], [820, 3760], [210, 4060]].forEach(function (p) {
      var x = p[0], y = p[1];
      butterflies.push('M' + x + ' ' + y + 'C' + (x - 26) + ' ' + (y - 34) + ' ' + (x - 40) + ' ' + (y - 4) + ' ' + x + ' ' + y + 'C' + (x + 26) + ' ' + (y - 34) + ' ' + (x + 40) + ' ' + (y - 4) + ' ' + x + ' ' + y + 'C' + (x - 20) + ' ' + (y + 24) + ' ' + (x - 30) + ' ' + (y + 6) + ' ' + x + ' ' + y + 'C' + (x + 20) + ' ' + (y + 24) + ' ' + (x + 30) + ' ' + (y + 6) + ' ' + x + ' ' + y + 'M' + x + ' ' + (y - 4) + 'l-6 -14M' + x + ' ' + (y - 4) + 'l6 -14');
    });
    d.bees = bees.join(''); d.beeBodies = beeBodies.join(''); d.flights = flights.join(''); d.butterflies = butterflies.join('');
    var wx = 640, wy = 4300;
    d.wren = C(wx, wy, 13) + 'M' + (wx - 9) + ' ' + (wy - 6) + 'L' + (wx - 26) + ' ' + (wy - 44) + 'M' + (wx - 4) + ' ' + (wy + 12) + 'l-2 16M' + (wx + 4) + ' ' + (wy + 12) + 'l1 16M' + (wx + 22) + ' ' + (wy - 12) + 'l9 2';
    d.wrenHead = C(wx + 14, wy - 12, 8);

    // How we are measured
    var gx = 115, gy = 4600, cs = 120, gap = 10;
    var gridFrame = [], gridInk = [], gridGreen = [], gridX = [];
    for (var row = 0; row < 3; row++) for (var col = 0; col < 6; col++) {
      var x = gx + col * (cs + gap), y = gy + row * (cs + gap), cx = x + cs / 2, cy = y + cs / 2, k, i, j, t, dd;
      gridFrame.push('M' + x + ' ' + y + 'h' + cs + 'v' + cs + 'h' + -cs + 'z');
      gridX.push('M' + (x - 4) + ' ' + (y - 4) + 'l8 8M' + (x + 4) + ' ' + (y - 4) + 'l-8 8');
      var out = (row * 6 + col) % 5 === 2 ? gridGreen : gridInk;
      var kind = (col * 3 + row * 5) % 8;
      if (kind === 0) for (k = 1; k <= 5; k++) out.push('M' + (x + k * 10) + ' ' + (y + k * 10) + 'h' + (cs - k * 20) + 'v' + (cs - k * 20) + 'h' + -(cs - k * 20) + 'z');
      if (kind === 1) for (k = -cs; k < cs; k += 9) out.push('M' + f(Math.max(x, x + k)) + ' ' + f(Math.max(y, y - k)) + 'L' + f(Math.min(x + cs, x + cs + k)) + ' ' + f(Math.min(y + cs, y + cs - k)));
      if (kind === 2) for (i = 1; i < 7; i++) for (j = 1; j < 7; j++) out.push(C(x + i * 17, y + j * 17, 1.6));
      if (kind === 3) { for (k = 18; k <= 110; k += 15) out.push('M' + x + ' ' + (y + cs - k) + 'A' + k + ' ' + k + ' 0 0 1 ' + (x + k) + ' ' + (y + cs)); for (i = 0; i <= 6; i++) { t = (i / 6) * Math.PI / 2; out.push('M' + x + ' ' + (y + cs) + 'L' + f(x + Math.sin(t) * 110) + ' ' + f(y + cs - Math.cos(t) * 110)); } }
      if (kind === 4) { dd = 'M' + cx + ' ' + cy; for (t = 0; t < 26; t += 0.3) dd += 'L' + f(cx + Math.cos(t) * t * 1.9) + ' ' + f(cy + Math.sin(t) * t * 1.9); out.push(dd); }
      if (kind === 5) for (k = 8; k <= 52; k += 9) out.push(C(cx, cy, k));
      if (kind === 6) for (j = 1; j < 8; j++) { dd = 'M' + (x + 8) + ' ' + (y + j * 15); for (i = 8; i <= cs - 8; i += 4) dd += 'L' + (x + i) + ' ' + f(y + j * 15 + Math.sin(i / 7) * 4); out.push(dd); }
      if (kind === 7) for (i = 1; i < 6; i++) for (j = 1; j < 6; j++) { var px = x + i * 20, py = y + j * 20; out.push('M' + (px - 4) + ' ' + (py - 4) + 'l8 8M' + (px + 4) + ' ' + (py - 4) + 'l-8 8'); }
    }
    var gw = 6 * cs + 5 * gap, gh = 3 * cs + 2 * gap;
    d.gridFrame = gridFrame.join(''); d.gridInk = gridInk.join(''); d.gridGreen = gridGreen.join(''); d.gridX = gridX.join('');
    d.gridOuter = 'M' + (gx - 18) + ' ' + (gy - 18) + 'h' + (gw + 36) + 'v' + (gh + 36) + 'h' + -(gw + 36) + 'z';

    // What i fear
    d.lawn = 'M200 5205h320v320h-320z';
    for (var ly = 5225; ly < 5525; ly += 20) d.lawn += 'M200 ' + ly + 'h320';
    d.concrete = 'M620 5300h100v100h-100z';
    for (var ck = 10; ck < 200; ck += 12) d.concrete += 'M' + Math.max(620, 620 + ck - 100) + ' ' + Math.min(5400, 5300 + ck) + 'L' + Math.min(720, 620 + ck) + ' ' + Math.max(5300, 5300 + ck - 100);
    d.blower = C(835, 5350, 42) + 'M877 5350h40M905 5336l18 -12M905 5364l18 12';

    // Underneath
    var roots = [], rings = [], specks = [], seed = [];
    [[180, 6180], [420, 6170], [610, 6190], [860, 6175]].forEach(function (p) { branch(roots, p[0], p[1], R(120, 170), Math.PI / 2 + R(-0.25, 0.25), 6, 0.55); });
    [[290, 6900, 9], [700, 6980, 8]].forEach(function (p) { for (var k = 1; k <= p[2]; k++) rings.push(C(p[0], p[1], k * 26)); });
    for (var si = 0; si < 260; si++) specks.push(C(R(10, 990), R(6250, 7580), R(0.6, 1.7)));
    for (var sj = 0; sj < 260; sj++) {
      var ang = R(0, Math.PI * 2), rr = Math.sqrt(rnd()) * 150 + 14, ln = R(5, 11);
      seed.push('M' + f(500 + Math.cos(ang) * rr) + ' ' + f(7300 + Math.sin(ang) * rr) + 'l' + f(Math.cos(ang) * ln) + ' ' + f(Math.sin(ang) * ln));
    }
    d.roots = roots.join(''); d.rings = rings.join(''); d.specks = specks.join(''); d.seedHead = seed.join('');

    // One thread, from the door to the seed
    var pts = [[500, 700], [500, 900]], ty;
    for (ty = 1250; ty <= 2050; ty += 400) pts.push([500 + R(-12, 12), ty]);
    for (ty = 2450; ty <= 7000; ty += 330) pts.push([500 + R(-170, 170), ty]);
    pts.push([500, 7300]);
    d.thread = 'M' + pts[0][0] + ' ' + pts[0][1];
    for (var pi = 0; pi < pts.length - 1; pi++) {
      var p0 = pts[Math.max(0, pi - 1)], p1 = pts[pi], p2 = pts[pi + 1], p3 = pts[Math.min(pts.length - 1, pi + 2)];
      d.thread += 'C' + f(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + f(p1[1] + (p2[1] - p0[1]) / 6) + ' ' + f(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + f(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + p2[0] + ' ' + p2[1];
    }
    return d;
  }

  // [key, fill, stroke, width, extra attributes]
  var LAYERS = [
    ['oldTrees', 'none', '#B49A63', 1.3, 'opacity="0.55"'],
    ['house', 'none', '#2a2620', 2.4],
    ['ground', 'none', '#2a2620', 1, 'stroke-dasharray="2 7" opacity="0.6"'],
    ['sage', '#e3e6cf', '#c9ccb2', 1],
    ['tussocks', 'none', '#55603f', 1, 'opacity="0.85"'],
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
    ['lawn', 'none', '#2a2620', 1],
    ['concrete', 'none', '#2a2620', 0.9, 'opacity="0.8"'],
    ['blower', 'none', '#9A6A4F', 1.6],
    ['roots', 'none', '#B49A63', 1.1, 'opacity="0.75"'],
    ['rings', 'none', '#fff0dc', 0.8, 'opacity="0.22"'],
    ['specks', '#fff0dc', 'none', 0, 'opacity="0.35"'],
    ['seedHead', 'none', '#fff0dc', 1, 'opacity="0.6"']
  ];

  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function pct(y) { return (y / H * 100).toFixed(3) + '%'; }

  function mount(el) {
    var d = build();
    var svg = '<svg class="gd-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMin meet" aria-hidden="true" focusable="false">' +
      '<defs><linearGradient id="gd-sky" x1="0" y1="0" x2="0" y2="' + H + '" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0" stop-color="#fff0dc"/><stop offset="0.785" stop-color="#fff0dc"/><stop offset="0.84" stop-color="#2b3024"/><stop offset="1" stop-color="#1c2017"/></linearGradient>' +
      '<filter id="gd-ink" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter></defs>' +
      '<rect width="' + W + '" height="' + H + '" fill="url(#gd-sky)"/>' +
      '<g filter="url(#gd-ink)" fill="none" stroke-linecap="round" stroke-linejoin="round">';
    LAYERS.forEach(function (L) {
      svg += '<path d="' + d[L[0]] + '" fill="' + L[1] + '" stroke="' + L[2] + '" stroke-width="' + L[3] + '" ' + (L[4] || '') + '/>';
    });
    svg += '</g><path class="gd-thread" d="' + d.thread + '" fill="none" stroke="#B49A63" stroke-width="1.4" stroke-linecap="round" opacity="0.9"/>' +
      '<path d="M496 7296l8 8M504 7296l-8 8M500 7292v16M492 7300h16" stroke="#b0614a" stroke-width="1.6"/></svg>';

    function wallHtml(lines, left) {
      return '<div class="gd-wall" aria-hidden="true" style="top:' + pct(1140) + ';left:' + left + '%;width:41%;height:' + pct(880) + '">' +
        lines.map(function (ws) { return '<div>' + ws.map(function (w) { return '<span' + (w.g ? ' class="gd-green"' : '') + '>' + esc(w.t) + ',</span>'; }).join('  ') + '</div>'; }).join('') + '</div>';
    }
    var notes = NOTES.map(function (n) {
      var cls = 'gd-note' + (n[3] ? ' gd-' + n[3] : '');
      return '<p class="' + cls + '" style="top:' + pct(n[1]) + ';left:' + n[2] + '%' + (n[4] ? ';color:' + n[4] : '') + '">' + esc(n[0]) + '</p>';
    }).join('');

    el.classList.add('gd');
    el.innerHTML = svg + wallHtml(d.wallL, 6) + wallHtml(d.wallR, 53) + notes;
  }

  window.GardenDrawing = { mount: mount, width: W, height: H };
})();

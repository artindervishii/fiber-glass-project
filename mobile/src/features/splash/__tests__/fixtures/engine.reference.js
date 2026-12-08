/* eslint-disable */
// The splash design hand-over's engine.js, kept verbatim below: the tests check the app's port
// (../../frame.ts) against it. Test-only, never bundled.
/* fiberglass-aa splash screen: geometry, timeline and frame renderer.
   One source of truth for the prototype page, the storyboard frames, the exported
   assets and motion-spec.json. Pure functions: frame(t) returns SVG markup and layer
   values for any time t, so every state can be scrubbed and reproduced.
   Works in the browser (window.FGSplash) and in Node (module.exports). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FGSplash = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var COLOR = {
    navy: '#0B1426', cyan: '#00C2E8', orange: '#FF8A00', white: '#FFFFFF',
    appLight: '#F5F7FA', appDark: '#0B1120', brandDark: '#141E33', ink: '#0B1426'
  };

  // ---------- math ----------
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function r2(v) { return Math.round(v * 100) / 100; }
  function r4(v) { return Math.round(v * 10000) / 10000; }
  function hexMix(a, b, t) {
    var pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    function ch(s) { return Math.round(lerp((pa >> s) & 255, (pb >> s) & 255, t)); }
    return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1).toUpperCase();
  }
  function bezier(x1, y1, x2, y2) {
    var cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    var cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    function fx(u) { return ((ax * u + bx) * u + cx) * u; }
    function fy(u) { return ((ay * u + by) * u + cy) * u; }
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      var lo = 0, hi = 1, u = x, i, e;
      for (i = 0; i < 40; i++) {
        e = fx(u) - x;
        if (Math.abs(e) < 1e-6) break;
        if (e < 0) lo = u; else hi = u;
        u = (lo + hi) / 2;
      }
      return fy(u);
    };
  }
  var CURVES = {
    standard: [0.4, 0, 0.2, 1],      // general purpose in-out
    emphasized: [0.2, 0, 0, 1],      // hand-off into the app: quick start, long settle
    inOut: [0.65, 0, 0.35, 1],       // symmetric moves (ring, lockup slide, drain)
    travel: [0.45, 0, 0.15, 1],      // light travelling down a fibre: gathers speed, eases into the core
    out: [0.16, 1, 0.3, 1],          // decelerate only
    back: [0.34, 1.56, 0.64, 1],     // slight overshoot when a core lands
    linear: [0, 0, 1, 1]
  };
  var EASE = {};
  Object.keys(CURVES).forEach(function (n) {
    EASE[n] = n === 'linear' ? clamp : bezier.apply(null, CURVES[n]);
  });
  function P(t, t0, dur, ease) {
    var x = dur > 0 ? (t - t0) / dur : (t >= t0 ? 1 : 0);
    return EASE[ease || 'linear'](clamp(x));
  }
  function cssEase(n) { return n === 'linear' ? 'linear' : 'cubic-bezier(' + CURVES[n].join(', ') + ')'; }

  // ---------- variants (durations in ms) ----------
  var VARIANTS = {
    first: { label: 'First launch', first: 40, stagger: 45, grow: 560, from: 0, drain: 320, ring: 300, lock: 390, settle: 180, exit: 460 },
    returning: { label: 'Returning launch', first: 0, stagger: 22, grow: 220, from: 0.6, drain: 200, ring: 220, lock: 300, settle: 80, exit: 380 },
    reduced: { label: 'Reduced motion', fade: 220, settle: 680, exit: 250 },
    static: { label: 'Static fallback' }
  };

  // os = how long the prototype shows the OS launch frame before the animation starts.
  // hold = extra wait when the app is not ready (slow start).
  function timeline(variant, opts) {
    opts = opts || {};
    var V = VARIANTS[variant], os = opts.os === undefined ? 300 : opts.os, hold = opts.hold || 0, i;
    var T = { variant: variant, V: V, os: os, a0: os, hold: hold };
    if (variant === 'static') { T.exit0 = 1e9; T.exit1 = 1e9; T.end = 1500; return T; }
    if (variant === 'reduced') {
      T.fade0 = os; T.fade1 = os + V.fade; T.settle1 = T.fade1 + V.settle; T.hold1 = T.settle1 + hold;
      T.exit0 = T.hold1; T.exit1 = T.exit0 + V.exit; T.end = T.exit1 + 900;
      return T;
    }
    T.grow0 = []; T.dock = [];
    for (i = 0; i < 6; i++) { T.grow0.push(os + V.first + i * V.stagger); T.dock.push(T.grow0[i] + V.grow); }
    T.ring0 = T.dock[5] + 40; T.ring1 = T.ring0 + V.ring;
    T.lock0 = T.ring1; T.lock1 = T.lock0 + V.lock;
    T.settle1 = T.lock1 + V.settle; T.hold1 = T.settle1 + hold;
    T.exit0 = T.hold1; T.exit1 = T.exit0 + V.exit; T.end = T.exit1 + 900;
    return T;
  }

  // ---------- geometry ----------
  // The lockup is the login header lockup (44 px symbol, 12 px gap, 30 px wordmark) scaled by k.
  // The wordmark measures 184.7 px in Manrope ExtraBold 30 px with -0.8 px letter-spacing, so the lockup is 241 x 44.
  var WM_W = 185, LOCK_W = 56 + WM_W, LOCK_HALF = LOCK_W / 2, SYMBOL_SLIDE = LOCK_HALF - 22;
  // Symbol grid: 48 units. Ring r 21, stroke 2.6. Centre core r 5. Six cores r 4.2 on a circle of r 12.
  var DOCK_ORDER = [180, 0, 240, 60, 120, 300];   // degrees, clockwise from 3 o'clock; 300 is the orange core
  var LEFT = {                                      // left ribbon at 390 x 844, relative to the screen centre
    180: { p0: [-215, 300], p1: [-140, 200], h: 95, d0: [0, 0], d1: [0, 0], spread: 0 },
    240: { p0: [-215, 205], p1: [-150, 120], h: 112, d0: [0, -60], d1: [-22, -30], spread: -1 },
    120: { p0: [-215, 392], p1: [-128, 282], h: 80, d0: [0, 50], d1: [20, 30], spread: 1 }
  };
  var RIGHT_Y = 0.78;                               // the right ribbon is the left one turned 180 degrees, flattened so it stays below the status bar
  var HEADER_CURVES = [                             // login header motif at 390 wide: joint, left half, right half
    { c: COLOR.cyan, o: 0.45, l: [[220, 158], [130, 170], [90, 240], [-10, 262]], r: [[220, 158], [310, 146], [350, 96], [400, 60]] },
    { c: '#FFFFFF', o: 0.12, l: [[236, 182], [146, 194], [100, 264], [-10, 286]], r: [[236, 182], [326, 170], [360, 122], [400, 92]] },
    { c: '#FFFFFF', o: 0.08, l: [[204, 134], [114, 146], [80, 216], [-10, 238]], r: [[204, 134], [294, 122], [340, 70], [400, 28]] }
  ];
  var HERO_CURVES = [                               // home hero card motif, card coordinates at 350 wide
    { c: COLOR.cyan, o: 0.28, l: [[279, 119], [209, 141], [189, 227], [119, 261]], r: [[279, 119], [349, 97], [339, 63], [359, 31]] },
    { c: '#FFFFFF', o: 0.10, l: [[299, 131], [235, 151], [214, 231], [149, 261]], r: [[299, 131], [363, 111], [349, 89], [359, 65]] }
  ];

  function geometry(W, H) {
    var k = Math.min(1.18, (W - 48) / LOCK_W), cx = W / 2, cy = H / 2, u = 44 * k / 48;
    var fx = W / 390, fy = H / 844;
    var cores = DOCK_ORDER.map(function (a) {
      var r = a * Math.PI / 180;
      return { a: a, x: cx + 12 * u * Math.cos(r), y: cy + 12 * u * Math.sin(r), gx: 24 + 12 * Math.cos(r), gy: 24 + 12 * Math.sin(r) };
    });
    function strand(i, q) {                         // q: 0 = loose, 1 = final
      var c = cores[i], right = c.a === 0 || c.a === 60 || c.a === 300;
      var b = LEFT[right ? (c.a + 180) % 360 : c.a], s = right ? -1 : 1, m = 1 - q, ry = right ? RIGHT_Y : 1;
      var p3 = [c.x - s * 8 * m, c.y + s * b.spread * 13 * m];
      var p0 = [cx + s * (b.p0[0] + b.d0[0] * m) * fx, cy + s * (b.p0[1] + b.d0[1] * m) * fy * ry];
      var p1 = [cx + s * (b.p1[0] + b.d1[0] * m) * fx, cy + s * (b.p1[1] + b.d1[1] * m) * fy * ry];
      var p2 = [p3[0] - s * b.h * fx, p3[1] + s * b.spread * 10 * m];
      return [p0, p1, p2, p3];
    }
    var hero = { x: 20, y: 118, w: W - 40, h: 253, r: 24 };
    return {
      W: W, H: H, k: k, u: u, cx: cx, cy: cy, fx: fx, fy: fy, cores: cores, strand: strand,
      lock: { x: cx - LOCK_HALF * k, y: cy - 22 * k },
      hero: hero, heroDot: { x: hero.x + hero.w - 71, y: hero.y + 119 },
      headerDot: { x: 220 * fx, y: 158 }
    };
  }

  // ---------- svg helpers ----------
  function cubic(p, v) {
    var m = 1 - v, a = m * m * m, b = 3 * m * m * v, c = 3 * m * v * v, d = v * v * v;
    return [a * p[0][0] + b * p[1][0] + c * p[2][0] + d * p[3][0], a * p[0][1] + b * p[1][1] + c * p[2][1] + d * p[3][1]];
  }
  function pointAt(p, f) {                          // point at a fraction of the arc length
    var N = 40, L = [0], pts = [p[0]], prev = p[0], i, q;
    for (i = 1; i <= N; i++) { q = cubic(p, i / N); L.push(L[i - 1] + Math.hypot(q[0] - prev[0], q[1] - prev[1])); pts.push(q); prev = q; }
    var target = clamp(f) * L[N];
    i = 1; while (i < N && L[i] < target) i++;
    var w = (target - L[i - 1]) / ((L[i] - L[i - 1]) || 1);
    return [lerp(pts[i - 1][0], pts[i][0], w), lerp(pts[i - 1][1], pts[i][1], w)];
  }
  function pathD(p) {
    return 'M' + r2(p[0][0]) + ' ' + r2(p[0][1]) + 'C' + r2(p[1][0]) + ' ' + r2(p[1][1]) + ' ' + r2(p[2][0]) + ' ' + r2(p[2][1]) + ' ' + r2(p[3][0]) + ' ' + r2(p[3][1]);
  }
  function dash(a, b) { return ' pathLength="1" stroke-dasharray="' + r4(Math.max(0, b - a)) + ' 2" stroke-dashoffset="' + r4(-a) + '"'; }
  function defs(id) {
    function g(n, c) {
      return '<radialGradient id="' + id + n + '"><stop offset="0" stop-color="' + c + '" stop-opacity="0.9"/><stop offset="0.4" stop-color="' + c + '" stop-opacity="0.28"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></radialGradient>';
    }
    return '<defs>' + g('w', '#FFFFFF') + g('c', COLOR.cyan) + g('o', COLOR.orange) + '</defs>';
  }

  // Wordmark: live text until setWordmark() supplies outlines (185 px wide, baseline y 33 in lockup space).
  var WM = null;
  function setWordmark(o) { WM = o; }
  function wordmark(x) {
    if (WM) return '<g transform="translate(' + r2(x) + ' 0)"><path d="' + WM.white + '" fill="#FFFFFF"/><path d="' + WM.cyan + '" fill="' + COLOR.cyan + '"/></g>';
    return '<text x="' + r2(x) + '" y="33" font-family="Manrope, \'Segoe UI\', system-ui, sans-serif" font-weight="800" font-size="30" letter-spacing="-0.8" fill="#FFFFFF">fiberglass<tspan fill="' + COLOR.cyan + '">-aa</tspan></text>';
  }

  var FULL = { ring: 1, cores: [1, 1, 1, 1, 1, 1], bloom: [-1, -1, -1, -1, -1, -1], halo: 0, center: 1 };
  var SEED = { ring: 0, cores: [0, 0, 0, 0, 0, 0], bloom: [-1, -1, -1, -1, -1, -1], halo: 0, center: 1 };

  function symbolMarkup(st, G, id) {                // drawn on the 48 unit grid
    var m = '', i, c, col, a;
    if (st.halo > 0.005) m += '<circle cx="24" cy="24" r="17" fill="url(#' + id + 'c)" opacity="' + r2(st.halo) + '"/>';
    for (i = 0; i < 6; i++) {
      c = G.cores[i];
      if (st.bloom[i] >= 0 && st.bloom[i] < 1) {
        m += '<circle cx="' + r2(c.gx) + '" cy="' + r2(c.gy) + '" r="' + r2(lerp(6, 15, st.bloom[i])) + '" fill="url(#' + id + (c.a === 300 ? 'o' : 'w') + ')" opacity="' + r2(0.6 * (1 - st.bloom[i])) + '"/>';
      }
    }
    if (st.ring > 0.001) {
      m += '<circle cx="24" cy="24" r="21" fill="none" stroke="#FFFFFF" stroke-width="2.6" transform="rotate(-60 24 24)"' +
        (st.ring < 0.999 ? ' stroke-linecap="round"' + dash(0, st.ring) : '') + '/>';
      if (st.ring < 0.999) {
        a = (-60 + 360 * st.ring) * Math.PI / 180;
        var o = Math.min(1, 7 * st.ring, 7 * (1 - st.ring)), x = r2(24 + 21 * Math.cos(a)), y = r2(24 + 21 * Math.sin(a));
        m += '<circle cx="' + x + '" cy="' + y + '" r="6.5" fill="url(#' + id + 'w)" opacity="' + r2(0.55 * o) + '"/>';
      }
    }
    for (i = 0; i < 6; i++) {
      c = G.cores[i]; col = c.a === 300 ? COLOR.orange : '#FFFFFF';
      if (st.cores[i] > 0) m += '<circle cx="' + r2(c.gx) + '" cy="' + r2(c.gy) + '" r="' + r2(4.2 * st.cores[i]) + '" fill="' + col + '"/>';
    }
    m += '<circle cx="24" cy="24" r="5" fill="' + COLOR.cyan + '"' + (st.center < 1 ? ' opacity="' + r2(st.center) + '"' : '') + '/>';
    return m;
  }

  // pl = lockup progress: 0 symbol alone at the lockup centre, 1 symbol left with the wordmark beside it.
  function lockupMarkup(G, id, tx, ty, sc, op, st, pl, wmOp, n) {
    var sx = SYMBOL_SLIDE * (1 - pl), wx = 56 - 28 * (1 - pl), clip = id + 'wm' + (n || '');
    var m = '<g transform="translate(' + r2(tx) + ' ' + r2(ty) + ') scale(' + r4(sc) + ')"' + (op < 1 ? ' opacity="' + r2(op) + '"' : '') + '>';
    if (wmOp > 0.004) {
      m += '<clipPath id="' + clip + '"><rect x="' + r2(sx + 50) + '" y="-12" width="420" height="68"/></clipPath>' +
        '<g clip-path="url(#' + clip + ')"' + (wmOp < 1 ? ' opacity="' + r2(wmOp) + '"' : '') + '>' + wordmark(wx) + '</g>';
    }
    return m + '<g transform="translate(' + r2(sx) + ' 0) scale(' + r4(44 / 48) + ')">' + symbolMarkup(st, G, id) + '</g></g>';
  }

  function halfCurves(list, ox, oy, sx, pc, clip) {
    var m = '';
    list.forEach(function (c) {
      [c.l, c.r].forEach(function (h) {
        var p = h.map(function (q) { return [ox + q[0] * sx, oy + q[1]]; });
        m += '<path d="' + pathD(p) + '" fill="none" stroke="' + c.c + '" stroke-opacity="' + c.o + '" stroke-width="1.5"' + (pc < 0.999 ? dash(0, pc) : '') + '/>';
      });
    });
    return clip ? '<g clip-path="url(#' + clip + ')">' + m + '</g>' : m;
  }

  // ---------- one frame ----------
  function frame(t, T, G, o) {
    o = o || {};
    var dest = o.dest || 'login', dark = o.theme === 'dark', id = (o.uid || 'fg') + '-';
    var V = T.V, variant = T.variant, k = G.k, W = G.W, H = G.H, i;
    var anim = variant === 'first' || variant === 'returning', red = variant === 'reduced';
    var pe = anim ? P(t, T.exit0, V.exit, 'emphasized') : red ? 1 : 0;       // layout progress of the hand-off
    var pd = red ? P(t, T.exit0, V.exit, 'standard') : 0;                    // dissolve (reduced motion only)
    var back = defs(id), front = '';

    // strands
    if (anim) {
      for (i = 0; i < 6; i++) {
        var g0 = T.grow0[i], dk = T.dock[i];
        if (t < g0 || t > dk + V.drain) continue;
        var e = lerp(V.from, 1, P(t, g0, V.grow, 'travel')), s = lerp(V.from, 1, P(t, dk, V.drain, 'inOut'));
        if (e - s < 0.001) continue;
        var pts = G.strand(i, P(t, g0, V.grow, 'out')), d = pathD(pts), org = G.cores[i].a === 300;
        var lit = org ? COLOR.orange : COLOR.cyan, ap = P(t, g0, 90, 'standard'), dr = P(t, dk, V.drain * 0.45, 'standard');
        back += '<path d="' + d + '" fill="none" stroke="#FFFFFF" stroke-opacity="' + r2(0.17 * ap * (1 - dr)) + '" stroke-width="1.5"' + dash(s, e) + '/>';
        if (dr > 0) back += '<path d="' + d + '" fill="none" stroke="' + lit + '" stroke-opacity="' + r2(0.45 * dr) + '" stroke-width="1.5"' + dash(s, e) + '/>';
        back += '<path d="' + d + '" fill="none" stroke="' + lit + '" stroke-opacity="' + r2(0.4 * ap) + '" stroke-width="1.5"' + dash(Math.max(s, e - 0.22), e) + '/>';
        back += '<path d="' + d + '" fill="none" stroke="' + lit + '" stroke-opacity="' + r2(0.9 * ap) + '" stroke-width="1.5" stroke-linecap="round"' + dash(Math.max(s, e - 0.07), e) + '/>';
        if (t < dk) {
          var tip = pointAt(pts, e);
          back += '<circle cx="' + r2(tip[0]) + '" cy="' + r2(tip[1]) + '" r="10" fill="url(#' + id + (org ? 'o' : 'c') + ')" opacity="' + r2(0.6 * ap) + '"/>' +
            '<circle cx="' + r2(tip[0]) + '" cy="' + r2(tip[1]) + '" r="' + r2(2.1 * k / 1.18 + 0.2) + '" fill="' + (org ? COLOR.orange : '#FFFFFF') + '" opacity="' + r2(ap) + '"/>';
        }
      }
    }

    // destination strands (drawn outward from the light point)
    var E0 = T.exit0, D = V.exit || 1;
    function q(a, b, ease) { return anim ? P(t, E0 + a * D, b * D, ease || 'standard') : red ? 1 : 0; }
    if (variant !== 'static') {
      if (dest === 'login') {
        var pc = q(0.12, 0.88, 'out');
        if (pc > 0) {
          back += halfCurves(HEADER_CURVES, 0, 0, G.fx, pc);
          back += '<circle cx="' + r2(G.headerDot.x) + '" cy="158" r="' + r2(4 * q(0.08, 0.4, 'back')) + '" fill="' + COLOR.cyan + '"/>';
        }
      } else {
        var ph = q(0.4, 0.6, 'out');
        if (ph > 0) {
          back += '<clipPath id="' + id + 'hero"><rect x="' + G.hero.x + '" y="' + G.hero.y + '" width="' + G.hero.w + '" height="' + G.hero.h + '" rx="24"/></clipPath>';
          back += halfCurves(HERO_CURVES, G.hero.x - 1 + (G.hero.w - 350), G.hero.y + 1, 1, ph, id + 'hero');
        }
      }
    }

    // lockup and light
    var symC = { x: G.lock.x + 22 * k, y: G.lock.y + 22 * k };
    if (anim) {
      var st = { ring: P(t, T.ring0, V.ring, 'inOut'), cores: [], bloom: [], center: 1,
        halo: 0.55 * P(t, T.a0, 320, 'standard') * (1 - P(t, T.lock0, 260, 'standard')) };
      for (i = 0; i < 6; i++) {
        st.cores.push(t < T.dock[i] ? 0 : lerp(0.5, 1, P(t, T.dock[i], 240, 'back')));
        st.bloom.push(t < T.dock[i] ? -1 : P(t, T.dock[i], 360, 'out'));
      }
      if (T.hold > 0 && t > T.settle1 + 500 && t < T.hold1) st.center = 1 - 0.45 * (0.5 - 0.5 * Math.cos(2 * Math.PI * (t - T.settle1 - 500) / 1500));
      var pl = P(t, T.lock0, V.lock, 'inOut'), wmOp = P(t, T.lock0 + 0.2 * V.lock, 0.55 * V.lock, 'standard');
      if (dest === 'login') {
        front += lockupMarkup(G, id, lerp(G.lock.x, 24, pe), lerp(G.lock.y, 128, pe), lerp(k, 1, pe), 1, st, pl, wmOp);
      } else {
        var lo = 1 - P(t, E0, 0.32 * D, 'standard');
        if (lo > 0) front += lockupMarkup(G, id, G.lock.x, G.lock.y, k, lo, st, pl, wmOp);
        if (t >= E0) front += '<circle cx="' + r2(lerp(symC.x, G.heroDot.x, pe)) + '" cy="' + r2(lerp(symC.y, G.heroDot.y, pe)) + '" r="' + r2(lerp(5 * G.u, 4, pe)) + '" fill="' + COLOR.cyan + '" opacity="' + r2(lerp(1, 0.5, pe)) + '"/>';
      }
    } else if (red) {
      var pf = P(t, T.fade0, V.fade, 'standard');
      if (pf < 1) front += '<circle cx="' + r2(G.cx) + '" cy="' + r2(G.cy) + '" r="' + r2(5 * G.u) + '" fill="' + COLOR.cyan + '" opacity="' + r2(1 - pf) + '"/>';
      if (pf > 0 && pd < 1) front += lockupMarkup(G, id, G.lock.x, G.lock.y, k, pf * (1 - pd), FULL, 1, 1, 'a');
      if (pd > 0 && dest === 'login') front += lockupMarkup(G, id, 24, 128, 1, pd, FULL, 1, 1, 'b');
      if (pd > 0 && dest === 'home') front += '<circle cx="' + r2(G.heroDot.x) + '" cy="' + r2(G.heroDot.y) + '" r="4" fill="' + COLOR.cyan + '" opacity="' + r2(0.5 * pd) + '"/>';
    } else {
      front += lockupMarkup(G, id, G.lock.x, G.lock.y, k, 1, FULL, 1, 1);
    }

    // layers the app draws around the splash
    var navyCol = dark ? hexMix(COLOR.navy, COLOR.brandDark, red ? 1 : pe) : COLOR.navy;
    var S = { back: back, front: front, dest: dest, dark: dark, cover: red ? 1 - pd : 0, coverColor: COLOR.navy, appbg: dark ? COLOR.appDark : COLOR.appLight };
    S.navy = dest === 'home'
      ? { x: lerp(0, G.hero.x, pe), y: lerp(0, G.hero.y, pe), w: lerp(W, G.hero.w, pe), h: lerp(H, G.hero.h, pe), r: lerp(0, G.hero.r, pe), color: navyCol }
      : { x: 0, y: 0, w: W, h: H, r: 0, color: navyCol };
    S.sheet = { y: (H - 276) * (1 - pe), op: q(0.35, 0.65), rise: 12 * (1 - q(0.35, 0.65, 'out')) };
    S.hdr = { op: q(0.5, 0.5), rise: 6 * (1 - q(0.5, 0.5, 'out')) };
    S.greet = q(0.1, 0.5);
    S.items = [0, 1, 2, 3].map(function (n) { return { op: q(0.18 + 0.07 * n, 0.45), rise: 16 * (1 - q(0.18 + 0.07 * n, 0.6, 'out')) }; });
    S.hero = q(0.5, 0.5);
    var sb = red ? pd : q(0.1, 0.5);
    S.status = dest === 'home' && !dark ? hexMix('#FFFFFF', COLOR.ink, sb) : '#FFFFFF';
    S.phase = phaseAt(t, T);
    return S;
  }

  function phases(T) {
    var a = [{ name: 'OS launch frame', t0: 0, t1: T.a0 }];
    if (T.variant === 'static') return [{ name: 'Static fallback', t0: 0, t1: T.end }];
    if (T.variant === 'reduced') {
      a.push({ name: 'Cross-fade to lockup', t0: T.fade0, t1: T.fade1 }, { name: 'Hold', t0: T.fade1, t1: T.settle1 });
    } else {
      a.push({ name: 'Fibres converge', t0: T.a0, t1: T.ring0 }, { name: 'Jacket closes', t0: T.ring0, t1: T.ring1 },
        { name: 'Name appears', t0: T.lock0, t1: T.lock1 }, { name: 'Settle', t0: T.lock1, t1: T.settle1 });
    }
    if (T.hold) a.push({ name: 'Waiting for the app', t0: T.settle1, t1: T.hold1 });
    a.push({ name: 'Hand-off', t0: T.exit0, t1: T.exit1 }, { name: 'App', t0: T.exit1, t1: T.end });
    return a;
  }
  function phaseAt(t, T) {
    var p = phases(T), i;
    for (i = p.length - 1; i >= 0; i--) if (t >= p[i].t0) return p[i].name;
    return p[0].name;
  }

  // ---------- spec rows (times relative to the first animated frame) ----------
  function tracks(T, dest) {
    var V = T.V, a = T.a0, R = [];
    function add(el, what, t0, dur, ease, stagger) {
      R.push({ el: el, what: what, start: Math.round(t0 - a), dur: Math.round(dur), ease: ease, css: ease && CURVES[ease] ? cssEase(ease) : '', stagger: stagger || 0, count: stagger ? 6 : 1 });
    }
    if (T.variant === 'static') return R;
    if (T.variant === 'reduced') {
      add('Lockup', 'Opacity 0 to 100% in place. The centre light fades out beneath it.', T.fade0, V.fade, 'standard');
      add('Hold', 'Finished lockup, nothing moves.', T.fade1, V.settle, '');
      add('Splash layer', 'Opacity 100% to 0 over the finished ' + (dest === 'home' ? 'home' : 'sign-in') + ' screen. Nothing moves.', T.exit0, V.exit, 'standard');
      return R;
    }
    add('Centre light', 'Halo opacity 0 to 55%. The dot itself is on screen from the OS launch frame.', a, 320, 'standard');
    add('Strands 1 to 6', 'Each draws from ' + (V.from ? 'part-way along its path' : 'the screen edge') + ' to its core (trim end ' + V.from + ' to 1) with a light point on the tip. The path tightens from loose to final over the same time (ease out).', T.grow0[0], V.grow, 'travel', V.stagger);
    add('Cores 1 to 6', 'The light point becomes the core: scale 50% to 100% with a slight overshoot. A soft bloom fades out over 360 ms.', T.dock[0], 240, 'back', V.stagger);
    add('Strands 1 to 6', 'Each drains into its core (trim start ' + V.from + ' to 1) while its colour goes from white 17% to the light colour 45%.', T.dock[0], V.drain, 'inOut', V.stagger);
    add('Jacket ring', 'Draws clockwise from the orange core (trim 0 to 1), led by a small light.', T.ring0, V.ring, 'inOut');
    add('Centre light', 'Halo opacity 55% to 0.', T.lock0, 260, 'standard');
    add('Symbol', 'Slides left by ' + SYMBOL_SLIDE + ' × k px to its place in the lockup.', T.lock0, V.lock, 'inOut');
    add('Wordmark', 'Slides right by 28 × k px, clipped at the symbol edge.', T.lock0, V.lock, 'inOut');
    add('Wordmark', 'Opacity 0 to 100%.', T.lock0 + 0.2 * V.lock, 0.55 * V.lock, 'standard');
    add('Settle', 'Finished lockup rests. This frame equals the static fallback.', T.lock1, V.settle, '');
    var E = T.exit0, D = V.exit;
    if (dest === 'home') {
      add('Navy surface', 'Shrinks from the full screen to the hero card (20, 118, W − 40, 253), corner radius 0 to 24.', E, D, 'emphasized');
      add('Lockup', 'Opacity 100% to 0.', E, 0.32 * D, 'standard');
      add('Centre light', 'Travels to the light point on the hero card strand, radius to 4 px, opacity to 50%.', E, D, 'emphasized');
      add('Hero strands', 'Draw outward from the light point (trim 0 to 1).', E + 0.4 * D, 0.6 * D, 'out');
      add('Greeting', 'Opacity 0 to 100%.', E + 0.1 * D, 0.5 * D, 'standard');
      add('Cards, button, tab bar', 'Rise 16 px to 0 and fade in, 0.07 × duration apart.', E + 0.18 * D, 0.6 * D, 'out');
      add('Hero card content', 'Opacity 0 to 100%.', E + 0.5 * D, 0.5 * D, 'standard');
    } else {
      add('Lockup', 'Moves to the header position (24, 128) and scales k to 1.', E, D, 'emphasized');
      add('Sign-in sheet', 'Slides up from below the screen to y = 276.', E, D, 'emphasized');
      add('Header light point', 'Scales in at (220, 158).', E + 0.08 * D, 0.4 * D, 'back');
      add('Header strands', 'Draw outward from the light point to both edges (trim 0 to 1).', E + 0.12 * D, 0.88 * D, 'out');
      add('Sheet content', 'Rises 12 px to 0 and fades in.', E + 0.35 * D, 0.65 * D, 'standard');
      add('Tagline, language', 'Rise 6 px to 0 and fade in.', E + 0.5 * D, 0.5 * D, 'standard');
    }
    return R;
  }

  // ---------- standalone assets ----------
  function symbolSVG(size, ringColor) {
    var G = geometry(390, 844), st = FULL, m = symbolMarkup(st, G, 'x');
    if (ringColor) m = m.split('#FFFFFF').join(ringColor);
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 48 48" fill="none">' + m + '</svg>';
  }
  function seedSVG(size) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 48 48" fill="none"><circle cx="24" cy="24" r="5" fill="' + COLOR.cyan + '"/></svg>';
  }
  function lockupSVG() {
    var G = geometry(390, 844);
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + LOCK_W + '" height="44" viewBox="0 0 ' + LOCK_W + ' 44" fill="none">' + lockupMarkup(G, 'l', 0, 0, 1, 1, FULL, 1, 1) + '</svg>';
  }
  function screenSVG(W, H, mode) {
    var G = geometry(W, H);
    var inner = mode === 'seed'
      ? '<circle cx="' + r2(G.cx) + '" cy="' + r2(G.cy) + '" r="' + r2(5 * G.u) + '" fill="' + COLOR.cyan + '"/>'
      : lockupMarkup(G, 's', G.lock.x, G.lock.y, G.k, 1, FULL, 1, 1);
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" fill="none"><rect width="' + W + '" height="' + H + '" fill="' + COLOR.navy + '"/>' + inner + '</svg>';
  }

  return {
    COLOR: COLOR, CURVES: CURVES, LOCKUP: { width: LOCK_W, height: 44, wordmarkWidth: WM_W, symbolSlide: SYMBOL_SLIDE }, VARIANTS: VARIANTS, DOCK_ORDER: DOCK_ORDER, LEFT: LEFT, HEADER_CURVES: HEADER_CURVES, HERO_CURVES: HERO_CURVES,
    geometry: geometry, timeline: timeline, frame: frame, phases: phases, tracks: tracks, cssEase: cssEase, pathD: pathD,
    setWordmark: setWordmark, symbolSVG: symbolSVG, seedSVG: seedSVG, lockupSVG: lockupSVG, screenSVG: screenSVG
  };
});

/* icons.js: «تقويمي» icon family. One cohesive set of line icons on a 24×24 grid:
   stroke 1.75, round caps and joins, currentColor, small filled accents only where intended.
   Self-contained and offline (no fonts, no network). Loaded as a classic script.

   API
     TQIcons.svg(name, opts) -> SVG string ('' + one console.warn for an unknown name; never throws)
       opts.size   (default 24)   width/height attributes; CSS can still override them
       opts.cls    extra class names, added after "tqi tqi-<name>"
       opts.title  accessible name: adds role="img" + <title>; without it the icon is aria-hidden
       opts.stroke stroke width in grid units (default 1.75)
       opts.dir    'rtl' | 'ltr' for directional icons (default: the document's dir)
       opts.phase  0..1 lunar age for 'moon-phase' (0 new, .25 first quarter, .5 full, .75 last quarter)
     TQIcons.draw(ctx, name, x, y, size, opts)  draws the same icon on a <canvas> via Path2D
       (for the share image); opts.color (default ctx.fillStyle), opts.stroke, opts.dir, opts.phase
     TQIcons.has(name), TQIcons.names (canonical names), TQIcons.aliases, TQIcons.map (semantic lookups)

   Every icon is stored as path data only, so the SVG and the canvas versions are identical.
   A part that starts with '*' is a filled accent; everything else is stroked. */
(function (root) {
  'use strict';
  var f = function (v) { return String(Math.round(v * 100) / 100); };
  var D2R = Math.PI / 180;

  /* ---------- geometry helpers (build path data) ---------- */
  function C(cx, cy, r) { // circle
    return 'M' + f(cx - r) + ' ' + f(cy) + 'a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(2 * r) + ' 0a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(-2 * r) + ' 0z';
  }
  function R(x, y, w, h, r) { // rounded rectangle
    var a = 'a' + f(r) + ' ' + f(r) + ' 0 0 1 ';
    return 'M' + f(x + r) + ' ' + f(y) + 'h' + f(w - 2 * r) + a + f(r) + ' ' + f(r) + 'v' + f(h - 2 * r) + a + f(-r) + ' ' + f(r) +
      'h' + f(2 * r - w) + a + f(-r) + ' ' + f(-r) + 'v' + f(2 * r - h) + a + f(r) + ' ' + f(-r) + 'z';
  }
  function F(d) { return '*' + d; } // filled accent
  function pt(cx, cy, r, deg) { return [cx + r * Math.cos(deg * D2R), cy + r * Math.sin(deg * D2R)]; }
  function poly(pts, close) {
    var s = ''; for (var i = 0; i < pts.length; i++) s += (i ? 'L' : 'M') + f(pts[i][0]) + ' ' + f(pts[i][1]);
    return s + (close ? 'Z' : '');
  }
  function rays(cx, cy, r1, r2, angles) { // short radial strokes; angles in degrees, 0 = right, 90 = down
    var s = ''; for (var i = 0; i < angles.length; i++) s += poly([pt(cx, cy, r1, angles[i]), pt(cx, cy, r2, angles[i])]);
    return s;
  }
  function every(step, from) { var a = []; for (var d = from || 0; d < 360 + (from || 0); d += step) a.push(d); return a; }
  function rot(pts, deg) { // rotate points about the grid centre
    var c = Math.cos(deg * D2R), s = Math.sin(deg * D2R);
    return pts.map(function (p) { return [12 + (p[0] - 12) * c - (p[1] - 12) * s, 12 + (p[0] - 12) * s + (p[1] - 12) * c]; });
  }
  /* four-point star, concave sides (the brand's sparkle) */
  function star4(cx, cy, r, pinch) {
    var k = (pinch == null ? 0.18 : pinch) * r;
    return 'M' + f(cx) + ' ' + f(cy - r) + 'Q' + f(cx + k) + ' ' + f(cy - k) + ' ' + f(cx + r) + ' ' + f(cy) +
      'Q' + f(cx + k) + ' ' + f(cy + k) + ' ' + f(cx) + ' ' + f(cy + r) + 'Q' + f(cx - k) + ' ' + f(cy + k) + ' ' + f(cx - r) + ' ' + f(cy) +
      'Q' + f(cx - k) + ' ' + f(cy - k) + ' ' + f(cx) + ' ' + f(cy - r) + 'Z';
  }
  /* eight-point star (two squares, rub al-hizb) */
  function star8(cx, cy, r) {
    var p = [], ri = r * Math.cos(45 * D2R) / Math.cos(22.5 * D2R);
    for (var i = 0; i < 16; i++) p.push(pt(cx, cy, i % 2 ? ri : r, -90 + i * 22.5));
    return poly(p, true);
  }
  /* crescent: disc (ox,oy,R) minus a bite disc of radius r whose centre is `dist` away at angle `ang` */
  function cres(ox, oy, R0, dist, ang, r) {
    var t = ang * D2R, bx = ox + dist * Math.cos(t), by = oy + dist * Math.sin(t);
    var phi = Math.acos((R0 * R0 + dist * dist - r * r) / (2 * R0 * dist));
    var p1 = [ox + R0 * Math.cos(t + phi), oy + R0 * Math.sin(t + phi)], p2 = [ox + R0 * Math.cos(t - phi), oy + R0 * Math.sin(t - phi)];
    var a1 = Math.atan2(p1[1] - by, p1[0] - bx), a2 = Math.atan2(p2[1] - by, p2[0] - bx);
    var inner = (((a2 - a1) / D2R) % 360 + 360) % 360;
    return 'M' + f(p1[0]) + ' ' + f(p1[1]) + 'A' + f(R0) + ' ' + f(R0) + ' 0 ' + (360 - 2 * phi / D2R > 180 ? 1 : 0) + ' 1 ' + f(p2[0]) + ' ' + f(p2[1]) +
      'A' + f(r) + ' ' + f(r) + ' 0 ' + (inner > 180 ? 1 : 0) + ' 0 ' + f(p1[0]) + ' ' + f(p1[1]) + 'Z';
  }
  /* moon at lunar age p (0..1): outline + lit part filled. Waxing is lit on the right (as seen from Arabia).
     Thin crescents/gibbous are widened to a 3-unit minimum sliver for legibility; quarters, new and full are exact. */
  function moon(p) {
    p = ((+p || 0) % 1 + 1) % 1;
    var cx = 12, cy = 12, r = 8.25, out = [C(cx, cy, r)];
    if (p < 0.02 || p > 0.98) return out;                 // new moon: outline only
    if (Math.abs(p - 0.5) < 0.02) { out.push(F(C(cx, cy, r))); return out; }
    var k = Math.cos(2 * Math.PI * p), rx = Math.min(Math.abs(k) * r, r - 3), wax = p < 0.5, thin = k > 0;   // keep a sliver at least 3 units wide so it reads at 24px
    var d = 'M12 ' + f(cy - r) + 'A' + r + ' ' + r + ' 0 0 ' + (wax ? 1 : 0) + ' 12 ' + f(cy + r);
    d += rx < 0.05 ? 'L12 ' + f(cy - r) : 'A' + f(rx) + ' ' + r + ' 0 0 ' + (wax ? (thin ? 0 : 1) : (thin ? 1 : 0)) + ' 12 ' + f(cy - r);
    out.push(F(d + 'Z'));
    return out;
  }
  function gear(cx, cy) {
    var p = [];
    for (var i = 0; i < 8; i++) { var a = i * 45 - 90; p.push(pt(cx, cy, 6.9, a - 15), pt(cx, cy, 9.1, a - 8.5), pt(cx, cy, 9.1, a + 8.5), pt(cx, cy, 6.9, a + 15)); }
    return poly(p, true);
  }

  /* ---------- shared pieces ---------- */
  var CAL = [R(3.5, 5, 17, 15.5, 3), 'M3.5 10h17M8 3v4M16 3v4'];               // calendar page (same as the old tab icon)
  var BELL = 'M6 9.5a6 6 0 0 1 12 0c0 5.5 2.5 7.5 2.5 7.5h-17S6 15 6 9.5zM10 20a2.3 2.3 0 0 0 4 0';
  var SPEAKER = 'M3.5 9.5a1 1 0 0 1 1-1H7l4.5-3.75v14.5L7 15.5H4.5a1 1 0 0 1-1-1z';
  var GROUND = 'M3 20h18';                                                      // one ground line for all five sun positions
  var HALFSUN = 'M7.5 20a4.5 4.5 0 0 1 9 0';
  var MINARET = 'M6.5 21v-9.5l2.5-4 2.5 4V21M5.5 11.5h7M9 7.5V5M7.9 21v-2.6a1.1 1.1 0 0 1 2.2 0V21';
  var snow = []; [0, 60, 120].forEach(function (a) {
    snow.push(poly(rot([[12, 3.25], [12, 20.75]], a)), poly(rot([[10.25, 4.5], [12, 6.25], [13.75, 4.5]], a)), poly(rot([[10.25, 19.5], [12, 17.75], [13.75, 19.5]], a)));
  });

  function cal(extra) { return CAL.concat(extra); }

  /* ---------- the set ---------- */
  var I = {
    /* prayer times: the sun's path through the day */
    'fajr': [GROUND, rays(12, 20, 3.75, 6.5, [-90, -45, -135, -163, -17]), F(star4(5.75, 6.5, 2.4))],
    'sunrise': [GROUND, HALFSUN, rays(12, 20, 6.75, 8.75, [-45, -135]), 'M12 12.5V4.5M9.5 7 12 4.5 14.5 7'],
    'dhuhr': [C(12, 9.75, 3.25), rays(12, 9.75, 5.25, 7, every(45)), GROUND],
    'asr': [C(15, 11.25, 3), rays(15, 11.25, 4.35, 5.6, every(45)), GROUND, F(C(8.5, 5.25, 0.9)), F(C(5, 8, 0.9))],   // past the zenith, lower
    'maghrib': [GROUND, HALFSUN, 'M12 4.5V12M9.5 9.5 12 12l2.5-2.5'],
    'isha': [cres(10.25, 13.25, 7.5, 4.6, -45, 5.8), F(star4(17.75, 5.75, 2.75)), F(C(19.75, 11.25, 1))],

    /* sky, crescent, stars */
    'sun': [C(12, 12, 4), rays(12, 12, 6.75, 9, every(45))],
    'crescent': [cres(12.25, 11.75, 8.5, 5.25, -45, 6.5)],
    'crescent-star': [cres(10.5, 13.5, 7.75, 4.75, -45, 6), F(star4(17.75, 6.25, 3.25))],
    'star4': [star4(12, 12, 8.75, 0.2)],
    'stars': [star4(10, 13, 7, 0.2), F(star4(18.5, 5.5, 2.75)), F(C(19.25, 12.5, 1))],
    'star8': [star8(12, 12, 9), C(12, 12, 2.75)],
    'sun-moon': [C(12, 12, 4.25), F('M12 7.75a4.25 4.25 0 0 0 0 8.5z'), rays(12, 12, 6.75, 9, [-90, -45, 0, 45, 90])],
    'moon-phase': function (o) { return moon(o && o.phase); },
    // the named phases exaggerate crescent/gibbous slightly (true .125/.375 are too thin to read at 24px)
    'moon-new': moon(0), 'moon-waxing-crescent': moon(0.18), 'moon-first-quarter': moon(0.25), 'moon-waxing-gibbous': moon(0.33),
    'moon-full': moon(0.5), 'moon-waning-gibbous': moon(0.67), 'moon-last-quarter': moon(0.75), 'moon-waning-crescent': moon(0.82),

    /* Islamic places and things */
    'mosque': ['M2.5 20.5h19M3.5 20.5v-10l1.5-2.5 1.5 2.5v10M17.5 20.5v-10l1.5-2.5 1.5 2.5v10M6.5 13.5h11M7.5 13.5c0-3 2.25-4.25 4.5-6.25 2.25 2 4.5 3.25 4.5 6.25M12 7.25V4.5M10 20.5v-3a2 2 0 0 1 4 0v3'],
    'mihrab': ['M3.5 20.5h17M5.5 20.5V11c0-3.6 3.1-5.7 6.5-8 3.4 2.3 6.5 4.4 6.5 8v9.5M9.25 20.5V13c0-1.9 1.3-3 2.75-4.1 1.45 1.1 2.75 2.2 2.75 4.1v7.5'],
    'kaaba': ['M12 3.5l8 4-8 4-8-4zM4 7.5v9l8 4 8-4v-9M12 11.5v9', F('M4 9.6l8 4 8-4v1.9l-8 4-8-4z'), F('M14.6 18.15v-2.75l2-1v2.75z')],
    'qibla': [C(12, 12, 9), R(9.75, 5.5, 4.5, 4.5, 0.75), 'M9.75 7.25h4.5M12 18.5v-6M9.75 14.75 12 12.5l2.25 2.25'],
    'adhan': [MINARET, 'M4.5 21h9M14.75 10a3.6 3.6 0 0 1 0 5M17.5 7.5a7.2 7.2 0 0 1 0 10'],
    'lantern': ['M12 2.5v1.75M8.75 7.5 12 4.25l3.25 3.25zM8 7.5h8l1.5 3.5v5L16 19.5H8L6.5 16v-5zM9.5 19.5V21h5v-1.5', F('M12 10.75c-1.15 1.35-1.8 2.4-1.8 3.3a1.8 1.8 0 0 0 3.6 0c0-.9-.65-1.95-1.8-3.3z')],
    'arafah': ['M2.5 20 9 10.5l3.75 5.25 2.75-3.75L21.5 20zM9 10.5V5.5M7.75 5.5h2.5'],   // mount Arafat with the pillar of Jabal al-Rahmah
    'book-open': ['M12 6.5C10.25 5 7.5 4.5 3.5 4.5v13c4 0 6.75.5 8.5 2 1.75-1.5 4.5-2 8.5-2v-13c-4 0-6.75.5-8.5 2zM12 6.5v13'],

    /* calendar family */
    'calendar': CAL,
    'calendar-today': cal([F(R(9.75, 12.75, 4.5, 4.5, 1.25))]),
    'calendar-month': cal([F(C(8, 13.75, 0.95)), F(C(12, 13.75, 0.95)), F(C(16, 13.75, 0.95)), F(C(8, 17.25, 0.95)), F(C(12, 17.25, 0.95)), F(C(16, 17.25, 0.95))]),
    'calendar-hijri': cal([cres(11.6, 15.6, 3.6, 2.2, -45, 2.75), F(star4(15.4, 12.9, 1.35))]),
    'calendar-plus': cal(['M12 12.75v5.5M9.25 15.5h5.5']),
    'calendar-range': cal(['M8 15.25h8', F(C(7.75, 15.25, 1.35)), F(C(16.25, 15.25, 1.35))]),
    'calendar-download': cal(['M12 12.5v5.75M9.5 15.75l2.5 2.5 2.5-2.5']),
    'calendar-grid': [R(4, 4, 6.5, 6.5, 1.6), R(13.5, 4, 6.5, 6.5, 1.6), R(4, 13.5, 6.5, 6.5, 1.6), R(13.5, 13.5, 6.5, 6.5, 1.6)],
    'friday': cal(['M7 18h10M9.25 18c0-1.9 1.25-2.75 2.75-3.9 1.5 1.15 2.75 2 2.75 3.9M7.25 18v-4.25M16.75 18v-4.25M12 14.1v-1.35']),
    'table': [R(3.5, 4.5, 17, 15, 2.5), 'M3.5 9.5h17M3.5 14.5h17M9 4.5v15'],
    'wheel': [C(12, 12, 9), C(12, 12, 3.75), rays(12, 12, 3.75, 9, every(60, -90))],
    'chart': ['M4 20.5h16M7.5 17v-5M12 17V6.5M16.5 17v-8'],
    'clock': [C(12, 12, 9), 'M12 7v5l3.25 2'],
    'timer': [C(12, 13.5, 7.25), 'M12 13.5V9.75M10 3h4M12 3v3.25M18.25 7.25l1.25-1.25'],
    'hourglass': ['M6.5 3.5h11M6.5 20.5h11M8 3.5v2c0 2.5 4 4.5 4 6.5 0-2 4-4 4-6.5v-2M8 20.5v-2c0-2.5 4-4.5 4-6.5 0 2 4 4 4 6.5v2', F('M9.6 20.5c.3-1.4 1.4-2.3 2.4-2.8 1 .5 2.1 1.4 2.4 2.8z')],
    'alarm': [C(12, 13, 7.25), 'M12 9.5V13l2.5 2M3.75 6.75l3-3M20.25 6.75l-3-3'],

    /* actions */
    'search': [C(10.5, 10.5, 6.5), 'M15.25 15.25 20 20'],
    'convert': ['M4 8h15M15.5 4.5 19 8l-3.5 3.5M20 16H5M8.5 12.5 5 16l3.5 3.5'],
    'add': ['M12 5v14M5 12h14'],
    'minus': ['M5 12h14'],
    'close': ['M6.5 6.5l11 11M17.5 6.5l-11 11'],
    'check': ['M5 12.5l4.5 4.5 9.5-10'],
    'check-circle': [C(12, 12, 9), 'M8 12.25l2.75 2.75L16 9.5'],
    'chevron-forward': ['M9.5 5.5l6.5 6.5-6.5 6.5'],
    'chevron-back': ['M14.5 5.5 8 12l6.5 6.5'],
    'chevron-down': ['M5.5 9.25 12 15.75l6.5-6.5'],
    'chevron-up': ['M5.5 14.75 12 8.25l6.5 6.5'],
    'chevron-left': ['M14.5 5.5 8 12l6.5 6.5'],          // physical: never mirrors
    'chevron-right': ['M9.5 5.5l6.5 6.5-6.5 6.5'],       // physical: never mirrors
    'arrow-forward': ['M4.5 12h15M13.5 6l6 6-6 6'],
    'arrow-back': ['M19.5 12h-15M10.5 6l-6 6 6 6'],
    'share': [C(18, 5.5, 2.5), C(6, 12, 2.5), C(18, 18.5, 2.5), 'M8.2 10.8 15.8 6.7M8.2 13.2l7.6 4.1'],
    'export': ['M12 3.5V14M8.25 7.25 12 3.5l3.75 3.75M8.5 10.5h-1a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1'],
    'download': ['M12 3.5v11M7.75 10.25 12 14.5l4.25-4.25M4.5 15v3a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3'],
    'refresh': ['M20 12a8 8 0 1 1-2.35-5.65M18.25 2.75v4h-4'],
    'update': ['M4.5 12a7.5 7.5 0 0 1 14-3.75M18.75 4.25V8.5H14.5M19.5 12a7.5 7.5 0 0 1-14 3.75M5.25 19.75V15.5H9.5'],
    'edit': ['M15 5l4 4L8.5 19.5 4 20l.5-4.5zM13 7l4 4'],
    'trash': ['M4.5 7h15M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2M6.5 7l.8 11.6a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9L17.5 7M10.25 11v5.5M13.75 11v5.5'],
    'image': [R(3.5, 4.5, 17, 15, 3), 'M3.75 17l5-5 5 5M13.25 16.25 15.75 13.75l4.5 4.5', C(15.75, 8.75, 1.75)],
    'camera': ['M4 8.5a2 2 0 0 1 2-2h2l1.5-2h5l1.5 2h2a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', C(12, 13, 3.5)],
    'note': [R(4.5, 3.5, 15, 17, 2.5), 'M8.5 8.5h7M8.5 12h7M8.5 15.5h4.5'],

    /* alerts and sound */
    'bell': [BELL, 'M12 3.5V2.75'],
    'bell-ring': [BELL, 'M12 3.5V2.75M2.75 8.5a9.5 9.5 0 0 1 2.5-4.5M21.25 8.5a9.5 9.5 0 0 0-2.5-4.5'],
    'bell-off': [BELL, 'M12 3.5V2.75M3.5 3.5l17 17'],
    'volume': [SPEAKER, 'M15 9.25a4 4 0 0 1 0 5.5M17.75 6.5a8 8 0 0 1 0 11'],
    'volume-off': [SPEAKER, 'M15.5 9.5l5 5M20.5 9.5l-5 5'],
    'vibrate': [R(8, 3.5, 8, 17, 2), 'M4.75 8.5v7M19.25 8.5v7M2.25 10.5v3M21.75 10.5v3'],

    /* place and direction */
    'pin': ['M12 21s-6.5-5.75-6.5-11.25a6.5 6.5 0 0 1 13 0C18.5 15.25 12 21 12 21z', C(12, 9.75, 2.25)],
    'gps': [C(12, 12, 6.5), F(C(12, 12, 2.25)), 'M12 2.75V5.5M12 18.5v2.75M2.75 12H5.5M18.5 12h2.75'],
    'compass': [C(12, 12, 9), 'M15.5 8.5l-2 5-5 2 2-5z'],
    'globe': [C(12, 12, 9), 'M3 12h18M12 3c2.5 2.5 3.75 5.5 3.75 9s-1.25 6.5-3.75 9c-2.5-2.5-3.75-5.5-3.75-9S9.5 5.5 12 3z'],
    'city': ['M3 20.5h18M5 20.5v-14a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v14M13 10.5h5a1 1 0 0 1 1 1v9M8 9h2M8 12.5h2M8 16h2M15.5 14h1M15.5 17h1'],

    /* settings rows */
    'settings': ['M5 7h9M18 7h1M5 17h3M12 17h7', C(16, 7, 2.2), C(10, 17, 2.2)],
    'gear': [gear(12, 12), C(12, 12, 3)],
    'method': ['M3.5 18.5h17M3.5 18.5 15.5 9.6M10 18.5a6.5 6.5 0 0 0-1.28-3.87', F(star4(17.75, 7.5, 2.6))],
    'battery': [R(2.5, 7.5, 16.5, 9, 2.25), 'M21.5 10.5v3', F(R(5, 10, 7.5, 4, 0.75))],
    'widget': [R(3.5, 3.5, 17, 7.25, 2.25), R(3.5, 13.25, 7.25, 7.25, 2.25), R(13.25, 13.25, 7.25, 7.25, 2.25)],
    'info': [C(12, 12, 9), 'M12 11v5.5', F(C(12, 7.75, 1.1))],
    'privacy': ['M12 3c2.3 1.6 4.7 2.4 7.25 2.6V11c0 4.7-3 8.5-7.25 10-4.25-1.5-7.25-5.3-7.25-10V5.6C7.3 5.4 9.7 4.6 12 3zM9 12.25l2.25 2.25 4-4.25'],
    'user': [C(12, 8, 3.75), 'M4.5 20.5c.5-4 3.6-6.25 7.5-6.25s7 2.25 7.5 6.25'],

    /* event types and life */
    'flag': ['M5.5 21V3.5M5.5 4.75c2.5-1.25 4.5-1.25 6.5 0s4 1.25 6.5 0v8.5c-2.5 1.25-4.5 1.25-6.5 0s-4-1.25-6.5 0'],
    'pay': [R(2.75, 6, 18.5, 12, 2.5), C(12, 12, 2.75), F(C(6.5, 12, 1)), F(C(17.5, 12, 1))],
    'wallet': ['M5.5 6.5 14.6 3.55A1.5 1.5 0 0 1 16.5 5v1.5', R(3.5, 6.5, 17, 13, 2.75), 'M20.5 11h-3.75a2 2 0 0 0 0 4h3.75', F(C(16.75, 13, 0.9))],
    'bookmark': ['M7 3.5h10a1.5 1.5 0 0 1 1.5 1.5v16l-6.5-4.5-6.5 4.5V5A1.5 1.5 0 0 1 7 3.5z'],
    'palm': ['M12 8.5C10 6 7.25 5.25 4 6M12 8.5c2-2.5 4.75-3.25 8-2.5M12 8.5C9.25 8 6.5 9.25 5 12M12 8.5c2.75-.5 5.5.75 7 3.5M12 8.5c-.5-2.25.25-4.25 2-5.5M12 8.5c.75 4 .75 8.25-.25 12.5M7.5 21h9', F(C(10.6, 10.6, 0.95)), F(C(13.3, 10.8, 0.95))],
    'school': ['M2.5 9.25 12 4.75l9.5 4.5-9.5 4.5zM6.5 11.5V16c0 1.5 2.5 3 5.5 3s5.5-1.5 5.5-3v-4.5M21.5 9.25v5'],
    'briefcase': [R(3, 7.5, 18, 12.5, 2.5), 'M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5M3 12.75h18M10.5 12.75v1.75h3v-1.75'],
    'drop': ['M12 3.25c-3 3.5-6.5 7.5-6.5 11.25a6.5 6.5 0 0 0 13 0C18.5 10.75 15 6.75 12 3.25zM9 15a3 3 0 0 0 2.25 2.75'],

    /* seasons */
    'spring': ['M12 21v-8.5M12 14.5C7.5 14.5 5 12 5 7.5c4.5 0 7 2.5 7 7zM12 12.5c0-3.75 2.25-6.25 6.75-6.25 0 3.75-2.25 6.25-6.75 6.25zM7.5 21h9'],
    'summer': [C(12, 12, 4), rays(12, 12, 6.25, 9.25, every(90)), rays(12, 12, 7.75, 9.25, [30, 60, 120, 150, 210, 240, 300, 330])],
    'autumn': ['M5 19C5 11 10 5.5 19 5c.5 9-5 14-14 14zM5 19l9-9M3.5 20.5 5 19'],
    'winter': snow
  };

  /* aliases: meaning-based names that point at a drawn icon */
  var A = {
    'imsak': 'fajr', 'shurooq': 'sunrise', 'zenith': 'dhuhr', 'sunset': 'maghrib', 'iftar': 'maghrib', 'suhoor': 'isha', 'night': 'isha',
    'moon': 'crescent', 'hilal': 'crescent', 'brand': 'crescent-star', 'sparkle': 'star4', 'eid': 'star8', 'fanous': 'lantern', 'ramadan': 'lantern',
    'theme-auto': 'sun-moon', 'theme-light': 'sun', 'theme-dark': 'crescent',
    'calendar-year': 'calendar-grid', 'year': 'calendar-grid', 'export-ics': 'calendar-download', 'date-range': 'calendar-range',
    'add-event': 'calendar-plus', 'first-adhan': 'friday',
    'location': 'pin', 'locate': 'gps', 'coordinates': 'globe',
    'madhab': 'book-open', 'reminder': 'hourglass', 'sound': 'volume', 'silent': 'volume-off', 'alarm-ready': 'bell-ring', 'shield': 'privacy',
    'religious': 'crescent-star', 'national': 'flag', 'salary': 'pay', 'money': 'pay', 'personal': 'bookmark', 'user-event': 'bookmark',
    'leave': 'palm', 'vacation': 'palm', 'study': 'school', 'work': 'briefcase', 'water': 'drop', 'delete': 'trash', 'stats': 'chart',
    'overview': 'table', 'share-image': 'image', 'photo': 'image', 'plus': 'add', 'x': 'close',
    /* names the design lead codes against */
    'tab-today': 'sun', 'tab-calendar': 'calendar-hijri', 'tab-events': 'stars', 'tab-qibla': 'kaaba', 'tab-settings': 'settings',
    'year-grid': 'calendar-grid', 'month': 'calendar', 'calendar-add': 'calendar-plus', 'crosshair': 'gps', 'shield-check': 'privacy',
    'palette': 'sun-moon', 'star-crescent': 'crescent-star', 'calendar-dual': 'calendar-hijri',
    'prayer-fajr': 'fajr', 'prayer-sunrise': 'sunrise', 'prayer-dhuhr': 'dhuhr', 'prayer-asr': 'asr', 'prayer-maghrib': 'maghrib', 'prayer-isha': 'isha',
    'season-spring': 'spring', 'season-summer': 'summer', 'season-autumn': 'autumn', 'season-winter': 'winter'
  };

  /* semantic lookups the app can use instead of hard-coding names */
  var MAP = {
    prayer: { fajr: 'fajr', sunrise: 'sunrise', dhuhr: 'dhuhr', asr: 'asr', maghrib: 'maghrib', isha: 'isha', first: 'friday', jumuah: 'mosque' },
    event: { f: 'crescent-star', n: 'flag', p: 'pay', u: 'bookmark', leave: 'palm', school: 'school', note: 'note', weekend: 'calendar' },
    season: { 'الربيع': 'spring', 'الصيف': 'summer', 'الخريف': 'autumn', 'الشتاء': 'winter' },
    occasion: { // built-in religious days (data.js F keys, hijri 'month-day') → icon
      '1-1': 'calendar-hijri', '1-9': 'crescent', '1-10': 'crescent', '7-27': 'stars', '8-15': 'moon-full', '9-1': 'lantern', '9-27': 'stars',
      '10-1': 'star8', '10-2': 'star8', '10-3': 'star8', '12-8': 'kaaba', '12-9': 'arafah', '12-10': 'star8', '12-11': 'kaaba', '12-12': 'kaaba', '12-13': 'kaaba'
    },
    tab: { today: 'sun', cal: 'calendar-hijri', events: 'stars', qibla: 'kaaba', settings: 'settings' }   // star8 read as a gear in the tab bar
  };

  var DIRECTIONAL = { 'chevron-forward': 1, 'chevron-back': 1, 'arrow-forward': 1, 'arrow-back': 1 };   // drawn for LTR, mirrored in RTL
  var warned = {};
  function warn(name) {
    if (warned[name]) return; warned[name] = 1;
    try { if (root.console) root.console.warn('TQIcons: unknown icon "' + name + '"'); } catch (e) {}
  }
  function key(name) { name = String(name == null ? '' : name); return I[name] ? name : (A[name] && I[A[name]] ? A[name] : null); }
  function parts(k, o) { var d = I[k]; return typeof d === 'function' ? d(o || {}) : d; }
  function isRtl(o) {
    if (o && o.dir) return o.dir === 'rtl';
    try { var de = root.document && root.document.documentElement; return !!de && (de.dir || de.getAttribute('dir') || '').toLowerCase() === 'rtl'; } catch (e) { return false; }
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function split(list) {
    var s = '', fl = '';
    for (var i = 0; i < list.length; i++) { var p = list[i]; if (!p) continue; if (p.charAt(0) === '*') fl += p.slice(1); else s += p; }
    return { s: s, f: fl };
  }

  function svg(name, o) {
    try {
      o = o || {};
      var k = key(name); if (!k) { warn(name); return ''; }
      var p = split(parts(k, o));
      var size = +o.size > 0 ? +o.size : 24, sw = +o.stroke > 0 ? +o.stroke : 1.75;
      var body = (p.s ? '<path d="' + p.s + '"/>' : '') + (p.f ? '<path d="' + p.f + '" fill="currentColor" stroke="none"/>' : '');
      if (DIRECTIONAL[k] && isRtl(o)) body = '<g transform="matrix(-1 0 0 1 24 0)">' + body + '</g>';
      var a11y = o.title ? ' role="img"' : ' aria-hidden="true" focusable="false"';
      return '<svg xmlns="http://www.w3.org/2000/svg" class="tqi tqi-' + k + (o.cls ? ' ' + esc(o.cls) : '') + '" width="' + size + '" height="' + size +
        '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round"' + a11y + '>' +
        (o.title ? '<title>' + esc(o.title) + '</title>' : '') + body + '</svg>';
    } catch (e) { warn(name); return ''; }
  }

  function draw(ctx, name, x, y, size, o) {
    try {
      o = o || {};
      var k = key(name); if (!k) { warn(name); return false; }
      if (!ctx || typeof root.Path2D !== 'function') return false;
      var p = split(parts(k, o)), s = (+size > 0 ? +size : 24) / 24;
      ctx.save();
      ctx.translate(x, y);
      if (DIRECTIONAL[k] && isRtl(o)) { ctx.translate(24 * s, 0); ctx.scale(-1, 1); }
      ctx.scale(s, s);
      var col = o.color || ctx.fillStyle;
      ctx.strokeStyle = col; ctx.fillStyle = col;
      ctx.lineWidth = +o.stroke > 0 ? +o.stroke : 1.75; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (p.s) ctx.stroke(new root.Path2D(p.s));
      if (p.f) ctx.fill(new root.Path2D(p.f));
      ctx.restore();
      return true;
    } catch (e) { try { ctx.restore(); } catch (e2) {} return false; }
  }

  root.TQIcons = {
    svg: svg,
    draw: draw,
    has: function (name) { return !!key(name); },
    names: Object.keys(I),
    aliases: A,
    map: MAP
  };
})(typeof window !== 'undefined' ? window : this);

/*
 * The home screen for web-app TVs (LG webOS, Samsung Tizen), with the Android app's design and behavior (HomeView):
 *  - top: the "For You" title and the tabs (Explore, Movies, Shows); icon-only glass buttons at the right (Live TV,
 *    HDMI Inputs, Settings) and the crypto quotes at the end of the tab row;
 *  - three picks for this hour in the selected tab; the background is the focused one's photo, blurred, almost white;
 *  - the glass shelf with the apps; ↓ opens the drawer (inputs, shortcuts, weather, prices); ↑ or Back closes it;
 *  - a night look from sunset to sunrise; a screensaver after a few idle minutes.
 * The remote's arrows, OK and Back move the focus; a pointer (LG's Magic Remote) focuses what it points at.
 */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  function sym(name, parent, size) {
    var s = el('span', 'sym', parent);
    s.style.webkitMaskImage = 'url(symbols/' + name + '.png)';
    s.style.maskImage = 'url(symbols/' + name + '.png)';
    if (size) { s.style.width = size + 'px'; s.style.height = size + 'px'; }
    return s;
  }

  function coin(i, parent) {
    var c = window.COINS && window.COINS[i];
    if (!c) return;
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 32 32');
    // Old WebKit (Tizen 2) draws an SVG without them at 300×150; the CSS still sets the size everywhere it's shown.
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    for (var k = 0; k < c.length; k++) {
      var p = document.createElementNS(ns, 'path');
      p.setAttribute('d', c[k]);
      p.setAttribute('fill-rule', 'evenodd');
      svg.appendChild(p);
    }
    parent.appendChild(svg);
  }

  function hasClass(e, c) { return (' ' + e.className + ' ').indexOf(' ' + c + ' ') >= 0; }
  function setClass(e, c, on) {
    if (!e) return;
    if (on && !hasClass(e, c)) e.className = (e.className + ' ' + c).replace(/^\s+/, '');
    else if (!on && hasClass(e, c)) e.className = (' ' + e.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, '');
  }

  var stage = $('stage'), body = document.body;

  /**
   * The 1920 × 1080 stage fills the window (on the TV it already is 1920 × 1080). A TV's window only gets shorter for
   * the keyboard (Samsung's resizes it while the city or key field has focus): there the stage keeps its width and the
   * keyboard covers its bottom, as in other apps. Fitted to the short window, it shrank into the top left beside a white
   * band (#399).
   */
  function fit() {
    var s = TV.name !== 'browser' ? window.innerWidth / 1920 : Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    stage.style.webkitTransform = stage.style.transform = s === 1 ? '' : 'scale(' + s + ')';
  }

  // MARK: - Right to left

  // In a right-to-left language (Arabic) the screen is mirrored: x is the distance from the start edge, which is the
  // left one in English and the right one in Arabic. The arrows follow it (move), and the stylesheet's .rtl rules
  // mirror what isn't placed here.
  var rtl = false;

  function direction() {
    rtl = I18N.rtl;
    setClass(body, 'rtl', rtl);
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  }

  /** x pixels in from the start edge. */
  function startAt(node, x) {
    node.style.left = rtl ? 'auto' : x + 'px';
    node.style.right = rtl ? x + 'px' : 'auto';
  }

  /** x pixels in from the end edge. */
  function endAt(node, x) {
    node.style.left = rtl ? x + 'px' : 'auto';
    node.style.right = rtl ? 'auto' : x + 'px';
  }

  /** The arrow of a row that goes on (Search, Save): it points the way forward, which is left when mirrored. */
  function forward(parent) {
    var arrow = sym('chevron_right', parent);
    if (rtl) arrow.style.webkitTransform = arrow.style.transform = 'scaleX(-1)';
    return arrow;
  }

  /** A slide of x pixels toward the end edge, as a transform. */
  function slide(node, x) {
    node.style.webkitTransform = node.style.transform = 'translateX(' + (rtl ? -x : x) + 'px)';
  }

  // MARK: - Apps on the shelf

  /** Shelf apps in this order when installed, like the Android app: key, LG app id, name on the TV, brand gradient. */
  var SHELF = [
    ['netflix', /^netflix$/, /netflix/i, ['#0A0A0A', '#000000']],
    ['youtube', /youtube/, /^youtube$/i, ['#1C1C1E', '#09090A']],
    ['prime', /^amazon$/, /prime video|^amazon( instant)? video$/i, ['#2AA8FF', '#0A68D4']],   // not Amazon Alexa
    ['disney', /disney/, /disney/i, ['#173584', '#08143F']],
    ['max', /hbo|wbd/, /^(hbo )?max$|hbo max/i, ['#5C30E8', '#221684']],
    ['appletv', /appletv|apple\.tv/, /apple tv/i, ['#1C1C1E', '#000000']],
    ['hulu', /^hulu/, /hulu/i, ['#1CE783', '#0B8F4E']],
    ['paramount', /paramount|cbs/, /paramount/i, ['#0064FF', '#002A86']],
    ['peacock', /peacock/, /peacock/i, ['#1C1C1E', '#000000']],
    ['nfl', /nfl/, /^nfl/i, ['#013369', '#00163D']],
    ['globoplay', /globoplay/, /globoplay/i, ['#FF8A1F', '#FF2D5A']],
    ['jellyfin', /jellyfin/i, /jellyfin/i, ['#AA5CC3', '#00A4DC']],
    ['spotify', /spotify/, /spotify/i, ['#1DB954', '#0F7A36']]
  ];
  // Apps shown at once, as on Android: 8 (today's smallest tiles, 178 wide); the shelf scrolls for the rest. The
  // built-in list keeps 8 too.
  var SHELF_VISIBLE = 8, FEW_APPS = 8;

  function shelfKey(app) {
    for (var i = 0; i < SHELF.length; i++) if (SHELF[i][1].test(app.id) || SHELF[i][2].test(app.title)) return SHELF[i];
    return null;
  }

  function darken(hex, f) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#161618';
    var n = parseInt(m[1], 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return 'rgb(' + Math.round(r * f) + ',' + Math.round(g * f) + ',' + Math.round(b * f) + ')';
  }

  /** A name that fits the tile on one line (the font shrinks for long names). */
  function wordFit(title, width, max) {
    return Math.max(18, Math.min(max, Math.floor(width * 0.8 / (Math.max(4, title.length) * 0.56))));
  }

  // MARK: - Logos

  // The TV's icons are small squares with their own background (white behind Netflix, black behind Max). Like the
  // Android app does with the TV art, the logo is lifted off it once: the background goes transparent and the rest is
  // cropped to the logo, which then fills the tile on the brand's color.
  var lifted = {};   // icon url -> {src, bg: [r, g, b], ink: luminance histogram} or false (keep the icon as it is)
  var LIFT_SIZE = 240;

  // Lifting reads every pixel, which a slow TV feels at each start: the results are kept between starts, for this
  // build only (a new install may bring new logos).
  var LIFT_STORE = 'fmtv.lifted';
  try {
    var kept = JSON.parse(localStorage.getItem(LIFT_STORE) || 'null');
    if (kept && kept.build === CONFIG.buildId && kept.map) lifted = kept.map;
  } catch (e) {}
  var liftSave = 0;
  function keepLifted() {
    clearTimeout(liftSave);
    liftSave = setTimeout(function () {
      try { localStorage.setItem(LIFT_STORE, JSON.stringify({build: CONFIG.buildId, map: lifted})); } catch (e) {}
    }, 3000);
  }

  // sRGB (0-255) to linear light, computed once: lift() needs it for every pixel, and old TVs are slow at Math.pow.
  var LINEAR = [];
  for (var li = 0; li < 256; li++) LINEAR[li] = li <= 10 ? li / 255 / 12.92 : Math.pow((li / 255 + 0.055) / 1.055, 2.4);

  /** Relative luminance (0-1) of an sRGB color (whole numbers, as read from the canvas). */
  function luminance(r, g, b) {
    return 0.2126 * LINEAR[r] + 0.7152 * LINEAR[g] + 0.0722 * LINEAR[b];
  }

  function rgbOf(color) {
    var m = /^#?([0-9a-f]{6})$/i.exec(color || '');
    if (m) { var n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
    m = /rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(color || '');
    return m ? [+m[1], +m[2], +m[3]] : [0, 0, 0];
  }

  /**
   * The background of an icon whose edges change smoothly instead of being one color (Disney+'s and SkyShowtime's
   * gradients, Vodafone TV's vignette, Movistar Plus+'s grey to black on a 2019 Q70R): the colors along its four edges,
   * a little inside, for a Coons patch between them (patch()). null when an edge is clear or jumps: a picture, not a
   * background.
   */
  function ramp(px, w, h, inset) {
    var N = 16, x0 = inset, x1 = w - 1 - inset, y0 = inset, y1 = h - 1 - inset;
    if (x1 - x0 < N || y1 - y0 < N) return null;
    var sum = [0, 0, 0];
    function side(xa, ya, xb, yb) {   // N + 1 colors from (xa, ya) to (xb, yb)
      var out = [], prev = null;
      for (var s = 0; s <= N; s++) {
        var i = (Math.round(ya + s / N * (yb - ya)) * w + Math.round(xa + s / N * (xb - xa))) * 4;
        if (px[i + 3] < 250) return null;
        var c = [px[i], px[i + 1], px[i + 2]];
        if (prev && Math.max(Math.abs(c[0] - prev[0]), Math.abs(c[1] - prev[1]), Math.abs(c[2] - prev[2])) > 48) return null;
        sum[0] += c[0]; sum[1] += c[1]; sum[2] += c[2];
        out.push(prev = c);
      }
      return out;
    }
    var top = side(x0, y0, x1, y0), bottom = side(x0, y1, x1, y1), left = side(x0, y0, x0, y1), right = side(x1, y0, x1, y1);
    if (!top || !bottom || !left || !right) return null;
    // Each column's top and bottom colors, each row's left and right ones, and where it sits between the edges (0-1).
    function spread(edge, n, a, b) {
      var out = [], at = [];
      for (var z = 0; z < n; z++) {
        var t = Math.max(0, Math.min(1, (z - a) / (b - a))), f = t * N, s = Math.min(N - 1, Math.floor(f)), r = f - s;
        for (var c = 0; c < 3; c++) out.push(edge[s][c] + (edge[s + 1][c] - edge[s][c]) * r);
        at.push(t);
      }
      return {rgb: out, at: at};
    }
    var cols = spread(top, w, x0, x1), colsB = spread(bottom, w, x0, x1), rows = spread(left, h, y0, y1);
    var corners = [];
    for (var c = 0; c < 3; c++) {
      corners.push((top[0][c] + left[0][c]) / 2, (top[N][c] + right[0][c]) / 2,
        (bottom[0][c] + left[N][c]) / 2, (bottom[N][c] + right[N][c]) / 2);
    }
    var n = 4 * (N + 1);
    return {t: cols.rgb, b: colsB.rgb, l: rows.rgb, r: spread(right, h, y0, y1).rgb, u: cols.at, v: rows.at,
      corners: corners, mean: [Math.round(sum[0] / n), Math.round(sum[1] / n), Math.round(sum[2] / n)]};
  }

  /** Channel c of ramp()'s background at (x, y): the edges blended in, less the corners counted twice. */
  function patch(g, x, y, c) {
    var u = g.u[x], v = g.v[y], k = c * 4;
    return (1 - v) * g.t[x * 3 + c] + v * g.b[x * 3 + c] + (1 - u) * g.l[y * 3 + c] + u * g.r[y * 3 + c] -
      ((1 - u) * (1 - v) * g.corners[k] + u * (1 - v) * g.corners[k + 1] + (1 - u) * v * g.corners[k + 2] +
        u * v * g.corners[k + 3]);
  }

  function lift(img) {
    var w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return false;
    var f = Math.min(1, LIFT_SIZE / Math.max(w, h));
    w = Math.max(1, Math.round(w * f));
    h = Math.max(1, Math.round(h * f));
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var g = canvas.getContext('2d');
    var data;
    try {
      g.drawImage(img, 0, 0, w, h);
      data = g.getImageData(0, 0, w, h);
    } catch (e) {
      return false;   // a TV that doesn't let the page read its icons
    }
    var px = data.data;
    // The background: the most common color a little inside the edges (rounded icons have transparent corners).
    var votes = {}, best = null, bestN = 0, inset = Math.round(Math.min(w, h) * 0.08);
    for (var s = 0; s < 64; s++) {
      var t = s % 16 / 16, side = s >> 4;
      var x = side < 2 ? Math.round(inset + t * (w - 2 * inset)) : side === 2 ? inset : w - 1 - inset;
      var y = side < 2 ? (side === 0 ? inset : h - 1 - inset) : Math.round(inset + t * (h - 2 * inset));
      var i = (y * w + x) * 4;
      var key = px[i + 3] < 128 ? 'clear' : (px[i] >> 4) + ',' + (px[i + 1] >> 4) + ',' + (px[i + 2] >> 4);
      votes[key] = (votes[key] || 0) + 1;
      if (votes[key] > bestN) { bestN = votes[key]; best = key === 'clear' ? null : [px[i], px[i + 1], px[i + 2]]; }
    }
    // Not one color all along the edge: a gradient or a vignette, taken away pixel by pixel when it's smooth. Against
    // its near-black end, a pixel a few levels darker isn't ink (Movistar Plus+'s last rows, HBO Max's vignette).
    var grad = bestN < 64 ? ramp(px, w, h, inset) : null, under = [0, 0, 0], dark = grad ? 64 : 1;
    if (grad) best = grad.mean;
    var minX = w, minY = h, maxX = -1, maxY = -1, ink = [0, 0, 0, 0, 0, 0, 0, 0], inkSum = 0;
    for (var p = 0; p < w * h; p++) {
      var j = p * 4, a = px[j + 3] / 255;
      if (best) {
        // color to alpha: how far each channel is from the background, as a share of how far it could go, so the
        // anti-aliased edges come out as the logo's color, partly clear, without a fringe of the background
        var k = 0, c;
        for (c = 0; c < 3; c++) {
          var v = px[j + c], o = under[c] = grad ? patch(grad, p % w, (p / w) | 0, c) : best[c];
          k = Math.max(k, v > o ? (v - o) / Math.max(1, 255 - o) : (o - v) / Math.max(dark, o));
        }
        k = Math.max(0, Math.min(1, (k - 0.1) / 0.9));   // compression noise stays clear
        // Outside the edges a gradient was read on, it keeps going (Disney+'s brightens in its last rows): background.
        if (grad && (p % w < inset || p % w >= w - inset || p < inset * w || p >= (h - inset) * w)) k = 0;
        if (k > 0 && k < 1) {
          for (c = 0; c < 3; c++) px[j + c] = Math.max(0, Math.min(255, under[c] + (px[j + c] - under[c]) / k));
        }
        a *= k;
      }
      px[j + 3] = Math.round(a * 255);
      if (a > 0.3) {
        var px0 = p % w, py0 = (p / w) | 0;
        if (px0 < minX) minX = px0;
        if (px0 > maxX) maxX = px0;
        if (py0 < minY) minY = py0;
        if (py0 > maxY) maxY = py0;
        ink[Math.min(7, Math.floor(Math.sqrt(luminance(px[j], px[j + 1], px[j + 2])) * 8))] += a;
        inkSum += a;
      }
    }
    // Nothing left, or nothing taken away (a picture rather than a logo on a background): keep the icon.
    if (maxX < 0 || (maxX - minX > w * 0.96 && maxY - minY > h * 0.96)) return false;
    var crop = document.createElement('canvas');
    crop.width = maxX - minX + 1;
    crop.height = maxY - minY + 1;
    g.putImageData(data, 0, 0);
    crop.getContext('2d').drawImage(canvas, minX, minY, crop.width, crop.height, 0, 0, crop.width, crop.height);
    for (var b = 0; b < 8; b++) ink[b] /= inkSum;
    try {
      return {src: crop.toDataURL('image/png'), bg: best, ink: ink};
    } catch (e2) {
      return false;
    }
  }

  /**
   * Share of the logo that hardly shows on a tile of this luminance (YouTube's black type on a dark tile). Each bin
   * of the histogram holds the ink whose square-root luminance falls in it.
   */
  function unseen(ink, tileLum) {
    var share = 0;
    for (var b = 0; b < 8; b++) {
      var l = Math.pow((b + 0.5) / 8, 2);
      if ((Math.max(l, tileLum) + 0.05) / (Math.min(l, tileLum) + 0.05) < 1.8) share += ink[b];
    }
    return share;
  }

  function paint(box, top, bottom) {
    box.style.background = '-webkit-linear-gradient(top, ' + top + ', ' + bottom + ')';
    box.style.background = 'linear-gradient(' + top + ', ' + bottom + ')';
  }

  /** A color that is clearly a hue (Crunchyroll's orange), not black, white or a gray. */
  function colorful(rgb) {
    return Math.max(rgb[0], rgb[1], rgb[2]) - Math.min(rgb[0], rgb[1], rgb[2]) >= 96;
  }

  /**
   * The logo's box in its own proportions, as large as object-fit: contain draws it. Chrome 38 (webOS 3) ignores
   * object-fit while a tile next to it animates, and the logo stretched to its 70% x 50% box until the move ended.
   * Not laid out yet (a closed sheet): object-fit stays, and fitLogos() runs when the sheet opens.
   */
  function fitLogo(img) {
    var box = img.parentNode, bw = img.offsetWidth, bh = img.offsetHeight, nw = img.naturalWidth, nh = img.naturalHeight;
    if (!box || !bw || !bh || !nw || !nh || img.style.width) return;
    var s = Math.min(bw / nw, bh / nh);
    img.style.width = nw * s / box.offsetWidth * 100 + '%';
    img.style.height = nh * s / box.offsetHeight * 100 + '%';
  }

  function fitLogos(root) {
    var imgs = root.querySelectorAll('img.logo');
    for (var i = 0; i < imgs.length; i++) if (imgs[i].complete) fitLogo(imgs[i]);
  }

  /** own: the tile has the TV's color for the app, not one of SHELF's. */
  function showLogo(img, box, top, bottom, logo, own) {
    img.className = 'logo';
    img.onload = function () { img.onload = null; fitLogo(img); };
    img.src = logo.src;
    if (img.complete) fitLogo(img);
    var a = rgbOf(top), z = rgbOf(bottom);
    var tileLum = (luminance(a[0], a[1], a[2]) + luminance(z[0], z[1], z[2])) / 2;
    // The tile takes the icon's background when the logo only reads on it, and when that background is the brand's
    // color: LG's bgColor isn't always the icon's (Crunchyroll's is black, on an orange icon).
    if (logo.bg && ((own && colorful(logo.bg)) || unseen(logo.ink, tileLum) > 0.35)) {
      var bg = 'rgb(' + logo.bg.join(',') + ')';
      var hex = '#' + ((1 << 24) | (logo.bg[0] << 16) | (logo.bg[1] << 8) | logo.bg[2]).toString(16).slice(1);
      paint(box, bg, darken(hex, 0.93));
    }
  }

  /** An app's face: its logo on its brand color (or its name, when the icon can't be read). */
  function face(app, box, wordSize) {
    var k = shelfKey(app);
    var top = k ? k[3][0] : app.color ? darken(app.color, 0.92) : '#2A2A2E';
    var bottom = k ? k[3][1] : app.color ? darken(app.color, 0.62) : '#161618';
    paint(box, top, bottom);
    var word = el('div', 'word', box, I18N.name(app.title));
    if (wordSize) word.style.fontSize = wordSize + 'px';
    if (app.icon) {
      var img = el('img', '', box), url = app.icon;
      var show = function () {
        if (lifted[url]) { showLogo(img, box, top, bottom, lifted[url], !k); return; }
        if (lifted[url] !== false) {
          img.onload = function () {
            img.onload = null;
            if (lifted[url] === undefined) { lifted[url] = lift(img); keepLifted(); }
            if (lifted[url]) showLogo(img, box, top, bottom, lifted[url], !k);
          };
        }
        img.src = url;
      };
      word.style.visibility = 'hidden';
      img.onerror = function () {
        // The TV's icon didn't load (an LG whose API is on port 3001 lists them as https on its own certificate):
        // our logo where there is one, then the name.
        if (app.logo && url !== app.logo) { url = app.logo; show(); return; }
        if (img.parentNode) img.parentNode.removeChild(img);
        word.style.visibility = '';
      };
      show();
    }
  }

  var apps = [], shelf = [], others = [], inputs = [];

  /** shelf_apps in config.properties: the shelf in that order, by id or name (part of it). */
  var WANTED = (CONFIG.shelfApps || []).map(function (s) { return s.toLowerCase(); });

  function pickShelf() {
    if (WANTED.length && Prefs.shelfConfig() !== WANTED.join(',')) {
      Prefs.set('shelf', null);
      Prefs.set('shelfConfig', WANTED.join(','));
    }
    var chosen = Prefs.shelf(), out = [];
    if (chosen) {
      for (var i = 0; i < chosen.length; i++) {
        for (var j = 0; j < apps.length; j++) if (apps[j].id === chosen[i]) { out.push(apps[j]); break; }   // one tile per id
      }
    } else if (WANTED.length) {
      for (var w = 0; w < WANTED.length; w++) {
        for (var k = 0; k < apps.length; k++) {
          var id = apps[k].id.toLowerCase(), title = apps[k].title.toLowerCase();
          if ((id.indexOf(WANTED[w]) >= 0 || title.indexOf(WANTED[w]) >= 0) && out.indexOf(apps[k]) < 0) { out.push(apps[k]); break; }
        }
      }
      if (!out.length) out = apps.slice(0, FEW_APPS);
    } else {
      for (var s = 0; s < SHELF.length && out.length < FEW_APPS; s++) {
        for (var a = 0; a < apps.length; a++) {
          if ((SHELF[s][1].test(apps[a].id) || SHELF[s][2].test(apps[a].title)) && out.indexOf(apps[a]) < 0) { out.push(apps[a]); break; }
        }
      }
      if (!out.length) out = apps.slice(0, FEW_APPS);
    }
    shelf = out;
    others = apps.filter(function (x) { return shelf.indexOf(x) < 0; });
  }

  // MARK: - Focus

  var Z = {TOP: 'top', CARDS: 'cards', MUSIC: 'music', SHELF: 'shelf', DRAWER: 'drawer', APPS: 'apps', SETTINGS: 'settings', EDIT: 'edit', LANG: 'lang', CITY: 'city', KEY: 'key', ABOUT: 'about'};
  var st = {zone: Z.SHELF, top: 0, tab: 0, card: 0, music: 1, shelf: 0, drawer: 0, grid: 0, row: 0, edit: 0, lang: 0, city: 0, key: 0};
  var cards = [];

  function sheetOpen() { return st.zone === Z.APPS || st.zone === Z.SETTINGS || st.zone === Z.EDIT || st.zone === Z.LANG || st.zone === Z.CITY || st.zone === Z.KEY || st.zone === Z.ABOUT; }

  function updateFocus() {
    var i, list;
    list = $('tabs').children;
    for (i = 0; i < list.length; i++) {
      setClass(list[i], 'on', i === st.tab);
      setClass(list[i], 'focus', st.zone === Z.TOP && st.top === i);
    }
    list = $('buttons').children;
    for (i = 0; i < list.length; i++) setClass(list[i], 'focus', st.zone === Z.TOP && st.top === 3 + i);
    setClass($('quotes'), 'hide', st.zone === Z.TOP && st.top >= 3);
    layoutCards();
    list = $('cards').children;
    for (i = 0; i < list.length; i++) setClass(list[i], 'focus', st.zone === Z.CARDS && st.card === i);
    list = document.querySelectorAll('#music .ctl .round');
    for (i = 0; i < list.length; i++) setClass(list[i], 'focus', st.zone === Z.MUSIC && st.music === i);
    list = $('tiles').children;
    for (i = 0; i < list.length; i++) setClass(list[i], 'focus', st.zone === Z.SHELF && st.shelf === i);
    revealShelf();
    list = document.querySelectorAll('#drawer .key');
    for (i = 0; i < list.length; i++) setClass(list[i], 'focus', st.zone === Z.DRAWER && st.drawer === i);
    list = document.querySelectorAll('#apps .cell');
    for (i = 0; i < list.length; i++) setClass(list[i], 'focus', st.zone === Z.APPS && st.grid === i);
    var rows = Math.max(1, Math.ceil(others.length / 5)), r = Math.floor(st.grid / 5), first = Math.max(0, Math.min(rows - 3, r - 1));
    $('apps').lastChild.style.webkitTransform = $('apps').lastChild.style.transform = 'translateY(' + (-first * 239) + 'px)';
    focusRows($('settings'), st.row, st.zone === Z.SETTINGS);
    focusRows($('shelfedit'), st.edit, st.zone === Z.EDIT);
    focusRows($('langpick'), st.lang, st.zone === Z.LANG);
    if (langHint) langHint.textContent = I18N.digits((st.lang + 1) + ' / ' + languageChoices().length) + '  ·  ' + tr('OK picks, Back cancels.');
    focusRows($('citypick'), st.city, st.zone === Z.CITY);
    focusRows($('keypick'), st.key, st.zone === Z.KEY);
    setClass(body, 'drawer-open', st.zone === Z.DRAWER);
    followSoon();
  }

  function focusRows(sheet, index, on) {
    var rows = sheet.querySelectorAll('.row');
    for (var i = 0; i < rows.length; i++) setClass(rows[i], 'focus', on && i === index);
    var holder = sheet.querySelector('.rows');
    if (!holder) return;
    var visible = 7, first = Math.max(0, Math.min(rows.length - visible, index - 3));
    holder.style.webkitTransform = holder.style.transform = 'translateY(' + (-first * 78) + 'px)';
  }

  function nearest(nodes, x) {
    var best = 0, bestD = 1e9;
    for (var i = 0; i < nodes.length; i++) {
      var r = nodes[i].getBoundingClientRect(), d = Math.abs((r.left + r.right) / 2 - x);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  function centerX(node) {
    if (!node) return 960;
    var r = node.getBoundingClientRect();
    return (r.left + r.right) / 2;
  }

  // MARK: - Top: title, tabs, buttons, quotes

  var TAB_KIND = [null, 'movie', 'tv'];

  function renderTop() {
    $('title').textContent = tr('For You');
    var tabs = $('tabs');
    tabs.innerHTML = '';
    var names = [tr('Explore'), tr('Movies'), tr('Shows')];
    for (var i = 0; i < 3; i++) {
      var t = el('button', 'tab', tabs, names[i]);
      hover(t, Z.TOP, i);
    }
    var buttons = $('buttons');
    buttons.innerHTML = '';
    var own = boxKey() !== 'live';
    var defs = [[own ? 'tv' : 'live_tv', own ? boxLabel() : tr('light|Live TV')], ['hdmi', tr('HDMI Inputs')], ['settings', tr('light|Settings')]];
    for (var b = 0; b < 3; b++) {
      var r = el('button', 'round' + (b === 2 ? ' last' : ''), buttons);
      sym(defs[b][0], r);
      el('div', 'tip', r, defs[b][1]);
      hover(r, Z.TOP, 3 + b);
    }
    buttonsRoom = -1;
    placeButtons();
  }

  var buttonsRoom = -1;

  /**
   * The buttons sit at the end edge of the screen: the right, or the left when mirrored. Home Settings > Small clock
   * puts the time there while the picks show (without them the big clock is on screen), and the buttons make room.
   */
  function placeButtons() {
    var clock = $('smallclock'), on = Prefs.cornerClock() && !hasClass(body, 'no-picks');
    setClass(body, 'small-clock', on);
    var room = on ? clock.offsetWidth + 16 : 0, list = $('buttons').children;
    if (room === buttonsRoom) return;
    buttonsRoom = room;
    for (var b = 0; b < list.length; b++) startAt(list[b], 1596 + 88 * b - room);
  }

  /** Row 1 is the S&P 500 and row 2 the temperature outside, where Ethereum and Solana were: icon and value for a row. */
  function quoteIcon(i, parent, size) {
    if (i === 1) trend(parent, size);
    else if (i === 2) {
      // The weather's own symbol (sun, moon, clouds, rain...) in its color, so it reads at a glance.
      var w = Data.weather, name = w ? Data.symbol(w.code, w.isDay) : 'sunny';
      sym(name, parent, size).style.color = WEATHER_COLORS[name] || '#B0BEC5';
    }
    else coin(i, parent);
  }

  var WEATHER_COLORS = {
    sunny: '#FFC107', partly_cloudy_day: '#FFD54F', clear_night: '#D6DCFF', partly_cloudy_night: '#B8C2FF',
    cloud: '#B0BEC5', foggy: '#CFD8DC', rainy: '#4FC3F7', thunderstorm: '#FFB300', snowflake: '#E1F5FE'
  };

  function quoteValue(i, compact) {
    if (i === 1) return compact ? Data.compact(Data.spx) : Data.points(Data.spx);
    if (i === 2) return Data.weather ? Data.degrees(Data.weather.temp) : '—';
    return compact ? Data.compact(Data.prices[i]) : Data.money(Data.prices[i]);
  }

  /** A rising-line icon for the S&P 500, drawn like the coins (an SVG the CSS colors). */
  function trend(parent, size) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 32 32');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    var p = document.createElementNS(ns, 'path');
    p.setAttribute('d', 'M3 25.5 L11.5 17 L17.5 23 L25 15.5 L20.5 15.5 L20.5 11.5 L30 11.5 L30 21 L26 21 L26 18.5 L17.5 27 L11.5 21 L5.8 26.7 Z');
    svg.appendChild(p);
    parent.appendChild(svg);
  }

  /*
   * A number that changed rolls, like an odometer: each changed character's old self slides down and out as the new
   * one drops in from above. Characters lined up from the right, so $42,861 → $42,875 rolls only the last two.
   */
  function rollText(target, text, before) {
    target.innerHTML = '';
    if (!before || before === text) { target.textContent = text; return; }
    var plain = '', rolled = 0;
    for (var i = 0; i < text.length; i++) {
      var j = before.length - (text.length - i), was = j >= 0 ? before.charAt(j) : '', c = text.charAt(i);
      if (was === c) { plain += c; continue; }
      if (plain) { target.appendChild(document.createTextNode(plain)); plain = ''; }
      var box = el('span', 'roll', target), col = el('span', 'col', box);
      el('b', '', col, c);
      el('b', '', col, was || ' ');
      col.style.webkitAnimationDelay = col.style.animationDelay = (rolled++ * 45) + 'ms';
    }
    if (plain) target.appendChild(document.createTextNode(plain));
  }

  var quotesShown = {};
  function renderQuotes() {
    var q = $('quotes'), coins = Data.activeCoins(), now = {};
    q.innerHTML = '';
    for (var i = 0; i < coins.length; i++) {
      var item = el('span', 'q q' + coins[i], q);
      quoteIcon(coins[i], item, 15);
      var v = quoteValue(coins[i], true);
      rollText(el('span', 'val', item), v, quotesShown['v' + coins[i]]);
      now['v' + coins[i]] = v;
      // Bitcoin's and the S&P's day, under them: +0.8% in green, −1.5% in red.
      var ch = coins[i] === 0 ? Data.changes[0] : coins[i] === 1 ? Data.spxChange : NaN;
      if (!isNaN(ch)) {
        var c = Data.change(ch);
        rollText(el('span', 'ch ' + (ch >= 0 ? 'up' : 'down'), item), c, quotesShown['c' + coins[i]]);
        now['c' + coins[i]] = c;
      }
    }
    quotesShown = now;
  }

  // MARK: - Picks and background

  var cardArt = [];   // each card's poster address as drawn

  function renderCards() {
    // TVmaze's picks (no TMDB key) are one list of shows: "Shows" stands alone as its name, and no tab takes focus.
    var only = Data.showsOnly();
    if (!Data.hasKey() && st.tab !== (only ? 2 : 0)) { st.tab = only ? 2 : 0; st.card = 0; }
    var list = Data.picks(TAB_KIND[st.tab]);
    var holder = $('cards');
    setClass(body, 'no-picks', !list.length);
    placeButtons();   // the small clock comes and goes with the picks
    setClass(body, 'no-key', !Data.hasKey() && !only);   // as on Android: no title or tabs that could never show anything
    setClass(body, 'shows-only', only);
    if (!Data.hasKey() && st.zone === Z.TOP && st.top < 3) st.top = 3;
    var same = list.length === cards.length;
    // The poster's address too: a style picked in Posters with ratings changes it for the same picks.
    for (var i = 0; same && i < list.length; i++) same = list[i].id === cards[i].id && list[i].backdrop === cards[i].backdrop && list[i].meta === cards[i].meta && Data.poster(list[i], 'w342') === cardArt[i];
    if (same && holder.children.length === list.length) { renderMusic(); return; }
    cards = list;
    cardArt = [];
    holder.innerHTML = '';
    for (var c = 0; c < list.length; c++) {
      var p = list[c], card = el('div', 'card', holder);
      var img = el('div', 'img', card);
      // Narrow: the poster (the backdrop cropped without one); the wide card fades its backdrop in over it, loaded then.
      var poster = el('div', 'layer', img);
      var art = Data.poster(p, 'w342');
      cardArt.push(art);
      poster.style.backgroundImage = 'url(' + (art || Data.image(p.backdrop, 'w780')) + ')';
      if (Data.rated(art)) ratedPoster(poster, p, art);
      el('div', 'layer back', img);
      el('div', 'name', card, I18N.name(p.title));
      if (p.meta) el('div', 'meta', card, p.meta);
      hover(card, Z.CARDS, c);
    }
    st.card = Math.min(st.card, Math.max(0, list.length - 1));
    if (!list.length && st.zone === Z.CARDS) st.zone = Z.SHELF;
    backdrop(list.length ? Data.image(list[st.card].backdrop, 'w300') : musicBackdrop());
    renderMusic();
    updateFocus();
  }

  // MARK: - Spotify: the song (or the last one) in the middle, its cover's color glowing around it

  function musicBackdrop() {
    var t = Music.on() && Music.track;
    return t && t.coverSmall ? t.coverSmall : '';
  }

  var musicCover = '';

  /*
   * MARK: - The visualizer, on the song's beat. Spotify keeps the sound from apps and no longer gives its beat
   * analysis to new apps, so the song's tempo and energy come from ReccoBeats (by its Spotify id, no key), and the
   * bars hit in time with where the song is (Music.position): the middle ones on every beat like a kick drum, the
   * next ones on 2 and 4 like a snare or on the off-beats, the outer ones on the eighths like a hi-hat. Louder,
   * more energetic songs hit harder. Mirrored around the middle.
   */
  var features = {}, songFeel = {tempo: 110, energy: 0.6, dance: 0.6, speech: 0.1};
  function songId(t) { var m = t && /^spotify:track:([A-Za-z0-9]+)$/.exec(t.uri || ''); return m ? m[1] : ''; }

  /** A number for each song, so its bass line, chords and drum pattern are its own and the same every time. */
  function songSeed(s) { var h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return h + 1; }

  function loadFeel(t, done) {
    var id = songId(t), seed = songSeed((t && t.uri) || '');
    var plain = {tempo: 110, energy: 0.6, dance: 0.6, speech: 0.1, inst: 0.1, seed: seed};
    if (!id) { done(plain); return; }
    if (features[id]) { done(features[id]); return; }
    var x = new XMLHttpRequest();
    x.open('GET', 'https://api.reccobeats.com/v1/audio-features?ids=' + id, true);
    x.timeout = 8000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) return;
      var f = null;
      try {
        var c = JSON.parse(x.responseText).content[0];
        if (c && c.tempo > 30) {
          f = {tempo: c.tempo, energy: c.energy, dance: c.danceability, speech: c.speechiness,
            inst: c.instrumentalness || 0, seed: seed};
        }
      } catch (e) {}
      // Not in its catalogue: an even, medium beat.
      features[id] = f || plain;
      done(features[id]);
    };
    x.send();
  }

  /*
   * The bars are drawn on a canvas every frame. Each one glides toward where the beat wants it (up in about a tenth
   * of a second, down in about half of one), so none of them jumps, and each is a pill: round at both ends at every
   * height, a dot at rest.
   */
  /** count bars of barW px, `pitch` px apart, `full` px high, in holder. */
  function makeBars(holder, count, pitch, barW, full) {
    var c = document.createElement('canvas'), v = [];
    c.width = (count - 1) * pitch + barW;
    c.height = full;
    holder.appendChild(c);
    for (var i = 0; i < count; i++) v.push(0);
    var list = {canvas: c, ctx: c.getContext('2d'), count: count, pitch: pitch, w: barW, full: full, v: v, color: '#FFFFFF'};
    drawBars(list);
    return list;
  }

  function drawBars(list) {
    var c = list.ctx, w = list.w, rad = w / 2, full = list.full;
    if (!c) return;
    c.clearRect(0, 0, list.canvas.width, full);
    c.fillStyle = list.color;
    c.globalAlpha = 0.88;
    c.beginPath();
    for (var i = 0; i < list.count; i++) {
      var h = w + list.v[i] * (full - w), x = i * list.pitch, top = full - h;
      c.moveTo(x, top + rad);
      c.arc(x + rad, top + rad, rad, Math.PI, 0);
      c.lineTo(x + w, full - rad);
      c.arc(x + rad, full - rad, rad, 0, Math.PI);
      c.closePath();
    }
    c.fill();
  }

  /** A number from 0 to 1 that looks random but is always the same for n. */
  function hash(n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

  /*
   * MARK: - How a real visualizer moves, rebuilt without the sound
   * A real one (Web Audio's AnalyserNode, Winamp, a car stereo) takes the sound's spectrum (an FFT) many times a
   * second, groups it into bands spaced by octaves (here 40 Hz in the middle to 16 kHz at the ends), turns each band's
   * power into decibels (so quiet and loud both show), and draws each band with a quick rise and a fall that speeds up
   * like gravity. Spotify keeps the sound from apps, so the spectrum is built from what makes one: a kick drum (a
   * thump in the lowest bands that slides down in pitch), a bass line (notes that hold, ducking under the kick in dance
   * music), a snare (a crack across the middle and the highs), hi-hats (short hiss at the top), a voice (syllables
   * whose pitch and vowel formants move through the middle bands, in phrases with breaths between) and the rest of the
   * band (chords that change each bar). Their timing follows the song's tempo and where the song is; how much of each,
   * the song's energy, danceability, speechiness and instrumentalness (ReccoBeats). Then the decibels, rise and fall.
   */
  var VIZ_LO = 40, VIZ_HI = 16000, VIZ_MIN_DB = -34;

  /** Smooth noise, 0 to 1, that wanders once per unit of t. */
  function wander(seed, t) {
    var i = Math.floor(t), f = t - i, a = hash(seed * 91.7 + i), b = hash(seed * 91.7 + i + 1);
    f = f * f * (3 - 2 * f);
    return a + (b - a) * f;
  }

  /** A hit's loudness `s` seconds after it: up in `attack`, then dying away with time constant `decay`. */
  function env(s, attack, decay) {
    if (s < 0) return 0;
    return s < attack ? s / attack : Math.exp(-(s - attack) / decay);
  }

  /** Beats since the latest of `hits` (beats into a 4-beat bar), counting the bar before. */
  function since(inBar, hits) {
    var best = 99;
    for (var i = 0; i < hits.length; i++) { var d = inBar - hits[i]; if (d < 0) d += 4; if (d < best) best = d; }
    return best;
  }

  /*
   * How much of a sound centred on `hz`, `width` octaves wide, a band at `f` hears. Bands and sounds are kept as
   * octaves (log2 of the frequency), worked out once, so each bell is one exp: the TV's processor is shared with
   * Spotify's player, which needs it more.
   */
  function oct(hz) { return Math.log(hz) / Math.LN2; }
  function bell(lf, lhz, width) { var d = (lf - lhz) / width; return d > 3 || d < -3 ? 0 : Math.exp(-d * d); }
  var bandOct = {};
  function bands(n) {
    if (bandOct[n]) return bandOct[n];
    var out = [];
    for (var k = 0; k < n; k++) out.push(oct(VIZ_LO * Math.pow(VIZ_HI / VIZ_LO, k / (n - 1))));
    return (bandOct[n] = out);
  }
  var O_3200 = oct(3200), O_190 = oct(190), O_3500 = oct(3500), O_10000 = oct(10000), O_7000 = oct(7000), O_900 = oct(900);

  /** Each band's level (0 to 1, as a visualizer shows it) `ms` into the song. */
  function spectrum(n, ms, feel) {
    var t = ms / 1000, beatS = 60 / feel.tempo, beat = t / beatS, bar = Math.floor(beat / 4), inBar = beat - bar * 4;
    var e = Math.min(1, feel.energy || 0.6), dance = feel.dance || 0.5, seed = feel.seed || 1, phrase = Math.floor(bar / 4);
    // The song breathes: a quieter verse, a fuller chorus, a build at the start.
    var loud = (0.62 + 0.38 * e) * (0.84 + 0.16 * wander(seed + 5, bar / 8)) * Math.min(1, 0.6 + bar * 0.05);
    // Drums. Four on the floor for dance songs, else a rock or pop pattern that changes every 4 bars.
    var four = dance > 0.66 && feel.tempo > 100 && feel.tempo < 140;
    var kicks = four ? [0, 1, 2, 3] : hash(seed + phrase) < 0.5 ? [0, 2, 2.5] : [0, 1.5, 2];
    var ks = since(inBar, kicks) * beatS, kick = env(ks, 0.004, 0.09 + 0.06 * (1 - e)) * (0.85 + 0.15 * hash(bar * 4 + Math.floor(inBar)));
    var kickHz = 50 + 80 * Math.exp(-ks / 0.025);   // the thump drops in pitch as it rings
    var fill = bar % 8 === 7 && inBar >= 3;           // a fill into the next phrase
    var snares = fill ? [1, 3, 3.25, 3.5, 3.75] : [1, 3];
    var snare = env(since(inBar, snares) * beatS, 0.003, 0.085) * (fill ? 0.9 : 1);
    var step = e > 0.72 ? 0.25 : 0.5, hs = (inBar % step) * beatS, hatN = Math.floor(beat / step);
    var openHat = (hatN * step) % 4 === 3.5 && hash(seed + bar) < 0.5;
    var hat = env(hs, 0.002, openHat ? 0.16 : 0.03) * (hatN % 2 ? 0.7 : 1);
    // Bass: a note every half bar, holding, ducking under the kick in dance music.
    var half = Math.floor(beat / 2), semis = [0, 3, 5, 7, 10, 12][Math.floor(hash(seed * 3 + half) * 6)];
    var bassHz = 41.2 * Math.pow(2, semis / 12), ns = (beat - half * 2) * beatS;
    var bass = (0.5 + 0.5 * Math.exp(-ns / 0.3)) * (dance > 0.6 ? 1 - 0.55 * kick : 1) * (0.55 + 0.35 * e);
    // A voice: syllables in phrases (no voice in the first 4 bars, a breath at each phrase's end, less when instrumental).
    var inst = feel.inst || 0, rate = feel.speech > 0.25 ? 3 : 2, syl = Math.floor(beat * rate), ss = (beat * rate - syl) * beatS / rate;
    var sings = bar >= 4 && inst < 0.6 && !(bar % 4 === 3 && inBar > 2.5) && hash(seed * 7 + phrase) > 0.12 && hash(syl * 1.3 + seed) > 0.18;
    var voice = sings ? env(ss, 0.025, 0.2) * (0.55 + 0.45 * hash(syl + seed)) * (0.6 + 0.5 * Math.min(1, feel.speech * 2 + 0.3)) : 0;
    var f0 = 165 * Math.pow(2, Math.floor(hash(syl * 2.1 + seed) * 10) / 12);
    var f1 = 380 + 520 * hash(syl * 3.7 + seed), f2 = 950 + 1700 * hash(syl * 5.3 + seed), hiss = hash(syl * 7.9 + seed) > 0.72 ? env(ss, 0.01, 0.05) : 0;
    // The rest of the band: three chord notes, a new chord each bar, struck on the beat (or each 8th when energetic).
    // Chord notes, as octaves (196 Hz up to 19 semitones).
    var c0 = oct(196) + Math.floor(hash(seed * 11 + bar * 3) * 19) / 12, c1 = oct(196) + Math.floor(hash(seed * 11 + bar * 3 + 1) * 19) / 12,
      c2 = oct(196) + Math.floor(hash(seed * 11 + bar * 3 + 2) * 19) / 12;
    var strum = e > 0.7 ? 0.5 : 1, stab = 0.3 + 0.7 * env((beat % strum) * beatS, 0.01, 0.22);
    var oKick = oct(kickHz), oBass = oct(bassHz), oF0 = oct(f0), oF1 = oct(f1), oF2 = oct(f2), lf, out = [], band = bands(n);
    var chordAmp = 0.16 * stab * (0.4 + 0.6 * e);
    for (var k = 0; k < n; k++) {
      var p = 0, a;
      lf = band[k];
      if (kick > 0.01) { a = kick * (bell(lf, oKick, 0.45) + 0.12 * bell(lf, O_3200, 1.2)); p += a * a; }
      a = bass * (bell(lf, oBass, 0.22) + 0.55 * bell(lf, oBass + 1, 0.22) + 0.3 * bell(lf, oBass + 1.585, 0.25)); p += a * a;
      if (snare > 0.01) { a = snare * (0.55 * bell(lf, O_190, 0.5) + 0.5 * bell(lf, O_3500, 1.6)); p += a * a; }
      if (hat > 0.01) { a = hat * 0.3 * bell(lf, O_10000, 0.9); p += a * a; }
      if (voice > 0.01 || hiss > 0.01) {
        a = voice * (0.5 * bell(lf, oF0, 0.15) + 0.35 * bell(lf, oF0 + 1, 0.15) + 0.6 * bell(lf, oF1, 0.35) + 0.45 * bell(lf, oF2, 0.4)) +
          0.25 * hiss * bell(lf, O_7000, 0.6);
        p += a * a;
      }
      a = chordAmp * (bell(lf, c0, 0.3) + bell(lf, c1, 0.3) + bell(lf, c2, 0.3) + 0.5 * bell(lf, O_900, 2.2)); p += a * a;
      var db = 10 * Math.log(p * loud * loud + 1e-6) / Math.LN10;
      db += (wander(k * 13 + seed, t * 6) - 0.5) * 1.5;   // the flicker every real FFT has, kept small
      out.push(Math.max(0, Math.min(1, (db - VIZ_MIN_DB) / -VIZ_MIN_DB)));
    }
    return out;
  }

  var raf = window.requestAnimationFrame || window.webkitRequestAnimationFrame ||
    function (f) { return setTimeout(function () { f(Date.now()); }, 33); };
  var vizBars = null, ambientBars = null, vizRunning = false, vizLast = 0, vizSkip = 0;
  // On a TV the music plays on the same weak processor (Spotify's player is in this page): the bars draw 30 times a
  // second there, not 60 (fewer would look jumpy), and not at all when nothing moved by a visible amount.
  var VIZ_EVERY = TV.name === 'tizen' || TV.name === 'webos' || TV.lite ? 2 : 1;

  function vizFrame(now) {
    if (VIZ_EVERY > 1 && ++vizSkip % VIZ_EVERY) { raf(vizFrame); return; }
    var dt = vizLast ? Math.min(100, Math.max(1, now - vizLast)) : 16;
    vizLast = now;
    var t = Music.on() ? Music.track : null, playing = !!(t && t.playing) && !document.hidden;
    var ms = playing ? Math.max(0, Music.position()) : 0, moving = false;
    var list = ambientOn ? ambientBars : vizBars;
    if (list) {
      var half = list.count / 2, tg = playing ? spectrum(half, ms, songFeel) : null;
      if (!list.fall) {
        list.fall = []; list.aim = [];
        for (var z = 0; z < list.count; z++) { list.fall.push(0); list.aim.push(0); }
      }
      // A late frame (the TV busy) moves the bars as far as an on-time one: slower for a moment, never a jump.
      var step = Math.min(dt, 17 * VIZ_EVERY + 6), changed = 0;
      // What the bars aim at is itself smoothed, as a real analyser averages its frames (Web Audio's smoothing).
      var aimK = 1 - Math.exp(-step / 45);
      // Up eased (at most the full height in 0.3 s), down like a ball dropping: slow at first, then faster.
      var up = 1 - Math.exp(-step / 50), maxUp = step / 300, g = step / 1000 * 4.5;
      for (var i = 0; i < list.count; i++) {
        var k = i < half ? half - 1 - i : i - half, v = list.v[i];
        list.aim[i] += ((tg ? tg[k] : 0) - list.aim[i]) * aimK;
        var target = list.aim[i];
        if (target > v) { v += Math.min((target - v) * up, maxUp); list.fall[i] = Math.max(0, list.fall[i] - g * 2); }
        else { list.fall[i] = Math.min(2.4, list.fall[i] + g); v = Math.max(target, v - list.fall[i] * step / 1000); }
        if (Math.abs(v - list.v[i]) > changed) changed = Math.abs(v - list.v[i]);
        list.v[i] = v;
        if (v > 0.002) moving = true;
      }
      if (changed > 0.004) drawBars(list);   // under half a pixel: the picture stays as it is
    }
    if (playing || moving) raf(vizFrame);
    else { vizRunning = false; vizLast = 0; }
  }

  /** Starts the frames; they stop by themselves once nothing plays and every bar is back to a dot. */
  function kickViz() {
    if (vizRunning) return;
    vizRunning = true;
    vizLast = 0;
    raf(vizFrame);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) kickViz(); });

  function makeViz() {
    if (vizBars) return;
    vizBars = makeBars($('viz'), 32, 32, 20, 110);
    setTimeout(syncAll, 0);
  }

  var feelFor = '';
  function syncAll() {
    var t = Music.on() ? Music.track : null;
    var id = t ? t.uri || '' : '';
    if (t && id !== feelFor) {
      feelFor = id;
      loadFeel(t, function (f) { if (feelFor === id) songFeel = f; });
    }
    kickViz();
  }
  Music.onSync(syncAll);
  var lastPlaying = null;
  Music.onChange(function () {
    var t = Music.track, p = !!(t && t.playing);
    if (p !== lastPlaying || (t && t.uri !== feelFor)) syncAll();
    lastPlaying = p;
  });
  setInterval(function () { if (Music.track && Music.track.playing && !document.hidden) syncAll(); }, 20000);

  function tintViz(rgb) {
    // A lighter take on the cover's color, so the bars stand out on its own glow.
    var c = rgb.split(','), out = [];
    for (var i = 0; i < 3; i++) out.push(Math.round(+c[i] + (255 - c[i]) * 0.45));
    if (vizBars) { vizBars.color = 'rgb(' + out.join(',') + ')'; drawBars(vizBars); }
    $('progress').querySelector('.fill').style.background = 'rgb(' + out.join(',') + ')';
  }

  /** m:ss */
  function clockTime(ms) {
    var s = Math.max(0, Math.floor(ms / 1000)), sec = s % 60;
    return Math.floor(s / 60) + ':' + (sec < 10 ? '0' : '') + sec;
  }

  /*
   * The progress bar, once a second while the song shows: the fill glides (a 1 s linear transition) from second to
   * second; a jump back (a new song, a seek) goes there at once instead of sliding back.
   */
  var shownFrac = 0;
  function tickProgress() {
    var t = Music.on() ? Music.track : null;
    if (!t || !t.duration || !hasClass(body, 'music-on') || document.hidden) return;
    var bar = $('progress'), fill = bar.querySelector('.fill'), pos = Math.min(t.duration, Math.max(0, Music.position()));
    // Where it will be in a second, so the 1 s glide arrives with the time.
    var frac = Math.min(1, (pos + (t.playing ? 1000 : 0)) / t.duration);
    if (frac < shownFrac - 0.005 || frac - shownFrac > 0.05) {
      fill.style.webkitTransition = fill.style.transition = 'none';
      fill.style.webkitTransform = fill.style.transform = 'scaleX(' + (pos / t.duration).toFixed(4) + ')';
      void fill.offsetWidth;
      fill.style.webkitTransition = fill.style.transition = '';
    }
    fill.style.webkitTransform = fill.style.transform = 'scaleX(' + frac.toFixed(4) + ')';
    shownFrac = frac;
    bar.querySelector('.at').textContent = clockTime(pos);
    bar.querySelector('.len').textContent = clockTime(t.duration);
  }
  setInterval(tickProgress, 1000);
  Music.onSync(tickProgress);

  var musicSong = '';

  /** Plays a class's animation from its start again, even if the element already has it. */
  function restartClass(e, cls) {
    setClass(e, cls, false);
    void e.offsetWidth;
    setClass(e, cls, true);
  }

  // The buttons' symbols (Material's skip and play shapes), drawn in the button's own color.
  var MUSIC_ICONS = {
    prev: 'M6 6h2v12H6zM9.5 12l8.5 6V6z',
    next: 'M6 18l8.5-6L6 6zM16 6h2v12h-2z',
    play: 'M8 5v14l11-7z',
    pause: 'M6 5h4v14H6zM14 5h4v14h-4z'
  };
  var MUSIC_BUTTONS = ['prev', 'toggle', 'next'];
  function musicIcon(node, name, size) {
    if (node.getAttribute('data-icon') === name) return;
    node.setAttribute('data-icon', name);
    node.innerHTML = '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" style="margin:' + (-size / 2) + 'px 0 0 ' +
      (-size / 2) + 'px"><path fill="currentColor" d="' + MUSIC_ICONS[name] + '"/></svg>';
  }
  function musicShown() { return hasClass($('music'), 'on'); }

  function renderMusic() {
    var box = $('music'), t = Music.on() ? Music.track : null, shown = !!(t && t.cover && !cards.length);
    setClass(box, 'on', shown);
    setClass(body, 'music-on', shown);
    setClass(body, 'music-playing', shown && t.playing);
    if (!shown) {
      if (st.zone === Z.MUSIC) { st.zone = Z.SHELF; updateFocus(); }
      return;
    }
    makeViz();
    var ctl = box.querySelector('.ctl');
    if (!ctl.getAttribute('data-wired')) {
      ctl.setAttribute('data-wired', '1');
      for (var b = 0; b < ctl.children.length; b++) hover(ctl.children[b], Z.MUSIC, b);
    }
    musicIcon(ctl.querySelector('.prev'), 'prev', 28);
    musicIcon(ctl.querySelector('.play'), t.playing ? 'pause' : 'play', 34);
    musicIcon(ctl.querySelector('.next'), 'next', 28);
    var cover = box.querySelector('.cover'), songEl = box.querySelector('.song'), artistEl = box.querySelector('.artist');
    // A new song swipes in: the old cover slides off to the left as the new one comes in from the right.
    if (musicSong && t.uri !== musicSong) {
      var old = cover.cloneNode(false);
      old.className = 'cover old';
      box.insertBefore(old, cover.nextSibling);   // after it: querySelector('.cover') still finds the real one
      restartClass(old, 'out');
      restartClass(cover, 'in');
      restartClass(songEl, 'in');
      restartClass(artistEl, 'in');
      setTimeout(function () { if (old.parentNode) old.parentNode.removeChild(old); }, 700);
    }
    musicSong = t.uri;
    songEl.textContent = t.name;
    artistEl.textContent = t.artists;
    if (t.cover === musicCover) return;
    musicCover = t.cover;
    cover.style.backgroundImage = 'url(' + t.cover + ')';
    // The glow takes the cover's average color (Spotify's CDN allows reading it), like Spotify's own screens.
    var img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = function () {
      if (musicCover !== t.cover) return;
      try {
        var c = document.createElement('canvas');
        c.width = c.height = 8;
        var g = c.getContext('2d');
        g.drawImage(img, 0, 0, 8, 8);
        var px = g.getImageData(0, 0, 8, 8).data, r = 0, gr = 0, b = 0;
        for (var i = 0; i < px.length; i += 4) { r += px[i]; gr += px[i + 1]; b += px[i + 2]; }
        var n = px.length / 4, rgb = Math.round(r / n) + ',' + Math.round(gr / n) + ',' + Math.round(b / n);
        var glow = box.querySelector('.glow');
        glow.style.background = '-webkit-radial-gradient(center, closest-side, rgba(' + rgb + ', 0.85), rgba(' + rgb + ', 0))';
        glow.style.background = 'radial-gradient(closest-side, rgba(' + rgb + ', 0.85), rgba(' + rgb + ', 0))';
        tintViz(rgb);
      } catch (e) {}
    };
    img.src = t.coverSmall || t.cover;
    backdrop(musicBackdrop());
  }

  Music.onChange(function () { if (!cards.length) backdrop(musicBackdrop()); renderMusic(); });
  if (Music.onBlocked) Music.onBlocked(function () { toast('Press OK to start the music'); });

  /**
   * RPDB's poster on a card, bottom-aligned so its scores' strip is never cropped. Where it doesn't load (a title RPDB
   * doesn't have, a key it refuses, RPDB out of reach), TMDB's as before: a failed background leaves the card empty.
   */
  function ratedPoster(node, p, art) {
    node.style.backgroundPosition = '50% 100%';
    var probe = new Image();
    probe.onerror = function () {
      Data.posterFailed(art);
      var plain = Data.poster(p, 'w342');
      for (var i = 0; i < cards.length; i++) if (cards[i] === p && cardArt[i] === art) cardArt[i] = plain;   // no need to draw the row again
      node.style.backgroundPosition = '';
      node.style.backgroundImage = 'url(' + (plain || Data.image(p.backdrop, 'w780')) + ')';
    };
    probe.src = art;
  }

  /**
   * The card with focus (st.card, also while focus is elsewhere) is the wide one, the others narrow; past the third the
   * row scrolls a card at a time (the holder slides), and the cards at the edges lose their text. Only the holder's
   * transform and the backdrop's opacity animate: the widths change at once (older TVs).
   */
  function layoutCards() {
    var holder = $('cards'), nodes = holder.children, left = 80, scroll = Math.max(0, st.card - 2) * 360;
    for (var i = 0; i < nodes.length; i++) {
      var wide = i === st.card, w = wide ? 1040 : 320, n = nodes[i], at = left - scroll;
      startAt(n, left);
      n.style.width = w + 'px';
      setClass(n, 'wide', wide);
      setClass(n, 'edge', at < 0 || at > 1740);
      if (wide && !n.getAttribute('data-back') && cards[i]) {
        n.setAttribute('data-back', '1');
        n.querySelector('.back').style.backgroundImage = 'url(' + Data.image(cards[i].backdrop, 'w1280') + ')';
      }
      left += w + 40;
    }
    slide(holder, -scroll);
  }

  var bgUrl = null, bgFront = 'bgA', bgImg = null;

  /** The focused pick's photo as the background: drawn tiny and stretched, it's already as soft as a heavy blur. */
  function backdrop(url) {
    if (url === bgUrl) return;
    bgUrl = url;
    var next = bgFront === 'bgA' ? 'bgB' : 'bgA';
    if (!url) {
      bgImg = null;
      setClass($('bgA'), 'on', false);
      setClass($('bgB'), 'on', false);
      return;
    }
    var img = new Image();
    bgImg = img;
    img.onload = function () {
      // Only the newest: two loads of the same photo (Background blur pressed twice) would both draw on `next`, and
      // the second would hide the canvas the first had just shown.
      if (bgImg !== img) return;
      // Drawn tiny (96, 48 or 24 wide: the smaller, the blurrier), then grown back in doublings, each smoothed: a soft
      // 480-wide picture. Stretched straight from tiny, some TVs scale without smoothing and showed big square pixels.
      var canvas = $(next), w = 96 >> Prefs.blur(), h = Math.round(w * 9 / 16);
      var step = document.createElement('canvas');
      step.width = w; step.height = h;
      var sctx = step.getContext('2d');
      sctx.drawImage(img, 0, 0, w, h);
      while (w < 480) {
        var nw = Math.min(480, w * 2), nh = Math.round(nw * 9 / 16), up = document.createElement('canvas');
        up.width = nw; up.height = nh;
        var uctx = up.getContext('2d');
        uctx.imageSmoothingEnabled = true;
        try { uctx.imageSmoothingQuality = 'high'; } catch (e) {}
        uctx.drawImage(step, 0, 0, w, h, 0, 0, nw, nh);
        step = up; w = nw; h = nh;
      }
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(step, 0, 0);
      setClass(canvas, 'on', true);
      setClass($(bgFront), 'on', false);
      bgFront = next;
    };
    img.src = url;
  }

  // As HomeView's bgFollow: the background follows the focused pick.
  var BG_FOLLOW_MS = 500, bgTimer = 0;

  /** The focused pick's photo as the background once the focus has rested on it: a quick run along the row fades once. */
  function followSoon() {
    clearTimeout(bgTimer);
    bgTimer = setTimeout(function () {
      if (cards.length) backdrop(Data.image(cards[Math.min(st.card, cards.length - 1)].backdrop, 'w300'));
    }, BG_FOLLOW_MS);
  }

  function renderClock() {
    var d = new Date(), c = $('clock');
    c.firstChild.textContent = formatDate('format|h:mm', d.getTime());
    c.lastChild.textContent = formatDate('format|EEEE, MMMM d', d.getTime());
    $('smallclock').textContent = c.firstChild.textContent;
    var mini = $('miniclock');
    mini.firstChild.textContent = c.firstChild.textContent;
    mini.lastChild.textContent = c.lastChild.textContent;
    placeButtons();   // 9:59 to 10:00: the small clock got wider
  }

  /** On the minute, so the clock never runs late (the 30-second refresh could, by up to 30 s). */
  function tickClock() {
    if (!resting()) renderClock();
    setTimeout(tickClock, 60000 - Date.now() % 60000 + 50);
  }

  // MARK: - Shelf

  var shelfFirst = 0, tileStep = 0, tileLeft = 0;

  function renderShelf() {
    var n = Math.min(shelf.length, SHELF_VISIBLE), gap = 48, pad = 40;
    // 16:9 tiles, as on Android: never taller than 126, and the glass keeps its bottom edge.
    var tw = Math.min(126 * 16 / 9, (1760 - Math.max(0, n - 1) * gap) / Math.max(1, n)), th = tw * 9 / 16;
    var width = n * tw + Math.max(0, n - 1) * gap, left = (1920 - width) / 2;
    var platter = $('platter');
    platter.style.display = n ? '' : 'none';
    platter.style.left = (left - pad) + 'px';
    platter.style.width = (width + 2 * pad) + 'px';
    platter.style.top = (814 + 126 - th) + 'px';
    platter.style.height = (th + 2 * pad) + 'px';
    endAt($('quotes'), 1920 - left - width);
    var tiles = $('tiles');
    tiles.innerHTML = '';
    tileStep = tw + gap;
    tileLeft = left;
    shelfFirst = Math.max(0, Math.min(shelfFirst, shelf.length - n));
    for (var i = 0; i < shelf.length; i++) {
      var t = el('div', 'tile', tiles);
      t.style.top = (854 + 126 - th) + 'px';
      t.style.width = tw + 'px';
      t.style.height = th + 'px';
      face(shelf[i], t, wordFit(shelf[i].title, tw, 30));
      hover(t, Z.SHELF, i);
    }
    // More apps than fit: a small arrow inside the glass's edge on each side that has more, where no tile reaches
    // even focused (inside the screen's safe area, as on Android).
    platter.innerHTML = '';
    for (var a = 0; a < 2; a++) {
      var arrow = sym('chevron_right', platter);
      arrow.className += (a === 1) === rtl ? ' more back' : ' more';   // the arrow at the start edge points out, toward it
      startAt(arrow, (a ? width + 2 * pad - 14 : 14) - 8.5);
      arrow.style.top = (pad + th / 2 - 8.5) + 'px';
    }
    st.shelf = Math.min(st.shelf, Math.max(0, shelf.length - 1));
    placeTiles();
  }

  /** The row slides (a transform on #tiles, which old TVs animate), and the apps it takes past the glass fade out. */
  function placeTiles() {
    var row = $('tiles'), tiles = row.children, n = Math.min(shelf.length, SHELF_VISIBLE);
    for (var i = 0; i < shelf.length; i++) {
      var shown = i >= shelfFirst && i < shelfFirst + n;
      startAt(tiles[i], tileLeft + i * tileStep);
      tiles[i].style.opacity = shown ? '' : '0';
      tiles[i].style.pointerEvents = shown ? '' : 'none';
    }
    slide(row, -shelfFirst * tileStep);
    var arrows = $('platter').children;
    arrows[0].style.visibility = shelfFirst > 0 ? '' : 'hidden';
    arrows[1].style.visibility = shelfFirst + n < shelf.length ? '' : 'hidden';
  }

  /** Scrolls the shelf, one app at a time, so the focused app is shown. */
  function revealShelf() {
    var n = Math.min(shelf.length, SHELF_VISIBLE);
    var first = Math.max(0, Math.min(Math.max(shelfFirst, st.shelf - n + 1), Math.min(st.shelf, shelf.length - n)));
    if (first === shelfFirst || !shelf.length) return;
    shelfFirst = first;
    placeTiles();
  }

  // MARK: - Drawer

  var drawerItems = [], drawerInputs = 0;

  function renderDrawer() {
    var d = $('drawer');
    d.innerHTML = '';
    drawerItems = [];
    var shown = orderedInputs();
    for (var i = 0; i < shown.length; i++) {
      var x = shown[i];
      drawerItems.push({label: x.label || tr('Live TV'), symbol: x.symbol, off: !x.connected, run: launcher(x.id, x.label)});
    }
    drawerInputs = drawerItems.length;
    drawerItems.push({label: tr('All Apps'), symbol: 'apps', run: openApps});
    drawerItems.push({label: tr('Home Settings'), symbol: 'settings', run: openSettings});
    if (TV.canOpenSettings) drawerItems.push({label: tr('TV Settings'), symbol: 'tv_settings', run: tvSettings});
    // samsung_hub_shortcut: where another tool made Free My TV the TV's Home app, the Home key no longer opens Smart
    // Hub, so the drawer keeps a way to it. A product name: not translated.
    if (TV.canOpenHub) drawerItems.push({label: 'Smart Hub', symbol: 'home', run: smartHub});
    var n = drawerItems.length, gap = 18, groupGap = 56, groups = drawerInputs > 0 && drawerInputs < n ? 2 : 1;
    var tw = Math.min(230, (1760 - Math.max(0, n - groups) * gap - (groups - 1) * groupGap) / Math.max(1, n));
    var xPos = 80;
    for (var k = 0; k < n; k++) {
      if (k === drawerInputs && k > 0) {
        xPos += groupGap - gap;
        startAt(el('div', 'row-title', d, tr('Shortcuts')), xPos + 4);
      }
      if (k === 0 && drawerInputs) startAt(el('div', 'row-title', d, tr('Inputs')), 84);
      var item = drawerItems[k], key = el('div', 'key glass' + (item.off ? ' off' : ''), d);
      startAt(key, xPos);
      key.style.width = tw + 'px';
      sym(item.symbol, key);
      el('div', 'label', key, I18N.name(item.label));
      hover(key, Z.DRAWER, k);
      xPos += tw + gap;
    }
    renderPanels();
    updateFocus();
  }

  function renderPanels() {
    var d = $('drawer');
    var old = d.querySelectorAll('.panel');
    for (var o = 0; o < old.length; o++) d.removeChild(old[o]);
    var wx = Prefs.weather(), coins = Data.activeCoins(), qt = coins.length > 0;
    var split = 80 + 1760 * 0.585;
    if (wx) {
      var w = el('div', 'panel glass', d);
      w.id = 'weather';
      startAt(w, 80);
      w.style.width = ((qt ? split - 16 : 1840) - 80) + 'px';
      renderWeather(w);
    }
    if (qt) {
      var q = el('div', 'panel glass', d);
      q.id = 'prices';
      var left = wx ? split + 16 : 80;
      startAt(q, left);
      q.style.width = (1840 - left) + 'px';
      renderPrices(q, coins);
    }
  }

  function renderWeather(card) {
    el('div', 'head', card, Data.city || tr('Weather'));
    var w = Data.weather;
    if (!w) {
      el('div', 'cond', card, tr('No weather data right now.')).style.top = '96px';
      return;
    }
    var now = el('div', 'now', card);
    sym(Data.symbol(w.code, w.isDay), now);
    el('span', 'temp', now, Data.degrees(w.temp));
    el('div', 'cond', card, Data.condition(w.code, w.isDay));
    var parts = weatherParts(w);
    extraKey = parts.join(' · ');
    if (parts.length) extraShown = fitExtra(el('div', 'extra', card, extraKey), parts);
    else extraShown = '';
    setClass(card, 'with-extra', !!extraShown);   // the card grows the line only when it has one: otherwise, main's
    el('div', 'range', card, trf('H:{max}', {max: Data.degrees(w.max)}) + '   ' + trf('L:{min}', {min: Data.degrees(w.min)}));
    el('div', 'split', card);
    // Home Settings → Forecast: the next 6 hours or the next 5 days (the hours until a forecast has days).
    var days = Prefs.forecast() === 'days' && w.days && w.days.length > 0, list = days ? w.days : w.hours, n = days ? 5 : 6;
    var hours = el('div', 'hours', card), width = parseFloat(card.style.width) - 30 - 422, hw = width / n;
    for (var i = 0; list && i < list.length && i < n; i++) {
      var h = el('div', 'hour', hours), x = list[i];
      startAt(h, hw * i);
      h.style.width = hw + 'px';
      el('div', 't', h, days ? Data.weekday(x.at) : Data.hour(x.at));
      sym(Data.symbol(x.code, days || x.day), h);
      var t = el('div', 'd', h, Data.degrees(days ? x.max : x.temp));
      if (days) el('span', 'low', t, Data.degrees(x.min));
    }
    var sun = el('div', 'sun', card);
    if (w.sunrise) { var a = el('span', '', sun); sym('sunrise', a); a.appendChild(document.createTextNode(trf('Sunrise {time}', {time: Data.time(w.sunrise)}))); }
    if (w.sunset) { var b = el('span', '', sun); sym('sunset', b); b.appendChild(document.createTextNode(trf('Sunset {time}', {time: Data.time(w.sunset)}))); }
  }

  var extraShown = '', extraKey = '';

  /**
   * The line under the condition, part by part: rain in the next two hours, the UV index by day, the air quality from
   * moderate up. Empty when it has nothing to say (no rain coming, night, clean air): then the card is the one on main.
   */
  function weatherParts(w) {
    var parts = [], rain = Data.rainIn(Date.now());
    // 0: it rains now, which the line above says; -1: no rain in the two hours ahead; null: the forecast doesn't reach.
    if (rain > 0) parts.push(trf('Rain in ~{time}', {time: trf('{n} min', {n: Math.max(5, Math.round(rain / 5) * 5)})}));
    if (w.uv >= 3 && w.isDay) parts.push(trf('UV {n}', {n: Math.round(w.uv)}));   // the day's highest, so not at night
    var air = Data.air;
    // 51 is where the US AQI says moderate: good air is what a weather card needn't spell out.
    if (air && air.aqi !== null && air.aqi !== undefined && air.aqi >= 51) parts.push(trf('AQI {n}', {n: Math.round(air.aqi)}));
    return parts;
  }

  /** Never a cut at the edge: the line is set smaller first, and then its last part goes (the air quality, then the UV). */
  function fitExtra(line, parts) {
    var sizes = [21, 19];
    for (var i = 0; i < sizes.length; i++) {
      line.style.fontSize = sizes[i] + 'px';
      if (line.scrollWidth <= line.clientWidth + 1) return line.textContent;
    }
    while (parts.length > 1 && line.scrollWidth > line.clientWidth + 1) {
      parts.pop();
      line.textContent = parts.join(' · ');
    }
    return line.textContent;
  }

  // "Rain in ~40 min" counts down between forecasts: the card is drawn again when its line would read otherwise.
  setInterval(function () {
    if (!resting() && Prefs.weather() && Data.weather && weatherParts(Data.weather).join(' · ') !== extraKey) renderPanels();
  }, 60000);

  function renderPrices(card, coins) {
    el('div', 'head', card, 'Markets');
    var stale = Data.staleness(Data.pricesAt, 5 * 60000);
    el('div', 'side', card, stale ? trf('quotes|{ago}', {ago: stale}) : tr('24h change'));
    for (var j = 0; j < coins.length; j++) {
      var i = coins[j], row = el('div', 'coin q' + i, card);
      row.style.top = (86 + 52 * j) + 'px';
      quoteIcon(i, row, 26);
      el('span', 'n', row, Data.coinName(i));
      el('span', 'p', row, quoteValue(i, false));
      var ch = i === 1 ? Data.spxChange : (i === 2 ? NaN : Data.changes[i]);   // the S&P's day; no change for the temperature
      if (!isNaN(ch)) el('span', 'c ' + (ch >= 0 ? 'up' : 'down'), row, Data.change(ch));
    }
  }

  function openDrawer() {
    if (!drawerItems.length) return;
    var tiles = $('tiles').children;
    st.zone = Z.DRAWER;
    st.drawer = Math.min(drawerItems.length - 1, nearest(document.querySelectorAll('#drawer .key'), centerX(tiles[st.shelf])));
    updateFocus();
  }

  function closeDrawer() {
    var keys = document.querySelectorAll('#drawer .key');
    st.zone = Z.SHELF;
    if (shelf.length) st.shelf = nearest($('tiles').children, centerX(keys[st.drawer]));
    updateFocus();
  }

  // MARK: - All Apps

  function renderApps() {
    var sheet = $('apps');
    sheet.firstChild.textContent = tr('All Apps');
    var grid = sheet.lastChild;
    grid.innerHTML = '';
    for (var i = 0; i < others.length; i++) {
      var r = Math.floor(i / 5), c = i % 5, cell = el('div', 'cell', grid);
      startAt(cell, 130 + c * 340);
      cell.style.top = (196 + r * 239) + 'px';
      face(others[i], el('div', 'face', cell), wordFit(others[i].title, 300, 34));
      el('div', 'label', cell, I18N.name(others[i].title));
      hover(cell, Z.APPS, i);
    }
  }

  function openApps() {
    renderApps();
    st.zone = Z.APPS;
    st.grid = 0;
    setClass($('apps'), 'open', true);
    fitLogos($('apps'));
    updateFocus();
  }

  function closeSheets() {
    setClass($('apps'), 'open', false);
    setClass($('settings'), 'open', false);
    setClass($('shelfedit'), 'open', false);
    setClass($('langpick'), 'open', false);
    setClass($('about'), 'open', false);
    closeField('citypick');
    closeField('keypick');
    setClass($('citypick'), 'open', false);
    setClass($('keypick'), 'open', false);
    langHint = null;
    st.zone = Z.SHELF;
    updateFocus();
  }

  // MARK: - Home Settings

  function settingRows() {
    var unit = Prefs.temperature(), theme = Prefs.theme(), clock = Prefs.clockFormat();
    var auto = tr('Automatic'), picked = pickedLanguage();
    var rows = [
      {label: tr('Language'), value: picked === 'auto' ? auto : I18N.languageName(picked), opens: true, language: true,
        step: function (d) { if (d >= 0) openLanguages(); }},
      {label: tr('Temperature'), value: unit === 'C' ? '°C' : unit === 'F' ? '°F' : tr('unit|Automatic'),
        step: function (d) { cycle('temperature', ['auto', 'C', 'F'], unit, d); renderPanels(); }},
      {label: tr('Theme'), value: theme === 'light' ? tr('Light') : theme === 'dark' ? tr('Dark') : theme === 'schedule' ? tr('Schedule') : auto,
        step: function (d) { cycle('theme', ['auto', 'light', 'dark', 'schedule'], theme, d); checkNight(); }},
      {label: tr('Background blur'), value: [tr('blur|Low'), tr('blur|Medium'), tr('blur|High')][Prefs.blur()],
        step: function (d) { Prefs.set('blur', (Prefs.blur() + (d || 1) + 3) % 3); var u = bgUrl; bgUrl = null; backdrop(u); }},
      {label: tr('Clock'), value: clock === '24' ? tr('24 hours') : clock === '12' ? tr('12 hours') : auto,
        step: function (d) {
          cycle('clockFormat', ['auto', '24', '12'], clock, d);
          I18N.setClock(Prefs.clockFormat());
          renderClock();
          renderPanels();
        }},
      {label: tr('Small clock'), toggle: Prefs.cornerClock(),
        step: function () { Prefs.set('cornerClock', !Prefs.cornerClock()); placeButtons(); }},
      {label: tr('Dim'), value: dimName(),
        step: function (d) { cycle('dim', ['off', 'low', 'medium', 'high', 'auto'], Prefs.dim(), d); applyDim(); }},
      {label: tr('Screensaver'), value: saverMode() === 'clock' ? tr('Clock') : tr('Photos'),
        step: function (d) { cycle('saver', ['photos', 'clock'], saverMode(), d); }},
      {label: tr('Picks per tab'), value: String(I18N.digits(Prefs.cards())),
        step: function (d) { Prefs.set('cards', 3 + (Prefs.cards() - 3 + (d || 1) + 4) % 4); renderCards(); }},
      {label: tr('Cartoons and anime'), toggle: !Prefs.hideAnimation(),
        step: function () { Prefs.set('hideAnimation', !Prefs.hideAnimation()); Data.refresh(); }},
      // Trakt, with the person's own API app in config.properties: OK signs in with a code, or (twice) out.
      Trakt.available() ? {label: 'Trakt', value: traktValue(), okOnly: true, step: traktOk} : null,
      {label: tr('Watch from the screensaver'), toggle: Prefs.saverWatch(),
        step: function () { Prefs.set('saverWatch', !Prefs.saverWatch()); }},
      {label: tr('Weather widget'), toggle: Prefs.weather(),
        step: function () { Prefs.set('weather', !Prefs.weather()); renderPanels(); }},
      {label: tr('City'), value: Prefs.city() || '—', opens: true, city: true,
        step: function (d) { if (d >= 0) openCities(); }},
      {label: tr('Forecast'), value: Prefs.forecast() === 'days' ? tr('Next days') : tr('Next hours'),
        step: function (d) { cycle('forecast', ['hours', 'days'], Prefs.forecast(), d); renderPanels(); }},
      {label: tr('Quotes widget'), toggle: Prefs.quotes(),
        step: function () { Prefs.set('quotes', !Prefs.quotes()); Data.settingsChanged(); }}
    ];
    var names = ['Bitcoin', 'S&P 500', 'Outside temperature', tr('Dollar')];
    var count = Data.dollarRow() ? 4 : 3;
    for (var i = 0; i < count; i++) {
      (function (i) {
        rows.push({label: names[i], toggle: Prefs.quotes() && Prefs.coin(i), dim: !Prefs.quotes(),
          step: function () { if (Prefs.quotes()) { Prefs.setCoin(i, !Prefs.coin(i)); Data.settingsChanged(); } }});
      })(i);
    }
    rows.push({label: tr('TMDB key'), value: Prefs.tmdbKey().length >= 4 ? '•••• ' + Prefs.tmdbKey().slice(-4) : tr('Not set'), opens: true, tmdb: true,
      step: function (d) { if (d >= 0) openKey('tmdb'); }});
    // Without a key: shows from TVmaze, off until switched on here, and named since the TV then talks to it.
    if (!Data.hasKey() && !TV.oldRoots && !Data.kidsPicks) {
      rows.push({label: tr('Picks without a key'), value: Prefs.keylessPicks() ? 'TVmaze' : tr('Off'),
        step: function () { Prefs.set('keylessPicks', !Prefs.keylessPicks()); Data.keyChanged(); }});
    }
    // Watchmode: a pick opens on its title where the TV's app takes one (TV.takesTitle: Prime Video on Samsung, Prime
    // Video and Apple TV on LG, #585).
    rows.push({label: tr('Watchmode key'), value: Prefs.watchmodeKey().length >= 4 ? '•••• ' + Prefs.watchmodeKey().slice(-4) : tr('Not set'),
      opens: true, watchmode: true, step: function (d) { if (d >= 0) openKey('watchmode'); }});
    var styles = ['off', 'bar', 'blocks', 'rounded', 'boxes', 'custom'];
    var styleNames = {off: tr('Off'), bar: tr('rpdb|Dark bar'), blocks: tr('rpdb|Blocks'), rounded: tr('rpdb|Rounded blocks'),
      boxes: tr('rpdb|Boxes'), custom: tr('rpdb|Custom')};
    rows.push({label: tr('Posters with ratings'), value: styleNames[Prefs.rpdbStyle()],
      step: function (d) { cycle('rpdbStyle', styles, Prefs.rpdbStyle(), d); Data.rpdbChanged(); }});
    if (Prefs.rpdbStyle() === 'custom') {
      rows.push({label: tr('RPDB key'), value: Prefs.rpdbKey().length >= 4 ? '•••• ' + Prefs.rpdbKey().slice(-4) : tr('Not set'),
        opens: true, rpdb: true, step: function (d) { if (d >= 0) openKey('rpdb'); }});
    }
    var sv = Data.services();
    if (sv.length) {
      var someOff = false;   // only the services this TV has count
      for (var q = 0; q < sv.length; q++) someOff = someOff || Prefs.serviceOff(sv[q].key);
      rows.push({label: tr('Picks from'), value: someOff ? tr('services|Some') : tr('services|All'),
        step: function () { Prefs.set('servicesOff', []); Data.settingsChanged(); }});
      for (var j = 0; j < sv.length; j++) {
        (function (key, name) {
          rows.push({label: name, toggle: !Prefs.serviceOff(key),
            step: function () { Prefs.setServiceOff(key, !Prefs.serviceOff(key)); Data.refresh(); Data.settingsChanged(); }});
        })(sv[j].key, sv[j].name);
      }
    }
    if (nuvio()) {
      var open = Prefs.openPicks();
      rows.push({label: tr('Open picks in'), value: open === 'nuvio' ? 'Nuvio' : tr('Streaming apps'),
        step: function (d) { cycle('openPicks', ['apps', 'nuvio'], open, d); }});
    }
    rows.push({label: tr('Live TV button'), value: boxLabel(),
      step: function (d) {
        var boxes = ['live', 'hdmi1', 'hdmi2', 'hdmi3', 'hdmi4'];
        if (TV.tvPlus()) boxes.push('tvplus');
        cycle('boxInput', boxes, boxKey(), d);
        renderTop();
      }});
    rows.push({label: tr('Inputs'), value: '›', inputs: true, step: function (d) { if (d >= 0) openInputsEdit(); }});
    if (TV.canReturnHome) {
      rows.push({label: tr('Home button'), value: Prefs.homeReturns() ? 'Free My TV' : tr('home|TV home screen'),
        step: function () { Prefs.set('homeReturns2', !Prefs.homeReturns()); TV.returnHome(Prefs.homeReturns()); }});
    }
    rows.push({label: tr('Shelf'), value: '›', shelf: true, step: function (d) { if (d >= 0) openShelfEdit(); }});
    rows.push({label: tr('About this TV'), value: '›', about: true, step: function (d) { if (d >= 0) openAbout(); }});
    if (TV.canOpenSettings) rows.push({label: tr('TV Settings'), value: '›', step: function (d) { if (d >= 0) tvSettings(); }});
    rows = rows.filter(function (r) { return !!r; });   // rows a TV or a build doesn't have (Trakt)
    if (theme === 'schedule') {
      rows.splice(3, 0, {label: tr('Dark from'), value: clockText(Prefs.darkFrom()),
        step: function (d) { Prefs.set('darkFrom', (Prefs.darkFrom() + (d || 1) * 30 + 1440) % 1440); checkNight(); }},
        {label: tr('Dark until'), value: clockText(Prefs.darkUntil()),
        step: function (d) { Prefs.set('darkUntil', (Prefs.darkUntil() + (d || 1) * 30 + 1440) % 1440); checkNight(); }});
    }
    return rows;
  }

  /** "7:00 PM" or "19:00" as the Clock row and the language say (Data.time: also right without Intl, on Tizen 2). */
  function clockText(m) {
    return Data.time(new Date(2000, 0, 1, Math.floor(m / 60), m % 60).getTime());
  }

  function cycle(name, values, current, d) {
    var i = values.indexOf(current);
    Prefs.set(name, values[(i + (d || 1) + values.length) % values.length]);
  }

  var rowsNow = [], traktLeaving = false, traktLeavingTimer = 0, traktSaid = '';

  /**
   * The Trakt row's words: the code to type while signing in, then the account's name. How a sign-in went (declined,
   * the code expired, no connection) is a toast: those lines are wider than the row in most languages.
   */
  function traktValue() {
    if (Trakt.code) return trf('{url}, code {code}', {url: Trakt.url, code: Trakt.code});
    if (Trakt.busy()) return tr('Connecting…');
    if (Trakt.signedIn()) return traktLeaving ? tr('Sign out') : Trakt.user() || tr('Signed in');
    return tr('Sign in');
  }

  /** The sign-out question is over (answered, the row left, or its toast gone): the row reads the account again. */
  function traktStays() {
    clearTimeout(traktLeavingTimer);
    if (!traktLeaving) return;
    traktLeaving = false;
    setClass($('toast'), 'on', false);
    if (st.zone === Z.SETTINGS) renderSettings();
  }

  /** OK on the Trakt row: a code to sign in with; signed in, a first OK asks, a second signs out. */
  function traktOk() {
    if (!Trakt.signedIn()) { if (!Trakt.busy()) Trakt.signIn(); return; }
    if (!traktLeaving) {
      traktLeaving = true;
      toast(trf("Sign out of {name}? The picks go back to TMDB's alone.", {name: Trakt.user() || 'Trakt'}));
      // The question lasts as long as its toast: a second OK later (or a click after the pointer came back) asks again.
      clearTimeout(traktLeavingTimer);
      traktLeavingTimer = setTimeout(traktStays, 6000);
      return;
    }
    traktStays();
    Trakt.signOut();
  }

  function renderSettings() {
    var box = $('settings').firstChild;
    box.innerHTML = '';
    var title = el('div', 'title', box);
    sym('settings', title);
    title.appendChild(document.createTextNode(tr('Home Settings')));
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    rowsNow = settingRows();
    list.style.height = Math.min(rowsNow.length, 7) * 78 + 'px';
    for (var i = 0; i < rowsNow.length; i++) {
      var r = rowsNow[i], row = el('div', 'row' + (r.dim ? ' dim' : ''), holder, I18N.name(r.label));
      if (r.toggle !== undefined) setClass(el('div', 'toggle', row), 'on', r.toggle);
      else {
        var v = el('span', 'value', row);
        if (r.value === '›') v.textContent = '›';
        else if (r.opens) { v.appendChild(document.createTextNode(I18N.name(r.value))); el('span', 'chev', v, '›'); }
        else if (r.okOnly) v.textContent = r.value;   // OK acts, the arrows don't: no chevrons
        else { el('span', 'chev', v, '‹'); v.appendChild(document.createTextNode(I18N.name(r.value))); el('span', 'chev', v, '›'); }
      }
      hover(row, Z.SETTINGS, i);
    }
    el('div', 'hint', box, tr('OK or the arrows change the value.'));
    updateFocus();
  }

  function syncSettingsRows() {
    var focusLabel = rowsNow[st.row] && rowsNow[st.row].label;
    if (settingRows().length === rowsNow.length) return;
    renderSettings();
    if (focusLabel) {
      for (var i = 0; i < rowsNow.length; i++) if (rowsNow[i].label === focusLabel) { st.row = i; break; }
    }
    st.row = Math.max(0, Math.min(rowsNow.length - 1, st.row));
    updateFocus();
  }

  function openSettings() {
    st.zone = Z.SETTINGS;
    st.row = 0;
    renderSettings();
    setClass($('settings'), 'open', true);
    updateFocus();
  }

  // MARK: - Language: a list of every catalogue in its own name, as on Android (moving through it doesn't switch the app)

  var langHint = null;

  function languageChoices() {
    return ['auto'].concat(I18N.languages());
  }

  /** The language in use: "auto", or the catalogue the setting resolved to ("pt-BR" in config.properties is "pt"). */
  function pickedLanguage() {
    return Prefs.language() === 'auto' ? 'auto' : I18N.lang;
  }

  function renderLanguages() {
    var box = $('langpick').firstChild, choices = languageChoices(), current = choices.indexOf(pickedLanguage());
    box.innerHTML = '';
    el('div', 'title', box, tr('Language'));
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    list.style.height = Math.min(choices.length, 7) * 78 + 'px';
    for (var i = 0; i < choices.length; i++) {
      var row = el('div', 'row', holder, choices[i] === 'auto' ? tr('Automatic') : I18N.languageName(choices[i]));
      if (i === current) sym('check', el('span', 'value', row));
      hover(row, Z.LANG, i);
    }
    langHint = el('div', 'hint', box);
    updateFocus();
  }

  function openLanguages() {
    setClass($('settings'), 'open', false);
    st.zone = Z.LANG;
    st.lang = Math.max(0, languageChoices().indexOf(pickedLanguage()));
    renderLanguages();
    setClass($('langpick'), 'open', true);
    updateFocus();
  }

  /** OK: the language under the focus; Back: none. Either way, back to Home Settings, on the Language row. */
  function closeLanguages(pick) {
    setClass($('langpick'), 'open', false);
    langHint = null;
    var code = languageChoices()[st.lang];
    if (pick && code !== pickedLanguage()) {
      Prefs.set('language', code);
      I18N.set(Prefs.language());
      direction();
      renderAll();
      Data.refresh();   // the picks' titles and genres come in the new language
    }
    openSettings();
    for (var i = 0; i < rowsNow.length; i++) if (rowsNow[i].language) st.row = i;
    updateFocus();
  }

  // MARK: - Text fields: typed with the TV's keyboard (the city, the TMDB key)

  /** A row with a text field; on the TV, the focus in it brings up the keyboard. */
  function textField(holder, zone, value, placeholder, label) {
    var field = el('input', '', el('div', 'row field', holder));
    field.type = 'text';
    field.value = value;
    field.placeholder = placeholder;
    field.setAttribute('aria-label', label);
    field.setAttribute('autocomplete', 'off');
    field.setAttribute('spellcheck', 'false');
    hover(field.parentNode, zone, 0);
    return field;
  }

  function fieldOf(sheet) { return $(sheet).querySelector('input'); }

  function typingIn(sheet) { var f = fieldOf(sheet); return !!f && document.activeElement === f; }

  /** Into the field: the TV shows its keyboard. */
  function openField(sheet) {
    var f = fieldOf(sheet);
    if (!f) return;
    f.focus();
    try { f.setSelectionRange(f.value.length, f.value.length); } catch (e) {}
  }

  function closeField(sheet) {
    if (typingIn(sheet)) fieldOf(sheet).blur();
  }

  // MARK: - City: typed with the TV's keyboard, found by Open-Meteo, as on Android (the weather is for its coordinates)

  var cityFound = [], cityStatus = '', cityTimer = 0, citySeq = 0;

  /** The field to type in, the Search row, then the places found. */
  function cityRows() { return 2 + cityFound.length; }

  function renderCities() {
    var box = $('citypick').firstChild, old = fieldOf('citypick'), typed = old ? old.value : '', inField = typingIn('citypick');
    box.innerHTML = '';
    el('div', 'title', box, tr('City'));
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    list.style.height = Math.min(cityRows(), 7) * 78 + 'px';
    textField(holder, Z.CITY, typed, tr("Type the city's name"), tr('City'));
    var search = el('div', 'row', holder, tr('Search'));
    forward(el('span', 'value', search));
    hover(search, Z.CITY, 1);
    for (var i = 0; i < cityFound.length; i++) {
      var row = el('div', 'row', holder, cityFound[i].label);
      hover(row, Z.CITY, 2 + i);
    }
    el('div', 'hint', box, cityStatus || tr('OK picks, Back cancels.'));
    if (inField) openField('citypick');   // a message that went away while typing: the keyboard stays
    updateFocus();
  }

  function openCities() {
    setClass($('settings'), 'open', false);
    st.zone = Z.CITY;
    st.city = 0;
    cityFound = [];
    cityStatus = '';
    $('citypick').firstChild.innerHTML = '';
    renderCities();
    setClass($('citypick'), 'open', true);
    openField('citypick');
  }

  function setCityStatus(text) {
    cityStatus = text;
    clearTimeout(cityTimer);
    // Clears only the hint: a new render would rebuild the field and interrupt the TV's keyboard while someone types.
    if (text && text !== tr('Searching…')) cityTimer = setTimeout(function () {
      cityStatus = '';
      var hint = st.zone === Z.CITY && $('citypick').querySelector('.hint');
      if (hint) hint.textContent = tr('OK picks, Back cancels.');
    }, 4000);
    if (st.zone === Z.CITY) renderCities();
  }

  function searchCity() {
    var f = fieldOf('citypick'), name = f ? f.value : '';
    closeField('citypick');
    if (!name.trim()) { st.city = 0; openField('citypick'); updateFocus(); return; }
    if (cityStatus === tr('Searching…')) return;
    setCityStatus(tr('Searching…'));
    var mine = ++citySeq;   // an answer for a sheet already closed (and opened again) is dropped
    Data.findCity(name, function (err, found) {
      if (mine !== citySeq) return;
      if (st.zone !== Z.CITY) { cityStatus = ''; return; }
      cityFound = found || [];
      if (cityFound.length) st.city = 2;   // on the first place found
      setCityStatus(err ? trf("Couldn't search now: {error}", {error: err.message}) : cityFound.length ? '' : tr('No city with that name.'));
    });
  }

  /** OK on a place: the weather moves there. Back (pick false): nothing changes. Either way, back on the City row. */
  function closeCities(pick) {
    var place = pick && cityFound[st.city - 2];
    closeField('citypick');
    setClass($('citypick'), 'open', false);
    cityFound = [];
    citySeq++;
    clearTimeout(cityTimer);
    cityStatus = '';
    if (place) {
      Prefs.setCity(place.city, place.lat, place.lon);
      Data.cityChanged();
    }
    openSettings();
    for (var i = 0; i < rowsNow.length; i++) if (rowsNow[i].city) st.row = i;
    updateFocus();
  }

  function activateCity() {
    if (st.city === 0) openField('citypick');
    else if (st.city === 1) searchCity();
    else closeCities(true);
  }

  // MARK: - TMDB and Watchmode keys: typed on the TV, so builds without one (the releases) get them too; each service
  // checks its key first. One sheet for both: keyKind says which.

  var keyStatus = '', keyWarn = false, keyTimer = 0, keySeq = 0, keyAsking = false, keyKind = 'tmdb';

  /** What the sheet says and does for keyKind (each text a literal for tools/translate.py). */
  function keyText() {
    if (keyKind === 'rpdb') {
      return {
        title: tr('RPDB key'), removeAsk: tr('Remove the RPDB key?'), checking: tr('Checking the key with RPDB…'),
        bad: tr("That doesn't look like an RPDB key."), refused: tr('RPDB refused this key.'),
        unreachable: function (e) { return trf("Couldn't reach RPDB: {error}", {error: e}); }, saved: tr('Saved. The posters change in a moment.'),
        placeholder: tr('RPDB key'), pref: 'rpdbKey', onTV: Prefs.rpdbKeyOnTV(),
        check: Data.checkRpdbKey, changed: Data.rpdbChanged,
        steps: tr("A key of your own RPDB plan, for the posters and ratings it adds. The free styles above need none.") + '\n'
          + I18N.digits(1) + '. ' + tr('Subscribe at ratingposterdb.com.') + '\n' + I18N.digits(2) + '. ' + tr('Copy the API key it gives you.')
      };
    }
    if (keyKind === 'watchmode') {
      return {
        title: tr('Watchmode key'), removeAsk: tr('Remove the Watchmode key?'), checking: tr('Checking the key with Watchmode…'),
        bad: tr("That doesn't look like a Watchmode key."), refused: tr('Watchmode refused this key.'),
        unreachable: function (e) { return trf("Couldn't reach Watchmode: {error}", {error: e}); }, saved: tr("Saved. The picks' pages arrive in a moment."),
        placeholder: tr('Watchmode key'), pref: 'watchmodeKey', onTV: Prefs.watchmodeKeyOnTV(),
        check: Data.checkWatchmodeKey, changed: Data.watchmodeKeyChanged,
        steps: tr("The key makes a pick open the title's page in its app, where the app allows it.") + '\n'
          + tr('Free, and it takes two minutes:') + '\n' + I18N.digits(1) + '. ' + tr('Create an account at api.watchmode.com.')
          + '\n' + I18N.digits(2) + '. ' + tr('Copy the API key it gives you.')
      };
    }
    return {
      title: tr('TMDB key'), removeAsk: tr('Remove the TMDB key?'), checking: tr('Checking the key with TMDB…'),
      bad: tr("That doesn't look like a TMDB key."), refused: tr('TMDB refused this key.'),
      unreachable: function (e) { return trf("Couldn't reach TMDB: {error}", {error: e}); }, saved: tr('Saved. The picks arrive in a moment.'),
      placeholder: tr('API Read Access Token or API Key'), pref: 'tmdbKey', onTV: Prefs.tmdbKeyOnTV(),
      check: Data.checkKey, changed: Data.keyChanged,
      steps: tr("The key brings the picks: what's trending on your streaming apps, with their photos on the screensaver.") + '\n'
        + tr('Free, and it takes two minutes:') + '\n' + I18N.digits(1) + '. ' + tr('Create an account at themoviedb.org.')
        + '\n' + I18N.digits(2) + '. ' + tr('Open Settings → API and request a developer key.')
    };
  }

  function keyRows() { return keyAsking ? 2 : keyText().onTV ? 3 : 2; }

  function renderKey() {
    var box = $('keypick').firstChild, old = fieldOf('keypick'), typed = old ? old.value : '', inField = typingIn('keypick');
    box.innerHTML = '';
    var kt = keyText();
    el('div', 'title', box, keyAsking ? kt.removeAsk : kt.title);
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    list.style.height = keyRows() * 78 + 'px';
    if (keyAsking) {
      hover(el('div', 'row', holder, tr('Cancel')), Z.KEY, 0);
      hover(el('div', 'row', holder, tr('Remove')), Z.KEY, 1);
      updateFocus();
      return;
    }
    var keyField = textField(holder, Z.KEY, typed, kt.placeholder, kt.title);
    // A v3 key is lowercase hex: the TV's keyboard mustn't capitalize it (the city's field wants capitals).
    keyField.setAttribute('autocapitalize', 'none');
    keyField.setAttribute('autocorrect', 'off');
    var save = el('div', 'row', holder, tr('Save'));
    forward(el('span', 'value', save));
    hover(save, Z.KEY, 1);
    if (kt.onTV) hover(el('div', 'row', holder, tr('Remove the key')), Z.KEY, 2);
    if (keyStatus) setClass(el('div', 'hint', box, keyStatus), 'warn', keyWarn);
    el('div', 'hint steps', box, kt.steps);
    if (inField) openField('keypick');
    updateFocus();
  }

  function openKey(kind) {
    keyKind = kind === 'watchmode' || kind === 'rpdb' ? kind : 'tmdb';
    setClass($('settings'), 'open', false);
    st.zone = Z.KEY;
    st.key = 0;
    keyStatus = '';
    keyAsking = false;
    $('keypick').firstChild.innerHTML = '';
    renderKey();
    setClass($('keypick'), 'open', true);
    openField('keypick');
  }

  function setKeyStatus(text, warn) {
    keyStatus = text;
    keyWarn = !!warn;
    clearTimeout(keyTimer);
    if (text && text !== keyText().checking) keyTimer = setTimeout(function () {
      keyStatus = '';
      var line = st.zone === Z.KEY && $('keypick').querySelector('.hint:not(.steps)');
      if (line) line.parentNode.removeChild(line);
    }, 6000);
    if (st.zone === Z.KEY) renderKey();
  }

  function cleanKey(typed) {
    var key = typed.replace(/\s+/g, '');
    return /^[A-Za-z0-9._-]{16,1024}$/.test(key) ? key : '';
  }

  function saveKey() {
    var f = fieldOf('keypick'), typed = f ? f.value : '', key = cleanKey(typed);
    closeField('keypick');
    if (!typed.replace(/\s+/g, '')) { st.key = 0; openField('keypick'); updateFocus(); return; }
    var kt = keyText();
    if (keyStatus === kt.checking) return;
    if (!key) { setKeyStatus(kt.bad, true); return; }
    setKeyStatus(kt.checking);
    var mine = ++keySeq;   // an answer for a sheet already closed is dropped
    kt.check(key, function (err) {
      if (mine !== keySeq || st.zone !== Z.KEY) return;
      if (err) { setKeyStatus(err.rejected ? kt.refused : kt.unreachable(err.message), true); return; }
      Prefs.set(kt.pref, key);
      if (fieldOf('keypick')) fieldOf('keypick').value = '';
      kt.changed();
      setKeyStatus(kt.saved);
    });
  }

  /** Back to config.properties' key (none in the releases): the picks go. */
  function removeKey() {
    var kt = keyText();
    Prefs.set(kt.pref, undefined);   // left out of the saved settings
    closeKey();
    kt.changed();
  }

  /** Back on the key's row of Home Settings. */
  function closeKey() {
    closeField('keypick');
    setClass($('keypick'), 'open', false);
    keySeq++;
    clearTimeout(keyTimer);
    keyStatus = '';
    keyAsking = false;
    var f = fieldOf('keypick');
    if (f) f.value = '';
    openSettings();
    for (var i = 0; i < rowsNow.length; i++) if (rowsNow[i][keyKind]) st.row = i;
    updateFocus();
  }

  function askRemoveKey(on) {
    keyAsking = on;
    keyStatus = '';
    clearTimeout(keyTimer);
    st.key = on ? 0 : 2;
    renderKey();
  }

  function activateKey() {
    if (keyAsking) { if (st.key === 1) removeKey(); else askRemoveKey(false); }
    else if (st.key === 0) openField('keypick');
    else if (st.key === 1) saveKey();
    else askRemoveKey(true);
  }

  // MARK: - About this TV: what to quote when reporting a problem, without LG's or Samsung's slow menus

  function renderAbout(info) {
    var box = $('about').firstChild;
    box.innerHTML = '';
    el('div', 'title', box, tr('About this TV'));
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    var rows = [
      [tr('Model'), info && info.model], [tr('Firmware'), info && info.firmware], [tr('System'), info && info.system],
      [tr('IP address'), info && info.ip], [tr('Time zone'), TV.zone()], ['Free My TV', info && info.version]
    ];
    for (var i = 0; i < rows.length; i++) {
      var row = el('div', 'row', holder), label = el('span', '', row, rows[i][0]);
      fitValue(row, label, el('span', 'value', row, info ? rows[i][1] || tr('Unavailable') : '…'));
    }
    el('div', 'hint', box, tr('Back closes.'));
  }

  /** A long value (Samsung's firmware) gets smaller instead of running over its label, and ends in "…" if even the smallest size is too wide. */
  function fitValue(row, label, value) {
    var room = row.clientWidth - label.offsetWidth - 2 * 24 - 24;   // the row's padding, and a gap after the label
    for (var size = 30; value.offsetWidth > room && size > 18; size -= 2) value.style.fontSize = size - 2 + 'px';
    if (value.offsetWidth > room) { value.style.maxWidth = room + 'px'; setClass(value, 'cut', true); }
  }

  function openAbout() {
    setClass($('settings'), 'open', false);
    st.zone = Z.ABOUT;
    renderAbout(null);
    setClass($('about'), 'open', true);
    updateFocus();
    TV.about(function (info) { if (st.zone === Z.ABOUT) renderAbout(info); });
  }

  function closeAbout() {
    setClass($('about'), 'open', false);
    openSettings();
    for (var i = 0; i < rowsNow.length; i++) if (rowsNow[i].about) st.row = i;
    updateFocus();
  }

  // MARK: - Shelf and inputs editors: which ones, in what order

  var editKind = 'shelf';   // which editor the sheet shows: 'shelf' (apps) or 'inputs'

  function editList() {
    var ids = shelf.map(function (a) { return a.id; });
    return {ids: ids, rows: apps.slice().sort(function (a, b) {
      var ia = ids.indexOf(a.id), ib = ids.indexOf(b.id);
      if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      return a.title.toLowerCase() < b.title.toLowerCase() ? -1 : 1;
    })};
  }

  /** The inputs editor's rows: the shown ones in their order, then the hidden ones as the TV lists them. */
  function inputsEditList() {
    var shown = orderedInputs(), hidden = Prefs.inputsHidden(), rows = shown.slice();
    for (var i = 0; i < inputs.length; i++) if (hidden.indexOf(inputs[i].key) >= 0) rows.push(inputs[i]);
    return {keys: shown.map(function (x) { return x.key; }), rows: rows};
  }

  function renderEdit() {
    var forInputs = editKind === 'inputs';
    var box = $('shelfedit').firstChild, e = forInputs ? inputsEditList() : editList();
    box.innerHTML = '';
    var title = el('div', 'title', box);
    sym(forInputs ? 'hdmi' : 'apps', title);
    title.appendChild(document.createTextNode(forInputs ? tr('Inputs') : tr('Shelf')));
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    list.style.height = Math.min(e.rows.length, 7) * 78 + 'px';
    for (var i = 0; i < e.rows.length; i++) {
      var item = e.rows[i], at = (forInputs ? e.keys : e.ids).indexOf(forInputs ? item.key : item.id);
      var row = el('div', 'row', holder, I18N.name(forInputs ? item.label || tr('Live TV') : item.title));
      var place = el('span', 'value', row, at >= 0 ? '#' + (at + 1) : tr('shelf|Off'));
      if (at >= 0) sym('check', place).style[rtl ? 'marginRight' : 'marginLeft'] = '16px';   // shown: a check, as in the pickers
      hover(row, Z.EDIT, i);
    }
    if (forInputs) el('div', 'hint', box, tr('OK shows or hides an input. ← → change the order.'));
    else el('div', 'hint', box, tr('OK adds or removes an app. ← → change the order.'));
    updateFocus();
  }

  function openEdit(kind) {
    setClass($('settings'), 'open', false);
    st.zone = Z.EDIT;
    st.edit = 0;
    editKind = kind;
    renderEdit();
    setClass($('shelfedit'), 'open', true);
    updateFocus();
  }

  function openShelfEdit() {
    openEdit('shelf');
  }

  function openInputsEdit() {
    openEdit('inputs');
  }

  function editShelf(dx) {
    var e = editList(), app = e.rows[st.edit];
    if (!app) return;
    var ids = e.ids.slice(), at = ids.indexOf(app.id);
    if (dx === 0) {
      if (at >= 0) ids.splice(at, 1);
      else ids.push(app.id);
    } else {
      if (at < 0) return;
      var to = Math.max(0, Math.min(ids.length - 1, at + dx));
      ids.splice(at, 1);
      ids.splice(to, 0, app.id);
    }
    Prefs.set('shelf', ids);
    pickShelf();
    renderShelf();
    var again = editList();
    for (var i = 0; i < again.rows.length; i++) if (again.rows[i].id === app.id) st.edit = i;
    renderEdit();
  }

  function editInputs(dx) {
    var e = inputsEditList(), x = e.rows[st.edit];
    if (!x) return;
    // The first change writes today's setup down, the Live TV switch's choice with it. So does every later one, for
    // an input the TV has started listing since: it's at the end, as the drawer shows it, and can then move or go.
    var order = (Prefs.inputsOrder() || []).slice(), hidden = Prefs.inputsHidden().slice();
    for (var k = 0; k < e.keys.length; k++) if (order.indexOf(e.keys[k]) < 0) order.push(e.keys[k]);
    if (dx === 0) {
      var at = order.indexOf(x.key);
      if (at >= 0) { order.splice(at, 1); hidden.push(x.key); }
      else {
        order.push(x.key);
        var h = hidden.indexOf(x.key);
        if (h >= 0) hidden.splice(h, 1);
      }
    } else {
      var at2 = e.keys.indexOf(x.key);
      if (at2 < 0) return;   // hidden inputs don't move
      var to = Math.max(0, Math.min(e.keys.length - 1, at2 + dx));
      if (to === at2) return;
      var at3 = order.indexOf(x.key);
      if (at3 >= 0) order.splice(at3, 1);
      var ni = order.indexOf(e.keys[to]);
      // An input the order doesn't know yet joins at the end, as the drawer shows it.
      if (ni < 0) order.push(x.key);
      else order.splice(dx > 0 ? ni + 1 : ni, 0, x.key);
    }
    Prefs.set('inputsOrder', order);
    Prefs.set('inputsHidden', hidden);
    renderDrawer();
    var again = inputsEditList();
    for (var i = 0; i < again.rows.length; i++) if (again.rows[i].key === x.key) st.edit = i;
    renderEdit();
  }

  // MARK: - Opening things

  /** Nuvio, when the TV has it: picks can open on its page there (Home Settings, Open picks in). LG only for now:
   *  Samsung's launch passes no data, so Nuvio would open on its Home. */
  function nuvio() {
    if (TV.name !== 'webos') return null;
    for (var i = 0; i < apps.length; i++) if (/nuvio/i.test(apps[i].id) || /^nuvio\b/i.test(apps[i].title)) return apps[i];
    return null;
  }

  function pickTarget(p) {
    if (!p) return null;
    // Nuvio's links take a TMDB id: TVmaze's picks (no TMDB key) open their streaming app.
    var via = Prefs.openPicks() === 'nuvio' && p.source !== 'tvmaze' ? nuvio() : null;
    var app = via || Data.appFor(p.app);
    if (!app) return null;
    // Nuvio's own link for the title, as on Android (nuvio://tmdb/movie/603); webOS apps get links as contentTarget.
    return {app: app, params: via ? {contentTarget: 'nuvio://tmdb/' + (p.kind === 'tv' ? 'series' : 'movie') + '/' + p.id} : null};
  }

  /**
   * Opens a pick's target: in Nuvio as picked, else its app, on its title where this TV's app takes one and Watchmode
   * knows it (watchmode_key; TV.takesTitle: Prime Video on Samsung, Prime Video and Apple TV on LG).
   */
  function openTarget(p, target) {
    if (!target) return;
    if (target.params || !p || !TV.takesTitle(p.app)) { launcher(target.app.id, target.app.title, target.params)(); return; }
    var mine = p.kind + ':' + p.id;
    if (lookingUp === mine) return;   // OK again while Watchmode answers (up to 4 s): one lookup, one launch
    lookingUp = mine;
    Data.titleLink(p, function (link) {
      if (lookingUp !== mine) return;   // something else was opened meanwhile: that one stays in front
      launcher(target.app.id, target.app.title, link ? {link: link, service: p.app} : null)();
    });
  }

  var lookingUp = '';   // the pick whose title Watchmode is being asked for, until something is opened

  function launcher(id, name, params) {
    return function () {
      lookingUp = '';
      TV.launch(id, params || null, function (ok) {
        if (!ok) toast(trf("Couldn't open {app}.", {app: I18N.name(name || id)}));
      });
    };
  }

  function tvSettings() {
    TV.settings(function (ok) {
      if (!ok) toast(tr("Couldn't open TV Settings"));
    });
  }

  function smartHub() {
    lookingUp = '';
    TV.smartHub(function (ok) {
      if (!ok) toast(trf("Couldn't open {app}.", {app: I18N.name('Smart Hub')}));
    });
  }

  function inputByKey(key) {
    for (var i = 0; i < inputs.length; i++) if (inputs[i].key === key) return inputs[i];
    return null;
  }

  function liveTV() {
    return inputByKey('live');
  }

  /** The drawer's inputs: the person's order (Home Settings > Inputs), one the order doesn't know yet at the end,
   *  the hidden ones out. An input the TV no longer lists keeps its place in the saved order and is skipped here. */
  function orderedInputs() {
    var order = Prefs.inputsOrder(), hidden = Prefs.inputsHidden(), out = [], placed = {}, i, x;
    if (order) {
      for (i = 0; i < order.length; i++) {
        x = inputByKey(order[i]);
        if (x && !placed[x.key] && hidden.indexOf(x.key) < 0) { out.push(x); placed[x.key] = true; }
      }
    }
    for (i = 0; i < inputs.length; i++) {
      x = inputs[i];
      if (!placed[x.key] && hidden.indexOf(x.key) < 0) { out.push(x); placed[x.key] = true; }
    }
    return out;
  }

  /** Where the HDMI Inputs button lands in the drawer: the first HDMI port shown, wherever Home Settings > Inputs put
   *  it; with none shown, the drawer's first tile. */
  function firstPort() {
    var shown = orderedInputs();
    for (var i = 0; i < shown.length; i++) if (shown[i].key !== 'live') return i;
    return 0;
  }

  /** The Live TV button's choice as this TV can open it: Samsung TV Plus kept from a TV that had it counts as Live TV
   *  here (the tip, the icon and the row's next step agree), and comes back with the app. */
  function boxKey() {
    var k = Prefs.boxInput();
    return k === 'tvplus' && !TV.tvPlus() ? 'live' : k;
  }

  /** The input the first top button opens, picked in Home Settings > Live TV button: Live TV, an HDMI port or, on
   *  Samsung, Samsung TV Plus (an app, not a source: nothing is tuned for it). */
  function boxTV() {
    var want = boxKey();
    if (want === 'tvplus') return {id: TV.tvPlus(), key: 'tvplus', label: 'Samsung TV Plus'};
    for (var i = 0; i < inputs.length; i++) if (inputs[i].key === want) return inputs[i];
    return liveTV();
  }

  /** Its name, for the button's tip and the settings row: the TV's own ("HDMI 2", or a name the person gave the input). */
  function boxLabel() {
    var box = boxTV();
    return box && box !== liveTV() && box.label ? box.label : tr('Live TV');
  }

  function activate() {
    switch (st.zone) {
      case Z.TOP:
        if (st.top < 3) return;
        if (st.top === 3) { var box2 = boxTV(); if (box2) launcher(box2.id, boxLabel())(); }
        else if (st.top === 4) { st.zone = Z.SHELF; openDrawer(); st.drawer = firstPort(); updateFocus(); }
        else openSettings();
        return;
      case Z.CARDS:
        openTarget(cards[st.card], pickTarget(cards[st.card]));
        return;
      case Z.SHELF:
        if (shelf[st.shelf]) launcher(shelf[st.shelf].id, shelf[st.shelf].title)();
        return;
      case Z.MUSIC:
        Music.control(MUSIC_BUTTONS[st.music]);
        return;
      case Z.DRAWER:
        if (drawerItems[st.drawer]) drawerItems[st.drawer].run();
        return;
      case Z.APPS:
        if (others[st.grid]) launcher(others[st.grid].id, others[st.grid].title)();
        return;
      case Z.SETTINGS:
        if (rowsNow[st.row]) { rowsNow[st.row].step(1); if (st.zone === Z.SETTINGS) renderSettings(); }
        return;
      case Z.EDIT:
        if (editKind === 'inputs') editInputs(0);
        else editShelf(0);
        return;
      case Z.LANG:
        closeLanguages(true);
        return;
      case Z.CITY:
        activateCity();
        return;
      case Z.KEY:
        activateKey();
        return;
      case Z.ABOUT:
        closeAbout();
        return;
    }
  }

  function selectTab(i) {
    if (i === st.tab) return;
    st.tab = i;
    // A tab opens at its first pick, its row at the start: at once, as on Android, not sliding from the last tab's place.
    st.card = 0;
    var holder = $('cards');
    holder.style.webkitTransition = holder.style.transition = 'none';
    renderCards();
    layoutCards();   // renderCards returns early when this tab's picks are the same
    void holder.offsetWidth;   // the row is laid out where it lands before the slide comes back
    holder.style.webkitTransition = holder.style.transition = '';
  }

  function move(dx, dy) {
    var tiles = $('tiles').children, cardNodes = $('cards').children;
    // Mirrored, the screen's left is the way forward: ← goes to the next one, and in the shelf's and the inputs' editors
    // to a later place (the rows they order run from the right). Settings' values keep their arrows.
    if (rtl && (st.zone === Z.SHELF || st.zone === Z.CARDS || st.zone === Z.TOP || st.zone === Z.DRAWER || st.zone === Z.APPS || st.zone === Z.EDIT)) dx = -dx;
    switch (st.zone) {
      case Z.SHELF:
        if (dx) st.shelf = Math.max(0, Math.min(shelf.length - 1, st.shelf + dx));
        else if (dy > 0) { openDrawer(); return; }
        else if (dy < 0) {
          if (cards.length) { st.zone = Z.CARDS; st.card = nearest(cardNodes, centerX(tiles[st.shelf])); }
          else if (musicShown()) { st.zone = Z.MUSIC; st.music = 1; }
          else { st.zone = Z.TOP; st.top = Data.hasKey() ? st.tab : 3; }
        }
        break;
      case Z.MUSIC:
        if (dx) st.music = Math.max(0, Math.min(2, st.music + dx));
        else if (dy < 0) { st.zone = Z.TOP; st.top = Data.hasKey() ? st.tab : 3; }
        else { st.zone = Z.SHELF; }
        break;
      case Z.CARDS:
        if (dx) st.card = Math.max(0, Math.min(cards.length - 1, st.card + dx));
        else if (dy < 0) { st.zone = Z.TOP; st.top = Data.hasKey() ? st.tab : 3; }   // TVmaze's picks have no tabs
        else if (shelf.length) { st.zone = Z.SHELF; st.shelf = nearest(tiles, centerX(cardNodes[st.card])); }
        break;
      case Z.TOP:
        if (dx) {
          st.top = Math.max(Data.hasKey() ? 0 : 3, Math.min(5, st.top + dx));   // without the picks the tabs can't hold focus
          if (st.top < 3) selectTab(st.top);   // as on Apple TV: focusing a tab selects it
        } else if (dy > 0) {
          if (cards.length) { st.zone = Z.CARDS; st.card = Math.min(cards.length - 1, st.top < 3 ? 0 : cards.length - 1); }
          else if (musicShown()) { st.zone = Z.MUSIC; st.music = 1; }
          else st.zone = Z.SHELF;
        }
        break;
      case Z.DRAWER:
        if (dx) st.drawer = Math.max(0, Math.min(drawerItems.length - 1, st.drawer + dx));
        else if (dy < 0) { closeDrawer(); return; }
        break;
      case Z.APPS:
        var g = st.grid + dx + dy * 5;
        if (g >= 0 && g < others.length && (dx === 0 || Math.floor(g / 5) === Math.floor(st.grid / 5))) st.grid = g;
        break;
      case Z.SETTINGS:
        if (dy) { st.row = Math.max(0, Math.min(rowsNow.length - 1, st.row + dy)); traktStays(); }   // off the row: no sign-out pending
        else if (dx && rowsNow[st.row]) {
          var r = rowsNow[st.row];
          // A row that opens a list opens toward its chevron, which points left when mirrored.
          if (r.value !== '›' && !r.okOnly) { r.step(rtl && r.opens ? -dx : dx); if (st.zone === Z.SETTINGS) renderSettings(); }
        }
        break;
      case Z.EDIT:
        var editRows = editKind === 'inputs' ? inputsEditList().rows : editList().rows;
        if (dy) st.edit = Math.max(0, Math.min(editRows.length - 1, st.edit + dy));
        else if (dx) { if (editKind === 'inputs') editInputs(dx); else editShelf(dx); }
        break;
      case Z.LANG:
        if (dy) st.lang = Math.max(0, Math.min(languageChoices().length - 1, st.lang + dy));
        break;
      case Z.CITY:
        if (dy) st.city = Math.max(0, Math.min(cityRows() - 1, st.city + dy));
        break;
      case Z.KEY:
        if (dy) st.key = Math.max(0, Math.min(keyRows() - 1, st.key + dy));
        break;
    }
    updateFocus();
  }

  function back() {
    if (st.zone === Z.EDIT) {
      setClass($('shelfedit'), 'open', false);
      openSettings();
      // Back lands on the row that opened the editor, whatever follows it.
      for (var i = 0; i < rowsNow.length; i++) if (editKind === 'inputs' ? rowsNow[i].inputs : rowsNow[i].shelf) st.row = i;
      updateFocus();
      return;
    }
    if (st.zone === Z.LANG) { closeLanguages(false); return; }
    if (st.zone === Z.CITY) { closeCities(false); return; }
    if (st.zone === Z.KEY) { if (keyAsking) askRemoveKey(false); else closeKey(); return; }
    if (st.zone === Z.ABOUT) { closeAbout(); return; }
    if (sheetOpen()) { closeSheets(); return; }
    if (st.zone === Z.DRAWER) { closeDrawer(); return; }
    if (st.zone !== Z.SHELF && shelf.length) { st.zone = Z.SHELF; updateFocus(); return; }
    TV.back();
  }

  /** The pointer focuses what it's over (the Magic Remote, or a mouse when previewing). */
  function hover(node, zone, index) {
    node.onmouseover = function () {
      if (saverOn || (sheetOpen() !== (zone === Z.APPS || zone === Z.SETTINGS || zone === Z.EDIT || zone === Z.LANG || zone === Z.CITY || zone === Z.KEY || zone === Z.ABOUT))) return;
      if (zone === Z.DRAWER && st.zone !== Z.DRAWER) return;
      if (zone !== Z.DRAWER && st.zone === Z.DRAWER && zone !== Z.SHELF) return;
      if (zone === Z.TOP && index < 3 && !Data.hasKey()) return;   // the tabs are hidden without the picks
      if (zone === Z.SHELF && st.zone === Z.DRAWER) closeDrawer();
      st.zone = zone;
      if (zone === Z.TOP) { st.top = index; if (index < 3) selectTab(index); }
      else if (zone === Z.CARDS) st.card = index;
      else if (zone === Z.MUSIC) st.music = index;
      else if (zone === Z.SHELF) st.shelf = index;
      else if (zone === Z.DRAWER) st.drawer = index;
      else if (zone === Z.APPS) st.grid = index;
      else if (zone === Z.SETTINGS) { if (st.row !== index) { st.row = index; traktStays(); } }
      else if (zone === Z.EDIT) st.edit = index;
      else if (zone === Z.LANG) st.lang = index;
      else if (zone === Z.CITY) st.city = index;
      else if (zone === Z.KEY) st.key = index;
      updateFocus();
    };
    node.onclick = function () { node.onmouseover(); activate(); };
  }

  // MARK: - Toast

  var toastTimer = 0;
  function toast(text) {
    var t = $('toast');
    t.textContent = text;
    setClass(t, 'on', true);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { setClass(t, 'on', false); }, 6000);
  }

  // MARK: - Night, clock, screensaver

  var lastNight = null;

  function checkNight() {
    var night = Data.isNight(Date.now());
    setClass(body, 'night', night);
    if (night === lastNight) return;
    lastNight = night;
    document.documentElement.style.background = night ? '#0B0B0D' : '';
    try { localStorage.setItem('fmtv.night', night ? 'true' : 'false'); } catch (e) {}   // for index.html, next start
  }

  var saverOn = false, idleAt = Date.now(), saverIndex = 0, saverTimer = 0, saverPick = null, SAVER_AFTER = 5 * 60000;

  /** "photos" (the picks' photos, as it always was) or "clock": what the screen shows when nobody touches it. */
  function saverMode() { return Prefs.saver(); }

  /** Dim, as the person picked it: off, low, medium, high, or automatic (medium from 22:00 to 07:00). */
  function dimName() {
    var v = Prefs.dim();
    return v === 'low' ? tr('dim|Low') : v === 'medium' ? tr('dim|Medium') : v === 'high' ? tr('dim|High')
      : v === 'auto' ? tr('Automatic') : tr('Off');
  }

  function dimLevel() {
    var v = Prefs.dim();
    if (v === 'auto') { var h = new Date().getHours(); return h >= 22 || h < 7 ? 2 : 0; }
    return v === 'low' ? 1 : v === 'medium' ? 2 : v === 'high' ? 3 : 0;
  }

  /** The panel's brightness is a private API: this is a black layer over the picture instead. */
  function applyDim() {
    var level = dimLevel();
    $('dim').className = 'layer' + (level ? ' d' + level : '');
  }

  /** The screensaver's photos: picks with an app on the TV. */
  function saverPhotos() {
    return Data.showcase().filter(function (p) { return p.backdrop && Data.usable(p.app); });
  }

  function showSaver() {
    var photos = saverPhotos();
    saverOn = true;
    saverPick = null;
    var s = $('saver');
    s.innerHTML = '';
    var a = el('div', 'photo', s), b = el('div', 'photo', s);
    el('div', 'shade', s);
    var clock = el('div', 'clock', s);
    el('div', 'time', clock);
    el('div', 'date', clock);
    el('div', 'title', clock);
    var hint = el('div', 'hint', clock);
    var front = a;
    function next() {
      if (!saverOn) return;
      var p = photos.length ? photos[saverIndex++ % photos.length] : null;
      var back = front === a ? b : a;
      if (p) {
        back.style.backgroundImage = 'url(' + Data.image(p.backdrop, 'original') + ')';
        back.style.webkitTransform = back.style.transform = 'scale(1.0)';
        clock.children[2].textContent = I18N.name(p.title);
        saverPick = p;
        // With Watch from the screensaver on, OK opens this title's app (any other key only closes).
        var target = Prefs.saverWatch() ? pickTarget(p) : null;
        hint.textContent = target ? trf('Press OK to watch on {app} · any other button to close', {app: I18N.name(target.app.title)}) : '';
        setTimeout(function () {
          setClass(back, 'on', true);
          setClass(front, 'on', false);
          back.style.webkitTransform = back.style.transform = 'scale(1.08) translateX(-1.5%)';
          front = back;
        }, 60);
      }
      tickSaverClock(clock);
      saverTimer = setTimeout(next, 12000);
    }
    setClass(s, 'on', true);
    next();
  }

  function tickSaverClock(clock) {
    var d = new Date();
    clock.firstChild.textContent = formatDate('format|h:mm', d.getTime());
    clock.children[1].textContent = formatDate('format|EEEE, MMMM d', d.getTime());
  }

  function hideSaver() {
    saverOn = false;
    clearTimeout(saverTimer);
    setClass($('saver'), 'on', false);
  }

  // MARK: - The clock screensaver: a clock, the date and the weather, drifting slowly for OLED panels

  var ambientOn = false, ambientTimer = 0;

  function showAmbient() {
    if (ambientOn) return;
    var a = $('ambient');
    a.innerHTML = '';
    var shift = el('div', 'shift', a);
    el('div', 'clock', shift);
    el('div', 'date', shift);
    var side = el('div', 'side', shift);
    el('div', 'temp', side);
    el('div', 'cond', side);
    var np = el('div', 'np', shift);
    el('div', 'art', np);
    el('div', 'label', np, 'NOW PLAYING');
    el('div', 'name', np);
    el('div', 'by', np);
    ambientBars = makeBars(el('div', 'bars', np), 24, 19, 10, 44);
    ambientBars.color = '#F5F5F7';
    ambientOn = true;
    ambientMusic();
    syncAll();
    setClass(a, 'on', true);
    ambientTimer = setInterval(tickAmbient, 30000);
    tickAmbient();
  }

  function tickAmbient() {
    if (!ambientOn) return;
    var a = $('ambient'), d = new Date(), w = Prefs.weather() ? Data.weather : null;
    a.querySelector('.clock').textContent = formatDate('format|h:mm', d.getTime());
    a.querySelector('.date').textContent = formatDate('format|EEEE, MMMM d', d.getTime());
    // The forecast as it is now (a new one comes every 30 minutes), and only with the weather card on, as on Android.
    a.querySelector('.temp').textContent = w ? Data.degrees(w.temp) : '';
    a.querySelector('.cond').textContent = w ? Data.condition(w.code, w.isDay) : '';
    // A clock that never moves burns into an OLED: the drift of Android's clock without photos (40 × 26 px, 10 minutes).
    var phase = 2 * Math.PI * (d.getTime() / 1000 % 600) / 600, shift = a.querySelector('.shift');
    shift.style.webkitTransform = shift.style.transform =
      'translate(' + Math.round(40 * Math.sin(phase)) + 'px,' + Math.round(26 * Math.sin(2 * phase + 0.7)) + 'px)';
  }

  /** The music keeps playing behind the clock: its cover, name and visualizer in the bottom left. */
  function ambientMusic() {
    if (!ambientOn) return;
    var np = $('ambient').querySelector('.np'), t = Music.on() ? Music.track : null;
    if (!np) return;
    setClass(np, 'on', !!(t && t.name));
    setClass(np, 'playing', !!(t && t.playing));
    if (!t) return;
    var art = np.querySelector('.art'), url = t.cover || '', was = np.getAttribute('data-song');
    if (was && was !== t.uri) {   // a new song swipes in here too
      restartClass(art, 'in');
      restartClass(np.querySelector('.name'), 'in');
      restartClass(np.querySelector('.by'), 'in');
    }
    np.setAttribute('data-song', t.uri || '');
    np.querySelector('.name').textContent = t.name;
    np.querySelector('.by').textContent = t.artists;
    if (art.getAttribute('data-url') !== url) { art.setAttribute('data-url', url); art.style.backgroundImage = url ? 'url(' + url + ')' : ''; }
  }
  Music.onChange(ambientMusic);

  function hideAmbient() {
    ambientOn = false;
    clearInterval(ambientTimer);
    setClass($('ambient'), 'on', false);
  }

  function poke(ok) {
    idleAt = Date.now();
    if (ambientOn) { hideAmbient(); return true; }
    if (!saverOn) return false;
    var target = ok && Prefs.saverWatch() ? pickTarget(saverPick) : null, watched = saverPick;
    hideSaver();
    openTarget(watched, target);
    return true;
  }

  // MARK: - Keys

  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    if (poke(k === TV.keys.ok)) { e.preventDefault(); return; }   // the first press only wakes the screen (or OK watches)
    if (typing(k)) return;
    if (k === TV.keys.left) move(-1, 0);
    else if (k === TV.keys.right) move(1, 0);
    else if (k === TV.keys.up) move(0, -1);
    else if (k === TV.keys.down) move(0, 1);
    else if (k === TV.keys.ok) activate();
    else if (k === TV.keys.back || k === 27 || k === 8) back();
    else return;
    e.preventDefault();
  });
  document.addEventListener('mousemove', function () { poke(); });

  /**
   * In a text field, the keys type (← → move in the text, Delete erases). OK or the keyboard's Done searches (or saves); Back,
   * its Cancel or ↑ ↓ leave the field. Samsung's keyboard sends Done as 65376 and Cancel as 65385. True: handled here.
   */
  function typing(k) {
    var sheet = st.zone === Z.CITY ? 'citypick' : st.zone === Z.KEY ? 'keypick' : '';
    if (!sheet || !typingIn(sheet)) return false;
    if (k === TV.keys.ok || k === 65376) { if (st.zone === Z.CITY) searchCity(); else saveKey(); }
    else if (k === TV.keys.back || k === 27 || k === 65385) { closeField(sheet); updateFocus(); }
    else if (k === TV.keys.up || k === TV.keys.down) { closeField(sheet); move(0, k === TV.keys.up ? -1 : 1); }
    return true;   // anything else types into the field
  }

  // MARK: - Start

  function renderAll() {
    renderTop();
    renderQuotes();
    cards = [];
    renderCards();
    renderShelf();
    renderDrawer();
    renderClock();
    checkNight();
    if (st.zone === Z.SETTINGS) renderSettings();
    updateFocus();
  }

  /** hide_apps in config.properties: left out of the shelf, All Apps and the picks, by id or name (part of it). */
  var HIDE = (CONFIG.hideApps || []).map(function (s) { return s.toLowerCase(); });
  function hidden(app) {
    var id = (app.id || '').toLowerCase(), title = (app.title || '').toLowerCase();
    for (var i = 0; i < HIDE.length; i++) if (id.indexOf(HIDE[i]) >= 0 || title.indexOf(HIDE[i]) >= 0) return true;
    return false;
  }

  function loadApps(done) {
    TV.returnHome(Prefs.homeReturns());
    TV.apps(function (list) {
      apps = list.filter(function (a) { return !hidden(a); });
      Data.setApps(apps);
      pickShelf();
      TV.inputs(function (list2) {
        inputs = list2;
        if (done) done();
      });
    });
  }

  /** Back to the home screen (the app was opened again): the shelf, everything closed, the first tab at its first pick. */
  function reset() {
    hideSaver();
    hideAmbient();
    closeSheets();
    st.zone = Z.SHELF;
    st.shelf = 0;
    st.card = 0;
    selectTab(0);
    updateFocus();
    restInDrawer();   // drawer_first: out again at once, not only after the TV lists its apps
  }

  Data.onChange(function () {
    renderQuotes();
    renderCards();
    renderPanels();
    if (st.zone === Z.SETTINGS) syncSettingsRows();
    checkNight();
  });

  /** drawer_first: the home screen rests with the drawer open (shelf in the middle, inputs and weather below). */
  function restInDrawer() {
    if (!CONFIG.drawerFirst || !drawerItems.length || st.zone !== Z.SHELF) return;
    st.zone = Z.DRAWER;
    st.drawer = 0;
    updateFocus();
  }

  /**
   * Samsung, behind another app: a build with samsung_home_button keeps the page running there (the others are paused
   * by the TV), and nothing is fetched or drawn for a screen nobody sees; coming back catches up (visibilitychange).
   */
  function resting() { return TV.name === 'tizen' && document.hidden; }

  function reopened() {
    // LG: with handlesRelaunch the app has to come to the front itself, or opening it again while it runs shows nothing.
    if (window.PalmSystem && window.PalmSystem.activate) window.PalmSystem.activate();
    reset();
    loadApps(function () { renderShelf(); renderDrawer(); restInDrawer(); Data.refresh(); });
  }

  // Trakt: each step of a sign-in shows in its row, and how it ended in a toast; signing in or out brings the picks again.
  Trakt.onChange(function () {
    Data.traktChanged();
    var said = Trakt.message();
    if (said && said !== traktSaid) toast(said);
    traktSaid = said;
    if (st.zone === Z.SETTINGS) renderSettings();
  });

  window.addEventListener('resize', fit);
  document.addEventListener('webOSRelaunch', reopened);   // LG: opened again while running
  window.addEventListener('appcontrol', reopened);        // Samsung: the same
  document.addEventListener('visibilitychange', function () {
    // Going behind another app or coming back, the screensaver goes: coming back (Back from Netflix, say, which is no
    // relaunch) shows the home screen, never a screensaver that started while the app was out of sight.
    hideSaver();
    hideAmbient();
    if (document.hidden) return;
    idleAt = Date.now();
    TV.noteChannel();   // back from the viewer: the antenna channel it played, for Live TV
    if (TV.name === 'tizen') { renderClock(); checkNight(); applyDim(); }   // what resting() left as it was
    loadApps(function () { renderShelf(); renderDrawer(); updateFocus(); Data.refresh(); });
  });

  I18N.set(Prefs.language());
  direction();
  I18N.setClock(Prefs.clockFormat());
  checkNight();   // now, from the last forecast: not after the TV lists its apps, with the day look until then
  // LG's screensaver waits only when ours will show: not under a sheet (ours waits there), and not without photos.
  TV.holdScreenSaver(function () { return !sheetOpen() && (saverMode() === 'clock' || saverPhotos().length > 0); });
  fit();
  renderTop();
  applyDim();
  tickClock();
  // Until Inter is in, the small clock has the fallback font's width: measured again then (and on every minute anyway).
  window.addEventListener('load', placeButtons);
  try { document.fonts.ready.then(placeButtons); } catch (e) {}
  // Black until the first full draw, then one fade in: no half-drawn screen at start.
  function ready() { if (!/\bready\b/.test(document.documentElement.className)) document.documentElement.className += ' ready'; }
  setTimeout(ready, 2500);

  // The TV woke from standby (timers stop there, so the clock jumps): Free My TV comes to the front, over whatever the
  // TV started on (Samsung TV Plus). Only where the page runs through standby (samsung_home_button's background-support).
  if (CONFIG.frontOnWake && TV.comeBack) {
    var wakeTick = Date.now();
    setInterval(function () {
      var now = Date.now();
      if (now - wakeTick > 60000) { idleAt = now; TV.comeBack(); }
      wakeTick = now;
    }, 2000);
  }
  loadApps(function () {
    renderAll();
    restInDrawer();
    Data.refresh();
    setTimeout(ready, 60);
  });
  setInterval(function () {
    if (resting()) return;
    checkNight();
    Data.refresh();
    applyDim();   // automatic: medium from 22:00, off again at 07:00
    // Only on screen: behind another app nobody presses our keys, so idleAt grows old and the screensaver would start
    // there, turning photos every 12 s for nothing while Netflix or YouTube plays.
    if (!document.hidden && !saverOn && !ambientOn && !sheetOpen() && Date.now() - idleAt > SAVER_AFTER) {
      // With music on, or no photos to show (no TMDB key: the photo screensaver would be black), the big clock with
      // the song in the corner.
      var song = Music.on() && Music.track && Music.track.cover;
      if (saverMode() === 'clock' || song || !saverPhotos().length) showAmbient(); else showSaver();
    }
    if (saverOn) tickSaverClock($('saver').querySelector('.clock'));
    if (ambientOn) tickAmbient();
  }, 30000);

  // For the browser preview and tests.
  window.FreeMyTV = {state: st, move: move, activate: activate, back: back, showSaver: showSaver, hideSaver: hideSaver, toast: toast,
    showAmbient: showAmbient, hideAmbient: hideAmbient, applyDim: applyDim, rollText: rollText};
})();

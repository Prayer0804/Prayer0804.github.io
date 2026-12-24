/* ============================================================
   Christmas Eve · 8-bit Pixel Neon  —  prayereko.studio
   Vanilla JS only. Modules: stage / tree model / lights / star /
   sky stars / snow (2 layers) / tap sparks / floating blessings.
   Designed so each block can be lifted into an Astro component later.
   ============================================================ */

(() => {
  'use strict';

  /* ---------------- helpers ---------------- */

  const TAU = Math.PI * 2;
  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

  // deterministic PRNG so the tree looks identical on every load / resize
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pointInPolygon(x, y, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0];
      const yi = pts[i][1];
      const xj = pts[j][0];
      const yj = pts[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  /* ---------------- palette ---------------- */

  const COLOR = {
    pineDark: '#0c4f3d',
    pine: '#14825e',
    pineLight: '#1fd18b',
    snow: '#f2f8ff',
    snowShade: '#bfd7ef',
    wood: '#7a4a25',
    woodDark: '#4c2c14',
    woodLight: '#a3672f',
    groundDeep: '#16224a',
    groundMid: '#26386a',
    groundLight: '#3d5795',
    groundHi: '#6f8fc4',
    glitter: '#a9c6f2',
    flake: '#eaf4ff'
  };

  const LIGHTS = [
    { core: '#ffe1ef', glow: '#ff3ea5' },
    { core: '#d8fff9', glow: '#00f5d4' },
    { core: '#fff1cb', glow: '#ffd166' },
    { core: '#ffdada', glow: '#ff595e' }
  ];

  const BLESSINGS = [
    '平安夜快乐 ✨',
    '愿你岁岁平安',
    '今晚的雪为你而落',
    'Merry Christmas',
    '星光与好运都在路上',
    '愿所有温柔如期而至',
    '冬夜漫长，愿你常暖',
    '平安喜乐，万事胜意',
    '许个愿吧，星星在听',
    '愿此夜安宁，明朝有光'
  ];

  /* ---------------- dom ---------------- */

  const sceneEl = document.getElementById('scene');
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const titleEl = document.getElementById('titleblock');
  const hintEl = document.getElementById('hint');
  const blessingLayer = document.getElementById('blessings');

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = motionQuery.matches;
  let motionScale = reduced ? 0.3 : 1;

  /* ---------------- stage: pixel grid + layout ---------------- */

  const stage = {
    cssW: 0,
    cssH: 0,
    dpr: 1,
    P: 4, // device pixels per art pixel (integer keeps edges crisp)
    W: 0,
    H: 0,
    artW: 0,
    artH: 0,
    centerX: 0,
    groundY: 0,
    treeTopY: 0,
    treeBaseY: 0,

    measure() {
      const cssW = Math.max(1, Math.round(sceneEl.clientWidth || window.innerWidth));
      const cssH = Math.max(1, Math.round(sceneEl.clientHeight || window.innerHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const treeRatio = cssH < 430 ? 0.5 : 0.545;
      const baseP = cssW < 400 ? 3 : cssW < 768 ? 3.6 : cssW < 1440 ? 4.4 : 5.2;
      const pCss = Math.max(2, Math.min(baseP, (cssH * treeRatio) / 52));
      const P = Math.max(2, Math.round(pCss * dpr));

      this.cssW = cssW;
      this.cssH = cssH;
      this.dpr = dpr;
      this.P = P;
      this.W = Math.round(cssW * dpr);
      this.H = Math.round(cssH * dpr);
      this.artW = Math.ceil(this.W / P);
      this.artH = Math.ceil(this.H / P);
      this.centerX = Math.round(this.artW / 2);

      canvas.width = this.W;
      canvas.height = this.H;
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
    },

    // top safe area, read back from the CSS-positioned brand line (which uses env(safe-area-inset-top))
    topInset() {
      const brand = document.querySelector('.brand');
      if (!brand || !brand.getBoundingClientRect().height) return 0;
      return clamp(Math.round(brand.getBoundingClientRect().top - 14), 0, 60);
    },

    // stack: star + tree -> snow line -> title -> hint, measured from the real DOM boxes
    layout() {
      const titleH = titleEl.offsetHeight || 44;
      const hintTop = hintEl.getBoundingClientRect().top;
      const gap = Math.max(10, this.cssH * 0.028);
      const titleTop = clamp(hintTop - titleH - gap * 0.5, this.cssH * 0.34, this.cssH - titleH - 6);
      titleEl.style.top = Math.round(titleTop) + 'px';

      const groundCss = clamp(titleTop - gap, this.cssH * 0.5, this.cssH * 0.9);
      const ratio = this.cssH < 430 ? 0.5 : 0.545;
      const treeCssH = clamp(groundCss - this.topInset() - 14, this.cssH * 0.3, this.cssH * ratio);

      this.groundY = Math.round((groundCss * this.dpr) / this.P);
      this.treeTopY = Math.round(((groundCss - treeCssH) * this.dpr) / this.P);
      this.treeBaseY = this.groundY + 1; // trunk settles a pixel into the drift
    },

    get treeRows() {
      return Math.max(18, this.treeBaseY - this.treeTopY);
    }
  };

  /* ---------------- draw primitive ---------------- */

  function pxRect(x, y, w, h, color, alpha) {
    const P = stage.P;
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x * P), Math.round(y * P), Math.max(1, Math.round(w * P)), Math.max(1, Math.round(h * P)));
    if (alpha !== undefined) ctx.globalAlpha = 1;
  }

  /* ---------------- tree model (hand-tuned procedural pixel art) ---------------- */

  // cell codes: 0 empty · 1 pineDark · 2 pine · 3 pineLight · 4 snow · 5 snowShade
  const CELL_COLOR = ['', COLOR.pineDark, COLOR.pine, COLOR.pineLight, COLOR.snow, COLOR.snowShade];

  function buildTreeModel(rows, maxHalf) {
    const rng = mulberry32(0x0c4f3d);
    const width = maxHalf * 2 + 1;
    const cells = new Uint8Array(width * rows);
    // occupancy stays true after a cell is replaced by its shading code
    const solid = (x, y) => x >= 0 && x < width && y >= 0 && y < rows && cells[y * width + x] !== 0;

    // 1) tier profiles: each tier starts far narrower than the tier above ended, so the
    //    silhouette reads as stacked fir skirts rather than one smooth cone
    const tiers = rows >= 40 ? 5 : 4;
    const tierH = rows / tiers;
    const tierTop = tiers === 5 ? [0.03, 0.1, 0.24, 0.4, 0.56] : [0.04, 0.18, 0.38, 0.62];
    const tierBottom = tiers === 5 ? [0.3, 0.52, 0.72, 0.9, 1] : [0.34, 0.58, 0.8, 1];
    const tierOf = (r) => Math.min(tiers - 1, Math.floor(r / tierH));
    const localOf = (r) => clamp((r - tierOf(r) * tierH) / Math.max(1, tierH - 1), 0, 1);
    const toothW = clamp(Math.round(maxHalf * 0.16), 4, 6); // needle-clump period along a skirt
    const toothDepth = clamp(Math.round(tierH * 0.14), 1, 3); // how far those clumps droop
    const tri = (v) => {
      const p = v - Math.floor(v);
      return p < 0.5 ? p * 2 : 2 - p * 2;
    };

    const silhouette = new Int16Array(rows);
    for (let r = 0; r < rows; r++) {
      const ti = tierOf(r);
      const local = localOf(r);
      let half = maxHalf * (tierTop[ti] + (tierBottom[ti] - tierTop[ti]) * Math.pow(local, 0.78));
      half += Math.sin(r * 0.42) * maxHalf * 0.032 + Math.sin(r * 0.17 + 1.1) * maxHalf * 0.026;
      silhouette[r] = Math.max(0, Math.round(half));
    }

    // 2) fill rows. Each column stops `notch(dx)` rows above the tier floor, so the bottom
    //    of every skirt hangs in jagged tips (period toothW, depth toothDepth) while the
    //    interior stays solid. Outer tips always droop lowest, like real fir branches.
    for (let r = 0; r < rows; r++) {
      const ti = tierOf(r);
      const endRow = Math.min(rows - 1, Math.round((ti + 1) * tierH) - 1);
      const fromBottom = endRow - r;
      const half = silhouette[r];
      const core = Math.max(1, Math.round(half * 0.2)); // the middle of each skirt stays joined to the trunk
      for (let dx = -half; dx <= half; dx++) {
        const flat = half - Math.abs(dx) <= 1 || Math.abs(dx) <= core;
        const notch = flat ? 0 : Math.round(toothDepth * Math.pow(tri((dx + maxHalf + ti * 2.1) / toothW), 1.8));
        if (fromBottom < notch) continue;
        cells[r * width + maxHalf + dx] = 1;
      }
      if (half > 1 && fromBottom > toothDepth && rng() < 0.13) {
        const side = rng() < 0.5 ? 1 : -1;
        cells[r * width + maxHalf + side * (half + 1)] = 1;
      }
    }

    // 3) shading: light from the upper left, dark underside line on every branch tip
    for (let r = 0; r < rows; r++) {
      const local = localOf(r);
      for (let x = 0; x < width; x++) {
        if (!solid(x, r)) continue;
        const rel = maxHalf === 0 ? 0 : (x - maxHalf) / maxHalf;
        let v;
        if (!solid(x, r - 1)) v = rng() < 0.85 ? 3 : 2;
        else if (!solid(x - 1, r)) v = rng() < 0.6 ? 3 : 2;
        else if (!solid(x + 1, r)) v = rng() < 0.75 ? 1 : 2;
        else if (!solid(x, r + 1)) v = 1;
        else if (local > 0.84) v = rng() < 0.5 ? 1 : 2;
        else {
          const n = rng();
          v = n < 0.13 ? 1 : n < 0.2 ? 3 : 2;
        }
        if (rel > 0.4 && v === 2 && rng() < 0.32) v = 1;
        if (rel < -0.4 && v === 2 && rng() < 0.22) v = 3;
        if (local < 0.14 && v === 1 && rng() < 0.6) v = 2;
        cells[r * width + x] = v;
      }
    }

    // 4) snow: caps settle on each tier plateau, lighter dusting along the exposed rim
    for (let r = 0; r < rows; r++) {
      const local = localOf(r);
      const drift = 0.5 + 0.5 * Math.sin(r * 0.5 + 1.2) * Math.sin(r * 0.13 + 0.4);
      for (let x = 0; x < width; x++) {
        if (!cells[r * width + x] || solid(x, r - 1)) continue;
        let chance = 0.14 + drift * 0.26 + (1 - r / rows) * 0.16;
        if (local < 0.3) chance += 0.22;
        if (x < maxHalf) chance += 0.1;
        if (rng() >= clamp(chance, 0, 0.9)) continue;
        cells[r * width + x] = 4;
        if (r + 1 < rows && cells[(r + 1) * width + x] > 0 && cells[(r + 1) * width + x] < 4 && rng() < 0.5) {
          cells[(r + 1) * width + x] = 5;
        }
      }
    }

    // neon bulb anchors: on branch rims, evenly spread, deterministic
    const candidates = [];
    for (let r = 2; r < rows; r++) {
      for (let x = 0; x < width; x++) {
        if (!cells[r * width + x]) continue;
        if (!solid(x, r - 1) || !solid(x - 1, r) || !solid(x + 1, r)) candidates.push({ dx: x - maxHalf, y: r });
      }
    }
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = tmp;
    }
    const wanted = clamp(Math.round(rows * 0.26), 10, 18);
    const gapX = Math.max(3, Math.round(maxHalf * 0.2));
    const gapY = Math.max(2, Math.round(gapX * 0.7));
    const bulbs = [];
    for (const c of candidates) {
      if (bulbs.length >= wanted) break;
      let ok = true;
      for (const b of bulbs) {
        if (Math.abs(b.dx - c.dx) < gapX && Math.abs(b.y - c.y) < gapY) { ok = false; break; }
      }
      if (!ok) continue;
      bulbs.push({
        dx: c.dx,
        y: c.y,
        color: bulbs.length % LIGHTS.length,
        phase: rng() * TAU,
        speed: 0.5 + rng() * 0.85
      });
    }

    return {
      rows,
      width,
      maxHalf,
      cells,
      bulbs,
      trunkW: clamp(Math.round(maxHalf * 0.13), 2, 6)
    };
  }

  /* ---------------- static layer (canopy + trunk + snow ground) ---------------- */

  const staticLayer = {
    canvas: document.createElement('canvas'),
    ctx: null,
    model: null,

    init() {
      this.ctx = this.canvas.getContext('2d');
    },

    rebuild() {
      this.canvas.width = stage.artW;
      this.canvas.height = stage.artH;
      const g = this.ctx;
      g.clearRect(0, 0, stage.artW, stage.artH);

      const total = clamp(stage.treeRows, 16, Math.round(stage.artH * 0.72));
      const trunkH = clamp(Math.round(total * 0.09), 3, 14);
      const rows = Math.max(10, total - trunkH); // canopy stops short so the trunk shows
      const maxHalf = clamp(Math.round(total * 0.37), 7, Math.round(stage.artW * 0.33));
      const model = buildTreeModel(rows, maxHalf);
      this.model = model;

      paintGround(g);
      paintTrunk(g, model);
      paintCanopy(g, model);
    },

    blit() {
      const P = stage.P;
      ctx.drawImage(this.canvas, 0, 0, stage.artW * P, stage.artH * P);
    }
  };

  function paintCanopy(g, model) {
    const { rows, width, maxHalf, cells } = model;
    const x0 = stage.centerX - maxHalf;
    const y0 = stage.treeTopY;
    let last = '';
    for (let r = 0; r < rows; r++) {
      for (let x = 0; x < width; x++) {
        const code = cells[r * width + x];
        if (!code) continue;
        const color = CELL_COLOR[code];
        if (color !== last) {
          g.fillStyle = color;
          last = color;
        }
        g.fillRect(x0 + x, y0 + r, 1, 1);
      }
    }
  }

  function paintTrunk(g, model) {
    const rng = mulberry32(0x9e3779);
    const halfW = Math.floor(model.trunkW / 2);
    const top = stage.treeTopY + model.rows - 2; // tucks under the canopy
    const bottom = stage.treeBaseY;
    for (let r = top; r <= bottom; r++) {
      for (let k = 0; k < model.trunkW; k++) {
        let color = COLOR.wood;
        if (k === 0) color = COLOR.woodLight;
        else if (k === model.trunkW - 1) color = COLOR.woodDark;
        if (r >= bottom - 1) color = COLOR.woodDark;
        else if (rng() < 0.14) color = COLOR.woodDark;
        g.fillStyle = color;
        g.fillRect(stage.centerX + k - halfW, r, 1, 1);
      }
    }
  }

  // 4x4 ordered dither keeps the snow field in readable pixel bands instead of TV static
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const ditherAt = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

  function paintGround(g) {
    const rng = mulberry32(0x12183a);
    const { artW, artH, centerX } = stage;
    const arc = clamp(Math.round(artH * 0.022), 1, 5); // gentle bow of the drift
    const surface = new Int16Array(artW);
    for (let x = 0; x < artW; x++) {
      const t = artW <= 1 ? 0.5 : x / (artW - 1);
      const ripple = Math.round(Math.sin(x * 0.42) * Math.sin(x * 0.13 + 2));
      surface[x] = stage.groundY - Math.round(arc * Math.sin(Math.PI * t)) + ripple;
    }
    const bands = [COLOR.groundHi, COLOR.groundLight, COLOR.groundMid, COLOR.groundDeep];
    const edges = [0.055, 0.26, 0.58]; // depth ratios where the snow darkens a step
    const depth = Math.max(6, artH - stage.groundY + arc);
    for (let x = 0; x < artW; x++) {
      for (let y = surface[x]; y < artH; y++) {
        const t = (y - surface[x]) / depth;
        let band = 0;
        while (band < edges.length && t > edges[band]) band++;
        if (band > 0 && t - edges[band - 1] < 0.07 && ditherAt(x, y) > (t - edges[band - 1]) / 0.07) band--;
        g.fillStyle = bands[band];
        g.fillRect(x, y, 1, 1);
      }
    }
    g.fillStyle = COLOR.groundHi;
    for (let x = 0; x < artW; x++) g.fillRect(x, surface[x], 1, 1);
    for (let i = 0; i < Math.round(artW / 7); i++) {
      const x = Math.floor(rng() * artW);
      const y = surface[x] + 2 + Math.floor(rng() * Math.max(1, depth * 0.5));
      if (y < artH) {
        g.fillStyle = COLOR.glitter;
        g.fillRect(x, y, 1, 1);
      }
    }

    // drift piled around the trunk, then a soft shadow pooling under the tree
    const model = staticLayer.model;
    const spread = model ? model.maxHalf : 12;
    const baseY = stage.treeBaseY;
    const mound = Math.max(2, Math.round(spread * 0.55));
    for (let dx = -mound; dx <= mound; dx++) {
      const q = (dx / mound) * (dx / mound);
      const h = Math.max(1, Math.round((1 - q) * 2.4));
      for (let k = -h; k <= 1; k++) {
        g.fillStyle = k < 0 ? COLOR.groundHi : COLOR.groundLight;
        g.fillRect(centerX + dx, baseY + k, 1, 1);
      }
    }
    const wide = Math.round(spread * 1.15);
    const shade = clamp(Math.round(spread * 0.13), 2, 6);
    for (let dx = -wide; dx <= wide; dx++) {
      const rel = dx / wide;
      const h = Math.max(1, Math.round((1 - rel * rel) * shade));
      for (let k = 0; k < h; k++) {
        const x = centerX + dx;
        const y = baseY + 2 + k;
        if (x < 0 || x >= artW || y >= artH) continue;
        if (ditherAt(x, y) > 0.34 + (k / h) * 0.4) continue;
        g.fillStyle = '#101a3c';
        g.fillRect(x, y, 1, 1);
      }
    }
  }

  /* ---------------- sky stars ---------------- */

  function createSkyStars() {
    const items = [];

    function build() {
      items.length = 0;
      const rng = mulberry32(0x5eed);
      const target = reduced ? 12 : stage.cssW < 768 ? 16 : 30;
      const model = staticLayer.model;
      const padX = model ? model.maxHalf + 4 : 20;
      let guard = 0;
      while (items.length < target && guard++ < target * 40) {
        const x = Math.round(rng() * (stage.artW - 2)) + 1;
        const y = Math.round(rng() * (stage.groundY - 6)) + 2;
        if (Math.abs(x - stage.centerX) < padX && y > stage.treeTopY - 6) continue;
        items.push({
          x,
          y,
          size: rng() < 0.22 ? 2 : 1,
          phase: rng() * TAU,
          speed: 0.35 + rng() * 0.7,
          color: rng() < 0.3 ? '#ffd166' : rng() < 0.55 ? '#00f5d4' : '#dfe9ff'
        });
      }
    }

    function draw(time) {
      for (const s of items) {
        const tw = 0.5 + 0.5 * Math.sin(s.phase + time * s.speed * motionScale);
        pxRect(s.x, s.y, s.size, s.size, s.color, 0.18 + tw * 0.6);
      }
    }

    return { build, draw };
  }

  /* ---------------- snow (two depth layers) ---------------- */

  // pixel sprites for the near layer: a plus sign and a diamond, drawn at true art scale
  function flakeSprite(shape, size) {
    const cv = document.createElement('canvas');
    cv.width = size;
    cv.height = size;
    const g = cv.getContext('2d');
    const c = (size - 1) / 2;
    g.fillStyle = COLOR.flake;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = Math.abs(x - c);
        const dy = Math.abs(y - c);
        const keep = shape === 'cross' ? dx === 0 || dy === 0 : dx + dy <= c + 0.2;
        if (keep) g.fillRect(x, y, 1, 1);
      }
    }
    return cv;
  }

  function createSnow() {
    const sprites = {
      cross3: flakeSprite('cross', 3),
      cross5: flakeSprite('cross', 5),
      diamond3: flakeSprite('diamond', 3),
      diamond5: flakeSprite('diamond', 5)
    };
    const back = [];
    const front = [];

    function build() {
      back.length = 0;
      front.length = 0;
      const rng = mulberry32(0xc0ffee);
      const cap = stage.cssW < 768 ? 60 : 110;
      const total = reduced ? Math.round(cap * 0.45) : cap;
      const backCount = Math.round(total * 0.58);
      const spawn = (arr, isBack) => {
        const big = !isBack && rng() < 0.28;
        arr.push({
          x: rng() * stage.artW,
          y: rng() * stage.artH,
          size: big ? 5 : 3,
          sprite: rng() < 0.5 ? 'cross' : 'diamond',
          vy: isBack ? 3 + rng() * 4 : (big ? 15 : 9) + rng() * 9,
          sway: isBack ? 0.4 + rng() * 0.7 : 1.4 + rng() * 2.6,
          freq: 0.2 + rng() * 0.5,
          phase: rng() * TAU,
          alpha: isBack ? 0.2 + rng() * 0.22 : 0.5 + rng() * 0.45
        });
      };
      for (let i = 0; i < backCount; i++) spawn(back, true);
      for (let i = backCount; i < total; i++) spawn(front, false);
    }

    function step(arr, dt, recycleY) {
      for (const f of arr) {
        f.phase += f.freq * dt * motionScale;
        f.y += f.vy * dt * motionScale;
        f.x += Math.cos(f.phase) * f.sway * dt * motionScale;
        if (f.y > recycleY + 3) {
          f.y = -4 - Math.random() * 6;
          f.x = Math.random() * stage.artW;
        }
        if (f.x < -4) f.x += stage.artW + 8;
        else if (f.x > stage.artW + 4) f.x -= stage.artW + 8;
      }
    }

    function update(dt) {
      const surface = stage.groundY - 2;
      step(back, dt, surface);
      step(front, dt, surface);
    }

    function fadeAt(y) {
      return clamp((stage.groundY + 2 - y) / 7, 0, 1);
    }

    function drawBack() {
      for (const f of back) {
        pxRect(f.x, f.y, 1, 1, '#bcd6f5', f.alpha * fadeAt(f.y));
      }
    }

    function drawFront() {
      const P = stage.P;
      for (const f of front) {
        const a = f.alpha * fadeAt(f.y);
        if (a <= 0.02) continue;
        ctx.globalAlpha = a;
        const s = f.size;
        ctx.drawImage(sprites[f.sprite + s], Math.round((f.x - s / 2) * P), Math.round((f.y - s / 2) * P), s * P, s * P);
      }
      ctx.globalAlpha = 1;
    }

    return { build, update, drawBack, drawFront };
  }

  /* ---------------- neon bulbs + top star ---------------- */

  function createLights() {
    function draw(time) {
      const model = staticLayer.model;
      if (!model) return;
      const P = stage.P;
      ctx.save();
      for (const b of model.bulbs) {
        const set = LIGHTS[b.color];
        const breathe = 0.5 + 0.5 * Math.sin(b.phase + time * b.speed * motionScale);
        const alpha = 0.45 + 0.55 * breathe;
        const x = stage.centerX + b.dx;
        const y = stage.treeTopY + b.y;
        ctx.shadowColor = set.glow;
        ctx.shadowBlur = P * (1 + 1.7 * breathe);
        pxRect(x, y, 1, 1, set.glow, 0.38 + 0.4 * breathe);
        pxRect(x, y, 1, 1, set.core, alpha);
      }
      ctx.restore();
    }
    return { draw };
  }

  function createStar() {
    let sprite = null;
    let size = 0;

    function build() {
      const model = staticLayer.model;
      const radius = Math.max(3, Math.round((model ? model.rows : 40) * 0.075));
      size = radius * 2 + 1;
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 === 0 ? radius : radius * 0.45;
        pts.push([Math.cos(ang) * rr, Math.sin(ang) * rr]);
      }
      const cv = document.createElement('canvas');
      cv.width = size;
      cv.height = size;
      const g = cv.getContext('2d');
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const dx = x - radius;
          const dy = y - radius;
          if (!pointInPolygon(dx, dy, pts)) continue;
          const d = Math.sqrt(dx * dx + dy * dy) / radius;
          g.fillStyle = d < 0.34 ? '#fffbe8' : d < 0.7 ? '#ffe9a8' : '#ffab3d';
          g.fillRect(x, y, 1, 1);
        }
      }
      sprite = cv;
    }

    function draw(time) {
      if (!sprite) return;
      const P = stage.P;
      const model = staticLayer.model;
      const cx = stage.centerX;
      const cy = stage.treeTopY - (model ? Math.max(2, Math.round(model.rows * 0.05)) : 3);
      const pulse = reduced ? 0.86 : 0.72 + 0.28 * Math.sin(time * 2.2);
      const x = Math.round((cx - size / 2) * P);
      const y = Math.round((cy - size / 2) * P);
      ctx.save();
      ctx.shadowColor = '#ffd166';
      ctx.shadowBlur = P * (1.7 + 1.9 * pulse);
      ctx.globalAlpha = clamp(pulse + 0.2, 0, 1);
      ctx.drawImage(sprite, x, y, size * P, size * P);
      ctx.restore();

      // pixel light rays breathing out of the star
      const len = reduced ? 2 : 1 + Math.round(3 * (0.5 + 0.5 * Math.sin(time * 1.7)));
      const dirs = [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1]];
      for (let i = 0; i < dirs.length; i++) {
        const [ux, uy] = dirs[i];
        const reach = i < 4 ? len : Math.max(1, Math.round(len * 0.6));
        for (let k = 1; k <= reach; k++) {
          pxRect(cx + ux * (size / 2 + k), cy + uy * (size / 2 + k), 1, 1, '#ffe9a8', 0.55 - k * 0.11);
        }
      }
    }

    return { build, draw };
  }

  /* ---------------- tap sparks ---------------- */

  function createSparks() {
    const items = [];
    const MAX = () => (reduced ? 45 : 150);

    function burst(cssX, cssY) {
      const k = stage.dpr / stage.P;
      const x = cssX * k;
      const y = cssY * k;
      const n = Math.round((reduced ? 5 : 8) + Math.random() * (reduced ? 3 : 6)); // 8..14
      const speedScale = reduced ? 0.4 : 1;
      for (let i = 0; i < n; i++) {
        const ang = Math.random() * TAU;
        const speed = (10 + Math.random() * 26) * speedScale;
        const color = LIGHTS[Math.floor(Math.random() * LIGHTS.length)];
        items.push({
          x,
          y,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed - 8 * speedScale,
          life: 0,
          ttl: 0.7 + Math.random() * 0.7,
          size: Math.random() < 0.35 ? 2 : 1,
          shape: Math.random() < 0.45 ? 'cross' : 'square',
          flicker: 6 + Math.random() * 8,
          glow: color.glow,
          core: color.core
        });
      }
      while (items.length > MAX()) items.shift();
    }

    function update(dt) {
      for (let i = items.length - 1; i >= 0; i--) {
        const p = items[i];
        p.life += dt;
        if (p.life >= p.ttl) { items.splice(i, 1); continue; }
        p.vy += 34 * dt * (reduced ? 0.35 : 1);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }

    function draw(time) {
      if (!items.length) return;
      ctx.save();
      for (const p of items) {
        const t = 1 - p.life / p.ttl;
        const flick = 0.55 + 0.45 * Math.sin(time * p.flicker + p.x);
        const a = clamp(t * t * flick * 1.5, 0, 1);
        if (a <= 0.02) continue;
        ctx.shadowColor = p.glow;
        ctx.shadowBlur = stage.P * 1.8 * t;
        if (p.shape === 'cross') {
          pxRect(p.x, p.y - 1, 1, 3, p.core, a);
          pxRect(p.x - 1, p.y, 3, 1, p.core, a);
        } else {
          pxRect(p.x, p.y, p.size, p.size, p.core, a);
        }
      }
      ctx.restore();
    }

    function prune() {
      for (let i = items.length - 1; i >= 0; i--) {
        if (items[i].x < -8 || items[i].x > stage.artW + 8 || items[i].y > stage.artH + 8) items.splice(i, 1);
      }
      while (items.length > MAX()) items.shift();
    }

    return { burst, update, draw, prune };
  }

  /* ---------------- floating blessings (DOM keeps CJK crisp) ---------------- */

  function createBlessings() {
    const live = [];
    const MAX = 5;
    let lastIndex = -1;

    function drop(el) {
      const i = live.indexOf(el);
      if (i >= 0) live.splice(i, 1);
      if (el.parentNode) el.parentNode.removeChild(el);
    }

    function nextLine() {
      let i = Math.floor(Math.random() * BLESSINGS.length);
      if (i === lastIndex) i = (i + 1) % BLESSINGS.length;
      lastIndex = i;
      return BLESSINGS[i];
    }

    function show(cssX, cssY) {
      while (live.length >= MAX) drop(live[0]);
      const el = document.createElement('p');
      el.className = 'blessing';
      el.textContent = nextLine();
      blessingLayer.appendChild(el);

      // keep the whole line on screen, even when tapping the very edge
      const w = el.offsetWidth || 200;
      const pad = 10;
      const minX = pad + w / 2;
      const maxX = stage.cssW - pad - w / 2;
      const x = maxX > minX ? clamp(cssX, minX, maxX) : stage.cssW / 2;
      const y = clamp(cssY - 28, 34, stage.cssH - 26);
      el.style.left = Math.round(x) + 'px';
      el.style.top = Math.round(y) + 'px';

      el.addEventListener('animationend', () => drop(el), { once: true });
      const dur = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bless-dur')) || 2.6;
      window.setTimeout(() => drop(el), dur * 1000 + 450); // safety net if animations are off
      live.push(el);
    }

    return { show };
  }

  /* ---------------- wire it up ---------------- */

  staticLayer.init();
  const sky = createSkyStars();
  const snow = createSnow();
  const lights = createLights();
  const star = createStar();
  const sparks = createSparks();
  const blessings = createBlessings();

  function rebuild() {
    motionScale = reduced ? 0.3 : 1;
    stage.measure();
    stage.layout();
    staticLayer.rebuild();
    star.build();
    sky.build();
    snow.build();
    sparks.prune();
  }

  /* ---------------- animation loop (deltaTime based) ---------------- */

  let rafId = 0;
  let last = 0;
  let clock = 0;

  function render() {
    ctx.clearRect(0, 0, stage.W, stage.H);
    sky.draw(clock);
    snow.drawBack();
    staticLayer.blit();
    lights.draw(clock);
    star.draw(clock);
    snow.drawFront();
    sparks.draw(clock);
  }

  function frame(now) {
    rafId = window.requestAnimationFrame(frame);
    if (!last) last = now;
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.05) dt = 0.05; // clamp after tab switches / stutters
    clock += dt;
    snow.update(dt);
    sparks.update(dt);
    render();
  }

  function start() {
    if (rafId) return;
    last = 0;
    rafId = window.requestAnimationFrame(frame);
  }

  function stop() {
    if (!rafId) return;
    window.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  /* ---------------- events ---------------- */

  let hintShown = true;
  window.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== undefined && event.button > 0) return;
      sparks.burst(event.clientX, event.clientY);
      blessings.show(event.clientX, event.clientY);
      if (hintShown) {
        hintShown = false;
        hintEl.classList.add('is-hidden');
      }
    },
    { passive: true }
  );

  let resizeTimer = 0;
  function scheduleRebuild() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(rebuild, 140);
  }
  window.addEventListener('resize', scheduleRebuild, { passive: true });
  window.addEventListener('orientationchange', scheduleRebuild, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });

  const onMotionChange = (event) => {
    reduced = event.matches;
    rebuild();
  };
  if (typeof motionQuery.addEventListener === 'function') motionQuery.addEventListener('change', onMotionChange);

  if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
    document.fonts.ready.then(rebuild).catch(() => {});
  }

  rebuild();
  render();
  start();
})();

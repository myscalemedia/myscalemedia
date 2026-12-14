/* ==========================================================================
   MY SCALE MEDIA: motion.js
   Motion graphics drawn in code: short films that show how each service is made.
   No video files and no library; every frame is drawn on a canvas from its time,
   so the films are sharp on any screen and weigh almost nothing.

   <div class="motion" data-motion="video"></div>   puts a film in that box. Names:
     video      raw clips > timeline > cuts > color > every format
     marketing  search > website > email > one system
     design     the pen draws the logo > brand kit > client designs
     ads        one ad > three versions > the winner scales
     web        wireframe > code > finished website > phone
     social     the month fills up > one post > replies
     process    six steps (process.html); follows the scroll on big screens
     brand      the "who we are" film (about.html), with a bar to jump around in

   At most two films play at once (one on phones), the ones nearest the middle of the
   screen. Every film has a pause button. With reduced motion they wait, paused on a
   finished picture. A film is drawn in units: the short side is 1000, 0/0 is the middle.
   Pictures: client work that is on the site already, plus assets/motion/.
   (Browsers keep pictures a week: give a changed picture a new name.)
   ========================================================================== */
const { sin, cos, PI, min, max, abs, floor, round, hypot, pow, atan2 } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const lin = (t) => t, out = (t) => 1 - pow(1 - t, 3), inn = (t) => t * t * t;
const io = (t) => (t < 0.5 ? 4 * t * t * t : 1 - pow(-2 * t + 2, 3) / 2);
const back = (t) => 1 + 2.5 * pow(t - 1, 3) + 1.5 * pow(t - 1, 2);
const at = (t, a, b, f = out) => f(clamp((t - a) / (b - a)));
const mixR = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
const rnd = (i) => { const s = sin(i * 127.1 + 11.7) * 43758.5453; return s - floor(s); };

const C = { teal: "#2ed8c3", cyan: "#1fa6d8", gold: "#f9c22d", orange: "#f79a18", deep: "#062a2b", ink: "#0b1413", paper: "#f3f0e9", white: "#ffffff" };
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const touch = matchMedia("(hover: none) and (pointer: coarse)").matches;

/* ---------------------------------------------------------------- pictures */
const BASE = new URL("../", import.meta.url);
const FILES = {
  supra: "video/feed/feed-supra.webp", cabo: "video/feed/feed-summit-cabo.webp", pizza: "video/feed/feed-pizza-brand-film.webp",
  ferrari: "video/feed/feed-ferrari.webp", skull: "video/feed/feed-halloween-night.webp", bar: "video/feed/feed-restaurant-bar.webp",
  steel: "video/feed/feed-steel-frame.webp", site: "motion/site.webp", mark: "motion/mark.webp", designs: "ribbon/designs.webp",
};
const P = {}, waits = {};
const load = (name) => waits[name] ||= new Promise((done) => {
  const im = new Image();
  im.onload = () => {
    P[name] = { im, x: 0, y: 0, w: im.naturalWidth, h: im.naturalHeight };
    // the same picture before color grading: grey and flat, as it comes from the camera
    if (/feed/.test(FILES[name])) {
      const c = document.createElement("canvas"), g = c.getContext("2d");
      c.width = im.naturalWidth >> 1; c.height = im.naturalHeight >> 1;
      g.drawImage(im, 0, 0, c.width, c.height);
      g.globalCompositeOperation = "saturation"; g.globalAlpha = 0.78; g.fillStyle = "#888"; g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 0.34; g.fillStyle = "#a9b4b0"; g.fillRect(0, 0, c.width, c.height);
      P[name].flat = { im: c, x: 0, y: 0, w: c.width, h: c.height };
    }
    im.decode ? im.decode().then(done, done) : done();
  };
  im.onerror = done;
  im.src = new URL(FILES[name], BASE);
});
// one design of the 4 x 2 sheet (part: crop inside it, 0..1)
const cell = (i, px = 0, pw = 1) => { const p = P.designs; if (!p) return null; const w = p.w / 4, h = p.h / 2; return { im: p.im, x: (i % 4) * w + px * w, y: floor(i / 4) * h, w: w * pw, h }; };
const part = (name, x, y, w, h) => (P[name] ? { im: P[name].im, x, y, w, h } : null);

/* ---------------------------------------------------------------- drawing kit */
const HEART = new Path2D("M0 34C-46 4-40-34-18-34-8-34-2-28 0-20 2-28 8-34 18-34 40-34 46 4 0 34Z");
const TALK = new Path2D("M-32-28H32Q42-28 42-18V14Q42 24 32 24H-8L-26 40V24H-32Q-42 24-42 14V-18Q-42-28-32-28Z");
const SEND = new Path2D("M-38-30 40 0-38 30-26 4 6 0-26-4Z");
const ARROW = new Path2D("M0 0V45L11 35 19 53 27 49 19 32H34Z");
// the S of the logo: outline of the teal ribbon in a 526 x 672 box; the gold one is the same shape turned half way
const S_TEAL = [[[512, 146]], [[440, 88], [330, 2], [236, 2]], [[160, 2], [110, 48], [68, 106]], [[24, 162], [8, 210], [10, 262]], [[14, 316], [46, 350], [94, 384]], [[154, 428], [214, 466], [284, 488]], [[322, 496], [350, 464], [350, 424]], [[350, 394], [330, 384], [300, 366]], [[250, 334], [186, 304], [150, 266]], [[122, 232], [128, 186], [168, 144]], [[192, 118], [222, 108], [262, 112]], [[310, 152], [350, 200], [410, 208]], [[456, 210], [500, 184], [512, 146]]];
const S_GOLD = S_TEAL.map((c) => c.map(([x, y]) => [526 - x, 672 - y]));
const trace = (S) => {
  const pts = [], path = new Path2D(); let p = S[0][0], len = 0;
  path.moveTo(...p); pts.push([...p, 0]);
  for (const [a, b, c] of S.slice(1)) {
    path.bezierCurveTo(...a, ...b, ...c);
    for (let k = 1; k <= 20; k++) {
      const t = k / 20, u = 1 - t, q = [0, 1].map((i) => u * u * u * p[i] + 3 * u * u * t * a[i] + 3 * u * t * t * b[i] + t * t * t * c[i]), l = pts[pts.length - 1];
      len += hypot(q[0] - l[0], q[1] - l[1]); pts.push([...q, len]);
    }
    p = c;
  }
  return { path, len, pts, at: (d) => { let i = 1; while (i < pts.length - 1 && pts[i][2] < d) i++; return pts[i]; }, S };
};
const TEAL = trace(S_TEAL), GOLD = trace(S_GOLD);

const kit = (g) => {
  const k = {
    g,
    // everything drawn in fn is moved to x/y, scaled, turned and faded
    put(x, y, s, r, a, fn) {
      if (a <= 0.002 || s === 0) return;
      g.save(); g.translate(x, y); if (r) g.rotate(r);
      if (Array.isArray(s)) g.scale(s[0], s[1]); else if (s !== 1) g.scale(s, s);
      g.globalAlpha *= clamp(a); fn(); g.restore();
    },
    shape(x, y, w, h, r) { g.beginPath(); r = min(r, abs(w) / 2, abs(h) / 2); if (g.roundRect) g.roundRect(x, y, w, h, r); else { g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); } },
    box(x, y, w, h, r, fill, line, lw = 2) {
      if (w <= 0 || h <= 0) return;
      k.shape(x, y, w, h, r);
      if (fill) { g.fillStyle = fill; g.fill(); }
      if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); }
    },
    lift(x, y, w, h, r, a = 1) { for (const [d, o] of [[8, 0.12], [26, 0.07], [60, 0.05]]) k.box(x - d * 0.25, y + d * 0.35, w + d * 0.5, h + d * 0.4, r + d * 0.3, `rgba(3,14,14,${o * a})`); },
    pic(p, x, y, w, h, r = 0, { zoom = 1, ox = 0, oy = 0, a = 1 } = {}) {
      if (w <= 0.5 || h <= 0.5) return;
      g.save(); k.shape(x, y, w, h, r); g.clip();
      if (!p) { g.fillStyle = "rgba(127,150,148,.35)"; g.fillRect(x, y, w, h); g.restore(); return; }
      let sw = p.w, sh = p.h; const q = w / h;
      if (sw / sh > q) sw = sh * q; else sh = sw / q;
      sw /= zoom; sh /= zoom;
      g.globalAlpha *= a;
      g.drawImage(p.im, p.x + ((p.w - sw) / 2) * (1 + ox), p.y + ((p.h - sh) / 2) * (1 + oy), sw, sh, x, y, w, h);
      g.restore();
    },
    font(size, w = 800, ui = false, ls) { g.font = ui ? `${w} ${size}px "Instrument Sans", system-ui, sans-serif` : `${w} expanded ${size}px Archivo, system-ui, sans-serif`; if ("letterSpacing" in g) g.letterSpacing = `${ls ?? (ui ? 0 : -size * 0.045)}px`; },
    text(s, x, y, size, fill = C.white, { w, ui, align = "left", ls } = {}) { k.font(size, w ?? (ui ? 600 : 800), ui, ls); g.textAlign = align; g.textBaseline = "alphabetic"; g.fillStyle = fill; g.fillText(s, x, y); },
    width(s, size, w = 800, ui = false) { k.font(size, w, ui); return g.measureText(s).width; },
    // a word that rises letter by letter out of a hidden line
    rise(s, x, y, size, fill, p, { align = "left" } = {}) {
      k.font(size); g.textBaseline = "alphabetic"; g.textAlign = "left"; g.fillStyle = fill;
      let cx = align === "center" ? x - g.measureText(s).width / 2 : x; const n = s.length;
      g.save(); g.beginPath(); g.rect(cx - size, y - size * 0.92, g.measureText(s).width + size * 2, size * 1.2); g.clip();
      for (let i = 0; i < n; i++) {
        const e = out(clamp(p * (1 + n * 0.09) - i * 0.09)), next = g.measureText(s.slice(0, i + 1)).width;
        if (e > 0) g.fillText(s[i], cx + g.measureText(s.slice(0, i + 1)).width - g.measureText(s[i]).width, y + (1 - e) * size * 1.15);
        if (next < 0) break;
      }
      g.restore();
    },
    dot(x, y, r, fill) { g.beginPath(); g.arc(x, y, max(0, r), 0, PI * 2); g.fillStyle = fill; g.fill(); },
    ring(x, y, r, line, lw, a = 1) { if (a <= 0) return; g.save(); g.globalAlpha *= clamp(a); g.beginPath(); g.arc(x, y, max(0, r), 0, PI * 2); g.strokeStyle = line; g.lineWidth = lw; g.stroke(); g.restore(); },
    line(pts, stroke, lw, cap = "round") { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = stroke; g.lineWidth = lw; g.lineCap = cap; g.lineJoin = "round"; g.stroke(); },
    tick(x, y, s, stroke, p = 1) { const a = clamp(p * 2), b = clamp(p * 2 - 1); if (p > 0) k.line([[x - s, y], [x - s + s * 0.75 * a, y + s * 0.7 * a], ...(b ? [[x - s * 0.25 + s * 1.3 * b, y + s * 0.7 - s * 1.45 * b]] : [])], stroke, s * 0.42); },
    play(x, y, s, fill) { g.beginPath(); g.moveTo(x - s * 0.7, y - s); g.lineTo(x + s, y); g.lineTo(x - s * 0.7, y + s); g.closePath(); g.fillStyle = fill; g.fill(); },
    cursor(x, y, press = 0, s = 1.25, a = 1) { k.put(x, y, s * (1 - press * 0.16), 0, a, () => { g.lineJoin = "round"; g.lineWidth = 7; g.strokeStyle = C.white; g.stroke(ARROW); g.fillStyle = C.ink; g.fill(ARROW); }); },
    click(x, y, t, t0, color = C.ink) { const p = clamp((t - t0) / 0.55); if (p > 0 && p < 1) k.ring(x, y, 12 + 80 * out(p), color, 7 * (1 - p), 1 - p); },
    mark(x, y, w, a = 1) { const p = P.mark; if (!p) return; g.save(); g.globalAlpha *= a; g.drawImage(p.im, x - w / 2, y - (w * 672) / 526 / 2, w, (w * 672) / 526); g.restore(); },
    grad(x0, y0, x1, y1, ...stops) { const f = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => f.addColorStop(i / (stops.length - 1), c)); return f; },
  };
  return k;
};

/* ---------------------------------------------------------------- 1 video editing */
const video = {
  len: 10.4, still: 9, bg: ["#12726c", "#073334"], pics: ["supra", "cabo", "pizza", "ferrari"],
  label: "Animation: raw clips land on an editing timeline, get cut, captioned and color graded, and leave as a finished video in three sizes.",
  draw(k, t, W, H) {
    const { g } = k, X = W / 2, Y = H / 2, names = ["supra", "cabo", "pizza", "ferrari"];
    const raw = [300, 250, 340, 290], cut = [205, 170, 235, 190], cuts = [2.9, 3.4, 3.9, 4.4];
    const pw = W - 110, f = (pw - 60) / 1180, px = -X + 55, trackY = Y - 190;
    const up = at(t, 1.2, 2), down = at(t, 7.3, 8, inn), ty = (1 - up) * 420 + down * 460;
    const len = raw.map((r, i) => mix(r, cut[i], at(t, cuts[i] + 0.1, cuts[i] + 0.42, io)) * f);
    const xs = len.map((_, i) => px + 30 + len.slice(0, i).reduce((a, b) => a + b, 0));
    const total = len.reduce((a, b) => a + b, 0);
    // playhead: stops at every cut, then plays the finished edit from the start
    let head = px + 30; cuts.forEach((c, i) => { head = mix(head, px + 30 + raw.slice(0, i + 1).reduce((a, _, j) => a + (j < i ? cut[j] : cut[i]), 0) * f, at(t, c - 0.36, c, io)); });
    head = mix(head, px + 30, at(t, 4.75, 5.05, io)); if (t > 5.05) head = px + 30 + total * clamp((t - 5.05) / 2.3);
    let now = 0; xs.forEach((x, i) => { if (head >= x - 1) now = i; });

    // preview
    const ph = H - 440, pr = [-(ph * 9) / 32, -Y + 42, (ph * 9) / 16, ph], S = min(1, (W - 120) / 880);
    const E = [[-440 * S, -380 * S, 428 * S, 760 * S], [30 * S, -380 * S, 410 * S, 470 * S], [30 * S, 130 * S, 410 * S, 250 * S]];
    const fin = at(t, 7.5, 8.3, io), gone = at(t, 9.8, 10.4, inn), show = at(t, 1.7, 2.3);
    if (t > 8) now = t > 8.9 ? 1 : 0;
    const R = mixR(pr, E[0], fin), grade = at(t, 5.15, 6.3, io), zoom = 1.04 + 0.1 * ((t * 0.35) % 1), p = P[names[now]];
    k.put(0, 0, 1 - gone * 0.08, 0, 1 - gone, () => {
      const frame = (r, rad, o) => { k.lift(...r, rad, 1.4); k.pic(p && grade < 1 ? p.flat : p, ...r, rad, o); if (grade > 0 && grade < 1) { g.save(); g.beginPath(); g.rect(r[0], r[1], r[2] * grade, r[3]); g.clip(); k.pic(p, ...r, rad, o); g.restore(); } };
      k.put(0, (1 - show) * 60, 1, 0, show, () => {
        frame(R, 34, { zoom });
        if (grade > 0 && grade < 1) k.line([[R[0] + R[2] * grade, R[1] - 14], [R[0] + R[2] * grade, R[1] + R[3] + 14]], C.gold, 7);
        const c = [["Stop", 5.45], ["scrolling.", 5.85]];
        k.put(R[0] + R[2] / 2, R[1] + R[3] * 0.7, R[2] / 326, 0, 1 - at(t, 9.7, 9.9), () => c.forEach(([s, a], i) => {
          const e = at(t, a, a + 0.32, back); if (e <= 0) return;
          const w = k.width(s, 52);
          k.put(0, i * 70, e, 0, min(1, e * 2), () => { if (i) k.box(-w / 2 - 16, -50, w + 32, 68, 12, "#0f8a86"); k.text(s, 0, 0, 52, C.white, { align: "center" }); });
        }));
      });
      // the other two sizes
      [1, 2].forEach((i) => k.put(0, 0, 1, 0, at(t, 7.9 + i * 0.16, 8.3 + i * 0.16), () => { const e = at(t, 7.9 + i * 0.16, 8.5 + i * 0.16), r = E[i].slice(); r[0] += (1 - e) * 160; frame(r, 30, { zoom, oy: 0.1 }); }));
      ["9:16", "4:5", "16:9"].forEach((s, i) => { const a = at(t, 8.5 + i * 0.12, 8.8 + i * 0.12); k.put(E[i][0] + 24, E[i][1] + 24, 1, 0, a, () => { k.box(0, 0, 92, 42, 21, "rgba(6,24,24,.72)"); k.text(s, 46, 29, 24, C.white, { ui: true, align: "center" }); }); });

      // timeline
      k.put(0, ty, 1, 0, up, () => {
        k.lift(px, Y - 350, pw, 300, 30, 1.3);
        k.box(px, Y - 350, pw, 300, 30, "#071b1c", "rgba(255,255,255,.1)");
        for (let i = 0; i <= 40; i++) { const x = px + 30 + (i * (pw - 60)) / 40; k.line([[x, Y - 328], [x, Y - 328 + (i % 5 ? 8 : 16)]], "rgba(255,255,255,.28)", 2, "butt"); }
        // captions track
        xs.forEach((x, i) => { const e = at(t, 4.5 + i * 0.1, 4.8 + i * 0.1, back); k.put(x + 6, Y - 252, [e, 1], 0, min(1, e), () => { k.box(0, -17, len[i] * 0.72, 34, 9, C.gold); k.box(12, -4, len[i] * 0.4, 8, 4, "rgba(30,20,0,.55)"); }); });
        // sound
        const n = floor(total / 9);
        for (let i = 0; i < n; i++) { const a = at(t, 1.9 + i * 0.008, 2.3 + i * 0.008), h = (0.25 + 0.75 * abs(sin(i * 0.9) * cos(i * 0.23 + 1))) * 46 * a * (0.9 + 0.1 * sin(t * 9 + i)); k.box(px + 30 + i * 9, Y - 92 - h / 2, 5, h, 2.5, px + 30 + i * 9 < head ? C.teal : "rgba(46,216,195,.42)"); }
      });
      // clips: scattered cards first, then pieces on the timeline
      const spots = [[-300, -170, -0.13], [-70, 60, 0.07], [170, -200, 0.1], [330, 110, -0.09]];
      names.forEach((name, i) => {
        const a = at(t, 0.1 + i * 0.13, 0.65 + i * 0.13, back); if (a <= 0) return;
        const m = at(t, 1.3 + i * 0.09, 2 + i * 0.09, io), s = spots[i], sw = 250, sh = 312;
        const r = mixR([s[0] * min(1.5, W / 1000) - sw / 2, s[1] - sh / 2, sw, sh, s[2]], [xs[i], trackY - 46, len[i] - 5, 92, 0], m);
        const im = P[name], cx = r[0] + r[2] / 2, cy = r[1] + r[3] / 2 + ty * (m > 0.99 ? 1 : 0) + (1 - min(1, a)) * 120;
        k.put(cx, cy, m > 0 ? 1 : a, r[4] + sin(t * 1.2 + i) * 0.015 * (1 - m), m > 0.99 ? up * (1 - down) : min(1, a * 1.6), () => {
          if (m < 0.9) k.lift(-r[2] / 2, -r[3] / 2, r[2], r[3], 22, 1 - m);
          k.pic(im && (grade < 0.5 ? im.flat : im), -r[2] / 2, -r[3] / 2, r[2], r[3], mix(24, 12, m));
          if (m < 0.5) k.put(-r[2] / 2 + 18, -r[3] / 2 + 18, 1, 0, 1 - m * 2, () => { k.box(0, 0, 88, 38, 19, "rgba(6,20,20,.7)"); k.dot(20, 19, 6, "#ff5a4d"); k.text("RAW", 34, 27, 21, C.white, { ui: true }); });
          if (m > 0.9) k.box(-r[2] / 2, -r[3] / 2, r[2], r[3], 12, null, i === now && t > 2.6 ? C.teal : "rgba(255,255,255,.22)", i === now ? 4 : 2);
        });
        // the piece that is cut away falls off the timeline
        const d = clamp((t - cuts[i] - 0.06) / 0.7), tw = (raw[i] - cut[i]) * f;
        if (d > 0 && d < 1) k.put(xs[i] + cut[i] * f + tw / 2 + d * 30, trackY + 420 * d * d, 1, d * 0.7, 1 - d, () => k.pic(im && im.flat, -tw / 2, -46, tw, 92, 12, { ox: 0.8 }));
        const z = 1 - abs(t - cuts[i] - 0.05) / 0.14; if (z > 0) k.line([[head, trackY - 46 - 60 * z], [head, trackY + 46 + 60 * z]], C.white, 9 * z);
      });
      k.put(0, ty, 1, 0, up * (1 - down), () => { if (t > 2.2) { k.line([[head, Y - 336], [head, Y - 64]], C.gold, 5); k.box(head - 13, Y - 350, 26, 26, 7, C.gold); } });
    });
  },
};

/* ---------------------------------------------------------------- 2 digital marketing */
const marketing = {
  len: 11, still: 9.4, bg: ["#1c86ba", "#083a58"], pics: ["pizza", "mark", "bar"],
  label: "Animation: someone searches for the best pizza near them, our client climbs to the top, the website takes the order, an email brings the customer back, and it all works as one system.",
  draw(k, t, W, H) {
    const { g } = k, Y = H / 2, gone = at(t, 10.4, 11, inn);
    k.put(0, 0, 1 - gone * 0.08, 0, 1 - gone, () => {
      const q = "best pizza near me", n = floor(clamp((t - 0.45) / 1.15) * q.length), move = at(t, 1.8, 2.4, io), leave = at(t, 4.3, 4.9, inn);
      const by = mix(0, -Y + 130, move), bw = 800;
      // the result rows; ours starts at the bottom
      const climb = [2.75, 3.05, 3.35].map((a) => at(t, a, a + 0.32, io)), mine = 3 - climb.reduce((a, b) => a + b, 0), rowY = (i) => -Y + 215 + i * 152;
      const card = [-bw / 2, rowY(0), bw, 134], page = [-330, -Y + 70, 660, H - 140], open = at(t, 4.25, 4.95, io);
      for (let i = 0; i < 3; i++) {
        const e = at(t, 2.1 + i * 0.1, 2.55 + i * 0.1), y = rowY(i + climb[2 - i]);
        k.put(0, (1 - e) * 80, 1, 0, e * (1 - leave), () => {
          k.box(-bw / 2, y, bw, 134, 26, "rgba(255,255,255,.14)");
          k.box(-bw / 2 + 26, y + 27, 80, 80, 18, "rgba(255,255,255,.2)");
          k.box(-bw / 2 + 134, y + 38, 300 + 60 * rnd(i + 3), 20, 10, "rgba(255,255,255,.42)"); k.box(-bw / 2 + 134, y + 76, 470 - 90 * rnd(i), 14, 7, "rgba(255,255,255,.2)");
        });
      }
      k.put(0, 0, 1, 0, 1 - leave, () => k.put(0, by, at(t, 0.05, 0.55, back), 0, 1, () => {
        k.lift(-bw / 2, -56, bw, 112, 56); k.box(-bw / 2, -56, bw, 112, 56, C.white);
        k.text(q.slice(0, n), -bw / 2 + 54, 15, 42, C.ink, { ui: true, w: 500 });
        if (t < 2 && t % 0.7 < 0.42) k.box(-bw / 2 + 58 + k.width(q.slice(0, n), 42, 500, true), -24, 4, 50, 2, "#0e7a9a");
        const d = 1 - 0.12 * max(0, 1 - abs(t - 1.75) / 0.14); k.put(bw / 2 - 56, 0, d, 0, 1, () => { k.dot(0, 0, 42, C.orange); k.ring(-4, -4, 14, C.white, 6); k.line([[7, 7], [17, 17]], C.white, 6); });
      }));
      // our result, which opens into the website
      const e = at(t, 2.4, 2.85), shrink = at(t, 6.9, 7.8, io), sys = [[0, -330], [345, 0], [0, 330], [-345, 0]].map(([x, y]) => [x, y * min(1.12, H / 1000)]);
      const r0 = mixR([card[0], rowY(mine), card[2], card[3]], page, open), r = mixR(r0, [sys[1][0] - 115, sys[1][1] - 115, 230, 230], shrink);
      if (e > 0) k.put(0, (1 - e) * 80, 1, 0, e, () => {
        k.lift(...r, 30, 1.2); k.box(...r, mix(26, 40, open), C.white);
        k.put(0, 0, 1, 0, 1 - open * 1.6, () => {
          k.pic(P.pizza, r[0] + 26, r[1] + 27, 80, 80, 18); k.box(r[0] + 134, r[1] + 36, 330, 22, 11, "#0b6f94"); k.box(r[0] + 134, r[1] + 76, 500, 14, 7, "#c9d3d6");
          const st = at(t, 3.65, 3.95, back); if (st > 0) k.put(r[0] + r[2] - 66, r[1] + 67, st, 0, 1, () => { k.dot(0, 0, 30, C.teal); k.tick(2, -3, 13, C.white); });
        });
        k.put(0, 0, 1, 0, at(t, 4.6, 5), () => {
          const s = r[2] / 660, rr = mix(40, 40, 0);
          k.pic(P.pizza, r[0], r[1], r[2], r[3] * 0.55, rr, { zoom: 1.02 + at(t, 4.6, 7, lin) * 0.08 }); if (shrink < 1) k.box(r[0], r[1] + r[3] * 0.55 - rr, r[2], rr, 0, C.white);
          k.put(r[0], r[1], s, 0, 1 - shrink * 1.4, () => {
            const h = r[3] / s; k.rise("Fresh from", 46, h * 0.55 + 92, 70, C.ink, at(t, 4.8, 5.3, lin)); k.rise("the oven.", 46, h * 0.55 + 164, 70, C.ink, at(t, 4.95, 5.45, lin));
            const press = max(0, 1 - abs(t - 6.15) / 0.13), done = at(t, 6.2, 6.4);
            k.put(46 + 150, h - 80, 1 - press * 0.06, 0, at(t, 5.3, 5.6), () => { k.box(-150, -42, 300, 84, 42, done > 0 ? "#0f8a86" : C.orange); if (done > 0) { k.text("Ordered", 18, 13, 36, C.white, { ui: true, align: "center" }); k.tick(-88, 0, 14, C.white, done); } else k.text("Order now", 0, 13, 36, C.white, { ui: true, align: "center" }); });
          });
        });
      });
      // cursor: clicks the result, then the button
      const bx = page[0] + 46 + 190, byy = page[1] + page[3] - 70;
      if (t > 3.3 && t < 6.9) { const a = at(t, 3.4, 4.1, io), b = at(t, 5.2, 6, io), x = mix(mix(330, -60, a), bx, b), y = mix(mix(Y, rowY(0) + 80, a), byy, b); k.click(x, y, t, 4.2, "#0b6f94"); k.click(x, y, t, 6.15, C.white); k.cursor(x, y, max(0, 1 - abs(t - 4.2) / 0.12, 1 - abs(t - 6.15) / 0.12), 1.35, at(t, 3.35, 3.5) * (1 - at(t, 6.5, 6.8))); }
      // one system: a ring through all the channels, customers running round it
      const ring = at(t, 7.5, 8.7, io);
      if (ring > 0) {
        g.save(); g.scale(1, sys[2][1] / 345); g.lineCap = "round"; g.lineWidth = 26; g.strokeStyle = k.grad(-345, 0, 345, 0, C.teal, C.cyan, C.gold, C.orange);
        g.beginPath(); g.arc(0, 0, 345, 0, PI * 2 * ring); g.stroke();
        for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2 + t * 1.1; if (a % (PI * 2) < PI * 2 * ring) k.dot(345 * cos(a), 345 * sin(a), 8, C.white); }
        g.restore();
        k.put(0, 0, 1, 0, at(t, 8.2, 8.7), () => { k.rise("One", 0, 0, 86, C.white, at(t, 8.3, 8.8, lin), { align: "center" }); k.rise("system.", 0, 80, 86, C.white, at(t, 8.45, 9, lin), { align: "center" }); });
        const tile = (i, a, color, name, fn) => { const s = at(t, a, a + 0.45, back); if (s > 0) k.put(sys[i][0], sys[i][1], s * 0.92, 0, 1, () => { k.lift(-115, -115, 230, 230, 40); k.box(-115, -115, 230, 230, 40, color); fn(); k.text(name, 0, 84, 32, color === C.white ? C.ink : C.white, { ui: true, align: "center" }); }); };
        if (shrink > 0.98) tile(1, 7, C.white, "Website", () => { k.pic(P.pizza, -90, -90, 180, 128, 20); });
        tile(2, 7.9, C.white, "Email", () => { const o = at(t, 8.3, 8.8); k.box(-74, -62 - 22 * o, 148, 84, 10, C.gold); k.box(-52, -44 - 22 * o, 80, 9, 4, "rgba(60,40,0,.5)"); k.box(-82, -42, 164, 88, 14, "#0e7a9a"); k.line([[-74, -34], [0, 14], [74, -34]], C.white, 7); });
        tile(3, 8.15, C.white, "Ads", () => { k.pic(P.bar, -62, -92, 124, 134, 16); k.box(-46, 8, 92, 24, 12, C.orange); });
        tile(0, 7.65, C.white, "Search", () => { k.ring(-8, -32, 34, "#0e7a9a", 13); k.line([[18, -6], [42, 18]], "#0e7a9a", 13); });
      }
    });
  },
};

/* ---------------------------------------------------------------- 3 graphic design */
const design = {
  len: 10.6, still: 5.9, bg: ["#ffd75a", "#f6a11a"], pics: ["mark", "designs"],
  label: "Animation: a pen tool draws the My Scale Media logo, it turns into a full brand kit, and the kit flips over to real client designs.",
  draw(k, t, W, H) {
    const { g } = k, X = W / 2, Y = H / 2, gone = at(t, 10, 10.6, inn), ink = "#1a1304";
    k.put(0, 0, 1 - gone * 0.08, 0, 1 - gone, () => {
      // drawing sheet
      const sheet = at(t, 0, 0.5) * (1 - at(t, 3.7, 4.3));
      k.put(0, 0, 1, 0, sheet * 0.22, () => {
        for (let x = -floor((X * 3) / 80) * 80; x < X; x += 80) k.line([[x, -Y * 1.5], [x, Y * 1.5]], ink, 1.5); for (let y = -floor((Y * 1.5) / 80) * 80; y < Y * 1.5; y += 80) k.line([[-X * 3, y], [X, y]], ink, 1.5);
      });
      const a1 = at(t, 0.3, 1.9, io), a2 = at(t, 1.5, 3.05, io), fill = at(t, 3.05, 3.8, io), S = 1.08;
      k.put(0, 0, 1, 0, sheet * 0.55, () => { const r = at(t, 0.1, 1.2, io); g.strokeStyle = ink; g.lineWidth = 2; g.setLineDash([10, 10]); [[-20, -165, 200], [20, 165, 200], [0, 0, 400]].forEach(([x, y, q]) => { g.beginPath(); g.arc(x, y, q, -PI / 2, -PI / 2 + PI * 2 * r); g.stroke(); }); g.setLineDash([]); });
      const small = at(t, 4, 4.8, io), T1 = [-450, -450, 580, 520], T = [T1, [150, -450, 300, 520], [-450, 90, 300, 360], [-130, 90, 580, 360]].map(([x, y, w, h]) => [x * min(1.45, (W - 90) / 900), y * ((H - 90) / 910), w * min(1.45, (W - 90) / 900), h * ((H - 90) / 910)]);
      const c0 = [T[0][0] + T[0][2] / 2, T[0][1] + T[0][3] / 2];
      const flip = [6.3, 6.45, 6.6, 6.75].map((a) => at(t, a, a + 0.7, io));
      const tile = (i, color, front, pic) => {
        const e = at(t, 3.9 + i * 0.12, 4.6 + i * 0.12), [x, y, w, h] = T[i], f = flip[i], s = abs(cos(f * PI)); if (e <= 0) return;
        k.put(x + w / 2, y + h / 2 + (1 - e) * 240, [max(0.004, s), 1], 0, e, () => { k.lift(-w / 2, -h / 2, w, h, 36, 0.8); if (f < 0.5) { k.box(-w / 2, -h / 2, w, h, 36, color); g.save(); k.shape(-w / 2, -h / 2, w, h, 36); g.clip(); front(w, h); g.restore(); } else k.pic(pic, -w / 2, -h / 2, w, h, 36, { zoom: 1.02 + at(t, 6.8, 10.6, lin) * 0.07 }); });
      };
      tile(0, "#fffaf0", (w, h) => { k.mark(0, 0, min(w, h) * 0.5, at(t, 4.75, 4.82)); }, cell(0));
      tile(1, "#17120a", (w, h) => { k.put(0, 0, w / 300, 0, 1, () => { k.rise("Aa", 0, -20, 150, C.white, at(t, 4.5, 5, lin), { align: "center" }); ["Archivo", "Expanded"].forEach((s, i) => k.text(s, 0, 66 + i * 42, 30, "rgba(255,255,255,.62)", { ui: true, align: "center" })); }); }, cell(1, 0.5, 0.5));
      tile(2, "#fffaf0", (w, h) => { ["#096b6d", C.teal, C.cyan, C.gold, C.orange].forEach((c, i) => { const e = at(t, 4.6 + i * 0.09, 5.1 + i * 0.09); g.fillStyle = c; g.fillRect(-w / 2 + (i * w) / 5, h / 2 - h * e, w / 5 + 1, h * e); }); }, cell(5, 0.02, 0.62));
      tile(3, "#0f8a86", (w, h) => { const s = h / 360, e = at(t, 4.8, 5.5); k.put(-90 * s, 24 * s, s, mix(-0.5, -0.16, e), e, () => { k.lift(-150, -90, 300, 180, 16); k.box(-150, -90, 300, 180, 16, "#17120a"); k.mark(0, 0, 78); }); k.put(100 * s, -14 * s, s, mix(0.5, 0.09, e), e, () => { k.lift(-150, -90, 300, 180, 16); k.box(-150, -90, 300, 180, 16, "#fffaf0"); k.mark(-100, -44, 34); k.box(-122, 14, 150, 13, 6, "#17120a"); k.box(-122, 40, 100, 9, 4, "#b9ae95"); k.box(-122, 58, 122, 9, 4, "#b9ae95"); }); }, cell(4));

      // the logo itself
      if (t < 4.82) k.put(mix(0, c0[0], small), mix(0, c0[1], small), mix(S, (min(T[0][2], T[0][3]) * 0.5) / 526, small), 0, 1, () => {
        k.put(-263, -336, 1, 0, 1 - fill, () => [[TEAL, a1, "#0a6f70"], [GOLD, a2, "#b04a05"]].forEach(([o, p, c]) => {
          if (p <= 0) return;
          g.lineWidth = 7; g.lineJoin = "round"; g.strokeStyle = c; g.setLineDash([o.len * p, o.len]); g.stroke(o.path); g.setLineDash([]);
          const d = o.len * p; let run = 0;
          o.S.slice(1).forEach(([h1, h2, q], i) => {
            run = o.pts[(i + 1) * 20][2]; const near = 1 - abs(d - run) / 260;
            if (d >= run - 2) { if (near > 0 && p < 1) { const nx = o.S[i + 2]?.[0] || h1, mir = [2 * q[0] - h2[0], 2 * q[1] - h2[1]]; g.globalAlpha = near; k.line([h2, mir], ink, 3); k.dot(...h2, 8, ink); k.dot(...mir, 8, ink); g.globalAlpha = 1; } k.box(q[0] - 10, q[1] - 10, 20, 20, 3, C.white, ink, 4); }
          });
        }));
        if (fill > 0) { g.save(); g.beginPath(); g.arc(0, 0, 440 * fill, 0, PI * 2); g.clip(); k.mark(0, 0, 526); g.restore(); if (fill < 1) k.ring(0, 0, 440 * fill, C.white, 8, 1 - fill); }
      });
      if (t < 3.3) { const o = t < 1.75 ? TEAL : GOLD, p = t < 1.75 ? a1 : a2, q = o.at(o.len * p), z = at(t, 1.6, 1.85, io), q1 = TEAL.at(TEAL.len * a1), q2 = GOLD.at(GOLD.len * a2), m = t > 1.55 && t < 1.9 ? [mix(q1[0], q2[0], z), mix(q1[1], q2[1], z)] : q; k.put((m[0] - 263) * S, (m[1] - 336) * S, 1.7, -0.5, at(t, 0.15, 0.35) * (1 - at(t, 3, 3.25)), () => { g.beginPath(); g.moveTo(0, 0); g.lineTo(-15, 32); g.quadraticCurveTo(-20, 46, -11, 56); g.lineTo(11, 56); g.quadraticCurveTo(20, 46, 15, 32); g.closePath(); g.fillStyle = ink; g.fill(); k.line([[0, 4], [0, 30]], C.gold, 3); k.dot(0, 32, 4.5, C.gold); k.box(-13, 60, 26, 20, 4, ink); }); }
    });
  },
};

/* ---------------------------------------------------------------- a post, as it looks in a feed */
const post = (k, pic, { w = 400, h = 640, cta, zoom = 1, heart = 0 } = {}) => {
  const ih = h - 64 - 92;
  k.lift(-w / 2, -h / 2, w, h, 30, 1.3); k.box(-w / 2, -h / 2, w, h, 30, C.white);
  k.dot(-w / 2 + 42, -h / 2 + 33, 20, C.deep); k.mark(-w / 2 + 42, -h / 2 + 33, 20);
  k.box(-w / 2 + 74, -h / 2 + 19, 120, 12, 6, "#1b2423"); k.box(-w / 2 + 74, -h / 2 + 38, 76, 9, 4, "#bcc4c2");
  k.pic(pic, -w / 2, -h / 2 + 64, w, ih, 0, { zoom });
  const y = h / 2 - 46, { g } = k;
  if (cta) { k.box(-w / 2 + 22, y - 12, 120, 12, 6, "#1b2423"); k.box(-w / 2 + 22, y + 10, 88, 9, 4, "#bcc4c2"); k.box(w / 2 - 172, y - 27, 150, 54, 27, C.orange); k.text(cta, w / 2 - 97, y + 9, 25, C.white, { ui: true, align: "center" }); }
  else [[HEART, 0], [TALK, 1], [SEND, 2]].forEach(([p, i]) => { g.save(); g.translate(-w / 2 + 50 + i * 72, y); const s = i ? 0.46 : 0.5 + 0.22 * max(0, sin(heart * PI)); g.scale(s, s); if (!i && heart > 0) { g.fillStyle = "#ff4b5c"; g.fill(p); } else { g.lineWidth = 8; g.lineJoin = "round"; g.strokeStyle = "#1b2423"; g.stroke(p); } g.restore(); });
};

/* ---------------------------------------------------------------- 4 Meta ads */
const curve = (X, Y) => { const p = (u) => [mix(-X - 60, X + 60, u), mix(Y * 0.8, -Y * 0.62, pow(u, 2.3))]; return { p, w: (u) => 12 + 78 * u * u }; };
const ribbon = (k, X, Y, p) => {
  const { g } = k, c = curve(X, Y), up = [], dn = [];
  for (let i = 0; i <= 60; i++) { const u = (i / 60) * p, a = c.p(u), b = c.p(u + 0.01), l = hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, w = c.w(u) / 2; up.push([a[0] - nx * w, a[1] - ny * w]); dn.unshift([a[0] + nx * w, a[1] + ny * w]); }
  g.beginPath(); [...up, ...dn].forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.closePath();
  g.fillStyle = k.grad(-X, 0, X, 0, C.teal, C.cyan, C.gold, C.orange); g.fill();
};
const ads = {
  len: 10.6, still: 9, bg: ["#14302e", "#070d0d"], pics: ["ferrari", "supra", "cabo", "mark"],
  label: "Animation: one ad becomes three versions, each is tested on the audience, the winner is picked and scaled along a rising curve.",
  draw(k, t, W, H) {
    const { g } = k, X = W / 2, Y = H / 2, gone = at(t, 10, 10.6, inn), sp = min(1.28, W / 1000), xs = [-315 * sp, 0, 315 * sp];
    const split = at(t, 1.3, 2.1, io), win = at(t, 4.9, 5.7, io), grow = at(t, 5.9, 8.2, io);
    k.put(0, 0, 1 - gone * 0.08, 0, 1 - gone, () => {
      // the audience: every dot a person; a version reaches some of them, the winner far more
      const reach = [0.12, 0.6, 0.2], lit = [[], [], [], []], c = curve(X, Y), st = 58;
      for (let iy = 0, y = -Y + 20; y < Y; y += st, iy++) for (let ix = 0, x = -X + 20; x < X; x += st, ix++) {
        const h = rnd(ix * 7.3 + iy * 31.7), i = x < xs[0] / 2 ? 0 : x > xs[2] / 2 ? 2 : 1, d = hypot(x - xs[i], y - 40);
        const on = t > 2.3 && h < reach[i] && d < (t - 2.3) * 330, gold = grow > 0 && (x + X) / W < grow * 1.05 && h < 0.88;
        lit[gold ? 3 : on && win < 1 ? (i === 1 ? 2 : 1) : 0].push([x, y, h]);
      }
      lit.forEach((l, i) => { g.beginPath(); for (const [x, y, h] of l) { const r = [4.5, 7, 9, 9][i] + (i > 1 ? 2 * sin(t * 4 + h * 9) : 0); g.moveTo(x + r, y); g.arc(x, y, r, 0, PI * 2); } g.fillStyle = ["rgba(255,255,255,.16)", "rgba(46,216,195,.55)", C.teal, C.gold][i]; g.fill(); });
      for (let i = 0; i < 3; i++) for (let n = 0; n < 3; n++) { const p = clamp((t - 2.3 - n * 0.75) / 1.4); if (p > 0 && p < 1) k.ring(xs[i], 40, 120 + 330 * p * (i === 1 ? 1.5 : 0.8), C.teal, 3, (1 - p) * 0.5 * split); }
      if (grow > 0) ribbon(k, X, Y, grow);

      const pics = [P.cabo, P.ferrari, P.supra], s0 = min(1, (H - 120) / 780);
      [0, 2, 1].forEach((i) => {
        const a = i === 1 ? at(t, 0.05, 0.7, back) : split; if (a <= 0) return;
        const lose = i === 1 ? 0 : win, sc = mix(1.16, 0.66 * sp, split) * s0;
        let x = xs[i] * split, y = mix(0, -40, split), s = sc;
        if (i === 1) { x = mix(x, 0, win); y = mix(y, -20, win); s = mix(s, 1.02 * s0, win); const e = [X * 0.56, -Y * 0.3]; x = mix(x, e[0], grow); y = mix(y, e[1], grow); s = mix(s, 0.8 * s0, grow); }
        k.put(x, y + lose * 520, s * (i === 1 ? a : 1), lose * (i ? 0.35 : -0.35), (1 - lose) * min(1, a * 2), () => {
          post(k, pics[i], { cta: "Learn more", zoom: 1.04 + 0.06 * sin(t * 0.6 + i) });
          k.put(-200, -320, at(t, 2 + i * 0.1, 2.4 + i * 0.1, back), 0, 1 - win, () => { k.dot(0, 0, 44, i === 1 ? C.gold : C.white); k.text("ABC"[i], 0, 17, 46, C.ink, { align: "center" }); });
          const b = at(t, 2.5, 4.6, io) * [0.34, 1, 0.5][i]; k.put(0, 372, 1, 0, at(t, 2.3, 2.6) * (1 - win), () => { k.box(-200, -13, 400, 26, 13, "rgba(255,255,255,.16)"); k.box(-200, -13, max(26, 400 * b), 26, 13, i === 1 ? C.gold : C.teal); });
          if (i === 1 && win > 0) { k.box(-212, -332, 424, 664, 40, null, C.gold, 11 * win); k.put(200, -320, at(t, 5.3, 5.7, back), 0, 1, () => { k.dot(0, 0, 48, C.gold); k.tick(3, -4, 21, C.ink); }); }
        });
      });
      // the winner, repeated along the curve
      [[0.22, 0.2, 6.4], [0.42, 0.32, 6.8], [0.62, 0.47, 7.2]].forEach(([u, s, a]) => { const e = at(t, a, a + 0.5, back), q = c.p(u); if (e > 0) k.put(q[0], q[1] - 320 * s * s0 - 34, e * s * s0, 0, 1, () => post(k, P.ferrari, { cta: "Learn more" })); });
    });
  },
};

/* ---------------------------------------------------------------- 5 websites */
const phonePage = (k, w, h, y0) => {
  const { g } = k; g.save(); k.shape(-w / 2, -h / 2, w, h, 34); g.clip(); g.fillStyle = C.white; g.fillRect(-w / 2, -h / 2, w, h); g.translate(0, -h / 2 - y0);
  const s = w / 250; g.scale(s, s);
  k.pic(part("site", 20, 12, 125, 34), -110, 34, 118, 32); [0, 1].forEach((i) => k.box(80, 43 + i * 10, 30, 4, 2, C.ink));
  k.pic(part("site", 30, 150, 400, 130), -116, 92, 226, 73); k.pic(part("site", 728, 234, 160, 38), -112, 182, 128, 30); k.pic(part("site", 892, 234, 112, 38), 22, 182, 88, 30);
  k.pic(part("site", 330, 315, 500, 370), -112, 232, 224, 220, 4); k.box(-125, 474, 250, 320, 0, "#161616"); k.pic(part("site", 392, 878, 380, 110), -112, 500, 210, 61); k.pic(part("site", 35, 1048, 325, 150), -112, 586, 224, 103);
  g.restore();
};
const web = {
  len: 11, still: 9, bg: ["#f6f3ec", "#d9d4c6"], pics: ["site"],
  label: "Animation: a wireframe is put together block by block, code turns it into a finished website, and the same website fits itself to a phone.",
  draw(k, t, W, H) {
    const { g } = k, X = W / 2, Y = H / 2, gone = at(t, 10.4, 11, inn), bw = min(W - 110, 1060, (H - 150) / 0.82), bh = min(H - 130, bw * 0.92), s = bw / 1080, bar = 48, ph = bh - bar;
    const grey = "#cfcabb", dark = "#a9a392";
    k.put(0, 0, 1 - gone * 0.08, 0, 1 - gone, () => {
      const dev = at(t, 7, 7.9, io), land = W / H > 1.25;
      const inA = at(t, 0.05, 0.7, back);
      k.put(mix(0, land ? -X * 0.1 : -30, dev), mix(0, -40, dev), inA * mix(1, 0.9, dev), 0, min(1, inA * 2), () => {
        const x0 = -bw / 2, y0 = -bh / 2; k.lift(x0, y0, bw, bh, 26, 1.5); k.box(x0, y0, bw, bh, 26, "#fbfaf6");
        g.save(); k.shape(x0, y0, bw, bh, 26); g.clip();
        k.box(x0, y0, bw, bar, 0, "#1a1f1e"); ["#ff6b5e", C.gold, C.teal].forEach((c, i) => k.dot(x0 + 30 + i * 28, y0 + bar / 2, 8, c)); k.box(-bw * 0.22, y0 + 11, bw * 0.44, 26, 13, "rgba(255,255,255,.12)");
        g.beginPath(); g.rect(x0, y0 + bar, bw, ph); g.clip();
        const sc = -max(0, 1198 * s - ph) * (at(t, 5.1, 6, io) - at(t, 6.2, 6.9, io)) - max(0, 1198 * s - ph) * 0.5 * at(t, 8, 9.6, io);
        g.translate(x0, y0 + bar + sc); g.scale(s, s);
        // wireframe
        const B = (x, y, w, h, a, r = 8, c = grey) => { const e = at(t, a, a + 0.34, back); if (e > 0) k.put(x + w / 2, y + h / 2, e, 0, min(1, e * 2), () => k.box(-w / 2, -h / 2, w, h, r, c)); };
        const done = at(t, 2.75, 4.5, lin), yy = 1198 * done;
        if (done < 1) {
          B(24, 16, 112, 26, 0.6, 13, dark); B(303, 18, 430, 22, 0.72, 11); B(901, 12, 155, 34, 0.84, 17, dark);
          B(35, 158, 390, 46, 0.98, 10, dark); B(35, 220, 300, 46, 1.08, 10, dark);
          [0, 1, 2, 3].forEach((i) => B(730, 150 + i * 18, 290 - i * 22, 10, 1.15 + i * 0.05, 5)); B(730, 236, 156, 34, 1.38, 17, dark); B(894, 236, 108, 34, 1.45, 17);
          const d = at(t, 1.5, 2.2, io), f = at(t, 1.35, 1.6);
          k.put(mix(820, 540, d), mix(980, 551, d), mix(0.42, 1, d), mix(0.1, 0, d), f, () => { k.box(-505, -236, 1010, 473, 14, d < 1 ? "#bfe9e2" : grey, d < 1 ? "#0f8a86" : null, 6); k.line([[-505, 237], [-180, -40], [40, 120], [230, -90], [505, 180]], d < 1 ? "#0f8a86" : dark, 12); k.dot(-300, -110, 46, d < 1 ? "#0f8a86" : dark); });
          B(0, 814, 1080, 384, 2.15, 0, dark); B(398, 886, 360, 40, 2.3, 10, grey); B(398, 942, 290, 40, 2.36, 10, grey); B(35, 1048, 325, 150, 2.42, 10, grey);
        }
        // code turns it into the real page, from top to bottom
        if (done > 0 && P.site) { g.save(); g.beginPath(); g.rect(0, 0, 1080, yy); g.clip(); g.drawImage(P.site.im, 0, 0, 1080, 1198); g.restore(); if (done < 1) { g.fillStyle = k.grad(0, yy - 90, 0, yy, "rgba(46,216,195,0)", "rgba(46,216,195,.55)"); g.fillRect(0, yy - 90, 1080, 90); g.fillStyle = C.teal; g.fillRect(0, yy - 4, 1080, 8); } }
        g.restore();
      });
      // cursor that drags the picture block in, and later scrolls
      if (t > 1.2 && t < 2.6) { const d = at(t, 1.5, 2.2, io); k.cursor(mix((820 - 540) * s + 60, 40, d), mix(-bh / 2 + bar + 980 * s + 20, -bh / 2 + bar + 560 * s, d), t > 1.45 && t < 2.2 ? 1 : 0, 1.35, at(t, 1.2, 1.4) * (1 - at(t, 2.35, 2.6))); }
      // code card
      const cd = at(t, 2.45, 3, back) * (1 - at(t, 4.6, 5, inn)), cw = 430;
      if (cd > 0) k.put(X - cw / 2 - 36 - (land ? 40 : 0), Y - 205 + (1 - cd) * 120, 1, 0.02, min(1, cd * 1.5), () => {
        k.lift(-cw / 2, -165, cw, 330, 26, 2); k.box(-cw / 2, -165, cw, 330, 26, "#0c1716", "rgba(255,255,255,.12)");
        const L = [[0, [90, C.teal], [130, C.gold]], [1, [70, "#8fb8b4"], [160, C.white]], [2, [120, C.orange], [90, "#8fb8b4"]], [2, [60, C.teal], [170, C.white]], [2, [150, C.gold]], [1, [100, "#8fb8b4"], [70, C.teal]], [0, [84, C.teal]]];
        let left = clamp((t - 2.7) / 1.75) * L.reduce((a, l) => a + l.slice(1).reduce((b, q) => b + q[0], 0), 0);
        L.forEach((l, i) => { let x = -cw / 2 + 34 + l[0] * 34; l.slice(1).forEach(([w, c]) => { const v = min(w, left); if (v > 0) { k.box(x, -130 + i * 39, v, 15, 7.5, c); if (left < w && t % 0.5 < 0.3) k.box(x + v + 6, -136 + i * 39, 5, 27, 2, C.white); } left -= w; x += w + 14; }); });
      });
      if (t > 4.9 && t < 7.2) { const y = -60 + 120 * (at(t, 5.1, 6, io) - at(t, 6.2, 6.9, io)); k.put(bw * 0.22, y, 1, 0, at(t, 4.9, 5.1) * (1 - at(t, 6.9, 7.2)), () => { k.box(-24, -40, 48, 80, 24, "rgba(12,20,19,.82)", C.white, 4); k.box(-4, -22 + 16 * ((t * 1.6) % 1), 8, 18, 4, C.gold); }); }
      // phone
      if (dev > 0) k.put(land ? X * 0.58 : X - 215, mix(Y + 420, 70, at(t, 7.2, 8.1)), 1, mix(0.2, 0.04, at(t, 7.2, 8.3)), 1, () => { const h = min(720, H - 190), w = h * 0.485; k.lift(-w / 2 - 12, -h / 2 - 12, w + 24, h + 24, 48, 2.4); k.box(-w / 2 - 12, -h / 2 - 12, w + 24, h + 24, 46, "#0b1110"); phonePage(k, w, h, at(t, 8.4, 9.8, io) * 190); k.box(-38, -h / 2 + 12, 76, 20, 10, "#0b1110"); });
    });
  },
};

/* ---------------------------------------------------------------- 6 social media */
const social = {
  len: 11, still: 9.4, bg: ["#ffab3d", "#ea640f"], pics: ["supra", "cabo", "pizza", "ferrari", "skull", "bar", "designs", "mark"],
  label: "Animation: a month of posts fills a content calendar, one post opens, gets likes and a comment, and is answered.",
  draw(k, t, W, H) {
    const { g } = k, Y = H / 2, gone = at(t, 10.4, 11, inn), cw = min(W - 90, 1180), ch = min(H - 90, 900), x0 = -cw / 2, y0 = -ch / 2, gx = (cw - 72) / 7, gy = (ch - 178) / 5;
    const pics = [P.pizza, cell(0), P.supra, cell(2), P.cabo, P.bar, cell(4), P.ferrari, P.skull, cell(7, 0, 0.66), P.steel || cell(6)];
    const order = [8, 2, 23, 12, 18, 5, 29, 16, 10, 25, 1, 21, 14, 31, 4, 27], cellR = (i) => [x0 + 36 + (i % 7) * gx + 5, y0 + 142 + floor(i / 7) * gy + 5, gx - 10, gy - 10];
    const open = at(t, 3.5, 4.2, io) * (1 - at(t, 7.5, 8.2, io)), hero = 16, hp = P.ferrari, ps = min(1.28, (H - 110) / 700);
    k.put(0, 0, 1 - gone * 0.08, 0, 1 - gone, () => {
      const inn1 = at(t, 0, 0.6, back);
      k.put(0, (1 - min(1, inn1)) * 260, inn1 * (1 - open * 0.06), 0, 1, () => {
        k.lift(x0, y0, cw, ch, 40, 1.4); k.box(x0, y0, cw, ch, 40, "#fffaf1");
        k.rise("This month", x0 + 40, y0 + 78, 54, "#23140a", at(t, 0.35, 0.95, lin)); "MTWTFSS".split("").forEach((c, i) => k.text(c, x0 + 36 + (i + 0.5) * gx, y0 + 126, 22, "#a08d78", { ui: true, align: "center" }));
        for (let i = 0; i < 35; i++) k.box(...cellR(i), 16, "#f3e9d9");
        order.forEach((d, i) => {
          const a = i < 11 ? 0.8 + i * 0.22 : 8.2 + (i - 11) * 0.14, e = at(t, a, a + 0.3, inn), hit = at(t, a + 0.3, a + 0.6); if (e <= 0 || (d === hero && open > 0)) return;
          const [x, y, w, h] = cellR(d), z = mix(1.9, 1, e) * (1 - 0.1 * sin(hit * PI));
          k.put(x + w / 2, y + h / 2 - (1 - e) * 90, z, (1 - e) * (rnd(i) - 0.5), e, () => { if (e < 1) k.lift(-w / 2, -h / 2, w, h, 16); k.pic(d === hero ? hp : pics[i % pics.length], -w / 2, -h / 2, w, h, 16); if (i % 3 === 0) k.play(0, 0, 13, "rgba(255,255,255,.95)"); });
          if (hit > 0 && hit < 1) k.box(x - 12 * hit, y - 12 * hit, w + 24 * hit, h + 24 * hit, 20, null, `rgba(234,100,15,${1 - hit})`, 5);
        });
        order.forEach((d, i) => { const e = at(t, 8.9 + i * 0.04, 9.2 + i * 0.04, back), [x, y, w] = cellR(d); if (e > 0) k.put(x + w - 8, y + 10, e, 0, 1, () => { k.dot(0, 0, 18, "#0f8a86"); k.tick(1, -2, 8, C.white); }); });
      });
      if (open > 0) {
        k.put(0, 0, 1, 0, open * 0.62, () => { g.fillStyle = "#c24a05"; g.fillRect(-W * 2, -H * 2, W * 4, H * 4); });
        const c = cellR(hero), cx = mix(c[0] + c[2] / 2, 0, open), cy = mix(c[1] + c[3] / 2, 0, open), s = mix(c[2] / 400, ps, open), like = at(t, 4.8, 5.15, lin);
        k.put(cx, cy, s, 0, 1, () => post(k, hp, { w: 420, h: 660, zoom: 1.04 + 0.05 * sin(t), heart: like }));
        const b = at(t, 4.65, 5, back) * (1 - at(t, 5.35, 5.6, inn)); if (b > 0) k.put(0, -20 * ps, b * 3.2, -0.1, min(1, b), () => { g.fillStyle = C.white; g.fill(HEART); });
        for (let i = 0; i < 12; i++) { const p = clamp((t - 5 - i * 0.16) / 1.9); if (p > 0 && p < 1) k.put((rnd(i) - 0.5) * 520 + sin(p * 6 + i) * 30, 220 - 620 * out(p), 0.5 + rnd(i + 9) * 0.6, sin(p * 5 + i) * 0.3, min(1, (1 - p) * 2) * open, () => { g.fillStyle = i % 3 ? C.white : C.gold; g.fill(HEART); }); }
        const bub = (s, y, side, a, fill, ink) => { const e = at(t, a, a + 0.4, back) * (open > 0.9 ? 1 : open); if (e <= 0) return; const w = k.width(s, 38, 600, true) + 76, x = side < 0 ? max(-W / 2 + 30, -300 * ps) : min(W / 2 - 30, 300 * ps) - w; k.put(side < 0 ? x : x + w, y, e, 0, min(1, e * 1.5), () => { const o = side < 0 ? 0 : -w; k.lift(o, -42, w, 84, 42, 1.4); k.box(o, -42, w, 84, 42, fill); k.box(side < 0 ? 0 : -42, 0, 42, 42, 8, fill); k.text(s, o + 38, 13, 38, ink, { ui: true }); }); };
        bub("Where can I book?", 70 * ps, -1, 5.5, C.white, "#23140a"); bub("Link in our bio!", 190 * ps, 1, 6.4, "#0f8a86", C.white);
      }
    });
  },
};

/* ---------------------------------------------------------------- process: six steps, each 4 s */
const face = (k, x, y, s, skin, coat, talk) => { for (let i = 1; i < 4; i++) k.ring(x, y - 10, 92 * s + 26 * i * talk, C.white, 4, talk * (0.6 - i * 0.15)); k.g.save(); k.shape(x - 170 * s, y - 130 * s, 340 * s, 260 * s, 30); k.g.clip(); k.box(x - 120 * s, y + 52 * s, 240 * s, 200 * s, 100 * s, coat); k.dot(x, y - 16 * s, 62 * s, skin); k.g.restore(); };
const STEPS = [
  { bg: ["#12726c", "#073334"], draw(k, t) {
    [[-225, -0.02, "#0d4f4d", "#f2c9a5", C.gold, 0], [225, 0.02, "#0b4461", "#d9a27a", C.teal, 1]].forEach(([x, r, c, skin, coat, i]) => { const e = at(t, 0.15 + i * 0.15, 0.7 + i * 0.15, back); k.put(x, -130, e, r, min(1, e), () => { k.lift(-200, -160, 400, 320, 36); k.box(-200, -160, 400, 320, 36, c); face(k, 0, 10, 1.05, skin, coat, floor(t / 0.9) % 2 === i ? abs(sin(t * 5)) : 0); }); });
    [["What are your goals?", -1, 0.9], ["More bookings.", 1, 1.7]].forEach(([s, d, a], i) => { const e = at(t, a, a + 0.4, back), w = k.width(s, 42, 600, true) + 84; if (e > 0) k.put(d < 0 ? -425 : 425, 130 + i * 116, e, 0, min(1, e * 1.5), () => { const o = d < 0 ? 0 : -w; k.box(o, -46, w, 92, 46, d < 0 ? C.white : C.gold); k.text(s, o + 42, 14, 42, C.ink, { ui: true }); }); });
    const e = at(t, 0.6, 1.1, back); k.put(0, -130, e, 0, 1, () => { k.dot(0, 0, 66, C.ink); k.g.beginPath(); k.g.arc(0, 0, 52, -PI / 2, -PI / 2 + PI * 2 * ((t * 0.22) % 1)); k.g.strokeStyle = C.gold; k.g.lineWidth = 9; k.g.lineCap = "round"; k.g.stroke(); k.text("30", 0, 10, 40, C.white, { align: "center" }); k.text("min", 0, 34, 20, "rgba(255,255,255,.7)", { ui: true, align: "center" }); });
  } },
  { bg: ["#1c86ba", "#083a58"], draw(k, t) {
    const e = at(t, 0.1, 0.8, back); k.put(60, 40, e, 0.09, 0.55, () => k.box(-290, -370, 580, 760, 30, "#bfe0ee")); k.put(0, 0, e, -0.03, 1, () => {
      k.lift(-300, -390, 600, 780, 30, 1.4); k.box(-300, -390, 600, 780, 30, C.white); k.rise("Proposal", -248, -282, 72, C.ink, at(t, 0.5, 1.1, lin)); k.mark(226, -312, 58);
      ["Scope", "Deliverables", "Timeline", "Price"].forEach((s, i) => { const y = -190 + i * 118, a = 0.9 + i * 0.4, p = at(t, a, a + 0.3); k.put(0, 0, 1, 0, p, () => { k.box(-248, y, 496, 94, 20, "#eef3f4"); k.text(s, -156, y + 59, 36, C.ink, { ui: true }); k.box(110, y + 40, 112 * at(t, a + 0.1, a + 0.5), 14, 7, "#b9c9ce"); }); const c = at(t, a + 0.2, a + 0.55, back); k.put(-202, y + 47, c, 0, 1, () => { k.dot(0, 0, 25, "#0f8a86"); k.tick(1, -2, 11, C.white); }); });
      const s = at(t, 2.6, 3.4, io); if (s > 0) { k.g.save(); k.g.beginPath(); k.g.rect(-248, 270, 300 * s, 110); k.g.clip(); k.g.beginPath(); k.g.moveTo(-236, 344); k.g.bezierCurveTo(-190, 230, -170, 380, -130, 320); k.g.bezierCurveTo(-110, 290, -90, 370, -60, 322); k.g.bezierCurveTo(-30, 280, -10, 360, 40, 318); k.g.strokeStyle = "#0e7a9a"; k.g.lineWidth = 8; k.g.lineCap = "round"; k.g.stroke(); k.g.restore(); }
    });
  } },
  { bg: ["#ffd75a", "#f6a11a"], draw(k, t) {
    const e = at(t, 0.1, 0.7, back), sh = max(0, 1 - abs(t - 2.55) / 0.2) * 0.05;
    k.put(0, 110, e, 0, 1, () => { k.lift(-350, -190, 700, 460, 44, 1.2); k.box(-350, -240, 300, 120, 34, "#0b5a57"); k.box(-350, -190, 700, 460, 44, "#0b5a57");
      [[-190, (s) => { k.pic(P.supra, -90, -115, 180, 230, 20); }], [0, (s) => { k.box(-90, -115, 180, 230, 20, C.white); k.mark(0, 0, 100); }], [190, (s) => { k.box(-90, -115, 180, 230, 20, "#17120a"); k.text("Aa", 0, 26, 86, C.white, { align: "center" }); }], [-96, (s) => { k.pic(cell(2), -115, -90, 230, 180, 20); }], [100, () => { k.pic(P.pizza, -115, -90, 230, 180, 20); k.play(0, 0, 26, C.white); }]].forEach(([x, fn], i) => { const a = 0.6 + i * 0.36, p = at(t, a, a + 0.6, io); if (p > 0 && p < 1) k.put(x * mix(1.25, 0.7, p), mix(-640, 60, p), mix(1, 0.8, p), (rnd(i + 2) - 0.5) * 0.7 * (1 - p), 1, () => { k.lift(-90, -90, 180, 180, 20); fn(); }); });
      k.put(0, 270, [1, 1 - sh], 0, 1, () => { k.box(-372, -400, 744, 400, 44, "#0f8a86"); k.box(-372, -400, 744, 60, 30, "rgba(255,255,255,.12)"); k.text("Brand assets", -320, -76, 54, C.white); k.box(-320, -46, 640 * at(t, 0.8, 2.8, io), 12, 6, C.gold); }); });
  } },
  { bg: ["#14302e", "#070d0d"], draw(k, t) {
    [["Edit", C.teal], ["Design", C.gold], ["Build", C.orange]].forEach(([s, c], i) => { const e = at(t, 0.1 + i * 0.14, 0.7 + i * 0.14), y = -300 + i * 300, p = clamp((t - 0.6) / (3 + i * 0.3)); k.put((1 - e) * 300, y, 1, 0, e, () => {
      k.lift(-440, -130, 880, 260, 36); k.box(-440, -130, 880, 260, 36, "#142423", "rgba(255,255,255,.09)"); k.text(s, -400, -66, 46, C.white); k.box(-400, 86, 800, 12, 6, "rgba(255,255,255,.12)"); k.box(-400, 86, max(12, 800 * p), 12, 6, c);
      if (i === 0) { ["supra", "cabo", "pizza", "ferrari"].forEach((n, j) => { const q = at(t, 0.8 + j * 0.2, 1.2 + j * 0.2, back); k.put(-400 + j * 200 + 96, 10, [1, q], 0, q, () => k.pic(P[n], -96, -46, 192, 92, 14)); }); k.line([[-400 + 800 * p, -50], [-400 + 800 * p, 70]], C.white, 5); }
      if (i === 1) { const { g } = k; k.put(-60, 6, 0.21, 0, 1, () => { g.translate(-263, -336); g.strokeStyle = C.gold; g.lineWidth = 16; [TEAL, GOLD].forEach((o) => { g.setLineDash([o.len * p, o.len]); g.stroke(o.path); }); g.setLineDash([]); }); ["#096b6d", C.teal, C.cyan, C.gold, C.orange].forEach((q, j) => k.dot(90 + j * 70, 6, 28 * at(t, 1 + j * 0.2, 1.4 + j * 0.2, back), q)); k.mark(-300, 10, 90, at(t, 2.6, 3)); }
      if (i === 2) { [[-400, -40, 250, 110], [-136, -40, 250, 50], [-136, 20, 250, 50], [128, -40, 272, 110]].forEach(([x, yy, w, h], j) => { const q = at(t, 0.9 + j * 0.3, 1.3 + j * 0.3, back); k.put(x + w / 2, yy + h / 2, q, 0, min(1, q), () => { k.box(-w / 2, -h / 2, w, h, 14, "rgba(255,255,255,.16)"); if (at(t, 2 + j * 0.25, 2.1 + j * 0.25) > 0.5) k.box(-w / 2, -h / 2, w, h, 14, [C.orange, C.white, C.teal, C.gold][j]); }); }); }
    }); });
  } },
  { bg: ["#f6f3ec", "#d9d4c6"], draw(k, t) {
    const e = at(t, 0.1, 0.7, back); k.put(0, -60, e, 0, 1, () => {
      k.lift(-440, -300, 880, 560, 36, 1.6); k.pic(P.supra, -440, -300, 880, 560, 36, { zoom: 1.04 + 0.02 * t, oy: 0.1 });
      [["0:04", "Faster cut here", -300, -150, 0.8], ["0:11", "Logo bigger", 10, 10, 1.5], ["0:19", "Love this!", -240, 150, 2.2]].forEach(([tm, s, x, y, a], i) => { const p = at(t, a, a + 0.4, back), d = at(t, 2.7 + i * 0.2, 3 + i * 0.2), w = k.width(s, 34, 600, true) + 222; k.put(x, y, p, 0, min(1, p * 1.5), () => { k.lift(-34, -38, w, 76, 38); k.box(-34, -38, w, 76, 38, C.white); k.dot(4, 0, 27, d > 0 ? "#0f8a86" : C.orange); if (d > 0) k.tick(5, -2, 12, C.white, d); else k.text(String(i + 1), 4, 12, 32, C.white, { align: "center" }); k.text(tm, 46, 12, 34, "#0e7a9a", { ui: true }); k.text(s, 150, 12, 34, C.ink, { ui: true }); }); });
    });
    const b = at(t, 0.5, 1); k.put(0, 300, 1, 0, b, () => { k.box(-440, -10, 880, 20, 10, "rgba(20,30,28,.16)"); k.box(-440, -10, 880 * clamp(t / 3.8), 20, 10, "#0f8a86"); [0.2, 0.5, 0.85].forEach((u, i) => k.dot(-440 + 880 * u, 0, 18 * at(t, 0.8 + i * 0.7, 1.2 + i * 0.7, back), t > 2.8 + i * 0.2 ? "#0f8a86" : C.orange)); k.dot(-440 + 880 * clamp(t / 3.8), 0, 22, C.ink); });
  } },
  { bg: ["#ffab3d", "#ea640f"], draw(k, t, W, H) {
    const X = W / 2, Y = H / 2, p = at(t, 0.9, 2.6, io), c = curve(X, Y); if (p > 0) { k.g.save(); k.g.globalAlpha *= 0.95; const { g } = k; const gr = k.grad; k.grad = (a, b, d, e) => gr(a, b, d, e, C.deep, "#0f8a86", C.teal); ribbon(k, X, Y, p); k.grad = gr; k.g.restore(); }
    [[0.2, 0.4, 1.4, "pizza"], [0.48, 0.6, 1.8, "cabo"], [0.8, 0.82, 2.2, "ferrari"]].forEach(([u, s, a, n]) => { const e = at(t, a, a + 0.5, back), q = c.p(u); if (e > 0) k.put(q[0], q[1] - 320 * s - 30, e * s, 0, 1, () => post(k, P[n], { heart: at(t, a + 0.5, a + 0.9, lin) })); });
    const e = at(t, 0.1, 0.5, back), pr = max(0, 1 - abs(t - 0.85) / 0.12), m = at(t, 1, 1.6, io); k.put(mix(0, -X + 230, m), mix(0, -Y + 120, m), e * mix(1.5, 0.9, m) * (1 - pr * 0.07), 0, 1, () => { k.lift(-160, -52, 320, 104, 52); k.box(-160, -52, 320, 104, 52, C.ink); const d = t > 0.9; k.text(d ? "Live" : "Publish", d ? 24 : 0, 16, 46, C.white, { align: "center" }); if (d) k.dot(-64, 0, 14 + 3 * sin(t * 6), C.teal); });
    if (t < 1.4) k.cursor(mix(300, 70, at(t, 0.2, 0.75, io)), mix(330, 20, at(t, 0.2, 0.75, io)), pr, 1.5, 1 - at(t, 1.05, 1.3));
  } },
];
const process = {
  len: 24, still: 2.9, step: 4, bg: STEPS[0].bg, pics: ["supra", "cabo", "pizza", "ferrari", "mark", "designs"],
  label: "Animation of the six steps: call, proposal, brand assets, production, review and launch.",
  own: true,
  draw(k, t, W, H) {
    const i = min(5, floor(t / 4)), lt = t - i * 4, s = STEPS[i], e = at(lt, 0, 0.6, io), prev = STEPS[(i + 5) % 6];
    if (e < 1) { paint(k, prev.bg, W, H); k.put(0, -H * 0.12 * e, 1, 0, 1, () => prev.draw(k, 3.9, W, H)); }
    flood(k, W, H, e, () => { paint(k, s.bg, W, H); s.draw(k, max(0, lt - 0.15), W, H); });
  },
};

/* ---------------------------------------------------------------- brand film */
const paint = (k, bg, W, H) => { const { g } = k; g.fillStyle = k.grad(-W * 0.3, -H / 2, W * 0.3, H / 2, ...bg); g.fillRect(-W / 2 - 2, -H / 2 - 2, W + 4, H + 4); };
// the next picture sweeps up over the last one, its edge bent like the ribbon
const flood = (k, W, H, e, fn) => {
  const { g } = k; if (e <= 0) return; if (e >= 1) return fn();
  const y = mix(H / 2, -H / 2 - H * 0.34, e), b = H * 0.34 * sin(e * PI);
  g.save(); g.beginPath(); g.moveTo(-W / 2, H / 2 + 4); g.lineTo(-W / 2, y + b * 0.9); g.bezierCurveTo(-W * 0.2, y - b * 0.5, W * 0.15, y + b * 1.3, W / 2, y); g.lineTo(W / 2, H / 2 + 4); g.closePath(); g.clip(); fn(); g.restore();
};
const CH = [
  { d: 2.6, bg: ["#12726c", "#062a2b"], draw(k, t, W, H) { const w = min(W / 1778, 1) , s = W > H ? 190 : 132; k.rise("You bring", 0, -10, s, C.white, at(t, 0.35, 1.05, lin), { align: "center" }); k.rise("the idea.", 0, s * 0.95, s, C.gold, at(t, 0.65, 1.35, lin), { align: "center" }); const { g } = k, e = at(t, 0.9, 2.3, io); g.save(); g.beginPath(); g.rect(-W / 2, -H, W * e, H * 2); g.clip(); g.beginPath(); for (let i = 0; i <= 60; i++) { const x = mix(-W / 2 - 40, W / 2 + 40, i / 60), y = H * 0.34 + sin(i * 0.22 + t) * H * 0.05; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.strokeStyle = k.grad(-W / 2, 0, W / 2, 0, C.teal, C.cyan, C.gold, C.orange); g.lineWidth = 26; g.lineCap = "round"; g.stroke(); g.restore(); } },
  { d: 3.7, say: ["We", "edit it."], film: video, from: 2.6, speed: 1.75, ink: C.white },
  { d: 3.5, say: ["We", "design it."], film: design, from: 1.2, speed: 1.75, ink: "#1a1304" },
  { d: 3.7, say: ["We", "build it."], film: web, from: 1, speed: 2.05, ink: C.ink },
  { d: 3.5, say: ["We", "post it."], film: social, from: 1, speed: 1.75, ink: "#23140a" },
  { d: 3.7, say: ["We", "scale it."], film: ads, from: 1.6, speed: 2, ink: C.white },
  { d: 4, bg: ["#12726c", "#062a2b"], draw(k, t, W, H) { const L = W > H, s = L ? 150 : 104, a = at(t, 1.6, 2.2, io); k.put(0, -H * 0.3 * a, 1, 0, 1 - a, () => { k.rise("One team.", 0, -10, s, C.white, at(t, 0.35, 0.95, lin), { align: "center" }); k.rise("Every craft.", 0, s, s, C.gold, at(t, 0.6, 1.2, lin), { align: "center" }); }); const m = at(t, 1.8, 2.5, back); if (m > 0) k.put(0, L ? -90 : -110, m, (1 - min(1, m)) * -0.6, 1, () => k.mark(0, 0, L ? 330 : 320)); k.rise("My Scale Media", 0, L ? 290 : 280, L ? 108 : 94, C.white, at(t, 2.3, 3.1, lin), { align: "center" }); } },
];
CH.reduce((a, c) => (c.t0 = a, a + c.d), 0);
const brand = {
  len: CH.reduce((a, c) => a + c.d, 0), still: 24, own: true, bar: CH.map((c) => c.t0), pics: Object.keys(FILES).filter((n) => n !== "steel"),
  label: "Short film about My Scale Media: you bring the idea; we edit it, design it, build it, post it and scale it. One team, every craft.",
  draw(k, t, W, H) {
    const i = max(0, CH.findLastIndex((c) => t >= c.t0)), land = W > H;
    const shot = (c, lt) => {
      paint(k, c.bg || c.film.bg, W, H);
      if (!c.film) return c.draw(k, lt, W, H);
      const w = land ? W * 0.56 : W, h = land ? H * 0.9 : H * 0.7, s = min(w, h) / 1000, x = land ? W / 2 - w / 2 : 0, y = land ? -H * 0.045 : H / 2 - h / 2 - H * 0.055, size = land ? 128 : 128;
      k.put(x, y, s, 0, 1, () => c.film.draw(k, min(c.film.len - 0.7, c.from + lt * c.speed), w / s, h / s));
      const tx = -W / 2 + (land ? 90 : 60), ty = land ? -10 : -H / 2 + 150;
      k.rise(c.say[0], tx, ty, size, c.ink, at(lt, 0.3, 0.9, lin)); k.rise(c.say[1], tx, ty + size * 0.96, size, c.ink, at(lt, 0.5, 1, lin));
    };
    const lt = t - CH[i].t0, e = i ? at(lt, 0, 0.7, io) : 1;
    if (e < 1) k.put(0, -H * 0.1 * e, 1, 0, 1, () => shot(CH[i - 1], CH[i - 1].d + lt));
    flood(k, W, H, e, () => shot(CH[i], lt));
  },
};

export const FILMS = { video, marketing, design, ads, web, social, process, brand };
// one frame of a film on a canvas
export const frame = (g, film, t, w, h) => {
  const s = min(w, h) / 1000; g.setTransform(s, 0, 0, s, w / 2, h / 2); g.globalAlpha = 1;
  const k = kit(g); if (!film.own) paint(k, film.bg, w / s, h / s);
  film.draw(k, t, w / s, h / s);
};
export const ready = (film) => Promise.all([...film.pics.map(load), document.fonts?.load("800 expanded 60px Archivo"), document.fonts?.load('600 30px "Instrument Sans"')]).catch(() => {});

/* ---------------------------------------------------------------- players */
const ICON = { pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>', play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>' };
const players = new Set();
let raf = 0, last = 0;
class Player {
  constructor(box) {
    this.box = box; this.film = FILMS[box.dataset.motion]; this.t = 0; this.off = reduce; this.seen = false; this.ok = false; this.q = 1; this.slow = 0;
    const c = this.c = document.createElement("canvas"); c.setAttribute("role", "img"); c.setAttribute("aria-label", this.film.label);
    this.g = c.getContext("2d"); if (!this.g) return;
    box.append(c);
    this.link = box.closest("a");
    if (this.link) {
      this.off = true;
      const on = () => { if (!touch && !reduce) { this.t = 0; this.off = false; wake(); } }, no = () => { if (!touch) { this.off = true; this.t = this.film.still; this.paint(); } };
      this.link.addEventListener("pointerenter", on); this.link.addEventListener("pointerleave", no); this.link.addEventListener("focus", on); this.link.addEventListener("blur", no);
      if (touch && !reduce) { this.off = false; this.once = true; }
    }
    this.btn = document.createElement("button"); this.btn.type = "button"; this.btn.className = "motion__btn"; this.btn.addEventListener("click", () => { this.off = !this.off; this.sync(); wake(); }); if (!this.link) box.append(this.btn);
    if (this.film.bar) this.addBar();
    this.sync();
    // process page: main.js writes the step that is being read into data-step
    if (this.film.step) { const read = () => { if (box.dataset.step) this.go(+box.dataset.step); }; new MutationObserver(read).observe(box, { attributeFilter: ["data-step"] }); read(); }
    new ResizeObserver(() => { this.fit(); this.paint(); }).observe(box);
    new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; if (this.seen) { this.start(); wake(); } }, { rootMargin: "40% 0px", threshold: 0 }).observe(box);
    players.add(this);
  }
  addBar() {
    const b = this.bar = document.createElement("input"); b.type = "range"; b.min = 0; b.max = this.film.len; b.step = 0.1; b.value = 0; b.className = "motion__bar"; b.setAttribute("aria-label", "Film position");
    b.addEventListener("input", () => { this.t = +b.value; this.held = performance.now(); this.fresh = false; this.paint(); }); this.box.append(b);
  }
  sync() { this.btn.innerHTML = this.off ? ICON.play : ICON.pause; this.btn.setAttribute("aria-label", this.off ? "Play animation" : "Pause animation"); }
  async start() { if (this.begun) return; this.begun = true; await ready(this.film); this.ok = true; // until it is its turn to play, a film shows a finished picture
    if (reduce || !this.film.step) { this.t = this.film.still; this.fresh = !reduce; } this.fit(); this.paint(); this.box.classList.add("is-on"); wake(); }
  fit() { const r = this.box, d = min(devicePixelRatio || 1, touch ? 2 : 2) * this.q, w = round(r.clientWidth * d), h = round(r.clientHeight * d); if (w && h && (w !== this.c.width || h !== this.c.height)) { this.c.width = w; this.c.height = h; } }
  paint() { if (this.ok && this.c.width) frame(this.g, this.film, this.t, this.c.width, this.c.height); if (this.bar) { this.bar.value = this.t; this.bar.style.setProperty("--p", `${(this.t / this.film.len) * 100}%`); } }
  // how far from the middle of the screen (null: not on screen)
  far() {
    const r = this.box.getBoundingClientRect(), vh = innerHeight, over = this.box.closest(".svc")?.nextElementSibling;
    if (over && over.getBoundingClientRect().top < r.top + r.height * 0.3) return null; // the next card lies over it
    if (r.bottom < vh * 0.12 || r.top > vh * 0.88 || !r.width) return null;
    return abs((r.top + r.bottom) / 2 - vh / 2);
  }
  tick(dt) {
    if (performance.now() - (this.held || 0) < 400) return;
    const f = this.film;
    if (this.fresh) { this.fresh = false; this.t = 0; }
    if (this.step !== undefined) { const end = this.step * 4 + 3.95; if (this.t >= end) return; this.t = min(end, this.t + dt); } // process: wait at the end of the step
    else if (this.once && this.t + dt >= f.still) { this.t = f.still; this.off = true; }
    else { this.t = (this.t + dt) % f.len; if (f.step) { const i = floor(this.t / f.step); if (i !== this.last) { this.last = i; this.box.dispatchEvent(new CustomEvent("filmstep", { detail: i, bubbles: true })); } } }
    // a device that cannot keep up gets fewer pixels
    if (dt > 0.034) { if (++this.slow > 30 && this.q > 0.55) { this.q *= 0.8; this.slow = 0; this.fit(); } } else this.slow = max(0, this.slow - 1);
    this.paint();
  }
  // process page: go to a step
  go(i) { if (this.step === i) return; const first = this.step === undefined; this.step = i; this.t = i * 4 + (first ? 0.7 : 0); if (this.off) { this.t += 3.5; this.paint(); } wake(); }
}
const loop = (now) => {
  raf = 0; const dt = min(0.1, (now - last) / 1000); last = now;
  const on = [...players].filter((p) => p.seen && p.ok && !p.off).map((p) => [p.far(), p]).filter(([d]) => d !== null).sort((a, b) => a[0] - b[0]).slice(0, touch ? 1 : 2);
  on.forEach(([, p]) => p.tick(dt));
  if ([...players].some((p) => p.seen && !p.off)) raf = requestAnimationFrame(loop);
};
const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
document.addEventListener("visibilitychange", () => { if (!document.hidden) last = performance.now(); });

document.querySelectorAll("[data-motion]").forEach((box) => { if (FILMS[box.dataset.motion]) box.film = new Player(box); });

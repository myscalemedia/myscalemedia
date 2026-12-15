/* ==========================================================================
   MY SCALE MEDIA: motion.js
   The films on the site: 3D scenes drawn live in the browser (stage3d.js), no video files.

   <div class="motion" data-motion="video"><noscript><img …></noscript></div>   puts a film in that box:
     video, marketing, design, ads, web, social   how each service is made (3D version of its icon)
     process   six steps (process.html); follows the scroll on big screens
     brand     the "who we are" film (about.html), with a bar to jump around in

   At most two films play at once (one on phones), the ones nearest the middle of the screen.
   They start and stop softly, follow the mouse a little, and have a pause button. With
   reduced motion they wait, paused on a finished picture. A browser without WebGL2 shows
   the still picture from <noscript> (or data-still) instead.
   ========================================================================== */
import { stage, INFO } from "./stage3d.js?v=a6337a09a0";

const { min, max, abs, floor, round, exp } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const E = (t, a, b) => { const x = clamp((t - a) / (b - a)); return x * x * x * (x * (6 * x - 15) + 10); };
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const touch = matchMedia("(hover: none) and (pointer: coarse)").matches;

const LABEL = {
  video: "3D animation: clips fly onto a glass timeline, the edit plays and gets its color, then comes in every format.",
  marketing: "3D animation: a search starts, bars grow, and search, ads, email and website circle around them.",
  design: "3D animation: client designs, color swatches and a pen that draws a curve.",
  ads: "3D animation: three ads are compared, an arrow hits the target and the best ad comes forward.",
  web: "3D animation: the layers of a page come together as a finished website on screen and phone.",
  social: "3D animation: a month of posts lands on a glass calendar, one post comes forward and gets likes and replies.",
  process: "3D animation of the six steps: call, proposal, brand assets, production, review and launch.",
  brand: "Short film about My Scale Media: you bring the idea; we edit it, design it, build it, post it and scale it. One team, every craft.",
};

/* ---------------------------------------------------------------- brand film: shots of the scenes, with words */
const SHOTS = [
  { d: 5, scene: "team", from: 0.4, speed: 0.85, say: ["You bring", "the idea."], mid: true, ink: "#fff" },
  { d: 7, scene: "video", from: 5, speed: 1.05, say: ["We", "edit it."], ink: "#fff" },
  { d: 7, scene: "design", from: 1.8, speed: 1.1, say: ["We", "design it."], ink: "#241503" },
  { d: 7, scene: "web", from: 2.6, speed: 1.3, say: ["We", "build it."], ink: "#0d1716" },
  { d: 7, scene: "social", from: 4.4, speed: 1.15, say: ["We", "post it."], ink: "#2b1002" },
  { d: 7, scene: "marketing", from: 3, speed: 1.2, say: ["We", "scale it."], ink: "#fff", up: { cy: -0.21, zoom: 0.78, Y: 5 } },
  { d: 8.5, scene: "team", from: 5.4, speed: 0.95, say: ["One team.", "Every craft."], ink: "#fff", at: { cx: 0.515, zoom: 0.76, X: 5.4 } },
];
SHOTS.reduce((a, c) => (c.t0 = a, a + c.d), 0);
// words that rise letter by letter out of a hidden line
const rise = (g, s, x, y, size, ink, t, mid) => {
  g.font = `800 expanded ${size}px Archivo, system-ui, sans-serif`; if ("letterSpacing" in g) g.letterSpacing = `${-size * 0.045}px`;
  g.textBaseline = "alphabetic"; g.textAlign = "left"; g.fillStyle = ink; const w = g.measureText(s).width, x0 = mid ? x - w / 2 : x;
  g.save(); g.beginPath(); g.rect(x0 - size, y - size * 0.95, w + size * 2, size * 1.22); g.clip();
  for (let i = 0; i < s.length; i++) { const e = E(t, i * 0.07, 1.1 + i * 0.07); if (e > 0) g.fillText(s[i], x0 + g.measureText(s.slice(0, i + 1)).width - g.measureText(s[i]).width, y + (1 - e) * size * 1.2); }
  g.restore();
};
const brand = (g, st, t, w, h, v) => {
  const wide = w > h, u = min(w / (wide ? 1778 : 1000), h / (wide ? 1000 : 1250)), i = max(0, SHOTS.findLastIndex((c) => t >= c.t0)), lt = t - SHOTS[i].t0, cut = i ? E(lt, 0, 1.7) : 1;
  const shot = (c, s) => {
    const o = c.mid ? { zoom: wide ? 0.95 : 0.8 } : wide ? c.at || { cx: 0.36, zoom: 0.9, X: 5.4 } : c.up || { cy: -0.17, zoom: 0.84, Y: 5 };
    st.draw(c.scene, c.from + s * c.speed, w, h, { ...v, ...o }); g.drawImage(st.canvas, 0, 0, w, h, 0, 0, w, h);
    const size = (wide ? 138 : 124) * u, x = c.mid ? w / 2 : (wide ? 92 : 60) * u, y = c.mid ? h / 2 - size * 0.12 : wide ? h / 2 - size * 0.1 : 165 * u;
    rise(g, c.say[0], x, y, size, c.ink, s - 0.8, c.mid); rise(g, c.say[1], x, y + size * 0.98, size, c.ink, s - 1.15, c.mid);
  };
  if (cut < 1) shot(SHOTS[i - 1], SHOTS[i - 1].d + lt);
  // the next shot comes in behind a moving slab of glass
  const b = w * (wide ? 0.11 : 0.18), x = mix(w + b, -b, cut);
  g.save(); if (cut < 1) { g.beginPath(); g.rect(x, 0, w - x + 1, h); g.clip(); } shot(SHOTS[i], lt); g.restore();
  if (cut < 1) {
    const s0 = clamp(x - b * 0.15, 0, w - 2), s1 = clamp(x + b * 1.25, 2, w); g.save(); g.beginPath(); g.rect(x - b / 2, 0, b, h); g.clip(); g.drawImage(st.canvas, s0, h * 0.04, s1 - s0, h * 0.92, x - b / 2, 0, b, h);
    const f = g.createLinearGradient(x - b / 2, 0, x + b / 2, 0); [[0, 0.75], [0.04, 0.16], [0.4, 0.05], [0.75, 0.2], [0.96, 0.1], [1, 0.6]].forEach(([p, a]) => f.addColorStop(p, `rgba(255,255,255,${a})`)); g.fillStyle = f; g.fillRect(x - b / 2, 0, b, h); g.restore();
  }
};

export const FILMS = Object.fromEntries(Object.entries(INFO).map(([k, f]) => [k, { ...f, scenes: [k] }]));
FILMS.brand = { len: SHOTS.reduce((a, c) => a + c.d, 0), still: 45, bar: true, scenes: [...new Set(SHOTS.map((c) => c.scene))] };
for (const k in FILMS) FILMS[k].label = LABEL[k];
// the six service films play a little faster than real time (owner's wish, 2026-12-15); process and brand keep their pace
for (const k of ["video", "marketing", "design", "ads", "web", "social"]) FILMS[k].rate = 1.3;
// one frame of a film on a canvas
export const frame = (g, name, t, w, h, v = {}) => {
  const st = stage(); if (!st) return; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  if (name === "brand") brand(g, st, t, w, h, v); else if (st.draw(name, t, w, h, v)) g.drawImage(st.canvas, 0, 0, w, h, 0, 0, w, h);
};
export const ready = (name) => Promise.all(FILMS[name].scenes.map((s) => stage()?.ready(s)));

/* ---------------------------------------------------------------- players */
const ICON = { pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>', play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>' };
const players = new Set(), mouse = { x: innerWidth / 2, y: innerHeight / 2 };
if (!touch) addEventListener("pointermove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
let last = 0, raf = 0;

class Player {
  constructor(box) {
    this.box = box; this.name = box.dataset.motion; this.film = FILMS[this.name]; this.t = 0; this.v = 0; this.clock = 0; this.off = reduce; this.seen = false; this.ok = false; this.q = 1; this.slow = 0; this.px = this.py = 0;
    const c = this.c = document.createElement("canvas"); c.setAttribute("role", "img"); c.setAttribute("aria-label", this.film.label);
    this.g = c.getContext("2d", { alpha: false }); if (!this.g) return;
    box.append(c);
    this.link = box.closest("a");
    if (this.link) { // inside a link (services list): plays while the mouse is on it
      this.off = true;
      const on = () => { if (!touch && !reduce) { this.off = false; wake(); } }, no = () => { if (!touch) this.off = true; };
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
  async start() {
    if (this.begun) return; this.begun = true;
    if (!stage()) return this.still();
    await ready(this.name); this.ok = true;
    if (reduce || this.link) this.t = this.film.still; // these wait on a finished picture
    this.fit(); this.paint(); this.box.classList.add("is-on"); wake();
  }
  still() { // no WebGL2: the picture instead of the film
    const n = this.box.querySelector("noscript"); this.box.querySelectorAll("canvas, button, input").forEach((e) => e.remove());
    if (n) this.box.insertAdjacentHTML("afterbegin", n.textContent); else if (this.box.dataset.still) this.box.insertAdjacentHTML("afterbegin", `<img src="${this.box.dataset.still}" alt="">`);
    players.delete(this);
  }
  fit() {
    const r = this.box, w = r.clientWidth, h = r.clientHeight, d = min(devicePixelRatio || 1, 2, Math.sqrt((touch ? 9e5 : 17e5) / (w * h || 1))) * this.q, W = round(w * d), H = round(h * d);
    if (W && H && (W !== this.c.width || H !== this.c.height)) { this.c.width = W; this.c.height = H; }
  }
  paint() {
    if (this.ok && this.c.width) frame(this.g, this.name, this.t, this.c.width, this.c.height, { px: this.px, py: this.py, clock: this.name === "process" ? this.clock : undefined });
    if (this.bar) { this.bar.value = this.t; this.bar.style.setProperty("--p", `${(this.t / this.film.len) * 100}%`); }
  }
  // how far from the middle of the screen (null: not on screen)
  far() {
    const r = this.r = this.box.getBoundingClientRect(), vh = innerHeight, over = this.box.closest(".svc")?.nextElementSibling;
    if (over && over.getBoundingClientRect().top < r.top + r.height * 0.3) return null; // the next card lies over it
    if (r.bottom < vh * 0.12 || r.top > vh * 0.88 || !r.width) return null;
    return abs((r.top + r.bottom) / 2 - vh / 2);
  }
  tick(dt) {
    if (performance.now() - (this.held || 0) < 400) return;
    const f = this.film, k = 1 - exp(-dt * 2.2), r = this.r;
    this.v += ((this.off ? 0 : 1) - this.v) * (1 - exp(-dt * 2.8)); if (this.off && this.v < 0.01) this.v = 0; // softly on and off
    this.px += (clamp((mouse.x - r.left - r.width / 2) / (innerWidth / 2), -1, 1) - this.px) * k; this.py += (clamp((mouse.y - r.top - r.height / 2) / (innerHeight / 2), -1, 1) - this.py) * k;
    const s = dt * this.v * (f.rate || 1); this.clock += s;
    if (this.step !== undefined) this.t = min(this.step * f.step + f.step - 0.02, this.t + s); // process: wait at the end of the step
    else if (this.once && this.t + s >= f.len + f.still) this.off = true;
    else { this.t += s; if (!this.once) this.t %= f.len; if (f.step) { const i = floor(this.t / f.step); if (i !== this.last) { this.last = i; this.box.dispatchEvent(new CustomEvent("filmstep", { detail: i, bubbles: true })); } } }
    // a device that cannot keep up gets fewer pixels
    if (dt > 0.03) { if (++this.slow > 24 && this.q > 0.5) { this.q *= 0.8; this.slow = 0; this.fit(); } } else this.slow = max(0, this.slow - 1);
    this.paint();
  }
  // process page: go to a step
  go(i) { if (this.step === i) return; const first = this.step === undefined; this.step = i; this.t = i * this.film.step + (first ? 1.6 : 0); if (this.off) { this.t = (i + 1) * this.film.step - 0.02; this.paint(); } wake(); }
}
const loop = (now) => {
  raf = 0; const dt = min(0.1, (now - last) / 1000); last = now;
  const on = [...players].filter((p) => p.seen && p.ok && (!p.off || p.v > 0)).map((p) => [p.far(), p]).filter(([d]) => d !== null).sort((a, b) => a[0] - b[0]).slice(0, touch ? 1 : 2);
  on.forEach(([, p]) => p.tick(dt));
  if ([...players].some((p) => p.seen && (!p.off || p.v > 0))) raf = requestAnimationFrame(loop);
};
const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
document.addEventListener("visibilitychange", () => { if (!document.hidden) last = performance.now(); });

document.querySelectorAll("[data-motion]").forEach((box) => { if (FILMS[box.dataset.motion]) box.film = new Player(box); });

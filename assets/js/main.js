/* ==========================================================================
   MY SCALE MEDIA — main.js
   Shared interactions for every page. No build step: loaded as an ES module.
   The 3D ribbon lives in ribbon.js, which only the pages that show it load.
   ========================================================================== */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(pointer: fine)").matches;
// Phones and tablets (iPhone, iPad, Android): no hover, a finger for a pointer. Safari on an iPhone has far less
// GPU power and memory than a laptop, so a few costly extras are skipped there (search "touch" below, and the
// "touch devices" block at the end of style.css). Desktop keeps every effect.
const touch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
const conn = navigator.connection;
const slowNet = !!conn && (conn.saveData || /(^|-)2g|3g/.test(conn.effectiveType || ""));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const root = document.documentElement;
root.classList.remove("no-js");

/* ---------------------------------------------------------------- scroll + resize work, once per frame
   Every scroll effect runs from one listener, at most once per screen refresh, instead of each effect reacting
   to every scroll event on its own. Width-only work (measuring the nav, the carousels) ignores the resize events
   an iPhone sends while its address bar shrinks and grows during scrolling (only the height changes then). */
const scrollJobs = [];
let scrollQueued = false;
const runScrollJobs = () => { scrollQueued = false; scrollJobs.forEach((job) => job()); };
const queueScroll = () => { if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(runScrollJobs); } };
const onScroll = (job) => scrollJobs.push(job);
window.addEventListener("scroll", queueScroll, { passive: true });
window.addEventListener("resize", queueScroll);
const widthJobs = [];
let lastWidth = window.innerWidth, widthQueued = 0;
const onWidthChange = (job) => widthJobs.push(job);
window.addEventListener("resize", () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  cancelAnimationFrame(widthQueued);
  widthQueued = requestAnimationFrame(() => widthJobs.forEach((job) => job()));
});
// near(el): its .on is true while el is within `margin` of the screen, so effects far off screen skip their work.
// onEnter runs each time it comes near, to catch up on scrolling that happened while it was skipped.
const near = (el, onEnter, margin = "100% 0px") => {
  const state = { on: true };
  new IntersectionObserver(([e]) => { state.on = e.isIntersecting; if (state.on) onEnter?.(); }, { rootMargin: margin }).observe(el);
  return state;
};

/* ---------------------------------------------------------------- theme */
const themeBtns = $$("[data-theme-toggle]");
const syncTheme = () => {
  const dark = root.dataset.theme === "dark";
  themeBtns.forEach((b) => { b.setAttribute("aria-pressed", String(dark)); b.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme"); });
};
themeBtns.forEach((b) => b.addEventListener("click", () => {
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  try { localStorage.setItem("msm-theme", next); } catch {}
  syncTheme();
}));
syncTheme();
$$("[data-year]").forEach((el) => (el.textContent = String(new Date().getFullYear())));

/* ---------------------------------------------------------------- opening (home, once per visit)
   CSS plays it (the 3D logo rises, the name comes in, the screen lifts); here the visitor can skip it, the hero
   hears when the screen starts to lift ("introend"), and the opening is taken away at the end. */
const intro = $(".intro");
if (intro && root.classList.contains("intro-on")) {
  let over = false, shown = false;
  const end = () => { if (over) return; over = true; root.classList.remove("intro-on"); intro.remove(); };
  const reveal = () => { if (!shown) { root.classList.add("intro-up"); window.dispatchEvent(new Event("introend")); } shown = true; };
  const skip = () => { if (shown) return; intro.classList.add("is-off"); reveal(); setTimeout(end, 850); };
  ["pointerdown", "wheel", "touchmove", "keydown"].forEach((e) => window.addEventListener(e, skip, { once: true, passive: true }));
  intro.addEventListener("animationstart", (e) => { if (e.target === intro && e.animationName === "intro-lift") reveal(); });
  intro.addEventListener("animationend", (e) => { if (e.target === intro && e.animationName === "intro-lift") end(); });
  setTimeout(reveal, 6500); setTimeout(end, 8000); // in case an animation never runs
} else intro?.remove();
const introOn = () => root.classList.contains("intro-on") && !root.classList.contains("intro-up"); // the opening still covers the page

/* ---------------------------------------------------------------- smooth scroll */
let lenis = null;
function initLenis() {
  // Phones and tablets keep the browser's own scrolling: Lenis leaves finger scrolling alone anyway, but it would
  // still run a loop on every frame for as long as the page is open.
  if (reduceMotion || touch || typeof window.Lenis !== "function") return;
  lenis = new window.Lenis({ duration: 1.35, easing: (t) => 1 - Math.pow(1 - t, 3.6) });
  const raf = (time) => { lenis.raf(time); requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
}
if (document.readyState === "complete") initLenis(); else window.addEventListener("load", initLenis);
window.msm = { get lenis() { return lenis; } }; // handy for debugging in the console
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || a.getAttribute("href").length < 2) return;
  const el = document.querySelector(a.getAttribute("href"));
  if (!el) return;
  e.preventDefault();
  // Sections can ask for more or less room above them with CSS scroll-margin-top.
  // (Lenis gets a number: given the element it would add scroll-margin-top a second time.)
  const top = el.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(el).scrollMarginTop) || 90);
  if (lenis) lenis.scrollTo(top);
  else window.scrollTo({ top, behavior: reduceMotion ? "auto" : "smooth" });
});

/* ---------------------------------------------------------------- nav: wide at the top, compact centered pill once scrolled; mobile menu */
const nav = $(".nav");
const NAV_COMPACT_AT = 80; // px scrolled before the bar turns into the pill
const setNavCompact = () => nav?.classList.toggle("is-compact", window.scrollY > NAV_COMPACT_AT && !document.body.classList.contains("menu-open"));
// The pill's width is its content's width. CSS cannot animate to "fit-content", so measure an invisible copy of the
// bar in its compact state and hand the number to CSS (--nav-cw). The brand name's own width goes in --word-w so it
// folds away smoothly.
const measureNav = () => {
  if (!nav) return;
  const copy = nav.cloneNode(true);
  copy.classList.add("is-compact", "nav--measure");
  copy.setAttribute("aria-hidden", "true");
  copy.style.viewTransitionName = "none";
  document.body.appendChild(copy);
  nav.style.setProperty("--nav-cw", Math.ceil(copy.getBoundingClientRect().width) + "px");
  copy.remove();
  const word = $(".brand__word", nav);
  if (word) nav.style.setProperty("--word-w", word.scrollWidth + "px");
};
measureNav();
setNavCompact();
document.fonts?.ready.then(measureNav);
onWidthChange(measureNav);
onScroll(setNavCompact);
const menuBtn = $("[data-menu]");
const setMenu = (open) => {
  document.body.classList.toggle("menu-open", open);
  setNavCompact();
  menuBtn?.setAttribute("aria-expanded", String(open));
  const mm = $(".mmenu"); mm?.setAttribute("aria-hidden", String(!open)); mm?.toggleAttribute("inert", !open); // closed menu: links not focusable
  if (lenis) open ? lenis.stop() : lenis.start();
};
menuBtn?.addEventListener("click", () => setMenu(!document.body.classList.contains("menu-open")));
$$(".mmenu a").forEach((a) => a.addEventListener("click", () => setMenu(false)));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { setMenu(false); closeLightbox(); } });

/* ---------------------------------------------------------------- reveals */
$$("[data-words]").forEach((el) => {
  const walk = (node, state) => {
    [...node.childNodes].forEach((c) => {
      if (c.nodeType === 3) {
        const frag = document.createDocumentFragment();
        c.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
          const s = document.createElement("span");
          s.className = "w"; s.style.setProperty("--i", state.i++); s.textContent = part;
          frag.appendChild(s);
        });
        c.replaceWith(frag);
      } else if (c.nodeType === 1 && !c.classList.contains("w")) {
        if (c.matches(".sr-only")) return; // hidden words for search engines / screen readers: not animated
        if (c.matches("mark, .scramble, em, .serif")) { c.classList.add("w"); c.style.setProperty("--i", state.i++); }
        else walk(c, state);
      }
    });
  };
  walk(el, { i: 0 });
  el.classList.add("words");
});
// What is on screen when the page opens reveals a little sooner ("quick"); the slower reveal stays for scrolling.
const revealStart = performance.now();
const io = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (!e.isIntersecting) return;
    if (performance.now() - revealStart < 1200) e.target.classList.add("quick");
    e.target.classList.add("in"); io.unobserve(e.target);
  });
}, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
$$(".rv, .words").forEach((el) => io.observe(el));
// card icons draw themselves as their card comes in
if (!reduceMotion) $$(".rv .card__icon svg").forEach((svg) => { if (![...svg.children].every((c) => c.getAttribute("fill") !== "currentColor")) return; [...svg.children].forEach((c) => c.setAttribute("pathLength", "1")); svg.setAttribute("data-draw", ""); });
// "how it works" steps: the line above them follows the scroll and each step lights up as it passes
$$(".steps").forEach((row) => {
  if (reduceMotion) return;
  const steps = $$(".step", row);
  const update = () => {
    const k = clamp((window.innerHeight * 0.92 - row.getBoundingClientRect().top) / (window.innerHeight * 0.5), 0, 1);
    row.style.setProperty("--k", k.toFixed(3));
    steps.forEach((s, i) => s.classList.toggle("is-wait", k < (i + 0.4) / steps.length));
  };
  const vis = near(row, update);
  onScroll(() => vis.on && update());
  update();
});

/* lazy posters: reel and film rows (and the home feed) load their posters as they come near the screen
   (videos load on play) */
const rowPosterIO = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (!e.isIntersecting) return;
  $$("video[data-poster]", e.target).forEach((v) => { if (!v.getAttribute("poster")) v.setAttribute("poster", v.dataset.poster); delete v.dataset.poster; });
  rowPosterIO.unobserve(e.target);
}), { rootMargin: "600px 0px" });
$$("[data-reel-row], [data-lazy-posters]").forEach((row) => rowPosterIO.observe(row));

/* count-up numbers */
const countIO = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (!e.isIntersecting) return;
    countIO.unobserve(e.target);
    const el = e.target, end = parseFloat(el.dataset.count), dec = (el.dataset.count.split(".")[1] || "").length;
    const pre = el.dataset.pre || "", suf = el.dataset.suf || "";
    if (reduceMotion) { el.textContent = pre + end.toFixed(dec) + suf; return; }
    const t0 = performance.now(), dur = 2800;
    const tick = (t) => {
      const k = clamp((t - t0) / dur, 0, 1), v = end * (1 - Math.pow(1 - k, 3));
      el.textContent = pre + v.toFixed(dec) + suf;
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}, { threshold: 0.5 });
$$("[data-count]").forEach((el) => countIO.observe(el));

/* (hero highlight: plain teal box, no letter-scramble on hover; removed at the owner's request) */

/* ---------------------------------------------------------------- manifesto: words sharpen on scroll */
const manifesto = $("[data-manifesto]");
if (manifesto) {
  const words = [];
  const walk = (node) => {
    [...node.childNodes].forEach((c) => {
      if (c.nodeType === 3) {
        const frag = document.createDocumentFragment();
        c.textContent.split(/(\s+)/).forEach((p) => {
          if (!p) return;
          if (/^\s+$/.test(p)) return frag.appendChild(document.createTextNode(p));
          const s = document.createElement("span"); s.className = "mw"; s.textContent = p; words.push(s); frag.appendChild(s);
        });
        c.replaceWith(frag);
      } else if (c.nodeType === 1) {
        if (c.tagName === "MARK") { c.classList.add("mw"); words.push(c); } else walk(c);
      }
    });
  };
  walk(manifesto);
  let lit = -1;
  const update = () => {
    const r = manifesto.getBoundingClientRect(), vh = window.innerHeight;
    const k = clamp((vh * 0.85 - r.top) / (r.height + vh * 0.25), 0, 1);
    const n = Math.round(k * words.length * 1.05);
    if (n === lit) return; // same words lit as last frame: nothing to change
    lit = n;
    words.forEach((w, i) => w.classList.toggle("on", i < n));
  };
  if (reduceMotion) words.forEach((w) => w.classList.add("on"));
  else { const vis = near(manifesto, update); onScroll(() => vis.on && update()); update(); }
}

/* ---------------------------------------------------------------- stacked service cards */
const svcCards = $$(".svc");
if (svcCards.length && !reduceMotion) {
  // Each card's sticky top only changes with the layout, so it is measured once (and again if the width changes),
  // not on every frame. All positions are read first, then all styles written, so no card forces a re-layout.
  let tops = [];
  const measure = () => { tops = svcCards.map((card) => parseFloat(getComputedStyle(card).top) || 0); };
  const update = () => {
    const ih = window.innerHeight;
    const ks = svcCards.map((card, i) => {
      const next = svcCards[i + 1];
      return next ? clamp(1 - (next.getBoundingClientRect().top - tops[i]) / (ih * 0.9), 0, 1) : -1;
    });
    ks.forEach((k, i) => {
      if (k < 0) return;
      // the covered card leans back into the stack
      svcCards[i].style.transform = `perspective(1400px) rotateX(${(-k * 9).toFixed(2)}deg) scale(${1 - k * 0.06})`;
      // (phones: the card behind only shrinks; dimming it with a filter on every frame costs more than it shows)
      if (!touch) svcCards[i].style.filter = `brightness(${1 - k * 0.12})`;
    });
  };
  measure();
  onWidthChange(measure);
  const vis = near(svcCards[0].parentElement, update);
  onScroll(() => vis.on && update());
  update();
}

/* ---------------------------------------------------------------- home phone: reels moved by page scroll
   The section stays pinned while you scroll the page, and the videos inside the phone move up one after
   another in step with the scroll (each one holds for a moment, then slides up as the next comes in),
   with a slight scale and fade. The active video plays muted and loops; a tap pauses or resumes it and
   the speaker button turns sound on. The category, title, heading word, Stories bars, counter and the
   Likes / Views cards follow the active video. The phone rises in and the cards float in as before. */
const viral = $("[data-viral]");
if (viral) {
  const data = JSON.parse($("#viral-data").textContent);
  const track = $("[data-home-track]", viral);
  const slides = $$("[data-home-slide]", viral);
  const vids = slides.map((sl) => $("video", sl));
  const n = slides.length;
  let rise = 1;
  const phone = $(".phone", viral), floats = $$(".float", viral);
  const swaps = $$(".viral__swap span", viral), swapWrap = $(".viral__swap", viral);
  const bars = $$(".reel__top b", viral);
  const catEl = $("[data-home-cat]", viral), titleEl = $("[data-home-title]", viral), likesShort = $("[data-home-likes]", viral);
  const likes = $("[data-likes]", viral), views = $("[data-views]", viral);
  const countEl = $("[data-viral-count]", viral), progEl = $(".viral__bar", viral), soundBtn = $("[data-home-sound]", viral);
  const pad = (i) => String(i).padStart(2, "0");
  let current = -1, inView = false, soundOn = false, userPaused = false;

  // Heading word: the swap box takes the width of the word on show.
  const fitSwap = () => { if (current >= 0 && swaps[current]) swapWrap.style.width = Math.ceil(swaps[current].getBoundingClientRect().width) + "px"; };
  document.fonts?.ready.then(fitSwap);
  onWidthChange(fitSwap);

  // Stat cards count to the active video's numbers (room is reserved for the largest, so nothing jumps).
  // Each card holds the full number (big screens) and a short one like 1.2M (phones); CSS shows one of them.
  const shown = { likes: 0, views: 0 };
  const compact = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1).replace(/\.0$/, "")}M` : v >= 1e5 ? `${Math.round(v / 1e3)}k` : v >= 1e3 ? `${(v / 1e3).toFixed(1).replace(/\.0$/, "")}k` : String(v));
  const setNum = (el, v) => {
    const full = $(".n-full", el), short = $(".n-short", el);
    if (!full || !short) { el.textContent = v.toLocaleString("en-US"); return; }
    full.textContent = v.toLocaleString("en-US");
    short.textContent = compact(v);
  };
  const animateNum = (el, key, to) => {
    const from = shown[key], t0 = performance.now();
    shown[key] = to;
    const tick = (t) => {
      const k = clamp((t - t0) / 1600, 0, 1), v = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
      setNum(el, v);
      if (k < 1 && shown[key] === to) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const reserve = () => [[likes, "likes"], [views, "views"]].forEach(([el, key]) => {
    if (!el) return;
    const probe = el.cloneNode(true);
    probe.style.cssText = "position:absolute;visibility:hidden;min-width:0;white-space:nowrap";
    setNum(probe, Math.max(...data.map((d) => d[key] || 0)));
    el.parentElement.appendChild(probe);
    el.style.minWidth = Math.ceil(probe.offsetWidth) + 2 + "px";
    probe.remove();
  });
  reserve();
  document.fonts?.ready.then(reserve);
  onWidthChange(reserve);

  const syncSound = () => {
    if (!soundBtn) return;
    soundBtn.classList.toggle("is-on", soundOn);
    soundBtn.setAttribute("aria-pressed", String(soundOn));
    soundBtn.setAttribute("aria-label", soundOn ? "Turn sound off" : "Turn sound on");
  };
  // Only the active video plays (muted unless sound is on), and only while the phone is on screen.
  const play = () => {
    vids.forEach((v, i) => { if (v && i !== current && !v.paused) v.pause(); });
    const v = vids[current];
    if (!v) return;
    if (!inView || userPaused || (reduceMotion && !v.dataset.started)) { v.pause(); return; }
    v.muted = !soundOn;
    v.play().catch(() => { // sound blocked: play muted instead
      if (!v.muted) { soundOn = false; syncSound(); v.muted = true; v.play().catch(() => {}); }
    });
    const next = vids[current + 1];
    if (next && next.preload === "none") next.preload = "metadata"; // warm up the next one
  };

  const setActive = (i) => {
    if (i === current) return;
    const prev = current;
    current = i;
    userPaused = false;
    slides.forEach((sl, j) => { sl.classList.toggle("on", j === i); sl.setAttribute("aria-hidden", String(j !== i)); });
    swaps.forEach((sw, j) => { sw.classList.toggle("on", j === i); sw.classList.toggle("out", j === prev); });
    fitSwap();
    const d = data[i] || {};
    if (catEl) catEl.textContent = d.category || "";
    if (titleEl) titleEl.textContent = d.title || "";
    if (likesShort) likesShort.textContent = d.likesShort || "";
    if (likes) animateNum(likes, "likes", d.likes || 0);
    if (views) animateNum(views, "views", d.views || 0);
    if (countEl) countEl.textContent = `${pad(i + 1)} / ${pad(n)}`;
    // Posters load just ahead of their turn (only the first two are in the page from the start).
    for (let j = i - 1; j <= i + 2; j++) { const v = vids[j]; if (v && v.dataset.poster && !v.getAttribute("poster")) v.setAttribute("poster", v.dataset.poster); }
    play();
  };

  // Each video's place in the screen: 0 = on screen, 1 = just below, -1 = just above.
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const place = (pos) => slides.forEach((sl, j) => {
    const d = j - pos, a = Math.min(1, Math.abs(d));
    sl.style.transform = `translate3d(0, ${(d * 100).toFixed(3)}%, 0) scale(${(1 - a * 0.06).toFixed(4)})`;
    sl.style.opacity = (1 - a * 0.35).toFixed(3);
  });

  if (!reduceMotion) for (let k = 1; k <= 8; k++) {
    const slice = document.createElement("i");
    slice.className = "phone__edge"; slice.style.transform = `translateZ(${-k * 2.5}px)`;
    phone.prepend(slice);
  }
  const update = () => {
    const ih = window.innerHeight, r = viral.getBoundingClientRect();
    const total = Math.max(1, r.height - ih), s = clamp(-r.top, 0, total), p = s / total;
    // Entrance over the first part of a screen of scrolling: phone rises in, glow and cards appear.
    const enter = clamp(s / (ih * 0.6), 0, 1), e = 1 - Math.pow(1 - enter, 3);
    phone.style.setProperty("--py", `${(1 - e) * 55}%`);
    phone.style.setProperty("--ps", (0.84 + e * 0.16).toFixed(3));
    rise = 1 - e;
    viral.style.setProperty("--glow", e.toFixed(2));
    const fl = clamp((s - ih * 0.35) / (ih * 0.45), 0, 1);
    floats.forEach((f, k) => {
      const d = clamp(fl * 1.6 - k * 0.08, 0, 1);
      f.style.setProperty("--fo", d.toFixed(2));
      f.style.setProperty("--fy", `${(1 - d) * 30}px`);
    });
    // Videos: the rest of the scroll is shared equally (the section grows with the number of videos);
    // each one holds for a moment, then slides up as the next one comes in.
    const start = ih * 0.55, span = Math.max(1, total - start - ih * 0.1);
    const u = clamp((s - start) / span, 0, 0.9999) * n;
    const i = Math.floor(u), f = u - i;
    const move = i < n - 1 ? ease(clamp((f - 0.55) / 0.45, 0, 1)) : 0;
    const pos = i + move;
    place(pos);
    // it turns to face you as it arrives, and swings a little each time the next reel comes in
    if (!reduceMotion) {
      phone.style.setProperty("--ry", `${(-42 * rise + 16 * Math.sin(pos * Math.PI)).toFixed(2)}deg`);
      phone.style.setProperty("--rx", `${(16 * rise).toFixed(2)}deg`);
    }
    setActive(clamp(Math.round(pos), 0, n - 1));
    bars.forEach((b, k) => b.style.setProperty("--w", k < i ? "100%" : k === i ? `${(f * 100).toFixed(1)}%` : "0%"));
    progEl?.style.setProperty("--p", `${p * 100}%`);
  };
  // (resizes reach it too: the shared scroll listener also runs on resize, since the pinned height follows the screen)
  const vis = near(viral, update);
  onScroll(() => vis.on && update());

  // Tap / click on the video: pause or resume it. Speaker button: sound on / off.
  track?.addEventListener("click", () => {
    const v = vids[current];
    if (!v) return;
    if (v.paused) { userPaused = false; v.dataset.started = "1"; play(); } else { userPaused = true; v.pause(); }
  });
  soundBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    soundOn = !soundOn;
    syncSound();
    const v = vids[current];
    if (v) { v.muted = !soundOn; if (soundOn && v.paused && !userPaused) play(); }
  });
  vids.forEach((v) => v?.addEventListener("play", () => { v.dataset.started = "1"; }));
  new IntersectionObserver(([en]) => { inView = en.isIntersecting; play(); }, { threshold: 0.35 }).observe(phone);
  // Nothing of the phone loads with the page: the first posters and video come in about half a screen ahead.
  const nearIO = new IntersectionObserver(([en]) => {
    if (!en.isIntersecting) return;
    vids.slice(0, 2).forEach((v) => { if (v && v.dataset.poster && !v.getAttribute("poster")) v.setAttribute("poster", v.dataset.poster); });
    if (vids[0] && vids[0].preload === "none") vids[0].preload = "auto";
    nearIO.disconnect();
  }, { rootMargin: "50% 0px" });
  nearIO.observe(phone);
  document.addEventListener("visibilitychange", () => { if (document.hidden) vids.forEach((v) => v && v.pause()); else play(); });

  syncSound();
  update();
}

/* ---------------------------------------------------------------- "View case" cursor */
const cursor = $(".cursor");
if (cursor && finePointer) {
  let x = 0, y = 0, cx = 0, cy = 0, raf = 0;
  const loop = () => { cx += (x - cx) * 0.2; cy += (y - cy) * 0.2; cursor.style.transform = `translate(${cx}px, ${cy}px)`; raf = requestAnimationFrame(loop); };
  window.addEventListener("pointermove", (e) => { x = e.clientX; y = e.clientY; }, { passive: true });
  $$("[data-cursor]").forEach((el) => {
    el.addEventListener("pointerenter", () => { cursor.textContent = el.dataset.cursor || "View case"; cursor.classList.add("on"); if (!raf) { cx = x; cy = y; loop(); } });
    el.addEventListener("pointerleave", () => cursor.classList.remove("on"));
  });
} else { $$("[data-cursor]").forEach((el) => (el.style.cursor = "pointer")); }

/* ---------------------------------------------------------------- draggable rails (archive wall) */
$$("[data-drag]").forEach((wrap) => {
  const track = wrap.firstElementChild.matches(".wall__hint") ? wrap.children[1] : wrap.firstElementChild;
  let x = 0, v = 0, down = false, startX = 0, startPos = 0, lastX = 0, lastT = 0, raf = 0, moved = false;
  const max = () => Math.max(0, track.scrollWidth - wrap.clientWidth);
  const apply = () => { x = clamp(x, -max(), 0); track.style.transform = `translate3d(${x}px,0,0)`; };
  const glide = () => { v *= 0.94; x += v; apply(); if (Math.abs(v) > 0.3) raf = requestAnimationFrame(glide); };
  wrap.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    down = true; moved = false; startX = lastX = e.clientX; startPos = x; lastT = performance.now(); v = 0;
    cancelAnimationFrame(raf); wrap.classList.add("is-drag");
  });
  window.addEventListener("pointermove", (e) => {
    if (!down) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 5) moved = true;
    x = startPos + dx; apply();
    const t = performance.now(); v = ((e.clientX - lastX) / Math.max(1, t - lastT)) * 16; lastX = e.clientX; lastT = t;
  }, { passive: true });
  window.addEventListener("pointerup", () => { if (!down) return; down = false; wrap.classList.remove("is-drag"); raf = requestAnimationFrame(glide); });
  wrap.addEventListener("click", (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
  wrap.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault(); x -= e.deltaX; apply();
  }, { passive: false });
  wrap.addEventListener("dragstart", (e) => e.preventDefault());
  // drift slowly on scroll for life
  if (!reduceMotion && wrap.hasAttribute("data-drift")) {
    let lastS = window.scrollY;
    const vis = near(wrap, null, "0px");
    onScroll(() => { const d = clamp(window.scrollY - lastS, -60, 60); lastS = window.scrollY; if (vis.on && !down) { x -= d * 0.35; apply(); } });
  }
  onWidthChange(apply);
});

/* ---------------------------------------------------------------- feed: 3D carousel
   An endless ring: after the last post comes the first again, so both sides always have cards. */
const feed = $("[data-feed]");
if (feed) {
  const posts = $$(".post", feed), dots = $$(".dots button"), n = posts.length;
  const vids = posts.map((p) => $("video", p));
  // sound: the card playing with sound (-1 = none). Only the center card can have it, and only after a click.
  let active = Math.floor(posts.length / 2), inView = false, sound = -1;
  const soundOff = () => {
    if (sound < 0) return;
    const v = vids[sound];
    if (v) v.muted = true;
    posts[sound].classList.remove("is-sound");
    sound = -1;
  };
  // Play the videos near the center (silently) while the feed is on screen; pause everything else.
  // a post's place relative to the center card, the short way round the ring (-n/2 ... n/2)
  const off = (i) => { let o = i - active; if (o > n / 2) o -= n; else if (o < -n / 2) o += n; return o; };
  // Loading speed: the center video loads and starts first, on its own. The cards beside it only start once it is
  // playing, so they never compete with it for the connection. Computers play two cards on each side (one on
  // narrow windows). Phones and tablets, and any slow connection or Data Saver, play only the center card: the
  // side cards show their poster, because decoding three videos at once is what makes an iPhone stutter.
  const centerReady = () => { const v = vids[active]; return !v || v.readyState >= 3; }; // enough of it loaded to play on
  vids.forEach((v) => v && ["canplay", "playing"].forEach((t) => v.addEventListener(t, () => { if (v === vids[active]) setTimeout(syncVideos, 300); })));
  const syncVideos = () => vids.forEach((v, i) => {
    if (!v) return;
    const reach = slowNet || touch || !centerReady() ? 0 : window.innerWidth < 680 ? 1 : 2;
    const near = Math.abs(off(i)) <= reach;
    const play = inView && ((near && !reduceMotion) || i === sound);
    if (play && v.paused) v.play().catch(() => {});
    else if (!play && !v.paused) v.pause();
    posts[i].classList.toggle("is-paused", i === active && reduceMotion && v.paused);
  });
  const render = () => {
    const w = window.innerWidth;
    const range = w >= 1200 ? 3 : 2, step = w < 680 ? 62 : w >= 1200 ? 70 : 78;
    posts.forEach((p, i) => {
      const o = off(i), a = Math.abs(o);
      p.style.transform = `translateX(${o * step}%) translateZ(${-a * 140}px) rotateY(${o * -16}deg) rotateZ(${o * -2}deg)`;
      p.style.zIndex = String(50 - a);
      p.style.opacity = a > range ? "0" : String(1 - a * 0.12);
      p.style.pointerEvents = a > range ? "none" : "";
      p.style.filter = a && !touch ? `brightness(${1 - a * 0.08})` : "none"; // (phones: the fade above is enough)
      p.setAttribute("aria-hidden", String(a > 0));
    });
    dots.forEach((d, i) => d.classList.toggle("on", i === active));
    syncVideos();
  };
  const go = (i) => { active = ((i % n) + n) % n; if (sound !== active) soundOff(); render(); };
  dots.forEach((d, i) => d.addEventListener("click", () => go(i)));
  // Center card: a click plays it from the start with sound; another click turns the sound off again.
  const toggleSound = (i) => {
    const v = vids[i];
    if (!v) return;
    if (sound === i) { soundOff(); syncVideos(); return; }
    soundOff();
    sound = i;
    v.muted = false;
    v.currentTime = 0;
    v.play().catch(() => soundOff());
    posts[i].classList.add("is-sound");
    syncVideos();
  };
  posts.forEach((p, i) => p.addEventListener("click", () => (i !== active ? go(i) : toggleSound(i))));
  let sx = 0, down = false;
  feed.addEventListener("pointerdown", (e) => { down = true; sx = e.clientX; });
  window.addEventListener("pointerup", (e) => { if (!down) return; down = false; const dx = e.clientX - sx; if (Math.abs(dx) > 50) go(active + (dx < 0 ? 1 : -1)); });
  feed.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") go(active + 1);
    if (e.key === "ArrowLeft") go(active - 1);
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleSound(active); }
  });
  const onScreen = () => { const r = feed.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; };
  // Scrolled away or tab hidden: the sound goes off (the videos pause, then come back silent).
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; if (!inView) soundOff(); syncVideos(); }, { threshold: 0.25 }).observe(feed);
  document.addEventListener("visibilitychange", () => { inView = !document.hidden && onScreen(); if (!inView) soundOff(); syncVideos(); });
  onWidthChange(render);
  render();
  if (!reduceMotion) {
    // no automatic move while a card is playing with sound, or while the feed is off screen (nothing to show)
    const next = () => { if (sound < 0 && inView) go(active + 1); };
    let timer = setInterval(next, 9500);
    feed.addEventListener("pointerenter", () => clearInterval(timer));
    feed.addEventListener("pointerleave", () => { clearInterval(timer); timer = setInterval(next, 9500); });
  }
}

/* ---------------------------------------------------------------- work filters */
const filterBtns = $$("[data-filter]");
if (filterBtns.length) {
  filterBtns.forEach((b) => b.addEventListener("click", () => {
    filterBtns.forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); });
    const f = b.dataset.filter;
    $$("[data-cat]").forEach((c) => c.classList.toggle("is-hidden", f !== "all" && !c.dataset.cat.split(" ").includes(f)));
    $(".work-grid")?.classList.toggle("work-grid--flat", f !== "all");
  }));
}

/* ---------------------------------------------------------------- lightbox */
const lb = $(".lightbox");
function closeLightbox() { lb?.classList.remove("on"); }
if (lb) {
  const img = $("img", lb), cap = $(".lightbox__cap", lb);
  $$("[data-lightbox]").forEach((f) => f.addEventListener("click", () => {
    img.src = f.dataset.lightbox; img.alt = f.querySelector("img")?.alt || ""; cap.textContent = f.querySelector("figcaption")?.textContent || "";
    lb.classList.add("on"); $(".lightbox__close", lb).focus();
  }));
  lb.addEventListener("click", (e) => { if (e.target === lb || e.target.closest(".lightbox__close")) closeLightbox(); });
}

/* ---------------------------------------------------------------- process page: sticky step number */
// Big screens: the film beside the steps (motion.js) shows the step that is being read. On phones the film sits on
// top and plays all six by itself, and the number follows the film.
const pflow = $("[data-pflow]");
if (pflow) {
  const film = $("[data-motion]", pflow), beside = window.matchMedia("(min-width: 901px)");
  const show = (i) => { big.textContent = String(i + 1).padStart(2, "0"); label.textContent = steps[i].dataset.label; prog.style.setProperty("--p", `${((i + 1) / steps.length) * 100}%`); };
  pflow.addEventListener("filmstep", (e) => { if (!beside.matches) show(e.detail); });
  const steps = $$(".pstep", pflow), big = $(".pflow__big", pflow), label = $(".pflow__label", pflow), prog = $(".pflow__prog", pflow);
  const update = () => {
    let idx = 0;
    steps.forEach((s, i) => { if (s.getBoundingClientRect().top < window.innerHeight * 0.55) idx = i; });
    steps.forEach((s, i) => s.classList.toggle("on", i === idx));
    if (beside.matches) { show(idx); if (film) film.dataset.step = idx; }
  };
  onScroll(update);
  update();
}

/* ---------------------------------------------------------------- tabs (quote / book) */
$$("[data-tabs]").forEach((tabs) => {
  const btns = $$("button", tabs);
  const show = (id) => {
    btns.forEach((b) => { const on = b.dataset.tab === id; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
    $$(".qpanel").forEach((p) => (p.hidden = p.id !== id));
  };
  btns.forEach((b) => b.addEventListener("click", () => { show(b.dataset.tab); history.replaceState(null, "", "#" + b.dataset.tab); }));
  const initial = location.hash.slice(1);
  if (btns.some((b) => b.dataset.tab === initial)) show(initial);
});

/* ---------------------------------------------------------------- pricing (markup: tools/pricing.mjs) */
// Price review: add ?review to any address (e.g. pricing.html?review) to tag every price that is still a proposal
// (orange) or the site's earlier price (blue). Visitors never see the tags.
if (/[?&]review(=|&|$)/.test(location.search)) document.documentElement.classList.add("price-review");
// Prices count up to their value as they come into view (and again each time a package tab opens).
const money = (n) => "$" + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const tally = (el) => {
  const to = Number(el.dataset.tally);
  if (!to || reduceMotion) return;
  const from = Math.round(to * 0.55), t0 = performance.now(), dur = 2000;
  el.style.minWidth = el.offsetWidth + "px"; // the number keeps its final width, so nothing beside it moves
  el.textContent = money(from);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    el.textContent = money(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 4))));
    if (k < 1) requestAnimationFrame(step); else el.style.minWidth = "";
  };
  requestAnimationFrame(step);
};
const tallyIO = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) { tallyIO.unobserve(e.target); tally(e.target); }
}), { threshold: 0.6 });
$$(".tally").forEach((el) => tallyIO.observe(el));
// Each service's divider line draws in once its heading is on screen; the "Most popular" ring only runs on screen.
const onceIO = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add("is-in"); onceIO.unobserve(e.target); }
}), { rootMargin: "0px 0px -10% 0px" });
$$(".psvc__head").forEach((el) => onceIO.observe(el));
const visIO = new IntersectionObserver((entries) => entries.forEach((e) => e.target.classList.toggle("is-vis", e.isIntersecting)));
$$(".plan--feat").forEach((el) => visIO.observe(el));

// Package tabs (Short-form / Long-form / Agency): click, or arrow keys once a tab has focus. A pill slides to the
// chosen tab and its cards rise in one after another.
$$("[data-ptabs]").forEach((box) => {
  const tabs = $$('[role="tab"]', box), ind = $(".ptabs__ind", box);
  const place = () => {
    const on = tabs.find((t) => t.classList.contains("on"));
    if (!ind || !on) return;
    ind.parentElement.style.setProperty("--tx", on.offsetLeft + "px");
    ind.parentElement.style.setProperty("--tw", on.offsetWidth + "px");
  };
  const select = (tab, focus) => {
    if (tab.classList.contains("on")) { if (focus) tab.focus(); return; }
    tabs.forEach((t) => {
      const on = t === tab;
      t.classList.toggle("on", on); t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(t.getAttribute("aria-controls"));
      if (!panel) return;
      panel.hidden = !on;
      if (on) {
        $$(".rv", panel).forEach((el) => { el.classList.add("in"); io.unobserve(el); });
        panel.classList.remove("is-enter"); void panel.offsetWidth; panel.classList.add("is-enter");
        clearTimeout(panel._enter); panel._enter = setTimeout(() => panel.classList.remove("is-enter"), 1900);
        $$(".tally", panel).forEach((el) => { tallyIO.unobserve(el); tally(el); });
      }
    });
    place();
    if (focus) tab.focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => select(t));
    t.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (step) { e.preventDefault(); select(tabs[(i + step + tabs.length) % tabs.length], true); }
    });
  });
  place();
  requestAnimationFrame(() => box.classList.add("is-ready"));
  onWidthChange(place);
  document.fonts?.ready.then(place);
});

// Plan cards: a soft spotlight follows the cursor, and a click anywhere on a card opens the plan page for that
// plan (plan.html, the same address as its button), with a ripple from where it was clicked. Price rows ripple too.
// The card being opened gets the name "plan-pick", so browsers with page transitions morph it into the plan summary
// on the next page (which has the same name). The name is taken off again when the visitor comes back.
const ripple = (host, e) => {
  if (reduceMotion || !e.detail) return; // e.detail is 0 for a keyboard "click"
  const r = host.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const dot = document.createElement("span");
  dot.className = "pripple"; dot.setAttribute("aria-hidden", "true");
  dot.style.cssText = `left:${x}px;top:${y}px;--rs:${(Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y)) * 2) / 12}`;
  host.appendChild(dot);
  dot.addEventListener("animationend", () => dot.remove());
};
$$(".plan").forEach((card) => {
  const go = $(".btn", card);
  if (finePointer) {
    let queued = 0, x = 0, y = 0;
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect(); x = e.clientX - r.left; y = e.clientY - r.top;
      if (!queued) queued = requestAnimationFrame(() => { queued = 0; card.style.setProperty("--mx", x + "px"); card.style.setProperty("--my", y + "px"); });
    });
  }
  const morph = () => { if (!reduceMotion) card.style.viewTransitionName = "plan-pick"; };
  card.addEventListener("click", (e) => {
    if (!go) return;
    ripple(card, e);
    const newTab = e.metaKey || e.ctrlKey || e.shiftKey;
    if (e.target.closest("a")) { if (!newTab && e.target.closest("a") === go) morph(); return; } // the button handles itself
    if (String(window.getSelection())) return; // let text be selected
    if (newTab) { window.open(go.href, "_blank", "noopener"); return; }
    morph();
    setTimeout(() => (location.href = go.href), reduceMotion ? 0 : 90);
  });
});
window.addEventListener("pageshow", () => $$(".plan").forEach((c) => (c.style.viewTransitionName = "")));
$$(".pmenu__link").forEach((l) => l.addEventListener("click", (e) => ripple(l, e)));

/* ---------------------------------------------------------------- forms */
// Form emails: every "Send request" (Get a quote), "Request this time" (Book a call) and Contact form is sent to
// the website's own server (api/contact.php). It answers at once, saves a copy to MySQL when a database is set
// up, then emails every field to the inbox below through FormSubmit (formsubmit.co), which can take a minute.
// Nothing ever opens the visitor's email app. Only when the site runs without PHP (a static host) does the page
// post to FormSubmit itself. The server reads this same FORM_INBOX value, so it is set in this one place.
// The very first submission makes FormSubmit email the inbox an "Activate Form" link: click it once. To hide the
// address, put the random string FormSubmit sends after activation here instead (e.g. "a1b2c3d4e5f6...").
const FORM_INBOX = "myscalemedia@gmail.com";
window.msm.formInbox = FORM_INBOX; // the plan and meeting pages (onboard.js) use it on static hosting too
const API = (document.body.dataset.base || "") + "api/contact.php";
const NOT_PROVIDED = "Not provided";
const SEND_FAILED = "Sorry, this couldn't be sent right now. Please try again in a minute, or message us on WhatsApp.";
const WA_NUMBER = "923093995616";

const fieldLabel = (k) => k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()).replace(/whatsapp/gi, "WhatsApp");

// Backup email: Web3Forms (web3forms.com, free), sent from the visitor's browser when the server couldn't email the
// details (its free plan only accepts browser requests). The access key is public by design: it can only send to
// the inbox it was created for, so it is safe in this file. Empty = no backup, and the WhatsApp button shows instead.
const W3F_KEY = "614101f1-f9e7-4c97-b672-54aaea9707e9";
async function sendBackup(fields) {
  if (!W3F_KEY) return false;
  const body = { access_key: W3F_KEY, subject: fields._subject || "New website form", from_name: "My Scale Media website", replyto: fields._replyto || "" };
  for (const [k, v] of Object.entries(fields)) if (!k.startsWith("_") && !/^chat[ _]on/i.test(k) && v) body[fieldLabel(k)] = v;
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch("https://api.web3forms.com/submit", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body), signal: ctrl.signal, keepalive: true });
    const data = await res.json().catch(() => null);
    return res.ok && data?.success === true;
  } catch { return false; }
  finally { clearTimeout(timer); }
}
window.msm.sendBackup = sendBackup; // onboard.js uses it too

// When a form can't be delivered (the server saved nothing and no email went out, or the connection failed), the
// visitor gets a button that opens WhatsApp with the same details already typed in, so no request is lost.
function whatsappFallback(statusEl, rows) {
  if (!statusEl) return;
  const lines = Object.entries(rows).filter(([k, v]) => !k.startsWith("_") && !/^chat[ _]on/i.test(k) && v && v !== NOT_PROVIDED).map(([k, v]) => `${fieldLabel(k)}: ${v}`);
  let text = ["Hi My Scale Media, I tried to send this from your website:", "", ...lines].join("\n");
  if (text.length > 1800) text = text.slice(0, 1800) + "…";
  let a = statusEl.parentElement.querySelector(".form__fallback");
  if (!a) {
    a = Object.assign(document.createElement("a"), { className: "btn btn--accent form__fallback", target: "_blank", rel: "noopener" });
    a.textContent = "Send on WhatsApp instead";
    a.addEventListener("click", () => track("contact_click", { method: "whatsapp_fallback" }));
    statusEl.after(a);
  }
  a.href = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;
  a.hidden = false;
}
const hideFallback = (statusEl) => { const a = statusEl?.parentElement.querySelector(".form__fallback"); if (a) a.hidden = true; };
window.msm.whatsappFallback = whatsappFallback; // the plan and meeting pages (onboard.js) use it too
window.msm.hideFallback = hideFallback;

function validate(form, scope = form) {
  let ok = true;
  $$("[required]", scope).forEach((el) => {
    const err = el.closest(".field")?.querySelector(".field__err");
    let msg = "";
    if (el.type === "checkbox" && !el.checked) msg = "Please tick this box to continue.";
    else if (el.type !== "checkbox" && !el.value.trim()) msg = "This field is required.";
    else if (el.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim())) msg = "Please enter a valid email address.";
    el.classList.toggle("is-invalid", !!msg);
    if (err) err.textContent = msg;
    if (msg && ok) { ok = false; el.focus(); }
  });
  const group = $$("[data-require-one]", scope);
  group.forEach((g) => {
    const any = $$("input", g).some((i) => i.checked);
    const err = g.parentElement.querySelector(".field__err");
    if (err) err.textContent = any ? "" : g.dataset.requireOne;
    if (!any) ok = false;
  });
  return ok;
}

// What the email shows when the page posts to FormSubmit itself (static hosting; the server builds the same rows in
// app/lib/formsubmit.php): every field in the form's order, snake_case names like FormSubmit's table.
// Optional fields the visitor left empty say "Not provided", so the whole form is always visible.
function emailFields(form, fd) {
  const get = (k) => fd.getAll(k).map((v) => String(v).trim()).filter(Boolean).join(", ");
  const opt = (k) => get(k) || NOT_PROVIDED;
  const name = get("name"), email = get("email"), kind = form.dataset.form;
  let subject, rows;
  if (kind === "book") {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    const { meetingDate: date, meetingTime: time } = form.dataset;
    const pk = date && time
      ? new Date(`${date}T${time}:00`).toLocaleString("en-GB", { timeZone: "Asia/Karachi", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " (Pakistan time)"
      : "";
    subject = `New Book a Call request — ${name}`;
    rows = { name, email, requested_time: get("slot") + (tz ? ` (${tz.replace(/_/g, " ")})` : ""), pakistan_time: pk || NOT_PROVIDED,
      call_type: "Video call (Google Meet or Zoom)", what_to_discuss: opt("message") };
  } else if (kind === "quote") {
    subject = `New quote request — ${name}`;
    // A number written in international form (+92…, 0092…) also gets a "Chat on WhatsApp" link.
    const phone = get("phone"), digits = phone.replace(/\D/g, "").replace(/^00/, "");
    const wa = /^(\+|00)/.test(phone) && digits.length >= 8 && digits.length <= 15 ? `https://wa.me/${digits}` : "";
    rows = { name, email, company: opt("company"), phone: phone || NOT_PROVIDED, ...(wa ? { chat_on_whatsapp: wa } : {}),
      services: opt("services[]"), budget: opt("budget"), timeline: opt("timeline"), project_details: get("message"), link: opt("link") };
  } else {
    subject = `New contact message — ${name}`;
    rows = { name, email, company: opt("company"), service: opt("service"), budget: opt("budget"), project_details: get("message") };
  }
  return { _subject: subject, _template: "table", _captcha: "false", _replyto: email, ...rows };
}

// Static hosting only (no PHP): a normal form post to FormSubmit in a hidden frame. Unlike fetch(), it doesn't
// mind FormSubmit taking a minute to answer, and the visitor stays on the page.
function postToFormSubmit(fields) {
  const name = "formsubmit-" + Date.now();
  const frame = Object.assign(document.createElement("iframe"), { name, title: "Form delivery", hidden: true });
  const f = Object.assign(document.createElement("form"), { method: "POST", action: "https://formsubmit.co/" + FORM_INBOX, target: name, hidden: true });
  f.acceptCharset = "UTF-8";
  for (const [k, v] of Object.entries(fields)) f.appendChild(Object.assign(document.createElement("input"), { type: "hidden", name: k, value: v }));
  document.body.append(frame, f);
  f.submit();
  f.remove(); // the frame stays until the page closes, so the request isn't cut off
}

async function submitForm(form, onDone) {
  const status = $(".form__status", form);
  const btn = $('[type="submit"]', form);
  const fd = new FormData(form);
  if (fd.get("website")) return; // honeypot
  fd.set("form", form.dataset.form || "");
  if (form.dataset.meetingDate) {
    // exact date/time (and the visitor's time zone) alongside the readable slot label
    fd.set("meeting_date", form.dataset.meetingDate);
    fd.set("meeting_time", form.dataset.meetingTime || "");
    fd.set("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone || "");
  }
  const fail = (msg) => { if (status) { status.className = "form__status err"; status.textContent = msg; } };
  if (!location.protocol.startsWith("http")) return fail("Open the website through its web address (http://…) to send this form.");
  btn?.setAttribute("disabled", "");
  hideFallback(status);
  if (status) { status.className = "form__status"; status.textContent = "Sending…"; }
  const fields = emailFields(form, fd);
  const offerWhatsApp = (msg) => { fail(msg || SEND_FAILED); whatsappFallback(status, fields); };
  // The server couldn't deliver it: try the backup email before showing the WhatsApp button. (After a timeout the
  // server may have it already; a second email is better than a lost request.)
  const rescue = async (msg) => { if (await sendBackup(fields)) return onDone(); offerWhatsApp(msg); };
  try {
    let res = null, timedOut = false;
    const ctrl = new AbortController();
    const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, 35000);
    try { res = await fetch(API, { method: "POST", body: fd, headers: { Accept: "application/json" }, signal: ctrl.signal }); }
    catch { res = null; }
    finally { clearTimeout(timer); }
    if (timedOut || !res) return await rescue();
    const isJson = (res.headers.get("content-type") || "").includes("application/json");
    const data = isJson ? await res.json().catch(() => null) : null;
    if (data?.ok) { if (data.emailed === false) sendBackup(fields); return onDone(); } // saved, but the email didn't go out (yet)
    if (data?.fallback || res.status >= 500) return await rescue(data?.message); // nothing could be saved or emailed
    if (data) return fail(Object.values(data.errors || {})[0] || data.message || SEND_FAILED); // e.g. a field the server didn't accept
    if (res.status !== 404 && res.status !== 405) return await rescue();
    // No form server here (static hosting, or PHP missing): the backup email, else FormSubmit directly.
    if (!(await sendBackup(fields))) postToFormSubmit(fields);
    onDone();
  } catch (err) {
    console.error("[forms]", err);
    await rescue();
  } finally { btn?.removeAttribute("disabled"); }
}

const showSuccess = (form) => {
  const wrap = form.closest("[data-form-wrap]") || form.parentElement;
  form.hidden = true;
  $(".success", wrap)?.classList.add("on");
};

$$("form[data-form]").forEach((form) => {
  form.addEventListener("input", (e) => { if (e.target.classList.contains("is-invalid")) { e.target.classList.remove("is-invalid"); const err = e.target.closest(".field")?.querySelector(".field__err"); if (err) err.textContent = ""; } });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (form.dataset.form === "book" && !form.elements.slot.value) {
      const s = $(".form__status", form); s.className = "form__status err"; s.textContent = "Please pick a date and time first."; return;
    }
    if (!validate(form)) return;
    submitForm(form, () => { showSuccess(form); track("generate_lead", { form_name: form.dataset.form || "" }); });
  });
});

/* Google Analytics events (the tag is in each page's <head>, live domain only; window.gtag is missing elsewhere).
   Never send anything a visitor typed: only which form or which kind of link. */
function track(name, params) { try { window.gtag?.("event", name, params); } catch {} }
document.addEventListener("click", (e) => {
  const link = e.target.closest?.('a[href^="https://wa.me/"], a[href^="mailto:"]');
  if (link) track("contact_click", { method: link.href.startsWith("mailto:") ? "email" : "whatsapp" });
});

/* quote stepper */
const qform = $('form[data-form="quote"]');
if (qform) {
  const steps = $$(".qstep", qform), marks = $$(".stepper span", qform.closest("[data-form-wrap]"));
  let at = 0;
  const show = (i) => {
    at = i;
    steps.forEach((s, k) => (s.hidden = k !== i));
    marks.forEach((m, k) => { m.classList.toggle("on", k === i); m.classList.toggle("done", k < i); });
    const top = qform.closest("[data-form-wrap]").getBoundingClientRect().top + window.scrollY - 110;
    if (window.scrollY > top) lenis ? lenis.scrollTo(top) : window.scrollTo(0, top);
  };
  $$("[data-next]", qform).forEach((b) => b.addEventListener("click", () => { if (validate(qform, steps[at])) show(at + 1); }));
  $$("[data-prev]", qform).forEach((b) => b.addEventListener("click", () => show(at - 1)));
  // preselect a service from ?service=
  const pre = new URLSearchParams(location.search).get("service");
  if (pre) { const box = qform.querySelector(`input[name="services[]"][value="${CSS.escape(pre)}"]`); if (box) box.checked = true; }
  // ...and the package picked on a price list (?plan=), written into the project details for the visitor
  const plan = new URLSearchParams(location.search).get("plan"), details = qform.querySelector('[name="message"]');
  if (plan && details && !details.value) details.value = `I'm interested in: ${plan}\n\n`;
  show(0);
}

/* booking calendar */
const cal = $("[data-cal]");
if (cal) {
  const form = cal.closest("form"), grid = $(".cal__grid", cal), title = $("[data-cal-title]", cal), slotsEl = $(".slots", cal);
  const prevB = $("[data-cal-prev]", cal), nextB = $("[data-cal-next]", cal);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  let view = new Date(today.getFullYear(), today.getMonth(), 1), picked = null;
  const SLOTS = ["10:00", "11:00", "12:30", "14:00", "15:30", "17:00"];
  const fmt = (d) => d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  $(".tz", cal).textContent = "Times shown in your time zone (" + Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, " ") + ")";
  const renderSlots = () => {
    slotsEl.innerHTML = "";
    if (!picked) { slotsEl.innerHTML = '<p class="slots__empty">Pick a highlighted day to see open times.</p>'; return; }
    const h = document.createElement("p"); h.className = "slots__head"; h.textContent = fmt(picked); slotsEl.appendChild(h);
    const seed = picked.getDate();
    SLOTS.filter((_, i) => (seed + i) % 4 !== 0).forEach((t) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "slot"; b.textContent = t;
      b.addEventListener("click", () => {
        $$(".slot", slotsEl).forEach((x) => x.classList.toggle("on", x === b));
        form.elements.slot.value = `${fmt(picked)} at ${t}`;
        form.dataset.meetingDate = `${picked.getFullYear()}-${String(picked.getMonth() + 1).padStart(2, "0")}-${String(picked.getDate()).padStart(2, "0")}`;
        form.dataset.meetingTime = t;
        const s = $(".form__status", form); s.className = "form__status"; s.textContent = "Selected: " + form.elements.slot.value;
      });
      slotsEl.appendChild(b);
    });
  };
  const render = () => {
    title.textContent = view.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    $$(".cal__day, .cal__pad", grid).forEach((d) => d.remove());
    const first = (view.getDay() + 6) % 7, days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    for (let i = 0; i < first; i++) { const s = document.createElement("span"); s.className = "cal__pad"; grid.appendChild(s); }
    const limit = new Date(today); limit.setDate(limit.getDate() + 60);
    for (let d = 1; d <= days; d++) {
      const date = new Date(view.getFullYear(), view.getMonth(), d), dow = date.getDay();
      const b = document.createElement("button"); b.type = "button"; b.className = "cal__day"; b.textContent = d;
      const ok = date > today && date <= limit && dow !== 0 && dow !== 6;
      b.disabled = !ok; if (ok) b.classList.add("avail");
      if (+date === +today) b.classList.add("today");
      if (picked && +date === +picked) b.classList.add("on");
      b.setAttribute("aria-label", fmt(date) + (ok ? "" : " (unavailable)"));
      b.addEventListener("click", () => { picked = date; form.elements.slot.value = ""; form.removeAttribute("data-meeting-date"); form.removeAttribute("data-meeting-time"); render(); renderSlots(); });
      grid.appendChild(b);
    }
    prevB.disabled = view <= new Date(today.getFullYear(), today.getMonth(), 1);
    nextB.disabled = view >= new Date(limit.getFullYear(), limit.getMonth(), 1);
  };
  prevB.addEventListener("click", () => { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); render(); });
  nextB.addEventListener("click", () => { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); render(); });
  render(); renderSlots();
}

/* ---------------------------------------------------------------- 3D (only where needed) */
if ($("[data-liquid]") || $("[data-blob]")) {
  import("./scenes.js").then((m) => m.init({ reduceMotion })).catch(() => {});
}

/* ---------------------------------------------------------------- home: video reviews + FAQ accordion
   Video reviews load nothing up front (preload="none"); the poster comes in as the card nears the
   screen, and the play button loads and plays the video inline with controls and captions, one video
   at a time. FAQ: one answer open at a time; each question is a real <button> with aria-expanded. */
const reviewCards = $$("[data-review-video]");
if (reviewCards.length) {
  const reviewVids = reviewCards.map((card) => $("video", card));
  const showPoster = (v) => { if (v && v.dataset.poster) { v.poster = v.dataset.poster; delete v.dataset.poster; } };
  const posterIO = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { showPoster(e.target); posterIO.unobserve(e.target); } }), { rootMargin: "400px 0px" })
    : null;
  reviewVids.forEach((v) => { if (!v) return; if (posterIO) posterIO.observe(v); else showPoster(v); });
  reviewCards.forEach((card, i) => {
    const v = reviewVids[i], play = $("[data-review-play]", card);
    if (!v || !play) return;
    play.addEventListener("click", () => {
      reviewVids.forEach((o) => { if (o && o !== v && !o.paused) o.pause(); });
      showPoster(v);
      v.controls = true;
      if (v.textTracks && v.textTracks[0]) v.textTracks[0].mode = "showing"; // captions on
      card.classList.add("is-playing");
      v.play().catch(() => {});
      v.focus({ preventScroll: true });
    });
    v.addEventListener("ended", () => { card.classList.remove("is-playing"); v.controls = false; play.focus({ preventScroll: true }); });
  });
}

$$("[data-qa]").forEach((qa) => {
  const items = $$(".qa__item", qa);
  items.forEach((item) => {
    const q = $(".qa__q", item);
    q.addEventListener("click", () => {
      const open = !item.classList.contains("is-open");
      items.forEach((o) => { o.classList.remove("is-open"); $(".qa__q", o).setAttribute("aria-expanded", "false"); });
      if (open) { item.classList.add("is-open"); q.setAttribute("aria-expanded", "true"); }
    });
  });
});

/* ---------------------------------------------------------------- home: review collage packing
   The wall's grid rows are 8px tall; each card spans as many rows as its own height (plus its bottom
   margin), so cards of different heights pack together like a pinboard. Re-measured whenever a card
   changes size (photos loading, fonts, a resize). Without JavaScript the grid falls back to normal rows. */
$$(".rwall").forEach((wall) => {
  const fit = (card) => {
    const rows = parseFloat(getComputedStyle(wall).gridAutoRows);
    if (!rows) return; // "auto" (no-JS fallback)
    const cs = getComputedStyle(card);
    const h = card.getBoundingClientRect().height + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom);
    card.style.gridRowEnd = `span ${Math.ceil(h / rows)}`;
  };
  const cards = [...wall.children];
  const ro = new ResizeObserver((entries) => entries.forEach((e) => fit(e.target)));
  cards.forEach((c) => { fit(c); ro.observe(c); });
});

/* ---------------------------------------------------------------- moving showcases: videos
   Videos in the endless rows (service pages) play silently while their section is on screen. */
$$(".wshow").forEach((w) => {
  const vids = $$("video", w);
  if (!vids.length || reduceMotion) return;
  new IntersectionObserver(([e]) => vids.forEach((v) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause())), { threshold: 0.05 }).observe(w);
});
/* ---------------------------------------------------------------- home hero: four films, one after the other
   Each film plays for SLIDE seconds while the line over its name fills, then the next one fades in (with a band of
   light crossing the screen). A click on a name, a left/right swipe or a sideways trackpad scroll changes film.
   Only the film on screen plays; the next one starts loading once it does. Nothing plays or loads (apart from the
   first poster) until the page has loaded, the clock waits for the opening to lift, and everything stops while
   the hero is off screen or the tab is hidden. Reduced motion: posters only. */
const heroBox = $("[data-hero-slides]");
if (heroBox) {
  const SLIDE = 7.5;
  const slides = $$(".hero__slide", heroBox), bgs = $$(".hero__bg", heroBox), acts = $$("[data-act]", heroBox), sweep = $(".hero__sweep", heroBox), n = slides.length;
  let cur = 0, k = 0, loaded = false, seen = true, raf = 0, last = 0, lockUntil = 0, acc = 0, lastWheel = 0;
  const poster = (bg) => { if (bg.dataset.poster) { bg.poster = bg.dataset.poster; delete bg.dataset.poster; } };
  const live = () => loaded && seen && !document.hidden && !introOn();
  const playBg = () => bgs.forEach((bg, i) => {
    if (bg.tagName !== "VIDEO") return; // a film that is missing: a dark panel
    if (i === cur) poster(bg);
    if (i === (cur + 1) % n) poster(bg);
    if (i === cur && loaded && seen && !reduceMotion && !document.hidden) { if (bg.paused) bg.play().catch(() => {}); }
    else bg.pause();
  });
  // the next film starts loading only once the shown one plays, so on a phone the two never share the connection
  bgs.forEach((bg, i) => bg.addEventListener("playing", () => { const nx = bgs[(cur + 1) % n]; if (i === cur && n > 1 && !slowNet && nx.tagName === "VIDEO" && nx.preload !== "auto") nx.preload = "auto"; }));
  const paint = () => acts.forEach((b, i) => b.style.setProperty("--k", i < cur ? 1 : i === cur ? k.toFixed(4) : 0));
  const show = (i) => {
    const next = (i + n) % n;
    if (next !== cur) {
      if (bgs[next].tagName === "VIDEO") bgs[next].currentTime = 0;
      if (sweep && !reduceMotion) { sweep.classList.remove("is-on"); void sweep.offsetWidth; sweep.classList.add("is-on"); }
    }
    cur = next; k = 0;
    slides.forEach((s, j) => { s.classList.toggle("is-on", j === cur); s.toggleAttribute("aria-hidden", j !== cur); });
    bgs.forEach((bg, j) => bg.classList.toggle("is-on", j === cur));
    acts.forEach((b, j) => { b.classList.toggle("is-on", j === cur); b.setAttribute("aria-pressed", String(j === cur)); });
    paint(); playBg(); wake();
  };
  // the clock: only runs while the hero can be seen
  const tick = (now) => {
    raf = 0; const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!live()) return;
    k += dt / SLIDE;
    if (k >= 1) show(cur + 1); else paint();
    if (!raf) raf = requestAnimationFrame(tick);
  };
  function wake() { if (!raf && live()) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  const refresh = () => { playBg(); wake(); };
  const onLoaded = () => { loaded = true; refresh(); };
  if (document.readyState === "complete") onLoaded(); else window.addEventListener("load", onLoaded, { once: true });
  window.addEventListener("introend", () => { k = 0; paint(); refresh(); }); // the first film gets its full time once the opening lifts
  document.addEventListener("visibilitychange", refresh);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; refresh(); }, { threshold: 0.02 }).observe(heroBox);
  acts.forEach((b, i) => b.addEventListener("click", () => show(i)));
  show(0);

  heroBox.addEventListener("wheel", (e) => {
    if (n < 2 || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // up-down scrolling: leave it to the page
    e.preventDefault(); // no browser back/forward swipe while the hero changes film
    const now = performance.now();
    if (now - lastWheel > 250) acc = 0;
    lastWheel = now;
    if (now < lockUntil) return;
    acc += e.deltaX;
    if (Math.abs(acc) < 30) return;
    show(cur + (acc > 0 ? 1 : -1));
    acc = 0; lockUntil = now + 900; // one gesture = one film
  }, { passive: false });
  let sx = 0, sy = 0;
  heroBox.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  heroBox.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (n > 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) show(cur + (dx < 0 ? 1 : -1));
  }, { passive: true });

  if (!reduceMotion) {
    // scrolling away: the picture sinks back and the words rise out (--hs, 0 at the top to 1 a screen down)
    let hs = -1;
    onScroll(() => {
      if (window.scrollY > window.innerHeight * 1.2 && hs === 1) return;
      const v = clamp(window.scrollY / Math.max(1, heroBox.offsetHeight), 0, 1);
      if (Math.abs(v - hs) > 0.001) { hs = v; heroBox.style.setProperty("--hs", v.toFixed(4)); }
    });
    queueScroll();
    // depth: the picture moves a little against the mouse, the words a little with it
    if (finePointer && !touch) {
      let tx = 0, ty = 0, mx = 0, my = 0, mraf = 0;
      const step = () => {
        mx += (tx - mx) * 0.06; my += (ty - my) * 0.06;
        heroBox.style.setProperty("--mx", mx.toFixed(4)); heroBox.style.setProperty("--my", my.toFixed(4));
        mraf = Math.abs(tx - mx) + Math.abs(ty - my) > 0.002 ? requestAnimationFrame(step) : 0;
      };
      const aim = (x, y) => { tx = x; ty = y; if (!mraf) mraf = requestAnimationFrame(step); };
      heroBox.addEventListener("pointermove", (e) => { const r = heroBox.getBoundingClientRect(); aim(clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1), clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1)); });
      heroBox.addEventListener("pointerleave", () => aim(0, 0));
    }
  }
}

/* Endless moving rows (CSS animations) stop while they are off screen (.is-off in style.css), so the phone
   isn't redrawing a long strip of pictures nobody can see. */
$$(".wshow, .marquee, .brands").forEach((el) => new IntersectionObserver(([e]) => el.classList.toggle("is-off", !e.isIntersecting)).observe(el));

/* ---------------------------------------------------------------- glass cards: the light follows the pointer, the icon leans with it */
if (finePointer && !reduceMotion) $$(".other, .opt, .prail__card, .card, .pglance__row").forEach((el) => {
  let q = 0;
  el.addEventListener("pointermove", (e) => {
    if (q) return;
    q = requestAnimationFrame(() => {
      q = 0;
      const r = el.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width, 0, 1), y = clamp((e.clientY - r.top) / r.height, 0, 1);
      el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`); el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
      el.style.setProperty("--ry", `${((x - 0.5) * 22).toFixed(2)}deg`); el.style.setProperty("--rx", `${((0.5 - y) * 18).toFixed(2)}deg`);
    });
  });
  el.addEventListener("pointerleave", () => ["--rx", "--ry"].forEach((k) => el.style.setProperty(k, "0deg")));
});

/* ---------------------------------------------------------------- cards that lean towards the pointer (team, service photo) */
if (finePointer && !reduceMotion) $$(".face:not(.face--soon), .sd-visual").forEach((el) => {
  let q = 0;
  // the reveal animation owns the transform until the pointer first comes in
  el.addEventListener("pointerenter", () => { el.dataset.tilt = ""; }, { once: true });
  el.addEventListener("pointermove", (e) => {
    if (q) return;
    q = requestAnimationFrame(() => {
      q = 0;
      const r = el.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width, 0, 1) - 0.5, y = clamp((e.clientY - r.top) / r.height, 0, 1) - 0.5;
      el.classList.add("is-tilting");
      el.style.setProperty("--ty", `${(x * 13).toFixed(2)}deg`);
      el.style.setProperty("--tx", `${(-y * 11).toFixed(2)}deg`);
    });
  });
  el.addEventListener("pointerleave", () => {
    el.classList.remove("is-tilting");
    el.style.setProperty("--tx", "0deg");
    el.style.setProperty("--ty", "0deg");
  });
});

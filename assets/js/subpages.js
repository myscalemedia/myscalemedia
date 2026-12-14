/* ==========================================================================
   MY SCALE MEDIA — subpages.js
   Interactive modules for the dedicated service pages (services/<service>/<sub>.html).
   Loaded only on those pages, alongside main.js.
   ========================================================================== */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const onView = (el, cb, threshold = 0.35, once = true) => {
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { cb(); if (once) io.disconnect(); } }, { threshold });
  io.observe(el);
};
const tabs = (root, onChange) => {
  const btns = $$(".tabs button", root);
  btns.forEach((b, i) => b.addEventListener("click", () => {
    btns.forEach((x) => x.classList.toggle("on", x === b));
    onChange(b, i);
  }));
  return btns;
};

/* ---------------------------------------------------------------- videos: play while visible
   (not the category reels: those play on hover / tap, see "reels by category" below) */
const vids = $$("video.vplay:not([data-reel-video])");
const vio = new IntersectionObserver((entries) => entries.forEach((e) => {
  const v = e.target;
  if (e.isIntersecting && !reduceMotion && !v.dataset.userPaused) v.play().catch(() => {});
  else if (!e.isIntersecting && !v.paused) v.pause();
}), { threshold: 0.3 });
vids.forEach((v) => {
  vio.observe(v);
  if (v.closest(".m-player, .m-var__media, [data-click-next]")) return; // own controls (click-for-next rows: a click moves the row)
  v.style.cursor = "pointer";
  v.addEventListener("click", () => {
    if (v.paused) { delete v.dataset.userPaused; v.play().catch(() => {}); } else { v.dataset.userPaused = "1"; v.pause(); }
  });
});
document.addEventListener("visibilitychange", () => { if (document.hidden) vids.forEach((v) => v.pause()); });

/* ---------------------------------------------------------------- reels by category: hover / tap to play
   Paused by default (poster only). Desktop: hovering a phone plays it, leaving fades the sound out
   over 200 ms and pauses (it resumes from the same spot). Touch: tap to play / pause. One reel at a
   time. Browsers block sound until the visitor clicks, taps or presses a key somewhere, so until
   then hover plays muted with a "Click for sound" badge; clicking the phone turns the sound on. */
const reelEls = $$("[data-reel]");
if (reelEls.length) {
  const canHover = window.matchMedia("(hover: hover) and (pointer: fine)");
  let soundUnlocked = false;
  let lastPointer = "mouse";
  let current = null;
  let raf = 0;
  ["click", "keydown", "touchend"].forEach((type) => document.addEventListener(type, () => { soundUnlocked = true; }, { capture: true }));
  document.addEventListener("pointerdown", (e) => { lastPointer = e.pointerType || "mouse"; }, { capture: true });

  const reels = reelEls.map((el) => ({
    el, label: el.dataset.label || "reel",
    v: $("video", el), hit: $("[data-reel-hit]", el), mute: $("[data-reel-mute]", el),
    badge: $("[data-reel-badge]", el), bar: $("[data-reel-bar]", el),
    userMuted: false, fade: 0,
  }));
  reels.forEach((r) => { $("span", r.badge).textContent = canHover.matches ? "Click for sound" : "Tap for sound"; });

  const isPlaying = (r) => r.el.classList.contains("is-playing");
  const syncMuteIcon = (r) => {
    const muted = r.userMuted || (isPlaying(r) && r.v.muted);
    r.mute.classList.toggle("is-muted", muted);
    r.mute.setAttribute("aria-pressed", String(muted));
    r.mute.setAttribute("aria-label", `${muted ? "Unmute" : "Mute"} ${r.label}`);
  };
  // Volume ramps run on a timer (not animation frames, which stop in background tabs), so a fade
  // always finishes: about every 16 ms while visible, and in one late step if the tab is hidden.
  const stopFade = (r) => { if (r.fade) clearInterval(r.fade); r.fade = 0; };
  const rampVolume = (r, to, ms, done) => {
    stopFade(r);
    const from = r.v.volume, t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      try { r.v.volume = from + (to - from) * k; } catch {} // iOS ignores volume; harmless
      if (k === 1) { stopFade(r); if (done) done(); }
    };
    r.fade = setInterval(step, 16);
  };
  const progress = () => {
    cancelAnimationFrame(raf);
    const loop = () => {
      if (!current || current.v.paused) { raf = 0; return; }
      const v = current.v;
      current.bar.style.transform = `scaleX(${v.duration ? v.currentTime / v.duration : 0})`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  };

  // Stops a reel at once: paused, muted, volume back to full for next time.
  const stop = (r) => {
    stopFade(r);
    r.v.pause();
    r.v.muted = true;
    try { r.v.volume = 1; } catch {}
    r.el.classList.remove("is-playing");
    r.hit.setAttribute("aria-pressed", "false");
    r.hit.setAttribute("aria-label", `Play ${r.label} with sound`);
    r.badge.hidden = true;
    if (current === r) current = null;
    syncMuteIcon(r);
  };
  // Mouse leaves: fade the sound out over ~200 ms, then pause (position is kept).
  const fadeOut = (r) => {
    r.el.classList.remove("is-playing");
    if (r.v.paused || r.v.muted) { stop(r); return; }
    rampVolume(r, 0, 200, () => stop(r));
  };
  const play = async (r, withSound) => {
    reels.forEach((o) => { if (o !== r && (isPlaying(o) || !o.v.paused || o.fade)) stop(o); }); // one at a time
    current = r;
    stopFade(r);
    const audible = withSound && !r.userMuted;
    r.v.muted = !audible;
    try { r.v.volume = audible ? 0 : 1; } catch {}
    r.el.classList.add("is-playing");
    r.hit.setAttribute("aria-pressed", "true");
    r.hit.setAttribute("aria-label", `Pause ${r.label}`);
    let soundOn = audible;
    try {
      await r.v.play();
    } catch (err) {
      if (current !== r || (err && err.name === "AbortError")) return; // stopped before it started
      // Sound was blocked: fall back to muted playback with the badge.
      soundOn = false;
      r.v.muted = true;
      try { r.v.volume = 1; } catch {}
      try { await r.v.play(); } catch { if (current === r) stop(r); return; }
    }
    if (current !== r) return;
    if (soundOn) rampVolume(r, 1, 120); // quick fade-in, no click
    r.badge.hidden = soundOn || r.userMuted;
    syncMuteIcon(r);
    progress();
  };

  reels.forEach((r) => {
    // Desktop hover
    // (not while its row is being dragged or gliding: cards sliding under the pointer don't start)
    r.el.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && canHover.matches && !r.el.closest(".is-free")) play(r, soundUnlocked); });
    r.el.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && canHover.matches && (isPlaying(r) || !r.v.paused)) fadeOut(r); });
    // Click / tap / Enter on the screen
    r.hit.addEventListener("click", () => {
      soundUnlocked = true;
      const touch = lastPointer !== "mouse" || !canHover.matches;
      const playing = isPlaying(r) && !r.v.paused;
      if (!touch && playing && r.v.muted && !r.userMuted) { // hovered and muted: this click turns the sound on
        r.v.muted = false;
        try { r.v.volume = 1; } catch {}
        r.badge.hidden = true;
        syncMuteIcon(r);
        return;
      }
      if (playing) stop(r); else play(r, true);
    });
    // Speaker toggle: silence or un-silence this reel
    r.mute.addEventListener("click", (e) => {
      e.stopPropagation();
      soundUnlocked = true;
      r.userMuted = isPlaying(r) ? !r.v.muted : !r.userMuted; // playing: flip what you hear; paused: flip the preference
      if (isPlaying(r)) {
        r.v.muted = r.userMuted;
        try { r.v.volume = 1; } catch {}
      }
      r.badge.hidden = true;
      syncMuteIcon(r);
    });
    syncMuteIcon(r);
  });

  // Pause a reel when it scrolls out of view (its row leaving the screen, or swiped aside).
  const reelIO = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) return;
    const r = reels.find((x) => x.el === e.target);
    if (r && (isPlaying(r) || !r.v.paused)) stop(r);
  }), { threshold: 0 });
  reels.forEach((r) => reelIO.observe(r.el));
  document.addEventListener("visibilitychange", () => { if (document.hidden && current) stop(current); });
}

/* ---------------------------------------------------------------- Recent work: sound
   Videos in the click-for-next rows play silently while on screen. The sound pill on a card turns its
   sound on (any other card goes quiet) or off again. While a row has sound on, clicking for the next
   card takes the sound along: the new front card starts from the beginning, with sound. A sounding
   video that leaves the screen goes quiet. */
let cardSounding = null; // { btn, v, row }
const setSoundBtn = (btn, on) => {
  btn.classList.toggle("is-on", on);
  btn.setAttribute("aria-pressed", String(on));
  btn.setAttribute("aria-label", btn.getAttribute("aria-label").replace(/^Turn sound (on|off)/, `Turn sound ${on ? "off" : "on"}`));
};
const cardQuiet = () => {
  if (!cardSounding) return;
  cardSounding.v.muted = true;
  setSoundBtn(cardSounding.btn, false);
  cardSounding = null;
};
// Must run inside the click itself: browsers (iPhone Safari above all) only allow sound from a tap or click.
const cardLoud = (btn, restart) => {
  if (cardSounding && cardSounding.btn === btn) return;
  cardQuiet();
  const v = $("video", btn.parentElement);
  if (restart) { try { v.currentTime = 0; } catch {} }
  v.muted = false;
  try { v.volume = 1; } catch {}
  const me = { btn, v, row: btn.closest("[data-reel-row]") };
  cardSounding = me;
  setSoundBtn(btn, true);
  v.play().catch(() => { if (cardSounding === me) cardQuiet(); });
};
const cardSoundBtns = $$("[data-card-sound]");
if (cardSoundBtns.length) {
  const hint = window.matchMedia("(hover: hover) and (pointer: fine)").matches ? "Click for sound" : "Tap for sound";
  const soundIO = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting && cardSounding && cardSounding.v === e.target) cardQuiet();
  }), { threshold: 0.3 });
  cardSoundBtns.forEach((btn) => {
    $(".card-sound__txt", btn).textContent = hint;
    btn.addEventListener("click", (e) => {
      e.stopPropagation(); // the pill never moves the row
      if (cardSounding && cardSounding.btn === btn) cardQuiet(); else cardLoud(btn, false);
    });
    soundIO.observe($("video", btn.parentElement));
  });
}

/* ---------------------------------------------------------------- reels by category: drag to scroll
   Every row scrolls sideways on its own. Trackpad swipes, touch swipes, Shift + mouse wheel and the
   arrow keys (when a row has focus) use the browser's own smooth scrolling and card snapping. With a
   mouse you can also click and drag: the row follows the pointer, and on release it glides on with
   the throw and settles on the nearest card. A drag never counts as a click on a video or card. */
$$("[data-reel-row]").forEach((row) => {
  const track = $("[data-reel-track]", row);
  const bar = $(".reel-cat__scroll", row);
  const maxScroll = () => Math.max(0, track.scrollWidth - track.clientWidth);
  // The row reaches the window edges: its side padding (--bleed) is the page margin, so the cards
  // still line up with the heading and the soft edge fade sits in the margin (style.css).
  const setBleed = () => {
    const left = Math.max(0, Math.round(row.getBoundingClientRect().left));
    if (track.style.getPropertyValue("--bleed") !== `${left}px`) track.style.setProperty("--bleed", `${left}px`);
  };
  const sync = () => {
    const max = maxScroll();
    row.toggleAttribute("data-fits", max <= 2); // nothing to scroll: no grab cursor, no drag, no scroll line
    if (bar && max > 2) {
      bar.style.setProperty("--thumb", `${Math.max(18, (track.clientWidth / track.scrollWidth) * 100).toFixed(2)}%`);
      bar.style.setProperty("--p", (Math.min(max, Math.max(0, track.scrollLeft)) / max).toFixed(4));
    }
  };
  setBleed();
  new ResizeObserver(() => { setBleed(); sync(); }).observe(row);
  window.addEventListener("resize", () => { setBleed(); sync(); }, { passive: true });
  track.addEventListener("scroll", sync, { passive: true });
  sync();

  // Scroll positions where a card lines up with the row's start (the same spots CSS snapping uses).
  const snapPoints = () => {
    const pad = parseFloat(getComputedStyle(track).scrollPaddingLeft) || 0;
    const left = track.getBoundingClientRect().left - track.scrollLeft;
    const max = maxScroll();
    return [...track.children].map((c) => Math.min(max, Math.max(0, c.getBoundingClientRect().left - left - pad))).concat(max);
  };
  const nearest = (x) => snapPoints().reduce((best, p) => (Math.abs(p - x) < Math.abs(best - x) ? p : best), 0);

  let anim = 0;
  const release = () => { cancelAnimationFrame(anim); anim = 0; track.classList.remove("is-free"); };
  const glideTo = (target) => {
    cancelAnimationFrame(anim);
    const from = track.scrollLeft, dist = target - from;
    if (reduceMotion || Math.abs(dist) < 1) { track.scrollLeft = target; release(); return; }
    const ms = Math.min(1500, 600 + Math.abs(dist) * 0.8), t0 = performance.now();
    const ease = (k) => 1 - Math.pow(1 - k, 3); // ease-out: fast start, soft landing
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      track.scrollLeft = from + dist * ease(k);
      if (k < 1) anim = requestAnimationFrame(step); else release();
    };
    anim = requestAnimationFrame(step);
  };
  // A trackpad or touch scroll takes over from a glide straight away.
  ["wheel", "touchstart"].forEach((type) => track.addEventListener(type, () => { if (anim) release(); }, { passive: true }));

  // Click for the next one (rows marked data-click-next: Recent work, website showcase). Clicking the
  // card at the front glides the row on by one card; clicking a card further along brings that card
  // to the front; at the end of the row a click goes back to the first. The click that ends a drag
  // never gets here (see the blocker below).
  if (row.hasAttribute("data-click-next")) {
    track.addEventListener("click", (e) => {
      const card = e.target.closest(".reel-phone");
      if (!card || row.hasAttribute("data-fits")) return;
      const pts = snapPoints(), x = track.scrollLeft, i = [...track.children].indexOf(card);
      let target = pts[i] > x + 4 ? pts[i] : (pts.slice(i + 1).find((p) => p > x + 4) ?? maxScroll());
      if (target <= x + 4) target = 0; // already at the end: back to the first card
      // sound on in this row: it moves to the card that comes to the front, from its start
      if (cardSounding && cardSounding.row === row) {
        const front = [...track.children][Math.max(0, pts.findIndex((p) => p >= target - 4))];
        const btn = front && $("[data-card-sound]", front);
        if (btn) cardLoud(btn, true); else cardQuiet();
      }
      track.classList.add("is-free"); // no snapping while the glide runs (release() turns it back on)
      glideTo(target);
    });
  }

  let down = false, dragging = false, startX = 0, startScroll = 0, samples = [];
  track.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || row.hasAttribute("data-fits")) return;
    down = true; dragging = false; startX = e.clientX; startScroll = track.scrollLeft;
    samples = [{ x: e.clientX, t: e.timeStamp }];
  });
  window.addEventListener("pointermove", (e) => {
    if (!down) return;
    const dx = e.clientX - startX;
    if (!dragging) {
      if (Math.abs(dx) < 6) return; // a small wobble is still a click
      dragging = true;
      cancelAnimationFrame(anim); anim = 0;
      track.classList.add("is-free", "is-grabbing");
    }
    track.scrollLeft = startScroll - dx;
    samples.push({ x: e.clientX, t: e.timeStamp });
    while (samples.length > 2 && e.timeStamp - samples[0].t > 90) samples.shift(); // keep the last ~90 ms
  }, { passive: true });
  const end = (e) => {
    if (!down) return;
    down = false;
    if (!dragging) return;
    track.classList.remove("is-grabbing");
    // Throw: the pointer's speed over the last few moves carries the row a little further.
    const first = samples[0], last = samples[samples.length - 1];
    const fresh = e.timeStamp - last.t < 120;
    const v = fresh && last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0; // px per ms
    glideTo(nearest(track.scrollLeft - v * 260));
    // The click that ends a drag (it comes right after this release, if at all) must not play, pause
    // or unmute a video. The blocker is gone again a moment later, so the next real click works.
    const block = (c) => { c.preventDefault(); c.stopPropagation(); };
    track.addEventListener("click", block, { capture: true, once: true });
    setTimeout(() => track.removeEventListener("click", block, { capture: true }), 0);
    dragging = false;
  };
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
  track.addEventListener("dragstart", (e) => e.preventDefault());
});

/* ---------------------------------------------------------------- chapter player */
$$("[data-player]").forEach((root) => {
  const screen = $(".m-player__screen", root), video = $("video", screen), bar = $(".m-player__bar", root);
  $$(".m-player__list button", root).forEach((b) => b.addEventListener("click", () => {
    $$(".m-player__list button", root).forEach((x) => x.classList.toggle("on", x === b));
    screen.classList.add("is-swapping");
    setTimeout(() => {
      video.poster = b.dataset.poster;
      $("source", video).src = b.dataset.src;
      video.load();
      video.play().catch(() => {});
      screen.classList.remove("is-swapping");
    }, 250);
  }));
  video.addEventListener("timeupdate", () => bar.style.setProperty("--p", `${(video.currentTime / (video.duration || 1)) * 100}%`));
});

/* ---------------------------------------------------------------- ad / thumbnail variants */
$$("[data-variants]").forEach((root) => {
  const panes = $$(".m-var", root);
  tabs(root, (_, i) => {
    panes.forEach((p, k) => p.classList.toggle("on", k === i));
    const v = $("video", panes[i]); if (v && !reduceMotion) v.play().catch(() => {});
  });
});

/* ---------------------------------------------------------------- before / after slider */
$$("[data-ba]").forEach((root) => {
  const input = $("input", root);
  const set = (v) => { root.style.setProperty("--pos", `${v}%`); input.value = v; };
  input.addEventListener("input", () => set(input.value));
  if (!reduceMotion) onView(root, () => {
    const keys = [[0, 50], [700, 22], [1500, 78], [2200, 50]];
    const t0 = performance.now();
    const step = (t) => {
      const e = t - t0;
      const i = keys.findIndex((k, n) => n < keys.length - 1 && e >= k[0] && e < keys[n + 1][0]);
      if (i === -1) { set(50); return; }
      const [a0, v0] = keys[i], [a1, v1] = keys[i + 1], k = (e - a0) / (a1 - a0), ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      set(Math.round(v0 + (v1 - v0) * ease));
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, 0.5);
});

/* ---------------------------------------------------------------- waveform: raw vs mixed */
$$("[data-wave]").forEach((root) => {
  const M = { raw: { lufs: "-23 LUFS", noise: "-41 dB", clarity: "62%" }, mix: { lufs: "-14 LUFS", noise: "-73 dB", clarity: "96%" } };
  tabs(root, (b) => {
    const mode = b.dataset.mode;
    root.classList.toggle("is-raw", mode === "raw"); root.classList.toggle("is-mix", mode === "mix");
    Object.entries(M[mode]).forEach(([k, v]) => { const el = $(`[data-m="${k}"]`, root); if (el) el.textContent = v; });
  });
});

/* ---------------------------------------------------------------- kinetic type */
$$("[data-kin]").forEach((root) => {
  const words = $$(".m-kin__words span", root);
  let i = 0, timer = 0;
  const show = () => { words.forEach((w, k) => { w.classList.remove("on"); void w.offsetWidth; if (k === i) w.classList.add("on"); }); };
  const start = () => { clearInterval(timer); show(); if (!reduceMotion) timer = setInterval(() => { i = (i + 1) % words.length; show(); }, 3000); };
  tabs(root, (b) => { root.classList.remove("is-bold", "is-minimal", "is-glitch"); root.classList.add(`is-${b.dataset.style}`); i = 0; start(); });
  onView(root, start);
});

/* ---------------------------------------------------------------- roadmap / checklist */
$$("[data-road]").forEach((root) => {
  const lists = $$(".m-road__list", root), boxes = $$("input", root), pct = $("[data-road-pct]", root), track = $(".m-road__track", root);
  tabs(root, (_, i) => lists.forEach((l, k) => (l.hidden = k !== i)));
  const update = () => { const p = Math.round((boxes.filter((b) => b.checked).length / boxes.length) * 100); pct.textContent = `${p}%`; track.style.setProperty("--p", `${p}%`); };
  boxes.forEach((b) => b.addEventListener("change", update));
  onView(root, () => { if (!boxes.some((b) => b.checked)) { lists[0] && $$("input", lists[0]).slice(0, 1).forEach((b) => (b.checked = true)); update(); } });
});

/* ---------------------------------------------------------------- search results climb */
$$("[data-serp]").forEach((root) => {
  const rows = $$(".m-serp__row", root), us = $(".m-serp__row--us", root), rank = $("[data-rank]", root);
  const climb = () => {
    const order = [us, ...rows.filter((r) => r !== us)];
    order.forEach((r, i) => r.style.setProperty("--pos", i));
    let n = 6;
    const tick = setInterval(() => { n -= 1; rank.textContent = n; if (n <= 1) clearInterval(tick); }, 380);
  };
  reduceMotion ? climb() : onView(root, () => setTimeout(climb, 400), 0.5);
});

/* ---------------------------------------------------------------- funnel before / after */
$$("[data-funnel]").forEach((root) => {
  const sets = { before: root.dataset.before.split(",").map(Number), after: root.dataset.after.split(",").map(Number) };
  const rows = $$(".m-funnel__row", root), lift = $("[data-funnel-lift]", root);
  const w = (v) => Math.max(4, Math.sqrt(v / 100) * 100).toFixed(1);
  const apply = (key) => {
    sets[key].forEach((v, i) => { $("b", rows[i]).style.setProperty("--w", `${w(v)}%`); $("em", rows[i]).textContent = `${v}%`; });
    const last = sets.after.length - 1;
    lift.textContent = key === "after" ? `${(sets.after[last] / sets.before[last]).toFixed(1)}× more people convert.` : "";
  };
  tabs(root, (b) => apply(b.dataset.set));
  if (!reduceMotion) onView(root, () => setTimeout(() => { $$(".tabs button", root)[1].click(); }, 900), 0.5);
});

/* ---------------------------------------------------------------- dashboards */
$$('[data-dash="lines"]').forEach((root) => {
  const line = $(".m-dash__line", root), area = $(".m-dash__area", root);
  const DATA = { 7: { pts: 7, seed: 2, kpi: ["$11.6k", "312", "3.8×"] }, 30: { pts: 15, seed: 5, kpi: ["$48.2k", "1,284", "4.1×"] }, 90: { pts: 24, seed: 9, kpi: ["$139k", "3,906", "4.4×"] } };
  const path = (n, seed) => {
    const pts = Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1);
      const y = 190 - (t * 120 + Math.sin(i * 1.3 + seed) * 18 + Math.sin(i * 0.5 + seed * 2) * 12) - 10;
      return [t * 600, Math.max(20, Math.min(200, y))];
    });
    const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
    return { line: d, area: `${d} L600 220 L0 220 Z` };
  };
  const apply = (key) => {
    const { pts, seed, kpi } = DATA[key], p = path(pts, seed);
    line.setAttribute("d", p.line); area.setAttribute("d", p.area);
    $$("[data-kpi]", root).forEach((el, i) => (el.textContent = kpi[i]));
  };
  tabs(root, (b) => apply(b.dataset.set));
  apply(30);
  const len = line.getTotalLength?.() || 1200;
  if (!reduceMotion) {
    line.style.strokeDasharray = len; line.style.strokeDashoffset = len;
    onView(root, () => { line.style.transition = "stroke-dashoffset 2.8s cubic-bezier(.2,.7,.2,1)"; line.style.strokeDashoffset = 0; setTimeout(() => { line.style.strokeDasharray = ""; line.style.strokeDashoffset = ""; line.style.transition = ""; }, 2900); });
  }
});
$$('[data-dash="bars"]').forEach((root) => {
  const rows = $$(".m-bars__row", root);
  const apply = (key) => {
    const vals = rows.map((r) => Number(r.dataset[key])), max = Math.max(...vals);
    rows.forEach((r, i) => { $("b", r).style.setProperty("--w", `${(vals[i] / max) * 100}%`); $("em", r).textContent = key === "reach" ? `${vals[i]}k` : `$${vals[i]}`; });
  };
  tabs(root, (b) => apply(b.dataset.set));
  apply("reach");
});
$$('[data-dash="kpis"]').forEach((root) => {
  const rows = $$("tbody tr", root);
  tabs(root, (b) => {
    const k = Number(b.dataset.set);
    rows.forEach((r) => {
      const v = r.dataset.v.split("|")[k], d = r.dataset.d.split("|")[k], cost = r.cells[0].textContent.startsWith("Cost");
      $("b", r).textContent = v;
      const chip = $(".m-delta", r); chip.textContent = d; chip.classList.toggle("is-down", d.startsWith("-") && !cost);
    });
  });
});
$$('[data-dash="rings"]').forEach((root) => {
  const rings = $$(".m-ring", root);
  const apply = (key) => rings.forEach((r) => { const v = Number(r.dataset[key]); r.style.setProperty("--v", v); $("b", r).textContent = v; });
  tabs(root, (b) => apply(b.dataset.set));
  if (!reduceMotion) onView(root, () => setTimeout(() => $$(".tabs button", root)[1].click(), 900), 0.5);
});

/* ---------------------------------------------------------------- browser frame views */
$$("[data-browser]").forEach((root) => {
  tabs(root, (b) => {
    [...root.classList].filter((c) => c.startsWith("is-")).forEach((c) => root.classList.remove(c));
    root.classList.add(`is-${b.dataset.view}`);
  });
});

/* ---------------------------------------------------------------- content calendar */
$$("[data-mcal]").forEach((root) => {
  const NAMES = { ig: "Instagram", tt: "TikTok", li: "LinkedIn", fb: "Facebook" };
  const day = $("[data-cal-day]", root), title = $("[data-cal-title]", root), meta = $("[data-cal-meta]", root);
  $$(".m-cal__day.has", root).forEach((b) => b.addEventListener("click", () => {
    $$(".m-cal__day", root).forEach((x) => x.classList.toggle("on", x === b));
    const [p, t, time] = b.dataset.post.split("|");
    day.textContent = `Day ${$("span", b).textContent}`; title.textContent = t; meta.textContent = `${NAMES[p]} · ${time}`;
  }));
});
$$("[data-heat]").forEach((root) => {
  const cells = $$(".m-heat__grid i", root), best = $("[data-best]", root);
  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], SLOTS = ["6am", "9am", "12pm", "3pm", "6pm", "9pm"];
  const PEAK = [[[2, 4], [3, 4], [6, 4]], [[4, 5], [5, 5], [1, 4]], [[1, 1], [2, 1], [3, 2]]];
  const apply = (p) => {
    let top = { v: -1 };
    cells.forEach((c) => {
      const r = Number(c.dataset.r), col = Number(c.dataset.c);
      const v = Math.min(1, PEAK[p].reduce((acc, [pr, pc]) => acc + Math.max(0, 1 - (Math.abs(pr - r) * 0.35 + Math.abs(pc - col) * 0.45)), 0) * 0.75 + ((r * 7 + col * 3 + p) % 5) * 0.03);
      c.style.setProperty("--v", v.toFixed(2)); c.classList.remove("best");
      c.title = `${DAYS[r]} ${SLOTS[col]}: ${Math.round(v * 100)}% active`;
      if (v > top.v) top = { v, c, r, col };
    });
    top.c.classList.add("best");
    best.textContent = `${DAYS[top.r]} at ${SLOTS[top.col]}`;
  };
  tabs(root, (b) => apply(Number(b.dataset.p)));
  apply(0);
});

/* ---------------------------------------------------------------- community chat */
$$("[data-chat]").forEach((root) => {
  const msgs = $$(".m-msg:not(.m-msg--typing)", root), typing = $(".m-msg--typing", root);
  let timers = [];
  const play = () => {
    timers.forEach(clearTimeout); timers = [];
    msgs.forEach((m) => m.classList.remove("on")); typing.classList.remove("on");
    let t = 300;
    msgs.forEach((m) => {
      const us = m.classList.contains("m-msg--us");
      if (us) { timers.push(setTimeout(() => { typing.classList.add("on"); m.before(typing); }, t)); t += 1700; }
      timers.push(setTimeout(() => { typing.classList.remove("on"); m.classList.add("on"); }, t));
      t += us ? 1100 : 1400;
    });
  };
  $("[data-chat-replay]", root).addEventListener("click", play);
  reduceMotion ? msgs.forEach((m) => m.classList.add("on")) : onView(root, play, 0.4);
});

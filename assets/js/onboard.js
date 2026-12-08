/* ==========================================================================
   MY SCALE MEDIA — onboard.js
   The plan page (plan.html) and the meeting page (book.html), markup in tools/flow.mjs. Loaded only there.
   - Reads the chosen plan from the address (?service=video-editing&plan=short-starter) and the price data in the
     page (#flow-data, built from tools/pricing.mjs), shows it in the plan summary and writes it into the form.
   - "Change" opens a picker with every service, package and price.
   - The forms go step by step, are checked here and again on the server (api/contact.php, tools/vercel/contact.js),
     which emails them to the business inbox and answers with a reference number.
   - book.html: meeting times come from the schedule in tools/flow.mjs (Pakistan time), are shown in the visitor's
     own time zone, and times already booked (when the database is connected) are taken off.
   - Contact details typed on one page fill the other for the rest of the visit (sessionStorage: this tab only).
   ========================================================================== */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const touch = matchMedia("(hover: none) and (pointer: coarse)").matches;
const DATA = (() => { try { return JSON.parse($("#flow-data")?.textContent || "null"); } catch { return null; } })();
const form = $("form[data-flow-form]");
if (DATA && form) init();

function init() {
  const KIND = form.dataset.flowForm; // "onboard" (plan.html) or "meeting" (book.html)
  const API = (document.body.dataset.base || "") + "api/contact.php";
  const STORE = "msm-flow";
  const SEND_FAILED = "Sorry, this couldn’t be sent right now. Please try again in a minute, or message us on WhatsApp.";
  const KEEP = ["name", "email", "whatsapp", "instagram", "company"]; // carried between the two pages
  const wrap = form.closest("[data-flow-wrap]");
  const params = new URLSearchParams(location.search);
  const svcBy = Object.fromEntries(DATA.services.map((s) => [s.slug, s]));
  const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.2 2.4 2.4 4.8-5"/></svg>';

  let stored = {};
  try { stored = JSON.parse(sessionStorage.getItem(STORE) || "{}") || {}; } catch {}
  const save = () => { try { sessionStorage.setItem(STORE, JSON.stringify(stored)); } catch {} };

  // The choice: from the address, else the one made earlier in this visit.
  let svc = svcBy[params.get("service")] || null;
  let opt = svc?.opts.find((o) => o.id === params.get("plan")) || null;
  if (!params.has("service") && svcBy[stored.service]) { svc = svcBy[stored.service]; opt = svc.opts.find((o) => o.id === stored.plan) || null; }
  if (svc) { stored.service = svc.slug; stored.plan = opt ? opt.id : ""; save(); }

  /* ------------------------------------------------------------ plan summary */
  const psum = $("[data-psum]");
  const F = (k) => $(`[data-f="${k}"]`, psum);
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "");
  const query = () => (svc ? `?service=${svc.slug}${opt ? `&plan=${opt.id}` : ""}` : "");
  const listItem = (text) => { const li = document.createElement("li"); li.innerHTML = CHECK; li.append(text); return li; };

  function renderSummary(swap) {
    F("service").textContent = svc ? svc.name : "Your plan";
    F("group").textContent = opt ? opt.group : "";
    F("name").textContent = opt ? opt.name : "Pick a plan";
    F("best").textContent = opt ? (opt.kind === "plan" ? opt.best : cap(opt.detail)) : "";
    F("priceRow").hidden = !opt;
    if (opt) { F("price").textContent = opt.price; F("unit").textContent = `/ ${opt.unit}`; }
    F("per").hidden = !opt?.per;
    F("per").textContent = opt?.per || "";
    const items = !opt ? [] : opt.kind === "plan" ? opt.items
      : [opt.range ? "The exact price depends on your brief. We confirm it with you before any work starts." : "", "Prices in US dollars. Terms and conditions apply."].filter(Boolean);
    $("summary span", F("more")).textContent = opt?.kind === "plan" ? "What’s included" : "Good to know";
    F("items").replaceChildren(...items.map(listItem));
    F("more").hidden = !items.length;
    F("empty").hidden = !!opt;
    // the form carries the choice
    form.elements.service.value = svc ? svc.name : "";
    form.elements.plan.value = opt ? opt.label : "";
    form.elements.plan_id.value = opt ? `${svc.slug}/${opt.id}` : "";
    form.elements.plan_price.value = opt ? `${opt.price} / ${opt.unit}` : "";
    // links to the other page and back to these prices
    $$("[data-flow-link]").forEach((l) => (l.href = l.dataset.flowLink + query()));
    $$("[data-back]").forEach((l) => (l.href = `pricing.html${svc ? "#" + svc.slug : ""}`));
    if (swap && !reduceMotion) { psum.classList.remove("is-swap"); void psum.offsetWidth; psum.classList.add("is-swap"); }
    stickSide();
  }

  // Desktop: the summary stays in view beside the form while it fits on the screen.
  const side = $(".ob__side");
  const stickSide = () => side?.classList.toggle("is-sticky", innerWidth > 960 && side.offsetHeight < innerHeight - 120);
  addEventListener("resize", stickSide);
  // Phones: the list of what's included starts closed, so the form is near the top.
  if (innerWidth <= 960) F("more").open = false;

  /* ------------------------------------------------------------ plan picker (a dialog) */
  const pick = $("[data-pick]"), pickList = $("[data-pick-list]", pick);
  let pickSvc = svc || DATA.services[0];
  const lenis = () => window.msm?.lenis;
  // Scrolls the page (only the page: never the card around it) so el is in view.
  const reveal = (el) => {
    const r = el.getBoundingClientRect();
    if (r.top >= 90 && r.bottom <= innerHeight - 20) return;
    const y = Math.max(0, r.top + scrollY - innerHeight / 2 + r.height / 2);
    lenis() ? lenis().scrollTo(y) : scrollTo({ top: y, behavior: reduceMotion ? "auto" : "smooth" });
  };
  function renderPick() {
    $$("[data-svc]", pick).forEach((b) => b.setAttribute("aria-checked", String(b.dataset.svc === pickSvc.slug)));
    const groups = [];
    pickSvc.opts.forEach((o) => { let g = groups.find((x) => x.name === o.group); if (!g) groups.push((g = { name: o.group, opts: [] })); g.opts.push(o); });
    pickList.replaceChildren(...groups.flatMap((g) => {
      const h = document.createElement("p"); h.className = "ppick__group"; h.textContent = g.name;
      return [h, ...g.opts.map((o) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "ppick__opt"; b.setAttribute("role", "radio");
        const on = svc === pickSvc && opt === o;
        b.setAttribute("aria-checked", String(on));
        b.innerHTML = `<span class="ppick__name"><b></b><small></small></span><span class="ppick__price"><b></b><small></small></span>`;
        b.querySelector(".ppick__name b").textContent = o.name;
        b.querySelector(".ppick__name small").textContent = o.kind === "plan" ? o.best : cap(o.detail);
        b.querySelector(".ppick__price b").textContent = o.price;
        b.querySelector(".ppick__price small").textContent = `/ ${o.unit}`;
        if (o.feat) b.classList.add("is-feat");
        b.addEventListener("click", () => choose(pickSvc, o));
        return b;
      })];
    }));
    pickList.scrollTop = 0;
    requestAnimationFrame(centerChip);
  }
  // Keeps the chosen service chip in view when the chip row scrolls sideways (phones).
  function centerChip() {
    const chip = $(`[data-svc="${pickSvc.slug}"]`, pick), row = chip?.parentElement;
    if (!row || row.scrollWidth <= row.clientWidth) return;
    const left = chip.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft - (row.clientWidth - chip.offsetWidth) / 2;
    row.scrollTo({ left, behavior: reduceMotion ? "auto" : "smooth" });
  }
  function choose(s, o) {
    svc = s; opt = o;
    stored.service = s.slug; stored.plan = o.id; save();
    history.replaceState(history.state, "", location.pathname + query());
    renderPick();
    setTimeout(() => { closePick(); renderSummary(true); if (KIND === "meeting" && at === steps.length - 1) renderReview(); }, reduceMotion ? 0 : 180);
  }
  function openPick() {
    pickSvc = svc || pickSvc;
    renderPick();
    pick.showModal ? pick.showModal() : pick.setAttribute("open", "");
    lenis()?.stop();
    $$("[data-pick-open]").forEach((b) => b.setAttribute("aria-expanded", "true"));
    ($('[aria-checked="true"].ppick__opt', pick) || $('[aria-checked="true"]', pick))?.focus({ preventScroll: false });
  }
  function closePick() { if (pick.open) pick.close ? pick.close() : pick.removeAttribute("open"); }
  pick.addEventListener("close", () => { lenis()?.start(); $$("[data-pick-open]").forEach((b) => b.setAttribute("aria-expanded", "false")); });
  pick.addEventListener("click", (e) => { if (e.target === pick) closePick(); }); // a click on the dimmed backdrop
  $$("[data-pick-open]").forEach((b) => b.addEventListener("click", openPick));
  $$("[data-pick-close]", pick).forEach((b) => b.addEventListener("click", closePick));
  $$("[data-svc]", pick).forEach((b) => b.addEventListener("click", () => { pickSvc = svcBy[b.dataset.svc]; renderPick(); }));

  /* ------------------------------------------------------------ checking the fields */
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function problem(el) {
    const v = el.value.trim();
    if (el.type === "checkbox") return el.required && !el.checked ? "Please tick this box to continue." : "";
    if (!v) return el.required ? "This field is required." : "";
    if (el.minLength > 0 && [...v].length < el.minLength) return `Please tell us a little more (at least ${el.minLength} characters).`;
    if (el.type === "email" && !EMAIL.test(v)) return "Please enter a valid email address.";
    if (el.type === "tel" && (!/^[+()\d\s.-]{7,40}$/.test(v) || v.replace(/\D/g, "").length < 7)) return "Please enter a valid WhatsApp number, with your country code.";
    if (el.name === "instagram" && !/^@?[A-Za-z0-9._]{1,30}$/.test(v) && !/instagram\.com\/[A-Za-z0-9._]+/i.test(v)) return "Please enter your Instagram handle (like @yourbrand) or profile link.";
    if (el.type === "url" && !/^(https?:\/\/)?[^\s/.]+(\.[^\s/.]+)+(\/\S*)?$/i.test(v)) return "Please enter a valid website address.";
    return "";
  }
  const errOf = (el) => el.closest(".field")?.querySelector(".field__err");
  function clearError(el) { el.classList.remove("is-invalid"); el.removeAttribute("aria-invalid"); const e = errOf(el); if (e) e.textContent = ""; }
  function validate(scope) {
    let first = null;
    $$("input, textarea", scope).forEach((el) => {
      if (el.disabled || el.type === "hidden" || el.closest(".hp") || el.closest("[data-require-one]")) return;
      const msg = problem(el), err = errOf(el);
      el.classList.toggle("is-invalid", !!msg);
      msg ? el.setAttribute("aria-invalid", "true") : el.removeAttribute("aria-invalid");
      if (err) err.textContent = msg;
      if (msg && !first) first = el;
    });
    $$("[data-require-one]", scope).forEach((g) => {
      if (g.closest("[hidden]")) return;
      const any = $$("input", g).some((i) => i.checked), err = g.parentElement.querySelector(".field__err");
      if (err) err.textContent = any ? "" : g.dataset.requireOne;
      g.classList.toggle("is-invalid", !any);
      if (!any && !first) first = $("input", g);
    });
    if (first) { first.focus({ preventScroll: true }); reveal(first.closest(".field") || first); }
    return !first;
  }
  form.addEventListener("input", (e) => {
    const el = e.target;
    if (el.classList.contains("is-invalid")) clearError(el);
    const g = el.closest("[data-require-one]");
    if (g) { g.classList.remove("is-invalid"); const err = g.parentElement.querySelector(".field__err"); if (err) err.textContent = ""; }
    if (KEEP.includes(el.name)) { stored[el.name] = el.value; save(); }
  });
  // what this visit already knows
  KEEP.forEach((k) => { const el = form.elements[k]; if (el && !el.value && stored[k]) el.value = stored[k]; });

  /* ------------------------------------------------------------ steps */
  const steps = $$(".obstep", form), marks = $$(".obsteps li", wrap);
  let at = 0;
  function show(i, dir = 1, user = true) {
    at = i;
    steps.forEach((s, k) => (s.hidden = k !== i));
    marks.forEach((m, k) => { m.classList.toggle("on", k === i); m.classList.toggle("done", k < i); k === i ? m.setAttribute("aria-current", "step") : m.removeAttribute("aria-current"); });
    const step = steps[i];
    if (user && !reduceMotion) { step.classList.remove("is-fwd", "is-back"); void step.offsetWidth; step.classList.add(dir > 0 ? "is-fwd" : "is-back"); }
    if (KIND === "meeting" && i === steps.length - 1) renderReview();
    if (!user) return;
    const top = wrap.getBoundingClientRect().top;
    if (top < 70) { const y = top + scrollY - 96; lenis() ? lenis().scrollTo(y) : scrollTo({ top: y, behavior: reduceMotion ? "auto" : "smooth" }); }
    const h = $("h2", step); h.tabIndex = -1; h.focus({ preventScroll: true });
  }
  const stepOk = (i) => (KIND === "meeting" && i === 0 ? slotOk() : validate(steps[i]));
  $$("[data-next]", form).forEach((b) => b.addEventListener("click", () => { if (stepOk(at)) show(at + 1, 1); }));
  $$("[data-prev]", form).forEach((b) => b.addEventListener("click", () => show(at - 1, -1)));

  /* ------------------------------------------------------------ sending */
  const status = (msg, cls = "") => $$(".form__status", form).forEach((s) => { s.className = "form__status" + (cls ? " " + cls : ""); s.textContent = msg; });
  const newRef = () => { const a = new Uint8Array(4); crypto.getRandomValues(a); return "MSM-" + Array.from(a, (x) => x.toString(36).padStart(2, "0")).join("").slice(0, 6).toUpperCase(); };
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (at < steps.length - 1) { if (stepOk(at)) show(at + 1, 1); return; } // Enter in a field: next step
    if (!validate(steps[at]) || (KIND === "meeting" && !slotOk())) return;
    const fd = new FormData(form);
    if (fd.get("website")) return; // honeypot: bots fill the hidden field
    if (KIND === "meeting") fd.set("timezone", TZ);
    if (!location.protocol.startsWith("http")) return status("Open the website through its web address (http://…) to send this form.", "err");
    const btn = $('[type="submit"]', form);
    btn.disabled = true; btn.classList.add("is-loading");
    status(KIND === "meeting" ? "Booking your meeting…" : "Sending your details…");
    const statusEl = $(".form__status", steps[at]) || $(".form__status", form);
    window.msm?.hideFallback?.(statusEl);
    // Nothing could be saved or emailed: say so, and offer the same details on WhatsApp (main.js makes the button).
    const offerWhatsApp = (msg) => { status(msg || SEND_FAILED, "err"); window.msm?.whatsappFallback?.(statusEl, emailFields(fd, "")); };
    const backup = (ref) => window.msm?.sendBackup?.(emailFields(fd, ref)) || Promise.resolve(false);
    // The server couldn't deliver it: try the backup email (main.js) before showing the WhatsApp button.
    const rescue = async (msg) => { const ref = newRef(); if (await backup(ref)) return finish(ref); offerWhatsApp(msg); };
    try {
      const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 35000);
      let res = null;
      try { res = await fetch(API, { method: "POST", body: fd, headers: { Accept: "application/json" }, signal: ctrl.signal }); }
      catch (err) { if (ctrl.signal.aborted) throw err; res = null; }
      finally { clearTimeout(timer); }
      const data = res && (res.headers.get("content-type") || "").includes("application/json") ? await res.json().catch(() => null) : null;
      if (data?.ok) { // saved; if the email didn't go out (yet), the backup sends it too
        const ref = data.ref || newRef();
        if (data.emailed === false) backup(ref);
        return finish(ref, data.confirm === true);
      }
      if (data && res.status === 409 && KIND === "meeting") { // someone booked this time a moment ago
        booked.add(+selected); selected = null; form.elements.slot_iso.value = "";
        renderDays(); show(0, -1); slotError(data.message || "That time was just booked. Please pick another one.");
        return status("");
      }
      if (data?.errors?.slot && KIND === "meeting") { // the time is no longer on offer
        selected = null; form.elements.slot_iso.value = "";
        renderDays(); show(0, -1); slotError(data.errors.slot);
        return status("");
      }
      if (!res || data?.fallback || res.status >= 500) return await rescue(data?.message);
      if (data) { const moved = showServerErrors(data.errors); return status(moved ? "" : data.message || SEND_FAILED, moved ? "" : "err"); }
      if (res.status !== 404 && res.status !== 405) return await rescue();
      // No form server here (a static host): the backup email, else FormSubmit directly, like main.js does.
      const ref = newRef();
      if (await backup(ref)) return finish(ref);
      const inbox = window.msm?.formInbox;
      if (!inbox) return offerWhatsApp();
      postToFormSubmit(inbox, emailFields(fd, ref));
      finish(ref);
    } catch (err) {
      console.error("[flow]", err);
      await rescue(); // no answer in time (the server may have it already; a second email beats a lost request)
    } finally { btn.disabled = false; btn.classList.remove("is-loading"); }
  });

  // The server checks every field again. Its messages go under the fields they are about. Returns true when that
  // meant going back to an earlier step (the general message would be out of sight there).
  function showServerErrors(errors) {
    let best = null;
    for (const [k, msg] of Object.entries(errors || {})) {
      const el = form.elements[k === "phone" ? "whatsapp" : k];
      if (!el || !el.closest || el.type === "hidden") continue;
      el.classList.add("is-invalid"); el.setAttribute("aria-invalid", "true");
      const err = errOf(el); if (err) err.textContent = msg;
      const i = steps.findIndex((st) => st.contains(el));
      if (i >= 0 && (!best || i < best.i)) best = { i, el };
    }
    if (!best) return false;
    const moved = best.i !== at;
    if (moved) show(best.i, -1);
    best.el.focus({ preventScroll: true }); reveal(best.el.closest(".field") || best.el);
    return moved;
  }

  // Static hosting only: the same email rows the server builds (tools/vercel/contact.js, onboardRows/meetingRows).
  function emailFields(fd, ref) {
    const g = (k) => fd.getAll(k).map((v) => String(v).trim()).filter(Boolean).join(", ");
    const or = (k) => g(k) || "Not provided";
    const base = { _template: "table", _captcha: "false", _replyto: g("email") };
    if (KIND === "meeting") {
      const t = selected;
      return { ...base, _subject: `Meeting booked: ${pkLong(t)} — ${g("name")}`, reference: ref, meeting_time_pakistan: `${pkLong(t)} (Pakistan time)`,
        meeting_time_client: `${fLong.format(t)}, ${fTime.format(t)} (${TZ.replace(/_/g, " ") || "visitor's time"})`, platform: or("platform"), service: or("service"), plan: or("plan"), price: or("plan_price"),
        name: g("name"), email: g("email"), whatsapp: or("whatsapp"), company: or("company"), topics: or("message") };
    }
    return { ...base, _subject: `New onboarding: ${g("plan") || g("service") || "no plan picked"} — ${g("name")}`, reference: ref, service: or("service"), plan: or("plan"), price: or("plan_price"),
      name: g("name"), email: g("email"), whatsapp: g("whatsapp"), instagram: g("instagram"), company_or_brand: g("company"), website: or("link"), project_description: g("message") };
  }
  function postToFormSubmit(inbox, fields) {
    const name = "formsubmit-" + Date.now();
    const frame = Object.assign(document.createElement("iframe"), { name, title: "Form delivery", hidden: true });
    const f = Object.assign(document.createElement("form"), { method: "POST", action: "https://formsubmit.co/" + inbox, target: name, hidden: true });
    f.acceptCharset = "UTF-8";
    for (const [k, v] of Object.entries(fields)) f.appendChild(Object.assign(document.createElement("input"), { type: "hidden", name: k, value: v }));
    document.body.append(frame, f);
    f.submit();
  }

  /* ------------------------------------------------------------ done */
  function finish(ref, confirmed = false) {
    try { window.gtag?.("event", "generate_lead", { form_name: KIND }); } catch {}
    status("");
    const done = $("[data-done]", wrap), first = (form.elements.name.value.trim().split(/\s+/)[0] || "").slice(0, 40);
    const rows = [["Reference", ref]];
    if (KIND === "meeting") {
      const t = selected, end = new Date(+t + DATA.schedule.minutes * 60000), platform = form.elements.platform.value, email = form.elements.email.value.trim();
      $("[data-done-lead]", done).textContent = `${first ? `Thanks, ${first}. ` : ""}See you on ${fLong.format(t)} at ${fTime.format(t)}, your time.`;
      rows.push(["When", `${fLong.format(t)}, ${fTime.format(t)} – ${fTime.format(end)}`]);
      if (!samePk) rows.push(["Pakistan time", pkLong(t)]);
      rows.push(["Meet on", platform], ["Plan", opt ? `${opt.label}, ${opt.price} / ${opt.unit}` : "Not picked yet"]);
      $("[data-done-note]", done).textContent = platform === "WhatsApp call"
        ? `We’ll call you on WhatsApp at ${form.elements.whatsapp.value.trim()} at that time.${confirmed ? ` A confirmation is on its way to ${email}.` : ""} Need a different time? Message us on WhatsApp or email us.`
        : `We’ll send the ${platform} link to ${email} before the call.${confirmed ? " A confirmation email is on its way to you now." : ""} Need a different time? Message us on WhatsApp or email us.`;
      calendarLinks(t, end, platform, ref);
    } else {
      $("[data-done-lead]", done).textContent = `${first ? `Thanks, ${first}. ` : ""}Your details${opt ? ` for the ${opt.label}` : ""} are with our team.`;
      rows.push(["Plan", opt ? opt.label : "Not picked yet"]);
      if (opt) rows.push(["Price", `${opt.price} / ${opt.unit}`]);
      rows.push(["Brand", form.elements.company.value.trim()]);
      const note = $("[data-confirm-note]", done); if (note) note.hidden = !confirmed;
    }
    $("[data-done-sum]", done).replaceChildren(...rows.map(([k, v]) => { const d = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = k; dd.textContent = v; d.append(dt, dd); return d; }));
    form.hidden = true;
    marks.forEach((m) => { m.classList.remove("on"); m.classList.add("done"); m.removeAttribute("aria-current"); });
    done.hidden = false;
    done.classList.add("is-on");
    const top = wrap.getBoundingClientRect().top + scrollY - 96;
    if (wrap.getBoundingClientRect().top < 70) lenis() ? lenis().scrollTo(top) : scrollTo({ top, behavior: reduceMotion ? "auto" : "smooth" });
    done.focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------ meeting times (book.html) */
  const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  const S = DATA.schedule;
  const offMin = (([, sign, h, m]) => (sign === "-" ? -1 : 1) * (+h * 60 + +m))(S.offset.match(/([+-])(\d\d):(\d\d)/));
  const samePk = new Date().getTimezoneOffset() === -offMin;
  // the visitor's own 12 or 24 hour clock, with English day and month names like the rest of the site
  const h12 = (() => { try { const hc = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hourCycle; return !hc || hc === "h12" || hc === "h11"; } catch { return true; } })();
  const fTime = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", hour12: h12 });
  const fPkTime = new Intl.DateTimeFormat("en-US", { timeZone: S.zone, hour: "numeric", minute: "2-digit", hour12: h12 });
  const fLong = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" });
  const fPkDay = new Intl.DateTimeFormat("en-US", { timeZone: S.zone, weekday: "short", month: "short", day: "numeric" });
  const pkLong = (t) => `${fPkDay.format(t)}, ${fPkTime.format(t)} ${S.label}`;
  let booked = new Set(), selected = null, day = null, dayMap = new Map();
  const daysEl = $("[data-days]", form), slotsEl = $("[data-slots]", form);
  const slotError = (msg) => { const e = $("[data-slot-err]", form); if (e) e.textContent = msg; };
  function slotOk() {
    if (selected && form.elements.slot_iso.value) return true;
    slotError("Please pick a day and a time.");
    if (slotsEl) reveal(slotsEl);
    return false;
  }

  // Every meeting start in the next S.days_ahead days (Pakistan calendar), later than S.leadHours from now.
  function allSlots() {
    const now = Date.now(), earliest = now + S.leadHours * 3600e3, pk = new Date(now + offMin * 60000), out = [];
    for (let d = 0; d <= S.days_ahead; d++) {
      const date = new Date(Date.UTC(pk.getUTCFullYear(), pk.getUTCMonth(), pk.getUTCDate() + d));
      if (!S.days.includes(date.getUTCDay())) continue;
      const ymd = date.toISOString().slice(0, 10);
      for (let h = S.first; h <= S.last; h++) {
        const t = Date.parse(`${ymd}T${String(h).padStart(2, "0")}:00:00${S.offset}`);
        if (t >= earliest) out.push(t);
      }
    }
    return out;
  }
  const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

  function renderDays() {
    dayMap = new Map();
    allSlots().forEach((t) => { const k = dayKey(t); if (!dayMap.has(k)) dayMap.set(k, []); dayMap.get(k).push(t); });
    const open = (k) => dayMap.get(k).filter((t) => !booked.has(t)).length;
    if (!day || !dayMap.has(day) || !open(day)) day = [...dayMap.keys()].find((k) => open(k)) || null;
    daysEl.replaceChildren(...[...dayMap.keys()].map((k) => {
      const t = dayMap.get(k)[0], d = new Date(t), n = open(k), b = document.createElement("button");
      b.type = "button"; b.className = "dday"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(k === day)); b.dataset.day = k;
      b.disabled = !n;
      b.innerHTML = `<span class="dday__dow"></span><b class="dday__num"></b><span class="dday__mon"></span><small class="dday__n"></small>`;
      b.querySelector(".dday__dow").textContent = d.toLocaleDateString("en-US", { weekday: "short" });
      b.querySelector(".dday__num").textContent = d.getDate();
      b.querySelector(".dday__mon").textContent = d.toLocaleDateString("en-US", { month: "short" });
      b.querySelector(".dday__n").textContent = n ? `${n} open` : "Full";
      b.setAttribute("aria-label", `${fLong.format(t)}, ${n ? `${n} times open` : "fully booked"}`);
      b.addEventListener("click", () => { day = k; $$(".dday", daysEl).forEach((x) => x.setAttribute("aria-checked", String(x === b))); renderSlots(true); });
      return b;
    }));
    renderSlots(false);
    navState();
    requestAnimationFrame(() => { const b = $('.dday[aria-checked="true"]', daysEl); if (b) daysEl.scrollLeft = b.offsetLeft - (daysEl.clientWidth - b.offsetWidth) / 2; navState(); });
  }
  function renderSlots(animate) {
    if (!day) { slotsEl.innerHTML = '<p class="tslots__empty">No times are open right now. Message us on WhatsApp and we’ll find one.</p>'; return; }
    const list = dayMap.get(day), parts = [["Morning", (h) => h < 12], ["Afternoon", (h) => h >= 12 && h < 17], ["Evening", (h) => h >= 17]];
    slotsEl.replaceChildren(...parts.map(([label, test]) => {
      const ts = list.filter((t) => test(new Date(t).getHours()));
      if (!ts.length) return null;
      const g = document.createElement("div"); g.className = "tslots__group";
      const p = document.createElement("p"); p.className = "tslots__label"; p.textContent = label;
      const grid = document.createElement("div"); grid.className = "tslots__grid"; grid.setAttribute("role", "radiogroup"); grid.setAttribute("aria-label", `${label} times`);
      ts.forEach((t, i) => {
        const b = document.createElement("button"), taken = booked.has(t);
        b.type = "button"; b.className = "tslot"; b.setAttribute("role", "radio"); b.style.setProperty("--i", i);
        b.setAttribute("aria-checked", String(+selected === t)); b.disabled = taken;
        b.innerHTML = "<b></b><small></small>";
        b.querySelector("b").textContent = fTime.format(t);
        b.querySelector("small").textContent = taken ? "Booked" : samePk ? "" : `${fPkTime.format(t)} ${S.label}`;
        if (!b.querySelector("small").textContent) b.querySelector("small").remove();
        b.setAttribute("aria-label", `${fTime.format(t)}${taken ? ", booked" : ""}${samePk || taken ? "" : `, ${fPkTime.format(t)} Pakistan time`}`);
        b.addEventListener("click", () => {
          selected = new Date(t); form.elements.slot_iso.value = selected.toISOString();
          $$(".tslot", slotsEl).forEach((x) => x.setAttribute("aria-checked", String(x === b)));
          slotError("");
          const pickedEl = $("[data-slot-picked]", form);
          if (pickedEl) pickedEl.textContent = `${fLong.format(t)} at ${fTime.format(t)}`;
        });
        grid.appendChild(b);
      });
      g.append(p, grid);
      return g;
    }).filter(Boolean));
    if (animate && !reduceMotion) { slotsEl.classList.remove("is-swap"); void slotsEl.offsetWidth; slotsEl.classList.add("is-swap"); }
  }
  // the day strip's arrows (it also scrolls by touch or trackpad)
  const navBtns = $$("[data-days-nav]", form);
  const navState = () => { if (!daysEl) return; const max = daysEl.scrollWidth - daysEl.clientWidth - 2; navBtns.forEach((b) => (b.disabled = b.dataset.daysNav < 0 ? daysEl.scrollLeft <= 2 : daysEl.scrollLeft >= max)); };
  navBtns.forEach((b) => b.addEventListener("click", () => daysEl.scrollBy({ left: Number(b.dataset.daysNav) * daysEl.clientWidth * 0.8, behavior: reduceMotion ? "auto" : "smooth" })));
  daysEl?.addEventListener("scroll", navState, { passive: true });

  async function loadBooked() {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 6000);
    try {
      const res = await fetch(`${API}?slots=1`, { headers: { Accept: "application/json" }, cache: "no-store", signal: ctrl.signal });
      const d = (res.headers.get("content-type") || "").includes("application/json") ? await res.json() : null;
      if (d?.ok && Array.isArray(d.booked)) {
        booked = new Set(d.booked.map((s) => Date.parse(s)).filter(Number.isFinite));
        if (selected && booked.has(+selected)) { selected = null; form.elements.slot_iso.value = ""; }
        renderDays();
      }
    } catch {} finally { clearTimeout(timer); }
  }

  function renderReview() {
    const dl = $("[data-review]", form), t = selected;
    const rows = [
      ["When", t ? `${fLong.format(t)}, ${fTime.format(t)}${samePk ? "" : ` (your time) · ${pkLong(t)}`}` : "", 0],
      ["Meet on", form.elements.platform.value, 1],
      ["Plan", opt ? `${opt.label}, ${opt.price} / ${opt.unit}` : "Not picked yet. We’ll help you choose.", -1],
      ["Name", form.elements.name.value.trim(), 1],
      ["Email", form.elements.email.value.trim(), 1],
      ["WhatsApp", form.elements.whatsapp.value.trim(), 1],
    ];
    if (form.elements.company.value.trim()) rows.push(["Brand", form.elements.company.value.trim(), 1]);
    dl.replaceChildren(...rows.map(([k, v, step]) => {
      const d = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = k; dd.textContent = v; d.append(dt, dd);
      const edit = document.createElement("button"); edit.type = "button"; edit.className = "obreview__edit"; edit.textContent = "Change";
      edit.setAttribute("aria-label", `Change ${k.toLowerCase()}`);
      edit.addEventListener("click", () => (step < 0 ? openPick() : show(step, -1)));
      d.appendChild(edit);
      return d;
    }));
  }

  // "Add to Google Calendar" and a calendar file for Apple Calendar or Outlook, made here in the browser.
  function calendarLinks(start, end, platform, ref) {
    const utc = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const title = "Meeting with My Scale Media";
    const details = `${platform} call${opt ? ` about the ${opt.label}` : ""}. We’ll send the meeting link before the call. Reference ${ref}.`;
    const g = $("[data-gcal]", wrap), ics = $("[data-ics]", wrap);
    if (g) g.href = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${utc(start)}/${utc(end)}&details=${encodeURIComponent(details)}`;
    const esc = (s) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => "\\" + m).replace(/\n/g, "\\n");
    const file = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//My Scale Media//Meeting//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
      `UID:${ref}@myscalemedia.com`, `DTSTAMP:${utc(new Date())}`, `DTSTART:${utc(start)}`, `DTEND:${utc(end)}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(details)}`,
      "BEGIN:VALARM", "TRIGGER:-PT15M", "ACTION:DISPLAY", `DESCRIPTION:${esc(title)}`, "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    if (ics) ics.href = URL.createObjectURL(new Blob([file], { type: "text/calendar;charset=utf-8" }));
  }

  /* ------------------------------------------------------------ start */
  if (KIND === "meeting") {
    const tzEl = $("[data-tz]", form);
    if (tzEl) tzEl.textContent = samePk ? "Times are in Pakistan time (PKT)." : `Times are in your time zone${TZ ? ` (${TZ.split("/").pop().replace(/_/g, " ")})` : ""}. Our team is in Pakistan (PKT, UTC+5).`;
    renderDays();
    loadBooked();
  }
  renderSummary(false);
  if (!opt && !params.has("service") && KIND === "onboard") setTimeout(openPick, reduceMotion ? 0 : 500); // nothing picked yet: start with the picker
  show(0, 1, false);
}

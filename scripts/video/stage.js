// Compositor: builds every visual of the timeline in DATA (written by render.mjs into data.js) and
// draws frame t on window.render(t). Deterministic: no timers, no CSS animations.
(() => {
  const D = window.DATA;
  const root = document.getElementById("root");
  const stage = document.getElementById("stage");
  const $ = (id) => document.getElementById(id);
  document.body.classList.toggle("square", D.mode === "square");
  root.style.setProperty("--top", `${D.top}px`);
  if (D.dryRun) {
    // Every frame of a rehearsal carries the mark (Addendum 11-dic (b) §A.1).
    const m = document.createElement("div");
    m.textContent = "DRY RUN · NOT REAL RESULTS";
    // in the top bar, between the brand and the attribution, so it never covers a title
    Object.assign(m.style, { position: "absolute", left: "50%", top: D.mode === "main" ? `${Math.round(D.top / 2)}px` : `${D.H - 34}px`, transform: "translate(-50%, -50%)", zIndex: "9999", background: "#ff6b6b", color: "#06080c", font: `700 ${D.mode === "main" ? 32 : 26}px 'Space Grotesk', sans-serif`, padding: "6px 22px", borderRadius: "10px", letterSpacing: "2px", whiteSpace: "nowrap" });
    root.appendChild(m);
  }
  const W = D.W, H = D.H, SH = H - D.top;
  const SAFE = D.safe; // in stage coordinates
  const FADE = 0.32;
  const BAND = D.mode === "main" ? 200 : 0; // opaque strip behind the subtitles in web / graph scenes
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const lerp = (a, b, k) => a + (b - a) * k;
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const el = (tag, cls, html, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };
  const intf = (n) => Math.round(n).toLocaleString("en-US");
  const usdShort = (n) => (n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `$${Math.round(n / 1e6)}M` : `$${intf(n)}`);

  /** Fade/slide-in of an element at time `at` (seconds, local). */
  function appear(e, lt, at, len = 0.5, dy = 30) {
    const k = ease(clamp((lt - at) / len));
    e.style.opacity = k;
    e.style.transform = `translateY(${(1 - k) * dy}px)`;
  }
  const mark = (v, name, fallback) => (v.marks && typeof v.marks[name] === "number" ? v.marks[name] : fallback);

  // ---------- cursor ----------
  const cursor = $("cursor");
  const ripples = [];
  function setCursor(x, y, show) {
    cursor.style.display = show ? "block" : "none";
    cursor.style.left = `${x - 6}px`;
    cursor.style.top = `${y + D.top - 4}px`;
  }
  function ripple(x, y, k) {
    let r = ripples.find((q) => !q.used);
    if (!r) { r = { e: el("div", "ripple", undefined, root) }; ripples.push(r); }
    r.used = true;
    const size = 20 + 90 * k;
    Object.assign(r.e.style, { display: "block", left: `${x - size / 2}px`, top: `${y + D.top - size / 2}px`, width: `${size}px`, height: `${size}px`, opacity: 1 - k });
  }

  // ---------- web shots: image + camera + highlight + cursor ----------
  function camFor(rect, boost, p) {
    const [rx, ry, rw, rh] = rect;
    const sw = SAFE.x1 - SAFE.x0, sh = SAFE.y1 - SAFE.y0;
    let s = Math.min(1.7, (sw * 0.92) / rw, (sh * 0.86) / rh) * boost;
    s = clamp(s, 0.8, 2.1); // 0.8 keeps 12 px CSS text (36 px at DSF 3) ≥ 28 px on screen
    s *= 1 + 0.045 * p; // slow push-in during the hold
    const cx = rx + rw / 2;
    let cy = ry + rh / 2;
    const half = (sh * 0.45) / s;
    if (rh / 2 > half) cy = lerp(ry + half, ry + rh - half, ease(p)); // taller than the frame: pan down
    return { s, cx, cy };
  }
  const blend = (a, b, k) => ({ s: lerp(a.s, b.s, k), cx: lerp(a.cx, b.cx, k), cy: lerp(a.cy, b.cy, k) });
  const toStage = (c, x, y) => ({ x: (SAFE.x0 + SAFE.x1) / 2 + (x - c.cx) * c.s, y: (SAFE.y0 + SAFE.y1) / 2 + (y - c.cy) * c.s });

  function webVisual(v, box) {
    const shot = v.shot;
    const cam = el("div", "cam", undefined, box);
    const imgs = (shot.seq || [{ chars: 0, file: shot.file }]).map((s) => {
      const im = el("img", null, undefined, cam);
      im.src = s.file;
      im.width = shot.w; im.height = shot.h;
      return { chars: s.chars, im };
    });
    const hl = el("div", "hl", undefined, cam);
    const dur = v.end - v.start;
    // Holds: one per focus box, repeated with a closer zoom so that no hold lasts more than ~4.5 s.
    let holds = v.holds;
    if (!holds) {
      // "panel>part": camera on the panel's full width around `part`, highlight on `part`.
      const foci = (v.focus || []).map((n) => {
        const [a, b] = n.split(">");
        const A = shot.rects[a], B = b ? shot.rects[b] : null;
        if (!A || (b && !B)) return null;
        return B ? { rect: [A[0], B[1] - 90, A[2], B[3] + 180], hlRect: B } : { rect: A };
      }).filter(Boolean);
      if (!foci.length) foci.push({ rect: [0, 0, shot.w, shot.h] });
      const k = Math.max(foci.length, Math.ceil(dur / 4.4));
      holds = [];
      for (let j = 0; j < k; j++) holds.push({ ...foci[j % foci.length], boost: Math.floor(j / foci.length) % 2 ? 1.12 : 1, hl: true, from: (j * dur) / k, to: ((j + 1) * dur) / k });
    }
    const TR = 0.85;
    function state(lt) {
      let j = holds.findIndex((h) => lt < h.to);
      if (j < 0) j = holds.length - 1;
      const h = holds[j];
      const inHold = lt - h.from;
      const p = clamp(inHold / (h.to - h.from));
      let c = camFor(h.rect, h.boost, p);
      const prev = j > 0 ? camFor(holds[j - 1].rect, holds[j - 1].boost, 1) : { ...camFor(h.rect, h.boost * 0.86, 0) };
      const k = ease(clamp(inHold / TR));
      if (k < 1) c = blend(prev, c, k);
      return { j, h, c, inHold, p, k };
    }
    function cursorTarget(h, c) {
      const [rx, ry, rw, rh] = h.cursorAt || h.hlRect || h.rect;
      const pt = toStage(c, rx + rw * (h.cursorAt ? 0.5 : 0.88), ry + Math.min(rh * 0.5, 90));
      return { x: clamp(pt.x, 60, W - 80), y: clamp(pt.y, 40, SH - 230) };
    }
    return (lt) => {
      const { j, h, c, inHold, k } = state(lt);
      cam.style.transform = `translate(${(SAFE.x0 + SAFE.x1) / 2 - c.cx * c.s}px, ${(SAFE.y0 + SAFE.y1) / 2 - c.cy * c.s}px) scale(${c.s})`;
      // highlight
      const hr = h.hlRect || h.rect;
      const ho = h.hl ? ease(clamp((inHold - 0.55) / 0.35)) : 0;
      Object.assign(hl.style, { left: `${hr[0] - 14}px`, top: `${hr[1] - 14}px`, width: `${hr[2] + 28}px`, height: `${hr[3] + 28}px`, borderWidth: `${5 / c.s}px`, opacity: ho });
      // images (typing sequence)
      if (imgs.length > 1) {
        const typed = v.typing ? Math.round(v.typing.len * clamp((lt - v.typing.from) / (v.typing.to - v.typing.from))) : imgs.at(-1).chars;
        let best = imgs[0];
        for (const x of imgs) if (x.chars <= typed) best = x;
        for (const x of imgs) x.im.style.visibility = x === best ? "visible" : "hidden";
      }
      // cursor
      const to = cursorTarget(h, c);
      const from = j > 0 ? cursorTarget(holds[j - 1], camFor(holds[j - 1].rect, holds[j - 1].boost, 1)) : { x: to.x + 160, y: to.y + 120 };
      const ck = ease(clamp(inHold / 0.8));
      const cx = lerp(from.x, to.x, ck), cy = lerp(from.y, to.y, ck);
      setCursor(cx, cy, true);
      if (h.click !== undefined) {
        const rk = (lt - h.click) / 0.5;
        if (rk >= 0 && rk <= 1) ripple(cx + 6, cy + 4, rk);
      }
      return { url: shot.url, band: true };
    };
  }

  function typingVisual(v, box) {
    const shot = v.shot, dur = v.end - v.start;
    const r = shot.rects;
    const all = [0, 0, shot.w, shot.h];
    v.typing = { len: shot.mint.length, from: dur * 0.2, to: dur * 0.72 };
    v.holds = [
      { rect: all, boost: 1, hl: false, from: 0, to: dur * 0.2, cursorAt: r.input, click: dur * 0.14 },
      { rect: r.form || all, boost: 1.05, hl: true, hlRect: r.input, from: dur * 0.2, to: dur * 0.76, cursorAt: r.input },
      { rect: r.form || all, boost: 1.2, hl: true, hlRect: r.button, from: dur * 0.76, to: dur, cursorAt: r.button, click: dur * 0.86 },
    ].filter((h) => h.rect);
    return webVisual(v, box);
  }

  // ---------- entity map: the page's own SVG, re-drawn spoke by spoke ----------
  function graphVisual(v, box) {
    const dur = v.end - v.start;
    const sq = D.mode === "square";
    const title = el("div", "gtitle", `${esc(v.symbol)} <span class="mute">· top holders, linked by who funded them</span>`, box);
    if (sq) title.style.left = "40px";
    const wrap = el("div", "graphwrap", v.shot.svg, box);
    const svg = wrap.querySelector("svg");
    svg.removeAttribute("class");
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    while (svg.firstChild) g.appendChild(svg.firstChild);
    svg.appendChild(g);
    const bb = g.getBBox();
    const pad = 40;
    const vb = { x: bb.x - pad, y: bb.y - pad - 20, w: bb.width + 2 * pad, h: bb.height + 2 * pad + 20 };
    svg.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    const area = sq ? { x0: 40, y0: 100, x1: W - 40, y1: SH - 270 } : { x0: 60, y0: 90, x1: W - 600, y1: SH - BAND - 10 };
    const scale = Math.min((area.x1 - area.x0) / vb.w, (area.y1 - area.y0) / vb.h);
    const pw = vb.w * scale, ph = vb.h * scale;
    Object.assign(svg.style, { width: `${pw}px`, height: `${ph}px`, display: "block" });
    Object.assign(wrap.style, { left: `${area.x0 + (area.x1 - area.x0 - pw) / 2}px`, top: `${area.y0 + (area.y1 - area.y0 - ph) / 2}px`, transformOrigin: "50% 50%" });
    svg.querySelectorAll("text").forEach((t) => { t.setAttribute("font-size", String(40 / scale)); t.setAttribute("font-family", "JetBrains Mono, monospace"); });
    const circles = [...svg.querySelectorAll("circle")];
    const hubs = [...svg.querySelectorAll("rect")];
    hubs.forEach((r) => { r.setAttribute("stroke-width", String(3 / scale)); });
    const lines = [...svg.querySelectorAll("line")].map((ln) => {
      const x1 = +ln.getAttribute("x1"), y1 = +ln.getAttribute("y1"), x2 = +ln.getAttribute("x2"), y2 = +ln.getAttribute("y2");
      const len = Math.hypot(x2 - x1, y2 - y1);
      let best = null, bd = Infinity;
      for (const c of circles) { const d = Math.hypot(+c.getAttribute("cx") - x2, +c.getAttribute("cy") - y2); if (d < bd) { bd = d; best = c; } }
      const ang = (Math.atan2(y2 - y1, x2 - x1) + Math.PI * 2.5) % (Math.PI * 2);
      ln.setAttribute("stroke-dasharray", `${len} ${len}`);
      ln.setAttribute("stroke-width", String(2.4 / scale));
      ln.setAttribute("stroke-opacity", "0.9");
      return { ln, len, ang, c: bd < 30 ? best : null };
    }).sort((a, b) => a.ang - b.ang);
    const linked = new Set(lines.map((l) => l.c).filter(Boolean));
    circles.forEach((c) => { c.dataset.r = String(Math.max(+c.getAttribute("r"), 8 / Math.max(scale / 2, 1))); c.setAttribute("stroke-width", String(2 / scale)); });
    const texts = [...svg.querySelectorAll("text")];
    const r0 = v.reveal[0] * dur, r1 = v.reveal[1] * dur;
    const N = Math.max(1, lines.length);
    const each = Math.min(0.6, Math.max(0.25, ((r1 - r0) / N) * 3));
    let callouts = [];
    if (!sq && v.callouts?.length) {
      const cbox = el("div", "callouts", undefined, box);
      callouts = v.callouts.map((t) => el("div", "callout", esc(t), cbox));
    }
    const legend = el("div", "legend", `<span><span class="teal">◯</span> top-40 wallet</span><span><span class="teal">◆</span> shared first funder</span>`, box);
    if (sq) legend.style.left = "40px";
    return (lt) => {
      const z = 1 + 0.07 * clamp(lt / dur);
      wrap.style.transform = `scale(${z})`;
      hubs.forEach((r) => { r.style.opacity = ease(clamp((lt - r0 + 0.3) / 0.4)); });
      lines.forEach((l, i) => {
        const ti = r0 + ((r1 - r0 - each) * i) / N;
        const p = ease(clamp((lt - ti) / each));
        l.ln.setAttribute("stroke-dashoffset", String(l.len * (1 - p)));
        l.ln.style.opacity = p > 0 ? 1 : 0;
        if (l.c) {
          const k = clamp((p - 0.75) / 0.25);
          l.c.style.opacity = k;
          l.c.setAttribute("r", String(+l.c.dataset.r * (k < 1 ? 0.4 + 0.9 * k : 1 + 0.25 * Math.max(0, 1 - (lt - ti - each) / 0.4))));
        }
      });
      circles.forEach((c) => { if (!linked.has(c)) c.style.opacity = 0.6 * ease(clamp((lt - r0) / 0.6)); });
      texts.forEach((t) => { t.style.opacity = ease(clamp((lt - r1) / 0.5)); });
      callouts.forEach((c, i) => appear(c, lt, r0 + (r1 - r0) * (0.25 + (0.75 * i) / Math.max(1, callouts.length)), 0.5, 24));
      appear(legend, lt, 0.2);
      setCursor(0, 0, false);
      return { url: v.shot.url, band: true };
    };
  }

  // ---------- cards ----------
  function cardShell(box) {
    const card = el("div", "card", undefined, box);
    const inner = el("div", "inner", undefined, card);
    return { card, inner };
  }
  const zoomCard = (inner, lt, dur) => { inner.style.transform = `scale(${1 + 0.035 * clamp(lt / dur)})`; };
  const counter = (e, from, to, lt, at, len, fmt, log = false) => {
    const k = ease(clamp((lt - at) / len));
    const v = log && from > 0 && to > 0 ? Math.exp(lerp(Math.log(from), Math.log(to), k)) : lerp(from, to, k);
    e.textContent = fmt(v);
  };

  function hookCard(v, box) {
    const dur = v.end - v.start;
    const { inner } = cardShell(box);
    const kick = el("div", "kicker", `${esc(v.date)} · a Solana token`, inner);
    const stats = el("div", "stats", undefined, inner);
    const mk = (label) => { const s = el("div", "stat", undefined, stats); const val = el("div", "v num", "", s); el("div", "l", label, s); return { s, val }; };
    const a = v.holders !== null ? mk("holders") : null;
    const b = v.top10 !== null ? mk("held by the top 10") : null;
    const c = v.fdv ? mk("valuation (FDV)") : null;
    const stamp = v.verdict ? el("div", "stamp", `<span class="muted">Every holder checker:</span> ✓ ${esc(v.verdict)}`, inner) : null;
    const t = { a: mark(v, "holders", 0.6), b: mark(v, "top10", 2.2), c: mark(v, "fdv", 3.8), st: mark(v, "stamp", dur * 0.65) };
    return (lt) => {
      zoomCard(inner, lt, dur);
      appear(kick, lt, -1);
      // The holder count is on screen from frame 0 (the thumbnail of the video); it pulses when spoken.
      // The other figures start counting a little before their word is spoken and land on it.
      if (a) { appear(a.s, lt, -1); a.val.textContent = intf(v.holders); const q = clamp((lt - t.a + 0.3) / 0.7); a.val.style.textShadow = `0 0 ${Math.round(40 * Math.sin(Math.PI * q))}px rgba(94,242,214,.7)`; }
      if (b) { appear(b.s, lt, t.b - 1.0); counter(b.val, 0, v.top10, lt, t.b - 1.0, 1.0, (x) => `${x.toFixed(1)}%`); }
      if (c) { appear(c.s, lt, t.c - 1.0); counter(c.val, 0, v.fdv, lt, t.c - 1.0, 1.1, usdShort); }
      if (stamp) { appear(stamp, lt, t.st - 0.2, 0.45, 0); stamp.style.transform = `scale(${1 + 0.25 * (1 - ease(clamp((lt - t.st + 0.2) / 0.45)))})`; }
      setCursor(0, 0, false);
    };
  }

  function afterCard(v, box) {
    const dur = v.end - v.start;
    const { inner } = cardShell(box);
    const when = v.hours !== null ? (v.hours < 72 ? `${v.hours} hours later` : `${Math.round(v.hours / 24)} days later`) : "Later";
    const kick = el("div", "kicker", `${esc(when)}${v.date ? ` · ${esc(v.date)}` : ""} · the same token, ${esc(v.symbol)}`, inner);
    const r1 = el("div", "row", undefined, inner); r1.style.marginTop = "50px";
    const f0 = el("div", "big num", v.fdvScan !== null ? usdShort(v.fdvScan) : "", r1);
    el("div", "arrow", "→", r1);
    const f1 = el("div", "big num amber glowa", "", r1);
    const fl = el("div", "sub", "valuation (FDV, CoinGecko)", inner); fl.style.fontSize = "36px";
    const r2 = el("div", "row", undefined, inner); r2.style.marginTop = "40px";
    const h0 = el("div", "num", v.holdersScan !== null ? `${intf(v.holdersScan)} holders` : "", r2); h0.style.fontSize = "64px";
    el("div", "arrow", "→", r2).style.fontSize = "64px";
    const h1 = el("div", "num amber", "", r2); h1.style.fontSize = "64px";
    const tag = el("div", "h1 teal glow", "Wallets aren't people.", inner); tag.style.marginTop = "60px"; tag.style.fontSize = "96px";
    const t = { f: mark(v, "fdv", 1.0), p: mark(v, "people", dur * 0.7) };
    return (lt) => {
      zoomCard(inner, lt, dur);
      appear(kick, lt, 0.05);
      appear(r1, lt, 0.2); appear(fl, lt, 0.3);
      if (v.fdvNow !== null) counter(f1, v.fdvScan, v.fdvNow, lt, t.f - 0.8, 1.6, usdShort, true);
      appear(r2, lt, t.f + 0.8);
      if (v.holdersNow !== null) counter(h1, v.holdersScan, v.holdersNow, lt, t.f + 0.8, 1.2, (x) => `${intf(x)}`);
      appear(tag, lt, t.p - 0.2, 0.5, 40);
      setCursor(0, 0, false);
    };
  }

  function studyCard(v, box) {
    const dur = v.end - v.start;
    const { inner } = cardShell(box);
    const tag = el("div", "chip amberb tag", esc(v.tag), box.firstChild);
    const kick = el("div", "kicker", `The study · cohort frozen ${esc(v.t0)}`, inner);
    const r = el("div", "row", undefined, inner); r.style.marginTop = "30px";
    const n = el("div", "big num teal glow", "0", r);
    el("div", "h1", "new launchpad tokens", r).style.marginTop = "0";
    const hy = el("div", undefined, `${v.hypotheses.map((h) => `<span class="chip tealb mono">${h}</span>`).join(" ")} <span class="sub" style="display:inline">${esc(v.hypLabel || "pre-registered before any outcome")}</span>`, inner); hy.style.marginTop = "34px";
    const sy = v.synthetic ? el("div", "row", `<div class="big num amber glowa" style="white-space:nowrap;flex-shrink:0">${v.synthetic.n}<span class="mute" style="font-size:80px"> / ${v.synthetic.of}</span></div><div class="h1" style="margin-top:0;font-size:52px">${v.synLabel || "one entity holds 20+ of<br>the 40 largest wallets"}</div>`, inner) : null;
    if (sy) sy.style.marginTop = "50px";
    const eng = el("div", "chip mono", esc(v.engineLine), inner); eng.style.marginTop = "34px"; eng.style.color = "var(--text)";
    const t = { c: mark(v, "cohort", 1.5), h: mark(v, "hyp", 4), s: mark(v, "syn", dur * 0.6) };
    return (lt) => {
      zoomCard(inner, lt, dur);
      appear(kick, lt, 0.05); appear(tag, lt, 0.3, 0.5, 0);
      appear(r, lt, t.c - 1.0); counter(n, 0, v.cohort, lt, t.c - 1.0, 1.2, intf);
      appear(hy, lt, t.h - 1.2);
      if (sy) appear(sy, lt, t.s - 0.6);
      appear(eng, lt, (sy ? t.s : t.h) + 0.6);
      setCursor(0, 0, false);
    };
  }

  // Bar chart of deaths k/n; one or more groups side by side (e.g. registered engine v1 | v1.2 exploratory).
  // A group with `mark` appears when that mark is spoken.
  function barsCard(v, box) {
    const dur = v.end - v.start;
    const { inner } = cardShell(box);
    const ti = el("div", "h1", esc(v.title), inner); ti.style.fontSize = "60px";
    const su = el("div", "sub", `<span class="chip ${v.tag.includes("prelim") ? "amberb" : "tealb"}" style="margin-right:18px">${esc(v.tag)}</span>${esc(v.sub || "")}`, inner);
    const wrap = el("div", "bgroups", undefined, inner);
    const all = v.groups.flatMap((g) => g.bars);
    const max = Math.max(...all.map((b) => b.k / b.n), 0.01);
    const groups = v.groups.map((g) => {
      const ge = el("div", "bgroup", undefined, wrap);
      ge.style.flex = String(Math.max(2, g.bars.length));
      const head = g.title ? el("div", "ghead", `${esc(g.title)}${g.chip ? ` <span class="chip amberb" style="font-size:28px;padding:4px 14px">${esc(g.chip)}</span>` : ""}`, ge) : null;
      const bars = el("div", "bars", undefined, ge);
      if (v.foot) bars.style.height = "250px";
      const color = g.accent === "hidden" ? "var(--hidden)" : "var(--ray)";
      const items = g.bars.map((b) => {
        const bar = el("div", "bar", undefined, bars);
        // pct: the share dead, rounded, with k/n under the label (Addendum 11-dic §1.3)
        const val = el("div", "val", v.pct ? `${Math.round((100 * b.k) / b.n)}%` : `${b.k}/${b.n}`, bar);
        const bb = el("div", "b", undefined, bar); bb.style.background = color;
        el("div", "lab", v.pct ? `${esc(b.label)} <span style="color:var(--text)">${b.k}/${b.n}</span>` : esc(b.label), bar);
        // 12-dic (d) §2: the median return beside the bar, only while the median sentence is said
        // above the share dead, in the bar's column (the label under the bar is absolutely placed)
        const note = b.note ? el("div", undefined, esc(b.note), bar) : null;
        if (note) {
          bar.insertBefore(note, val);
          Object.assign(note.style, { opacity: 0, fontSize: "32px", marginBottom: "6px", whiteSpace: "nowrap", fontFamily: '"JetBrains Mono", monospace', color: "var(--text)", fontWeight: "700" });
        }
        return { val, bb, note, h: (b.k / b.n / max) * (v.foot ? 190 : 300) }; // shorter bars leave room for the definition line
      });
      return { ge, head, items, at: g.mark ? mark(v, g.mark, 0) : 0 };
    });
    // H3 carries /report's literal definition of death, on one line (11-dic (b) §B.4); other charts none.
    const foot = el("div", "sub", esc(v.foot || ""), inner); foot.style.marginTop = "70px"; foot.style.whiteSpace = "nowrap"; foot.style.fontSize = "32px";
    return (lt) => {
      zoomCard(inner, lt, dur);
      appear(ti, lt, 0.05); appear(su, lt, 0.2);
      groups.forEach((g) => {
        appear(g.ge, lt, g.at - 0.2, 0.5, 0);
        g.items.forEach((it, i) => {
          const k = ease(clamp((lt - g.at - 0.4 - i * 0.12) / 0.8));
          it.bb.style.height = `${it.h * k}px`;
          it.val.style.opacity = clamp((lt - g.at - 0.9 - i * 0.12) / 0.4);
          if (it.note) {
            const nIn = mark(v, "noteIn", Infinity), nOut = mark(v, "noteOut", Infinity);
            it.note.style.opacity = String(Math.min(clamp((lt - nIn) / 0.35), clamp((nOut - lt) / 0.35)));
          }
        });
      });
      appear(foot, lt, 1.5);
      setCursor(0, 0, false);
    };
  }

  // The registered tests: one row per test with its Holm-adjusted p, or "no result yet". No verdicts.
  function testsCard(v, box) {
    const dur = v.end - v.start;
    const { inner } = cardShell(box);
    el("div", "chip amberb tag", esc(v.tag), box.firstChild);
    const ti = el("div", "kicker", esc(v.title), inner);
    const rows = v.rows.map((r) => el("div", "vrow", `<span class="id">${esc(r.id)}</span><span>${esc(r.claim)}</span><span class="${r.sig === true ? "teal" : "mute"} mono" style="font-size:36px">${esc(r.value)}${r.sig === true ? " · significant" : r.sig === false ? " · not significant" : ""}</span>`, inner));
    if (rows.length > 3) rows.forEach((r) => { r.style.fontSize = "36px"; r.style.padding = "16px 0"; });
    rows[0] && (rows[0].style.marginTop = "36px");
    const sum = v.summary ? el("div", "h1", esc(v.summary), inner) : null;
    if (sum) { sum.style.fontSize = "48px"; sum.style.marginTop = "36px"; }
    return (lt) => {
      zoomCard(inner, lt, dur);
      appear(ti, lt, 0.05);
      rows.forEach((r, i) => appear(r, lt, 0.3 + i * Math.min(0.6, (dur - 1) / rows.length)));
      if (sum) appear(sum, lt, 0.6 + rows.length * 0.4);
      setCursor(0, 0, false);
    };
  }

  // Scene 6 (11-dic (c) §1.4, (d) §4): full width, CoinGecko on the left and Solana RPC on the right; each route
  // appears as the voice names it, its use under it.
  function sourcesCard(v, box) {
    const dur = v.end - v.start;
    const { inner } = cardShell(box);
    const ti = el("div", "kicker", "Under the hood", inner);
    const cols = el("div", "row", undefined, inner);
    Object.assign(cols.style, { alignItems: "flex-start", gap: "80px", marginTop: "22px" });
    const col = (flex) => { const c = el("div", undefined, undefined, cols); Object.assign(c.style, { flex, minWidth: "0" }); return c; };
    const left = col("1.35"), right = col("1");
    const head = (html, parent) => { const e = el("div", "h1", html, parent); Object.assign(e.style, { fontSize: "46px", marginTop: "0" }); return e; };
    const row = (path, use, parent) => {
      const e = el("div", "item", `<div class="mono teal" style="white-space:nowrap">${esc(path)}</div><div class="mute" style="font-size:30px">${esc(use)}</div>`, parent);
      Object.assign(e.style, { fontSize: "34px", padding: "10px 0", lineHeight: "1.25" });
      return e;
    };
    const counts = v.nCg ? `<div class="mute" style="font-size:30px;white-space:nowrap;margin-top:6px">${v.nCg} endpoints in the code${v.nOnchain ? ` · ${v.nOnchain} on-chain` : ""}</div>` : "";
    const cgHead = head(`CoinGecko API${counts}`, left);
    const cg = v.cg.map(([p, u]) => row(p, u, left));
    const rpcHead = head(`Solana RPC${v.nCg ? '<div class="mute" style="font-size:30px;white-space:nowrap;margin-top:6px">first funders and the full holder list</div>' : ""}`, right);
    const rpc = v.rpc.map(([p, u]) => row(p, u, right));
    const tCg = v.cg.map((_, i) => mark(v, `cg${i}`, 0.6 + i * 1.6));
    const tRpcHead = mark(v, "rpc", dur * 0.7);
    const tRpc = v.rpc.map((_, i) => mark(v, `rpc${i}`, tRpcHead + 0.3 + i * 1.2));
    return (lt) => {
      zoomCard(inner, lt, dur);
      appear(ti, lt, 0.05); appear(cgHead, lt, 0.2);
      cg.forEach((e, i) => appear(e, lt, tCg[i] - 0.15, 0.4, 16));
      appear(rpcHead, lt, 0.35); // both headings from the start: the frame is never half empty
      rpc.forEach((e, i) => appear(e, lt, tRpc[i] - 0.15, 0.4, 16));
      setCursor(0, 0, false);
    };
  }

  function rigorCard(v, box) {
    const dur = v.end - v.start, m = v.m || {};
    const { inner } = cardShell(box);
    const merging = [m.s1Relays, m.s1Direct, m.twoSignal].filter(Boolean);
    const per = merging.length && merging.every((x) => x.n === merging[0].n) ? ` · ${merging[0].n} per type` : "";
    const ti = el("div", "kicker", `Merging links audited by hand${per}`, inner);
    const r = el("div", "row", undefined, inner); r.style.marginTop = "30px";
    const big = el("div", "big num teal glow", "", r);
    el("div", "h1", "relay funding<br><span class='mute' style='font-size:44px'>links checked, links correct</span>", r).style.marginTop = "0";
    const f = (x) => (x ? `${x.k}/${x.n}` : "n/a");
    const merge = el("div", "sub", `Also merge: one funder creating new wallets <span class="teal mono">${f(m.s1Direct)}</span> · two independent signals <span class="teal mono">${f(m.twoSignal)}</span>`, inner); merge.style.fontSize = "38px"; merge.style.marginTop = "40px";
    const weak = el("div", "box", `<h2 class="amber">Failed the audit: shown, never merge on their own</h2><div class="item">direct token transfer <span class="amber mono">${f(m.s2Direct)}</span> · common token sender <span class="amber mono">${f(m.s2Common)}</span> · launch block <span class="amber mono">${f(m.s3)}</span></div>`, inner);
    weak.style.marginTop = "44px";
    const t = { w: mark(v, "weak", dur * 0.5) };
    return (lt) => {
      zoomCard(inner, lt, dur);
      appear(ti, lt, 0.05);
      appear(r, lt, 0.3);
      if (m.s1Relays) counter(big, 0, m.s1Relays.k, lt, 0.4, 1.4, (x) => `${Math.round(x)}/${m.s1Relays.n}`);
      appear(merge, lt, 1.6);
      appear(weak, lt, t.w - 0.2);
      setCursor(0, 0, false);
    };
  }

  function closeCard(v, box) {
    const dur = v.end - v.start;
    const { inner, card } = cardShell(box);
    card.style.alignItems = "center"; card.style.textAlign = "center";
    const a = el("div", "big glow", `<span class="teal">Holder X-Ray</span>`, inner);
    const b = el("div", "h1", "Wallets aren't people.", inner); b.style.fontSize = "80px"; b.style.marginTop = "30px";
    const c = el("div", "mono", `${esc(v.url)}`, inner); c.style.fontSize = "48px"; c.style.marginTop = "56px";
    const d = el("div", "sub mono", `${esc(v.repo)} · open source (MIT)`, inner); d.style.fontSize = "36px";
    const e = el("div", "sub", `<img src="assets/coingecko-logo-dark.png" style="height:44px;vertical-align:middle;margin-right:14px">Data by Coingecko API · ${esc(v.handle)}`, inner); e.style.fontSize = "36px"; e.style.marginTop = "34px";
    const t = { b: mark(v, "b", 1.5), c: mark(v, "c", 3) };
    return (lt) => {
      zoomCard(inner, lt, dur);
      appear(a, lt, 0.05, 0.6, 20);
      appear(c, lt, t.b - 0.4); appear(d, lt, t.b - 0.1); appear(e, lt, t.b + 0.2);
      appear(b, lt, t.c - 0.2);
      setCursor(0, 0, false);
    };
  }

  // Full-screen question, readable from its first frame ("Is this rare?").
  function questionCard(v, box) {
    const dur = v.end - v.start;
    const { inner, card } = cardShell(box);
    card.style.alignItems = "center"; card.style.textAlign = "center";
    const q = el("div", "big glow", esc(v.text), inner); q.style.fontSize = D.mode === "square" ? "120px" : "190px";
    const sub = v.sub ? el("div", "sub", esc(v.sub), inner) : null;
    if (sub) { sub.style.fontSize = "44px"; sub.style.marginTop = "40px"; }
    return (lt) => {
      inner.style.transform = `scale(${1.04 + 0.05 * clamp(lt / Math.max(dur, 1))})`;
      if (sub) appear(sub, lt, 0.4);
      setCursor(0, 0, false);
    };
  }

  // Price line of a token page's chart data (CoinGecko 4 h closes), drawn left to right, with dated markers:
  // the scan, the day the home page showed it as still live, and the crash (Addendum 11-dic §1.2).
  function priceCard(v, box) {
    const dur = v.end - v.start;
    const { inner } = cardShell(box);
    const ti = el("div", "h1", `${esc(v.symbol)} <span class="mute" style="font-size:.6em">· price, as on its page (CoinGecko, 4 h closes)</span>`, inner); ti.style.fontSize = "60px";
    const CW = 1560, CH = 520, P = { l: 20, r: 40, t: 70, b: 20 };
    const pts = v.series.filter((d) => d[1] > 0);
    const t0 = pts[0][0], t1 = pts.at(-1)[0];
    const ymax = Math.max(...pts.map((d) => d[1])) * 1.08;
    const X = (t) => P.l + ((t - t0) / Math.max(1, t1 - t0)) * (CW - P.l - P.r);
    const Y = (p) => P.t + (1 - p / ymax) * (CH - P.t - P.b);
    const path = pts.map((d, i) => `${i ? "L" : "M"}${X(d[0]).toFixed(1)},${Y(d[1]).toFixed(1)}`).join("");
    const wrap = el("div", undefined, undefined, inner); wrap.style.marginTop = "30px"; wrap.style.position = "relative";
    wrap.innerHTML = `<svg width="${CW}" height="${CH}" viewBox="0 0 ${CW} ${CH}" style="display:block;background:var(--panel2);border:1px solid var(--line);border-radius:24px">
      <path d="${path}" fill="none" stroke="#c9d3e0" stroke-width="4" stroke-linejoin="round"/></svg>`;
    const line = wrap.querySelector("path");
    const len = line.getTotalLength();
    line.style.strokeDasharray = `${len} ${len}`;
    const near = (t) => pts.reduce((b, d) => (Math.abs(d[0] - t) < Math.abs(b[0] - t) ? d : b));
    const marker = (m, cls, place) => {
      if (!m || m.at < t0 || (m.at > t1 && place !== "aboveleft")) return null;
      const at = Math.min(m.at, t1); // the end-of-line label sits on the line's last point
      const x = X(at), y = Y(near(at)[1]);
      const e = el("div", undefined, undefined, wrap);
      Object.assign(e.style, { position: "absolute", left: `${x}px`, top: "0px", height: `${CH}px`, width: "0px" });
      e.innerHTML = `<div style="position:absolute;left:-2px;top:${P.t - 20}px;bottom:${P.b}px;border-left:4px dashed var(${cls === "amber" ? "--hidden" : "--mute"})"></div>
        <div style="position:absolute;left:-14px;top:${y - 14}px;width:28px;height:28px;border-radius:50%;background:var(${cls === "amber" ? "--hidden" : "--mute"})"></div>
        <div class="${cls}" style="position:absolute;${place === "left" || place === "aboveleft" ? "right:18px;text-align:right" : "left:18px"};top:${place === "below" ? y + 26 : place === "aboveleft" ? y - 96 : P.t - 64}px;white-space:nowrap;font-size:34px;line-height:1.25${place === "aboveleft" ? ";background:var(--panel2);padding:4px 12px;border-radius:10px;z-index:2" : ""}">${m.html}</div>`;
      return { e, x };
    };
    const ms = {
      scan: marker(v.scan && { at: v.scan.at, html: esc(v.scan.label) }, "mute", "below"), // under its dot: clear of the "shown" label
      shown: marker({ at: v.shown.at, html: `${esc(v.shown.label)}<br><b class="num">${esc(v.shown.value)}</b>` }, "amber", "left"),
      drop: marker(v.drop && { at: v.drop.at, html: `<b class="num">${esc(v.drop.value)}</b>` }, "amber", "aboveleft"), // at the end of the line
    };
    const foot = el("div", "sub", "Daily CoinGecko snapshots for the FDV figures; the line is the token page's own price chart data.", inner); foot.style.marginTop = "26px"; foot.style.fontSize = "30px";
    const tShown = mark(v, "shown", dur * 0.35), tDrop = mark(v, "drop", dur * 0.75);
    return (lt) => {
      zoomCard(inner, lt, dur);
      appear(ti, lt, 0.05);
      // the line reaches the "shown" marker as it is spoken, and the crash as "down" is spoken
      const xs = ms.shown?.x ?? CW * 0.6, xd = ms.drop?.x ?? CW;
      const px = lt < tShown ? lerp(P.l, xs, ease(clamp(lt / Math.max(0.5, tShown)))) : lerp(xs, CW, ease(clamp((lt - tShown) / Math.max(0.5, tDrop - tShown))));
      const frac = clamp((px - P.l) / (CW - P.l - P.r));
      line.style.strokeDashoffset = String(len * (1 - frac));
      for (const [k, m] of Object.entries(ms)) if (m) m.e.style.opacity = px >= m.x - 2 ? ease(clamp((lt - (k === "shown" ? tShown - 0.3 : k === "drop" ? tDrop - 0.3 : 0.3)) / 0.4)) : 0;
      void xd;
      appear(foot, lt, 0.8);
      setCursor(0, 0, false);
    };
  }

  // Thumbnail: the checker's figures in grey against the entity in orange, with the entity map fully drawn.
  function contrastCard(v, box) {
    const { inner } = cardShell(box);
    const row = el("div", "row", undefined, inner); row.style.alignItems = "center"; row.style.gap = "40px";
    const txt = el("div", undefined, undefined, row); txt.style.flex = "0 0 880px";
    el("div", "kicker", `${esc(v.symbol)} · a Solana token`, txt);
    const l = el("div", "num mute", esc(v.left).split(" · ").map((x) => `<span style="white-space:nowrap">${x}</span>`).join("<br>"), txt); Object.assign(l.style, { fontSize: "64px", marginTop: "36px", lineHeight: "1.15" });
    el("div", "sub", "what a holder checker sees", txt).style.fontSize = "34px";
    const r = el("div", "num amber glowa", esc(v.right), txt); Object.assign(r.style, { fontSize: "92px", marginTop: "56px", lineHeight: "1.08", fontWeight: "700" });
    el("div", "sub", "what Holder X-Ray sees · probable common control", txt).style.fontSize = "34px";
    const wrap = el("div", "graphwrap", v.shot.svg, row);
    Object.assign(wrap.style, { position: "relative", left: "auto", top: "auto" });
    const svg = wrap.querySelector("svg");
    svg.removeAttribute("class");
    return (lt) => {
      if (!svg.dataset.fit) {
        const bb = svg.getBBox(), pad = 30;
        svg.setAttribute("viewBox", `${bb.x - pad} ${bb.y - pad} ${bb.width + 2 * pad} ${bb.height + 2 * pad}`);
        const sc = Math.min(820 / (bb.width + 2 * pad), 760 / (bb.height + 2 * pad));
        Object.assign(svg.style, { width: `${(bb.width + 2 * pad) * sc}px`, height: `${(bb.height + 2 * pad) * sc}px`, display: "block" });
        svg.querySelectorAll("text").forEach((t) => t.remove());
        svg.querySelectorAll("line").forEach((ln) => { ln.setAttribute("stroke-width", String(2.4 / sc)); ln.setAttribute("stroke-opacity", "0.9"); });
        svg.querySelectorAll("circle").forEach((c) => c.setAttribute("stroke-width", String(2 / sc)));
        svg.dataset.fit = "1";
      }
      void lt;
      setCursor(0, 0, false);
    };
  }

  const builders = { question: questionCard, web: webVisual, typing: typingVisual, graph: graphVisual, hook: hookCard, after: afterCard, study: studyCard, bars: barsCard, tests: testsCard, price: priceCard, contrast: contrastCard, sources: sourcesCard, rigor: rigorCard, close: closeCard };
  const vis = D.visuals.map((v, i) => {
    const box = el("div", "vis", undefined, stage);
    box.style.zIndex = String(i + 1);
    const draw = builders[v.type](v, box); // built while visible: the graph needs getBBox()
    box.style.display = "none";
    return { v, box, draw };
  });

  // ---------- text layers ----------
  const subs = $("subs"), note = $("note"), url = $("url"), caption = $("caption"), band = $("band");
  band.style.height = `${BAND}px`;
  const active = (list, t) => (list || []).find((s) => t >= s.start && t < s.end);
  function textLayer(e, item, html) {
    if (!item) { e.style.display = "none"; e.dataset.k = ""; return; }
    e.style.display = "block";
    if (e.dataset.k !== html) { e.innerHTML = html; e.dataset.k = html; }
  }

  window.render = (t) => {
    ripples.forEach((r) => { r.used = false; r.e.style.display = "none"; });
    let topInfo = null;
    // Drawn bottom to top, so the visual on top decides the cursor and the URL.
    vis.forEach((x, i) => {
      const next = vis[i + 1];
      const on = t >= x.v.start && t < (next ? next.v.start + FADE : x.v.end + 1);
      x.box.style.display = on ? "block" : "none";
      if (!on) return;
      x.box.style.opacity = i === 0 ? 1 : ease(clamp((t - x.v.start) / FADE));
      topInfo = x.draw(t - x.v.start) || null;
    });
    band.style.display = BAND && topInfo?.band ? "block" : "none";
    url.innerHTML = topInfo?.url ? esc(topInfo.url).replace(/^([^/]+)/, "<b>$1</b>") : "";
    url.style.visibility = topInfo?.url ? "visible" : "hidden";
    const s = active(D.subs, t);
    textLayer(subs, s, s ? esc(s.text).replace(/\n/g, "<br>") : "");
    const n = active(D.notes, t);
    note.style.display = n ? "flex" : "none";
    const c = active(D.captions, t);
    textLayer(caption, c, c ? `<span>${esc(c.text)}</span>` : "");
    return true;
  };
  window.ready = async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; }))));
    return true;
  };
})();

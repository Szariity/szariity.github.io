// "Built live": a swarm of tiny agent cursors that put the home page together in front of you.
// They fly in, drag out a box for each panel, type every headline and sweep in each paragraph.
//
// Everything is already in the HTML (so search engines and screen readers get the full page).
// This only hides pieces with opacity until a cursor "builds" them. It is switched on by the
// small inline script in <head>, which skips it for reduced motion and back/forward visits.
// Press Escape to finish everything at once. Tabbing onto a piece reveals it straight away.
import { sfx } from "./sound.js";

const root = document.documentElement;
const enabled = root.classList.contains("bld");

const done = new WeakMap(); // element -> promise that resolves once it is built
/** Resolves when the element has been built (right away if the effect is off or it isn't managed). */
export function built(el) { return (el && done.get(el)) || Promise.resolve(); }

if (enabled) start();

function start() {
  const SECTIONS = [".nav", ".hero", ".about", ".projects", ".contact"];
  const RULES = [
    [".eyebrow", "type"],
    ["h1, h2", "type"],
    [".lead", "wipe"],
    [".nav__brand, .nav__links, .hero__scroll, .btn, .switch, .about__card, .card, .marquee", "box"],
  ];
  const AGENTS = [
    ["glass", "#c99cff"], ["wallmap", "#ff5fd2"], ["delve", "#f2b15c"],
    ["chatdeck", "#62d86b"], ["mousebridge", "#38c6ff"], ["tandem", "#5b8def"],
    ["discord", "#7b86ff"], ["declare", "#e9c46a"],
  ];
  const small = innerWidth < 700;

  // The build replaces the old fade-up reveal on this page.
  document.querySelectorAll(".reveal").forEach((el) => el.classList.remove("reveal"));

  // ---------- Find everything to build ----------
  const ALL = RULES.map((r) => r[0]).join(",");
  const targets = [];
  const byEl = new Map();
  for (const sel of SECTIONS) {
    const sec = document.querySelector(sel);
    if (!sec) continue;
    const found = sec.matches(ALL) ? [sec] : [...sec.querySelectorAll(ALL)];
    for (const el of found) {
      if (targets.some((t) => t.kind === "box" && t.el.contains(el))) continue; // a box brings its contents along
      const kind = RULES.find(([s]) => el.matches(s))[1];
      let resolve;
      const t = { el, kind, done: false, queued: false, promise: new Promise((r) => (resolve = r)) };
      t.resolve = resolve;
      targets.push(t); byEl.set(el, t); done.set(el, t.promise);
      el.classList.add("bld-wait");
    }
  }
  root.classList.add("bld-ready");

  // ---------- Overlay with the agents ----------
  const layer = document.createElement("div");
  layer.className = "bld-layer"; layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);
  const ARROW = `<svg viewBox="0 0 16 20" width="16" height="20"><path d="M1.2 1.2v15.6l4.1-3.7 2.7 6 2.6-1.1-2.7-5.9h5.4z"/></svg>`;
  const agents = AGENTS.slice(0, small ? 6 : 8).map(([name, c], i) => {
    const el = document.createElement("div");
    el.className = "bld-agent"; el.style.setProperty("--c", c);
    el.innerHTML = `${ARROW}<span>${name}</span>`;
    layer.append(el);
    return { el, c, i, x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, k: 0.09, on: false, busy: false, leaveT: 0, box: null };
  });

  // ---------- One animation loop for every agent ----------
  const STEP = 1000 / 60;
  let running = false, last = 0, acc = 0, skipAll = false;
  const waiters = new Set(); // { a, resolve }
  const frames = new Set();  // per-frame callbacks while a job is drawing

  function wake() { if (!running) { running = true; last = performance.now(); acc = 0; requestAnimationFrame(loop); } }
  function loop(now) {
    acc = Math.min(acc + (now - last), 100); last = now;
    while (acc >= STEP) {
      acc -= STEP;
      for (const a of agents) {
        if (!a.on) continue;
        // A soft spring: quick to start, settles without much wobble.
        a.vx = (a.vx + (a.tx - a.x) * a.k) * 0.7;
        a.vy = (a.vy + (a.ty - a.y) * a.k) * 0.7;
        a.x += a.vx; a.y += a.vy;
      }
    }
    for (const f of frames) f();
    const sx = scrollX, sy = scrollY;
    let active = frames.size > 0;
    for (const a of agents) {
      if (!a.on) continue;
      active = true;
      const tilt = Math.max(-18, Math.min(18, a.vx * 1.6));
      a.el.style.transform = `translate3d(${a.x - sx}px, ${a.y - sy}px, 0) rotate(${tilt}deg)`;
      if (a.box) a.box.el.style.transform = `translate3d(${a.box.x - sx}px, ${a.box.y - sy}px, 0)`;
    }
    for (const w of waiters) {
      const { a } = w;
      if (skipAll || (Math.hypot(a.tx - a.x, a.ty - a.y) < 1.5 && Math.hypot(a.vx, a.vy) < 0.6)) {
        a.x = a.tx; a.y = a.ty; waiters.delete(w); w.resolve();
      }
    }
    if (active || waiters.size) requestAnimationFrame(loop); else running = false;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // When lots of work piles up (fast scrolling), everyone speeds up so reading is never held back.
  const speed = () => Math.min(3, 1 + queue.length * 0.15);
  function moveTo(a, x, y, k = 0.09) {
    a.tx = x; a.ty = y; a.k = k * speed(); wake();
    return new Promise((resolve) => waiters.add({ a, resolve }));
  }
  function during(fn) { frames.add(fn); wake(); return () => frames.delete(fn); }
  function click(a) {
    a.el.classList.remove("is-click"); void a.el.offsetWidth; a.el.classList.add("is-click");
  }
  const page = (r) => ({ x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height });
  const visible = (r) => r.width > 0 && r.bottom > -40 && r.top < innerHeight + 40;

  // ---------- Finishing a piece ----------
  function finish(t, pop = false) {
    if (t.done) return;
    t.done = true;
    t.restore?.();
    t.el.style.clipPath = "";
    t.el.classList.remove("bld-wait");
    if (pop) {
      t.el.classList.add("bld-pop");
      t.el.addEventListener("animationend", () => t.el.classList.remove("bld-pop"), { once: true });
    }
    t.resolve();
  }

  // ---------- Jobs ----------
  async function spawnNear(a, r) {
    const fromLeft = r.x + r.w / 2 < scrollX + innerWidth / 2;
    a.x = scrollX + (fromLeft ? -30 : innerWidth + 30);
    a.y = r.y + (Math.random() - 0.5) * 160;
    a.vx = a.vy = 0; a.tx = a.x; a.ty = a.y;
    a.on = true; a.el.classList.add("is-on"); wake();
  }

  const JOBS = {
    // Drag out a selection box the size of the element, then drop the real thing in.
    async box(a, t) {
      const r = page(t.el.getBoundingClientRect());
      await moveTo(a, r.x, r.y);
      if (t.done) return;
      click(a);
      const box = document.createElement("div");
      box.className = "bld-box"; box.style.setProperty("--c", a.c);
      box.style.borderRadius = getComputedStyle(t.el).borderRadius;
      box.innerHTML = "<i></i><i></i><i></i><i></i><em></em>";
      layer.append(box);
      a.box = { el: box, x: r.x, y: r.y };
      const label = box.querySelector("em");
      const stop = during(() => {
        const w = Math.max(0, Math.min(r.w, a.x - r.x)), h = Math.max(0, Math.min(r.h, a.y - r.y));
        box.style.width = `${w}px`; box.style.height = `${h}px`;
        label.textContent = `${Math.round(w)} × ${Math.round(h)}`;
      });
      await sleep(90 / speed());
      await moveTo(a, r.x + r.w, r.y + r.h, 0.035);
      stop();
      box.style.width = `${r.w}px`; box.style.height = `${r.h}px`;
      label.textContent = `${Math.round(r.w)} × ${Math.round(r.h)}`;
      click(a);
      finish(t, true);
      box.classList.add("is-out");
      setTimeout(() => { box.remove(); if (a.box?.el === box) a.box = null; }, 450);
    },

    // Type a headline one character at a time, with the cursor riding along behind the text.
    async type(a, t) {
      const first = t.el.getBoundingClientRect();
      await moveTo(a, first.left + scrollX, first.top + scrollY + first.height * 0.3);
      if (t.done) return;
      click(a);
      const chars = split(t);
      t.el.classList.remove("bld-wait");
      const rects = chars.map((s) => page(s.getBoundingClientRect()));
      const per = Math.max(14, Math.min(40, 800 / chars.length)) / speed();
      a.k = 0.12;
      for (let i = 0; i < chars.length && !t.done && !skipAll; i++) {
        chars[i].classList.remove("bld-ch");
        const r = rects[i];
        a.tx = r.x + r.w; a.ty = r.y + r.h * 0.55; wake();
        await sleep(per);
      }
      finish(t);
    },

    // Sweep a paragraph in from left to right.
    async wipe(a, t) {
      const r = page(t.el.getBoundingClientRect());
      await moveTo(a, r.x, r.y + r.h * 0.5);
      if (t.done) return;
      click(a);
      t.el.style.clipPath = "inset(0 100% 0 0)";
      t.el.classList.remove("bld-wait");
      const stop = during(() => {
        const p = Math.max(0, Math.min(1, (a.x - r.x) / r.w));
        t.el.style.clipPath = `inset(0 ${(1 - p) * 100}% 0 0)`;
      });
      await moveTo(a, r.x + r.w, r.y + r.h * 0.5, 0.03);
      stop();
      finish(t);
    },
  };

  // Wrap each character in a span so it can appear on its own. Whitespace stays as plain text
  // so lines still wrap the same way. restore() puts the original text nodes back afterwards.
  function split(t) {
    const walker = document.createTreeWalker(t.el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) if (walker.currentNode.nodeValue.trim()) nodes.push(walker.currentNode);
    const chars = [], made = [];
    for (const node of nodes) {
      const frag = document.createDocumentFragment(), parts = [];
      for (const ch of node.nodeValue) {
        let n;
        if (/\s/.test(ch)) n = document.createTextNode(ch);
        else { n = document.createElement("span"); n.className = "bld-ch"; n.textContent = ch; chars.push(n); }
        frag.append(n); parts.push(n);
      }
      node.replaceWith(frag);
      made.push({ node, parts });
    }
    t.restore = () => {
      for (const { node, parts } of made) { parts[0].before(node); parts.forEach((p) => p.remove()); }
      t.restore = null;
    };
    return chars;
  }

  // ---------- Work queue: free agents pick up the next piece ----------
  const queue = [];
  let spawned = 0;
  function enqueue(list) {
    list.sort((p, q) => (p.el.compareDocumentPosition(q.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    queue.push(...list);
    for (const a of agents) if (!a.busy && queue.length) run(a);
  }
  async function run(a) {
    a.busy = true; clearTimeout(a.leaveT);
    while (queue.length && !skipAll) {
      const t = queue.shift();
      if (t.done) continue;
      const rect = t.el.getBoundingClientRect();
      if (!visible(rect)) { finish(t); continue; } // scrolled past already: just show it
      if (!a.on) {
        await sleep(spawned++ < agents.length ? a.i * 70 : 0); // stagger the first fly-in
        await spawnNear(a, page(rect));
      }
      try { await JOBS[t.kind](a, t); } finally { finish(t); }
      if (sfx.on) sfx.note(a.i + 2, { dur: 0.08, vol: 0.025 });
    }
    a.busy = false;
    a.leaveT = setTimeout(() => leave(a), 450);
  }
  async function leave(a) {
    if (a.busy || !a.on) return;
    const toLeft = a.x - scrollX < innerWidth / 2;
    await moveTo(a, scrollX + (toLeft ? -60 : innerWidth + 60), a.y - 60, 0.05);
    if (a.busy) return;
    a.on = false; a.el.classList.remove("is-on");
  }

  // Start each piece when it scrolls into view. Pieces you've already scrolled past just appear.
  const io = new IntersectionObserver((entries) => {
    const batch = [];
    for (const e of entries) {
      const t = byEl.get(e.target);
      if (!t || t.done || t.queued) continue;
      if (e.isIntersecting) { t.queued = true; batch.push(t); io.unobserve(t.el); }
      else if (e.boundingClientRect.bottom < 0 && e.boundingClientRect.height > 0) { finish(t); io.unobserve(t.el); }
    }
    if (batch.length) enqueue(batch);
  }, { rootMargin: "0px 0px -12% 0px", threshold: 0.2 });
  targets.forEach((t) => io.observe(t.el));

  // Never hide something that has keyboard focus, and let Escape finish the whole page.
  document.addEventListener("focusin", (e) => {
    for (const t of targets) if (!t.done && t.el.contains(e.target)) finish(t);
  });
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || skipAll) return;
    skipAll = true;
    queue.length = 0;
    targets.forEach((t) => finish(t));
    agents.forEach((a) => { a.on = false; a.el.classList.remove("is-on"); });
    layer.querySelectorAll(".bld-box").forEach((b) => b.remove());
  });
}

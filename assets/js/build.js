// "Built live": a swarm of tiny AI agent cursors that put the home page together in front of you.
//
// How a section gets built:
//   1. Plan:  as it scrolls into view, a dashed blueprint of every piece appears.
//   2. Claim: free agents claim pieces (the blueprint takes on their colour).
//   3. Build: they drag out boxes, type headlines and sweep in paragraphs.
//   4. Hand off: when a card's frame is done, another agent types its title.
// Once built, a piece stays built. Scrolling faster makes the agents build faster.
// It's tuned to stay calm: at most a few agents start at once.
//
// Everything is already in the HTML (so search engines and screen readers get the full page).
// This only hides pieces with opacity until a cursor "builds" them. It is switched on by the
// small inline script in <head>, which skips it for reduced motion and back/forward visits.
// Press Escape to finish everything and stop the effect. Tabbing onto a piece reveals it at once.
import { sfx } from "./sound.js";

const root = document.documentElement;
const enabled = root.classList.contains("bld");

const current = new WeakMap(); // element -> its build target
/** Resolves when the element is (re)built. Right away if the effect is off or it isn't managed. */
export function built(el) { const t = el && current.get(el); return (t && t.promise) || Promise.resolve(); }

if (enabled) start();

function start() {
  const SECTIONS = [".nav", ".hero", ".about", ".projects", ".contact", ".toolbox"];
  const RULES = [
    [".eyebrow", "type"],
    ["h1, h2", "type"],
    [".lead", "wipe"],
    [".nav__brand, .nav__links, .hero__scroll, .btn, .switch, .about__card, .card, .marquee", "box"],
  ];
  // Pieces inside a box that get handed to another agent once the box is drawn.
  const KIDS = [[".card h3, .about__card h3", "type"], [".about__card p", "wipe"]];
  // What catches the eye first is built first and roughly twice as fast: the name, headlines,
  // section headings, panel and card frames and their titles. Body copy follows at normal pace.
  const IMPORTANT = ".eyebrow, h1, h2, .btn, .about__card, .about__card h3, .card, .card h3, .switch";
  const FAST = 1.9;
  // Muted, cohesive agent colours that sit with the graphite palette.
  const AGENTS = [
    ["glass", "#8fb4ff"], ["wallmap", "#7fd6c2"], ["delve", "#b8a9f5"],
    ["chatdeck", "#e3c48a"], ["mousebridge", "#a9b6c8"], ["tandem", "#e6a5b5"],
    ["discord", "#a3a9f0"], ["declare", "#d9c48f"], ["copilot", "#8fb0e8"],
    ["packager", "#8fd0aa"], ["intune", "#95bde6"], ["atlas", "#dccb8a"],
  ];
  const small = innerWidth < 700;

  // The build replaces the old fade-up reveal on this page.
  document.querySelectorAll(".reveal").forEach((el) => el.classList.remove("reveal"));

  // ---------- Find everything to build ----------
  const ALL = RULES.map((r) => r[0]).join(",");
  const targets = [];   // top-level pieces, watched while you scroll
  const everything = [];
  const byEl = new Map();
  const make = (el, kind, parent = null) => {
    const t = { el, kind, parent, kids: [], gen: 0, ghost: null, rate: el.matches(IMPORTANT) ? FAST : 1 };
    everything.push(t); current.set(el, t); unbuild(t);
    return t;
  };
  for (const sel of SECTIONS) {
    const sec = document.querySelector(sel);
    if (!sec) continue;
    const found = sec.matches(ALL) ? [sec] : [...sec.querySelectorAll(ALL)];
    for (const el of found) {
      if (targets.some((t) => t.kind === "box" && t.el.contains(el))) continue; // a box brings its contents along
      const t = make(el, RULES.find(([s]) => el.matches(s))[1]);
      targets.push(t); byEl.set(el, t);
      if (t.kind === "box") {
        for (const [s, kind] of KIDS) for (const k of el.querySelectorAll(s)) t.kids.push(make(k, kind, t));
      }
    }
  }
  root.classList.add("bld-ready");

  // ---------- Overlay: agents, blueprints and the build log ----------
  const layer = document.createElement("div");
  layer.className = "bld-layer"; layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);
  const ARROW = `<svg viewBox="0 0 16 20" width="16" height="20"><path d="M1.2 1.2v15.6l4.1-3.7 2.7 6 2.6-1.1-2.7-5.9h5.4z"/></svg>`;
  const agents = AGENTS.slice(0, small ? 4 : 6).map(([name, c], i) => {
    const el = document.createElement("div");
    el.className = "bld-agent"; el.style.setProperty("--c", c);
    el.innerHTML = `${ARROW}<span>${name}</span>`;
    layer.append(el);
    return { el, name, c, i, tilt: 0, path: null, rate: 1, x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, k: 0.09, on: false, busy: false, leaveT: 0, box: null, job: null };
  });
  // ---------- One animation loop for agents, boxes and blueprints ----------
  const STEP = 1000 / 60;
  let running = false, last = 0, acc = 0, skipAll = false;
  const waiters = new Set(); // { a, resolve }
  const frames = new Set();  // per-frame callbacks while a job is drawing
  const ghosts = new Set();  // targets showing a blueprint outline
  const carets = new Set();  // text carets while an agent types

  function wake() { if (!running) { running = true; last = performance.now(); acc = 0; requestAnimationFrame(loop); } }
  const ease = {
    fly: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2), // ease in-out
    drag: (p) => -(Math.cos(Math.PI * p) - 1) / 2,                          // gentle in-out
    exit: (p) => p * p * p,                                                  // accelerate away
  };
  function loop(now) {
    acc = Math.min(acc + (now - last), 100); last = now;
    for (const a of agents) {
      if (!a.on || !a.path) continue;
      // Flights follow a gentle curve with easing, like a person moving a mouse.
      const P = a.path, p = Math.min(1, (now - P.start) / P.dur), e = P.ease(p), u = 1 - e;
      const x = u * u * P.x0 + 2 * u * e * P.cx + e * e * P.x1;
      const y = u * u * P.y0 + 2 * u * e * P.cy + e * e * P.y1;
      a.vx = x - a.x; a.vy = y - a.y; a.x = x; a.y = y;
      if (p >= 1) { a.path = null; a.tx = x; a.ty = y; a.vx = a.vy = 0; }
    }
    while (acc >= STEP) {
      acc -= STEP;
      for (const a of agents) {
        if (!a.on || a.path) continue;
        // While typing, the cursor follows the text with a soft spring.
        a.vx = (a.vx + (a.tx - a.x) * a.k) * 0.7;
        a.vy = (a.vy + (a.ty - a.y) * a.k) * 0.7;
        a.x += a.vx; a.y += a.vy;
      }
    }
    for (const f of frames) f();
    const sx = scrollX, sy = scrollY;
    let active = frames.size > 0 || ghosts.size > 0 || carets.size > 0;
    for (const t of ghosts) t.ghost.style.transform = `translate3d(${t.gx - sx}px, ${t.gy - sy}px, 0)`;
    for (const c of carets) c.el.style.transform = `translate3d(${c.x - sx}px, ${c.y - sy}px, 0)`;
    for (const a of agents) {
      if (!a.on) continue;
      active = true;
      a.tilt += (Math.max(-7, Math.min(7, a.vx * 0.6)) - a.tilt) * 0.2;
      a.el.style.transform = `translate3d(${a.x - sx}px, ${a.y - sy}px, 0) rotate(${a.tilt}deg)`;
      if (a.box) a.box.el.style.transform = `translate3d(${a.box.x - sx}px, ${a.box.y - sy}px, 0)`;
    }
    for (const w of waiters) {
      const { a } = w;
      if (skipAll || (!a.path && Math.hypot(a.tx - a.x, a.ty - a.y) < 1.5 && Math.hypot(a.vx, a.vy) < 0.6)) {
        a.path = null; a.x = a.tx; a.y = a.ty; waiters.delete(w); w.resolve();
      }
    }
    if (active || waiters.size) requestAnimationFrame(loop); else running = false;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // When lots of work piles up (fast scrolling), everyone speeds up so reading is never held back.
  // TEMPO scales every agent's pace at once (flights, drags, typing, pauses); relative differences stay.
  const TEMPO = 1.25;
  // Scroll speed drives the pace too: scroll faster and they build faster, never slower than TEMPO.
  let scrollV = 0, scrollLastY = scrollY, scrollLastT = performance.now();
  addEventListener("scroll", () => {
    const now = performance.now(), v = Math.abs(scrollY - scrollLastY) / Math.max(8, now - scrollLastT); // px per ms
    scrollV = scrollV * 0.5 + v * 0.5; scrollLastY = scrollY; scrollLastT = now;
  }, { passive: true });
  const scrollBoost = () => {
    const idle = performance.now() - scrollLastT;
    const v = idle > 250 ? scrollV * Math.max(0, 1 - (idle - 250) / 600) : scrollV; // eases back after you stop
    return 1 + Math.min(2.2, v * 1.4);
  };
  const speed = () => TEMPO * Math.max(scrollBoost(), Math.min(2.5, 1 + Math.max(0, queue.length - 4) * 0.12));
  // mode: "fly" to a piece, "drag" while drawing or sweeping, "exit" off screen.
  function moveTo(a, x, y, mode = "fly") {
    const d = Math.hypot(x - a.x, y - a.y);
    const dur = { fly: Math.min(850, 260 + d * 0.45), drag: Math.min(950, 320 + d * 0.9), exit: Math.min(800, 380 + d * 0.3) }[mode] / (speed() * (mode === "exit" ? 1 : a.rate));
    // Bend the path a little to one side (not for drags, which should look deliberate and straight).
    const bend = mode === "drag" ? 0 : (Math.random() < 0.5 ? -1 : 1) * Math.min(120, d * 0.18);
    const mx = (a.x + x) / 2, my = (a.y + y) / 2, nx = d ? -(y - a.y) / d : 0, ny = d ? (x - a.x) / d : 0;
    a.path = { x0: a.x, y0: a.y, x1: x, y1: y, cx: mx + nx * bend, cy: my + ny * bend, start: performance.now(), dur, ease: ease[mode] };
    a.tx = x; a.ty = y; wake();
    return new Promise((resolve) => waiters.add({ a, resolve }));
  }
  // Stop whatever an agent is waiting for (its piece scrolled away mid-build).
  function interrupt(a) { a.path = null; for (const w of waiters) if (w.a === a) { waiters.delete(w); w.resolve(); } }
  function during(fn) { frames.add(fn); wake(); return () => frames.delete(fn); }
  function click(a) {
    a.el.classList.remove("is-click"); void a.el.offsetWidth; a.el.classList.add("is-click");
  }
  const page = (r) => ({ x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height });

  // ---------- Blueprints: the plan appears before anyone builds ----------
  function plan(t) {
    const r = page(t.el.getBoundingClientRect());
    if (!r.w) return;
    const g = document.createElement("div");
    g.className = "bld-ghost";
    g.style.width = `${r.w}px`; g.style.height = `${r.h}px`;
    g.style.borderRadius = getComputedStyle(t.el).borderRadius;
    layer.append(g);
    t.ghost = g; t.gx = r.x; t.gy = r.y; ghosts.add(t); wake();
  }
  function claim(t, a) {
    if (!t.ghost) return;
    t.ghost.style.setProperty("--c", a.c);
    t.ghost.classList.add("is-claimed");
  }
  function unplan(t) {
    if (!t.ghost) return;
    const g = t.ghost; t.ghost = null; ghosts.delete(t);
    g.classList.add("is-out"); setTimeout(() => g.remove(), 300);
  }

  // ---------- Build states ----------
  // Hide a piece and give it a fresh "built" promise. Each teardown bumps gen, so a job that was
  // still working on the old build can tell it has been cancelled.
  function unbuild(t) {
    t.gen++;
    t.restore?.();
    unplan(t);
    t.el.style.clipPath = "";
    t.el.classList.remove("bld-pop");
    t.el.classList.add("bld-wait");
    t.done = false; t.queued = false;
    t.promise = new Promise((r) => (t.resolve = r));
    t.kids.forEach(unbuild);
  }
  function finish(t, pop = false) {
    if (t.done) return;
    t.done = true;
    t.restore?.();
    unplan(t);
    t.el.style.clipPath = "";
    t.el.classList.remove("bld-wait");
    if (pop) {
      t.el.classList.add("bld-pop");
      t.el.addEventListener("animationend", () => t.el.classList.remove("bld-pop"), { once: true });
    }
    t.resolve();
    // Hand the inside of a finished box to other agents (or just show it, if we're skipping).
    if (t.kids.length) {
      if (skipAll) t.kids.forEach((k) => finish(k));
      else enqueue(t.kids.filter((k) => !k.done && !k.queued), true);
    }
  }
  function teardown(t) {
    if (!t.done && !t.queued) return;
    for (const a of agents) if (a.job === t || (a.job && a.job.parent === t)) interrupt(a);
    unbuild(t);
  }

  // ---------- Jobs ----------
  function spawnNear(a, r) {
    const fromLeft = r.x + r.w / 2 < scrollX + innerWidth / 2;
    a.x = scrollX + (fromLeft ? -30 : innerWidth + 30);
    a.y = r.y + (Math.random() - 0.5) * 160;
    a.vx = a.vy = 0; a.tx = a.x; a.ty = a.y;
    a.on = true; a.el.classList.add("is-on"); wake();
  }

  const JOBS = {
    // Drag out a selection box the size of the element, then drop the real thing in.
    async box(a, t, alive) {
      const r = page(t.el.getBoundingClientRect());
      await moveTo(a, r.x, r.y);
      if (!alive()) return;
      click(a);
      const box = document.createElement("div");
      box.className = "bld-box"; box.style.setProperty("--c", a.c);
      box.style.borderRadius = getComputedStyle(t.el).borderRadius;
      box.innerHTML = "<i></i><i></i><i></i><i></i>";
      layer.append(box);
      a.box = { el: box, x: r.x, y: r.y };
      const stop = during(() => {
        const w = Math.max(0, Math.min(r.w, a.x - r.x)), h = Math.max(0, Math.min(r.h, a.y - r.y));
        box.style.width = `${w}px`; box.style.height = `${h}px`;
      });
      await sleep(90 / (speed() * a.rate));
      if (alive()) await moveTo(a, r.x + r.w, r.y + r.h, "drag");
      stop();
      const ok = alive();
      if (ok) {
        box.style.width = `${r.w}px`; box.style.height = `${r.h}px`;
        finish(t, true);
        box.classList.add("is-done"); // a soft glow as the piece is committed
      }
      setTimeout(() => box.classList.add("is-out"), ok ? 220 : 0);
      setTimeout(() => { box.remove(); if (a.box?.el === box) a.box = null; }, ok ? 900 : 0);
    },

    // Type a headline one character at a time, with the cursor riding along behind the text.
    async type(a, t, alive) {
      const first = t.el.getBoundingClientRect();
      await moveTo(a, first.left + scrollX, first.top + scrollY + first.height * 0.3);
      if (!alive()) return;
      click(a);
      const chars = split(t);
      unplan(t);
      t.el.classList.remove("bld-wait");
      const rects = chars.map((s) => page(s.getBoundingClientRect()));
      const per = Math.max(16, Math.min(42, 850 / chars.length)) / (speed() * a.rate);
      a.k = 0.12;
      // A caret in the agent's colour, so it reads as someone typing.
      const caret = { el: document.createElement("div"), x: 0, y: 0 };
      caret.el.className = "bld-caret"; caret.el.style.setProperty("--c", a.c);
      layer.append(caret.el); carets.add(caret); wake();
      for (let i = 0; i < chars.length && alive(); i++) {
        chars[i].classList.remove("bld-ch");
        const r = rects[i];
        caret.x = r.x + r.w + 1; caret.y = r.y + r.h * 0.12;
        caret.el.style.height = `${r.h * 0.76}px`;
        a.tx = r.x + r.w + 4; a.ty = r.y + r.h * 0.6; wake();
        // Human rhythm: uneven keystrokes, a beat after each word and a longer one after punctuation.
        const ch = chars[i].textContent, gap = chars[i + 1] && chars[i + 1].previousSibling?.nodeType === 3;
        await sleep(per * (0.55 + Math.random() * 0.9) + (gap ? per * 1.2 : 0) + (/[.,!?:]/.test(ch) ? per * 3 : 0));
      }
      if (alive()) await sleep(160 / TEMPO);
      carets.delete(caret); caret.el.remove();
      if (alive()) finish(t);
    },

    // Sweep a paragraph in from left to right.
    async wipe(a, t, alive) {
      const r = page(t.el.getBoundingClientRect());
      await moveTo(a, r.x, r.y + r.h * 0.5);
      if (!alive()) return;
      click(a);
      unplan(t);
      t.el.style.clipPath = "inset(0 100% 0 0)";
      t.el.classList.remove("bld-wait");
      const stop = during(() => {
        if (!alive()) return;
        const p = Math.max(0, Math.min(1, (a.x - r.x) / r.w));
        t.el.style.clipPath = `inset(0 ${(1 - p) * 100}% 0 0)`;
      });
      await moveTo(a, r.x + r.w, r.y + r.h * 0.5, "drag");
      stop();
      if (alive()) finish(t);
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

  // ---------- Work queue: free agents claim the next piece ----------
  const queue = []; // { t, gen, from } — from = the agent that handed it off
  let spawned = 0;
  function enqueue(list, handoff = false) {
    if (!list.length) return;
    // Important pieces first, then reading order.
    list.sort((p, q) => (q.rate - p.rate) || (p.el.compareDocumentPosition(q.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    const from = handoff ? agents.find((a) => a.job === list[0].parent) : null;
    const items = list.map((t) => { t.queued = true; plan(t); return { t, gen: t.gen, from }; });
    // Hand-offs jump the queue so a card is finished while you're looking at it.
    if (handoff) queue.unshift(...items); else queue.push(...items);
    for (const a of agents) if (!a.busy && queue.length) run(a);
  }
  function next(a) {
    // Hand-offs first, picked up by someone other than the agent that handed it over.
    let i = queue.findIndex((q) => q.from && q.from !== a);
    // Otherwise an agent that's already on screen takes the piece nearest to it, so paths don't cross.
    // Important pieces still go first.
    if (i < 0 && a.on) {
      let best = Infinity;
      const top = Math.max(...queue.map((q) => q.t.rate));
      queue.forEach((q, k) => {
        if (q.from === a || q.t.rate < top) return;
        const r = q.t.el.getBoundingClientRect();
        const d = Math.hypot(r.left + scrollX - a.x, r.top + scrollY - a.y);
        if (d < best) { best = d; i = k; }
      });
    }
    if (i < 0) i = 0;
    return queue.splice(i, 1)[0];
  }
  async function run(a) {
    a.busy = true; clearTimeout(a.leaveT);
    while (queue.length && !skipAll) {
      const { t, gen } = next(a);
      if (t.done || t.gen !== gen) continue; // already built, or torn down since it was queued
      // Scrolled past before anyone got to it: just put it in place, so nothing is left behind.
      const vr = t.el.getBoundingClientRect();
      if (vr.bottom < 0 || vr.top > innerHeight) { t.kids.forEach((k) => finish(k)); finish(t); continue; }
      claim(t, a);
      if (!a.on) {
        await sleep((spawned++ < agents.length ? a.i * 100 : 120) / (t.rate * TEMPO)); // ease agents in one by one
        if (t.gen !== gen || t.done) continue;
        spawnNear(a, page(t.el.getBoundingClientRect()));
      }
      const alive = () => !skipAll && !t.done && t.gen === gen;
      a.job = t; a.rate = t.rate;
      try { await JOBS[t.kind](a, t, alive); } finally { a.job = null; a.rate = 1; }
      if (sfx.on && t.done) sfx.tick({ vol: 0.025, freq: 3800 + a.i * 300 });
    }
    a.busy = false;
    a.leaveT = setTimeout(() => leave(a), 200);
  }
  async function leave(a) {
    if (a.busy || !a.on || skipAll) return;
    const toLeft = a.x - scrollX < innerWidth / 2;
    // Straight off the nearest side: no detours.
    await moveTo(a, scrollX + (toLeft ? -60 : innerWidth + 60), a.y - 30, "exit");
    if (a.busy) return;
    a.on = false; a.el.classList.remove("is-on");
  }

  // Build a piece once enough of it is on screen. Once built, it stays built for the rest of the visit.
  // Scrolling fast means you're looking for something: show pieces straight away instead.
  let lastY = scrollY, lastT = performance.now(), flick = 0;
  addEventListener("scroll", () => {
    const now = performance.now(), v = Math.abs(scrollY - lastY) / Math.max(1, now - lastT);
    flick = flick * 0.6 + v * 0.4; lastY = scrollY; lastT = now;
  }, { passive: true });
  const fast = () => performance.now() - lastT < 150 && flick > 2.5;
  const buildIO = new IntersectionObserver((entries) => {
    if (skipAll) return;
    const batch = [];
    for (const e of entries) {
      const t = byEl.get(e.target);
      if (!e.isIntersecting || !t || t.done || t.queued) continue;
      if (fast()) { t.queued = true; t.kids.forEach((k) => finish(k)); finish(t); }
      else batch.push(t);
    }
    enqueue(batch);
  }, { rootMargin: "0px 0px -12% 0px", threshold: 0.2 });
  // Pieces that were built leave the observer; nothing is ever taken down again.
  const outIO = { disconnect() {} };
  targets.forEach((t) => buildIO.observe(t.el));

  // Coming back from a project page: the card you came from is shown at once, so the page
  // transition can shrink the project back into it.
  try {
    const ref = new URL(document.referrer);
    if (ref.origin === location.origin && ref.pathname.includes("/projects/")) {
      const file = ref.pathname.split("/").pop();
      const card = document.querySelector(`.card[href$="${CSS.escape(file)}"]`);
      const t = card && byEl.get(card);
      if (t) { t.kids.forEach((k) => finish(k)); finish(t); }
    }
  } catch { /* no referrer */ }

  // Never hide something that has keyboard focus, and let Escape finish the page for good.
  document.addEventListener("focusin", (e) => {
    for (const t of everything) if (!t.done && t.el.contains(e.target)) finish(t);
  });
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || skipAll) return;
    skipAll = true;
    queue.length = 0;
    buildIO.disconnect(); outIO.disconnect();
    targets.forEach((t) => finish(t));
    agents.forEach((a) => { a.on = false; a.el.classList.remove("is-on"); });
    layer.querySelectorAll(".bld-box, .bld-ghost").forEach((b) => b.remove());
    ghosts.clear();
  });
}

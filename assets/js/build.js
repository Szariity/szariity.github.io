// "Built live": a swarm of tiny AI agent cursors that put the home page together in front of you.
//
// How a section gets built:
//   1. Plan:  as it scrolls into view, a dashed blueprint of every piece appears.
//   2. Claim: free agents claim pieces (the blueprint turns their colour) and say what they're doing.
//   3. Build: they drag out boxes, type headlines and sweep in paragraphs.
//   4. Hand off: when a card's frame is done, other agents pick up its title and copy.
//   5. Review: idle agents check finished work, then fly off.
// A small build log in the corner narrates it. Anything that scrolls fully out of view is taken
// down again and rebuilt when it comes back, whichever way you scroll.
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
  const SECTIONS = [".nav", ".hero", ".about", ".projects", ".contact"];
  const RULES = [
    [".eyebrow", "type"],
    ["h1, h2", "type"],
    [".lead", "wipe"],
    [".nav__brand, .nav__links, .hero__scroll, .btn, .switch, .about__card, .card, .marquee", "box"],
  ];
  // Pieces inside a box that get handed to another agent once the box is drawn.
  const KIDS = [[".card h3, .about__card h3", "type"], [".card p, .about__card p", "wipe"]];
  const AGENTS = [
    ["glass", "#c99cff"], ["wallmap", "#ff5fd2"], ["delve", "#f2b15c"],
    ["chatdeck", "#62d86b"], ["mousebridge", "#38c6ff"], ["tandem", "#5b8def"],
    ["discord", "#7b86ff"], ["declare", "#e9c46a"], ["copilot", "#3b82f6"],
    ["packager", "#4ade80"], ["intune", "#60a5fa"], ["atlas", "#ffcc00"],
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
    const t = { el, kind, parent, kids: [], gen: 0, ghost: null };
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
  const agents = AGENTS.slice(0, small ? 8 : 12).map(([name, c], i) => {
    const el = document.createElement("div");
    el.className = "bld-agent"; el.style.setProperty("--c", c);
    el.innerHTML = `${ARROW}<span><b>${name}</b><small></small></span>`;
    layer.append(el);
    return { el, name, c, i, task: el.querySelector("small"), x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, k: 0.09, on: false, busy: false, leaveT: 0, box: null, job: null };
  });
  const say = (a, text) => { a.task.textContent = text ? ` · ${text}` : ""; };

  const hud = document.createElement("div");
  hud.className = "bld-log";
  hud.innerHTML = `<header><i></i><span></span></header><ol></ol>`;
  layer.append(hud);
  const hudHead = hud.querySelector("span"), hudList = hud.querySelector("ol");
  let hudT = 0;
  function status() {
    const busy = agents.filter((a) => a.busy).length;
    const n = everything.filter((t) => t.done).length;
    hudHead.textContent = `swarm · ${busy}/${agents.length} agents working · ${n}/${everything.length} built`;
  }
  function log(a, text) {
    const li = document.createElement("li");
    li.innerHTML = `<b style="color:${a.c}">${a.name}</b> `;
    li.append(text);
    hudList.append(li);
    while (hudList.children.length > (small ? 2 : 4)) hudList.firstChild.remove();
    hud.classList.add("is-on"); clearTimeout(hudT);
    status();
  }
  function hudIdle() {
    status();
    clearTimeout(hudT);
    if (agents.every((a) => !a.busy)) hudT = setTimeout(() => hud.classList.remove("is-on"), 1800);
  }

  // A short human name for a piece, for the log and the agents' tags.
  const quote = (s, n = 22) => { s = s.trim().replace(/\s+/g, " "); return `“${s.length > n ? s.slice(0, n - 1) + "…" : s}”`; };
  function describe(t) {
    const el = t.el;
    if (el.classList.contains("card")) return `card ${quote(el.querySelector("h3")?.textContent || "")}`;
    if (el.classList.contains("about__card")) return `panel ${quote(el.querySelector("h3")?.textContent || "")}`;
    if (el.classList.contains("btn")) return `button ${quote(el.textContent)}`;
    if (el.classList.contains("switch")) return "tab switch";
    if (el.classList.contains("marquee")) return "toolbox strip";
    if (el.classList.contains("nav__brand")) return "logo";
    if (el.classList.contains("nav__links")) return "nav links";
    if (el.classList.contains("hero__scroll")) return "scroll hint";
    if (t.kind === "type") return `${el.tagName.toLowerCase() === "p" ? "label" : el.tagName.toLowerCase()} ${quote(el.textContent)}`;
    return t.parent ? "card copy" : "intro copy";
  }
  const VERB = { box: "drawing", type: "typing", wipe: "writing" };
  const DONE = { box: "drew", type: "typed", wipe: "wrote" };

  // ---------- One animation loop for agents, boxes and blueprints ----------
  const STEP = 1000 / 60;
  let running = false, last = 0, acc = 0, skipAll = false;
  const waiters = new Set(); // { a, resolve }
  const frames = new Set();  // per-frame callbacks while a job is drawing
  const ghosts = new Set();  // targets showing a blueprint outline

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
    let active = frames.size > 0 || ghosts.size > 0;
    for (const t of ghosts) t.ghost.style.transform = `translate3d(${t.gx - sx}px, ${t.gy - sy}px, 0)`;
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
  const speed = () => Math.min(3, 1 + Math.max(0, queue.length - 4) * 0.12);
  function moveTo(a, x, y, k = 0.09) {
    a.tx = x; a.ty = y; a.k = k * speed(); wake();
    return new Promise((resolve) => waiters.add({ a, resolve }));
  }
  // Stop whatever an agent is waiting for (its piece scrolled away mid-build).
  function interrupt(a) { for (const w of waiters) if (w.a === a) { waiters.delete(w); w.resolve(); } }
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
    status();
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
      if (alive()) await moveTo(a, r.x + r.w, r.y + r.h, 0.035);
      stop();
      const ok = alive();
      if (ok) {
        box.style.width = `${r.w}px`; box.style.height = `${r.h}px`;
        label.textContent = `${Math.round(r.w)} × ${Math.round(r.h)}`;
        click(a);
        finish(t, true);
        log(a, `${DONE.box} ${describe(t)} · ${Math.round(r.w)}×${Math.round(r.h)}`);
      }
      box.classList.add("is-out");
      setTimeout(() => { box.remove(); if (a.box?.el === box) a.box = null; }, ok ? 450 : 0);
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
      const per = Math.max(14, Math.min(40, 800 / chars.length)) / speed();
      a.k = 0.12;
      for (let i = 0; i < chars.length && alive(); i++) {
        chars[i].classList.remove("bld-ch");
        const r = rects[i];
        a.tx = r.x + r.w; a.ty = r.y + r.h * 0.55; wake();
        await sleep(per);
      }
      if (alive()) { finish(t); log(a, `${DONE.type} ${describe(t)}`); }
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
      await moveTo(a, r.x + r.w, r.y + r.h * 0.5, 0.03);
      stop();
      if (alive()) { finish(t); log(a, `${DONE.wipe} ${describe(t)}`); }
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
    list.sort((p, q) => (p.el.compareDocumentPosition(q.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    const from = handoff ? agents.find((a) => a.job === list[0].parent) : null;
    const items = list.map((t) => { t.queued = true; plan(t); return { t, gen: t.gen, from }; });
    // Hand-offs jump the queue so a card is finished while you're looking at it.
    if (handoff) queue.unshift(...items); else queue.push(...items);
    for (const a of agents) if (!a.busy && queue.length) run(a);
  }
  function next(a) {
    // Prefer work someone else handed off, so you see the hand-over happen.
    let i = queue.findIndex((q) => q.from !== a);
    if (i < 0) i = 0;
    return queue.splice(i, 1)[0];
  }
  async function run(a) {
    a.busy = true; clearTimeout(a.leaveT);
    status();
    while (queue.length && !skipAll) {
      const { t, gen, from } = next(a);
      if (t.done || t.gen !== gen) continue; // already built, or torn down since it was queued
      claim(t, a);
      say(a, `${VERB[t.kind]} ${t.parent ? (t.kind === "type" ? "title" : "copy") : describe(t).split(" ")[0]}`);
      if (from && from !== a) log(a, `took ${t.kind === "type" ? "the title" : "the copy"} from ${from.name}`);
      if (!a.on) {
        await sleep(spawned++ < agents.length ? (a.i % 8) * 60 : 0); // stagger the first fly-in
        if (t.gen !== gen) continue;
        spawnNear(a, page(t.el.getBoundingClientRect()));
      }
      const alive = () => !skipAll && !t.done && t.gen === gen;
      a.job = t;
      try { await JOBS[t.kind](a, t, alive); } finally { a.job = null; }
      if (sfx.on && t.done) sfx.note(a.i + 2, { dur: 0.08, vol: 0.025 });
    }
    a.busy = false;
    say(a, "");
    hudIdle();
    a.leaveT = setTimeout(() => review(a), 250);
  }
  // Before leaving, an idle agent checks a finished piece nearby, then flies off.
  async function review(a) {
    if (a.busy || !a.on || skipAll) return;
    const near = everything.filter((t) => {
      if (!t.done) return false;
      const r = t.el.getBoundingClientRect();
      return r.width && r.top > 60 && r.bottom < innerHeight - 40;
    });
    if (near.length) {
      const t = near[(Math.random() * near.length) | 0];
      const r = page(t.el.getBoundingClientRect());
      say(a, "reviewing");
      await moveTo(a, r.x + r.w * (0.3 + Math.random() * 0.5), r.y + r.h * (0.3 + Math.random() * 0.4), 0.06);
      if (a.busy) return;
      say(a, "looks good ✓");
      await sleep(380);
      if (a.busy) return;
    }
    say(a, "");
    const toLeft = a.x - scrollX < innerWidth / 2;
    await moveTo(a, scrollX + (toLeft ? -60 : innerWidth + 60), a.y - 60, 0.05);
    if (a.busy) return;
    a.on = false; a.el.classList.remove("is-on");
  }

  // Build a piece once enough of it is on screen. Take it down again once it's fully off screen,
  // so scrolling back (up or down) gets it rebuilt.
  const buildIO = new IntersectionObserver((entries) => {
    if (skipAll) return;
    const batch = [];
    for (const e of entries) {
      const t = byEl.get(e.target);
      if (e.isIntersecting && t && !t.done && !t.queued) batch.push(t);
    }
    enqueue(batch);
  }, { rootMargin: "0px 0px -12% 0px", threshold: 0.2 });
  const outIO = new IntersectionObserver((entries) => {
    if (skipAll) return;
    for (const e of entries) {
      const t = byEl.get(e.target);
      if (t && !e.isIntersecting) {
        teardown(t);
        // It may already be back in the build zone (a big jump), so ask again.
        buildIO.unobserve(t.el); buildIO.observe(t.el);
      }
    }
  }, { threshold: 0 });
  targets.forEach((t) => { buildIO.observe(t.el); outIO.observe(t.el); });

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
    hud.classList.remove("is-on");
  });
}

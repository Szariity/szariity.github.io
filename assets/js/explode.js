// Exploded view for project pages (see .xv in base.css).
//
// Markup: <section class="xv"> with a .xv__stack of .xv__plate sheets (top layer first, the
// last one is the base) and an <ol class="xv__notes"> with one <li> per plate.
// Scrolling through the pinned section drives everything:
//   0–16%   the app tilts back and its layers separate (it looks whole until you scroll)
//   16–96%  one layer at a time lifts, gets its numbered balloon and its note opens
//   96%+    all notes stay open
// The pointer nudges the drawing's angle a little, hovering a plate highlights its note,
// and clicking a note scrolls to that layer. Reduced motion gets a static, already-exploded view.

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const OPEN = 0.16, STEPS_END = 0.96;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (x) => x * x * (3 - 2 * x);

document.querySelectorAll(".xv").forEach(setup);

function setup(sec) {
  const stage = sec.querySelector(".xv__stage");
  const stack = sec.querySelector(".xv__stack");
  const plates = [...stack.querySelectorAll(":scope > .xv__plate")];
  const notes = [...sec.querySelectorAll(".xv__notes > li")];
  const n = plates.length;
  sec.style.setProperty("--n", n);
  plates.at(-1).classList.add("is-base");

  // Balloons: an anchor on each plate's right edge (spread down it so they never collide), and a
  // flat callout in an overlay with a leader line from that anchor out to a column of numbers.
  const overlay = document.createElement("div");
  overlay.className = "xv__callouts"; overlay.setAttribute("aria-hidden", "true");
  stage.append(overlay);
  const anchors = plates.map((p, k) => {
    const a = document.createElement("i");
    a.className = "xv__anchor";
    a.style.setProperty("--ty", `${18 + (k / Math.max(1, n - 1)) * 64}%`);
    p.append(a);
    return a;
  });
  const tags = plates.map((p, k) => {
    const c = document.createElement("div");
    c.className = "xv__tag";
    c.innerHTML = `<b>${k + 1}</b>`;
    overlay.append(c);
    return c;
  });

  const state = { t: 0, tT: 0, active: -1, hover: -1, px: 0, py: 0, pxT: 0, pyT: 0, lift: plates.map(() => 0), raf: 0, visible: false };

  if (reduce) {
    sec.classList.add("xv--static", "is-open", "is-done");
    state.t = 1;
    notes.forEach((li) => li.classList.add("is-seen"));
    render();
    return;
  }

  const span = () => Math.max(1, sec.offsetHeight - innerHeight);
  function onScroll() {
    const p = clamp(-sec.getBoundingClientRect().top / span());
    state.tT = smooth(clamp(p / OPEN));
    const q = (p - OPEN - 0.01) / (STEPS_END - OPEN - 0.01);
    const done = p >= STEPS_END;
    const active = q < 0 || done ? -1 : Math.min(n - 1, Math.floor(q * n));
    if (active !== state.active || done !== sec.classList.contains("is-done")) {
      state.active = active;
      sec.classList.toggle("is-done", done);
      notes.forEach((li, k) => {
        li.classList.toggle("is-seen", done || (active >= 0 && k <= active));
        li.classList.toggle("is-on", k === active);
      });
    }
    sec.classList.toggle("is-open", p > 0.02);
    kick();
  }

  function render() {
    const s = state;
    s.t += (s.tT - s.t) * 0.14;
    if (Math.abs(s.tT - s.t) < 0.0005) s.t = s.tT;
    s.px += (s.pxT - s.px) * 0.1; s.py += (s.pyT - s.py) * 0.1;
    const t = s.t;
    const focus = s.hover >= 0 ? s.hover : s.active;
    const rx = 54 * t + s.py * -8 * t;
    const rz = -32 * t + s.px * 10 * t;
    const w = stack.offsetWidth, h = stack.offsetHeight;
    const gap = Math.min(w * 0.16, h * 0.26, 92);
    // Shrink as it opens so the separated stack still fits the stage.
    const scale = 1.1 - 0.3 * t;
    // Assembled, the app sits centred in the whole section; it slides over to make room for the notes as it opens.
    const pin = stage.parentElement.getBoundingClientRect(), sb = stage.getBoundingClientRect();
    const dx = (pin.left + pin.width / 2 - (sb.left + sb.width / 2)) * (1 - t);
    stack.style.transform = `translateX(${dx.toFixed(1)}px) translateY(${(n - 1) * gap * 0.32 * t}px) rotateX(${rx}deg) rotateZ(${rz}deg) scale(${scale})`;
    stage.style.setProperty("--t", t.toFixed(3));
    let moving = Math.abs(s.tT - s.t) > 0 || Math.abs(s.pxT - s.px) > 0.002 || Math.abs(s.pyT - s.py) > 0.002;
    plates.forEach((p, k) => {
      const target = k === focus ? 1 : 0;
      s.lift[k] += (target - s.lift[k]) * 0.16;
      if (Math.abs(target - s.lift[k]) > 0.002) moving = true;
      // A hair of depth even when assembled, so the layers stack in the right order.
      const z = (n - 1 - k) * (gap * t + 0.6) + s.lift[k] * gap * 0.45 * t;
      p.style.transform = `translateZ(${z.toFixed(1)}px)`;
      p.style.setProperty("--t", t.toFixed(3));
      p.classList.toggle("is-on", k === focus && t > 0.5);
      p.classList.toggle("is-dim", focus >= 0 && k !== focus && t > 0.5);
    });
    // Callouts: read where each anchor landed on screen and run a leader line out to the column.
    const sr = stage.getBoundingClientRect();
    const col = sr.width - 14;
    plates.forEach((p, k) => {
      const ar = anchors[k].getBoundingClientRect();
      const x = ar.left - sr.left, y = ar.top - sr.top;
      const tag = tags[k];
      tag.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      tag.style.width = `${Math.max(0, col - x).toFixed(1)}px`;
      tag.style.opacity = clamp((t - 0.55) * 3).toFixed(2);
      tag.classList.toggle("is-on", k === focus && t > 0.5);
      tag.classList.toggle("is-dim", focus >= 0 && k !== focus && t > 0.5);
    });
    s.raf = moving && s.visible ? requestAnimationFrame(render) : 0;
  }
  function kick() { if (!state.raf && state.visible) state.raf = requestAnimationFrame(render); }

  new IntersectionObserver(([e]) => {
    state.visible = e.isIntersecting;
    if (state.visible) { onScroll(); kick(); }
  }).observe(sec);
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);

  // Pointer: a small change of viewing angle, like turning the drawing in your hands.
  stage.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const r = stage.getBoundingClientRect();
    state.pxT = (e.clientX - r.left) / r.width - 0.5;
    state.pyT = (e.clientY - r.top) / r.height - 0.5;
    kick();
  });
  stage.addEventListener("pointerleave", () => { state.pxT = state.pyT = 0; setHover(-1); });

  // Hovering a plate (once apart) or a note highlights that layer.
  function setHover(k) {
    if (state.hover === k) return;
    state.hover = k;
    notes.forEach((li, i) => li.classList.toggle("is-peek", i === k));
    kick();
  }
  plates.forEach((p, k) => p.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && state.t > 0.8) setHover(k); }));
  plates.forEach((p) => p.addEventListener("pointerleave", () => setHover(-1)));

  // Notes jump to their layer.
  const jump = (k) => {
    const top = sec.getBoundingClientRect().top + scrollY;
    const at = OPEN + 0.01 + ((k + 0.5) / n) * (STEPS_END - OPEN - 0.01);
    scrollTo({ top: top + at * span(), behavior: "smooth" });
  };
  notes.forEach((li, k) => {
    li.tabIndex = 0;
    li.addEventListener("click", () => jump(k));
    li.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); jump(k); } });
    li.addEventListener("focus", () => { if (!li.classList.contains("is-on")) jump(k); });
  });
}

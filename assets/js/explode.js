// Project pages: open like an app, then scroll to take it apart (styles: .xv in base.css).
//
// Markup: <section class="xv"> holding
//   .xv__live    the real interactive demo (.p-demo)
//   .xv__stage   a .xv__stack of .xv__plate sheets, top layer first (the last one is the base)
//   .xv__panel   an <ol class="xv__slides">; a slide with data-layer="k" is about plate k
// Scroll through the pinned section and:
//   0–5%     the live demo hands over to its schematic (and stops taking clicks)
//   3–13%    the schematic tilts back and its layers separate
//   13–98%   the slides step through one by one; a layer slide lifts and lights its plate
// Hovering a plate shows that layer's slide; the dots under the panel jump to any slide.
// Reduced motion gets everything static: demo, exploded drawing, then all slides.

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const LIVE_END = 0.05, OPEN_A = 0.03, OPEN_B = 0.13, END = 0.98;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const RX = 54, RZ = -32, rad = Math.PI / 180;

document.querySelectorAll(".xv").forEach(setup);

function setup(sec) {
  const pin = sec.querySelector(".xv__pin");
  const live = sec.querySelector(".xv__live");
  const demo = live?.querySelector(".p-demo");
  const stage = sec.querySelector(".xv__stage");
  const stack = sec.querySelector(".xv__stack");
  const panel = sec.querySelector(".xv__panel");
  const plates = [...stack.querySelectorAll(":scope > .xv__plate")];
  const slides = [...sec.querySelectorAll(".xv__slides > li")];
  const n = plates.length, m = slides.length;
  sec.style.setProperty("--n", m);
  plates.at(-1).classList.add("is-base");
  const layerOf = slides.map((li) => (li.dataset.layer != null ? +li.dataset.layer : -1));

  // ---------- Callouts ----------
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
    c.className = "xv__tag"; c.innerHTML = `<b>${k + 1}</b>`;
    overlay.append(c);
    return c;
  });

  // ---------- Progress dots ----------
  const dots = document.createElement("div");
  dots.className = "xv__dots";
  const dotBtns = slides.map((li, k) => {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-label", `Go to slide ${k + 1}: ${li.querySelector("h1, h2")?.textContent.trim() || ""}`);
    b.addEventListener("click", () => jump(k));
    dots.append(b);
    return b;
  });
  const count = document.createElement("span");
  dots.append(count);
  panel.append(dots);

  const state = { t: 0, tT: 0, live: 0, liveT: 0, slide: -1, hover: -1, px: 0, py: 0, pxT: 0, pyT: 0, lift: plates.map(() => 0), raf: 0, visible: true, demoScale: 1 };

  // Lay the stack out fully apart at scale 1, read its real projected bounds, and work out the
  // scale and offset that centre the exploded drawing in the stage (leaving room for callouts).
  const gapFor = (w, h) => Math.min(Math.max(w * 0.17, h * 0.14), h * 0.3, 130);
  let fit = null;
  function measure() {
    const w = stack.offsetWidth, h = stack.offsetHeight, gap = gapFor(w, h);
    plates.forEach((p, k) => { p.style.transform = `translateZ(${(n - 1 - k) * gap + (k === 0 ? gap * 0.45 : 0)}px)`; });
    const sr = stage.getBoundingClientRect();
    const aw = (sr.width - 70) * 0.94, ah = sr.height * 0.9;
    // Perspective makes size depend on scale, so settle it in a few passes.
    let sc = 1, box;
    for (let i = 0; i < 4; i++) {
      stack.style.transform = `rotateX(${RX}deg) rotateZ(${RZ}deg) scale3d(${sc}, ${sc}, ${sc})`;
      let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
      for (const p of plates) { const q = p.getBoundingClientRect(); l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom); }
      box = { l, t, r, b };
      sc = Math.min(1.8, sc * Math.min(aw / (r - l), ah / (b - t)));
    }
    const cx = (box.l + box.r) / 2 - (sr.left + sr.width / 2), cy = (box.t + box.b) / 2 - (sr.top + sr.height / 2);
    fit = { s: sc, x: -cx - 28, y: -cy };
  }
  // ---------- Fit the live demo to the screen ----------
  function fitDemo() {
    if (!demo) return;
    const prev = demo.style.transform;
    demo.style.transform = "none";
    const box = live.getBoundingClientRect();
    const w = demo.offsetWidth, h = demo.offsetHeight;
    demo.style.transform = prev;
    if (!w || !h) return;
    state.demoScale = reduce ? Math.min(1, box.width / w) : Math.min(box.width / w, box.height / h, 1.6);
    if (reduce) demo.style.transform = state.demoScale < 1 ? `scale(${state.demoScale})` : "";
  }

  if (reduce) {
    sec.classList.add("xv--static", "is-past");
    fitDemo(); addEventListener("resize", fitDemo);
    state.t = state.tT = 1;
    render();
    return;
  }

  const span = () => Math.max(1, sec.offsetHeight - innerHeight);
  function showSlide(k) {
    slides.forEach((li, i) => li.classList.toggle("is-on", i === k));
    dotBtns.forEach((b, i) => b.classList.toggle("is-on", i === k));
    count.textContent = k >= 0 ? `${String(k + 1).padStart(2, "0")} / ${String(m).padStart(2, "0")}` : "";
  }
  function onScroll() {
    const p = clamp(-sec.getBoundingClientRect().top / span());
    state.liveT = smooth(p / LIVE_END);
    state.tT = smooth((p - OPEN_A) / (OPEN_B - OPEN_A));
    sec.classList.toggle("is-past", p > 0.004);
    const q = (p - OPEN_B) / (END - OPEN_B);
    const slide = p < OPEN_B * 0.85 ? -1 : Math.min(m - 1, Math.max(0, Math.floor(q * m)));
    if (slide !== state.slide) {
      state.slide = slide;
      if (state.hover < 0) showSlide(slide);
    }
    kick();
  }

  function render() {
    const s = state;
    s.t += (s.tT - s.t) * 0.14; if (Math.abs(s.tT - s.t) < 0.0005) s.t = s.tT;
    s.live += (s.liveT - s.live) * 0.2; if (Math.abs(s.liveT - s.live) < 0.0005) s.live = s.liveT;
    s.px += (s.pxT - s.px) * 0.1; s.py += (s.pyT - s.py) * 0.1;
    const t = s.t, L = s.live;
    let moving = s.t !== s.tT || s.live !== s.liveT || Math.abs(s.pxT - s.px) > 0.002 || Math.abs(s.pyT - s.py) > 0.002;

    // Live demo out, schematic in.
    if (demo && !reduce) {
      demo.style.transform = `scale(${(s.demoScale * (1 - 0.1 * L)).toFixed(4)})`;
      live.style.opacity = (1 - L).toFixed(3);
      live.style.visibility = L > 0.995 ? "hidden" : "";
      stage.style.opacity = clamp(L * 1.4).toFixed(3);
      panel.style.opacity = smooth((t - 0.7) / 0.3).toFixed(3);
    } else { stage.style.opacity = 1; panel.style.opacity = 1; }

    // Layer in focus: the hovered plate, else the current slide's layer.
    const focus = s.hover >= 0 ? s.hover : (s.slide >= 0 ? layerOf[s.slide] : -1);
    const rx = RX * t + s.py * -8 * t;
    const rz = RZ * t + s.px * 10 * t;
    const w = stack.offsetWidth, h = stack.offsetHeight;
    const gap = gapFor(w, h);
    // Scale to fit: assembled it fills the stage; apart, the measured exploded drawing fits.
    const sw = stage.clientWidth, sh = stage.clientHeight;
    const sA = Math.min(1.25, sw / w, sh / h);
    if (!fit) measure();
    const scale = sA + (fit.s - sA) * t;
    // Assembled, it sits centred on the page; as it opens it moves into its own column.
    const pr = pin.getBoundingClientRect(), sb = stage.getBoundingClientRect();
    const dx = (pr.left + pr.width / 2 - (sb.left + sb.width / 2)) * (1 - t) + fit.x * t;
    const dy = fit.y * t;
    stack.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) rotateX(${rx}deg) rotateZ(${rz}deg) scale3d(${scale.toFixed(4)}, ${scale.toFixed(4)}, ${scale.toFixed(4)})`;
    stage.style.setProperty("--t", t.toFixed(3));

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
    const sr = stage.getBoundingClientRect(), col = sr.width - 14;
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
    s.raf = moving && s.visible && !reduce ? requestAnimationFrame(render) : 0;
  }
  function kick() { if (!state.raf && state.visible) state.raf = requestAnimationFrame(render); }

  new IntersectionObserver(([e]) => { state.visible = e.isIntersecting; if (state.visible) onScroll(); }).observe(sec);
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", () => { fitDemo(); fit = null; onScroll(); });
  // Demos can change size (fonts loading, content switching), so keep the fit honest.
  if (demo) new ResizeObserver(() => { fitDemo(); kick(); }).observe(demo);
  fitDemo(); onScroll(); render();

  // Pointer: a small change of viewing angle, like turning the drawing in your hands.
  stage.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const r = stage.getBoundingClientRect();
    state.pxT = (e.clientX - r.left) / r.width - 0.5;
    state.pyT = (e.clientY - r.top) / r.height - 0.5;
    kick();
  });
  stage.addEventListener("pointerleave", () => { state.pxT = state.pyT = 0; setHover(-1); });

  // Hovering a plate (once apart) shows that layer's slide; leaving goes back to where you were.
  function setHover(k) {
    if (state.hover === k) return;
    state.hover = k;
    const slide = k >= 0 ? layerOf.indexOf(k) : -1;
    showSlide(slide >= 0 ? slide : state.slide);
    kick();
  }
  plates.forEach((p, k) => {
    p.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && state.t > 0.8) setHover(k); });
    p.addEventListener("pointerleave", () => setHover(-1));
  });

  function jump(k) {
    const top = sec.getBoundingClientRect().top + scrollY;
    const at = OPEN_B + ((k + 0.5) / m) * (END - OPEN_B);
    scrollTo({ top: top + at * span(), behavior: "smooth" });
  }
}

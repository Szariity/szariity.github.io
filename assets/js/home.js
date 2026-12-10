import { reduceMotion } from "./main.js";
import { built } from "./build.js";

document.getElementById("yr").textContent = new Date().getFullYear();

/* ---------- Hero: a field of dots in every project's colour that scatters from the cursor ---------- */
const canvas = document.getElementById("field");
const ctx = canvas.getContext("2d");
const COLORS = ["#c99cff", "#ff5fd2", "#f2b15c", "#62d86b", "#38c6ff", "#5b8def", "#e9c46a", "#7b86ff"];
let dots = [], W = 0, H = 0, dpr = 1;
const mouse = { x: -9999, y: -9999 };

function build() {
  dpr = Math.min(devicePixelRatio || 1, 2);
  W = canvas.clientWidth; H = canvas.clientHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const gap = W < 700 ? 34 : 28;
  dots = [];
  for (let y = gap / 2; y < H; y += gap) {
    for (let x = gap / 2; x < W; x += gap) {
      dots.push({ hx: x, hy: y, x, y, vx: 0, vy: 0, c: COLORS[(Math.random() * COLORS.length) | 0], p: Math.random() * Math.PI * 2 });
    }
  }
}

function frame(t) {
  ctx.clearRect(0, 0, W, H);
  for (const d of dots) {
    const dx = d.x - mouse.x, dy = d.y - mouse.y;
    const dist2 = dx * dx + dy * dy;
    const R = 140;
    if (dist2 < R * R) {
      const dist = Math.sqrt(dist2) || 1;
      const f = (1 - dist / R) * 6;
      d.vx += (dx / dist) * f; d.vy += (dy / dist) * f;
    }
    d.vx += (d.hx - d.x) * 0.04; d.vy += (d.hy - d.y) * 0.04;
    d.vx *= 0.82; d.vy *= 0.82;
    d.x += d.vx; d.y += d.vy;
    const moved = Math.min(1, Math.hypot(d.x - d.hx, d.y - d.hy) / 30);
    const twinkle = 0.25 + 0.15 * Math.sin(t / 900 + d.p);
    ctx.globalAlpha = Math.min(1, twinkle + moved * 0.8);
    ctx.fillStyle = d.c;
    ctx.beginPath(); ctx.arc(d.x, d.y, 1.3 + moved * 1.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (!reduceMotion) requestAnimationFrame(frame);
}

addEventListener("resize", build);
addEventListener("pointermove", (e) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
});
addEventListener("pointerleave", () => { mouse.x = mouse.y = -9999; });
build();
requestAnimationFrame(frame);

/* ---------- Headline: types through a few endings ---------- */
const morph = document.getElementById("morph");
const PHRASES = ["feel good to use.", "glow on walls.", "roll dice.", "replace taskbars.", "tame chat.", "run themselves."];
if (!reduceMotion) {
  let i = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  (async function loop() {
    await built(document.querySelector(".hero__title")); // let the agents finish typing it first
    await sleep(2200);
    morph.classList.add("is-typing");
    for (;;) {
      const cur = PHRASES[i];
      for (let n = cur.length; n >= 0; n--) { morph.textContent = cur.slice(0, n); await sleep(28); }
      i = (i + 1) % PHRASES.length;
      const next = PHRASES[i];
      for (let n = 1; n <= next.length; n++) { morph.textContent = next.slice(0, n); await sleep(55); }
      await sleep(2200);
    }
  })();
}

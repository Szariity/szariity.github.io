// Shared behaviour for every page: scroll reveals, card tilt, tabs, sound.
import { sfx } from "./sound.js";
import "./arrive.js"; // project pages: one-agent "open" (runs before the reveal observer below)
import "./explode.js"; // project pages: scroll-driven exploded view

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Fade/slide elements in as they scroll into view.
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
  }
}, { threshold: 0.15 });
document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

// 3D tilt + layered parallax on cards that ask for it (no glow: see .card in home.css).
if (!reduceMotion) {
  document.querySelectorAll("[data-tilt]").forEach((card) => {
    card.addEventListener("pointermove", (ev) => {
      const r = card.getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width;
      const y = (ev.clientY - r.top) / r.height;
      card.style.setProperty("--px", (x - 0.5).toFixed(3));
      card.style.setProperty("--py", (y - 0.5).toFixed(3));
      card.style.transform = `perspective(900px) rotateY(${(x - 0.5) * 6}deg) rotateX(${(0.5 - y) * 6}deg) translateY(-4px)`;
    });
    card.addEventListener("pointerleave", () => {
      card.style.transform = "";
      card.style.setProperty("--px", 0); card.style.setProperty("--py", 0);
    });
  });
}

// Simple tab groups: <div data-tabs> with [data-tab] buttons and [data-panel] panels.
document.querySelectorAll("[data-tabs]").forEach((group) => {
  const buttons = group.querySelectorAll("[data-tab]");
  const panels = group.querySelectorAll("[data-panel]");
  const show = (name) => {
    buttons.forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === name)));
    panels.forEach((p) => { p.hidden = p.dataset.panel !== name; });
  };
  buttons.forEach((b) => b.addEventListener("click", () => {
    show(b.dataset.tab);
    history.replaceState(null, "", `#${b.dataset.tab}`);
  }));
  const fromHash = location.hash.slice(1);
  if (!buttons.length) return;
  show([...buttons].some((b) => b.dataset.tab === fromHash) ? fromHash : buttons[0].dataset.tab);
});

export { reduceMotion, sfx };

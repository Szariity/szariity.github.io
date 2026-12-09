import { reduceMotion } from "./main.js";

document.getElementById("yr").textContent = new Date().getFullYear();

/* ---------- Showcase: tiles tilt back, then settle flat as you scroll ---------- */
const grid = document.getElementById("showcaseGrid");
const showcase = document.getElementById("showcase");
function onScroll() {
  const r = showcase.getBoundingClientRect();
  const p = Math.min(1, Math.max(0, 1 - (r.top - innerHeight * 0.15) / (innerHeight * 0.7)));
  grid.style.setProperty("--rx", `${28 * (1 - p)}deg`);
  grid.style.setProperty("--sc", `${0.86 + 0.14 * p}`);
}

/* ---------- About statement: words light up as you read down ---------- */
const st = document.getElementById("statement");
st.innerHTML = st.textContent.trim().split(/\s+/).map((w) => `<span class="w">${w}</span>`).join(" ");
const words = [...st.querySelectorAll(".w")];
function lightWords() {
  const r = st.getBoundingClientRect();
  const p = Math.min(1, Math.max(0, (innerHeight * 0.8 - r.top) / (r.height + innerHeight * 0.3)));
  const n = Math.round(p * words.length);
  words.forEach((w, i) => w.classList.toggle("on", i < n));
}

if (reduceMotion) {
  grid.style.setProperty("--rx", "0deg"); grid.style.setProperty("--sc", "1");
  words.forEach((w) => w.classList.add("on"));
} else {
  let ticking = false;
  addEventListener("scroll", () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => { onScroll(); lightWords(); ticking = false; });
  }, { passive: true });
  onScroll(); lightWords();
}

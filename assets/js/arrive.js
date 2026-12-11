// Project pages: a quick one-agent "open". The card you clicked grows into the page's demo
// (a cross-page view transition, see base.css), and a single agent cursor in the project's
// colour sketches the header as a faint blueprint before the real text fades in.
// Skipped for reduced motion and back/forward visits. Takes about a second.

const hero = document.querySelector(".p-hero");
const nav = performance.getEntriesByType?.("navigation")[0];
const skip = !hero || matchMedia("(prefers-reduced-motion: reduce)").matches || nav?.type === "back_forward";

if (!skip) {
  // The demo is the view-transition target, so it must be visible straight away.
  hero.querySelectorAll(".p-demo, .globe").forEach((el) => el.classList.remove("reveal"));
  const parts = [...hero.querySelectorAll(":scope > .eyebrow, .p-hero__title, .p-hero__tag")];
  parts.forEach((el) => { el.classList.remove("reveal"); el.classList.add("arr-wait"); });
  if (parts.length) run(parts);
}

async function run(parts) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#8fb4ff";
  const layer = document.createElement("div");
  layer.className = "arr-layer"; layer.setAttribute("aria-hidden", "true");
  layer.style.setProperty("--c", accent);
  document.body.append(layer);

  // Blueprint first: faint dashed outlines where the header will go.
  const rects = parts.map((el) => el.getBoundingClientRect());
  const ghosts = rects.map((r, i) => {
    const g = document.createElement("div");
    g.className = "arr-ghost";
    Object.assign(g.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, animationDelay: `${i * 60}ms` });
    layer.append(g);
    return g;
  });

  const cur = document.createElement("div");
  cur.className = "arr-agent";
  cur.innerHTML = `<svg viewBox="0 0 16 20" width="16" height="20"><path d="M1.2 1.2v15.6l4.1-3.7 2.7 6 2.6-1.1-2.7-5.9h5.4z"/></svg>`;
  layer.append(cur);
  const TEMPO = 1.25; // same pace boost as the home page swarm
  const at = (x, y, ms) => {
    ms /= TEMPO;
    cur.style.transition = `transform ${ms}ms cubic-bezier(.65,0,.35,1)`;
    cur.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    return sleep(ms);
  };
  cur.style.transform = `translate3d(-30px, ${rects[0].top - 20}px, 0)`;
  await sleep(250); // let the card finish growing into the page
  cur.classList.add("is-on");

  // Sketch title first (it matters most), then the tag line, then the small label.
  const order = parts.map((el, i) => i).sort((a, b) => (parts[b].matches(".p-hero__title") - parts[a].matches(".p-hero__title")) || a - b);
  for (const i of order) {
    const r = rects[i];
    await at(r.left, r.top, 240);
    ghosts[i].classList.add("is-drawn");
    await at(r.left + Math.min(r.width, 520), r.bottom, parts[i].matches(".p-hero__title") ? 260 : 200);
    parts[i].classList.remove("arr-wait");
    parts[i].classList.add("arr-in");
    ghosts[i].classList.add("is-out");
  }
  await at(innerWidth + 40, rects[order.at(-1)].bottom - 40, 380);
  layer.remove();
}

// Never leave anything hidden if focus lands there.
document.addEventListener("focusin", (e) => e.target.closest?.(".arr-wait")?.classList.remove("arr-wait"));

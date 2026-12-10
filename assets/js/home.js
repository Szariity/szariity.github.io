import { reduceMotion } from "./main.js";
import { built } from "./build.js";

document.getElementById("yr").textContent = new Date().getFullYear();

/* ---------- Headline: types through a few endings ---------- */
const title = document.querySelector(".hero__title");
const morph = document.getElementById("morph");
const PHRASES = ["feel good to use.", "glow on walls.", "roll dice.", "replace taskbars.", "tame chat.", "run themselves."];
if (!reduceMotion) {
  let i = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // The agent cursors can tear the headline down and rebuild it, so pause whenever it isn't built.
  const write = async (text) => { await built(title); morph.textContent = text; };
  (async function loop() {
    await built(title);
    await sleep(2200);
    morph.classList.add("is-typing");
    for (;;) {
      const cur = PHRASES[i];
      for (let n = cur.length; n >= 0; n--) { await write(cur.slice(0, n)); await sleep(28); }
      i = (i + 1) % PHRASES.length;
      const next = PHRASES[i];
      for (let n = 1; n <= next.length; n++) { await write(next.slice(0, n)); await sleep(55); }
      await sleep(2200);
    }
  })();
}

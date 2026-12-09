// Site-wide sound. Everything is synthesised live with the Web Audio API (no audio files).
// Off by default; the nav toggle turns it on and the choice is remembered.
// Each page picks a voice with <body data-sound="...">, so sound changes with the theme too.

const VOICES = {
  home:     { wave: "sine",     root: 523.25, pad: [130.81, 196.0],  bright: 2400 },
  glass:    { wave: "sine",     root: 659.25, pad: [164.81, 246.94], bright: 5200, shimmer: true },
  wallmap:  { wave: "triangle", root: 440.0,  pad: [110.0, 164.81],  bright: 1800 },
  delve:    { wave: "triangle", root: 293.66, pad: [73.42, 110.0],   bright: 900 },
  chatdeck: { wave: "square",   root: 523.25, pad: null,             bright: 3000 },
  mouse:    { wave: "sine",     root: 783.99, pad: [196.0, 293.66],  bright: 3600 },
  tandem:   { wave: "sine",     root: 587.33, pad: [146.83, 220.0],  bright: 2800 },
  declare:  { wave: "sine",     root: 392.0,  pad: [98.0, 146.83],   bright: 1600, shimmer: true },
  discord:  { wave: "sine",     root: 698.46, pad: null,             bright: 3200 },
  terminal: { wave: "square",   root: 880.0,  pad: [55.0, 82.41],    bright: 1400 },
  intune:   { wave: "sine",     root: 493.88, pad: [123.47, 185.0],  bright: 2600 },
  copilot:  { wave: "sine",     root: 554.37, pad: [138.59, 207.65], bright: 3000, shimmer: true },
  atlas:    { wave: "square",   root: 220.0,  pad: [55.0, 58.27],    bright: 700 },
};
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // major pentatonic, so any order sounds musical
const voice = VOICES[document.body.dataset.sound] || VOICES.home;
const KEY = "szariity-sound";

let ctx, master, padNodes, on = localStorage.getItem(KEY) === "on";

function audio() {
  if (ctx) return ctx;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = 0.5;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  return ctx;
}

function note(freq, { dur = 0.18, vol = 0.12, wave = voice.wave, delay = 0, layer = true } = {}) {
  if (!on) return;
  const c = audio(); const t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
  o.type = wave; o.frequency.value = freq;
  f.type = "lowpass"; f.frequency.value = voice.bright;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(wave === "square" ? vol * 0.35 : vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
  if (voice.shimmer && layer) note(freq * 2, { dur: dur * 1.6, vol: vol * 0.18, wave: "sine", delay: delay + 0.01, layer: false });
}
const step = (i) => voice.root * Math.pow(2, SCALE[((i % SCALE.length) + SCALE.length) % SCALE.length] / 12);

export const sfx = {
  hover: (i = 0) => note(step(i), { dur: 0.22, vol: 0.06 }),
  tap: (i = 2) => note(step(i), { dur: 0.12, vol: 0.1 }),
  success: () => [0, 2, 4].forEach((n, k) => note(step(n + 3), { dur: 0.35, vol: 0.09, delay: k * 0.09 })),
  fail: () => [3, 1].forEach((n, k) => note(step(n) / 2, { dur: 0.3, vol: 0.1, delay: k * 0.12 })),
  note: (i, opts) => note(step(i), opts),
  get on() { return on; },
};

// Soft ambient pad that sits under each page in its own key.
function pad(start) {
  if (!voice.pad) return;
  const c = audio();
  if (start && !padNodes) {
    const g = c.createGain(); g.gain.value = 0;
    const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 500;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 250;
    lfo.connect(lg).connect(f.frequency); lfo.start();
    const oscs = voice.pad.flatMap((hz) => [-4, 4].map((d) => { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = hz; o.detune.value = d; o.connect(f); o.start(); return o; }));
    f.connect(g).connect(master);
    g.gain.linearRampToValueAtTime(0.035, c.currentTime + 3);
    padNodes = { g, oscs: [...oscs, lfo] };
  } else if (!start && padNodes) {
    const { g, oscs } = padNodes; padNodes = null;
    g.gain.cancelScheduledValues(c.currentTime);
    g.gain.setTargetAtTime(0, c.currentTime, 0.3);
    oscs.forEach((o) => o.stop(c.currentTime + 1.5));
  }
}

// ---------- Nav toggle ----------
const links = document.querySelector(".nav__links");
const btn = document.createElement("button");
btn.className = "sound-toggle"; btn.type = "button";
btn.innerHTML = `<span class="sound-toggle__bars"><i></i><i></i><i></i><i></i></span><span class="sound-toggle__label"></span>`;
const paint = () => { btn.classList.toggle("is-on", on); btn.setAttribute("aria-pressed", String(on)); btn.setAttribute("aria-label", on ? "Turn sound off" : "Turn sound on"); btn.querySelector(".sound-toggle__label").textContent = on ? "Sound on" : "Sound off"; };
paint();
links?.append(btn);
btn.addEventListener("click", () => {
  on = !on; localStorage.setItem(KEY, on ? "on" : "off"); paint();
  if (on) { audio().resume(); sfx.success(); pad(true); } else pad(false);
});

// Browsers only allow audio after a gesture, so the remembered "on" state wakes up on the first one.
addEventListener("pointerdown", () => { if (on) { audio().resume(); pad(true); } }, { once: true });

// ---------- Wiring: the whole site is playable ----------
// Hovering across project tiles plays a rising scale, so sweeping the grid makes a little melody.
document.querySelectorAll(".tile, .p-next").forEach((el, i) => el.addEventListener("pointerenter", () => sfx.hover(i)));
document.querySelectorAll(".btn, .nav__links a, .more").forEach((el) => el.addEventListener("pointerenter", () => sfx.hover(5)));
let n = 0;
document.addEventListener("pointerdown", (e) => {
  if (e.target.closest(".sound-toggle")) return;
  if (e.target.closest("a, button, .p-demo, [data-tab]")) sfx.tap(n++ % 6);
});

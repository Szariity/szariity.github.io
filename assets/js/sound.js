// Site-wide sound. Everything is synthesised live with the Web Audio API (no audio files).
// Off by default; the nav toggle turns it on and the choice is remembered.
// Each page picks a voice with <body data-sound="...">, so sound changes with the theme too.

// Each voice is just a key (root note in Hz). The sound design is the same everywhere:
// a deep, slow, warm bed instead of a buzzy drone, glassy FM "bells" for moments that matter,
// and near-silent ticks for small things (hover, agents placing pieces). Everything runs
// through a short generated reverb so it sounds expensive rather than beepy.
const VOICES = {
  home: 146.83, glass: 164.81, wallmap: 138.59, delve: 110.0, chatdeck: 130.81, mouse: 155.56,
  tandem: 146.83, declare: 123.47, discord: 155.56, terminal: 130.81, intune: 138.59, copilot: 146.83, atlas: 110.0,
};
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24]; // minor pentatonic: cool, never clashes
const root = VOICES[document.body.dataset.sound] || VOICES.home;
const KEY = "szariity-sound";

let ctx, master, wet, bed, on = localStorage.getItem(KEY) === "on";

function audio() {
  if (ctx) return ctx;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = 0.7;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
  master.connect(comp).connect(ctx.destination);
  // Reverb: a decaying noise impulse, stereo. Sent from everything at a low level.
  const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  const conv = ctx.createConvolver(); conv.buffer = ir;
  wet = ctx.createGain(); wet.gain.value = 0.32;
  wet.connect(conv).connect(master);
  return ctx;
}
const out = (node, send = 1) => { node.connect(master); if (send) { const g = ctx.createGain(); g.gain.value = send; node.connect(g).connect(wet); } };
const step = (i) => root * 2 * Math.pow(2, SCALE[((i % SCALE.length) + SCALE.length) % SCALE.length] / 12);

// A glassy FM bell: sine carrier, sine modulator at 2x that fades faster than the note.
function bell(freq, { dur = 0.5, vol = 0.07, delay = 0 } = {}) {
  if (!on) return;
  const c = audio(), t = c.currentTime + delay;
  const car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
  car.frequency.value = freq; mod.frequency.value = freq * 2;
  mg.gain.setValueAtTime(freq * 1.4, t); mg.gain.exponentialRampToValueAtTime(1, t + dur * 0.6);
  mod.connect(mg).connect(car.frequency);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  car.connect(g); out(g, 0.9);
  car.start(t); mod.start(t); car.stop(t + dur + 0.1); mod.stop(t + dur + 0.1);
}
// A tiny filtered click: felt more than heard.
function tick({ vol = 0.05, freq = 5200, delay = 0 } = {}) {
  if (!on) return;
  const c = audio(), t = c.currentTime + delay, n = c.sampleRate * 0.02;
  const buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 3; g.gain.value = vol;
  src.connect(f).connect(g); out(g, 0.4); src.start(t);
}
// A soft sub drop: the "weight" under a confirm.
function thump({ vol = 0.22, from = 95, to = 42, dur = 0.55, delay = 0 } = {}) {
  if (!on) return;
  const c = audio(), t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.8);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); out(g, 0.15); o.start(t); o.stop(t + dur + 0.05);
}

function note(freq, { dur = 0.4, vol = 0.06, delay = 0 } = {}) { bell(freq, { dur: Math.max(0.25, dur * 2.2), vol: Math.min(vol, 0.08), delay }); }

export const sfx = {
  hover: () => tick({ vol: 0.035 }),
  tap: (i = 2) => { tick({ vol: 0.06, freq: 2400 }); bell(step(i), { dur: 0.45, vol: 0.045 }); },
  success: () => { thump(); [0, 2, 4].forEach((n, k) => bell(step(n + 3), { dur: 1.1, vol: 0.05, delay: 0.04 + k * 0.07 })); },
  fail: () => { thump({ vol: 0.16, from: 70, to: 38 }); bell(step(1) / 2, { dur: 0.6, vol: 0.05, delay: 0.05 }); },
  tick: (opts) => tick(opts),
  note: (i, opts) => note(step(i), opts),
  get on() { return on; },
};

// The bed: a warm minor-9 chord on soft sines and triangles under a dark low-pass, each voice
// breathing at its own slow rate. Quiet, no buzz, no beat. It sits under the page, not on it.
function pad(start) {
  const c = audio();
  if (start && !bed) {
    const g = c.createGain(); g.gain.value = 0;
    const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 620; f.Q.value = 0.4;
    const nodes = [];
    [[0, "sine", 1], [7, "sine", 0.6], [15, "triangle", 0.35], [22, "triangle", 0.25], [26, "sine", 0.2]].forEach(([semi, type, amp], k) => {
      const o = c.createOscillator(), vg = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
      o.type = type; o.frequency.value = (root / 2) * Math.pow(2, semi / 12); o.detune.value = (k % 2 ? 3 : -3);
      vg.gain.value = amp * 0.6; lfo.frequency.value = 0.04 + k * 0.017; lg.gain.value = amp * 0.4;
      lfo.connect(lg).connect(vg.gain);
      o.connect(vg).connect(f); o.start(); lfo.start(); nodes.push(o, lfo);
    });
    f.connect(g); out(g, 0.6);
    g.gain.linearRampToValueAtTime(0.06, c.currentTime + 4);
    bed = { g, nodes };
  } else if (!start && bed) {
    const { g, nodes } = bed; bed = null;
    g.gain.cancelScheduledValues(c.currentTime);
    g.gain.setTargetAtTime(0, c.currentTime, 0.4);
    nodes.forEach((o) => o.stop(c.currentTime + 2));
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
// Hovers get a near-silent tick; clicks get a soft bell.
document.querySelectorAll(".card, .p-next, .btn, .nav__links a, .more").forEach((el) => el.addEventListener("pointerenter", () => sfx.hover()));
let n = 0;
document.addEventListener("pointerdown", (e) => {
  if (e.target.closest(".sound-toggle")) return;
  if (e.target.closest("a, button, .p-demo, [data-tab]")) sfx.tap(n++ % 6);
});

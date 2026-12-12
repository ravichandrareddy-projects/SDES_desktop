/**
 * Realistic rain + soft piano / electric-keys voices for Focus Music.
 * Everything is synthesised (no samples). Shared by focusAudio.ts.
 */

/* ───────────── helpers ───────────── */

/** Small deterministic PRNG so pieces vary but tests are repeatable. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function makeReverb(ctx: BaseAudioContext, seconds: number, decay: number, seed = 7): ConvolverNode {
  const rnd = mulberry32(seed);
  const len = Math.floor(ctx.sampleRate * seconds);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  const c = ctx.createConvolver();
  c.buffer = ir;
  return c;
}

/**
 * Runs `step(time, index)` on a fixed grid. Live: schedules ~2s ahead on a timer.
 * Offline (horizon set): schedules everything up front.
 */
function gridScheduler(
  ctx: BaseAudioContext,
  stepSeconds: number,
  step: (t: number, index: number) => void,
  horizon?: number,
): () => void {
  let next = ctx.currentTime + 0.1;
  let index = 0;
  let stopped = false;
  const fill = (until: number) => {
    while (!stopped && next < until) {
      step(next, index++);
      next += stepSeconds;
    }
  };
  if (horizon !== undefined) {
    fill(ctx.currentTime + horizon);
    return () => { stopped = true; };
  }
  fill(ctx.currentTime + 2.5);
  const timer = setInterval(() => fill(ctx.currentTime + 2.5), 500);
  return () => { stopped = true; clearInterval(timer); };
}

/* ───────────── rain ───────────── */

export type RainIntensity = "light" | "medium" | "heavy";
export type RainSurface = "open" | "window" | "roof";

interface DropOpts {
  perSecond: number;
  surface: RainSurface;
  seed: number;
}

/**
 * Pre-renders a stereo buffer full of individual rain drops:
 *  - ticks: tiny bright noise clicks (most drops)
 *  - patter: short resonant "pit" when a drop hits a surface
 *  - plops: rising bubble chirp when a drop lands in water (open rain)
 *  - taps: lower, glassy knocks (window) / woody knocks (roof)
 */
function dropsBuffer(ctx: BaseAudioContext, seconds: number, o: DropOpts): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, len, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const rnd = mulberry32(o.seed);
  const count = Math.floor(o.perSecond * seconds);
  const guard = Math.floor(sr * 0.08); // keep the loop point clean

  const add = (start: number, sample: (i: number) => number, n: number, pan: number) => {
    const gl = Math.cos((pan * Math.PI) / 2);
    const gr = Math.sin((pan * Math.PI) / 2);
    for (let i = 0; i < n && start + i < len - guard; i++) {
      const v = sample(i);
      L[start + i] += v * gl;
      R[start + i] += v * gr;
    }
  };

  for (let k = 0; k < count; k++) {
    const start = guard + Math.floor(rnd() * (len - 3 * guard));
    const pan = 0.1 + rnd() * 0.8;
    const dist = 0.35 + rnd() * 0.65; // nearer drops are louder & brighter
    const kind = rnd();

    if (kind < 0.62) {
      // tick: 1.5–6 ms of high-passed noise with a sharp decay
      const n = Math.floor(sr * (0.0015 + rnd() * 0.0045));
      const amp = 0.05 + 0.16 * dist;
      let prev = 0;
      add(start, i => {
        const w = rnd() * 2 - 1;
        const hp = w - prev * 0.6; prev = w;
        return hp * amp * Math.exp(-i / (n * 0.28));
      }, n, pan);
    } else if (kind < 0.9) {
      // patter: damped ping on a surface
      const f = o.surface === "window" ? 1600 + rnd() * 2600 : o.surface === "roof" ? 900 + rnd() * 1600 : 2200 + rnd() * 3200;
      const tau = (o.surface === "window" ? 0.006 : 0.004) + rnd() * 0.006;
      const n = Math.floor(sr * tau * 6);
      const amp = 0.04 + 0.1 * dist;
      const ph = rnd() * Math.PI * 2;
      add(start, i => {
        const t = i / sr;
        const click = i < 40 ? (rnd() * 2 - 1) * (1 - i / 40) * 0.6 : 0;
        return (Math.sin(2 * Math.PI * f * t + ph) + click) * amp * Math.exp(-t / tau);
      }, n, pan);
    } else if (kind < 0.97 || o.surface === "open") {
      // plop: Minnaert bubble — sine whose pitch rises as it decays
      const f0 = 700 + rnd() * 1500;
      const tau = 0.007 + rnd() * 0.01;
      const n = Math.floor(sr * tau * 7);
      const amp = (o.surface === "open" ? 0.08 : 0.04) + 0.08 * dist;
      let phase = 0;
      add(start, i => {
        const t = i / sr;
        const f = f0 * (1 + 0.9 * (t / (tau * 4)));
        phase += (2 * Math.PI * f) / sr;
        return Math.sin(phase) * amp * Math.exp(-t / tau);
      }, n, pan);
    } else {
      // tap: heavier drop / gutter drip, lower and rounder
      const f = o.surface === "roof" ? 260 + rnd() * 300 : 520 + rnd() * 600;
      const tau = 0.012 + rnd() * 0.02;
      const n = Math.floor(sr * tau * 6);
      const amp = 0.06 + 0.08 * dist;
      add(start, i => {
        const t = i / sr;
        return Math.sin(2 * Math.PI * f * t) * amp * Math.exp(-t / tau);
      }, n, pan);
    }
  }
  return buf;
}

/** Pink noise "hiss" of distant rain, stereo, loop-safe. */
function rainBedBuffer(ctx: BaseAudioContext, seconds: number, seed: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  const rnd = mulberry32(seed);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = rnd() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    const fade = Math.floor(ctx.sampleRate * 0.1);
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      d[i] = d[i] * t + d[len - fade + i] * (1 - t);
    }
  }
  return buf;
}

const INTENSITY = {
  light: { drops: 45, bed: 0.22, bedLp: 5200 },
  medium: { drops: 110, bed: 0.34, bedLp: 6500 },
  heavy: { drops: 240, bed: 0.5, bedLp: 8000 },
} as const;

/**
 * A complete rain layer: hiss bed + two drop layers with different loop lengths
 * (so the pattern practically never repeats) + slow gusts.
 */
export function rainLayer(
  ctx: BaseAudioContext,
  out: AudioNode,
  intensity: RainIntensity = "medium",
  surface: RainSurface = "open",
  seed = 1,
): () => void {
  const cfg = INTENSITY[intensity];
  const nodes: AudioScheduledSourceNode[] = [];
  const bus = ctx.createGain();
  bus.gain.value = 1;
  bus.connect(out);

  // 1) bed
  const bed = ctx.createBufferSource();
  bed.buffer = rainBedBuffer(ctx, 9.3, seed + 11);
  bed.loop = true;
  const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = surface === "roof" ? 150 : 350;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = surface === "window" ? cfg.bedLp * 0.7 : cfg.bedLp;
  const bedGain = ctx.createGain(); bedGain.gain.value = cfg.bed;
  bed.connect(hp).connect(lp).connect(bedGain).connect(bus);
  nodes.push(bed);

  // 2) drops — near (bright) and far (filtered) layers, different lengths
  const near = ctx.createBufferSource();
  near.buffer = dropsBuffer(ctx, 11.7, { perSecond: cfg.drops * 0.45, surface, seed: seed + 23 });
  near.loop = true;
  near.connect(bus);
  nodes.push(near);

  const far = ctx.createBufferSource();
  far.buffer = dropsBuffer(ctx, 14.3, { perSecond: cfg.drops * 0.55, surface, seed: seed + 47 });
  far.loop = true;
  const farLp = ctx.createBiquadFilter(); farLp.type = "lowpass"; farLp.frequency.value = 3800;
  const farGain = ctx.createGain(); farGain.gain.value = 0.55;
  far.connect(farLp).connect(farGain).connect(bus);
  nodes.push(far);

  // 3) gusts: the whole rain swells gently every ~15–25 s
  const gust = ctx.createOscillator(); gust.frequency.value = 0.047;
  const gustDepth = ctx.createGain(); gustDepth.gain.value = 0.12;
  gust.connect(gustDepth).connect(bus.gain);
  const gust2 = ctx.createOscillator(); gust2.frequency.value = 0.071;
  const gustDepth2 = ctx.createGain(); gustDepth2.gain.value = 800;
  gust2.connect(gustDepth2).connect(lp.frequency);
  nodes.push(gust, gust2);

  const t = ctx.currentTime;
  bed.start(t); near.start(t, 3.1); far.start(t, 7.9); gust.start(t); gust2.start(t);
  return () => {
    for (const n of nodes) { try { n.stop(); } catch { /* ignore */ } }
    try { bus.disconnect(); } catch { /* ignore */ }
  };
}

/* ───────────── piano ───────────── */

/** One soft piano note: inharmonic partials, hammer thump, natural decay. */
export function pianoNote(ctx: BaseAudioContext, out: AudioNode, t: number, midi: number, velocity: number, hold: number) {
  const f0 = midiHz(midi);
  const B = 0.00035; // string inharmonicity
  const baseDecay = Math.min(6, Math.max(1.2, 4.2 * Math.pow(220 / f0, 0.45)));
  const noteOut = ctx.createGain();
  noteOut.gain.value = 1;
  // brightness follows velocity
  const tone = ctx.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = 1200 + velocity * 4200;
  tone.Q.value = 0.3;
  noteOut.connect(tone).connect(out);

  const partials = f0 > 1000 ? 5 : 8;
  for (let n = 1; n <= partials; n++) {
    const f = n * f0 * Math.sqrt(1 + B * n * n);
    if (f > 12000) break;
    const osc = ctx.createOscillator();
    osc.frequency.value = f;
    osc.detune.value = (n % 2 ? 1 : -1) * 1.5; // tiny beating like real unison strings
    const g = ctx.createGain();
    const amp = (velocity * 0.32) / Math.pow(n, 1.15);
    const decay = baseDecay / Math.pow(n, 0.7);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.004);
    g.gain.setTargetAtTime(amp * 0.35, t + 0.004, 0.08 + decay * 0.04); // quick initial drop
    g.gain.setTargetAtTime(0, t + 0.2, decay / 3); // long tail
    g.gain.setTargetAtTime(0, t + hold, 0.12); // damper
    osc.connect(g).connect(noteOut);
    osc.start(t);
    osc.stop(t + Math.min(hold + 1.2, decay * 2.2 + 0.3));
  }

  // hammer: very short soft thump
  const len = Math.floor(ctx.sampleRate * 0.03);
  const hb = ctx.createBuffer(1, len, ctx.sampleRate);
  const hd = hb.getChannelData(0);
  for (let i = 0; i < len; i++) hd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.15));
  const hs = ctx.createBufferSource();
  hs.buffer = hb;
  const hf = ctx.createBiquadFilter(); hf.type = "bandpass"; hf.frequency.value = Math.min(3000, f0 * 3); hf.Q.value = 1.2;
  const hg = ctx.createGain(); hg.gain.value = 0.05 * velocity;
  hs.connect(hf).connect(hg).connect(noteOut);
  hs.start(t);
}

/** Soft electric-piano (Rhodes-like) note using FM: warm body + gentle bell "tine". */
export function keysNote(ctx: BaseAudioContext, out: AudioNode, t: number, midi: number, velocity: number, hold: number) {
  const f = midiHz(midi);
  const carrier = ctx.createOscillator(); carrier.frequency.value = f;
  const mod = ctx.createOscillator(); mod.frequency.value = f; // ratio 1 → warm
  const modGain = ctx.createGain();
  modGain.gain.setValueAtTime(f * 1.6 * velocity, t);
  modGain.gain.setTargetAtTime(f * 0.25, t, 0.25);
  mod.connect(modGain).connect(carrier.frequency);

  const tine = ctx.createOscillator(); tine.frequency.value = f * 4.01;
  const tineGain = ctx.createGain();
  tineGain.gain.setValueAtTime(0.05 * velocity, t);
  tineGain.gain.setTargetAtTime(0, t, 0.12);

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(0.16 * velocity, t + 0.006);
  amp.gain.setTargetAtTime(0, t + 0.01, 1.4);
  amp.gain.setTargetAtTime(0, t + hold, 0.25);

  // slow tremolo, like a classic suitcase piano
  const trem = ctx.createOscillator(); trem.frequency.value = 4.2;
  const tremDepth = ctx.createGain(); tremDepth.gain.value = 0.025 * velocity;
  trem.connect(tremDepth).connect(amp.gain);

  carrier.connect(amp);
  tine.connect(tineGain).connect(amp);
  amp.connect(out);
  const end = t + hold + 1.5;
  for (const o of [carrier, mod, tine, trem]) { o.start(t); o.stop(end); }
}

/* ───────────── generative pieces ───────────── */

type NoteFn = typeof pianoNote;

interface PieceOpts {
  /** chord progression as MIDI note lists (low → high) */
  chords: number[][];
  /** melody scale (MIDI notes) */
  scale: number[];
  beatSeconds: number;
  beatsPerChord: number;
  voice: NoteFn;
  /** 0..1 how busy the right hand is */
  melodyDensity: number;
  seed: number;
}

/**
 * Slow, calm improvisation: bass note on the bar, a soft broken chord,
 * and a sparse melody that mostly moves by small steps.
 */
export function generativePiece(ctx: BaseAudioContext, out: AudioNode, o: PieceOpts, horizon?: number): () => void {
  const rnd = mulberry32(o.seed);
  let lastMelodyIdx = Math.floor(o.scale.length / 2);
  return gridScheduler(ctx, o.beatSeconds, (t, beat) => {
    const bar = Math.floor(beat / o.beatsPerChord);
    const inBar = beat % o.beatsPerChord;
    const chord = o.chords[bar % o.chords.length];
    const human = () => (rnd() - 0.5) * 0.03; // timing humanisation
    const barLen = o.beatSeconds * o.beatsPerChord;

    if (inBar === 0) {
      // left hand: bass + open fifth, held through the bar
      o.voice(ctx, out, t + human(), chord[0] - 12, 0.42 + rnd() * 0.08, barLen * 0.95);
      o.voice(ctx, out, t + 0.02 + human(), chord[0] - 5, 0.26, barLen * 0.9);
    }
    // broken chord on beats 2 and 3 (sometimes 4)
    if (inBar === 1 || inBar === 2 || (inBar === 3 && rnd() < 0.4)) {
      const n = chord[1 + Math.floor(rnd() * (chord.length - 1))];
      o.voice(ctx, out, t + human(), n, 0.2 + rnd() * 0.08, o.beatSeconds * 1.8);
    }
    // melody
    if (rnd() < o.melodyDensity) {
      const stepChoices = [-2, -1, -1, 0, 1, 1, 2, 3, -3];
      lastMelodyIdx = Math.max(0, Math.min(o.scale.length - 1, lastMelodyIdx + stepChoices[Math.floor(rnd() * stepChoices.length)]));
      const note = o.scale[lastMelodyIdx];
      const vel = 0.3 + rnd() * 0.18;
      o.voice(ctx, out, t + human(), note, vel, o.beatSeconds * (1 + Math.floor(rnd() * 2)));
      // occasional grace pair
      if (rnd() < 0.12) {
        const next = o.scale[Math.min(o.scale.length - 1, lastMelodyIdx + 1)];
        o.voice(ctx, out, t + o.beatSeconds / 2 + human(), next, vel * 0.8, o.beatSeconds);
      }
    }
  }, horizon);
}

/** Warm piano bus: gentle EQ + room reverb. Returns the input node. */
export function pianoBus(ctx: BaseAudioContext, out: AudioNode, wet = 0.38, level = 0.9): AudioNode {
  const input = ctx.createGain(); input.gain.value = level;
  const warm = ctx.createBiquadFilter(); warm.type = "lowshelf"; warm.frequency.value = 250; warm.gain.value = 2;
  const soft = ctx.createBiquadFilter(); soft.type = "highshelf"; soft.frequency.value = 4000; soft.gain.value = -5;
  const verb = makeReverb(ctx, 3.2, 2.6, 19);
  const wetGain = ctx.createGain(); wetGain.gain.value = wet;
  input.connect(warm).connect(soft);
  soft.connect(out);
  soft.connect(verb).connect(wetGain).connect(out);
  return input;
}

/* Keys & scales used by the Rain tracks */
// A minor / C major family, low-mid register
export const PROG_AM: number[][] = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 67]]; // Am7 Fmaj7 Cmaj7 G
export const SCALE_AM_PENTA = [69, 72, 74, 76, 79, 81, 84, 86]; // A C D E G A C D
// D major, dreamy
export const PROG_D: number[][] = [[50, 57, 61, 64], [47, 54, 57, 62], [43, 50, 54, 59], [45, 52, 57, 61]]; // Dmaj9 Bm7 Gmaj7 A6
export const SCALE_D_PENTA = [66, 69, 71, 73, 76, 78, 81, 83];

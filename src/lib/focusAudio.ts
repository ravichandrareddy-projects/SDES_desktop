/**
 * Focus Music engine — every sound is generated live with the Web Audio API.
 * No audio files, no streaming, no copyright issues, works fully offline.
 *
 * Each track is a small "patch": `build(ctx, out)` wires nodes into `out`
 * and returns a stop function. Works with AudioContext (live playback) and
 * OfflineAudioContext (automated tests render a few seconds and check levels).
 */

import {
  rainLayer, generativePiece, pianoBus, pianoNote, keysNote,
  PROG_AM, SCALE_AM_PENTA, PROG_D, SCALE_D_PENTA,
} from "./rainPiano";

export type MusicCategory = "Rain" | "Plain" | "Cool" | "Relax" | "Focus";

export interface FocusTrack {
  id: string;
  name: string;
  category: MusicCategory;
  description: string;
  /** Binaural tracks only work properly with headphones. */
  headphones?: boolean;
  build: (ctx: BaseAudioContext, out: AudioNode, opts?: BuildOptions) => () => void;
}

export interface BuildOptions {
  /** Offline rendering: schedule everything up to this many seconds immediately. */
  horizonSeconds?: number;
}

export const CATEGORY_INFO: Record<MusicCategory, { blurb: string; color: string }> = {
  Rain: { blurb: "Real-sounding rain drops, alone or with soft piano.", color: "#38bdf8" },
  Plain: { blurb: "Steady noise that masks chatter and traffic.", color: "#94a3b8" },
  Cool: { blurb: "Chilled, lo-fi style chords for long sessions.", color: "#06b6d4" },
  Relax: { blurb: "Waves, rain and soft pads for breaks and calm work.", color: "#22c55e" },
  Focus: { blurb: "Low drones and binaural beats for deep work.", color: "#a855f7" },
};

/* ───────────── building blocks ───────────── */

type NoiseColor = "white" | "pink" | "brown";

function noiseBuffer(ctx: BaseAudioContext, color: NoiseColor, seconds = 6): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (color === "white") {
        d[i] = w * 0.5;
      } else if (color === "pink") {
        // Paul Kellet's refined pink filter
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      } else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
    }
    // Short crossfade so the loop point is seamless
    const fade = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      d[i] = d[i] * t + d[len - fade + i] * (1 - t);
    }
  }
  return buf;
}

function loopNoise(ctx: BaseAudioContext, color: NoiseColor): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, color);
  src.loop = true;
  src.loopEnd = src.buffer.duration - 0.05;
  return src;
}

function reverb(ctx: BaseAudioContext, seconds = 3, decay = 2.5): ConvolverNode {
  const len = Math.floor(ctx.sampleRate * seconds);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  const c = ctx.createConvolver();
  c.buffer = ir;
  return c;
}

function gain(ctx: BaseAudioContext, value: number): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
}

function lfo(ctx: BaseAudioContext, freq: number, depth: number, target: AudioParam): OscillatorNode {
  const o = ctx.createOscillator();
  o.frequency.value = freq;
  const g = gain(ctx, depth);
  o.connect(g).connect(target);
  o.start();
  return o;
}

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/**
 * Plays a looping chord progression. Chords are scheduled a little ahead of time
 * (or all at once up to `horizonSeconds` for offline rendering).
 */
function chordPad(
  ctx: BaseAudioContext,
  out: AudioNode,
  chords: number[][],
  o: { secondsPerChord: number; wave: OscillatorType; level: number; attack: number; release: number; detune?: number; bass?: boolean },
  horizon?: number,
): () => void {
  const voices: OscillatorNode[] = [];
  let next = ctx.currentTime + 0.05;
  let index = 0;
  let stopped = false;

  const scheduleChord = (t: number, notes: number[]) => {
    const len = o.secondsPerChord;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(o.level, t + o.attack);
    env.gain.setValueAtTime(o.level, t + len);
    env.gain.linearRampToValueAtTime(0, t + len + o.release);
    env.connect(out);
    const all = o.bass ? [...notes, notes[0] - 12] : notes;
    all.forEach((n, i) => {
      for (const cents of [-(o.detune ?? 6), o.detune ?? 6]) {
        const osc = ctx.createOscillator();
        osc.type = o.bass && i === all.length - 1 ? "sine" : o.wave;
        osc.frequency.value = midiHz(n);
        osc.detune.value = cents;
        osc.connect(env);
        osc.start(t);
        osc.stop(t + len + o.release + 0.1);
        voices.push(osc);
      }
    });
  };

  const fill = (until: number) => {
    while (!stopped && next < until) {
      scheduleChord(next, chords[index % chords.length]);
      index++;
      next += o.secondsPerChord;
    }
    // forget voices that have finished
    while (voices.length > 64) voices.shift();
  };

  if (horizon !== undefined) {
    fill(ctx.currentTime + horizon);
    return () => { stopped = true; };
  }
  fill(ctx.currentTime + o.secondsPerChord * 2);
  const timer = setInterval(() => fill(ctx.currentTime + o.secondsPerChord * 2), 1000);
  return () => {
    stopped = true;
    clearInterval(timer);
    voices.forEach(v => { try { v.stop(); } catch { /* already stopped */ } });
  };
}

/** Sparse random clicks — vinyl crackle or rain droplets. */
function sparkles(ctx: BaseAudioContext, out: AudioNode, perSecond: number, level: number, tone: number): AudioBufferSourceNode {
  const seconds = 8;
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const count = Math.floor(perSecond * seconds);
    for (let k = 0; k < count; k++) {
      const start = Math.floor(Math.random() * (len - 400));
      const amp = (0.3 + Math.random() * 0.7) * level;
      const dur = 40 + Math.floor(Math.random() * 200);
      for (let i = 0; i < dur; i++) d[start + i] += (Math.random() * 2 - 1) * amp * Math.exp(-i / (dur / 4));
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = tone;
  f.Q.value = 0.7;
  src.connect(f).connect(out);
  return src;
}

/** Two slightly different tones, one per ear → a perceived "beat" (headphones). */
function binaural(ctx: BaseAudioContext, out: AudioNode, carrier: number, beat: number, level: number): OscillatorNode[] {
  const merger = ctx.createChannelMerger(2);
  const l = ctx.createOscillator(); l.frequency.value = carrier;
  const r = ctx.createOscillator(); r.frequency.value = carrier + beat;
  const lg = gain(ctx, level), rg = gain(ctx, level);
  l.connect(lg).connect(merger, 0, 0);
  r.connect(rg).connect(merger, 0, 1);
  merger.connect(out);
  l.start(); r.start();
  return [l, r];
}

function stopAll(nodes: Array<AudioScheduledSourceNode | null | undefined>) {
  for (const n of nodes) { try { n?.stop(); } catch { /* ignore */ } }
}

/* ───────────── tracks ───────────── */

function plainNoise(color: NoiseColor, level: number, lowpass?: number) {
  return (ctx: BaseAudioContext, out: AudioNode) => {
    const src = loopNoise(ctx, color);
    let node: AudioNode = src;
    if (lowpass) {
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lowpass;
      node = node.connect(f);
    }
    node.connect(gain(ctx, level)).connect(out);
    src.start();
    return () => stopAll([src]);
  };
}

export const FOCUS_TRACKS: FocusTrack[] = [
  // ── Rain ──
  {
    id: "rain-piano", name: "Rain & Piano", category: "Rain",
    description: "Steady rain with a slow, gentle piano improvising over it.",
    build: (ctx, out, opts) => {
      const rainOut = gain(ctx, 0.75); rainOut.connect(out);
      const stopRain = rainLayer(ctx, rainOut, "medium", "open", 3);
      const piano = pianoBus(ctx, out, 0.4, 0.95);
      const stopPiano = generativePiece(ctx, piano, {
        chords: PROG_AM, scale: SCALE_AM_PENTA, beatSeconds: 0.95, beatsPerChord: 4,
        voice: pianoNote, melodyDensity: 0.45, seed: 2024,
      }, opts?.horizonSeconds);
      return () => { stopPiano(); stopRain(); };
    },
  },
  {
    id: "pure-rain", name: "Pure Rain", category: "Rain",
    description: "Just rain: close drops, distant hiss and the odd drip from the roof.",
    build: (ctx, out) => {
      const main = gain(ctx, 1.4); main.connect(out);
      const stopMain = rainLayer(ctx, main, "medium", "open", 9);
      const roof = gain(ctx, 0.6); roof.connect(out);
      const stopRoof = rainLayer(ctx, roof, "light", "roof", 31);
      return () => { stopMain(); stopRoof(); };
    },
  },
  {
    id: "rain-pad", name: "Rain & Smooth Pad", category: "Rain",
    description: "Soft rain on the window with plain, smooth chords underneath.",
    build: (ctx, out, opts) => {
      const stopRain = rainLayer(ctx, out, "light", "window", 13);
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1800;
      const wet = reverb(ctx, 4, 2.4); const wetG = gain(ctx, 0.45);
      lp.connect(out); lp.connect(wet).connect(wetG).connect(out);
      const stopPad = chordPad(ctx, lp, [[48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59]],
        { secondsPerChord: 10, wave: "sine", level: 0.05, attack: 3.5, release: 4, detune: 4 }, opts?.horizonSeconds);
      return () => { stopPad(); stopRain(); };
    },
  },
  {
    id: "rain-keys", name: "Rain & Soft Keys", category: "Rain",
    description: "Rain against the glass with warm electric-piano chords.",
    build: (ctx, out, opts) => {
      const rainOut = gain(ctx, 0.7); rainOut.connect(out);
      const stopRain = rainLayer(ctx, rainOut, "medium", "window", 17);
      const keys = pianoBus(ctx, out, 0.3, 1.5);
      const stopKeys = generativePiece(ctx, keys, {
        chords: PROG_D, scale: SCALE_D_PENTA, beatSeconds: 1.1, beatsPerChord: 4,
        voice: keysNote, melodyDensity: 0.3, seed: 77,
      }, opts?.horizonSeconds);
      return () => { stopKeys(); stopRain(); };
    },
  },

  // ── Plain ──
  { id: "white-noise", name: "White Noise", category: "Plain", description: "Bright, even hiss. Best at low volume.", build: plainNoise("white", 0.3, 9000) },
  { id: "pink-noise", name: "Pink Noise", category: "Plain", description: "Softer than white — like steady rainfall.", build: plainNoise("pink", 0.5) },
  { id: "brown-noise", name: "Brown Noise", category: "Plain", description: "Deep, warm rumble. Great for blocking voices.", build: plainNoise("brown", 0.55, 1200) },

  // ── Cool ──
  {
    id: "night-drive", name: "Night Drive", category: "Cool",
    description: "Warm lo-fi chords with a little vinyl crackle.",
    build: (ctx, out, opts) => {
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400; lp.Q.value = 0.8;
      const wet = reverb(ctx, 2.5, 3); const wetG = gain(ctx, 0.35);
      lp.connect(out); lp.connect(wet).connect(wetG).connect(out);
      // Cmaj7 – Am7 – Fmaj7 – G6
      const stopPad = chordPad(ctx, lp, [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 64]],
        { secondsPerChord: 4, wave: "triangle", level: 0.06, attack: 0.25, release: 1.2, detune: 7, bass: true }, opts?.horizonSeconds);
      const crackle = sparkles(ctx, out, 6, 0.08, 3000); crackle.start();
      const wobble = lfo(ctx, 0.15, 180, lp.frequency);
      return () => { stopPad(); stopAll([crackle, wobble]); };
    },
  },
  {
    id: "ice-cave", name: "Ice Cave", category: "Cool",
    description: "Glassy, slow-moving pads with a cold shimmer.",
    build: (ctx, out, opts) => {
      const bus = gain(ctx, 1);
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 180;
      const wet = reverb(ctx, 4, 2); const wetG = gain(ctx, 0.6);
      bus.connect(hp).connect(out); hp.connect(wet).connect(wetG).connect(out);
      // Em9 – Cmaj7 – Gadd9 – Dsus2 (high voicings)
      const stopPad = chordPad(ctx, bus, [[64, 71, 74, 78], [60, 67, 71, 76], [67, 71, 74, 81], [62, 69, 74, 76]],
        { secondsPerChord: 7, wave: "sine", level: 0.05, attack: 2.5, release: 3, detune: 4 }, opts?.horizonSeconds);
      const shimmer = lfo(ctx, 0.07, 0.35, bus.gain);
      return () => { stopPad(); stopAll([shimmer]); };
    },
  },

  // ── Relax ──
  {
    id: "ocean-waves", name: "Ocean Waves", category: "Relax",
    description: "Slow rolling waves on a quiet beach.",
    build: (ctx, out) => {
      const src = loopNoise(ctx, "brown");
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 600;
      const amp = gain(ctx, 0.35);
      src.connect(lp).connect(amp).connect(out);
      const swell = lfo(ctx, 0.11, 0.3, amp.gain);
      const sweep = lfo(ctx, 0.11, 450, lp.frequency);
      src.start();
      const foam = loopNoise(ctx, "pink");
      const foamHp = ctx.createBiquadFilter(); foamHp.type = "highpass"; foamHp.frequency.value = 2500;
      const foamG = gain(ctx, 0.03);
      foam.connect(foamHp).connect(foamG).connect(out);
      const foamSwell = lfo(ctx, 0.11, 0.03, foamG.gain);
      foam.start();
      return () => stopAll([src, swell, sweep, foam, foamSwell]);
    },
  },
  {
    id: "soft-rain", name: "Soft Rain", category: "Relax",
    description: "Light rain on a window with gentle droplets.",
    build: (ctx, out) => { const g = gain(ctx, 1.8); g.connect(out); return rainLayer(ctx, g, "light", "window", 5); },
  },
  {
    id: "calm-pad", name: "Calm Pad", category: "Relax",
    description: "Long, soft chords that breathe in and out.",
    build: (ctx, out, opts) => {
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2200;
      const wet = reverb(ctx, 4, 2.2); const wetG = gain(ctx, 0.5);
      lp.connect(out); lp.connect(wet).connect(wetG).connect(out);
      // Dmaj9 – Bm7 – Gmaj7 – A6
      const stop = chordPad(ctx, lp, [[50, 57, 61, 64, 66], [47, 54, 57, 62], [43, 50, 54, 59], [45, 52, 57, 61]],
        { secondsPerChord: 9, wave: "sine", level: 0.06, attack: 3, release: 3.5, detune: 5 }, opts?.horizonSeconds);
      return stop;
    },
  },

  // ── Focus ──
  {
    id: "deep-focus", name: "Deep Focus", category: "Focus", headphones: true,
    description: "Brown noise with a 10 Hz alpha binaural beat.",
    build: (ctx, out) => {
      const src = loopNoise(ctx, "brown");
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900;
      src.connect(lp).connect(gain(ctx, 0.4)).connect(out);
      src.start();
      const tones = binaural(ctx, out, 200, 10, 0.05);
      return () => stopAll([src, ...tones]);
    },
  },
  {
    id: "study-drone", name: "Study Drone", category: "Focus",
    description: "A low, steady drone that fades into the background.",
    build: (ctx, out) => {
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700; lp.Q.value = 1.5;
      const bus = gain(ctx, 0.07);
      bus.connect(lp).connect(out);
      const oscs = [45, 52, 57].flatMap(n => [-5, 5].map(c => {
        const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = midiHz(n); o.detune.value = c;
        o.connect(bus); o.start(); return o;
      }));
      const breathe = lfo(ctx, 0.05, 250, lp.frequency);
      const air = loopNoise(ctx, "pink");
      air.connect(gain(ctx, 0.08)).connect(out); air.start();
      return () => stopAll([...oscs, breathe, air]);
    },
  },
  {
    id: "clear-mind", name: "Clear Mind", category: "Focus", headphones: true,
    description: "Pink noise with a 14 Hz beta beat for alert work.",
    build: (ctx, out) => {
      const src = loopNoise(ctx, "pink");
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3500;
      src.connect(lp).connect(gain(ctx, 0.3)).connect(out);
      src.start();
      const tones = binaural(ctx, out, 180, 14, 0.05);
      return () => stopAll([src, ...tones]);
    },
  },
];

export const MUSIC_CATEGORIES: MusicCategory[] = ["Rain", "Plain", "Cool", "Relax", "Focus"];

export function findTrack(id: string | null | undefined): FocusTrack | undefined {
  return FOCUS_TRACKS.find(t => t.id === id);
}

/* ───────────── live player ───────────── */

type Listener = () => void;

/** Single shared player: keeps playing while you move between pages. */
export class FocusMusicPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private stopCurrent: (() => void) | null = null;
  private trackBus: GainNode | null = null;
  private listeners = new Set<Listener>();
  private sleepTimer: ReturnType<typeof setTimeout> | null = null;

  trackId: string | null = null;
  playing = false;
  volume = 0.6;
  sleepAt: number | null = null; // epoch ms
  /** Extra rain that can be layered over any track. */
  rainOn = false;
  rainVolume = 0.5;
  private rainBus: GainNode | null = null;
  private stopRainLayer: (() => void) | null = null;

  subscribe(fn: Listener) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private emit() { this.listeners.forEach(fn => fn()); }

  getAnalyser(): AnalyserNode | null { return this.analyser; }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const Ctor: typeof AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      // Gentle limiter so nothing ever clips
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -12; comp.ratio.value = 6;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.master.connect(comp).connect(this.analyser).connect(this.ctx.destination);
    }
    return this.ctx;
  }

  /** Start a track (cross-fades from the current one). Resolves false if the browser blocked audio. */
  async play(trackId: string): Promise<boolean> {
    const track = findTrack(trackId);
    if (!track) return false;
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") {
      try { await ctx.resume(); } catch { /* blocked until a click */ }
    }
    this.fadeOutCurrent();
    // Rain tracks already have rain — don't double it with the extra layer.
    if (track.category === "Rain") this.fadeOutRain();
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0, ctx.currentTime);
    bus.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.5);
    bus.connect(this.master!);
    this.trackBus = bus;
    this.stopCurrent = track.build(ctx, bus);
    this.trackId = trackId;
    this.playing = ctx.state === "running";
    if (this.rainOn && !this.rainBus && track.category !== "Rain") void this.setRainLayer(true);
    this.emit();
    return this.playing;
  }

  private fadeOutCurrent() {
    if (!this.ctx || !this.trackBus || !this.stopCurrent) return;
    const bus = this.trackBus, stop = this.stopCurrent, t = this.ctx.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(bus.gain.value, t);
    bus.gain.linearRampToValueAtTime(0, t + 1);
    setTimeout(() => { stop(); try { bus.disconnect(); } catch { /* ignore */ } }, 1100);
    this.trackBus = null;
    this.stopCurrent = null;
  }

  /** Turn the extra rain layer on/off (fades in and out). */
  async setRainLayer(on: boolean) {
    this.rainOn = on;
    if (on) {
      const ctx = this.ensureContext();
      if (ctx.state === "suspended") { try { await ctx.resume(); } catch { /* needs a click */ } }
      if (!this.rainBus) {
        const bus = ctx.createGain();
        bus.gain.setValueAtTime(0, ctx.currentTime);
        bus.gain.linearRampToValueAtTime(this.rainVolume, ctx.currentTime + 2);
        bus.connect(this.master!);
        this.rainBus = bus;
        this.stopRainLayer = rainLayer(ctx, bus, "medium", "open", 101);
      }
    } else {
      this.fadeOutRain();
    }
    this.emit();
  }

  setRainVolume(v: number) {
    this.rainVolume = Math.max(0, Math.min(1, v));
    if (this.ctx && this.rainBus) this.rainBus.gain.setTargetAtTime(this.rainVolume, this.ctx.currentTime, 0.1);
    this.emit();
  }

  private fadeOutRain() {
    if (!this.ctx || !this.rainBus || !this.stopRainLayer) return;
    const bus = this.rainBus, stop = this.stopRainLayer, t = this.ctx.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(bus.gain.value, t);
    bus.gain.linearRampToValueAtTime(0, t + 1.5);
    setTimeout(() => { stop(); try { bus.disconnect(); } catch { /* ignore */ } }, 1600);
    this.rainBus = null;
    this.stopRainLayer = null;
  }

  pause() {
    this.fadeOutCurrent();
    this.fadeOutRain();
    this.playing = false;
    this.clearSleep();
    this.emit();
  }

  async toggle(defaultTrack = "brown-noise") {
    if (this.playing) this.pause();
    else await this.play(this.trackId ?? defaultTrack);
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    this.emit();
  }

  /** Stop automatically after `minutes` (0 = off). */
  setSleep(minutes: number) {
    this.clearSleep();
    if (minutes > 0) {
      this.sleepAt = Date.now() + minutes * 60_000;
      this.sleepTimer = setTimeout(() => this.pause(), minutes * 60_000);
    }
    this.emit();
  }

  private clearSleep() {
    if (this.sleepTimer) clearTimeout(this.sleepTimer);
    this.sleepTimer = null;
    this.sleepAt = null;
  }
}

export const focusMusic = new FocusMusicPlayer();

/** Render a track offline and return its RMS and peak level (used by tests). */
export async function measureTrack(trackId: string, seconds = 6, sampleRate = 22050): Promise<{ rms: number; peak: number }> {
  const track = findTrack(trackId);
  if (!track) throw new Error(`unknown track ${trackId}`);
  const ctx = new OfflineAudioContext(2, Math.floor(seconds * sampleRate), sampleRate);
  const out = ctx.createGain();
  out.connect(ctx.destination);
  track.build(ctx, out, { horizonSeconds: seconds });
  const buf = await ctx.startRendering();
  let sum = 0, peak = 0, n = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    // skip the first second (fade-ins)
    for (let i = Math.floor(sampleRate); i < d.length; i++) { sum += d[i] * d[i]; peak = Math.max(peak, Math.abs(d[i])); n++; }
  }
  return { rms: Math.sqrt(sum / Math.max(1, n)), peak };
}

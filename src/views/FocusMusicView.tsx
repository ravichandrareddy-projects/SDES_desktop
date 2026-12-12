import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Headphones, Pause, Play, Volume2, VolumeX, Moon, Waves, Wind, Sparkles, Music2, Timer, CloudRain } from "lucide-react";
import { toast } from "sonner";
import { ToggleSwitch } from "../components/shared";
import { CATEGORY_INFO, FOCUS_TRACKS, MUSIC_CATEGORIES, focusMusic, type MusicCategory } from "../lib/focusAudio";
import { useFocusMusic } from "../hooks/useFocusMusic";

const CATEGORY_ICON: Record<MusicCategory, typeof Waves> = {
  Rain: CloudRain,
  Plain: Wind,
  Cool: Moon,
  Relax: Waves,
  Focus: Sparkles,
};

const glass: CSSProperties = {
  background: "rgba(255,255,255,0.04)",
  border: "1px solid rgba(255,255,255,0.08)",
  borderRadius: 16,
  backdropFilter: "blur(16px)",
};

const SLEEP_OPTIONS = [
  { label: "Off", minutes: 0 },
  { label: "25 min", minutes: 25 },
  { label: "50 min", minutes: 50 },
  { label: "90 min", minutes: 90 },
];

/** Small live bar visualiser fed by the player's analyser node. */
function Visualizer({ active, color }: { active: boolean; color: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const g = canvas.getContext("2d");
    if (!g) return;
    let raf = 0;
    const data = new Uint8Array(64);
    const draw = () => {
      const an = focusMusic.getAnalyser();
      const w = canvas.width, h = canvas.height;
      g.clearRect(0, 0, w, h);
      if (an && active) an.getByteFrequencyData(data); else data.fill(0);
      const bars = 32, bw = w / bars;
      for (let i = 0; i < bars; i++) {
        const v = active ? Math.max(0.06, data[i] / 255) : 0.06 + 0.03 * Math.sin(Date.now() / 600 + i / 2);
        const bh = v * h;
        g.fillStyle = color;
        g.globalAlpha = 0.35 + v * 0.65;
        g.fillRect(i * bw + 2, h - bh, bw - 4, bh);
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [active, color]);
  return <canvas ref={canvasRef} width={480} height={70} style={{ width: "100%", height: 70 }} />;
}

export default function FocusMusicView() {
  const m = useFocusMusic();
  const [category, setCategory] = useState<MusicCategory>(m.track?.category ?? "Rain");
  const accent = CATEGORY_INFO[m.track?.category ?? category].color;
  const [, tick] = useState(0);

  // refresh the sleep countdown once a minute
  useEffect(() => {
    if (!m.sleepAt) return;
    const iv = setInterval(() => tick(n => n + 1), 30_000);
    return () => clearInterval(iv);
  }, [m.sleepAt]);

  const start = async (id: string) => {
    const ok = await m.play(id);
    if (!ok) toast.info("Click play again to start audio (your system paused it).");
  };

  const sleepLeft = m.sleepAt ? Math.max(0, Math.round((m.sleepAt - Date.now()) / 60_000)) : 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div>
        <h1 style={{ color: "var(--text-white, #fff)", fontSize: 18, fontWeight: 700, letterSpacing: "0.06em", fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>FOCUS MUSIC</h1>
        <p style={{ color: "var(--text-muted, #64748b)", fontSize: 11, marginTop: 2 }}>
          Built-in sounds made live on your computer — works offline and is always allowed during focus blocks.
        </p>
      </div>

      {/* Now playing */}
      <div className="dashboard-card" style={{ ...glass, padding: 20, display: "grid", gridTemplateColumns: "auto 1fr auto", gap: 20, alignItems: "center" }}>
        <button
          aria-label={m.playing ? "Pause" : "Play"}
          onClick={() => (m.playing ? m.pause() : void start(m.trackId ?? "brown-noise"))}
          style={{ width: 64, height: 64, borderRadius: "50%", border: `1px solid ${accent}66`, background: `${accent}22`, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", boxShadow: m.playing ? `0 0 24px ${accent}55` : "none" }}
        >
          {m.playing ? <Pause size={26} fill="#fff" /> : <Play size={26} fill="#fff" style={{ marginLeft: 3 }} />}
        </button>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: accent, fontSize: 10, fontWeight: 800, letterSpacing: "0.14em" }}>
            {m.playing ? "NOW PLAYING" : m.track ? "PAUSED" : "PICK A SOUND"} {m.track ? `· ${m.track.category.toUpperCase()}` : ""}
          </div>
          <div style={{ color: "var(--text-white, #fff)", fontSize: 20, fontWeight: 700, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)" }}>
            {m.track?.name ?? "Brown Noise"}
          </div>
          <div style={{ color: "var(--text-muted, #94a3b8)", fontSize: 12 }}>
            {m.track?.description ?? "A safe default for blocking out voices."}
            {m.track?.headphones && <span style={{ color: "#a855f7", marginLeft: 8 }}><Headphones size={12} style={{ verticalAlign: -2 }} /> use headphones</span>}
          </div>
          <Visualizer active={m.playing} color={accent} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12, width: 260 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button aria-label="Mute" onClick={() => m.setVolume(m.volume > 0 ? 0 : 0.6)} style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer" }}>
              {m.volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <input type="range" min={0} max={100} value={Math.round(m.volume * 100)} onChange={e => m.setVolume(Number(e.target.value) / 100)}
              aria-label="Volume" style={{ flex: 1, accentColor: accent }} />
            <span style={{ color: "#94a3b8", fontSize: 11, width: 30, textAlign: "right" }}>{Math.round(m.volume * 100)}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <Timer size={13} color="#94a3b8" />
            {SLEEP_OPTIONS.map(o => {
              const on = o.minutes === 0 ? !m.sleepAt : false;
              return (
                <button key={o.label} onClick={() => { m.setSleep(o.minutes); if (o.minutes) toast.success(`Music stops in ${o.minutes} minutes`); }}
                  className={`sdes-tab ${on ? "active" : ""}`} style={{ padding: "3px 8px", fontSize: 10 }}>{o.label}</button>
              );
            })}
          </div>
          {m.sleepAt ? <div style={{ color: "#94a3b8", fontSize: 11 }}>Stops in ~{sleepLeft} min</div> : null}
          {m.track?.category === "Rain" ? (
            <div style={{ color: "#38bdf8", fontSize: 11, display: "flex", alignItems: "center", gap: 6 }}>
              <CloudRain size={13} /> Rain is built into this track
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, color: "#94a3b8", fontSize: 11 }}>
                <ToggleSwitch enabled={m.rainOn} onChange={v => { void m.setRain(v); toast.success(v ? "Rain added" : "Rain removed"); }} />
                <CloudRain size={13} color="#38bdf8" /> Add rain
              </label>
              {m.rainOn && (
                <input type="range" min={0} max={100} value={Math.round(m.rainVolume * 100)} aria-label="Rain volume"
                  onChange={e => m.setRainVolume(Number(e.target.value) / 100)} style={{ accentColor: "#38bdf8" }} />
              )}
            </div>
          )}
          <label style={{ display: "flex", alignItems: "center", gap: 8, color: "#94a3b8", fontSize: 11 }}>
            <ToggleSwitch enabled={m.autoplay} onChange={v => { m.setAutoplay(v); toast.success(v ? "Music will start with each focus block" : "Auto-play off"); }} />
            Start with focus blocks
          </label>
        </div>
      </div>

      {/* Categories */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 12 }}>
        {MUSIC_CATEGORIES.map(c => {
          const Icon = CATEGORY_ICON[c];
          const info = CATEGORY_INFO[c];
          const on = c === category;
          return (
            <button key={c} onClick={() => setCategory(c)} className="dashboard-card"
              style={{ ...glass, padding: 16, textAlign: "left", cursor: "pointer", borderColor: on ? `${info.color}88` : "rgba(255,255,255,0.08)", background: on ? `${info.color}14` : glass.background }}>
              <Icon size={20} color={info.color} />
              <div style={{ color: "var(--text-white, #fff)", fontWeight: 700, fontSize: 15, marginTop: 8, fontFamily: "var(--app-font, 'Rajdhani', sans-serif)", letterSpacing: "0.05em" }}>{c}</div>
              <div style={{ color: "var(--text-muted, #94a3b8)", fontSize: 11, marginTop: 2 }}>{info.blurb}</div>
            </button>
          );
        })}
      </div>

      {/* Tracks */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 12 }}>
        {FOCUS_TRACKS.filter(t => t.category === category).map(t => {
          const current = m.trackId === t.id;
          const live = current && m.playing;
          const color = CATEGORY_INFO[t.category].color;
          return (
            <div key={t.id} className="dashboard-card" style={{ ...glass, padding: 16, display: "flex", gap: 12, alignItems: "center", borderColor: live ? `${color}88` : "rgba(255,255,255,0.08)" }}>
              <button aria-label={live ? `Pause ${t.name}` : `Play ${t.name}`} onClick={() => (live ? m.pause() : void start(t.id))}
                style={{ width: 42, height: 42, borderRadius: "50%", flexShrink: 0, border: `1px solid ${color}66`, background: live ? color : `${color}22`, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                {live ? <Pause size={16} fill="#fff" /> : <Play size={16} fill="#fff" style={{ marginLeft: 2 }} />}
              </button>
              <div style={{ minWidth: 0 }}>
                <div style={{ color: "var(--text-white, #fff)", fontWeight: 700, fontSize: 14 }}>
                  {t.name} {live && <Music2 size={12} color={color} style={{ verticalAlign: -1 }} />}
                </div>
                <div style={{ color: "var(--text-muted, #94a3b8)", fontSize: 11, lineHeight: 1.5 }}>{t.description}</div>
                {t.headphones && <div style={{ color: "#a855f7", fontSize: 10, marginTop: 2 }}><Headphones size={10} style={{ verticalAlign: -1 }} /> Headphones recommended</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

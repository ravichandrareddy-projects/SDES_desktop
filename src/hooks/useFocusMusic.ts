import { useEffect, useState } from "react";
import { focusMusic, findTrack } from "../lib/focusAudio";

const LS_TRACK = "sdes_music_track";
const LS_VOLUME = "sdes_music_volume";
const LS_AUTOPLAY = "sdes_music_autoplay";
const LS_RAIN = "sdes_music_rain";
const LS_RAIN_VOL = "sdes_music_rain_volume";

function readLS(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeLS(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
}

// Restore last track + volume once
(() => {
  const v = Number(readLS(LS_VOLUME));
  if (!Number.isNaN(v) && readLS(LS_VOLUME) !== null) focusMusic.volume = Math.max(0, Math.min(1, v));
  const t = readLS(LS_TRACK);
  if (t && findTrack(t)) focusMusic.trackId = t;
  focusMusic.rainOn = readLS(LS_RAIN) === "1";
  const rv = Number(readLS(LS_RAIN_VOL));
  if (readLS(LS_RAIN_VOL) !== null && !Number.isNaN(rv)) focusMusic.rainVolume = rv;
})();

/** React view of the shared Focus Music player. */
export function useFocusMusic() {
  const [, force] = useState(0);
  useEffect(() => focusMusic.subscribe(() => force(n => n + 1)), []);
  const [autoplay, setAutoplayState] = useState(() => readLS(LS_AUTOPLAY) === "1");

  return {
    trackId: focusMusic.trackId,
    track: findTrack(focusMusic.trackId),
    playing: focusMusic.playing,
    volume: focusMusic.volume,
    sleepAt: focusMusic.sleepAt,
    autoplay,
    rainOn: focusMusic.rainOn,
    rainVolume: focusMusic.rainVolume,
    setRain: (on: boolean) => { writeLS(LS_RAIN, on ? "1" : "0"); return focusMusic.setRainLayer(on); },
    setRainVolume: (v: number) => { focusMusic.setRainVolume(v); writeLS(LS_RAIN_VOL, String(focusMusic.rainVolume)); },
    play: async (id: string) => { writeLS(LS_TRACK, id); return focusMusic.play(id); },
    pause: () => focusMusic.pause(),
    toggle: () => focusMusic.toggle(),
    setVolume: (v: number) => { focusMusic.setVolume(v); writeLS(LS_VOLUME, String(focusMusic.volume)); },
    setSleep: (m: number) => focusMusic.setSleep(m),
    setAutoplay: (on: boolean) => { writeLS(LS_AUTOPLAY, on ? "1" : "0"); setAutoplayState(on); },
  };
}

export function musicAutoplayEnabled(): boolean {
  return readLS(LS_AUTOPLAY) === "1";
}

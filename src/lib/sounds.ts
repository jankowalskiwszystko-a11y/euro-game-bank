import { useEffect, useState } from "react";

export type SoundName = 'coin' | 'start' | 'down' | 'bankrupt' | 'win' | 'dice';
const KEY = 'bank-muted';
let ctx: AudioContext | null = null;
const isMuted = () => typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1';

/** Synthesised sounds (no files); played only on the host tablet. */
export function playSound(name: SoundName) {
  if (typeof window === 'undefined' || isMuted()) return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    const c = ctx;
    const tone = (freq: number, at: number, dur: number, type: OscillatorType = 'triangle', vol = 0.2) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = freq;
      const t = c.currentTime + at;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
    };
    const seq: Record<SoundName, [number, number, number, OscillatorType?][]> = {
      coin: [[988, 0, 0.1], [1319, 0.08, 0.3]],
      start: [[523, 0, 0.15], [659, 0.1, 0.15], [784, 0.2, 0.15], [1047, 0.3, 0.4], [1319, 0.42, 0.3]],
      down: [[440, 0, 0.15, 'sawtooth'], [330, 0.12, 0.25, 'sawtooth']],
      bankrupt: [[392, 0, 0.4, 'sawtooth'], [370, 0.4, 0.4, 'sawtooth'], [349, 0.8, 0.4, 'sawtooth'], [262, 1.2, 1.1, 'sawtooth']],
      dice: [[180, 0, 0.05, 'square'], [240, 0.09, 0.05, 'square'], [160, 0.2, 0.05, 'square'], [260, 0.33, 0.05, 'square'], [200, 0.5, 0.06, 'square'], [300, 0.7, 0.05, 'square'], [220, 0.95, 0.07, 'square'], [660, 1.3, 0.25]],
      win: [[523, 0, 0.2], [523, 0.2, 0.2], [523, 0.4, 0.2], [698, 0.6, 0.6], [880, 1.2, 0.25], [784, 1.45, 0.25], [1047, 1.7, 1]],
    };
    for (const [f, at, d, type] of seq[name]) tone(f, at, d, type ?? 'triangle', type === 'sawtooth' || type === 'square' ? 0.12 : 0.2);
  } catch { /* audio unavailable */ }
}

export function useMuted(): [boolean, (v: boolean) => void] {
  const [muted, setState] = useState(false);
  useEffect(() => setState(isMuted()), []);
  return [muted, (v: boolean) => { localStorage.setItem(KEY, v ? '1' : '0'); setState(v); }];
}

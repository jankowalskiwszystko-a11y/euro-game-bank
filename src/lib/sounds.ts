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
    const out = c.createDynamicsCompressor(); out.connect(c.destination);
    const tone = (freq: number, at: number, dur: number, type: OscillatorType = 'triangle', vol = 0.2, slideTo?: number) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; const t = c.currentTime + at;
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
    };
    // Short filtered noise burst = a die hitting wood/table.
    const noise = c.createBuffer(1, c.sampleRate * 0.3, c.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    const knock = (at: number, vol: number, freq = 2200, dur = 0.08) => {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
      s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq * (0.8 + Math.random() * 0.5); f.Q.value = 4;
      const t = c.currentTime + at; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      p.pan.value = Math.random() * 1.2 - 0.6;
      s.connect(f).connect(g).connect(p).connect(out); s.start(t); s.stop(t + dur + 0.02);
      tone(380 + Math.random() * 200, at, dur * 0.8, 'sine', vol * 0.25); // wooden body
    };
    if (name === 'dice') {
      // Rattle in the hand…
      for (let i = 0; i < 14; i++) knock(i * 0.045 + Math.random() * 0.02, 0.25, 3200, 0.04);
      // …then bounces with decreasing gaps and volume, two dice interleaved.
      let t = 0.75, gap = 0.22, v = 0.9;
      for (let i = 0; i < 9; i++) { knock(t, v, 1800); knock(t + 0.03 + Math.random() * 0.04, v * 0.8, 2100); t += gap; gap *= 0.72; v *= 0.78; }
      // Final reveal shimmer
      [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 1.55 + i * 0.06, 0.6, 'sine', 0.12));
      return;
    }
    if (name === 'coin') { [1568, 2093].forEach((f, i) => tone(f, i * 0.07, 0.35, 'sine', 0.18)); tone(2637, 0.14, 0.5, 'sine', 0.08); return; }
    if (name === 'start') {
      tone(200, 0, 0.5, 'sawtooth', 0.05, 900);
      [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => { tone(f, 0.15 + i * 0.08, 0.35, 'triangle', 0.18); tone(f * 2, 0.15 + i * 0.08, 0.2, 'sine', 0.05); });
      for (let i = 0; i < 6; i++) tone(2000 + Math.random() * 1500, 0.7 + i * 0.05, 0.3, 'sine', 0.06);
      return;
    }
    if (name === 'down') { tone(520, 0, 0.35, 'sawtooth', 0.09, 180); knock(0.05, 0.4, 600, 0.15); return; }
    const seq: Record<'bankrupt' | 'win', [number, number, number, OscillatorType?][]> = {
      bankrupt: [[392, 0, 0.4, 'sawtooth'], [370, 0.4, 0.4, 'sawtooth'], [349, 0.8, 0.4, 'sawtooth'], [262, 1.2, 1.1, 'sawtooth']],
      win: [[523, 0, 0.2], [523, 0.2, 0.2], [523, 0.4, 0.2], [698, 0.6, 0.6], [880, 1.2, 0.25], [784, 1.45, 0.25], [1047, 1.7, 1]],
    };
    for (const [f, at, dd, type] of seq[name]) tone(f, at, dd, type ?? 'triangle', type === 'sawtooth' ? 0.12 : 0.2);
  } catch { /* audio unavailable */ }
}

/** Celebration sting for doubles. */
export function playDouble() {
  if (typeof window === 'undefined' || isMuted() || !ctx) return;
  const c = ctx;
  [784, 988, 1175, 1568].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); const t = c.currentTime + i * 0.09; o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.35); });
}

export function useMuted(): [boolean, (v: boolean) => void] {
  const [muted, setState] = useState(false);
  useEffect(() => setState(isMuted()), []);
  return [muted, (v: boolean) => { localStorage.setItem(KEY, v ? '1' : '0'); setState(v); }];
}

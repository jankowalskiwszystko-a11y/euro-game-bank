import { createFileRoute, Link } from "@tanstack/react-router";
import { Fragment, Suspense, lazy, useEffect, useRef, useState, type CSSProperties } from "react";
import { ClientOnly } from "@tanstack/react-router";
const Board3D = lazy(() => import("@/components/Board3D"));
import { Button } from "@/components/ui/button";
import { useBankRoom } from "@/hooks/use-bank-room";
import { useBankRoomV2 } from "@/hooks/use-bank-room-v2";
import { useBankRoomDb } from "@/hooks/use-bank-room-db";
import { fmt, START_BONUS, PAWN_COLORS, defaultSettings, currentRoller, winner, type Player, type Entry, type Action, type GameMode, type Settings, type Roll, type BankState } from "@/lib/bank-model";
import { BoardPanel } from "@/components/BoardPanel";
import { HostGrid } from "@/components/HostGrid";
import { PRESETS, TILE_IDS, TILE_META, defaultLayout, loadLayout, type Layout } from "@/lib/host-layout";
import { Switch } from "@/components/ui/switch";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { playSound, playDouble, useMuted } from "@/lib/sounds";
import { Crown, Smartphone, ArrowRight, LogOut, RotateCcw, Wifi, WifiOff, Trash2, Plus, Maximize, Minimize, Dices, Volume2, VolumeX, Settings2 } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Bank – Biznes po Europejsku" },
      { name: "description", content: "Bank do gry Biznes po Europejsku: długi, spłaty, przelewy i premia za START." },
      { property: "og:title", content: "Bank – Biznes po Europejsku" },
      { property: "og:description", content: "Długi, spłaty, przelewy między graczami i premia za START." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Bank,
});

type Fx = { key: number; text: string; good: boolean };

function useCountUp(target: number) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 600);
      const e = 1 - Math.pow(1 - k, 3);
      setV(Math.round(a + (target - a) * e));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); from.current = target; };
  }, [target]);
  return v;
}

function Stars({ size = 220, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="-110 -110 220 220" className={className} aria-hidden>
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <polygon
            key={i}
            transform={`translate(${Math.sin(a) * 85} ${-Math.cos(a) * 85}) scale(9)`}
            points="0,-1 0.235,-0.324 0.951,-0.309 0.38,0.124 0.588,0.809 0,0.4 -0.588,0.809 -0.38,0.124 -0.951,-0.309 -0.235,-0.324"
            fill="var(--gold)"
          />
        );
      })}
    </svg>
  );
}

function CoinBurst({ k }: { k: number }) {
  return (
    <div key={k} className="pointer-events-none absolute left-1/2 top-1/2">
      {Array.from({ length: 14 }).map((_, i) => {
        const a = (i / 14) * Math.PI * 2;
        const r = 80 + (i % 3) * 30;
        return (
          <span
            key={i}
            className="animate-coin absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-xs font-black text-eu-deep"
            style={{ background: "var(--gradient-gold)", boxShadow: "var(--shadow-gold)", "--dx": `${Math.cos(a) * r}px`, "--dy": `${Math.sin(a) * r}px` } as CSSProperties}
          >€</span>
        );
      })}
    </div>
  );
}

function PlayerCard({ p, selected, target, fx, onClick, onRemove }: { p: Player; selected: boolean; target: boolean; fx: Fx | undefined; onClick: () => void; onRemove: () => void }) {
  const shown = useCountUp(p.balance);
  const debt = p.balance < 0;
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!fx || !wrap.current) return;
    wrap.current.animate(
      fx.good
        ? [{ transform: "scale(1)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }]
        : [{ transform: "translateX(0)" }, { transform: "translateX(-7px) rotate(-1deg)" }, { transform: "translateX(7px) rotate(1deg)" }, { transform: "translateX(-5px)" }, { transform: "translateX(0)" }],
      { duration: 480, easing: "ease-out" },
    );
  }, [fx?.key]);
  return (
    <Button
      variant="ghost"
      onClick={onClick}
      className={`group relative block h-auto w-full min-w-0 whitespace-normal overflow-visible rounded-xl border-2 p-3 text-left hover:bg-foreground/5 backdrop-blur-md transition-all duration-300 ${
        selected ? "border-gold animate-glow -translate-y-1" : target ? "border-success ring-2 ring-success" : "border-foreground/15 hover:-translate-y-0.5"
      }`}
      style={{ background: "var(--gradient-card)", boxShadow: "var(--shadow-deep)" }}
    >
      <span
        role="button" tabIndex={0}
        onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); onRemove(); } }}
        onClick={(e) => { e.stopPropagation(); onRemove(); }}
        className="absolute right-3 top-1 text-2xl text-foreground/50 transition hover:text-destructive"
        aria-label="Usuń gracza"
      >×</span>
      <div ref={wrap} className={p.out ? 'opacity-40 grayscale' : ''}>
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base font-black text-eu-deep" style={{ background: "var(--gradient-gold)" }}>
          {p.name.slice(0, 1).toUpperCase()}
        </span>
        <span className="truncate pr-4 text-lg font-black">{p.name}</span>
      </div>
      <div className={`mt-2 break-all text-3xl font-black tabular-nums ${debt ? "text-destructive" : p.balance > 0 ? "text-success" : "text-foreground"}`} style={{ textShadow: "0 2px 12px oklch(0 0 0 / 50%)" }}>
        {fmt(shown)}
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-foreground/15">
        <div className={`h-full rounded-full transition-all duration-700 ${debt ? "bg-destructive" : "bg-success"}`} style={{ width: `${Math.min(100, Math.abs(p.balance) / 30)}%` }} />
      </div>
      <div className="mt-1 text-xs font-bold uppercase text-foreground/70">{debt ? "dług w banku" : p.balance > 0 ? "na plusie" : "czysto"}</div>
      </div>
      {fx && (
        <span key={`f${fx.key}`} className={`animate-float-up pointer-events-none absolute left-1/2 top-2 z-20 whitespace-nowrap text-2xl font-black ${fx.good ? "text-success" : "text-destructive"}`} style={{ textShadow: "0 2px 10px oklch(0 0 0 / 60%)" }}>
          {fx.text}
        </span>
      )}
      {p.out && <span key={`out${p.id}`} className="animate-stamp pointer-events-none absolute inset-0 z-10 grid place-items-center"><span className="rotate-[-14deg] rounded-lg border-4 border-destructive px-4 py-1 text-3xl font-black uppercase tracking-widest text-destructive" style={{ textShadow: "0 2px 10px oklch(0 0 0 / 60%)" }}>Bankrut</span></span>}
      {fx && fx.good && fx.text.includes(String(START_BONUS)) && <CoinBurst key={`c${fx.key}`} k={fx.key} />}
    </Button>
  );
}

const MODES: { id: GameMode; label: string; hint: string }[] = [
  { id: 'central', label: '🏦 Tablet', hint: 'Wszystko na tablecie' },
  { id: 'kiosk', label: '👑 Lider', hint: 'Tablet wyświetla, lider steruje z telefonu' },
  { id: 'free', label: '📱 Każdy', hint: 'Każdy przelewa ze swojego telefonu' },
];

const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
/** Cube face transforms and the cube rotation that brings each value to the front. */
const FACES: Record<number, string> = { 1: 'rotateY(0deg)', 6: 'rotateY(180deg)', 2: 'rotateY(90deg)', 5: 'rotateY(-90deg)', 3: 'rotateX(90deg)', 4: 'rotateX(-90deg)' };
const SHOW: Record<number, [number, number]> = { 1: [0, 0], 6: [0, 180], 2: [0, -90], 5: [0, 90], 3: [-90, 0], 4: [90, 0] };
function Die3D({ n, size, delay, rollId, dir }: { n: number; size: number; delay: number; rollId: string; dir: 1 | -1 }) {
  const cube = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const [x, y] = SHOW[n]!;
    const spinX = 360 * (3 + Math.floor(Math.random() * 2)), spinY = 360 * (2 + Math.floor(Math.random() * 2)) * dir;
    const end = `rotateX(${x - 12}deg) rotateY(${y + 18 * dir}deg)`;
    cube.current?.animate([
      { transform: `rotateX(${x - spinX}deg) rotateY(${y - spinY}deg) rotateZ(${200 * dir}deg)` },
      { transform: `rotateX(${x - spinX * 0.35}deg) rotateY(${y - spinY * 0.4}deg) rotateZ(${60 * dir}deg)`, offset: 0.45 },
      { transform: `rotateX(${x - 30}deg) rotateY(${y + 40 * dir}deg) rotateZ(${-8 * dir}deg)`, offset: 0.8 },
      { transform: end },
    ], { duration: 1600, delay, easing: 'cubic-bezier(.2,.7,.25,1)', fill: 'both' });
    body.current?.animate([
      { transform: `translate(${-260 * dir}px, 260px) scale(.4)`, opacity: 0 },
      { transform: `translate(${-120 * dir}px, -140px) scale(1.15)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${-40 * dir}px, 0) scale(1)`, offset: 0.45 },
      { transform: `translate(${-10 * dir}px, -50px)`, offset: 0.6 },
      { transform: 'translate(0, 0)', offset: 0.75 },
      { transform: 'translate(0, -12px)', offset: 0.85 },
      { transform: 'translate(0, 0)' },
    ], { duration: 1600, delay, easing: 'ease-out', fill: 'both' });
  }, [rollId]);
  const face = (v: number) => <div key={v} className="absolute inset-0 grid grid-cols-3 grid-rows-3 rounded-[18%] p-[13%]" style={{ transform: `${FACES[v]} translateZ(${size / 2}px)`, background: "radial-gradient(circle at 30% 25%, oklch(1 0 0), oklch(0.9 0.02 90) 60%, oklch(0.78 0.04 85))", boxShadow: "inset 0 0 0 2px oklch(0.7 0.05 85 / 60%), inset 0 -8px 16px oklch(0 0 0 / 15%)", backfaceVisibility: 'hidden' }}>
    {Array.from({ length: 9 }).map((_, i) => <span key={i} className="m-auto rounded-full" style={{ width: '64%', height: '64%', background: PIPS[v]?.includes(i) ? (v === 1 ? 'radial-gradient(circle at 35% 30%, oklch(0.65 0.22 25), oklch(0.4 0.18 25))' : 'radial-gradient(circle at 35% 30%, oklch(0.45 0.12 260), var(--eu-deep))') : 'transparent', boxShadow: PIPS[v]?.includes(i) ? 'inset 0 2px 3px oklch(0 0 0 / 50%)' : undefined }} />)}
  </div>;
  return <div className="relative" style={{ width: size, height: size }}>
    <div ref={body} className="relative h-full w-full" style={{ perspective: 900 }}>
      <div ref={cube} className="relative h-full w-full" style={{ transformStyle: 'preserve-3d' }}>{[1, 2, 3, 4, 5, 6].map(face)}</div>
    </div>
    <div className="dice-shadow absolute -bottom-10 left-1/2 h-6 -translate-x-1/2 rounded-[50%]" style={{ width: size * 0.9, background: 'radial-gradient(oklch(0 0 0 / 55%), transparent 70%)', animationDelay: `${delay}ms` }} />
  </div>;
}
function Sparks({ gold }: { gold: boolean }) {
  return <div className="pointer-events-none absolute left-1/2 top-1/2" aria-hidden>{Array.from({ length: gold ? 40 : 22 }).map((_, i) => {
    const a = Math.random() * Math.PI * 2, r = 140 + Math.random() * (gold ? 320 : 180);
    return <span key={i} className="animate-coin absolute h-2.5 w-2.5 rounded-full" style={{ background: i % 3 ? 'var(--gold)' : 'var(--success)', boxShadow: '0 0 12px var(--gold)', "--dx": `${Math.cos(a) * r}px`, "--dy": `${Math.sin(a) * r}px`, animationDelay: `${Math.random() * 120}ms` } as CSSProperties} />;
  })}</div>;
}
function DiceOverlay({ roll }: { roll: Roll | null }) {
  const [shown, setShown] = useState<Roll | null>(null);
  const [done, setDone] = useState(false);
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!roll || roll.id === seen.current) return;
    const first = seen.current === null && Date.now() - roll.time > 5000;
    seen.current = roll.id;
    if (first) return;
    setShown(roll); setDone(false); playSound('dice');
    const t1 = setTimeout(() => { setDone(true); if (roll.a === roll.b) playDouble(); }, 1750);
    const t2 = setTimeout(() => setShown(s => s?.id === roll.id ? null : s), 6000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [roll]);
  if (!shown) return null;
  const dbl = shown.a === shown.b;
  return <div className="animate-fade-in fixed inset-0 z-50 grid place-items-center overflow-hidden backdrop-blur-md" style={{ background: 'radial-gradient(circle at 50% 55%, oklch(0.32 0.1 155 / 92%), oklch(0.16 0.06 260 / 95%) 70%)' }} onClick={() => setShown(null)}>
    <div className="pointer-events-none absolute inset-0 opacity-30" style={{ background: 'repeating-radial-gradient(circle at 50% 55%, transparent 0 40px, oklch(1 0 0 / 3%) 40px 41px)' }} />
    <div className={`relative text-center ${done ? 'dice-land' : ''}`}>
      <p className="mb-10 text-xl font-bold text-foreground/80">🎲 Rzuca: <b className="text-gold">{shown.by}</b></p>
      <div className="relative flex justify-center gap-16">
        <Die3D n={shown.a} size={150} delay={0} rollId={shown.id + 'a'} dir={1} />
        <Die3D n={shown.b} size={150} delay={110} rollId={shown.id + 'b'} dir={-1} />
        {done && <Sparks key={shown.id} gold={dbl} />}
      </div>
      <p className={`mt-16 text-7xl font-black tabular-nums ${done ? 'animate-stamp shimmer-gold' : 'animate-pulse text-foreground/30'}`}>{done ? <>{shown.a} + {shown.b} = <span className="text-8xl">{shown.a + shown.b}</span></> : '…'}</p>
      {done && dbl && <p className="animate-stamp mt-4 text-4xl font-black text-gold" style={{ textShadow: '0 0 24px var(--gold)', animationDelay: '150ms' }}>✨ DUBLET! ✨</p>}
      {done && shown.a + shown.b === 12 && <p className="animate-pop mt-2 text-lg font-bold text-success">Rzucasz ponownie!</p>}
    </div>
  </div>;
}
function RollButton({ onRoll, className = "" }: { onRoll: () => void; className?: string }) {
  return <Button onClick={onRoll} className={`h-14 w-full text-lg font-black ${className}`} style={{ background: "var(--gradient-gold)" }}><Dices />Rzuć kośćmi</Button>;
}

function Controls({ players: all, change, fixedSender, pickId, onPick }: { players: Player[]; change: (a: Action) => boolean; fixedSender?: string; pickId?: string | null; onPick?: (id: string | null) => void }) {
  const players = all.filter(p => !p.out);
  const [selected, setSelected] = useState<string | null>(fixedSender ?? null);
  const [target, setTarget] = useState<string | null>(null);
  const [mode, setMode] = useState<"bank" | "transfer">("bank");
  const [amount, setAmount] = useState("");
  useEffect(() => { if (pickId !== undefined && !fixedSender) { if (mode === 'transfer' && selected && pickId && pickId !== selected) setTarget(t => t === pickId ? null : pickId); else { setSelected(pickId); setTarget(null); } } }, [pickId]);
  const sender = fixedSender ?? selected;
  const sel = players.find(p => p.id === sender);
  const tgt = players.find(p => p.id === target);
  const value = Number(amount) || 0;
  const pick = (id: string) => { if (mode === 'transfer' && sender && id !== sender) setTarget(current => current === id ? null : id); else if (!fixedSender) { const n = selected === id ? null : id; setSelected(n); setTarget(null); onPick?.(n); } };
  return <section className="bank-panel min-w-0 space-y-2 rounded-lg border border-foreground/15 p-3">
    <div className="grid grid-cols-2 gap-1 rounded-lg bg-foreground/10 p-1">{(['bank', 'transfer'] as const).map(m => <Button key={m} variant={mode === m ? 'default' : 'ghost'} className="h-10 hover:bg-foreground/10" onClick={() => { setMode(m); setTarget(null); }}>{m === 'bank' ? '🏦 Bank' : '💸 Przelew'}</Button>)}</div>
    {!(fixedSender && mode === 'bank') && <div className="flex flex-wrap gap-2">{players.filter(p => !(fixedSender && p.id === fixedSender)).map(p => <Button key={p.id} variant="ghost" onClick={() => pick(p.id)} className={`h-10 border ${p.id === sender ? 'border-gold bg-gold/15 text-gold' : p.id === target ? 'border-success bg-success/15 text-success' : 'border-foreground/20'}`}>{p.name}</Button>)}</div>}
    <p className="min-h-6 break-words text-center font-bold">{sel ? mode === 'transfer' ? `${sel.name} → ${tgt?.name ?? 'wybierz odbiorcę'}` : sel.name : 'Wybierz gracza'}</p>
    {!fixedSender && <Button disabled={!sel} onClick={() => { if (sel) change({ type: 'start', playerId: sel.id }); }} className="h-auto w-full justify-between gap-2 whitespace-normal py-2 text-left"><ArrowRight /><b className="text-sm">Przejście przez START</b><b className="shrink-0 text-xl">+{START_BONUS} €</b></Button>}
    <div aria-label="Kwota" aria-live="polite" className="bank-input w-full py-1.5 text-center text-3xl font-black tabular-nums text-gold">{value ? `${value.toLocaleString('pl-PL')} €` : '0 €'}</div>
    {mode === 'bank' ? <div className="grid grid-cols-2 gap-2"><Button disabled={!sel || !value} onClick={() => { if (sel && change({ type: 'op', playerId: sel.id, amount: -value })) setAmount(''); }} variant="destructive" className="h-12 text-base font-black">− Wydaję</Button><Button disabled={!sel || !value} onClick={() => { if (sel && change({ type: 'op', playerId: sel.id, amount: value })) setAmount(''); }} className="h-12 bg-success text-destructive-foreground text-base font-black hover:bg-success/80">+ Zarabiam</Button></div>
      : <Button disabled={!sel || !tgt || !value} onClick={() => { if (sel && tgt && change({ type: 'transfer', playerId: sel.id, targetId: tgt.id, amount: value })) { setAmount(''); setTarget(null); } }} className="h-12 w-full font-black">Przelej {value ? `${value} €` : ''}<ArrowRight /></Button>}
    <div className="grid grid-cols-3 gap-2">{['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map(k => <Button key={k} variant="ghost" aria-label={k === '⌫' ? 'Usuń cyfrę' : k === 'C' ? 'Wyczyść' : k} className="h-14 border border-foreground/15 text-3xl font-black hover:bg-foreground/10" onClick={() => setAmount(a => k === '⌫' ? a.slice(0, -1) : k === 'C' ? '' : (a + k).replace(/^0+/, '').slice(0, 8))}>{k}</Button>)}</div>
  </section>;
}

function HostSettings({ settings, players, change }: { settings: Settings; players: Player[]; change: (a: Action) => boolean }) {
  const set = (s: Partial<Settings>) => change({ type: 'settings', settings: s });
  return <section className="grid gap-4">
    <div className="grid grid-cols-3 gap-1 rounded-lg bg-foreground/10 p-1">{MODES.map(m => <Button key={m.id} title={m.hint} variant={settings.mode === m.id ? 'default' : 'ghost'} className="h-auto flex-col gap-0 whitespace-normal py-2 hover:bg-foreground/10" onClick={() => set({ mode: m.id })}><span className="font-black">{m.label}</span><span className="hidden text-[11px] font-normal opacity-70 sm:block">{m.hint}</span></Button>)}</div>
    <div className="grid gap-3">
      {settings.mode === 'kiosk' && <label className="flex items-center gap-2 text-sm font-bold"><Crown className="h-4 w-4 text-gold" />Lider:<select value={settings.leaderId ?? ''} onChange={e => set({ leaderId: e.target.value || null })} className="bank-input min-h-10 py-1"><option value="">— wybierz —</option>{players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      <label className="flex items-center gap-2 text-sm font-bold">Start €<input type="number" inputMode="numeric" aria-label="Kwota początkowa" value={settings.startBalance} onChange={e => set({ startBalance: Math.trunc(Number(e.target.value) || 0) })} className="bank-input min-h-10 w-28 py-1" /></label>
      <label className="flex items-center gap-2 text-sm font-bold">💀 Bankructwo €<input type="number" inputMode="numeric" aria-label="Próg bankructwa" placeholder="brak" value={settings.bankruptAt ?? ''} onChange={e => set({ bankruptAt: e.target.value === '' ? null : -Math.abs(Math.trunc(Number(e.target.value) || 0)) })} className="bank-input min-h-10 w-28 py-1" /></label>
      <label className="flex items-center gap-2 text-sm font-bold"><Dices className="h-4 w-4 text-gold" />Kości<Switch checked={settings.dice} onCheckedChange={v => set({ dice: v })} /></label>
      {settings.mode === 'free' && <label className="flex items-center gap-2 text-sm font-bold">🗺️ Liczenie pól<Switch checked={!!settings.fields} onCheckedChange={v => set(v ? { fields: true, dice: true } : { fields: false })} /></label>}
    </div>
  </section>;
}

function TurnBanner({ state, myId }: { state: BankState; myId: string | null }) {
  const t = state.turn; if (!t) return null;
  const id = currentRoller(state);
  const name = state.players.find(p => p.id === id)?.name ?? (id ? 'inny gracz' : '—');
  return <div className="rounded-lg border border-gold/40 bg-gold/10 p-3 text-center">
    <p className="text-xs font-bold uppercase text-gold">{t.phase === 'setup' ? 'Rzut o kolejność' : 'Kolejka'}</p>
    <p className="text-xl font-black">{id && id === myId ? '🎲 Twój ruch!' : `Rzuca: ${name}`}</p>
    {myId && t.skip[myId] ? <p className="text-sm font-bold text-destructive">Pauzujesz jeszcze {t.skip[myId]} kolejk{t.skip[myId] === 1 ? 'ę' : 'i'}</p> : null}
    {t.note && <p key={t.note} className="animate-pop mt-1 text-sm font-bold text-gold">{t.note}</p>}
  </div>;
}
function TurnPanel({ state, change }: { state: BankState; change: (a: Action) => boolean }) {
  const t = state.turn;
  if (!t) return <div className="mb-5"><Button onClick={() => change({ type: 'turns' })} disabled={!state.players.length} className="h-12 w-full font-black">🎲 Zacznij grę: rzut o kolejność</Button></div>;
  const names = (id: string) => state.players.find(p => p.id === id)?.name ?? '?';
  return <section className="bank-panel mb-5 space-y-3 rounded-lg border border-gold/30 p-3">
    <TurnBanner state={state} myId={null} />
    <ol className="grid gap-2 sm:grid-cols-2">{t.order.map((id, i) => <li key={id} className={`flex items-center justify-between gap-2 rounded-lg border p-2 ${currentRoller(state) === id ? 'border-gold bg-gold/10' : 'border-foreground/15'}`}>
      <b className="min-w-0 truncate">{t.phase === 'play' ? `${i + 1}. ` : ''}{names(id)}{t.phase === 'setup' && t.setup[id] !== undefined ? ` · ${t.setup[id]}` : ''}</b>
      {t.phase === 'play' && <label className="flex shrink-0 items-center gap-1 text-xs">⏸ Pauza<select aria-label={`Pauza ${names(id)}`} value={t.skip[id] ?? 0} onChange={e => change({ type: 'skip', playerId: id, amount: Number(e.target.value) })} className="bank-input min-h-9 py-0">{[0, 1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}</select></label>}
    </li>)}</ol>
    <div className="grid grid-cols-2 gap-2">{t.phase === 'play' && <Button onClick={() => change({ type: 'next' })} className="h-11 font-black">Następny gracz <ArrowRight /></Button>}<Button variant="ghost" onClick={() => { if (confirm('Zakończyć kolejki?')) change({ type: 'endTurns' }); }} className="h-11 border border-foreground/20">Zakończ kolejki</Button></div>
  </section>;
}

function LastFlow({ entry }: { entry: Entry | undefined }) {
  if (!entry) return null;
  return <div key={entry.id} className="animate-slide-in bank-panel mb-3 flex items-center justify-between gap-3 rounded-xl border border-gold/40 p-3">
    <span className="text-3xl">{entry.kind === 'start' ? '🏁' : entry.kind === 'transfer' ? '💸' : '🏦'}</span>
    <b className="min-w-0 flex-1 break-words text-2xl">{entry.label}</b>
    <b className={`animate-pop text-4xl font-black tabular-nums ${entry.kind === 'transfer' ? 'text-gold' : entry.amount < 0 ? 'text-destructive' : 'text-success'}`}>{entry.kind === 'transfer' ? `${entry.amount.toLocaleString('pl-PL')} €` : fmt(entry.amount)}</b>
  </div>;
}

function Bank() {
  const roomV1 = useBankRoom();
  const roomV2 = useBankRoomV2();
  const roomDb = useBankRoomDb();
  const [version, setVersionState] = useState<'v1' | 'v2' | 'db'>('db');
  useEffect(() => { const v = localStorage.getItem('bank-connection-version'); if (v === 'v1' || v === 'v2' || v === 'db') setVersionState(v); }, []);
  const setVersion = (v: 'v1' | 'v2' | 'db') => { setVersionState(v); localStorage.setItem('bank-connection-version', v); };
  const room = version === 'v1' ? roomV1 : version === 'v2' ? roomV2 : roomDb;
  const [newName, setNewName] = useState("");
  const [layout, setLayoutState] = useState<Layout>(defaultLayout);
  const [editing, setEditing] = useState(false);
  useEffect(() => { setLayoutState(loadLayout(localStorage.getItem('bank-host-layout'))); }, []);
  const setLayout = (l: Layout) => { setLayoutState(l); localStorage.setItem('bank-host-layout', JSON.stringify(l)); };
  const show3d = layout.board3d.on;
  const setShow3d = (f: (v: boolean) => boolean) => setLayout({ ...layout, board3d: { ...layout.board3d, on: f(show3d) } });
  const [picked, setPicked] = useState<string | null>(null);
  const [fx, setFx] = useState<Record<string, Fx>>({});
  const previous = useRef<Record<string, number>>({});
  useEffect(() => {
    const next: Record<string, number> = {};
    const effects: Record<string, Fx> = {};
    for (const p of room.view?.state.players ?? []) {
      next[p.id] = p.balance;
      const before = previous.current[p.id];
      if (before !== undefined && before !== p.balance) effects[p.id] = { key: Date.now(), text: fmt(p.balance - before), good: p.balance > before };
    }
    previous.current = next;
    if (Object.keys(effects).length) setFx(effects);
  }, [room.view?.state]);
  const state = room.view?.state ?? { players: [], history: [] };
  const settings: Settings = { ...defaultSettings(), ...room.view?.settings };
  const roller = currentRoller(state);
  const host = room.view?.role === 'host';
  const myId = room.view?.playerId ?? null;
  const me = state.players.find(p => p.id === myId);
  const leader = settings.mode === 'kiosk' && !!myId && settings.leaderId === myId;
  const canRoll = settings.dice && (host ? settings.mode !== 'free' : leader || (settings.mode === 'free' && (!state.turn || roller === myId)));
  const roll = () => room.change({ type: 'roll' });
  const totalDebt = state.players.reduce((sum, p) => sum + Math.min(0, p.balance), 0);
  const addPlayer = () => { if (room.change({ type: 'add', name: newName })) setNewName(''); };
  const cards = (cols: string) => <div className={`grid gap-3 ${cols}`}>{state.players.map(p => <div key={p.id} className="min-w-0"><PlayerCard p={p} selected={picked === p.id} target={false} fx={fx[p.id]} onClick={() => setPicked(c => c === p.id ? null : p.id)} onRemove={() => { if (confirm(`Usunąć gracza ${p.name}?`)) room.change({ type: 'remove', playerId: p.id }); }} /><p className={`mt-1 truncate text-xs font-bold ${room.connections.includes(p.id) ? 'text-success' : 'text-foreground/40'}`}>{roller === p.id ? '🎲 Teraz · ' : ''}{state.turn?.skip[p.id] ? `⏸ ${state.turn.skip[p.id]} · ` : ''}{room.connections.includes(p.id) ? '● Połączony' : '○ Bez telefonu'}{settings.mode === 'kiosk' && settings.leaderId === p.id ? ' · 👑 Lider' : ''}</p>{host && (p.out ? <Button size="sm" variant="ghost" onClick={() => room.change({ type: 'revive', playerId: p.id })} className="mt-1 h-8 w-full text-xs border border-success/50 text-success hover:bg-success/10"><RotateCcw />Przywróć do gry</Button> : <Button size="sm" variant="ghost" onClick={() => { if (confirm(`${p.name} ogłasza bankructwo?`)) room.change({ type: 'bankrupt', playerId: p.id }); }} className="mt-1 h-8 w-full text-xs border border-destructive/40 text-destructive hover:bg-destructive/10">💀 Bankructwo</Button>)}</div>)}</div>;
  const lastRoll = room.view?.roll;
  const tiles = {
    players: <section className="min-w-0"><div className="mb-2 flex items-center justify-between"><h2 className="font-black">Gracze <span className="text-xs font-normal text-foreground/60">· dotknij, by wybrać</span></h2></div>
      {settings.mode === 'kiosk' && !settings.leaderId && <p className="mb-2 rounded-lg border border-gold/40 bg-gold/10 p-2 text-sm font-bold">Wybierz lidera w ⚙️ Opcjach gry.</p>}
      {state.players.length === 0 && <p className="py-8 text-center text-foreground/50">Brak graczy — dodaj ich w ⚙️ Opcjach gry</p>}
      {cards('grid-cols-[repeat(auto-fill,minmax(170px,1fr))]')}</section>,
    controls: <div className="min-w-0 space-y-2">{canRoll && <RollButton onRoll={roll} />}<Controls players={state.players} change={room.change} pickId={picked} onPick={setPicked} /></div>,
    turns: settings.dice ? <TurnPanel state={state} change={room.change} /> : null,
    board: settings.mode === 'free' && settings.fields ? <BoardPanel state={state} myId={myId} host change={room.change} popup={false} /> : null,
    board3d: <div className="h-full [&>div]:!h-full [&>div]:!min-h-0"><ClientOnly fallback={<div className="h-full rounded-xl bg-foreground/5" />}><Suspense fallback={<div className="grid h-full place-items-center rounded-xl bg-foreground/5 text-gold">Ładowanie planszy…</div>}><Board3D state={state} /></Suspense></ClientOnly></div>,
    last: state.history[0] ? <LastFlow entry={state.history[0]} /> : <div className="bank-panel grid h-full place-items-center rounded-xl border border-foreground/15 text-sm text-foreground/50">Brak operacji</div>,
    history: <div className="[&>section]:mt-0"><History entries={state.history.slice(0, 40)} onUndo={id => room.change({ type: 'undo', entryId: id })} /></div>,
    stats: <div className="bank-panel grid h-full grid-cols-3 items-center gap-2 rounded-xl border border-foreground/15 p-2 text-center"><div><p className="text-[11px] uppercase text-foreground/60">Dług</p><b className="text-destructive tabular-nums">{fmt(totalDebt)}</b></div><div><p className="text-[11px] uppercase text-foreground/60">W obiegu</p><b className="text-gold tabular-nums">{state.players.reduce((s, p) => s + Math.max(0, p.balance), 0).toLocaleString('pl-PL')} €</b></div><div><p className="text-[11px] uppercase text-foreground/60">Telefony</p><b className="text-success">{room.connections.length}/{state.players.length}</b></div></div>,
  };
  const hostScreen = <div className="space-y-3">
    {editing && <div className="bank-panel sticky top-2 z-30 space-y-3 rounded-xl border-2 border-gold p-3">
      <div className="flex flex-wrap items-center gap-2"><b className="mr-auto text-gold">🧩 Tryb dostosowania · przeciągaj za pasek, zmieniaj rozmiar za róg</b>
        <select aria-label="Gotowy układ" defaultValue="" onChange={e => { const p = PRESETS[e.target.value]; if (p) setLayout(structuredClone(p.layout)); e.target.value = ''; }} className="bank-input min-h-10 py-1"><option value="">Gotowe układy…</option>{Object.entries(PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}</select>
        <Button variant="ghost" onClick={() => { if (confirm('Przywrócić domyślny układ?')) setLayout(defaultLayout()); }} className="h-10 border border-foreground/20"><RotateCcw />Domyślny</Button>
        <Button onClick={() => setEditing(false)} className="h-10 font-black" style={{ background: 'var(--gradient-gold)' }}>✓ Zakończ</Button></div>
      <div className="flex flex-wrap gap-2">{TILE_IDS.map(id => <label key={id} className={`flex items-center gap-2 rounded-lg border px-2 py-1 text-sm font-bold ${layout[id].on ? 'border-gold/60' : 'border-foreground/15 opacity-60'}`}>{TILE_META[id].label}<Switch checked={layout[id].on} onCheckedChange={v => setLayout({ ...layout, [id]: { ...layout[id], on: v, y: v ? Math.max(0, ...TILE_IDS.filter(k => layout[k].on).map(k => layout[k].y + layout[k].h)) : layout[id].y } })} /></label>)}</div>
    </div>}
    <HostGrid layout={layout} onChange={setLayout} editing={editing} tiles={tiles} />
  </div>;
  return <main className="bank-background relative min-h-screen overflow-x-hidden text-foreground">
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <Stars size={900} className="animate-spin-slow absolute left-1/2 top-[-360px] -ml-[450px] opacity-[0.05]" />
    </div>
    {host && <DiceOverlay roll={lastRoll ?? null} />}
    {room.view && <GameFx state={state} host={host} onRevive={id => room.change({ type: 'revive', playerId: id })} onReset={() => room.change({ type: 'reset' })} />}
    <div className="relative mx-auto max-w-6xl px-3 py-3 sm:px-5 sm:py-4">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-foreground/15 pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative grid h-10 w-10 shrink-0 place-items-center"><Stars size={40} className="animate-spin-slow absolute inset-0" /><span className="text-xl font-black text-gold">€</span></div>
          <div className="min-w-0"><h1 className="shimmer-gold text-xl font-black uppercase sm:text-3xl">Bank Europejski</h1><p className="mt-1 text-xs text-foreground/60">Biznes po Europejsku{room.started ? ` · ${version === 'v1' ? 'wersja stara' : version === 'v2' ? 'wersja nowa' : 'przez bazę'}` : ''}</p></div>
        </div>
        <div className="flex shrink-0 items-center gap-1">{host && room.view && <Sheet><SheetTrigger asChild><Button variant="ghost" aria-label="Opcje gry" title="Opcje gry" className="h-10 border border-gold/40 px-3 text-gold hover:bg-foreground/10"><Settings2 /><span className="hidden sm:inline">Opcje gry</span></Button></SheetTrigger><SheetContent side="right" className="w-[92vw] max-w-md overflow-y-auto border-gold/30 bg-eu-deep text-foreground"><SheetHeader><SheetTitle className="text-gold">Opcje gry</SheetTitle></SheetHeader><div className="mt-4 space-y-6"><div><p className="mb-2 text-xs font-bold uppercase text-foreground/60">Gracze</p><form onSubmit={e => { e.preventDefault(); addPlayer(); }} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"><input aria-label="Imię nowego gracza" placeholder="Imię nowego gracza" maxLength={40} value={newName} onChange={e => setNewName(e.target.value)} className="bank-input min-w-0" /><Button type="submit" disabled={!newName.trim()} className="h-12"><Plus />Dodaj</Button></form><div className="mt-3 space-y-2">{state.players.map(p => <div key={p.id} className="flex items-center gap-2"><span className="w-20 truncate text-sm font-bold">{p.name}</span><ColorPicker value={p.color} onPick={c => room.change({ type: 'color', playerId: p.id, name: c })} /></div>)}</div></div><SheetTrigger asChild><Button onClick={() => setEditing(true)} className="h-12 w-full font-black" style={{ background: 'var(--gradient-gold)' }}>🧩 Dostosuj ekran hosta</Button></SheetTrigger><HostSettings settings={settings} players={state.players} change={room.change} /><History entries={state.history.slice(0, 40)} onUndo={id => room.change({ type: 'undo', entryId: id })} onReset={() => { if (confirm('Nowa gra? Wszystkie salda zostaną wyzerowane.')) room.change({ type: 'reset' }); }} /></div></SheetContent></Sheet>}{host && room.view && <Button variant="ghost" onClick={() => setShow3d(v => !v)} aria-pressed={show3d} className={`h-10 border px-3 ${show3d ? "border-gold bg-gold/20 text-gold" : "border-gold/40 text-gold"} hover:bg-foreground/10`}>🎲<span className="hidden sm:inline">Plansza 3D</span></Button>}{host && <MuteButton />}<FullscreenButton />{room.started && <Button variant="ghost" size="icon" title={host ? 'Wróć do wyboru roli (gra zostaje zapisana)' : 'Opuść grę'} aria-label="Wróć do wyboru roli" onClick={room.leave} className="text-foreground/70 hover:bg-foreground/10"><LogOut /></Button>}</div>
      </header>
      {room.error && <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm"><span>{room.error}</span>{room.started && room.status === 'offline' && <Button onClick={room.reconnect} size="sm"><RotateCcw />Połącz ponownie</Button>}</div>}
      {!room.started ? <section className="mx-auto max-w-2xl py-10 sm:py-16">
        <p className="mb-3 text-xs font-bold uppercase text-gold">Wspólna rozgrywka</p><h2 className="text-3xl font-black">Kto dziś trzyma bank?</h2>
        <Link to="/mobile" className="mt-6 block rounded-xl border border-gold bg-gold/15 p-4 text-center font-black text-gold">📱 Mobilna gra (plansza 2.5D)</Link><div className="mt-6"><p className="mb-2 text-xs font-bold uppercase text-foreground/60">Wersja połączenia (wszystkie urządzenia muszą mieć tę samą)</p><div role="radiogroup" aria-label="Wersja połączenia" className="grid grid-cols-1 gap-2 sm:grid-cols-3">{([['db', 'Przez bazę', 'Najstabilniejsza · Wi-Fi i dane komórkowe'], ['v2', 'Wersja nowa', 'Automatyczne ponowne łączenie'], ['v1', 'Wersja stara', 'Dotychczasowe łączenie']] as const).map(([v, label, hint]) => <button key={v} type="button" role="radio" aria-checked={version === v} onClick={() => setVersion(v)} className={`rounded-lg border p-3 text-left transition ${version === v ? 'border-gold bg-gold/15 text-gold' : 'border-foreground/20 text-foreground/70 hover:bg-foreground/10'}`}><span className="block font-black">{label}</span><span className="block text-xs opacity-70">{hint}</span></button>)}</div></div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <Button onClick={room.host} variant="ghost" className="bank-panel flex h-auto min-h-44 flex-col items-start whitespace-normal rounded-lg border border-gold/40 p-6 text-left hover:bg-foreground/10"><Crown className="mb-3 text-gold" /><span className="text-xl font-black">Jestem hostem</span><span className="text-sm text-foreground/60">{room.savedHost ? 'Wróć do zapisanej gry' : 'Rozpocznij grę'}</span><ArrowRight className="ml-auto text-gold" /></Button>
          <Button onClick={room.join} variant="ghost" className="bank-panel flex h-auto min-h-44 flex-col items-start whitespace-normal rounded-lg border border-success/40 p-6 text-left hover:bg-foreground/10"><Smartphone className="mb-3 text-success" /><span className="text-xl font-black">Jestem graczem</span><span className="text-sm text-foreground/60">Dołącz do hosta</span><ArrowRight className="ml-auto text-success" /></Button>
        </div>
      </section> : !room.view ? <div className="py-16 text-center"><Wifi className="mx-auto mb-4 animate-pulse text-gold" /><p className="font-bold">{room.status === 'offline' ? 'Brak połączenia z hostem' : 'Łączenie z tabletem…'}</p></div> : <>
        <div className="my-2 min-w-0"><p className="flex items-center gap-2 text-sm font-bold text-gold">{host || leader ? <Crown /> : <Smartphone />}{host ? 'Panel hosta' : me ? `${me.name}${leader ? ' · Lider' : ''}` : 'Wybierz siebie'}</p><p className="mt-1 flex items-center gap-2 text-xs text-foreground/60">{room.status === 'online' ? <Wifi className="h-3 w-3 text-success" /> : <WifiOff className="h-3 w-3 text-destructive" />}{room.status === 'online' ? host ? `Połączonych graczy: ${room.connections.length}` : 'Połączono z hostem' : 'Bez połączenia · ostatni stan'}</p></div>
        {!host && settings.mode === 'free' && settings.fields && me && <BoardPanel state={state} myId={myId} host={host} change={room.change} popup={!host} />}
        {!host && !me ? <section className="py-5"><h2 className="mb-5 text-2xl font-black">Kim jesteś?</h2>{state.players.length === 0 && <p className="text-foreground/60">Czekamy, aż host doda graczy…</p>}<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{state.players.map(p => <Button key={p.id} variant="ghost" className="bank-panel h-24 min-w-0 whitespace-normal rounded-lg border border-foreground/20 text-lg font-bold hover:bg-foreground/10" onClick={() => room.choose(p.id)}>{room.pending === p.id ? <span className="animate-pulse">Łączenie… {p.name}</span> : p.name}</Button>)}</div></section>
        : !host && me ? <section className="mx-auto max-w-2xl space-y-3 py-1">
          <div className="flex items-center justify-between gap-2">{me.out ? <p className="font-black text-destructive">💀 BANKRUT</p> : <span />}<Button size="sm" variant="ghost" onClick={room.switchPlayer} className="border border-foreground/20 hover:bg-foreground/10">🔄 Zmień gracza</Button></div>
          <ColorPicker value={me.color} onPick={c => room.change({ type: 'color', playerId: me.id, name: c })} />
          {state.turn && <TurnBanner state={state} myId={myId} />}{canRoll && <div><RollButton onRoll={roll} />{lastRoll && (settings.mode === 'free' ? <p key={lastRoll.id} className="animate-slide-in mt-2 text-center text-sm text-foreground/70">🎲 Rzucono ({lastRoll.by}) — wynik zobacz na tablecie</p> : <p key={lastRoll.id} className="animate-slide-in mt-2 text-center text-sm text-foreground/70">Ostatni rzut ({lastRoll.by}): <b className="text-gold">{lastRoll.a} + {lastRoll.b} = {lastRoll.a + lastRoll.b}</b></p>)}</div>}
          {leader && <><Controls players={state.players} change={room.change} />{cards('grid-cols-2')}</>}
          {settings.mode === 'free' && <Controls players={state.players} change={room.change} fixedSender={me.id} />}
          {leader && <History entries={state.history.slice(0, 30)} onUndo={id => room.change({ type: 'undo', entryId: id })} />}
        </section>
        : hostScreen}
      </>}
    </div>
  </main>;
}
function History({ entries, onUndo, onReset }: { entries: Entry[]; onUndo?: ((id: string) => void) | undefined; onReset?: (() => void) | undefined }) {
  return <section className="mt-8 min-w-0"><div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"><h2 className="text-lg font-black">Historia {onUndo ? '' : 'Twoich operacji'}</h2>{onReset && <Button size="sm" variant="ghost" onClick={onReset} className="text-foreground/60 hover:bg-foreground/10"><RotateCcw/>Nowa gra</Button>}</div>{entries.length === 0 && <p className="text-sm text-foreground/50">Brak operacji.</p>}<ul className="space-y-2">{entries.map(h => <li key={h.id} className="animate-slide-in grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-foreground/10 bg-foreground/5 p-3 text-sm"><div className="min-w-0"><b className="block break-words">{h.kind === 'start' ? '🏁 ' : h.kind === 'transfer' ? '💸 ' : '🏦 '}{h.label}</b><time className="text-xs text-foreground/40">{new Date(h.time).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}</time></div><div className="flex shrink-0 items-center gap-1"><b className={h.kind === 'transfer' ? 'text-gold' : h.amount < 0 ? 'text-destructive' : 'text-success'}>{h.kind === 'transfer' ? `${h.amount.toLocaleString('pl-PL')} €` : fmt(h.amount)}</b>{onUndo && <Button variant="ghost" size="icon" aria-label={`Cofnij ${h.label}`} title="Cofnij operację" onClick={() => onUndo(h.id)} className="text-foreground/50 hover:bg-foreground/10"><RotateCcw/></Button>}</div></li>)}</ul></section>;
}

function FullscreenButton() {
  const [full, setFull] = useState(false);
  useEffect(() => { const f = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  const toggle = () => { const d = document as Document & { webkitExitFullscreen?: () => void }; const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    if (document.fullscreenElement) (document.exitFullscreen?.() ?? d.webkitExitFullscreen?.());
    else if (el.requestFullscreen) el.requestFullscreen().catch(() => {}); else el.webkitRequestFullscreen?.(); };
  return <Button variant="ghost" size="icon" title={full ? 'Wyjdź z pełnego ekranu' : 'Pełny ekran'} aria-label="Pełny ekran" onClick={toggle} className="text-foreground/70 hover:bg-foreground/10">{full ? <Minimize/> : <Maximize/>}</Button>;
}

function MuteButton() {
  const [muted, setMuted] = useMuted();
  return <Button variant="ghost" size="icon" title={muted ? 'Włącz dźwięk' : 'Wycisz'} aria-label={muted ? 'Włącz dźwięk' : 'Wycisz'} onClick={() => setMuted(!muted)} className="text-foreground/70 hover:bg-foreground/10">{muted ? <VolumeX /> : <Volume2 />}</Button>;
}

/** Bankruptcy and game-over animations; sounds play only on the host tablet. */
function GameFx({ state, host, onRevive, onReset }: { state: BankState; host: boolean; onRevive: (id: string) => void; onReset: () => void }) {
  const prev = useRef<{ out: Set<string>; bal: Record<string, number>; hist: string | undefined } | null>(null);
  const [fallen, setFallen] = useState<Player | null>(null);
  const [hidden, setHidden] = useState<string | null>(null);
  const champ = winner(state);
  useEffect(() => {
    const out = new Set(state.players.filter(p => p.out).map(p => p.id));
    const bal = Object.fromEntries(state.players.map(p => [p.id, p.balance]));
    const before = prev.current; prev.current = { out, bal, hist: state.history[0]?.id };
    if (!before) return;
    const newly = state.players.find(p => p.out && !before.out.has(p.id));
    if (newly) {
      setFallen(newly);
      if (host) playSound(winner(state) ? 'win' : 'bankrupt');
      const t = setTimeout(() => setFallen(f => f?.id === newly.id ? null : f), 3800);
      return () => clearTimeout(t);
    }
    if (host && state.history[0] && state.history[0].id !== before.hist) {
      const e = state.history[0];
      playSound(e.kind === 'start' ? 'start' : e.kind === 'transfer' ? 'coin' : e.amount < 0 ? 'down' : 'coin');
    }
    return undefined;
  }, [state, host]);
  const key = champ ? champ.id + state.players.filter(p => p.out).length : null;
  if (champ && key !== hidden) {
    const losers = state.players.filter(p => p.out);
    return <div className="animate-fade-in fixed inset-0 z-[60] grid place-items-center overflow-hidden bg-eu-deep/90 p-6 backdrop-blur-md">
      <div className="pointer-events-none absolute inset-0" aria-hidden>{Array.from({ length: 40 }).map((_, i) => <span key={i} className="animate-confetti absolute top-[-20px] h-3 w-2 rounded-sm" style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 10) * 0.25}s`, background: i % 3 ? 'var(--gold)' : 'var(--success)' } as CSSProperties} />)}</div>
      <div className="relative text-center">
        <Stars size={260} className="animate-spin-slow absolute left-1/2 top-1/2 -ml-[130px] -mt-[160px] opacity-60" />
        <p className="animate-pop text-8xl">🏆</p>
        <p className="mt-4 text-sm font-bold uppercase tracking-widest text-foreground/70">Koniec gry · wygrywa</p>
        <h2 className="animate-pop shimmer-gold mt-2 break-words text-5xl font-black sm:text-7xl">{champ.name}</h2>
        <p className="mt-3 text-3xl font-black tabular-nums text-success">{fmt(champ.balance)}</p>
        {host && <div className="mt-8 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {losers.map(l => <Button key={l.id} variant="ghost" onClick={() => onRevive(l.id)} className="h-12 border border-success/50 text-success hover:bg-success/10"><RotateCcw />Przywróć {l.name}</Button>)}
          <Button onClick={() => { if (confirm('Nowa gra? Salda zostaną wyzerowane.')) onReset(); }} className="h-12 font-black" style={{ background: 'var(--gradient-gold)' }}>Nowa gra</Button>
          <Button variant="ghost" onClick={() => setHidden(key)} className="h-12 border border-foreground/20">Zamknij</Button>
        </div>}
      </div>
    </div>;
  }
  if (!fallen) return null;
  return <div className="animate-fade-in fixed inset-0 z-[55] grid place-items-center bg-destructive/25 backdrop-blur-sm" onClick={() => setFallen(null)}>
    <div className="animate-shake text-center">
      <p className="text-8xl">💀</p>
      <p className="animate-stamp mt-4 inline-block rotate-[-8deg] rounded-xl border-8 border-destructive px-8 py-2 text-6xl font-black uppercase text-destructive">Bankrut</p>
      <p className="mt-5 text-3xl font-black">{fallen.name} odpada z gry</p>
      {host && <Button onClick={e => { e.stopPropagation(); onRevive(fallen.id); setFallen(null); }} variant="ghost" className="mt-6 h-12 border border-success/50 text-success hover:bg-success/10"><RotateCcw />Przywróć do gry</Button>}
    </div>
  </div>;
}

function ColorPicker({ value, onPick }: { value?: string | undefined; onPick: (c: string) => void }) {
  return <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Kolor pionka">{PAWN_COLORS.map(c => <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={`Kolor ${c}`} onClick={() => onPick(c)} className={`h-7 w-7 rounded-full border-2 transition-transform ${value === c ? "scale-110 border-foreground" : "border-transparent opacity-70"}`} style={{ background: c }} />)}</div>;
}

import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useEffect, useRef, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { useBankRoom } from "@/hooks/use-bank-room";
import { fmt, START_BONUS, type Player, type Entry } from "@/lib/bank-model";
import { Crown, Smartphone, ArrowRight, LogOut, RotateCcw, Wifi, WifiOff, Trash2, Plus, Wallet, Maximize, Minimize } from "lucide-react";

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
      className={`group relative block h-auto w-full min-w-0 whitespace-normal overflow-visible rounded-xl border-2 p-5 text-left hover:bg-foreground/5 backdrop-blur-md transition-all duration-300 ${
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
      <div ref={wrap}>
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-xl font-black text-eu-deep" style={{ background: "var(--gradient-gold)" }}>
          {p.name.slice(0, 1).toUpperCase()}
        </span>
        <span className="truncate pr-4 text-xl font-black sm:text-2xl">{p.name}</span>
      </div>
      <div className={`mt-3 break-all text-4xl font-black tabular-nums sm:text-5xl ${debt ? "text-destructive" : p.balance > 0 ? "text-success" : "text-foreground"}`} style={{ textShadow: "0 2px 12px oklch(0 0 0 / 50%)" }}>
        {fmt(shown)}
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-foreground/15">
        <div className={`h-full rounded-full transition-all duration-700 ${debt ? "bg-destructive" : "bg-success"}`} style={{ width: `${Math.min(100, Math.abs(p.balance) / 30)}%` }} />
      </div>
      <div className="mt-2 text-sm font-bold uppercase text-foreground/80">{debt ? "dług w banku" : p.balance > 0 ? "na plusie" : "czysto"}</div>
      </div>
      {fx && (
        <span key={`f${fx.key}`} className={`animate-float-up pointer-events-none absolute left-1/2 top-2 z-20 whitespace-nowrap text-2xl font-black ${fx.good ? "text-success" : "text-destructive"}`} style={{ textShadow: "0 2px 10px oklch(0 0 0 / 60%)" }}>
          {fx.text}
        </span>
      )}
      {fx && fx.good && fx.text.includes(String(START_BONUS)) && <CoinBurst key={`c${fx.key}`} k={fx.key} />}
    </Button>
  );
}

function Bank() {
  const room = useBankRoom();
  const [selected, setSelected] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [mode, setMode] = useState<"bank" | "transfer">("bank");
  const [amount, setAmount] = useState("");
  const [newName, setNewName] = useState("");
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
  const host = room.view?.role === 'host';
  const sel = state.players.find(p => p.id === selected);
  const tgt = state.players.find(p => p.id === target);
  const me = state.players.find(p => p.id === room.view?.playerId);
  const value = Number(amount) || 0;
  const totalDebt = state.players.reduce((sum, p) => sum + Math.min(0, p.balance), 0);
  const apply = (sign: 1 | -1) => { if (sel && room.change({ type: 'op', playerId: sel.id, amount: value * sign })) setAmount(''); };
  const addPlayer = () => { if (room.change({ type: 'add', name: newName })) setNewName(''); };
  return <main className="bank-background relative min-h-screen overflow-x-hidden text-foreground">
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <Stars size={900} className="animate-spin-slow absolute left-1/2 top-[-360px] -ml-[450px] opacity-[0.05]" />
    </div>
    <div className="relative mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-7">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-foreground/15 pb-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative grid h-14 w-14 shrink-0 place-items-center"><Stars size={56} className="animate-spin-slow absolute inset-0"/><span className="text-xl font-black text-gold">€</span></div>
          <div className="min-w-0"><h1 className="shimmer-gold text-xl font-black uppercase sm:text-3xl">Bank Europejski</h1><p className="mt-1 text-xs text-foreground/60">Biznes po Europejsku</p></div>
        </div>
        <div className="flex shrink-0 items-center gap-1"><FullscreenButton/>{room.started && <Button variant="ghost" size="icon" title={host ? 'Wróć do wyboru roli (gra zostaje zapisana)' : 'Opuść grę'} aria-label="Wróć do wyboru roli" onClick={room.leave} className="text-foreground/70 hover:bg-foreground/10"><LogOut/></Button>}</div>
      </header>
      {room.error && <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm"><span>{room.error}</span>{room.started && <Button onClick={room.reconnect} size="sm"><RotateCcw/>Połącz ponownie</Button>}</div>}
      {!room.started ? <section className="mx-auto max-w-2xl py-10 sm:py-16">
        <p className="mb-3 text-xs font-bold uppercase text-gold">Wspólna rozgrywka</p><h2 className="text-3xl font-black">Kto dziś trzyma bank?</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <Button onClick={room.host} variant="ghost" className="bank-panel flex h-auto min-h-44 flex-col items-start whitespace-normal rounded-lg border border-gold/40 p-6 text-left hover:bg-foreground/10"><Crown className="mb-3 text-gold"/><span className="text-xl font-black">Jestem hostem</span><span className="text-sm text-foreground/60">{room.savedHost ? 'Wróć do zapisanej gry' : 'Rozpocznij grę'}</span><ArrowRight className="ml-auto text-gold"/></Button>
          <Button onClick={room.join} variant="ghost" className="bank-panel flex h-auto min-h-44 flex-col items-start whitespace-normal rounded-lg border border-success/40 p-6 text-left hover:bg-foreground/10"><Smartphone className="mb-3 text-success"/><span className="text-xl font-black">Jestem graczem</span><span className="text-sm text-foreground/60">Dołącz do hosta</span><ArrowRight className="ml-auto text-success"/></Button>
        </div>
      </section> : !room.view ? <div className="py-16 text-center"><Wifi className="mx-auto mb-4 animate-pulse text-gold"/><p className="font-bold">{room.status === 'offline' ? 'Brak połączenia z hostem' : 'Łączenie z tabletem…'}</p></div> : <>
        <div className="my-5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div className="min-w-0"><p className="flex items-center gap-2 text-sm font-bold text-gold">{host ? <Crown/> : <Smartphone/>}{host ? 'Panel hosta' : me ? me.name : 'Wybierz siebie'}</p><p className="mt-1 flex items-center gap-2 text-xs text-foreground/60">{room.status === 'online' ? <Wifi className="h-3 w-3 text-success"/> : <WifiOff className="h-3 w-3 text-destructive"/>}{room.status === 'online' ? host ? `Połączonych graczy: ${room.connections.length}` : 'Połączono z hostem' : 'Bez połączenia · ostatni stan'}</p></div>

        </div>
        {!host && !me ? <section className="py-5"><h2 className="mb-5 text-2xl font-black">Kim jesteś?</h2>{state.players.length === 0 && <p className="text-foreground/60">Czekamy, aż host doda graczy…</p>}<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{state.players.map(p => <Button key={p.id} variant="ghost" className="bank-panel h-24 min-w-0 whitespace-normal rounded-lg border border-foreground/20 text-lg font-bold hover:bg-foreground/10" onClick={() => room.choose(p.id)}>{p.name}</Button>)}</div></section> : !host && me ? <section className="mx-auto max-w-2xl py-6">
          <div className="relative border-b border-foreground/15 pb-9 text-center"><Wallet className="mx-auto mb-4 text-gold"/><p className="text-sm uppercase text-foreground/60">Twoje saldo</p><div key={me.balance} className={`animate-pop mt-3 break-all text-5xl font-black tabular-nums sm:text-6xl ${me.balance < 0 ? 'text-destructive' : 'text-success'}`}>{fmt(me.balance)}</div><p className="mt-3 text-sm text-foreground/60">{me.balance < 0 ? 'Dług w banku' : me.balance > 0 ? 'Na plusie' : 'Bez długu'}</p>{fx[me.id] && <CoinBurst k={fx[me.id]?.key ?? 0}/>}</div>
          <div className="grid grid-cols-2 gap-5 border-b border-foreground/15 py-6"><div><p className="text-xs text-foreground/50">Przejścia przez START</p><p className="mt-2 text-2xl font-black text-gold">{state.history.filter(h => h.kind === 'start').length}</p></div><div><p className="text-xs text-foreground/50">Operacje</p><p className="mt-2 text-2xl font-black">{state.history.length}</p></div></div>
          <History entries={state.history}/>
        </section> : <div className="grid items-start gap-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:grid-cols-[minmax(0,1fr)_560px]">
          <section className="min-w-0"><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-black">Gracze</h2><span className="text-xs text-foreground/60">Łączny dług: <b className="text-destructive">{fmt(totalDebt)}</b></span></div>
            {state.players.length === 0 && <p className="py-8 text-center text-foreground/50">Brak graczy</p>}
            <div className="grid grid-cols-2 gap-3">{state.players.map(p => <div key={p.id} className="min-w-0"><PlayerCard p={p} selected={p.id === selected} target={mode === 'transfer' && p.id === target} fx={fx[p.id]} onClick={() => { if (mode === 'transfer' && selected && p.id !== selected) setTarget(p.id); else { setSelected(p.id); setTarget(null); } }} onRemove={() => { if (confirm(`Usunąć gracza ${p.name}?`)) room.change({ type: 'remove', playerId: p.id }); }}/><p className={`mt-1.5 text-sm font-bold ${room.connections.includes(p.id) ? 'text-success' : 'text-foreground/40'}`}>{room.connections.includes(p.id) ? '● Połączony' : '○ Bez telefonu'}</p></div>)}</div>
            <form onSubmit={e => { e.preventDefault(); addPlayer(); }} className="mt-5 grid grid-cols-[minmax(0,1fr)_auto] gap-2"><input aria-label="Imię nowego gracza" placeholder="Imię nowego gracza" maxLength={40} value={newName} onChange={e => setNewName(e.target.value)} className="bank-input min-w-0"/><Button type="submit" disabled={!newName.trim()} className="h-12"><Plus/>Dodaj</Button></form>
            <History entries={state.history} onUndo={id => room.change({ type: 'undo', entryId: id })} onReset={() => { if (confirm('Nowa gra? Wszystkie salda zostaną wyzerowane.')) room.change({ type: 'reset' }); }}/>
          </section>
          <section className="bank-panel min-w-0 space-y-4 rounded-lg border border-foreground/15 p-4 sm:p-5 md:sticky md:top-3 md:max-h-[calc(100dvh-1.5rem)] md:overflow-y-auto md:space-y-3 md:p-4">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-foreground/10 p-1">{(['bank','transfer'] as const).map(m => <Button key={m} variant={mode === m ? 'default' : 'ghost'} className="h-11 hover:bg-foreground/10" onClick={() => { setMode(m); setTarget(null); }}>{m === 'bank' ? '🏦 Bank' : '💸 Przelew'}</Button>)}</div>
            <p className="min-h-6 break-words text-center font-bold">{sel ? mode === 'transfer' ? `${sel.name} → ${tgt?.name ?? 'wybierz odbiorcę'}` : sel.name : 'Wybierz gracza'}</p>
            <Button disabled={!sel} onClick={() => { if (sel) room.change({ type: 'start', playerId: sel.id }); }} className="h-auto w-full justify-between gap-2 whitespace-normal py-4 text-left"><ArrowRight/><span className="min-w-0"><b className="block text-sm">Przejście przez START</b><span className="text-xs opacity-70">{sel?.name ?? 'Wybierz gracza'}</span></span><b className="shrink-0 text-xl">+250 €</b></Button>
            <div className="grid gap-3 md:grid-cols-2 md:items-start"><div aria-label="Kwota" aria-live="polite" className="bank-input w-full py-4 text-center text-4xl md:col-span-2 md:py-2 md:text-3xl font-black tabular-nums text-gold">{value ? `${value.toLocaleString('pl-PL')} €` : '0 €'}</div>
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 md:gap-y-1">{[5, 10, 20, 50, 100, 200, 500].map(q => <Fragment key={q}><Button variant="ghost" aria-label={`Odejmij ${q} €`} disabled={value < q} className="h-10 w-12 border border-destructive/40 text-destructive hover:bg-destructive/10" onClick={() => setAmount(String(value - q))}>−</Button><span className="text-center font-black text-gold">{q} €</span><Button variant="ghost" aria-label={`Dodaj ${q} €`} className="h-10 w-12 border border-success/40 text-success hover:bg-success/10" onClick={() => setAmount(String(Math.min(99999999, value + q)))}>+</Button></Fragment>)}</div>
            <div className="grid grid-cols-3 gap-2">{['1','2','3','4','5','6','7','8','9','C','0','⌫'].map(k => <Button key={k} variant="ghost" aria-label={k === 'C' ? 'Wyczyść kwotę' : k === '⌫' ? 'Usuń cyfrę' : k} className="h-12 border border-foreground/15 md:h-[52px] text-xl font-black hover:bg-foreground/10" onClick={() => setAmount(a => k === 'C' ? '' : k === '⌫' ? a.slice(0, -1) : (a + k).replace(/^0+/, '').slice(0, 8))}>{k}</Button>)}</div></div>
            {mode === 'bank' ? <div className="grid grid-cols-2 gap-2"><Button disabled={!sel || !value} onClick={() => apply(-1)} variant="destructive" className="h-14 text-base font-black">− Pożycza</Button><Button disabled={!sel || !value} onClick={() => apply(1)} className="h-14 bg-success text-destructive-foreground text-base font-black hover:bg-success/80">+ Spłaca</Button></div> : <Button disabled={!sel || !tgt || !value} onClick={() => { if (sel && tgt && room.change({ type: 'transfer', playerId: sel.id, targetId: tgt.id, amount: value })) setAmount(''); }} className="h-14 w-full font-black">Przelej {value ? `${value} €` : ''}<ArrowRight/></Button>}
          </section>
        </div>}
      </>}
    </div>
  </main>;
}
function History({ entries, onUndo, onReset }: { entries: Entry[]; onUndo?: (id: string) => void; onReset?: () => void }) {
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

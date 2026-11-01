import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { type Action, type BankState } from "@/lib/bank-model";
import { FIELDS, field, getBoard, rentFor, buyoutPrice, hasMonopoly, SPECIAL_PRICE, MAX_SPECIALS, HOSPITAL_FEE, JAIL_FEE } from "@/lib/board";

const btn = "h-12 w-full whitespace-normal font-black";

/** Field counting mode: positions, the current landing with its options, owned cities. */
export function BoardPanel({ state, myId, host, change, popup = false }: { state: BankState; myId: string | null; host: boolean; change: (a: Action) => boolean; popup?: boolean }) {
  const [dismissed, setDismissed] = useState('');
  const b = getBoard(state);
  const l = b.landing;
  const name = (id: string) => state.players.find(p => p.id === id)?.name ?? '?';
  const act = (op: NonNullable<Action['op']>, extra: Partial<Action> = {}) => change({ type: 'board', op, ...extra });
  const canAct = !!l && (host || l.playerId === myId);
  const [houses, setHouses] = useState(1);
  const [special, setSpecial] = useState(0);
  const [mover, setMover] = useState('');
  const [target, setTarget] = useState(1);
  const [viaStart, setViaStart] = useState(false);

  const f = l ? field(l.field) : null;
  const p = l ? b.props[l.field] : undefined;
  const mine = (id: string) => Object.entries(b.props).filter(([, pr]) => pr.owner === id).map(([n]) => Number(n));

  let options: React.ReactNode = null;
  if (l && f && canAct) {
    const list: React.ReactNode[] = [];
    if (f.kind === 'city' && !p) list.push(<Button key="buy" className={btn} onClick={() => act('buy')}>Kup {f.name} za {f.price} €</Button>);
    if (f.kind === 'city' && p?.owner === l.playerId) {
      if (l.bought) list.push(<p key="w" className="text-sm text-foreground/70">Budować możesz przy następnym wejściu.</p>);
      else if (p.hotel) list.push(<p key="h" className="text-sm text-foreground/70">Działka ma już hotel 🏨.</p>);
      else if (p.houses < 4) list.push(<div key="b" className="flex gap-2"><select aria-label="Liczba domków" value={houses} onChange={e => setHouses(Number(e.target.value))} className="bank-input min-h-12 w-20">{Array.from({ length: 4 - p.houses }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}</option>)}</select><Button className={btn + " flex-1"} onClick={() => act('build', { amount: Math.min(houses, 4 - p.houses) })}>Kup 🏠×{Math.min(houses, 4 - p.houses)} za {f.house * Math.min(houses, 4 - p.houses)} €</Button></div>);
      else if (l.housesAtLanding >= 4) list.push(<Button key="ho" className={btn} onClick={() => act('hotel')}>Kup hotel 🏨 za {f.house} €</Button>);
      else list.push(<p key="n" className="text-sm text-foreground/70">Hotel przy następnym wejściu.</p>);
    }
    if (f.kind === 'city' && p && p.owner !== l.playerId) {
      if (!l.rentPaid) list.push(<Button key="r" variant="destructive" className={btn} onClick={() => act('rent')}>Zapłać {name(p.owner)} {rentFor(b, l.field)} €</Button>);
      else if (!l.bought && !p.hotel) list.push(<Button key="o" className={btn} onClick={() => act('buyout')}>Odkup działkę za {buyoutPrice(b, l.field)} €?</Button>);
      else if (p.hotel) list.push(<p key="x" className="text-sm text-foreground/70">Hotel — działki nie można odkupić.</p>);
    }
    if (f.kind === 'special' && !l.specialUsed) {
      const own = mine(l.playerId).filter(n => { const tf = field(n); return !b.specials[n] && !(tf.kind === 'city' && hasMonopoly(b, l.playerId, tf.color)); });
      const left = MAX_SPECIALS - Object.keys(b.specials).length;
      if (left <= 0) list.push(<p key="s0" className="text-sm text-foreground/70">Wszystkie {MAX_SPECIALS} specjalne domki są w użyciu.</p>);
      else if (!own.length) list.push(<p key="s1" className="text-sm text-foreground/70">Potrzebujesz własnej działki, by kupić specjalny domek.</p>);
      else list.push(<div key="s" className="flex gap-2"><select aria-label="Działka na specjalny domek" value={special} onChange={e => setSpecial(Number(e.target.value))} className="bank-input min-h-12 min-w-0 flex-1"><option value={0}>— działka —</option>{own.map(n => <option key={n} value={n}>{field(n).name}</option>)}</select><Button disabled={!special} className="h-12 font-black" onClick={() => act('special', { field: special })}>⭐ {SPECIAL_PRICE} €</Button></div>);
    }
    if ((f.kind === 'hospital' || f.kind === 'jail') && !l.feeDone) {
      list.push(<Button key="f" variant="destructive" className={btn} onClick={() => act('fee')}>{f.kind === 'hospital' ? `Zapłać ${HOSPITAL_FEE} € i czekaj 1 kolejkę` : `Kaucja ${JAIL_FEE} €`}</Button>);
      if (f.kind === 'jail') list.push(<Button key="wo" variant="ghost" className={btn + " border border-foreground/20"} onClick={() => act('waitOut')}>Czekam 2 kolejki</Button>);
      list.push(<Button key="fr" variant="ghost" className={btn + " border border-success/40 text-success"} onClick={() => act('free')}>{f.kind === 'hospital' ? 'Mam ubezpieczenie' : 'Mam zwolnienie od sądu'}</Button>);
    }
    options = <div className="mt-3 space-y-2">{list}<Button variant="ghost" className="h-10 w-full border border-foreground/20" onClick={() => act('done')}>Gotowe</Button></div>;
  }

  const card = l && f ? <div className="animate-pop rounded-lg border border-foreground/15 p-3">
      <p className="text-sm text-foreground/60">{name(l.playerId)} stoi na polu {l.field}</p>
      <p className="text-2xl font-black text-gold">{f.name}{f.kind === 'city' && <span className="ml-2 text-sm font-bold text-foreground/60">{f.color}</span>}</p>
      {f.kind === 'city' && p && <p className="text-sm">Właściciel: <b>{name(p.owner)}</b> · {p.hotel ? '🏨 hotel' : `🏠×${p.houses}`}{hasMonopoly(b, p.owner, f.color) ? ' · 👑 monopol ×2' : ''}{b.specials[l.field] ? ' · ⭐ specjalny ×2' : ''}</p>}
      {(f.kind === 'chanceRed' || f.kind === 'chanceBlue') && <p className="text-sm text-foreground/70">Pociągnij kartę z pudełka.</p>}
      {options}
    </div> : null;

  const landingKey = l ? `${l.playerId}-${l.field}-${b.pos[l.playerId] ?? ''}-${state.roll?.id ?? ''}` : '';
  if (popup) {
    if (!l || l.playerId !== myId || dismissed === landingKey) return null;
    return <div role="dialog" aria-modal="true" aria-label="Akcja na polu" className="animate-fade-in fixed inset-0 z-40 grid place-items-center bg-eu-deep/80 p-4 backdrop-blur-sm">
      <div className="bank-panel relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-gold/50 p-4 pt-10">
        <Button variant="ghost" size="icon" aria-label="Zamknij" onClick={() => setDismissed(landingKey)} className="absolute right-2 top-2 text-xl hover:bg-foreground/10">✕</Button>
        {card}
      </div>
    </div>;
  }

  return <section className="bank-panel my-5 space-y-3 rounded-lg border border-gold/40 p-4">
    <h2 className="text-lg font-black">🗺️ Liczenie pól</h2>
    {card ?? <p className="text-sm text-foreground/60">Rzuć kośćmi, a pionek przesunie się sam.</p>}
    <div className="grid gap-2 sm:grid-cols-2">{state.players.filter(pl => !pl.out).map(pl => { const owned = mine(pl.id); return <div key={pl.id} className={`rounded-lg border p-2 text-sm ${pl.id === myId ? 'border-gold/60' : 'border-foreground/15'}`}>
      <p className="font-black">{pl.name} · pole {b.pos[pl.id] ?? 1} <span className="font-normal text-foreground/60">({field(b.pos[pl.id] ?? 1).name})</span></p>
      {owned.length > 0 && <p className="text-foreground/70">{owned.map(n => { const pr = b.props[n]!; return `${field(n).name} ${pr.hotel ? '🏨' : '🏠'.repeat(pr.houses)}${b.specials[n] ? '⭐' : ''}`; }).join(' · ')}</p>}
    </div>; })}</div>
    {host && <div className="flex flex-wrap items-center gap-2 border-t border-foreground/15 pt-3 text-sm font-bold">Przenieś
      <select aria-label="Gracz do przeniesienia" value={mover} onChange={e => setMover(e.target.value)} className="bank-input min-h-10 py-1"><option value="">— gracz —</option>{state.players.filter(pl => !pl.out).map(pl => <option key={pl.id} value={pl.id}>{pl.name}</option>)}</select>
      na<select aria-label="Pole docelowe" value={target} onChange={e => setTarget(Number(e.target.value))} className="bank-input min-h-10 py-1">{FIELDS.map((fl, i) => <option key={i} value={i + 1}>{i + 1}. {fl.name}</option>)}</select>
      <label className="flex items-center gap-2">przez START (+250)<Switch checked={viaStart} onCheckedChange={setViaStart} /></label>
      <Button disabled={!mover} onClick={() => act('move', { playerId: mover, field: target, amount: viaStart ? 1 : 0 })}>Przenieś</Button>
    </div>}
    <p className="text-xs text-foreground/50">Specjalne domki: {Object.keys(b.specials).length}/{MAX_SPECIALS} · Cofnięcie w historii zwraca tylko pieniądze.</p>
  </section>;
}

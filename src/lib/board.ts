import { withMoney, type Action, type BankState } from './bank-model';

/** Field numbers follow the physical board: 1 = START … 40 = Dotacja. */
export type City = { kind: 'city'; name: string; price: number; house: number; rent: [number, number, number, number, number, number]; color: string };
export type Field = City | { kind: 'start' | 'chanceRed' | 'chanceBlue' | 'special' | 'hospital' | 'tax' | 'lottery' | 'jail' | 'subsidy'; name: string };
const c = (name: string, price: number, house: number, r0: number, r1: number, r2: number, r3: number, r4: number, r5: number, color: string): City => ({ kind: 'city', name, price, house, rent: [r0, r1, r2, r3, r4, r5], color });
export const FIELDS: Field[] = [
  { kind: 'start', name: 'START' },
  c('Hiszpania', 200, 60, 25, 85, 225, 600, 1000, 1400, 'żółty'),
  c('Portugalia', 180, 50, 20, 65, 200, 500, 800, 1100, 'żółty'),
  { kind: 'chanceRed', name: 'Szansa czerwona' },
  c('Malta', 190, 55, 20, 65, 210, 520, 830, 1150, 'czerwony'),
  c('Grecja', 170, 45, 15, 60, 190, 450, 700, 1000, 'czerwony'),
  c('Cypr', 150, 35, 10, 55, 160, 350, 600, 900, 'czerwony'),
  { kind: 'special', name: 'Karta specjalna' },
  c('Łotwa', 80, 20, 5, 25, 75, 160, 280, 500, 'zielony'),
  c('Litwa', 90, 20, 5, 35, 80, 180, 300, 600, 'zielony'),
  c('Estonia', 100, 25, 10, 45, 90, 200, 400, 700, 'zielony'),
  { kind: 'hospital', name: 'Szpital' },
  c('Szwecja', 450, 140, 45, 180, 360, 700, 1400, 2200, 'niebieski'),
  c('Finlandia', 480, 160, 50, 200, 400, 800, 1600, 2400, 'niebieski'),
  { kind: 'chanceBlue', name: 'Szansa niebieska' },
  { kind: 'tax', name: 'Podatek' },
  c('Węgry', 140, 35, 10, 50, 160, 320, 500, 800, 'fioletowy'),
  c('Polska', 130, 35, 10, 45, 150, 300, 450, 700, 'fioletowy'),
  c('Czechy', 150, 45, 10, 50, 160, 340, 550, 850, 'fioletowy'),
  { kind: 'special', name: 'Karta specjalna' },
  { kind: 'lottery', name: 'Loteria' },
  c('Austria', 420, 120, 40, 160, 340, 630, 1200, 2000, 'szary'),
  c('Niemcy', 400, 110, 40, 150, 320, 610, 1100, 1950, 'szary'),
  { kind: 'chanceRed', name: 'Szansa czerwona' },
  c('Luksemburg', 490, 160, 55, 210, 390, 780, 1500, 2400, 'pomarańczowy'),
  c('Belgia', 420, 110, 40, 150, 320, 610, 1100, 1900, 'pomarańczowy'),
  c('Holandia', 440, 130, 55, 170, 340, 650, 1300, 2100, 'pomarańczowy'),
  { kind: 'special', name: 'Karta specjalna' },
  c('Dania', 510, 180, 65, 230, 400, 800, 1700, 2600, 'granatowy'),
  c('Włochy', 440, 130, 45, 160, 300, 600, 1300, 1800, 'granatowy'),
  c('Francja', 460, 150, 50, 190, 340, 680, 1500, 2000, 'granatowy'),
  { kind: 'jail', name: 'Więzienie' },
  { kind: 'special', name: 'Karta specjalna' },
  c('Słowenia', 160, 50, 15, 55, 170, 340, 600, 900, 'ciemnozielony'),
  c('Słowacja', 80, 20, 5, 25, 75, 160, 280, 500, 'ciemnozielony'),
  { kind: 'chanceBlue', name: 'Szansa niebieska' },
  c('Irlandia', 350, 85, 30, 120, 280, 500, 1000, 1600, 'różowy'),
  c('Wielka Brytania', 390, 105, 35, 150, 310, 600, 1300, 1900, 'różowy'),
  { kind: 'special', name: 'Karta specjalna' },
  { kind: 'subsidy', name: 'Dotacja' },
];
export const field = (n: number) => FIELDS[n - 1]!;
export const SPECIAL_PRICE = 250, MAX_SPECIALS = 5, HOSPITAL_FEE = 200, JAIL_FEE = 300;
export type Prop = { owner: string; houses: number; hotel: boolean };
export type Landing = { playerId: string; field: number; bought: boolean; housesAtLanding: number; rentPaid: boolean; specialUsed: boolean; feeDone: boolean };
export type Board = { pos: Record<string, number>; props: Record<number, Prop>; specials: Record<number, string>; landing: Landing | null };
export type BoardOp = 'move' | 'buy' | 'build' | 'hotel' | 'rent' | 'buyout' | 'special' | 'fee' | 'waitOut' | 'free' | 'done';
export const emptyBoard = (): Board => ({ pos: {}, props: {}, specials: {}, landing: null });
export const getBoard = (s: BankState): Board => ({ ...emptyBoard(), ...s.board });
const nameOf = (s: BankState, id: string) => s.players.find(p => p.id === id)?.name ?? '?';

export function hasMonopoly(b: Board, owner: string, color: string) {
  return FIELDS.every((f, i) => f.kind !== 'city' || f.color !== color || b.props[i + 1]?.owner === owner);
}
/** Rent the visitor owes on field n: ×2 for a monopoly or a special house, never both. */
export function rentFor(b: Board, n: number) {
  const f = field(n), p = b.props[n];
  if (f.kind !== 'city' || !p) return 0;
  let rent = f.rent[p.hotel ? 5 : p.houses] ?? 0;
  if (hasMonopoly(b, p.owner, f.color) || b.specials[n] === p.owner) rent *= 2;
  return rent;
}
/** Special houses are lost on cities that became part of their owner's monopoly. */
export function pruneSpecials(b: Board): Board {
  const specials = { ...b.specials };
  for (const k of Object.keys(specials)) {
    const n = Number(k), f = field(n), p = b.props[n];
    if (!p || p.owner !== specials[n] || (f.kind === 'city' && hasMonopoly(b, p.owner, f.color))) delete specials[n];
  }
  return { ...b, specials };
}
/** Buyout = purchase price × (houses + 2); a hotel blocks buyout. */
export const buyoutPrice = (b: Board, n: number) => { const f = field(n); return f.kind === 'city' ? f.price * ((b.props[n]?.houses ?? 0) + 2) : 0; };

/** Put a player on field `to`; passing or landing on START pays the bonus, fixed fields settle automatically. */
export function moveTo(s: BankState, playerId: string, to: number, viaStart: boolean): BankState {
  const b = getBoard(s), from = b.pos[playerId] ?? 1;
  const n = ((to - 1) % 40 + 40) % 40 + 1;
  let next: BankState = { ...s, board: { ...b, pos: { ...b.pos, [playerId]: n }, landing: { playerId, field: n, bought: false, housesAtLanding: b.props[n]?.houses ?? 0, rentPaid: false, specialUsed: false, feeDone: false } } };
  const who = nameOf(s, playerId);
  if (viaStart && (n < from || n === 1) && !(n === 1 && from === 1)) next = withMoney(next, [{ id: playerId, amount: 250 }], `${who} · START`, 'start', 250);
  const f = field(n);
  const auto = f.kind === 'tax' ? -100 : f.kind === 'lottery' ? 100 : f.kind === 'subsidy' ? 150 : 0;
  if (auto) next = withMoney({ ...next, board: { ...next.board!, landing: { ...next.board!.landing!, feeDone: true } } }, [{ id: playerId, amount: auto }], `${who} · ${f.name}`, 'op', auto);
  return next;
}

export function applyBoard(s: BankState, a: Action): BankState {
  const b = getBoard(s);
  if (a.op === 'move') {
    if (!a.playerId || !s.players.some(p => p.id === a.playerId)) throw new Error('Wybierz gracza.');
    return moveTo(s, a.playerId, a.field ?? 1, (a.amount ?? 0) > 0);
  }
  const l = b.landing;
  if (!l) throw new Error('Nikt nie stoi teraz na polu.');
  const n = l.field, f = field(n), p = b.props[n], who = nameOf(s, l.playerId);
  const setLanding = (st: BankState, patch: Partial<Landing>, board: Partial<Board> = {}): BankState => ({ ...st, board: pruneSpecials({ ...getBoard(st), ...board, landing: { ...l, ...patch } }) });
  switch (a.op) {
    case 'done': return { ...s, board: { ...b, landing: null } };
    case 'buy': {
      if (f.kind !== 'city' || p) throw new Error('Tego pola nie można kupić.');
      const st = withMoney(s, [{ id: l.playerId, amount: -f.price }], `${who} kupuje ${f.name}`, 'op', -f.price);
      return setLanding(st, { bought: true }, { props: { ...b.props, [n]: { owner: l.playerId, houses: 0, hotel: false } } });
    }
    case 'build': {
      const count = Math.trunc(a.amount ?? 0);
      if (f.kind !== 'city' || p?.owner !== l.playerId || l.bought || p.hotel) throw new Error('Tu nie można teraz budować.');
      if (count < 1 || p.houses + count > 4) throw new Error('Maksymalnie 4 domki.');
      const cost = f.house * count;
      const st = withMoney(s, [{ id: l.playerId, amount: -cost }], `${who} · ${count} dom. ${f.name}`, 'op', -cost);
      return setLanding(st, { bought: true }, { props: { ...b.props, [n]: { ...p, houses: p.houses + count } } });
    }
    case 'hotel': {
      if (f.kind !== 'city' || p?.owner !== l.playerId || l.bought || p.hotel || l.housesAtLanding < 4) throw new Error('Hotel wymaga 4 domków z poprzedniego wejścia.');
      const st = withMoney(s, [{ id: l.playerId, amount: -f.house }], `${who} · hotel ${f.name}`, 'op', -f.house);
      return setLanding(st, { bought: true }, { props: { ...b.props, [n]: { ...p, hotel: true } } });
    }
    case 'rent': {
      if (!p || p.owner === l.playerId || l.rentPaid) throw new Error('Brak czynszu do zapłaty.');
      const rent = rentFor(b, n);
      const specials = { ...b.specials }; if (specials[n] === p.owner) delete specials[n];
      const st = withMoney(s, [{ id: l.playerId, amount: -rent }, { id: p.owner, amount: rent }], `${who} → ${nameOf(s, p.owner)} · ${f.name}`, 'transfer', rent);
      return setLanding(st, { rentPaid: true }, { specials });
    }
    case 'buyout': {
      if (!p || p.owner === l.playerId || !l.rentPaid || p.hotel) throw new Error('Tej działki nie można odkupić.');
      const price = buyoutPrice(b, n);
      const specials = { ...b.specials }; delete specials[n];
      const st = withMoney(s, [{ id: l.playerId, amount: -price }, { id: p.owner, amount: price }], `${who} odkupuje ${f.name}`, 'transfer', price);
      return setLanding(st, { bought: true }, { specials, props: { ...b.props, [n]: { ...p, owner: l.playerId } } });
    }
    case 'special': {
      const target = a.field ?? 0;
      if (f.kind !== 'special' || l.specialUsed) throw new Error('Kartę specjalną kupisz raz na wejście na jej pole.');
      if (Object.keys(b.specials).length >= MAX_SPECIALS) throw new Error('Wszystkie 5 specjalnych domków jest w użyciu.');
      if (b.props[target]?.owner !== l.playerId || b.specials[target]) throw new Error('Wybierz swoją działkę bez specjalnego domku.');
      const tf = field(target);
      if (tf.kind === 'city' && hasMonopoly(b, l.playerId, tf.color)) throw new Error('Nie można postawić karty specjalnej na państwie z monopolem.');
      const st = withMoney(s, [{ id: l.playerId, amount: -SPECIAL_PRICE }], `${who} · specjalny domek ${field(target).name}`, 'op', -SPECIAL_PRICE);
      return setLanding(st, { specialUsed: true }, { specials: { ...b.specials, [target]: l.playerId } });
    }
    case 'fee': case 'waitOut': case 'free': {
      if ((f.kind !== 'hospital' && f.kind !== 'jail') || l.feeDone) throw new Error('Nic do zapłaty.');
      if (a.op === 'free') return setLanding(s, { feeDone: true });
      if (a.op === 'fee') {
        const fee = f.kind === 'hospital' ? HOSPITAL_FEE : JAIL_FEE;
        const st = withMoney(s, [{ id: l.playerId, amount: -fee }], `${who} · ${f.name}`, 'op', -fee);
        const skip = f.kind === 'hospital' && s.turn ? { turn: { ...s.turn, skip: { ...s.turn.skip, [l.playerId]: 1 } } } : {};
        return setLanding({ ...st, ...skip }, { feeDone: true });
      }
      if (f.kind !== 'jail') throw new Error('Tylko w więzieniu można czekać.');
      return setLanding(s.turn ? { ...s, turn: { ...s.turn, skip: { ...s.turn.skip, [l.playerId]: 2 } } } : s, { feeDone: true });
    }
  }
  throw new Error('Nieznana operacja.');
}

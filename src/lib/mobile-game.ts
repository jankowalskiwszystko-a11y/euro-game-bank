import { FIELDS, field } from './board';
import { PAWN_COLORS } from './bank-model';

/** Digital "Mobilna gra": pure rules, no React. Fields 1..40 follow the physical board. */
export type MPlayer = { id: string; name: string; color: string; money: number; pos: number; skip: number; out: boolean; bot?: boolean };
export type MProp = { owner: string; level: number }; // level 0-4 houses, 5 = hotel
export type MPhase = 'roll' | 'decide' | 'over';
export type MGame = { players: MPlayer[]; props: Record<number, MProp>; current: number; phase: MPhase; dice: [number, number]; log: string[]; winner: string | null; extraTurn?: boolean; doubles?: number };
export const START_MONEY = 3000, START_PAY = 250;

export const BOT_NAMES = ['Bot Aleks', 'Bot Zosia', 'Bot Wiktor', 'Bot Ola', 'Bot Max'];
export function newGame(names: string[], bots = 0): MGame {
  const all = [...names.map(name => ({ name, bot: false })), ...BOT_NAMES.slice(0, bots).map(name => ({ name, bot: true }))].slice(0, 6);
  return { players: all.map(({ name, bot }, i) => ({ id: `p${i}`, name, color: PAWN_COLORS[i % PAWN_COLORS.length]!, money: START_MONEY, pos: 1, skip: 0, out: false, ...(bot ? { bot: true } : {}) })), props: {}, current: 0, phase: 'roll', dice: [1, 1], log: ['Gra rozpoczęta!'], winner: null };
}
const cur = (g: MGame) => g.players[g.current]!;

const CARD_EVENTS = [
  { title: 'Premia za dobrą inwestycję', amount: 200, note: 'Bank wypłaca dywidendę.' },
  { title: 'Awaria samochodu', amount: -150, note: 'Płacisz za naprawę.' },
  { title: 'Zwrot podatku', amount: 100, note: 'Urząd oddaje nadpłatę.' },
  { title: 'Niezapłacony rachunek', amount: -100, note: 'Ureguluj zaległość.' },
  { title: 'Wygrana w konkursie', amount: 250, note: 'Szczęście dziś dopisuje!' },
  { title: 'Mandat', amount: -200, note: 'Następnym razem patrz na znaki.' },
  { title: 'Prezent od rodziny', amount: 150, note: 'Miła niespodzianka.' },
  { title: 'Naprawa dachu', amount: -50, note: 'Koszt drobnego remontu.' },
] as const;
const say = (g: MGame, t: string) => ({ ...g, log: [t, ...g.log].slice(0, 30) });
const pay = (g: MGame, id: string, amount: number): MGame => ({ ...g, players: g.players.map(p => p.id === id ? { ...p, money: p.money + amount } : p) });
export function rentOf(g: MGame, n: number) {
  const f = field(n), p = g.props[n];
  if (f.kind !== 'city' || !p) return 0;
  const mono = FIELDS.every((x, i) => x.kind !== 'city' || x.color !== f.color || g.props[i + 1]?.owner === p.owner);
  return (f.rent[p.level] ?? 0) * (mono ? 2 : 1);
}
function checkOut(g: MGame): MGame {
  let next = g;
  for (const p of g.players) if (!p.out && p.money < 0) {
    const props = { ...next.props };
    for (const k of Object.keys(props)) if (props[Number(k)]!.owner === p.id) delete props[Number(k)];
    next = say({ ...next, props, players: next.players.map(x => x.id === p.id ? { ...x, out: true } : x) }, `💥 ${p.name} bankrutuje!`);
  }
  const alive = next.players.filter(p => !p.out);
  return alive.length === 1 && next.players.length > 1 ? { ...next, phase: 'over', winner: alive[0]!.id } : next;
}
/** Roll (dice injectable for tests): move, START bonus, settle the field. */
export function roll(g: MGame, d: [number, number] = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)], random: () => number = Math.random): MGame {
  if (g.phase !== 'roll') return g;
  const p = cur(g);
  if (p.skip > 0) return endTurn(say({ ...g, extraTurn: false, doubles: 0, players: g.players.map(x => x.id === p.id ? { ...x, skip: x.skip - 1 } : x) }, p.name + ' czeka w więzieniu'));

  const isDouble = d[0] === d[1];
  const doubles = isDouble ? (g.doubles ?? 0) + 1 : 0;
  if (doubles >= 3) {
    const jail = FIELDS.findIndex(x => x.kind === 'jail') + 1;
    return say({ ...g, dice: d, phase: 'roll', extraTurn: false, doubles: 0, players: g.players.map(x => x.id === p.id ? { ...x, pos: jail, skip: 1 } : x) }, '🚔 ' + p.name + ': trzecia dubletka z rzędu — prosto do więzienia!');
  }

  const to = ((p.pos - 1 + d[0] + d[1]) % 40) + 1;
  let n: MGame = { ...g, dice: d, phase: 'decide', extraTurn: isDouble, doubles, players: g.players.map(x => x.id === p.id ? { ...x, pos: to } : x) };
  if (to < p.pos) n = say(pay(n, p.id, START_PAY), p.name + ' mija START +' + START_PAY + ' €');
  const f = field(to);
  const fee: Partial<Record<string, number>> = { tax: -100, lottery: 100, subsidy: 150, hospital: -200 };
  const amt = fee[f.kind];
  if (amt) n = say(pay(n, p.id, amt), p.name + ': ' + f.name + ' ' + (amt > 0 ? '+' : '') + amt + ' €');
  if (f.kind === 'jail') n = say({ ...n, extraTurn: false, doubles: 0, players: n.players.map(x => x.id === p.id ? { ...x, skip: 1 } : x) }, p.name + ' trafia do więzienia');
  if (f.kind === 'chanceRed' || f.kind === 'chanceBlue' || f.kind === 'special') {
    const card = CARD_EVENTS[Math.min(CARD_EVENTS.length - 1, Math.floor(random() * CARD_EVENTS.length))]!;
    n = say(pay(n, p.id, card.amount), '🃏 ' + p.name + ': ' + card.title + ' ' + (card.amount > 0 ? '+' : '') + card.amount + ' € — ' + card.note);
  }
  const pr = n.props[to];
  if (pr && pr.owner !== p.id) { const r = rentOf(n, to), o = n.players.find(x => x.id === pr.owner)!; n = say(pay(pay(n, p.id, -r), o.id, r), p.name + ' płaci ' + o.name + ' ' + r + ' €'); }
  return checkOut(n);
}
export function canBuy(g: MGame) { const p = cur(g), f = field(p.pos); return g.phase === 'decide' && f.kind === 'city' && !g.props[p.pos] && p.money >= f.price; }
export function canBuild(g: MGame) { const p = cur(g), f = field(p.pos), pr = g.props[p.pos]; return g.phase === 'decide' && f.kind === 'city' && pr?.owner === p.id && pr.level < 5 && p.money >= f.house; }
export function buy(g: MGame): MGame { if (!canBuy(g)) return g; const p = cur(g), f = field(p.pos); if (f.kind !== 'city') return g; return say({ ...pay(g, p.id, -f.price), props: { ...g.props, [p.pos]: { owner: p.id, level: 0 } } }, `${p.name} kupuje ${f.name}`); }
export function build(g: MGame): MGame { if (!canBuild(g)) return g; const p = cur(g), f = field(p.pos); if (f.kind !== 'city') return g; const lv = g.props[p.pos]!.level + 1; return say({ ...pay(g, p.id, -f.house), props: { ...g.props, [p.pos]: { owner: p.id, level: lv } } }, `${p.name} stawia ${lv === 5 ? 'hotel' : 'domek'} w ${f.name}`); }
export function endTurn(g: MGame): MGame {
  if (g.phase === 'over') return g;
  if (g.extraTurn) return { ...g, phase: 'roll', extraTurn: false };
  let i = g.current;
  do i = (i + 1) % g.players.length; while (g.players[i]!.out);
  return { ...g, current: i, phase: 'roll' };
}

/** Bot cash reserves: buy only keeping BOT_BUY_RESERVE, build only keeping BOT_BUILD_RESERVE. */
export const BOT_BUY_RESERVE = 300, BOT_BUILD_RESERVE = 500;
export const isBotTurn = (g: MGame) => g.phase !== 'over' && !!g.players[g.current]?.bot;
/** One bot decision on its turn: roll, then buy/build if affordable with reserve, then pass. */
export function botStep(g: MGame): MGame {
  if (!isBotTurn(g)) return g;
  if (g.phase === 'roll') return roll(g);
  const p = cur(g), f = field(p.pos);
  if (f.kind === 'city' && canBuy(g) && p.money - f.price >= BOT_BUY_RESERVE) return buy(g);
  if (f.kind === 'city' && canBuild(g) && p.money - f.house >= BOT_BUILD_RESERVE) return build(g);
  return endTurn(g);
}

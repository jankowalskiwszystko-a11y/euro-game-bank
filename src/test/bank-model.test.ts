import { describe, expect, it } from 'vitest';
import { applyAction, emptyBank, requireHost, type BankState } from '@/lib/bank-model';
import { playerView } from '@/hooks/use-bank-room';
const state = (): BankState => ({ players: [{ id: 'a', name: 'Anna', balance: 0 }, { id: 'b', name: 'Bartek', balance: 0 }], history: [] });
describe('Bank game rules', () => {
  it('starts with no players', () => { expect(emptyBank().players).toEqual([]); });
  it('adds exactly 250 euros for START', () => { expect(applyAction(state(), { type: 'start', playerId: 'a' }).players[0]?.balance).toBe(250); });
  it('borrowing lowers balance', () => { expect(applyAction(state(), { type: 'op', playerId: 'a', amount: -100 }).players[0]?.balance).toBe(-100); });
  it('repayment raises balance', () => { expect(applyAction(state(), { type: 'op', playerId: 'a', amount: 100 }).players[0]?.balance).toBe(100); });
  it('transfer deducts sender and credits recipient', () => { expect(applyAction(state(), { type: 'transfer', playerId: 'a', targetId: 'b', amount: 100 }).players.map(p => p.balance)).toEqual([-100, 100]); });
  it('players cannot alter bank state', () => { expect(() => requireHost('player')).toThrow(); expect(() => requireHost('host')).not.toThrow(); });
  it('players see only own balance and operations', () => {
    const s = applyAction(state(), { type: 'start', playerId: 'a' });
    expect(playerView(s, 'b')).toMatchObject({ players: [{ id: 'b', name: 'Bartek', balance: 0 }], history: [] });
  });
  it('undo reverses both sides of transfer', () => {
    const s = applyAction(state(), { type: 'transfer', playerId: 'a', targetId: 'b', amount: 100 });
    expect(applyAction(s, { type: 'undo', entryId: s.history[0]?.id ?? '' }).players.map(p => p.balance)).toEqual([0, 0]);
  });
});import { canPlayerAct, canHostRoll } from '@/lib/bank-model';
describe('Game modes', () => {
  const withMode = (mode: 'central' | 'kiosk' | 'free', dice = true): BankState => ({ ...state(), settings: { mode, dice, leaderId: 'a', startBalance: 0, bankruptAt: null } });
  it('central: phones cannot act or roll', () => { expect(canPlayerAct(withMode('central'), 'a', { type: 'roll' })).toBe(false); expect(canPlayerAct(withMode('central'), 'a', { type: 'op', playerId: 'a', amount: 5 })).toBe(false); });
  it('kiosk: leader can do bank ops and roll, others not', () => { expect(canPlayerAct(withMode('kiosk'), 'a', { type: 'op', playerId: 'b', amount: 5 })).toBe(true); expect(canPlayerAct(withMode('kiosk'), 'b', { type: 'roll' })).toBe(false); expect(canPlayerAct(withMode('kiosk'), 'a', { type: 'roll' })).toBe(true); });
  it('free: players transfer only from own account', () => { expect(canPlayerAct(withMode('free'), 'b', { type: 'transfer', playerId: 'b', targetId: 'a', amount: 5 })).toBe(true); expect(canPlayerAct(withMode('free'), 'b', { type: 'transfer', playerId: 'a', targetId: 'b', amount: 5 })).toBe(false); });
  it('free: players may borrow/repay only on own account', () => { expect(canPlayerAct(withMode('free'), 'b', { type: 'op', playerId: 'b', amount: -5 })).toBe(true); expect(canPlayerAct(withMode('free'), 'b', { type: 'op', playerId: 'a', amount: 5 })).toBe(false); });
  it('dice off blocks everyone; free mode tablet cannot roll', () => { expect(canPlayerAct(withMode('free', false), 'b', { type: 'roll' })).toBe(false); expect(canHostRoll(withMode('free'))).toBe(false); expect(canHostRoll(withMode('kiosk'))).toBe(true); });
  it('roll gives two dice 1-6', () => { const r = applyAction(state(), { type: 'roll' }).roll!; expect([r.a, r.b].every(n => n >= 1 && n <= 6)).toBe(true); });
});

import { advance, applyRoll, defaultSettings, isBankrupt } from '@/lib/bank-model';
describe('turns', () => {
  const s = { players: [{ id: 'a', name: 'A', balance: 0 }, { id: 'b', name: 'B', balance: 0 }, { id: 'c', name: 'C', balance: 0 }], history: [] };
  const t = { phase: 'play' as const, order: ['a', 'b', 'c'], current: 0, setup: {}, skip: {}, note: '' };
  it('higher setup roll starts first', () => { let x = applyRoll(s, { ...t, phase: 'setup' }, 'a', 5); x = applyRoll(s, x, 'b', 11); x = applyRoll(s, x, 'c', 7); expect(x.order).toEqual(['b', 'c', 'a']); expect(x.current).toBe(0); });
  it('12 gives the same player another roll', () => { expect(applyRoll(s, t, 'a', 12).current).toBe(0); expect(applyRoll(s, t, 'a', 7).current).toBe(1); });
  it('paused player is skipped and pause decreases', () => { const x = advance(s, { ...t, skip: { b: 2 } }); expect(x.current).toBe(2); expect(x.skip['b']).toBe(1); });
  it('new player gets start balance; bankrupt at threshold', () => { const st = applyAction({ ...emptyBank(), settings: { ...defaultSettings(), startBalance: 3000 } }, { type: 'add', name: 'X' }); expect(st.players[0]!.balance).toBe(3000); expect(isBankrupt({ ...defaultSettings(), bankruptAt: -10000 }, { id: 'x', name: 'x', balance: -10000 })).toBe(true); });
});

import { applyAction as act2, winner as win2, emptyBank as eb2 } from '@/lib/bank-model';
describe('bankructwo', () => {
  const three = () => ['A', 'B', 'C'].reduce((s, n) => act2(s, { type: 'add', name: n }), eb2());
  it('przy 3 graczach jeden bankrut nie kończy gry', () => {
    const st = three(); const s2 = act2(st, { type: 'bankrupt', playerId: st.players[0]!.id });
    expect(win2(s2)).toBeNull();
  });
  it('gdy zostaje jeden gracz, jest koniec gry; przywrócenie go cofa', () => {
    let s = three();
    s = act2(s, { type: 'bankrupt', playerId: s.players[0]!.id });
    s = act2(s, { type: 'bankrupt', playerId: s.players[1]!.id });
    expect(win2(s)?.name).toBe('C');
    s = act2(s, { type: 'revive', playerId: s.players[1]!.id });
    expect(win2(s)).toBeNull();
  });
  it('przekroczenie progu bankructwa oznacza gracza jako bankruta', () => {
    let s = act2(three(), { type: 'settings', settings: { bankruptAt: -500 } });
    s = act2(s, { type: 'op', playerId: s.players[0]!.id, amount: -500 });
    expect(s.players[0]!.out).toBe(true);
  });
});

describe('pawn colours', () => {
  it('new players get distinct colours; a phone may only recolour itself', async () => {
    const { applyAction, emptyBank, canPlayerAct, PAWN_COLORS } = await import('@/lib/bank-model');
    let s = applyAction(applyAction(emptyBank(), { type: 'add', name: 'A' }), { type: 'add', name: 'B' });
    expect(s.players[0]!.color).not.toBe(s.players[1]!.color);
    const [a, b] = s.players;
    expect(canPlayerAct(s, a!.id, { type: 'color', playerId: a!.id, name: PAWN_COLORS[5] })).toBe(true);
    expect(canPlayerAct(s, a!.id, { type: 'color', playerId: b!.id, name: PAWN_COLORS[5] })).toBe(false);
    s = applyAction(s, { type: 'color', playerId: a!.id, name: PAWN_COLORS[5] });
    expect(s.players[0]!.color).toBe(PAWN_COLORS[5]);
  });
});

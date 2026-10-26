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
    expect(playerView(s, 'b')).toEqual({ players: [{ id: 'b', name: 'Bartek', balance: 0 }], history: [] });
  });
  it('undo reverses both sides of transfer', () => {
    const s = applyAction(state(), { type: 'transfer', playerId: 'a', targetId: 'b', amount: 100 });
    expect(applyAction(s, { type: 'undo', entryId: s.history[0]?.id ?? '' }).players.map(p => p.balance)).toEqual([0, 0]);
  });
});
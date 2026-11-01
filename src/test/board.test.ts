import { describe, it, expect } from 'vitest';
import { applyAction, type BankState } from '@/lib/bank-model';
import { getBoard, FIELDS, field, rentFor } from '@/lib/board';
const base = (): BankState => ({ players: [{ id: 'a', name: 'A', balance: 0 }, { id: 'b', name: 'B', balance: 0 }], history: [], settings: { mode: 'free', dice: true, leaderId: null, startBalance: 0, bankruptAt: null, fields: true } });
const go = (s: BankState, ...acts: any[]) => acts.reduce((st, a) => applyAction(st, { type: 'board', ...a }), s);
const bal = (s: BankState, id: string) => s.players.find(p => p.id === id)!.balance;
describe('liczenie pól', () => {
  it('odkup pustej działki kosztuje podwójną cenę', () => {
    let s = go(base(), { op: 'move', playerId: 'a', field: 2 }, { op: 'buy' }, { op: 'move', playerId: 'b', field: 2 }, { op: 'rent' }, { op: 'buyout' });
    expect(bal(s, 'b')).toBe(-25 - 400);
  });
  it('kupno, budowa dopiero przy kolejnym wejściu, czynsz i odkup x=y*(n+2)', () => {
    let s = go(base(), { op: 'move', playerId: 'a', field: 2 }, { op: 'buy' });
    expect(bal(s, 'a')).toBe(-200);
    expect(() => go(s, { op: 'build', amount: 1 })).toThrow();
    s = go(s, { op: 'move', playerId: 'a', field: 2 }, { op: 'build', amount: 2 });
    expect(bal(s, 'a')).toBe(-320);
    s = go(s, { op: 'move', playerId: 'b', field: 2 }, { op: 'rent' });
    expect(bal(s, 'b')).toBe(-225);
    s = go(s, { op: 'buyout' });
    expect(bal(s, 'b')).toBe(-225 - 800);
    expect(getBoard(s).props[2]!.owner).toBe('b');
  });
  it('monopol podwaja czynsz; hotel blokuje odkup', () => {
    let s = go(base(), { op: 'move', playerId: 'a', field: 2 }, { op: 'buy' }, { op: 'move', playerId: 'a', field: 3 }, { op: 'buy' });
    s = go(s, { op: 'move', playerId: 'b', field: 3 }, { op: 'rent' });
    expect(bal(s, 'b')).toBe(-40);
  });
  it('przejście przez START daje 250 €', () => {
    let s = go(base(), { op: 'move', playerId: 'a', field: 39 });
    s = go(s, { op: 'move', playerId: 'a', field: 3, amount: 1 });
    expect(bal(s, 'a')).toBe(250);
  });
  it('karta specjalna przepada po zrobieniu monopolu i nie daje ×4', () => {
    const sp = FIELDS.findIndex(f => f.kind === 'special') + 1;
    let s = go(base(), { op: 'move', playerId: 'a', field: 2 }, { op: 'buy' }, { op: 'move', playerId: 'a', field: sp }, { op: 'special', field: 2 });
    expect(getBoard(s).specials[2]).toBe('a');
    s = go(s, { op: 'move', playerId: 'a', field: 3 }, { op: 'buy' });
    expect(getBoard(s).specials[2]).toBeUndefined();
    expect(rentFor(getBoard(s), 2)).toBe(2 * (field(2) as any).rent[0]);
  });
  it('nie można postawić karty specjalnej na monopolu', () => {
    const sp = FIELDS.findIndex(f => f.kind === 'special') + 1;
    const s = go(base(), { op: 'move', playerId: 'a', field: 2 }, { op: 'buy' }, { op: 'move', playerId: 'a', field: 3 }, { op: 'buy' }, { op: 'move', playerId: 'a', field: sp });
    expect(() => go(s, { op: 'special', field: 2 })).toThrow();
  });
});

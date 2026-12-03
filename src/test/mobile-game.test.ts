import { describe, it, expect } from 'vitest';
import { newGame, roll, buy, endTurn, START_PAY } from '@/lib/mobile-game';
describe('mobilna gra', () => {
  it('przejście przez START daje 250 €', () => {
    let g = newGame(['A', 'B']); g = { ...g, players: g.players.map(p => p.id === 'p0' ? { ...p, pos: 38 } : p) };
    g = roll(g, [2, 2]); // 38 -> 2
    expect(g.players[0]!.money).toBe(3000 + START_PAY);
  });
  it('kupno miasta i czynsz dla właściciela', () => {
    let g = roll(newGame(['A', 'B']), [0, 1]); // pole 2 Hiszpania
    g = endTurn(buy(g));
    expect(g.players[0]!.money).toBe(2800);
    g = roll(g, [0, 1]);
    expect(g.players[1]!.money).toBe(2975); expect(g.players[0]!.money).toBe(2825);
  });
});

import { describe, it, expect } from 'vitest';
import { newGame, roll, buy, endTurn, START_PAY, botStep, isBotTurn } from '@/lib/mobile-game';
import { FIELDS } from '@/lib/board';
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
  it('bot kupuje miasto, gdy zostaje mu rezerwa, i oddaje turę', () => {
    let g = newGame([], 2); g = roll(g, [0, 1]);
    expect(isBotTurn(g)).toBe(true);
    g = botStep(g); expect(g.props[2]?.owner).toBe('p0');
    for (let i = 0; i < 8 && g.current === 0; i++) g = botStep(g);
    expect(g.current).toBe(1); expect(g.players[0]!.money).toBeGreaterThanOrEqual(500);
  });
  it('bot nie kupuje, gdy zeszłby poniżej 300 €', () => {
    let g = newGame([], 2); g = { ...g, players: g.players.map(p => p.id === 'p0' ? { ...p, money: 400 } : p) };
    g = botStep(roll(g, [0, 1]));
    expect(g.props[2]).toBeUndefined(); expect(g.current).toBe(1);
  });
  it('gra z człowiekiem: tura człowieka nie jest botem', () => {
    expect(isBotTurn(newGame(['Ja'], 1))).toBe(false);
  });
});


describe('dodatkowe zasady rozgrywki', () => {
  it('dublet daje dodatkowy rzut temu samemu graczowi', () => {
    const g = roll(newGame(['A', 'B']), [2, 2]);
    expect(g.extraTurn).toBe(true);
    const next = endTurn(g);
    expect(next.current).toBe(0);
    expect(next.phase).toBe('roll');
  });
  it('trzeci dublet z rzędu wysyła do więzienia i kończy serię', () => {
    const start = { ...newGame(['A', 'B']), doubles: 2 };
    const g = roll(start, [3, 3]);
    expect(g.players[0]!.pos).toBe(FIELDS.findIndex(x => x.kind === 'jail') + 1);
    expect(g.players[0]!.skip).toBe(1);
    expect(g.doubles).toBe(0);
    expect(g.extraTurn).toBe(false);
  });
  it('karta zdarzenia jest rozliczana i opisana w dzienniku', () => {
    const start = newGame(['A', 'B']);
    const onCard = { ...start, players: start.players.map(p => p.id === 'p0' ? { ...p, pos: 2 } : p) };
    const g = roll(onCard, [1, 1], () => 0);
    expect(g.players[0]!.money).toBe(3200);
    expect(g.log[0]).toContain('Premia za dobrą inwestycję');
  });
});

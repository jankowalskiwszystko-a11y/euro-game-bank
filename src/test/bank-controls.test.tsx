import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useBankRoom } from '@/hooks/use-bank-room';
import { useBankRoomV2 } from '@/hooks/use-bank-room-v2';
import { useBankRoomDb } from '@/hooks/use-bank-room-db';
import { Route } from '@/routes/index';
import { applyAction, type Action, type BankState } from '@/lib/bank-model';

vi.mock('@/hooks/use-bank-room', () => ({ useBankRoom: vi.fn() }));
vi.mock('@/hooks/use-bank-room-v2', () => ({ useBankRoomV2: vi.fn() }));
vi.mock('@/hooks/use-bank-room-db', () => ({ useBankRoomDb: vi.fn() }));

const initial = (): BankState => ({
  players: [{ id: 'a', name: 'Anna', balance: 0 }, { id: 'b', name: 'Bartek', balance: 0 }],
  history: [], settings: { mode: 'free', dice: false, leaderId: null, startBalance: 0, bankruptAt: null },
});
let state: BankState;
let change: ReturnType<typeof vi.fn<(action: Action) => boolean>>;

function open(role: 'host' | 'player' = 'player') {
  const room = {
    view: { code: 'test', role, playerId: role === 'player' ? 'a' : null, state, version: 0, settings: { mode: role === 'host' ? 'central' : 'free', dice: false, leaderId: null, startBalance: 0, bankruptAt: null }, roll: null },
    status: 'online', error: '', connections: [], savedHost: false, pending: null, started: true, role,
    change, host: vi.fn(), join: vi.fn(), choose: vi.fn(), switchPlayer: vi.fn(), reconnect: vi.fn(), leave: vi.fn(),
  };
  vi.mocked(useBankRoom).mockReturnValue(room as ReturnType<typeof useBankRoom>);
  vi.mocked(useBankRoomV2).mockReturnValue(room as ReturnType<typeof useBankRoomV2>);
  vi.mocked(useBankRoomDb).mockReturnValue(room as unknown as ReturnType<typeof useBankRoomDb>);
  const Component = Route.options.component;
  if (!Component) throw new Error('Bank page is missing');
  render(<Component />);
}

beforeEach(() => {
  state = initial();
  change = vi.fn((action: Action) => { state = applyAction(state, action); return true; });
});
afterEach(cleanup);

describe('Player banking in Każdy mode', () => {
  it('borrows 100 euros from the selected player account', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: '1' })); fireEvent.click(screen.getByRole('button', { name: '0' })); fireEvent.click(screen.getByRole('button', { name: '0' }));
    fireEvent.click(screen.getByRole('button', { name: '− Wydaję' }));
    expect(change).toHaveBeenCalledWith({ type: 'op', playerId: 'a', amount: -100 });
    expect(state.players.map(p => p.balance)).toEqual([-100, 0]);
  });
  it('repays 100 euros to the selected player account', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: '1' })); fireEvent.click(screen.getByRole('button', { name: '0' })); fireEvent.click(screen.getByRole('button', { name: '0' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Zarabiam' }));
    expect(change).toHaveBeenCalledWith({ type: 'op', playerId: 'a', amount: 100 });
    expect(state.players.map(p => p.balance)).toEqual([100, 0]);
  });
});

describe('Transfer recipient selection', () => {
  for (const role of ['host', 'player'] as const) {
    it(`${role}: clicking recipient again prevents transfer until selected again`, () => {
      open(role);
      fireEvent.click(screen.getByRole('button', { name: '💸 Przelew' }));
      if (role === 'host') fireEvent.click(screen.getByRole('button', { name: 'Anna' }));
      fireEvent.click(screen.getByRole('button', { name: '1' })); fireEvent.click(screen.getByRole('button', { name: '0' })); fireEvent.click(screen.getByRole('button', { name: '0' }));
      const recipient = screen.getByRole('button', { name: 'Bartek' });
      fireEvent.click(recipient);
      const submit = screen.getByRole('button', { name: 'Przelej 100 €' });
      expect(submit).toBeEnabled();
      fireEvent.click(recipient);
      expect(submit).toBeDisabled();
      fireEvent.click(submit);
      expect(change).not.toHaveBeenCalled();
      fireEvent.click(recipient);
      fireEvent.click(submit);
      expect(state.players.map(p => p.balance)).toEqual([-100, 100]);
    });
  }
});
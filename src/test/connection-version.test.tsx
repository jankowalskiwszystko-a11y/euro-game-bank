import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useBankRoom } from '@/hooks/use-bank-room';
import { useBankRoomV2 } from '@/hooks/use-bank-room-v2';
import { useBankRoomDb } from '@/hooks/use-bank-room-db';
import { Route } from '@/routes/index';

// The lobby links to the mobile game; a plain anchor stands in for the router link here.
vi.mock('@tanstack/react-router', async (original) => ({ ...(await original<typeof import('@tanstack/react-router')>()), Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a> }));
vi.mock('@/hooks/use-bank-room', () => ({ useBankRoom: vi.fn() }));
vi.mock('@/hooks/use-bank-room-v2', () => ({ useBankRoomV2: vi.fn() }));
vi.mock('@/hooks/use-bank-room-db', () => ({ useBankRoomDb: vi.fn() }));

const lobby = () => ({ view: null, status: 'idle' as const, error: '', connections: [], savedHost: false, pending: null, started: false, role: undefined,
  change: vi.fn(), host: vi.fn(), join: vi.fn(), choose: vi.fn(), switchPlayer: vi.fn(), reconnect: vi.fn(), leave: vi.fn() });
let v1: ReturnType<typeof lobby>; let v2: ReturnType<typeof lobby>; let v3: ReturnType<typeof lobby>;
function open() {
  vi.mocked(useBankRoom).mockReturnValue(v1 as unknown as ReturnType<typeof useBankRoom>);
  vi.mocked(useBankRoomV2).mockReturnValue(v2 as unknown as ReturnType<typeof useBankRoomV2>);
  vi.mocked(useBankRoomDb).mockReturnValue(v3 as unknown as ReturnType<typeof useBankRoomDb>);
  const Component = Route.options.component;
  if (!Component) throw new Error('Bank page is missing');
  render(<Component />);
}
beforeEach(() => { localStorage.clear(); v1 = lobby(); v2 = lobby(); v3 = lobby(); });
afterEach(cleanup);

describe('Connection version choice on entry', () => {
  it('uses the database connection by default', () => {
    open();
    fireEvent.click(screen.getByText('Jestem hostem'));
    expect(v3.host).toHaveBeenCalledTimes(1);
    expect(v2.host).not.toHaveBeenCalled();
    expect(v1.host).not.toHaveBeenCalled();
  });
  it('uses the old connection after picking "Wersja stara" and remembers it', () => {
    open();
    fireEvent.click(screen.getByRole('radio', { name: /Wersja stara/ }));
    fireEvent.click(screen.getByText('Jestem graczem'));
    expect(v1.join).toHaveBeenCalledTimes(1);
    expect(v2.join).not.toHaveBeenCalled();
    expect(v3.join).not.toHaveBeenCalled();
    expect(localStorage.getItem('bank-connection-version')).toBe('v1');
  });
});

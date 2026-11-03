/** Physical board: 10 fields on each long edge, 8 on each short edge. */
export const BOARD_WIDTH = 11;
export const BOARD_DEPTH = 13;
export const CORNER_SIZE = 1.5;
export const HALF_X = BOARD_WIDTH / 2;
export const HALF_Z = BOARD_DEPTH / 2;

export function tileOf(n: number) {
  if (!Number.isInteger(n) || n < 1 || n > 40) throw new Error('Nieprawidłowy numer pola.');
  const side = n <= 11 ? 0 : n <= 20 ? 1 : n <= 31 ? 2 : 3;
  const first = [1, 12, 21, 32][side] ?? 1;
  const k = n - first, corner = k === 0;
  const ex = HALF_X - CORNER_SIZE / 2, ez = HALF_Z - CORNER_SIZE / 2;
  const along = (side % 2 === 0 ? HALF_Z : HALF_X) - CORNER_SIZE - (k - 0.5);
  const x = side === 0 ? -ex : side === 1 ? (corner ? -ex : -along) : side === 2 ? ex : (corner ? ex : along);
  const z = side === 0 ? (corner ? ez : along) : side === 1 ? -ez : side === 2 ? (corner ? -ez : -along) : ez;
  return { x, z, side, corner, w: corner ? CORNER_SIZE : 1, d: CORNER_SIZE, rotation: [Math.PI / 2, Math.PI, -Math.PI / 2, 0][side] ?? 0 };
}

export function innerSpot(n: number, slot: number, count: number): [number, number] {
  const t = tileOf(n), along = (slot - (count - 1) / 2) * 0.22;
  const ix = HALF_X - CORNER_SIZE + 0.22, iz = HALF_Z - CORNER_SIZE + 0.22;
  return t.side === 0 ? [-ix, t.z + along] : t.side === 1 ? [t.x - along, -iz] : t.side === 2 ? [ix, t.z - along] : [t.x + along, iz];
}
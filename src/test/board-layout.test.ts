import { describe, expect, it } from 'vitest';
import { FIELDS, field } from '@/lib/board';
import { tileOf, HALF_X, HALF_Z } from '@/lib/board-layout';

describe('układ fizycznej planszy', () => {
  it('więzienie, pole 32, zajmuje dokładnie prawy dolny narożnik', () => {
    expect(field(32).kind).toBe('jail');
    expect(tileOf(32)).toMatchObject({ corner: true, x: HALF_X - 0.75, z: HALF_Z - 0.75 });
  });
  it('pozostałe narożniki odpowiadają STARTOWI, szpitalowi i loterii ze zdjęcia', () => {
    expect(FIELDS.flatMap((f, i) => tileOf(i + 1).corner ? [[i + 1, f.kind]] : [])).toEqual([[1, 'start'], [12, 'hospital'], [21, 'lottery'], [32, 'jail']]);
  });
  it('wszystkie 40 pól tworzą zamknięty obwód bez luk ani nakładania', () => {
    for (let n = 1; n <= 40; n++) {
      const a = tileOf(n), b = tileOf(n === 40 ? 1 : n + 1);
      const distance = Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
      expect(distance).toBeCloseTo(a.corner || b.corner ? 1.25 : 1);
    }
  });
});
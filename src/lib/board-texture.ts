import * as THREE from 'three';
import { FIELDS } from './board';
import { BOARD_WIDTH, BOARD_DEPTH, HALF_X, HALF_Z, tileOf } from './board-layout';

export const FIELD_ICONS: Record<string, string> = { start: '🏁', chanceRed: '❓', chanceBlue: '❔', special: '⭐', hospital: '🏥', tax: '💶', lottery: '🎟️', jail: '🚔', subsidy: '💰' };

/** Fit complete words in both dimensions, including long unbroken country names. */
function label(g: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, height: number, preferred: number) {
  let lines: string[] = [], size = preferred;
  for (; size >= 8; size--) {
    g.font = `800 ${size}px system-ui, sans-serif`;
    lines = [];
    let line = '';
    for (const word of text.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && g.measureText(next).width > width) { lines.push(line); line = word; }
      else line = next;
    }
    lines.push(line);
    if (lines.every(l => g.measureText(l).width <= width) && lines.length * size * 1.2 <= height) break;
  }
  lines.forEach((line, i) => g.fillText(line, x, y + (i - (lines.length - 1) / 2) * size * 1.2));
}

export function boardCanvas() {
  const scale = 256, c = document.createElement('canvas');
  c.width = BOARD_WIDTH * scale; c.height = BOARD_DEPTH * scale;
  const g = c.getContext('2d');
  if (!g) throw new Error('Nie można narysować planszy.');
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string) => styles.getPropertyValue(`--${name}`).trim();
  const ink = token('board-ink'), gold = token('gold');
  const grad = g.createRadialGradient(c.width / 2, c.height / 2, 100, c.width / 2, c.height / 2, c.height * 0.6);
  grad.addColorStop(0, token('eu-mid')); grad.addColorStop(1, token('eu-deep'));
  g.fillStyle = grad; g.fillRect(0, 0, c.width, c.height);
  g.save(); g.translate(c.width / 2, c.height / 2);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, x = Math.cos(a) * 430, y = Math.sin(a) * 430;
    g.beginPath();
    for (let j = 0; j < 10; j++) { const angle = -Math.PI / 2 + j * Math.PI / 5, r = j % 2 ? 22 : 48; g.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r); }
    g.closePath(); g.fillStyle = gold; g.fill();
  }
  g.fillStyle = gold; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 145px Georgia, serif'; g.fillText('BIZNES', 0, -70);
  g.font = '700 84px Georgia, serif'; g.fillText('po Europejsku', 0, 60);
  g.restore();
  FIELDS.forEach((f, i) => {
    const t = tileOf(i + 1), w = t.w * scale, d = t.d * scale;
    g.save(); g.translate((t.x + HALF_X) * scale, (t.z + HALF_Z) * scale); g.rotate(t.rotation);
    g.fillStyle = token(f.kind === 'chanceRed' ? 'board-chance-red' : f.kind === 'chanceBlue' ? 'board-chance-blue' : f.kind === 'special' ? 'board-special' : 'board-paper');
    g.fillRect(-w / 2, -d / 2, w, d);
    g.strokeStyle = ink; g.lineWidth = 4; g.strokeRect(-w / 2 + 2, -d / 2 + 2, w - 4, d - 4);
    // Clip defensively; labels are fitted first, never truncated as the fitting strategy.
    g.beginPath(); g.rect(-w / 2 + 12, -d / 2 + 12, w - 24, d - 24); g.clip();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (f.kind === 'city') {
      g.fillStyle = token(`board-group-${f.color}`); g.fillRect(-w / 2, -d / 2, w, d * 0.24);
      g.fillStyle = ink;
      label(g, f.name.toUpperCase(), 0, -d * 0.01, w - 32, d * 0.32, 42);
      label(g, `${f.price} €`, 0, d * 0.29, w - 32, d * 0.16, 40);
    } else {
      g.fillStyle = ink; g.font = `${t.corner ? 120 : 82}px system-ui, sans-serif`;
      g.fillText(FIELD_ICONS[f.kind] ?? '•', 0, -d * 0.12);
      label(g, f.name.toUpperCase(), 0, d * 0.27, w - 32, d * 0.3, t.corner ? 42 : 34);
    }
    g.restore();
  });
  return c;
}

export function boardTexture() {
  const tex = new THREE.CanvasTexture(boardCanvas());
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}
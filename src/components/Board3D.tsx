import { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, OrbitControls, RoundedBox, Html } from "@react-three/drei";
import * as THREE from "three";
import { FIELDS, field, getBoard, rentFor, hasMonopoly } from "@/lib/board";
import { currentRoller, type BankState } from "@/lib/bank-model";

/** Tunable feel. */
const HOP_TIME = 0.28, HOP_HEIGHT = 0.55, HALF = 6, CORNER = 1.5;
const COLORS: Record<string, string> = { 'żółty': '#f4c430', 'czerwony': '#d7263d', 'zielony': '#3aa655', 'niebieski': '#2a6fdb', 'fioletowy': '#8e44ad', 'szary': '#8d99ae', 'pomarańczowy': '#f08a24', 'granatowy': '#1d3a8a', 'ciemnozielony': '#1e6b46', 'różowy': '#e36397' };
const ICON: Record<string, string> = { start: '🏁', chanceRed: '❓', chanceBlue: '❔', special: '⭐', hospital: '🏥', tax: '💶', lottery: '🎟️', jail: '🚔', subsidy: '💰' };
const KIND_BG: Record<string, string> = { chanceRed: '#f6d5d5', chanceBlue: '#d5e3f6', special: '#fff1c2', tax: '#e9e3d6', lottery: '#e5f3dc' };

/** Field n → centre of its tile (x, z), the side it is on, and its tile size. */
export function tileOf(n: number) {
  const i = n - 1, side = Math.floor(i / 10), k = i % 10;
  const t = k === 0 ? HALF - CORNER / 2 : HALF - CORNER - (k - 0.5);
  const e = HALF - CORNER / 2;
  const pos: [number, number] = side === 0 ? [t, e] : side === 1 ? [-e, t] : side === 2 ? [-t, -e] : [e, -t];
  return { x: pos[0], z: pos[1], side, corner: k === 0, w: k === 0 ? CORNER : 1, d: CORNER };
}

function boardTexture() {
  const S = 2048, px = (v: number) => ((v + HALF) / (HALF * 2)) * S;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  // Felt centre
  const grad = g.createRadialGradient(S / 2, S / 2, 100, S / 2, S / 2, S * 0.6);
  grad.addColorStop(0, '#1f4fa8'); grad.addColorStop(1, '#0b1f4d');
  g.fillStyle = grad; g.fillRect(0, 0, S, S);
  // Star ring + title
  g.save(); g.translate(S / 2, S / 2);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; star(g, Math.cos(a) * 330, Math.sin(a) * 330, 38, '#ffcc33'); }
  g.fillStyle = '#ffd34d'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 110px Georgia, serif'; g.fillText('BIZNES', 0, -60);
  g.font = '700 64px Georgia, serif'; g.fillText('po Europejsku', 0, 50);
  g.font = '900 140px Georgia, serif'; g.globalAlpha = 0.18; g.fillText('€', 0, 190); g.globalAlpha = 1;
  g.restore();
  // Tiles
  FIELDS.forEach((f, i) => {
    const n = i + 1, t = tileOf(n);
    const rot = [0, Math.PI / 2, Math.PI, -Math.PI / 2][t.side]!;
    g.save(); g.translate(px(t.x), px(t.z)); g.rotate(rot);
    const w = (t.w / 12) * S, d = (t.d / 12) * S;
    g.fillStyle = f.kind === 'city' ? '#fbf6e9' : KIND_BG[f.kind] ?? '#f3ead2';
    g.fillRect(-w / 2, -d / 2, w, d);
    g.strokeStyle = '#3b2f1e'; g.lineWidth = 4; g.strokeRect(-w / 2, -d / 2, w, d);
    g.fillStyle = '#2b2116'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (f.kind === 'city') {
      g.fillStyle = COLORS[f.color] ?? '#999'; g.fillRect(-w / 2 + 2, -d / 2 + 2, w - 4, d * 0.24);
      g.fillStyle = '#2b2116'; g.font = `800 ${f.name.length > 10 ? 24 : 30}px system-ui, sans-serif`;
      wrap(g, f.name.toUpperCase(), 0, -d * 0.02, w - 12, 30);
      g.font = '700 30px system-ui, sans-serif'; g.fillText(`${f.price} €`, 0, d * 0.36);
    } else {
      g.font = `${t.corner ? 90 : 64}px system-ui, sans-serif`; g.fillText(ICON[f.kind] ?? '•', 0, -d * 0.1);
      g.font = `800 ${t.corner ? 30 : 22}px system-ui, sans-serif`; wrap(g, f.name.toUpperCase(), 0, d * 0.3, w - 10, 24);
    }
    g.restore();
  });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}
function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fillStyle = color; g.fill();
}
function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  const words = text.split(' '); const lines: string[] = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > max && cur) { lines.push(cur); cur = w; } else cur = t; }
  lines.push(cur); lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * lh));
}

function BoardSlab({ onPick }: { onPick: (n: number) => void }) {
  const tex = useMemo(boardTexture, []);
  const wood = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6b3f1f', roughness: 0.55, metalness: 0.05 }), []);
  return <group>
    <RoundedBox args={[12.6, 0.5, 12.6]} radius={0.12} position={[0, -0.26, 0]} material={wood} receiveShadow castShadow />
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.001, 0]} receiveShadow onPointerDown={e => {
      e.stopPropagation(); const { x, z } = e.point; const best = FIELDS.map((_, i) => { const t = tileOf(i + 1); return { n: i + 1, d: Math.abs(t.x - x) + Math.abs(t.z - z) }; }).sort((a, b) => a.d - b.d)[0]!;
      const inner = HALF - CORNER; if (Math.abs(x) < inner && Math.abs(z) < inner) return; onPick(best.n);
    }}>
      <planeGeometry args={[12, 12]} />
      <meshStandardMaterial map={tex} roughness={0.7} />
    </mesh>
  </group>;
}

/** Inner edge of a tile = where buildings stand. */
function innerSpot(n: number, slot: number, count: number) {
  const t = tileOf(n), off = HALF - CORNER + 0.22, along = (slot - (count - 1) / 2) * 0.22;
  return t.side === 0 ? [t.x + along, off] : t.side === 1 ? [-off, t.z + along] : t.side === 2 ? [t.x - along, -off] : [off, t.z - along];
}

function Buildings({ state, colorOf }: { state: BankState; colorOf: (id: string) => string }) {
  const b = getBoard(state);
  return <group>{Object.entries(b.props).map(([k, p]) => {
    const n = Number(k), t = tileOf(n), f = field(n);
    const mono = f.kind === 'city' && hasMonopoly(b, p.owner, f.color);
    const flag = innerSpot(n, 0, 1);
    const fx = t.side % 2 === 0 ? t.x : (t.side === 1 ? -1 : 1) * (HALF - 0.12), fz = t.side % 2 === 0 ? (t.side === 0 ? 1 : -1) * (HALF - 0.12) : t.z;
    return <group key={k}>
      {/* owner strip on the outer edge */}
      <mesh position={[fx, 0.02, fz]} rotation-y={t.side % 2 ? Math.PI / 2 : 0}><boxGeometry args={[0.9, 0.04, 0.16]} /><meshStandardMaterial color={colorOf(p.owner)} emissive={colorOf(p.owner)} emissiveIntensity={mono ? 0.6 : 0.2} /></mesh>
      {p.hotel ? <mesh castShadow position={[flag[0]!, 0.17, flag[1]!]}><boxGeometry args={[0.6, 0.34, 0.24]} /><meshStandardMaterial color="#c0262d" roughness={0.4} /></mesh>
        : Array.from({ length: p.houses }, (_, i) => { const s = innerSpot(n, i, p.houses); return <group key={i} position={[s[0]!, 0, s[1]!]}>
          <mesh castShadow position={[0, 0.08, 0]}><boxGeometry args={[0.17, 0.16, 0.17]} /><meshStandardMaterial color="#2f9e4f" roughness={0.45} /></mesh>
          <mesh castShadow position={[0, 0.2, 0]} rotation-y={Math.PI / 4}><coneGeometry args={[0.15, 0.12, 4]} /><meshStandardMaterial color="#1f7a3a" /></mesh>
        </group>; })}
      {b.specials[n] && <Spinner position={[t.x, 0.75, t.z]}><mesh><octahedronGeometry args={[0.16]} /><meshStandardMaterial color="#ffcc33" emissive="#ffaa00" emissiveIntensity={0.8} metalness={0.8} roughness={0.2} /></mesh></Spinner>}
    </group>;
  })}</group>;
}
function Spinner({ children, position }: { children: React.ReactNode; position: [number, number, number] }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => { if (ref.current) { ref.current.rotation.y = clock.elapsedTime * 1.5; ref.current.position.y = position[1] + Math.sin(clock.elapsedTime * 2) * 0.06; } });
  return <group ref={ref} position={position}>{children}</group>;
}

const pawnShape = new THREE.LatheGeometry([[0, 0], [0.26, 0], [0.27, 0.05], [0.2, 0.09], [0.12, 0.2], [0.09, 0.42], [0.16, 0.47], [0.08, 0.52], [0, 0.52]].map(([x, y]) => new THREE.Vector2(x!, y!)), 32);

/** A pawn that hops field by field towards its target. */
function Pawn({ target, color, slot, count, active, name }: { target: number; color: string; slot: number; count: number; active: boolean; name: string }) {
  const g = useRef<THREE.Group>(null), ring = useRef<THREE.Mesh>(null);
  const m = useRef({ at: target, t: 0 });
  const spot = (n: number) => { const tl = tileOf(n); const a = (slot / Math.max(1, count)) * Math.PI * 2; const r = count > 1 ? 0.28 : 0; return [tl.x + Math.cos(a) * r, tl.z + Math.sin(a) * r] as const; };
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05), s = m.current; if (!g.current) return;
    let y = 0, [x, z] = spot(s.at);
    if (s.at !== target) {
      const fwd = ((target - s.at + 40) % 40); const next = fwd > 12 ? target : (s.at % 40) + 1; // long jumps (moved by host) go direct
      s.t += dt / (fwd > 12 ? HOP_TIME * 3 : HOP_TIME);
      const [nx, nz] = spot(next), k = Math.min(1, s.t);
      x += (nx - x) * k; z += (nz - z) * k; y = Math.sin(k * Math.PI) * HOP_HEIGHT * (fwd > 12 ? 2 : 1);
      if (s.t >= 1) { s.at = next; s.t = 0; }
    }
    g.current.position.set(x, y, z);
    if (ring.current) { const p = 1 + Math.sin(performance.now() / 250) * 0.15; ring.current.scale.setScalar(p); ring.current.position.set(x, 0.015, z); }
  });
  return <>
    <group ref={g}>
      <mesh geometry={pawnShape} castShadow><meshPhysicalMaterial color={color} roughness={0.18} metalness={0.1} clearcoat={1} clearcoatRoughness={0.1} /></mesh>
      <mesh position={[0, 0.6, 0]} castShadow><sphereGeometry args={[0.13, 24, 24]} /><meshPhysicalMaterial color={color} roughness={0.18} clearcoat={1} /></mesh>
      {active && <Html position={[0, 1.05, 0]} center distanceFactor={10} style={{ pointerEvents: 'none' }}><div style={{ background: color, color: '#fff', padding: '2px 10px', borderRadius: 999, fontWeight: 900, fontSize: 18, whiteSpace: 'nowrap', boxShadow: '0 4px 14px rgba(0,0,0,.4)' }}>🎲 {name}</div></Html>}
    </group>
    {active && <mesh ref={ring} rotation-x={-Math.PI / 2}><ringGeometry args={[0.32, 0.42, 40]} /><meshBasicMaterial color={color} transparent opacity={0.85} /></mesh>}
  </>;
}

export default function Board3D({ state }: { state: BankState }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const b = getBoard(state), roller = currentRoller(state);
  const live = state.players.filter(p => !p.out);
  const colorOf = (id: string) => state.players.find(p => p.id === id)?.color ?? '#cccccc';
  const nameOf = (id: string) => state.players.find(p => p.id === id)?.name ?? '?';
  const byField: Record<number, string[]> = {};
  live.forEach(p => { const n = b.pos[p.id] ?? 1; (byField[n] ??= []).push(p.id); });
  const f = picked ? field(picked) : null, prop = picked ? b.props[picked] : undefined;
  return <div className="relative h-[72vh] min-h-[420px] w-full overflow-hidden rounded-xl border border-gold/40" data-scene-ready={ready ? '' : undefined} style={{ background: 'radial-gradient(circle at 50% 30%, #2a3d63, #0c1428 75%)' }}>
    <Canvas shadows dpr={[1, 2]} camera={{ position: [0, 15, 13], fov: 40 }} onCreated={() => setReady(true)} gl={{ antialias: true }}>
      <hemisphereLight args={['#fff6e0', '#20304f', 0.6]} />
      <directionalLight position={[6, 14, 6]} intensity={2.2} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={8} shadow-camera-bottom={-8} />
      <Environment resolution={128}>
        <Lightformer intensity={2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} />
        <Lightformer intensity={1} color="#ffd38a" position={[-6, 2, 2]} rotation-y={Math.PI / 2} scale={[12, 2, 1]} />
        <Lightformer intensity={0.8} color="#8fb4ff" position={[6, 2, -2]} rotation-y={-Math.PI / 2} scale={[12, 2, 1]} />
      </Environment>
      <BoardSlab onPick={setPicked} />
      <Buildings state={state} colorOf={colorOf} />
      {live.map(p => { const n = b.pos[p.id] ?? 1, list = byField[n]!; return <Pawn key={p.id} target={n} color={p.color ?? '#ccc'} slot={list.indexOf(p.id)} count={list.length} active={roller === p.id || b.landing?.playerId === p.id} name={p.name} />; })}
      {b.landing && (() => { const t = tileOf(b.landing.field); return <mesh position={[t.x, 0.012, t.z]} rotation-x={-Math.PI / 2}><planeGeometry args={[t.side % 2 ? t.d : t.w, t.side % 2 ? t.w : t.d]} /><meshBasicMaterial color="#ffd34d" transparent opacity={0.35} /></mesh>; })()}
      <ContactShadows position={[0, -0.52, 0]} opacity={0.6} scale={20} blur={2.5} far={4} />
      <OrbitControls enablePan={false} minDistance={9} maxDistance={24} minPolarAngle={0.2} maxPolarAngle={1.15} target={[0, 0, 0]} />
    </Canvas>
    <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-2">{live.map(p => <span key={p.id} className="rounded-full px-3 py-1 text-xs font-black shadow-lg" style={{ background: p.color ?? '#ccc', color: '#fff' }}>{roller === p.id ? '🎲 ' : ''}{p.name} · {b.pos[p.id] ?? 1}</span>)}</div>
    {f && picked && <div className="animate-pop absolute bottom-3 right-3 w-64 rounded-xl border border-gold/40 bg-eu-deep/95 p-4 text-sm shadow-2xl" onClick={() => setPicked(null)}>
      <p className="text-xs text-foreground/60">Pole {picked}</p>
      <p className="text-xl font-black text-gold">{f.name}</p>
      {f.kind === 'city' ? <>
        <div className="my-2 h-2 rounded" style={{ background: COLORS[f.color] }} />
        <p>Cena: <b>{f.price} €</b> · Domek: <b>{f.house} €</b></p>
        <p className="mt-1">Właściciel: <b style={{ color: prop ? colorOf(prop.owner) : undefined }}>{prop ? nameOf(prop.owner) : 'bank (wolne)'}</b></p>
        {prop && <p>Teraz czynsz: <b className="text-gold">{rentFor(b, picked)} €</b> {prop.hotel ? '🏨' : '🏠'.repeat(prop.houses)}</p>}
        <ul className="mt-2 grid grid-cols-2 gap-x-2 text-xs text-foreground/70">{['Działka', '1 🏠', '2 🏠', '3 🏠', '4 🏠', 'Hotel'].map((l, i) => <li key={l}>{l}: <b>{f.rent[i]} €</b></li>)}</ul>
      </> : <p className="mt-1 text-foreground/70">{ICON[f.kind]} Pole specjalne</p>}
      <p className="mt-2 text-xs text-foreground/40">Dotknij, by zamknąć</p>
    </div>}
  </div>;
}

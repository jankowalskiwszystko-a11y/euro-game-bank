import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, OrbitControls, RoundedBox, Html } from "@react-three/drei";
import * as THREE from "three";
import { FIELDS, field, getBoard, rentFor, hasMonopoly } from "@/lib/board";
import { currentRoller, type BankState } from "@/lib/bank-model";
import { BOARD_WIDTH, BOARD_DEPTH, HALF_X, HALF_Z, CORNER_SIZE, tileOf, innerSpot } from '@/lib/board-layout';
import { boardTexture } from '@/lib/board-texture';

/** Tunable feel. */
const HOP_TIME = 0.28, HOP_HEIGHT = 0.55;
const COLORS: Record<string, string> = { 'żółty': '#f4c430', 'czerwony': '#d7263d', 'zielony': '#3aa655', 'niebieski': '#2a6fdb', 'fioletowy': '#8e44ad', 'szary': '#8d99ae', 'pomarańczowy': '#f08a24', 'granatowy': '#1d3a8a', 'ciemnozielony': '#1e6b46', 'różowy': '#e36397' };
const ICON: Record<string, string> = { start: '🏁', chanceRed: '❓', chanceBlue: '❔', special: '⭐', hospital: '🏥', tax: '💶', lottery: '🎟️', jail: '🚔', subsidy: '💰' };

function BoardSlab({ onPick }: { onPick: (n: number) => void }) {
  const tex = useMemo(boardTexture, []);
  const wood = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6b3f1f', roughness: 0.55, metalness: 0.05 }), []);
  return <group>
    <RoundedBox args={[BOARD_WIDTH + 0.6, 0.5, BOARD_DEPTH + 0.6]} radius={0.12} position={[0, -0.26, 0]} material={wood} receiveShadow castShadow />
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.001, 0]} receiveShadow onPointerDown={e => {
      e.stopPropagation(); const { x, z } = e.point; const best = FIELDS.map((_, i) => { const t = tileOf(i + 1); return { n: i + 1, d: Math.abs(t.x - x) + Math.abs(t.z - z) }; }).sort((a, b) => a.d - b.d)[0];
      if (!best || (Math.abs(x) < HALF_X - CORNER_SIZE && Math.abs(z) < HALF_Z - CORNER_SIZE)) return; onPick(best.n);
    }}>
      <planeGeometry args={[BOARD_WIDTH, BOARD_DEPTH]} />
      <meshStandardMaterial map={tex} roughness={0.7} />
    </mesh>
  </group>;
}

/** Premium miniature buildings with a short scale-in animation when constructed. */
function BuildingModel({ hotel = false }: { hotel?: boolean }) {
  const reveal = useRef<THREE.Group>(null);
  const progress = useRef(0);
  useFrame((_, delta) => {
    if (!reveal.current) return;
    progress.current = Math.min(1, progress.current + delta * 3.4);
    const eased = 1 - Math.pow(1 - progress.current, 3);
    reveal.current.scale.setScalar(eased);
    reveal.current.position.y = (1 - eased) * -0.18;
  });
  return <group ref={reveal}>
    {hotel ? <>
      <RoundedBox args={[0.58, 0.43, 0.34]} radius={0.055} position={[0, 0.25, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#a92332" roughness={0.32} metalness={0.12} />
      </RoundedBox>
      <mesh position={[0, 0.5, 0]} castShadow>
        <coneGeometry args={[0.38, 0.2, 4]} />
        <meshStandardMaterial color="#e4b85c" metalness={0.55} roughness={0.28} />
      </mesh>
      {[-0.17, 0.17].map(x => <mesh key={x} position={[x, 0.27, 0.176]}>
        <planeGeometry args={[0.105, 0.14]} />
        <meshStandardMaterial color="#b9e8ff" emissive="#4c9fca" emissiveIntensity={0.55} metalness={0.25} />
      </mesh>)}
      <mesh position={[0, 0.13, 0.178]}>
        <planeGeometry args={[0.12, 0.2]} />
        <meshStandardMaterial color="#4b2630" roughness={0.7} />
      </mesh>
    </> : <>
      <RoundedBox args={[0.34, 0.23, 0.3]} radius={0.035} position={[0, 0.12, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#f0d7a1" roughness={0.72} />
      </RoundedBox>
      <mesh position={[0, 0.3, 0]} rotation-y={Math.PI / 4} castShadow>
        <coneGeometry args={[0.27, 0.22, 4]} />
        <meshStandardMaterial color="#287b50" roughness={0.58} />
      </mesh>
      <mesh position={[0, 0.105, 0.153]}>
        <planeGeometry args={[0.085, 0.12]} />
        <meshStandardMaterial color="#6d4933" roughness={0.8} />
      </mesh>
      {[-0.105, 0.105].map(x => <mesh key={x} position={[x, 0.15, 0.153]}>
        <planeGeometry args={[0.065, 0.065]} />
        <meshStandardMaterial color="#9bd8e8" emissive="#438da7" emissiveIntensity={0.35} />
      </mesh>)}
    </>}
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, 0]}>
      <cylinderGeometry args={[hotel ? 0.39 : 0.25, hotel ? 0.39 : 0.25, 0.035, 32]} />
      <meshStandardMaterial color="#d7ad58" metalness={0.65} roughness={0.3} />
    </mesh>
  </group>;
}

function Buildings({ state, colorOf }: { state: BankState; colorOf: (id: string) => string }) {
  const b = getBoard(state);
  return <group>{Object.entries(b.props).map(([k, p]) => {
    const n = Number(k), t = tileOf(n), f = field(n);
    const mono = f.kind === 'city' && hasMonopoly(b, p.owner, f.color);
    const flag = innerSpot(n, 0, 1);
    const fx = t.side % 2 === 0 ? (t.side === 0 ? -1 : 1) * (HALF_X - 0.12) : t.x, fz = t.side % 2 === 0 ? t.z : (t.side === 1 ? -1 : 1) * (HALF_Z - 0.12);
    return <group key={k}>
      {/* owner strip on the outer edge */}
      <mesh position={[fx, 0.02, fz]} rotation-y={t.side % 2 === 0 ? Math.PI / 2 : 0}><boxGeometry args={[0.9, 0.04, 0.16]} /><meshStandardMaterial color={colorOf(p.owner)} emissive={colorOf(p.owner)} emissiveIntensity={mono ? 0.6 : 0.2} /></mesh>
      {p.hotel
        ? <group position={[flag[0], 0, flag[1]]} rotation-y={t.side % 2 === 0 ? Math.PI / 2 : 0}><BuildingModel hotel /></group>
        : Array.from({ length: p.houses }, (_, i) => {
          const s = innerSpot(n, i, p.houses);
          return <group key={i} position={[s[0], 0, s[1]]} rotation-y={t.side % 2 === 0 ? Math.PI / 2 : 0}><BuildingModel /></group>;
        })}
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

/** Camera feel: how close it gets to the action and how fast it glides. */
const FOLLOW_DIST = 11, FOLLOW_EASE = 2.2, IDLE_AFTER = 4;

/** Glides the camera towards the field where something happens; overview when idle. Manual orbit pauses it briefly. */
function FollowCamera({ focus, follow }: { focus: number | null; follow: boolean }) {
  const { camera, size, controls } = useThree() as unknown as { camera: THREE.PerspectiveCamera; size: { width: number; height: number }; controls: { target: THREE.Vector3; update: () => void; addEventListener: (e: string, f: () => void) => void; removeEventListener: (e: string, f: () => void) => void } | null };
  const touched = useRef(-99), lastFocus = useRef<number | null>(null), since = useRef(0);
  useEffect(() => {
    if (!controls) return; const f = () => { touched.current = performance.now() / 1000; };
    controls.addEventListener('start', f); return () => controls.removeEventListener('start', f);
  }, [controls]);
  const goal = useMemo(() => new THREE.Vector3(), []), look = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, delta) => {
    if (!controls || !follow) return;
    const now = performance.now() / 1000; if (now - touched.current < 3) return;
    if (focus !== lastFocus.current) { lastFocus.current = focus; since.current = now; }
    const overview = Math.max(20, 23 / Math.min(1, size.width / size.height));
    const close = focus != null && now - since.current < IDLE_AFTER + 6;
    if (close) { const t = tileOf(focus!); look.set(t.x * 0.85, 0, t.z * 0.85); goal.set(t.x * 1.15, FOLLOW_DIST * 0.8, t.z * 1.15 + FOLLOW_DIST * 0.6); }
    else { look.set(0, 0, 0); goal.set(0, overview * 0.75, overview * 0.66); }
    const k = 1 - Math.exp(-FOLLOW_EASE * Math.min(delta, 0.05));
    camera.position.lerp(goal, k); controls.target.lerp(look, k); controls.update();
  });
  return null;
}

function LandingMarker({ at }: { at: number }) {
  const ring = useRef<THREE.Mesh>(null);
  const glow = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    const pulse = (Math.sin(clock.elapsedTime * 4.2) + 1) / 2;
    if (ring.current) ring.current.scale.setScalar(0.88 + pulse * 0.22);
    if (glow.current) glow.current.opacity = 0.18 + pulse * 0.2;
  });
  const t = tileOf(at);
  return <group position={[t.x, 0.025, t.z]}>
    <mesh ref={ring} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[0.32, 0.46, 48]} />
      <meshBasicMaterial color="#ffe08a" transparent opacity={0.85} />
    </mesh>
    <mesh rotation-x={-Math.PI / 2} position={[0, -0.008, 0]}>
      <circleGeometry args={[0.29, 48]} />
      <meshBasicMaterial ref={glow} color="#ffca55" transparent opacity={0.28} depthWrite={false} />
    </mesh>
  </group>;
}

function Sparkles({ at }: { at: number }) {
  const ref = useRef<THREE.Points>(null);
  const geo = useMemo(() => { const g = new THREE.BufferGeometry(); const p = new Float32Array(60 * 3); for (let i = 0; i < 60; i++) { p[i * 3] = (Math.random() - 0.5) * 1.2; p[i * 3 + 1] = Math.random() * 1.5; p[i * 3 + 2] = (Math.random() - 0.5) * 1.2; } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); return g; }, []);
  useFrame(({ clock }) => { if (!ref.current) return; ref.current.rotation.y = clock.elapsedTime * 0.8; const a = geo.attributes['position']!; for (let i = 0; i < 60; i++) { let y = a.getY(i) + 0.01; if (y > 1.6) y = 0; a.setY(i, y); } a.needsUpdate = true; });
  const t = tileOf(at);
  return <points ref={ref} geometry={geo} position={[t.x, 0.05, t.z]}><pointsMaterial color="#ffd34d" size={0.07} transparent opacity={0.9} depthWrite={false} /></points>;
}

function Table() {
  const felt = useMemo(() => new THREE.MeshStandardMaterial({ color: '#173a2c', roughness: 0.95 }), []);
  return <mesh rotation-x={-Math.PI / 2} position={[0, -0.52, 0]} receiveShadow material={felt}><circleGeometry args={[30, 64]} /></mesh>;
}

export default function Board3D({ state }: { state: BankState }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [follow, setFollow] = useState(true);
  const b = getBoard(state), roller = currentRoller(state);
  const live = state.players.filter(p => !p.out);
  const colorOf = (id: string) => state.players.find(p => p.id === id)?.color ?? '#cccccc';
  const nameOf = (id: string) => state.players.find(p => p.id === id)?.name ?? '?';
  const byField: Record<number, string[]> = {};
  live.forEach(p => { const n = b.pos[p.id] ?? 1; (byField[n] ??= []).push(p.id); });
  const f = picked ? field(picked) : null, prop = picked ? b.props[picked] : undefined;
  const focus = picked ?? b.landing?.field ?? (roller ? b.pos[roller] ?? 1 : null);
  return <div className="board3d-stage relative h-[72vh] min-h-[420px] w-full overflow-hidden rounded-2xl border-2 border-gold/50 shadow-[var(--shadow-deep)]" data-scene-ready={ready ? '' : undefined} style={{ background: 'radial-gradient(circle at 50% 20%, #34507f, #0a1226 80%)' }}>
    <Canvas shadows dpr={[1, 2]} camera={{ position: [0, 15, 13], fov: 40 }} onCreated={() => setReady(true)} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}>
      <fog attach="fog" args={['#0a1226', 30, 70]} />
      <FollowCamera focus={focus} follow={follow} />
      <hemisphereLight args={['#fff6e0', '#20304f', 0.6]} />
      <directionalLight position={[6, 14, 6]} intensity={2.4} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-9} shadow-camera-right={9} shadow-camera-top={9} shadow-camera-bottom={-9} />
      <spotLight position={[0, 18, 0]} angle={0.55} penumbra={0.8} intensity={60} color="#ffe2a8" />
      <Environment resolution={128}>
        <Lightformer intensity={2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} />
        <Lightformer intensity={1} color="#ffd38a" position={[-6, 2, 2]} rotation-y={Math.PI / 2} scale={[12, 2, 1]} />
        <Lightformer intensity={0.8} color="#8fb4ff" position={[6, 2, -2]} rotation-y={-Math.PI / 2} scale={[12, 2, 1]} />
      </Environment>
      <Table />
      <BoardSlab onPick={setPicked} />
      <Buildings state={state} colorOf={colorOf} />
      {live.map(p => { const n = b.pos[p.id] ?? 1, list = byField[n] ?? []; return <Pawn key={p.id} target={n} color={p.color ?? '#ccc'} slot={list.indexOf(p.id)} count={list.length} active={roller === p.id || b.landing?.playerId === p.id} name={p.name} />; })}
      {b.landing && <LandingMarker at={b.landing.field} />}
      {b.landing && <Sparkles key={b.landing.field} at={b.landing.field} />}
      <ContactShadows position={[0, -0.5, 0]} opacity={0.6} scale={20} blur={2.5} far={4} />
      <OrbitControls makeDefault enablePan={false} minDistance={6} maxDistance={40} minPolarAngle={0.2} maxPolarAngle={1.15} />
    </Canvas>
    <button type="button" onClick={() => setFollow(v => !v)} className="board3d-camera-toggle absolute right-3 top-3 rounded-full border border-gold/50 bg-eu-deep/80 px-3 py-1.5 text-xs font-black text-gold backdrop-blur">{follow ? '🎥 Kamera: akcja' : '🎥 Kamera: ręczna'}</button>
    <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-2">{live.map(p => <span key={p.id} className="board3d-player-chip rounded-full px-3 py-1 text-xs font-black shadow-lg" style={{ background: p.color ?? '#ccc', color: '#fff' }}>{roller === p.id ? '🎲 ' : ''}{p.name} · {b.pos[p.id] ?? 1}</span>)}</div>
    {f && picked && <div className="board3d-field-card animate-pop absolute bottom-3 right-3 w-64 rounded-xl border border-gold/40 bg-eu-deep/95 p-4 text-sm shadow-2xl" onClick={() => setPicked(null)}>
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

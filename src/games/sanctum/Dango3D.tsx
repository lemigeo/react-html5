import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { COLORS, type Look } from './dango';

/** 당고 한 알. r 은 기본 반지름, sx 는 가로, sy 는 세로 배율. 바닥은 y=0. */
interface Ball {
  r: number;
  y: number;
  sy: number;
  sx: number;
  box?: boolean;
  /** 둥근 납작한 상자(원기둥) */
  disc?: boolean;
}

/** 모양별 한 알: 구, 정육면체, 방석(넓고 둥근 납작한 상자). 캐릭터는 당고 한 알이다. */
const BODY: Ball[] = [
  { r: 0.8, y: 0.8, sx: 1, sy: 1 }, // 구
  { r: 0.7, y: 0.7, sx: 1, sy: 1, box: true }, // 정육면체
  { r: 0.7, y: 0.25, sx: 1.4, sy: 0.36, disc: true }, // 방석
];

const DARK = '#3a2a24';

function Eye({ x, y, z, kind, r }: { x: number; y: number; z: number; kind: 'dot' | 'big' | 'arc' | 'line' | 'shine'; r: number }) {
  if (kind === 'arc') {
    return (
      <mesh position={[x, y, z]}>
        <torusGeometry args={[r * 0.55, r * 0.14, 8, 12, Math.PI]} />
        <meshStandardMaterial color={DARK} />
      </mesh>
    );
  }
  if (kind === 'line') {
    return (
      <mesh position={[x, y, z]}>
        <boxGeometry args={[r * 1.1, r * 0.2, r * 0.2]} />
        <meshStandardMaterial color={DARK} />
      </mesh>
    );
  }
  const size = kind === 'big' || kind === 'shine' ? r * 0.62 : r * 0.38;
  return (
    <group position={[x, y, z]}>
      <mesh>
        <sphereGeometry args={[size, 12, 12]} />
        <meshStandardMaterial color={DARK} />
      </mesh>
      {kind === 'shine' && (
        <mesh position={[size * 0.3, size * 0.35, size * 0.8]}>
          <sphereGeometry args={[size * 0.32, 8, 8]} />
          <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.6} />
        </mesh>
      )}
    </group>
  );
}

function Mouth({ kind, y, z, r }: { kind: 'smile' | 'open' | 'o' | 'line' | 'frown'; y: number; z: number; r: number }) {
  if (kind === 'line') {
    return (
      <mesh position={[0, y, z]}>
        <boxGeometry args={[r * 0.7, r * 0.14, r * 0.14]} />
        <meshStandardMaterial color={DARK} />
      </mesh>
    );
  }
  if (kind === 'o') {
    return (
      <mesh position={[0, y, z]}>
        <torusGeometry args={[r * 0.2, r * 0.07, 8, 14]} />
        <meshStandardMaterial color={DARK} />
      </mesh>
    );
  }
  const frown = kind === 'frown';
  return (
    <mesh position={[0, y + (frown ? -r * 0.05 : r * 0.12), z]} rotation={[0, 0, frown ? 0 : Math.PI]}>
      <torusGeometry args={[r * (kind === 'open' ? 0.3 : 0.24), r * (kind === 'open' ? 0.1 : 0.07), 8, 14, Math.PI]} />
      <meshStandardMaterial color={DARK} />
    </mesh>
  );
}

function Brow({ x, y, z, r, tilt }: { x: number; y: number; z: number; r: number; tilt: number }) {
  return (
    <mesh position={[x, y, z]} rotation={[0, 0, tilt]}>
      <boxGeometry args={[r * 0.5, r * 0.1, r * 0.12]} />
      <meshStandardMaterial color={DARK} />
    </mesh>
  );
}

/** 알의 앞면(+z)에 붙는 얼굴 */
function Face({ face, ball }: { face: number; ball: Ball }) {
  const rx = ball.r * ball.sx;
  const ry = ball.r * ball.sy;
  const r = Math.min(rx, ry);
  // 눈·입이 알의 표면에 붙도록 높이마다 앞면의 깊이를 구한다
  const zAt = (dy: number) => (ball.box || ball.disc ? rx + 0.02 : rx * Math.sqrt(Math.max(0.05, 1 - (dy / ry) ** 2)) * 0.97);
  const ey = ball.y + ry * 0.12;
  const ex = rx * 0.38;
  const my = ball.y - ry * 0.3;
  const zE = zAt(ey - ball.y);
  const zM = zAt(my - ball.y);
  switch (face) {
    case 1:
      return (<><Eye x={-ex} y={ey} z={zE} r={r} kind="arc" /><Eye x={ex} y={ey} z={zE} r={r} kind="arc" /><Mouth kind="open" y={my} z={zM} r={r} /></>);
    case 2:
      return (<><Eye x={-ex} y={ey} z={zE} r={r} kind="big" /><Eye x={ex} y={ey} z={zE} r={r} kind="big" /><Mouth kind="o" y={my} z={zM} r={r} /></>);
    case 3:
      return (<><Eye x={-ex} y={ey} z={zE} r={r} kind="line" /><Eye x={ex} y={ey} z={zE} r={r} kind="line" /><Mouth kind="line" y={my} z={zM} r={r} /></>);
    case 4:
      return (<><Eye x={-ex} y={ey} z={zE} r={r} kind="dot" /><Eye x={ex} y={ey} z={zE} r={r} kind="line" /><Mouth kind="smile" y={my} z={zM} r={r} /></>);
    case 5:
      return (
        <>
          <Eye x={-ex} y={ey} z={zE} r={r} kind="dot" />
          <Eye x={ex} y={ey} z={zE} r={r} kind="dot" />
          <Brow x={-ex} y={ey + r * 0.28} z={zE} r={r} tilt={-0.5} />
          <Brow x={ex} y={ey + r * 0.28} z={zE} r={r} tilt={0.5} />
          <Mouth kind="frown" y={my} z={zM} r={r} />
        </>
      );
    case 6:
      return (<><Eye x={-ex} y={ey} z={zE} r={r} kind="shine" /><Eye x={ex} y={ey} z={zE} r={r} kind="shine" /><Mouth kind="smile" y={my} z={zM} r={r} /></>);
    case 7:
      return (<><Eye x={-ex} y={ey} z={zE} r={r} kind="dot" /><Eye x={ex} y={ey} z={zE} r={r} kind="dot" /><Mouth kind="line" y={my} z={zM} r={r} /></>);
    default:
      return (<><Eye x={-ex} y={ey} z={zE} r={r} kind="dot" /><Eye x={ex} y={ey} z={zE} r={r} kind="dot" /><Mouth kind="smile" y={my} z={zM} r={r} /></>);
  }
}

/** 모양의 가로·세로 크기(scale 1 기준). 바닥이 y=0 이다. */
export function dangoSize(look: Look): { w: number; h: number } {
  const b = BODY[look.shape] ?? BODY[0];
  return { w: 2 * b.r * b.sx, h: 2 * b.r * b.sy };
}

interface DangoProps {
  look: Look;
  position?: [number, number, number];
  scale?: number;
  /** 제자리에서 통통 튄다 */
  bounce?: boolean;
  /** 쓰러진 모습(옆으로 눕는다) */
  fallen?: boolean;
}

/** 당고 한 알. 높이는 1.6 이하, 바닥이 y=0 이다. */
export function Dango({ look, position = [0, 0, 0], scale = 1, bounce, fallen }: DangoProps) {
  const group = useRef<Group>(null);
  const phase = useRef(Math.random() * Math.PI * 2);
  useFrame(({ clock }) => {
    if (bounce && group.current) group.current.position.y = position[1] + Math.abs(Math.sin(clock.elapsedTime * 3 + phase.current)) * 0.12 * scale;
  });
  const ball = BODY[look.shape] ?? BODY[0];
  const color = COLORS[look.color]?.hex ?? COLORS[0].hex;
  return (
    <group ref={group} position={position} scale={scale} rotation={fallen ? [0, 0, Math.PI / 2] : [0, 0, 0]}>
      <mesh position={[0, ball.y, 0]} scale={[ball.sx, ball.sy, ball.sx]}>
        {ball.box ? <boxGeometry args={[ball.r * 2, ball.r * 2, ball.r * 2]} /> : ball.disc ? <cylinderGeometry args={[ball.r, ball.r, ball.r * 2, 40]} /> : <sphereGeometry args={[ball.r, 28, 20]} />}
        <meshStandardMaterial color={color} roughness={0.55} />
      </mesh>
      <Face face={look.face} ball={ball} />
    </group>
  );
}

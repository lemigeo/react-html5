import { Canvas } from '@react-three/fiber';
import { Dango, dangoSize } from './Dango3D';
import type { Character } from './protocol';
import { lookOf, type Look } from './dango';

/** 공통 조명 */
export function Lights() {
  return (
    <>
      <ambientLight intensity={0.9} />
      <directionalLight position={[4, 8, 6]} intensity={1.6} />
    </>
  );
}

const PREVIEW_PX = 110; // 길이 1 이 차지하는 픽셀(바깥 틀에 안 들어가면 줄인다)
const PREVIEW_INNER = 200; // 안쪽 틀이 넘지 않을 한 변
const PREVIEW_GAP = 0.25; // 당고 둘레의 공백(아래 공백 = 좌우 공백)
const BOUNCE = 0.12; // 통통 튈 때 올라가는 높이

/** 만들기 화면의 미리보기: 정면을 보며 위아래로 통통 튀는 당고 한 알(돌지 않는다). 좌우 공백은 아래 공백과 같다. */
export function DangoPreview({ look }: { look: Look }) {
  const { w, h } = dangoSize(look);
  const top = h + BOUNCE;
  // 방석처럼 넓은 모양도 바깥 틀 안에 들어오게 배율을 줄인다
  const px = Math.min(PREVIEW_PX, PREVIEW_INNER / Math.max(w + 2 * PREVIEW_GAP, top + 2 * PREVIEW_GAP));
  return (
    <div className="dango-preview" role="img" aria-label="당고 미리보기">
      <div className="dango-frame" style={{ width: Math.round((w + 2 * PREVIEW_GAP) * px), height: Math.round((top + 2 * PREVIEW_GAP) * px) }}>
        <Canvas orthographic camera={{ position: [0, 0, 10], zoom: px }}>
          <Lights />
          {/* 당고(튀는 높이 포함)의 가운데가 화면 가운데(원점)에 오도록 내려 놓는다 */}
          <Dango look={look} position={[0, -top / 2, 0]} bounce />
        </Canvas>
      </div>
    </div>
  );
}

const SLOT = 96;

/** 방에 있는 캐릭터들의 당고를 한 줄로. 이름은 캔버스 아래에 같은 간격으로 놓는다. */
export function DangoRoster({ characters, me }: { characters: Character[]; me: string }) {
  if (characters.length === 0) return null;
  const width = characters.length * SLOT;
  return (
    <div className="dango-roster" style={{ width }}>
      <div className="dango-roster-canvas" role="img" aria-label="캐릭터 당고" style={{ width, height: 112 }}>
        <Canvas orthographic camera={{ position: [0, 1.0, 10], zoom: 26 }} onCreated={({ camera }) => camera.lookAt(0, 0.9, 0)}>
          <Lights />
          {characters.map((c, i) => (
            <Dango key={c.playerId} look={lookOf(c)} position={[(i - (characters.length - 1) / 2) * (SLOT / 26), 0, 0]} scale={1.3} bounce={c.alive} fallen={!c.alive} />
          ))}
        </Canvas>
      </div>
      <div className="dango-roster-names" style={{ width }}>
        {characters.map((c) => (
          <span key={c.playerId} style={{ width: SLOT }} data-alive={c.alive}>
            {c.nickname}
            {c.playerId === me ? ' (나)' : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

import { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { Board, sameCell, type MapData } from './board';
import type { Cell } from './protocol';
import { Dango } from './Dango3D';
import { Lights } from './Scene';
import { DEFAULT_LOOK, type Look } from './dango';

export interface Board3DProps {
  map: MapData;
  lit: Cell[];
  mine?: Cell;
  selected?: Cell;
  target?: Cell;
  options?: Cell[];
  preview?: Cell[];
  /** 내 당고 모양 */
  look?: Look;
  onCell?: (cell: Cell) => void;
}

const has = (cells: Cell[] | undefined, c: Cell) => !!cells?.some((x) => sameCell(x, c));

function tileColor(p: { mountain: boolean; options: boolean; preview: boolean; selected: boolean; target: boolean; checker: boolean }): string {
  if (p.target) return '#ef6a5b';
  if (p.selected) return '#5b9bef';
  if (p.preview) return '#f4b860';
  if (p.options) return '#9fdc8a';
  if (p.mountain) return '#a8a39a';
  return p.checker ? '#efe6d2' : '#e3d8bf';
}

/** 3D 지도: 칸은 타일, 산은 뿔, 성소는 받침대 위의 보석, 울타리는 얇은 벽. 내 당고가 칸 위에 선다. */
export function Board3D({ map, lit, mine, selected, target, options, preview, look = DEFAULT_LOOK, onCell }: Board3DProps) {
  const board = useMemo(() => new Board(map), [map]);
  const size = map.size;
  const mid = size / 2;
  const cells: Cell[] = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) cells.push({ x, y });
  const dangoAt = mine ?? selected;

  return (
    <div className="board3d" role="group" aria-label="지도(3D)">
      <Canvas camera={{ position: [mid, size * 0.95, size * 1.2], fov: 38 }} onCreated={({ camera }) => camera.lookAt(mid, 0, mid)}>
        <color attach="background" args={['#f4efe3']} />
        <Lights />
        {cells.map((c) => {
          const mountain = board.isMountain(c);
          const sanctum = board.isSanctum(c);
          const isLit = has(lit, c);
          const color = tileColor({
            mountain,
            options: has(options, c),
            preview: has(preview, c),
            selected: !!selected && sameCell(selected, c),
            target: !!target && sameCell(target, c),
            checker: (c.x + c.y) % 2 === 0,
          });
          const clickable = !!onCell && !mountain;
          return (
            <group key={`${c.x}-${c.y}`} position={[c.x + 0.5, 0, c.y + 0.5]}>
              <mesh
                position={[0, -0.1, 0]}
                onClick={clickable ? (e) => (e.stopPropagation(), onCell?.(c)) : undefined}
              >
                <boxGeometry args={[0.96, 0.2, 0.96]} />
                <meshStandardMaterial color={color} />
              </mesh>
              {mountain && (
                <mesh position={[0, 0.5, 0]}>
                  <coneGeometry args={[0.46, 1, 6]} />
                  <meshStandardMaterial color="#8a857c" flatShading />
                </mesh>
              )}
              {sanctum && (
                <group>
                  <mesh position={[0, 0.12, 0]}>
                    <cylinderGeometry args={[0.28, 0.34, 0.24, 12]} />
                    <meshStandardMaterial color="#c9c2b0" />
                  </mesh>
                  <mesh position={[0, 0.5, 0]}>
                    <octahedronGeometry args={[0.2]} />
                    <meshStandardMaterial color={isLit ? '#ffd23f' : '#7d7a70'} emissive={isLit ? '#ffb800' : '#000000'} emissiveIntensity={isLit ? 1 : 0} />
                  </mesh>
                </group>
              )}
              {board.fenceBetween(c, { x: c.x + 1, y: c.y }) && (
                <mesh position={[0.5, 0.25, 0]}>
                  <boxGeometry args={[0.08, 0.5, 1]} />
                  <meshStandardMaterial color="#8b5a2b" />
                </mesh>
              )}
              {board.fenceBetween(c, { x: c.x, y: c.y + 1 }) && (
                <mesh position={[0, 0.25, 0.5]}>
                  <boxGeometry args={[1, 0.5, 0.08]} />
                  <meshStandardMaterial color="#8b5a2b" />
                </mesh>
              )}
            </group>
          );
        })}
        {dangoAt && <Dango look={look} position={[dangoAt.x + 0.5, 0, dangoAt.y + 0.5]} scale={0.5} bounce />}
      </Canvas>
    </div>
  );
}

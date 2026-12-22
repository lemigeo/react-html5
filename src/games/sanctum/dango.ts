/** 당고 캐릭터의 모양·얼굴·색깔. 숫자는 서버(DB)에 저장되고 모든 플레이어에게 보인다. */
export interface Look {
  shape: number;
  face: number;
  color: number;
}

/** 서버(games/sanctum ShapeCount·FaceCount·ColorCount: 3/8/10)와 같아야 한다. */
export const SHAPES = ['구', '정육면체', '방석'] as const;
export const FACES = ['기본', '웃는 눈', '놀람', '졸림', '윙크', '화남', '반짝', '무표정'] as const;
export const COLORS = [
  { name: '분홍', hex: '#f6a8c4' },
  { name: '하양', hex: '#f7f3ea' },
  { name: '연두', hex: '#a9d98a' },
  { name: '하늘', hex: '#9bc9ee' },
  { name: '보라', hex: '#bba2e6' },
  { name: '노랑', hex: '#f4d86a' },
  { name: '주황', hex: '#f4a86a' },
  { name: '갈색', hex: '#b98a62' },
  { name: '민트', hex: '#8fdcc8' },
  { name: '빨강', hex: '#e8777a' },
] as const;

export const DEFAULT_LOOK: Look = { shape: 0, face: 0, color: 0 };

const inRange = (n: unknown, max: number) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < max;

export function validLook(l: Partial<Look>): l is Look {
  return inRange(l.shape, SHAPES.length) && inRange(l.face, FACES.length) && inRange(l.color, COLORS.length);
}

/** 서버가 보낸 캐릭터에서 모양을 꺼낸다. 범위를 벗어나면 기본 모양. */
export function lookOf(c: Partial<Look> | undefined): Look {
  const look = { shape: c?.shape ?? 0, face: c?.face ?? 0, color: c?.color ?? 0 };
  return validLook(look) ? look : DEFAULT_LOOK;
}

export const sameLook = (a: Look, b: Look) => a.shape === b.shape && a.face === b.face && a.color === b.color;

export function randomLook(random: () => number = Math.random): Look {
  return { shape: Math.floor(random() * SHAPES.length), face: Math.floor(random() * FACES.length), color: Math.floor(random() * COLORS.length) };
}

const KEY = 'dango.look';

/** 이 브라우저에 저장해 둔 모양(서버 저장 전에 보여 줄 초안). 없으면 undefined. */
export function loadLook(): Look | undefined {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<Look>;
    return validLook(parsed) ? { shape: parsed.shape, face: parsed.face, color: parsed.color } : undefined;
  } catch {
    return undefined;
  }
}

export function saveLook(look: Look): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch {
    // 저장소를 쓸 수 없어도 서버에는 저장된다
  }
}

let webgl: boolean | undefined;
/** 3D 를 그릴 수 있는 브라우저인가. 없으면 2D 칸 보드로 대신한다. */
export function hasWebGL(): boolean {
  if (webgl !== undefined) return webgl;
  try {
    if (typeof window === 'undefined' || typeof (window as unknown as { WebGL2RenderingContext?: unknown }).WebGL2RenderingContext === 'undefined') {
      return (webgl = false);
    }
    const canvas = document.createElement('canvas');
    webgl = !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    webgl = false;
  }
  return webgl;
}

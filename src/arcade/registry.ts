import { SandboxGame } from '../games/sandbox/SandboxGame';
import { SanctumGame } from '../games/sanctum/SanctumGame';
import type { ArcadeGame } from './types';

/** 아케이드에 붙어 있는 게임 목록(표시 순서). go-socket 의 games/games.go 와 같은 구조다. */
export const arcadeGames: ArcadeGame[] = [
  {
    id: 'sanctum',
    title: 'Sanctum',
    summary: 'N x N 지도에서 턴제로 싸웁니다. 한 칸 이동하고 스킬을 씁니다.',
    players: '2~6명',
    Screen: SanctumGame,
  },
  {
    id: 'sandbox',
    title: 'Sandbox',
    summary: '필드를 돌아다니는 기본 예제입니다.',
    players: '여러 명',
    Screen: SandboxGame,
  },
];

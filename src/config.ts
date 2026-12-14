/** IAM에 등록된 게임 서비스 코드. 대문자, 숫자, _ (2~50자) */
export const GAME_SERVICE = import.meta.env.VITE_GAME_SERVICE_CODE ?? 'GAME';

/** IAM API 경로. 개발 서버가 IAM_URL로 프록시한다. */
export const IAM_BASE_URL = import.meta.env.VITE_IAM_BASE_URL ?? '/api';

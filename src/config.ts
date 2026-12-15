/** IAM에 등록된 게임 서비스 코드. 대문자, 숫자, _ (2~50자) */
export const GAME_SERVICE = import.meta.env.VITE_GAME_SERVICE_CODE ?? 'GAME';

/** IAM API 경로. 개발 서버가 IAM_URL로 프록시한다. */
export const IAM_BASE_URL = import.meta.env.VITE_IAM_BASE_URL ?? '/api';

/**
 * go-socket 게이트웨이의 WebSocket 주소. 비워 두면 서버 없이 메모리 mock으로 동작한다.
 * `/ws` 처럼 경로만 쓰면 현재 페이지와 같은 출처로 접속하고, 개발 서버가 GATEWAY_URL 로 프록시한다.
 */
export const GAME_WS_URL: string = import.meta.env.VITE_GAME_WS_URL ?? '';

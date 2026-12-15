export class IamError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

export interface IamUser {
  id: string;
  email: string;
  emailVerified: boolean;
}

export interface Session {
  user: IamUser;
  /** 역할로 받은 서비스 코드 목록 */
  services: string[];
}

interface Tokens {
  accessToken: string;
  refreshToken: string;
}

interface Options {
  baseUrl: string;
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  fetch?: typeof fetch;
}

const STORAGE_KEY = 'iam.tokens';

export function createIamClient({ baseUrl, storage, fetch: fetchImpl = (...args) => fetch(...args) }: Options) {
  const readTokens = (): Tokens | null => {
    try {
      return JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null');
    } catch {
      return null;
    }
  };
  const writeTokens = (tokens: Tokens | null) => {
    if (tokens) storage.setItem(STORAGE_KEY, JSON.stringify(tokens));
    else storage.removeItem(STORAGE_KEY);
  };

  const send = async (path: string, method: string, body?: unknown, accessToken?: string) => {
    const response = await fetchImpl(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    const data = text ? JSON.parse(text) : undefined;
    if (!response.ok) throw new IamError(response.status, data?.error ?? 'unknown');
    return data;
  };

  // refresh token은 1회용이다. 같은 토큰으로 동시에 두 번 갱신하면 탈취로 판단해
  // 로그인 계열 전체가 폐기되므로 갱신은 한 번에 하나만 진행한다.
  let refreshing: Promise<Tokens> | null = null;
  const refresh = (): Promise<Tokens> => {
    refreshing ??= (async () => {
      const current = readTokens();
      if (!current) throw new IamError(401, 'unauthorized');
      try {
        const next: Tokens = await send('/auth/refresh', 'POST', { refreshToken: current.refreshToken });
        writeTokens({ accessToken: next.accessToken, refreshToken: next.refreshToken });
        return next;
      } catch (error) {
        // 서버가 토큰을 거절했을 때(400·401)만 지운다. 네트워크 오류와 5xx(재시작·프록시 502/503 등)는
        // 일시적일 수 있고 refresh token이 아직 유효하므로 남겨 둔다.
        if (error instanceof IamError && (error.status === 400 || error.status === 401)) writeTokens(null);
        throw error;
      }
    })().finally(() => {
      refreshing = null;
    });
    return refreshing;
  };

  /** access token(15분)이 만료되면 한 번 갱신해서 다시 시도한다. */
  const authed = async (path: string, method = 'GET', body?: unknown) => {
    const tokens = readTokens();
    if (!tokens) throw new IamError(401, 'unauthorized');
    try {
      return await send(path, method, body, tokens.accessToken);
    } catch (error) {
      if (!(error instanceof IamError) || error.status !== 401) throw error;
      const next = await refresh();
      return send(path, method, body, next.accessToken);
    }
  };

  const loadSession = async (): Promise<Session | null> => {
    if (!readTokens()) return null;
    try {
      const [user, services] = await Promise.all([authed('/me'), authed('/me/services')]);
      return { user, services };
    } catch (error) {
      if (error instanceof IamError && error.status === 401) return null;
      throw error;
    }
  };

  /** access token(JWT)의 만료까지 남은 초. 읽을 수 없으면 0 */
  const secondsLeft = (jwt: string): number => {
    try {
      const body = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const { exp } = JSON.parse(atob(body.padEnd(body.length + ((4 - (body.length % 4)) % 4), '=')));
      return typeof exp === 'number' ? exp - Date.now() / 1000 : 0;
    } catch {
      return 0;
    }
  };

  return {
    /** 지금 쓸 수 있는 access token. 만료가 1분 안이면 먼저 갱신한다(게임 서버에 넘기는 토큰용). */
    async accessToken(): Promise<string> {
      const tokens = readTokens();
      if (!tokens) throw new IamError(401, 'unauthorized');
      return secondsLeft(tokens.accessToken) > 60 ? tokens.accessToken : (await refresh()).accessToken;
    },
    /** 로그인한 사용자의 access token 으로 호출한다. 만료되면 갱신해서 한 번 다시 시도한다. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    request: (path: string, method = 'GET', body?: unknown): Promise<any> => authed(path, method, body),
    /** 로그인 없이 호출한다 (초대 링크 확인·수락). */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    anonymous: (path: string, method = 'GET', body?: unknown): Promise<any> => send(path, method, body),
    register: (email: string, password: string) => send('/auth/register', 'POST', { email, password }),
    verifyEmail: (token: string) => send('/auth/verify-email', 'POST', { token }),
    async login(email: string, password: string): Promise<Session> {
      const tokens: Tokens = await send('/auth/login', 'POST', { email, password });
      writeTokens({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
      const session = await loadSession();
      if (!session) throw new IamError(401, 'unauthorized');
      return session;
    },
    loadSession,
    async logout() {
      const tokens = readTokens();
      writeTokens(null);
      // 서버 폐기에 실패해도 이 기기에서는 로그아웃된 상태로 둔다.
      if (tokens) await send('/auth/logout', 'POST', { refreshToken: tokens.refreshToken }).catch(() => {});
    },
  };
}

export type IamClient = ReturnType<typeof createIamClient>;

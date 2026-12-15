import { describe, expect, it } from 'vitest';
import { createIamClient } from './iamClient';

type Handler = (path: string, init: RequestInit) => { status: number; body?: unknown };

function setup(handler: Handler) {
  const store = new Map<string, string>();
  const calls: string[] = [];
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  };
  const fetchFake = (async (url: string, init: RequestInit) => {
    const path = url.replace('/api', '');
    calls.push(`${init.method} ${path}`);
    const { status, body } = handler(path, init);
    return new Response(body === undefined ? null : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { store, calls, client: createIamClient({ baseUrl: '/api', storage, fetch: fetchFake }) };
}

const user = { id: 'u1', email: 'a@b.c', emailVerified: true };

describe('iamClient', () => {
  it('로그인하면 내 정보와 서비스 권한을 함께 돌려준다', async () => {
    const { client } = setup((path) => {
      if (path === '/auth/login') return { status: 200, body: { accessToken: 'a1', refreshToken: 'r1' } };
      if (path === '/me') return { status: 200, body: user };
      return { status: 200, body: ['GAME'] };
    });
    expect(await client.login('a@b.c', 'pw')).toEqual({ user, services: ['GAME'] });
  });

  it('오류 응답의 error 코드를 IamError로 던진다', async () => {
    const { client } = setup(() => ({ status: 403, body: { error: 'email_not_verified' } }));
    await expect(client.login('a@b.c', 'pw')).rejects.toMatchObject({ status: 403, code: 'email_not_verified' });
  });

  it('access token이 만료되면 갱신 후 한 번만 다시 시도한다', async () => {
    let expired = true;
    const { client, store, calls } = setup((path, init) => {
      if (path === '/auth/refresh') {
        expired = false;
        return { status: 200, body: { accessToken: 'a2', refreshToken: 'r2' } };
      }
      const token = (init.headers as Record<string, string>).Authorization;
      if (token === 'Bearer a1' && expired) return { status: 401, body: { error: 'unauthorized' } };
      return { status: 200, body: path === '/me' ? user : ['GAME'] };
    });
    store.set('iam.tokens', JSON.stringify({ accessToken: 'a1', refreshToken: 'r1' }));
    expect(await client.loadSession()).toEqual({ user, services: ['GAME'] });
    expect(calls.filter((call) => call.endsWith('/auth/refresh'))).toHaveLength(1);
    expect(JSON.parse(store.get('iam.tokens')!).refreshToken).toBe('r2');
  });

  it('갱신이 거절되면 저장된 토큰을 지우고 세션이 없는 것으로 본다', async () => {
    const { client, store } = setup((path) =>
      path === '/auth/refresh'
        ? { status: 401, body: { error: 'invalid_token' } }
        : { status: 401, body: { error: 'unauthorized' } },
    );
    store.set('iam.tokens', JSON.stringify({ accessToken: 'a1', refreshToken: 'r1' }));
    expect(await client.loadSession()).toBeNull();
    expect(store.has('iam.tokens')).toBe(false);
  });

  it('갱신 요청이 서버 오류(5xx)로 실패하면 토큰을 지우지 않는다', async () => {
    for (const status of [500, 502, 503]) {
      const { client, store } = setup((path) =>
        path === '/auth/refresh' ? { status, body: { error: 'unavailable' } } : { status: 401, body: { error: 'unauthorized' } },
      );
      store.set('iam.tokens', JSON.stringify({ accessToken: 'a1', refreshToken: 'r1' }));
      await expect(client.loadSession()).rejects.toMatchObject({ status });
      expect(JSON.parse(store.get('iam.tokens')!).refreshToken).toBe('r1');
    }
  });

  it('토큰이 없으면 서버를 부르지 않는다', async () => {
    const { client, calls } = setup(() => ({ status: 200 }));
    expect(await client.loadSession()).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

import { describe, expect, it } from 'vitest';
import { FakeGateway } from './fakeGateway';
import { connectGateway } from './gateway';
import { MsgId } from './proto';

describe('connectGateway', () => {
  it('평문 LOGIN_REQ 로 로그인하고 이후 패킷을 암호화해 주고받는다', async () => {
    const server = new FakeGateway();
    const gateway = await connectGateway({ url: 'ws://x/ws', token: 'iam-token', orgId: 'org-1', webSocket: server.factory });
    expect(server.url).toBe('ws://x/ws');
    expect(server.login?.token).toBe('iam-token');
    expect(server.login?.orgId).toBe('org-1');
    expect(server.login?.clientPub.length).toBe(32);

    const got: number[] = [];
    gateway.onMessage((id) => got.push(id)); // 로그인 직후 온 WELCOME_RES 도 받는다
    await new Promise((r) => setTimeout(r, 20));
    expect(got).toEqual([MsgId.WELCOME_RES]);

    await gateway.send(MsgId.LIST_ROOMS_REQ);
    await gateway.send(MsgId.HEARTBEAT_REQ, Uint8Array.from([0x08, 0x01]));
    await new Promise((r) => setTimeout(r, 20));
    expect(server.received.map((p) => p.id)).toEqual([MsgId.LIST_ROOMS_REQ]);
    expect(server.heartbeats).toHaveLength(1);
    gateway.close();
  });

  it('여러 번 보내도 순서가 지켜진다', async () => {
    const server = new FakeGateway();
    const gateway = await connectGateway({ url: 'ws://x/ws', token: 't', webSocket: server.factory });
    await Promise.all(Array.from({ length: 20 }, (_, i) => gateway.send(2000 + i)));
    await new Promise((r) => setTimeout(r, 50));
    expect(server.received.map((p) => p.id)).toEqual(Array.from({ length: 20 }, (_, i) => 2000 + i));
    gateway.close();
  });

  it('서버가 로그인을 거절하면 그 이유로 실패한다', async () => {
    const server = new FakeGateway();
    server.rejectLogin = '토큰이 올바르지 않습니다';
    await expect(connectGateway({ url: 'ws://x/ws', token: 'bad', webSocket: server.factory })).rejects.toThrow('토큰이 올바르지 않습니다');
  });

  it('응답이 없으면 시간 초과로 실패한다', async () => {
    const never = { binaryType: '', send: () => {}, close: () => {}, addEventListener: () => {} };
    await expect(connectGateway({ url: 'ws://x/ws', token: 't', timeoutMs: 30, webSocket: () => never })).rejects.toThrow('응답이 없습니다');
  });

  it('연결이 끊어지면 구독자에게 알리고 더 보낼 수 없다', async () => {
    const server = new FakeGateway();
    const gateway = await connectGateway({ url: 'ws://x/ws', token: 't', webSocket: server.factory });
    const reasons: string[] = [];
    gateway.onClose((r) => reasons.push(r));
    server.close();
    await new Promise((r) => setTimeout(r, 10));
    expect(reasons).toEqual(['연결이 끊어졌습니다.']);
    await expect(gateway.send(MsgId.LIST_ROOMS_REQ)).rejects.toThrow('끊어졌습니다');
  });
});

import { describe, expect, it } from 'vitest';
import { createMockClient } from './mockClient';

const user = { uid: 'u1', name: 'remi' };

describe('mockClient', () => {
  it('방을 만들면 입장 상태가 되고 목록에 보인다', async () => {
    const client = createMockClient(user);
    const room = await client.createRoom('room-a');
    expect(room.participants).toBe(1);
    expect(await client.listRooms()).toHaveLength(1);
  });

  it('마지막 참가자가 나가면 방이 목록에서 사라진다', async () => {
    const client = createMockClient(user);
    await client.createRoom('room-a');
    await client.leaveRoom();
    expect(await client.listRooms()).toHaveLength(0);
  });
});

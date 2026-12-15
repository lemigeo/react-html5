import type { GameClient, Id, Room, User } from './client';

/** 서버 없이 화면 흐름을 확인하기 위한 메모리 구현. */
export function createMockClient(user: User): GameClient {
  const rooms = new Map<Id, Room>();
  let joined: Id | null = null;
  let sequence = 0;

  const leave = () => {
    const room = joined ? rooms.get(joined) : undefined;
    joined = null;
    if (!room) return;
    room.participants -= 1;
    if (room.participants === 0) rooms.delete(room.id);
  };

  const join = (id: Id) => {
    const room = rooms.get(id);
    if (!room) throw new Error('방을 찾을 수 없습니다');
    if (joined !== id) {
      leave();
      room.participants += 1;
      joined = id;
    }
    return { ...room };
  };

  return {
    async listRooms() {
      return [...rooms.values()].map((room) => ({ ...room }));
    },
    async createRoom(name) {
      const trimmed = name.trim();
      if (!trimmed) throw new Error('방 이름을 입력하세요');
      const id = String(++sequence);
      rooms.set(id, { id, name: trimmed, ownerUid: user.uid, participants: 0 });
      return join(id);
    },
    async joinRoom(id) {
      return join(id);
    },
    async leaveRoom() {
      leave();
    },
  };
}

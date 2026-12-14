/** IAM 사용자 id(UUID)와 표시 이름(이메일). 서버의 bigint unsigned 값은 JS number 범위를 넘을 수 있어 문자열로 다룬다. */
export type Id = string;

export interface User {
  uid: Id;
  name: string;
}

export interface Room {
  id: Id;
  name: string;
  ownerUid: Id;
  participants: number;
}

/** 화면은 이 인터페이스만 사용한다. 통신 방식이 바뀌어도 구현체만 교체한다. */
export interface GameClient {
  listRooms(): Promise<Room[]>;
  createRoom(name: string): Promise<Room>;
  joinRoom(id: Id): Promise<Room>;
  leaveRoom(): Promise<void>;
}

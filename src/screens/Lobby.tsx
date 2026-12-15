import { useEffect, useState, type FormEvent } from 'react';
import type { GameClient, Room } from '../net/client';

interface Props {
  client: GameClient;
  onEnter: (room: Promise<Room>) => void;
}

export function Lobby({ client, onEnter }: Props) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [name, setName] = useState('');

  const refresh = () => client.listRooms().then(setRooms);

  useEffect(() => {
    void refresh();
  }, [client]);

  const create = (event: FormEvent) => {
    event.preventDefault();
    onEnter(client.createRoom(name));
  };

  return (
    <section>
      <h2>로비</h2>
      <form onSubmit={create}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="방 이름" />
        <button disabled={!name.trim()}>방 만들기</button>
        <button type="button" onClick={() => void refresh()}>새로고침</button>
      </form>
      {rooms.length === 0 ? (
        <p>열린 방이 없습니다.</p>
      ) : (
        <ul>
          {rooms.map((room) => (
            <li key={room.id}>
              {room.name} ({room.participants}명){' '}
              <button onClick={() => onEnter(client.joinRoom(room.id))}>입장</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import type { RoomInfo } from './protocol';

interface Props {
  rooms: () => Promise<RoomInfo[]>;
  onCreate: (name: string, maxPlayers: number) => void;
  onJoin: (id: string) => void;
}

/** 로비: 방 목록(LIST_ROOMS)과 방 만들기(CREATE_ROOM). 방은 2~6명. */
export function SanctumLobby({ rooms, onCreate, onJoin }: Props) {
  const [list, setList] = useState<RoomInfo[]>([]);
  const [name, setName] = useState('');
  const [max, setMax] = useState(4);

  const refresh = () => rooms().then(setList);
  useEffect(() => {
    void refresh();
  }, []);

  const create = (event: FormEvent) => {
    event.preventDefault();
    onCreate(name, max);
  };

  return (
    <section>
      <h3>로비</h3>
      <form onSubmit={create}>
        <input aria-label="방 이름" value={name} onChange={(e) => setName(e.target.value)} placeholder="방 이름" />{' '}
        <label>
          최대 인원{' '}
          <select value={max} onChange={(e) => setMax(Number(e.target.value))}>
            {[2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>{n}명</option>
            ))}
          </select>
        </label>{' '}
        <button disabled={!name.trim()}>방 만들기</button>{' '}
        <button type="button" onClick={() => void refresh()}>새로고침</button>
      </form>
      {list.length === 0 ? (
        <p>열린 방이 없습니다.</p>
      ) : (
        <ul>
          {list.map((r) => (
            <li key={r.id}>
              {r.name} ({r.players}/{r.maxPlayers}명) <button onClick={() => onJoin(r.id)}>입장</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

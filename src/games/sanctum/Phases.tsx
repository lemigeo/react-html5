import { useMemo, useState } from 'react';
import { Board, sameCell } from './board';
import { BoardView } from './BoardView';
import { clock, startsInText, waitingText } from './state';
import type { ActReq, Cell, Character, EndNoti, EndReason, Skill } from './protocol';
import { hasWebGL, lookOf } from './dango';
import { DangoRoster } from './Scene';
import { SKILL_ORDER, SKILLS } from './skills';
import { secondsLeft } from './useNow';
import type { LogEntry, SanctumState } from './state';

const name = (characters: Character[], id: string) => characters.find((c) => c.playerId === id)?.nickname ?? id;

export function CharacterList({ characters, me, turnPlayer }: { characters: Character[]; me: string; turnPlayer?: string }) {
  return (
    <ul className="chars" aria-label="캐릭터">
      {characters.map((c) => (
        <li key={c.playerId} data-alive={c.alive} data-turn={c.playerId === turnPlayer}>
          {c.nickname}
          {c.playerId === me ? ' (나)' : ''} <span className="hp" aria-hidden><span style={{ width: `${(100 * c.health) / c.maxHealth}%` }} /></span>{' '}
          {c.health}/{c.maxHealth}
          {c.luck !== undefined && ` · 운 ${(c.luck / 10).toFixed(1)}%`}
          {c.playerId === turnPlayer && ' ◀ 차례'}
        </li>
      ))}
    </ul>
  );
}

interface WaitingProps {
  state: SanctumState;
  now: number;
  onStart: () => void;
  onLeave: () => void;
}

/** 대기: 방장이 시작하거나 시간이 끝나면 시작한다(캐릭터 2명 이상). */
export function Waiting({ state, now, onStart, onLeave }: WaitingProps) {
  const room = state.room!;
  const owner = state.me === room.owner;
  const enough = room.characters.length >= room.minPlayers;
  return (
    <section>
      <h3>대기방</h3>
      <p>
        {room.characters.length}/{room.maxPlayers}명 · {secondsLeft(state.roomDeadline, now)}초 뒤 자동 시작
        {!enough && ` (${room.minPlayers}명 이상 필요)`}
      </p>
      {hasWebGL() && <DangoRoster characters={room.characters} me={state.me} />}
      <CharacterList characters={room.characters} me={state.me} turnPlayer={undefined} />
      <p>방장: {name(room.characters, room.owner)}</p>
      {owner && <button onClick={onStart} disabled={!enough}>지금 시작</button>}{' '}
      <button onClick={onLeave}>나가기</button>
    </section>
  );
}

interface LobbyWaitingProps {
  state: SanctumState;
  now: number;
  onStartGame: () => void;
  onLeave: () => void;
}

/** 로비의 대기방: 사람이 모일 때까지 기다리고, 방을 만든 사람이 게임을 시작하면 모두 게임 서버로 옮겨 간다. */
export function LobbyWaiting({ state, now, onStartGame, onLeave }: LobbyWaitingProps) {
  const { room, owner } = state.lobbyRoom!;
  const timed = state.lobbyDeadline > 0;
  const left = secondsLeft(state.lobbyDeadline, now);
  return (
    <section>
      <h3>대기방: {room.name}</h3>
      {timed && (
        <p role="timer" aria-label="게임 시작까지 남은 시간">
          <strong>{clock(left)}</strong> · {startsInText(left)}
        </p>
      )}
      <p>{room.players}/{room.maxPlayers}명 · {waitingText(owner, room.players, room.maxPlayers)}</p>
      {owner && <button onClick={onStartGame} disabled={room.players < room.maxPlayers}>게임 시작</button>}{' '}
      <button onClick={onLeave}>나가기</button>
    </section>
  );
}

interface PlacingProps {
  state: SanctumState;
  now: number;
  onPlace: (cell: Cell) => void;
  onLeave: () => void;
}

/** 배치: 산이 아닌 칸 중에서 시작 칸을 고른다. 고르지 않으면 서버가 정한다. */
export function Placing({ state, now, onPlace, onLeave }: PlacingProps) {
  const map = state.map;
  const [picked, setPicked] = useState<Cell | undefined>();
  if (!map) return <p>지도를 기다리는 중...</p>;
  const placed = state.position;
  return (
    <section>
      <h3>시작 칸 고르기</h3>
      <p>
        {secondsLeft(state.mapDeadline, now)}초 안에 시작할 칸을 고르세요. {placed ? '정했습니다. 다른 사람을 기다리는 중입니다.' : '다른 캐릭터의 위치는 보이지 않습니다.'}
      </p>
      <BoardView map={map} lit={[]} mine={placed} selected={picked} look={lookOf(state.room?.characters.find((c) => c.playerId === state.me))} onCell={placed ? undefined : setPicked} />
      <p>
        <button disabled={!picked || !!placed} onClick={() => picked && onPlace(picked)}>이 칸으로 정하기</button>{' '}
        <button onClick={onLeave}>나가기(기권)</button>
      </p>
    </section>
  );
}

function describe(entry: LogEntry, characters: Character[]): string {
  const who = name(characters, entry.actor);
  if (entry.skipped) return `턴 ${entry.turn}: ${who} 시간 초과로 넘어감`;
  const skill = entry.skill ? SKILLS[entry.skill].label : '';
  if (entry.hits.length === 0) return `턴 ${entry.turn}: ${who} ${skill} (맞은 캐릭터 없음)`;
  const hits = entry.hits
    .map((h) => `${name(characters, h.playerId)} -${h.damage}${h.critical ? ` 치명타 x${h.multiplier}` : ''}${h.dead ? ' 쓰러짐' : ''}`)
    .join(', ');
  return `턴 ${entry.turn}: ${who} ${skill} → ${hits}`;
}

interface PlayingProps {
  state: SanctumState;
  now: number;
  onAct: (req: ActReq) => void;
  onLeave: () => void;
}

/** 진행: 내 차례에 한 칸 이동(제자리 가능)하고 스킬을 하나 쓴다. 내 위치만 보인다. */
export function Playing({ state, now, onAct, onLeave }: PlayingProps) {
  const room = state.room!;
  const map = state.map;
  const board = useMemo(() => (map ? new Board(map) : undefined), [map]);
  const turn = state.turn;
  const me = room.characters.find((c) => c.playerId === state.me);
  const myTurn = !!turn && turn.playerId === state.me && !!me?.alive;
  const from = state.position;

  // 턴이 바뀌면 선택을 비운다.
  const [selection, setSelection] = useState<{ turn: number; move?: Cell; skill?: Skill; target?: Cell; pick: 'move' | 'target' }>({ turn: 0, pick: 'move' });
  const current = selection.turn === turn?.turn ? selection : { turn: turn?.turn ?? 0, pick: 'move' as const };
  const move = current.move ?? from;
  const set = (patch: Partial<typeof selection>) => setSelection({ ...current, ...patch, turn: turn?.turn ?? 0 });

  if (!map || !board) return <p>지도를 기다리는 중...</p>;

  const cooldowns = new Map(turn?.skills.map((s) => [s.skill, s.cooldown]));
  const options = myTurn && from && current.pick === 'move' ? [from, ...board.steps(from)] : undefined;
  const preview = myTurn && move && current.skill ? board.area(current.skill, move, current.target) : undefined;
  const ready = myTurn && !!move && !!current.skill && (current.skill !== 'smite' || (!!current.target && !sameCell(current.target, move)));

  const click = (cell: Cell) => {
    if (!myTurn || !from) return;
    if (current.pick === 'target') set({ target: cell });
    else if (board.canMove(from, cell)) set({ move: cell });
  };

  return (
    <section>
      <h3>진행</h3>
      <p aria-live="polite">
        {turn ? `턴 ${turn.turn}: ${name(room.characters, turn.playerId)}${myTurn ? ' (내 차례)' : ''} · ${state.turnDeadline > 0 ? `${secondsLeft(state.turnDeadline, now)}초` : '시간 제한 없음'}` : '시작하는 중...'}
        {' · '}게임 종료까지 {secondsLeft(state.roomDeadline, now)}초
      </p>
      <div className="play">
        <BoardView
          map={map}
          lit={state.lit}
          mine={from}
          look={lookOf(me)}
          selected={myTurn ? move : undefined}
          target={current.target}
          options={options}
          preview={preview}
          onCell={myTurn ? click : undefined}
        />
        <div>
          {hasWebGL() && <DangoRoster characters={room.characters} me={state.me} />}
          <CharacterList characters={room.characters} me={state.me} turnPlayer={turn?.playerId} />
          {me && !me.alive && <p>쓰러졌습니다. 로비로 나갈 수 있습니다.</p>}
          {myTurn && (
            <fieldset>
              <legend>내 차례</legend>
              <p>
                <button type="button" aria-pressed={current.pick === 'move'} onClick={() => set({ pick: 'move' })}>이동 칸 고르기</button>{' '}
                <button type="button" aria-pressed={current.pick === 'target'} disabled={current.skill !== 'smite'} onClick={() => set({ pick: 'target' })}>강타 대상 고르기</button>
              </p>
              {SKILL_ORDER.map((skill) => {
                const info = SKILLS[skill];
                const cd = cooldowns.get(skill) ?? 0;
                return (
                  <label key={skill} style={{ display: 'block' }}>
                    <input
                      type="radio"
                      name="skill"
                      checked={current.skill === skill}
                      disabled={cd > 0}
                      onChange={() => set({ skill, pick: skill === 'smite' ? 'target' : 'move', target: skill === 'smite' ? current.target : undefined })}
                    />{' '}
                    {info.label} — {info.summary}, 피해 {info.damage}
                    {cd > 0 ? ` (${cd}턴 뒤 사용 가능)` : ''}
                  </label>
                );
              })}
              {turn && turn.skills.every((s) => s.cooldown > 0) && <p>쓸 수 있는 스킬이 없습니다. 시간이 지나면 차례가 넘어갑니다.</p>}
              <p>
                <button disabled={!ready} onClick={() => move && current.skill && onAct({ move, skill: current.skill, target: current.skill === 'smite' ? current.target : undefined })}>행동 확정</button>
              </p>
            </fieldset>
          )}
          <ol className="log" aria-label="진행 기록">
            {state.log.slice(-8).map((e, i) => (
              <li key={`${e.turn}-${i}`}>{describe(e, room.characters)}</li>
            ))}
          </ol>
          <button onClick={onLeave}>{me?.alive ? '나가기(기권)' : '로비로'}</button>
        </div>
      </div>
    </section>
  );
}

const REASONS: Record<EndReason, string> = {
  last_standing: '한 명만 남았습니다.',
  time_up: '시간이 끝났습니다.',
  abandoned: '모두 나갔습니다.',
  not_enough_players: '인원이 모자라 시작하지 못했습니다.',
};

/** 결과: 살아남은 캐릭터는 보상(게임 머니)을 받고, 체력이 가장 많은 캐릭터가 승자다. */
export function Result({ end, me, onClose }: { end: EndNoti; me: string; onClose: () => void }) {
  return (
    <section>
      <h3>결과</h3>
      <p>{REASONS[end.reason]}</p>
      {end.results.length > 0 && (
        <table>
          <thead>
            <tr><th>캐릭터</th><th>체력</th><th>보상</th><th>보유 게임 머니</th><th /></tr>
          </thead>
          <tbody>
            {end.results.map((r) => (
              <tr key={r.playerId}>
                <td>{r.nickname}{r.playerId === me ? ' (나)' : ''}</td>
                <td>{r.alive ? r.health : '쓰러짐'}</td>
                <td>+{r.reward}</td>
                <td>{r.money}</td>
                <td>{r.winner ? '승자' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p><button onClick={onClose}>로비로</button></p>
    </section>
  );
}

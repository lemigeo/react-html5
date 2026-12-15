import { describe, expect, it } from 'vitest';
import { decode, encode, type Schema } from './protobuf';
import * as proto from './proto';
import golden from './proto.golden.json';

// proto.golden.json 은 proto/game.proto(go-socket)를 실제 protoc로 컴파일한 Python 라이브러리로 만든 것이다.
// 바이트까지 같아야 서버(Go)와 주고받을 수 있다.
const BYTES_FIELDS = new Set(['clientPub', 'serverPub']);
const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));

function revive(value: unknown, key = ''): unknown {
  if (Array.isArray(value)) return value.map((v) => revive(v));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, revive(v, k)]));
  return BYTES_FIELDS.has(key) ? fromBase64(value as string) : value;
}

describe('protobuf 코덱은 protoc 가 만든 바이트와 같다', () => {
  for (const [i, c] of (golden as { schema: string; json: object; hex: string }[]).entries()) {
    const schema = (proto as unknown as Record<string, Schema>)[c.schema];
    it(`${i}: ${c.schema} 인코딩`, () => {
      expect(hex(encode(schema, revive(c.json) as Record<string, unknown>))).toBe(c.hex);
    });
    it(`${i}: ${c.schema} 디코딩`, () => {
      expect(decode(schema, fromHex(c.hex))).toMatchObject(revive(c.json) as object);
    });
  }

  it('모르는 필드는 건너뛰고, 없는 필드는 기본값이다', () => {
    // 필드 15(varint), 필드 14(문자열)를 앞에 붙인다
    const extra = Uint8Array.from([0x78, 0x01, 0x72, 0x02, 0x61, 0x62]);
    const body = encode(proto.WelcomeRes, { playerId: '9' });
    const out = decode<{ playerId: string }>(proto.WelcomeRes, new Uint8Array([...extra, ...body]));
    expect(out.playerId).toBe('9');
    expect(decode<{ x: number; y: number }>(proto.Cell, new Uint8Array(0))).toEqual({ x: 0, y: 0 });
  });

  it('잘린 입력은 예외다', () => {
    expect(() => decode(proto.RoomInfo, Uint8Array.from([0x0a, 0x05, 0x61]))).toThrow();
    expect(() => decode(proto.RoomInfo, Uint8Array.from([0x08]))).toThrow();
  });
});

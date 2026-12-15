import { describe, expect, it } from 'vitest';
import { encodePlain, encodeSealed, PacketReader } from './framing';
import { Handshake } from './secure';
import golden from './secure.golden.json';

// secure.golden.json 은 go-socket 의 internal/secure·internal/packet 을 실제로 실행해 만든 것이다:
// 고정 키 쌍으로 키를 파생하고(HKDF), 패킷 몇 개를 봉인한 결과다.
const fromHex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');

async function ciphers() {
  const handshake = await Handshake.fromRawPrivate(fromHex(golden.clientPriv), fromHex(golden.clientPub));
  expect(hex(handshake.publicKey)).toBe(golden.clientPub);
  return handshake.finish(fromHex(golden.serverPub));
}

describe('Go 서버와 같은 암호화', () => {
  it('클라이언트→서버 패킷이 Go가 만든 바이트와 같다(카운터 0, 1)', async () => {
    const { send } = await ciphers();
    for (const p of golden.c2s) expect(hex(await encodeSealed(send, p.id, fromHex(p.payload)))).toBe(p.sealed);
  });

  it('서버→클라이언트 패킷을 복호화한다', async () => {
    const { recv } = await ciphers();
    const reader = new PacketReader();
    reader.setCipher(recv);
    for (const p of golden.s2c) {
      reader.push(fromHex(p.sealed));
      const packet = await reader.next();
      expect(packet?.id).toBe(p.id);
      expect(hex(packet!.payload)).toBe(p.payload);
    }
    expect(await reader.next()).toBeNull();
  });

  it('여러 패킷이 한 덩어리로 오거나 한 패킷이 쪼개져 와도 잘라 낸다', async () => {
    const { recv } = await ciphers();
    const reader = new PacketReader();
    reader.setCipher(recv);
    const all = new Uint8Array([...fromHex(golden.s2c[0].sealed), ...fromHex(golden.s2c[1].sealed)]);
    reader.push(all.slice(0, 10)); // 첫 패킷 중간까지
    expect(await reader.next()).toBeNull();
    reader.push(all.slice(10, golden.s2c[0].sealed.length / 2 + 5)); // 첫 패킷 끝 + 둘째 패킷 일부
    expect((await reader.next())?.id).toBe(1001);
    expect(await reader.next()).toBeNull();
    reader.push(all.slice(golden.s2c[0].sealed.length / 2 + 5));
    expect((await reader.next())?.id).toBe(1011);
  });

  it('변조하거나 순서가 어긋난 패킷은 거절한다', async () => {
    const { recv } = await ciphers();
    const reader = new PacketReader();
    reader.setCipher(recv);
    const tampered = fromHex(golden.s2c[0].sealed);
    tampered[tampered.length - 1] ^= 1;
    reader.push(tampered);
    await expect(reader.next()).rejects.toThrow('authentication');

    const { recv: other } = await ciphers();
    const second = new PacketReader();
    second.setCipher(other);
    second.push(fromHex(golden.s2c[1].sealed)); // 카운터 0 으로 열려고 하면 실패
    await expect(second.next()).rejects.toThrow();
  });

  it('로그인 전 평문 패킷의 길이·ID 형식', async () => {
    expect(hex(encodePlain(1, Uint8Array.from([0x0a, 0x01, 0x78])))).toBe(golden.plain);
    const reader = new PacketReader();
    reader.push(fromHex(golden.plain));
    expect(await reader.next()).toEqual({ id: 1, payload: Uint8Array.from([0x0a, 0x01, 0x78]) });
  });

  it('너무 큰 길이와 잘못된 길이는 거절한다', async () => {
    const reader = new PacketReader();
    reader.push(Uint8Array.from([0x7f, 0xff, 0xff, 0xff, 0, 1]));
    await expect(reader.next()).rejects.toThrow('too large');
    const small = new PacketReader();
    small.push(Uint8Array.from([0, 0, 0, 1, 0]));
    await expect(small.next()).rejects.toThrow('bad length');
  });
});

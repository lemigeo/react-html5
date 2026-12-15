// go-socket internal/packet 의 TS 구현.
//   평문:   | length u32 | msg_id u16 | payload |            length = 2 + payload
//   암호화: | length u32 | AES-GCM( msg_id u16 | payload ) |  length = 암호문 길이(태그 16 포함), 헤더가 aad
// 모두 빅엔디안. WebSocket 메시지는 패킷 경계와 맞지 않을 수 있으므로 받은 바이트를 이어 붙여 자른다.
import { concat, OVERHEAD, type Cipher } from './secure';

export const MAX_BODY = 1 << 20;

export interface Packet {
  id: number;
  payload: Uint8Array;
}

const header = (length: number) => {
  const h = new Uint8Array(4);
  new DataView(h.buffer).setUint32(0, length, false);
  return h;
};

export function encodePlain(id: number, payload: Uint8Array = new Uint8Array(0)): Uint8Array<ArrayBuffer> {
  const body = new Uint8Array(2 + payload.length);
  new DataView(body.buffer).setUint16(0, id, false);
  body.set(payload, 2);
  return concat(header(body.length), body);
}

export async function encodeSealed(cipher: Cipher, id: number, payload: Uint8Array = new Uint8Array(0)): Promise<Uint8Array<ArrayBuffer>> {
  const body = new Uint8Array(2 + payload.length);
  new DataView(body.buffer).setUint16(0, id, false);
  body.set(payload, 2);
  const head = header(body.length + OVERHEAD);
  return concat(head, await cipher.seal(body, head));
}

/** 바이트 스트림에서 패킷을 잘라 낸다. 로그인이 끝나면 setCipher 로 암호화 모드로 바꾼다. */
export class PacketReader {
  private buf: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  private cipher: Cipher | null = null;

  push(chunk: Uint8Array) {
    this.buf = this.buf.length === 0 ? Uint8Array.from(chunk) : concat(this.buf, chunk);
  }

  setCipher(cipher: Cipher) {
    this.cipher = cipher;
  }

  /** 다음 패킷을 돌려주고, 아직 다 오지 않았으면 null. 잘못된 스트림이면 예외(연결을 끊어야 한다). */
  async next(): Promise<Packet | null> {
    if (this.buf.length < 4) return null;
    const view = new DataView(this.buf.buffer, this.buf.byteOffset, this.buf.length);
    const length = view.getUint32(0, false);
    if (this.cipher) {
      if (length < 2 + OVERHEAD) throw new Error('packet: bad length');
      if (length > MAX_BODY + OVERHEAD) throw new Error('packet: too large');
    } else {
      if (length < 2) throw new Error('packet: bad length');
      if (length > MAX_BODY) throw new Error('packet: too large');
    }
    if (this.buf.length < 4 + length) return null;
    const head = this.buf.slice(0, 4);
    let body: Uint8Array = this.buf.slice(4, 4 + length);
    this.buf = this.buf.slice(4 + length);
    if (this.cipher) body = await this.cipher.open(body, head);
    return { id: new DataView(body.buffer, body.byteOffset, body.length).getUint16(0, false), payload: body.slice(2) };
  }
}

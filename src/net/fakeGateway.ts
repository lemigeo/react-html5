// 테스트용 가짜 게이트웨이: 진짜 게이트웨이처럼 평문 LOGIN_REQ → LOGIN_RES → 암호화된 패킷 흐름을 따른다.
// 브라우저의 WebSocket 대신 gateway.ts 가 쓰는 WebSocketFactory 로 끼워 넣는다.
import { decode, encode, type Schema } from './protobuf';
import { encodePlain, encodeSealed, PacketReader } from './framing';
import { ErrorRes, LoginReq, LoginRes, MsgId, WelcomeRes } from './proto';
import { acceptHandshake, type Cipher } from './secure';
import type { WebSocketFactory, WebSocketLike } from './gateway';

type Listener = (event: { data?: ArrayBuffer }) => void;

export interface Received {
  id: number;
  payload: Uint8Array;
}

export class FakeGateway {
  readonly received: Received[] = [];
  /** HEARTBEAT_REQ 는 주기적으로 끼어들어 순서 검사를 흐리므로 따로 모은다 */
  readonly heartbeats: Received[] = [];
  login: { token: string; orgId: string; clientPub: Uint8Array } | null = null;
  url = '';
  /** 로그인을 거절하며 보낼 메시지 */
  rejectLogin?: string;
  /** 로그인 뒤 WELCOME_RES 로 알려 줄 플레이어 ID. null 이면 보내지 않는다. */
  welcome: string | null = '1042';
  /** 클라이언트가 보낸 패킷마다 불린다 */
  onPacket: (packet: Received) => void = () => {};

  private listeners: Record<string, Listener[]> = { open: [], message: [], close: [], error: [] };
  private sendCipher: Cipher | null = null;
  private reader = new PacketReader();
  private chain: Promise<void> = Promise.resolve();
  private closed = false;

  readonly factory: WebSocketFactory = (url) => {
    this.url = url;
    const socket: WebSocketLike = {
      binaryType: 'blob',
      send: (data) => {
        this.reader.push(data);
        this.chain = this.chain.then(() => this.drain()).catch(() => this.close());
      },
      close: () => this.close(),
      addEventListener: (type, listener) => void this.listeners[type].push(listener),
    };
    setTimeout(() => this.emit('open', {}), 0);
    return socket;
  };

  private emit(type: string, event: { data?: ArrayBuffer }) {
    for (const l of this.listeners[type]) l(event);
  }

  private deliver(bytes: Uint8Array) {
    if (!this.closed) this.emit('message', { data: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer });
  }

  /** 서버가 연결을 끊는다 */
  close() {
    if (this.closed) return;
    this.closed = true;
    this.emit('close', {});
  }

  private async drain() {
    for (;;) {
      const packet = await this.reader.next();
      if (!packet) return;
      if (!this.sendCipher) {
        if (packet.id !== MsgId.LOGIN_REQ) throw new Error('first packet must be LOGIN_REQ');
        const req = decode<{ token: string; orgId: string; clientPub: Uint8Array }>(LoginReq, packet.payload);
        this.login = req;
        if (this.rejectLogin !== undefined) {
          this.deliver(encodePlain(MsgId.ERROR_RES, encode(ErrorRes, { code: 3, message: this.rejectLogin })));
          this.close();
          return;
        }
        const { serverPub, send, recv } = await acceptHandshake(req.clientPub);
        this.sendCipher = send;
        this.reader.setCipher(recv);
        this.deliver(encodePlain(MsgId.LOGIN_RES, encode(LoginRes, { serverPub })));
        if (this.welcome !== null) await this.push(MsgId.WELCOME_RES, encode(WelcomeRes, { playerId: this.welcome }));
        continue;
      }
      (packet.id === MsgId.HEARTBEAT_REQ ? this.heartbeats : this.received).push(packet);
      this.onPacket(packet);
    }
  }

  /** 서버가 클라이언트에게 패킷을 보낸다 */
  async push(id: number, payload: Uint8Array = new Uint8Array(0)) {
    this.deliver(await encodeSealed(this.sendCipher!, id, payload));
  }

  pushMessage(id: number, schema: Schema, message: Record<string, unknown>) {
    return this.push(id, encode(schema, message));
  }

  /** 받은 패킷 중 이 ID 의 것을 디코딩한다 */
  all<T = Record<string, unknown>>(id: number, schema?: Schema): T[] {
    return this.received.filter((p) => p.id === id).map((p) => (schema ? decode<T>(schema, p.payload) : (p.payload as unknown as T)));
  }
}

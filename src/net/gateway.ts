// 게이트웨이(go-socket)에 WebSocket(/ws)으로 접속해 로그인하고, 이후 패킷을 암호화해 주고받는다.
//   1. LOGIN_REQ{token, client_pub, org_id} 를 평문으로 보낸다(첫 패킷, 이 응답 전에 다른 패킷을 보내면 안 됨).
//   2. 서버가 LOGIN_RES{server_pub} 를 평문으로 답한다. 실패하면 ERROR_RES 를 보내고 연결을 닫는다.
//   3. 이 뒤의 모든 패킷(양방향)은 AES-GCM 으로 암호화된다. WELCOME_RES 부터 암호화되어 온다.
import { decode, encode, type Schema } from './protobuf';
import { encodePlain, encodeSealed, PacketReader } from './framing';
import { ErrorRes, LoginReq, LoginRes, MsgId } from './proto';
import { Handshake, type Cipher } from './secure';

export interface WebSocketLike {
  binaryType: string;
  send(data: Uint8Array<ArrayBuffer>): void;
  close(): void;
  addEventListener(type: 'open' | 'message' | 'close' | 'error', listener: (event: any) => void): void; // eslint-disable-line @typescript-eslint/no-explicit-any
}

export type WebSocketFactory = (url: string) => WebSocketLike;

export interface Gateway {
  /** 암호화해서 보낸다. 호출 순서대로 나간다. */
  send(id: number, payload?: Uint8Array): Promise<void>;
  sendMessage(id: number, schema: Schema, message: Record<string, unknown>): Promise<void>;
  /** 받은 패킷을 전달받는다. 첫 구독 전에 온 패킷은 모아 두었다가 구독할 때 한꺼번에 준다. */
  onMessage(listener: (id: number, payload: Uint8Array) => void): () => void;
  onClose(listener: (reason: string) => void): () => void;
  close(): void;
}

export interface ConnectOptions {
  url: string;
  token: string;
  orgId?: string;
  /** 로그인(연결 + 키 교환) 제한 시간. 서버는 10초 안에 로그인하지 않으면 끊는다. */
  timeoutMs?: number;
  webSocket?: WebSocketFactory;
}

const toBytes = (data: unknown): Uint8Array | null => {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return null;
};

export async function connectGateway(options: ConnectOptions): Promise<Gateway> {
  const factory: WebSocketFactory = options.webSocket ?? ((url) => new WebSocket(url));
  const handshake = await Handshake.create();
  console.info('[gateway] 연결 시도:', options.url);
  const socket = factory(options.url);
  socket.binaryType = 'arraybuffer';

  const reader = new PacketReader();
  let sendCipher: Cipher | null = null;
  let closed = false;
  const messageListeners = new Set<(id: number, payload: Uint8Array) => void>();
  const closeListeners = new Set<(reason: string) => void>();
  const backlog: { id: number; payload: Uint8Array }[] = [];
  let sendChain: Promise<void> = Promise.resolve();

  let failLogin: (error: Error) => void = () => {};
  let finishLogin: () => void = () => {};
  const loggedIn = new Promise<void>((resolve, reject) => {
    finishLogin = resolve;
    failLogin = reject;
  });
  let loginDone = false;

  const shutdown = (reason: string) => {
    if (closed) return;
    closed = true;
    console.warn('[gateway] 연결 종료:', reason, loginDone ? '(로그인 후)' : '(로그인 전)');
    if (!loginDone) failLogin(new Error(reason));
    for (const l of closeListeners) l(reason);
    try {
      socket.close();
    } catch {
      /* 이미 닫힘 */
    }
  };

  const dispatch = (id: number, payload: Uint8Array) => {
    if (messageListeners.size === 0) backlog.push({ id, payload });
    for (const l of messageListeners) l(id, payload);
  };

  // 받은 바이트는 한 번에 하나씩 순서대로 처리한다(복호화가 비동기라서 겹치면 순서가 깨진다).
  let draining: Promise<void> = Promise.resolve();
  const drain = async () => {
    for (;;) {
      const packet = await reader.next();
      if (!packet) return;
      if (!sendCipher) {
        // 로그인 전: LOGIN_RES 또는 ERROR_RES (평문)
        if (packet.id === MsgId.ERROR_RES) {
          const error = decode<{ message: string }>(ErrorRes, packet.payload);
          throw new Error(error.message || '로그인에 실패했습니다.');
        }
        if (packet.id !== MsgId.LOGIN_RES) throw new Error('unexpected packet before login');
        const { serverPub } = decode<{ serverPub: Uint8Array }>(LoginRes, packet.payload);
        const { send, recv } = await handshake.finish(serverPub);
        sendCipher = send;
        reader.setCipher(recv);
        loginDone = true;
        finishLogin();
        continue;
      }
      dispatch(packet.id, packet.payload);
    }
  };

  socket.addEventListener('message', (event) => {
    const chunk = toBytes(event.data);
    if (!chunk) return shutdown('텍스트 메시지는 지원하지 않습니다.');
    reader.push(chunk);
    draining = draining.then(drain).catch((error: Error) => shutdown(error.message));
  });
  // 서버가 ERROR_RES 를 보내고 바로 끊으면 close 가 먼저 처리될 수 있다. 받은 패킷을 다 처리한 뒤에 닫아야 이유가 전달된다.
  socket.addEventListener('open', () => console.info('[gateway] 소켓 열림:', options.url));
  socket.addEventListener('close', (event) => {
    // 1006 은 연결 자체가 안 됐다는 뜻(주소·포트·프록시·출처 검사). 서버가 이유를 보냈으면 reason 에 있다.
    console.warn('[gateway] 소켓 닫힘:', { url: options.url, code: event.code, reason: event.reason, wasClean: event.wasClean });
  });
  socket.addEventListener('error', () => console.warn('[gateway] 소켓 오류: 연결하지 못했거나 끊어졌습니다.', options.url));
  socket.addEventListener('close', () => void draining.then(() => shutdown(loginDone ? '연결이 끊어졌습니다.' : '게이트웨이에 연결하지 못했습니다.')));
  socket.addEventListener('error', () => void draining.then(() => shutdown(loginDone ? '연결 오류가 발생했습니다.' : '게이트웨이에 연결하지 못했습니다.')));

  const opened = new Promise<void>((resolve) => socket.addEventListener('open', () => resolve()));
  const timeout = setTimeout(() => shutdown('게이트웨이 응답이 없습니다.'), options.timeoutMs ?? 10_000);
  try {
    await Promise.race([opened, loggedIn]);
    if (!closed) {
      const login = encode(LoginReq, { token: options.token, clientPub: handshake.publicKey, orgId: options.orgId ?? '' });
      socket.send(encodePlain(MsgId.LOGIN_REQ, login));
    }
    await loggedIn;
  } finally {
    clearTimeout(timeout);
  }

  const gateway: Gateway = {
    send(id, payload) {
      const task = sendChain.then(async () => {
        if (closed || !sendCipher) throw new Error('연결이 끊어졌습니다.');
        socket.send(await encodeSealed(sendCipher, id, payload));
      });
      sendChain = task.catch(() => {});
      return task;
    },
    sendMessage(id, schema, message) {
      return gateway.send(id, encode(schema, message));
    },
    onMessage(listener) {
      messageListeners.add(listener);
      for (const m of backlog.splice(0)) listener(m.id, m.payload);
      return () => void messageListeners.delete(listener);
    },
    onClose(listener) {
      closeListeners.add(listener);
      return () => void closeListeners.delete(listener);
    },
    close: () => shutdown('연결을 닫았습니다.'),
  };
  return gateway;
}

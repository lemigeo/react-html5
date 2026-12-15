// go-socket internal/secure 의 클라이언트 쪽 구현: 연결마다 임시 X25519 키 교환,
// HKDF-SHA256으로 방향별 AES-128 키 2개, 패킷마다 AES-128-GCM(nonce는 패킷 카운터).
// Web Crypto만 쓴다(X25519는 Chrome 133+, Firefox 130+, Safari 17+).

export const PUBLIC_KEY_SIZE = 32;
export const OVERHEAD = 16; // GCM 태그

const subtle = (): SubtleCrypto => {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error('이 브라우저는 암호화(Web Crypto)를 지원하지 않습니다. https 또는 localhost 에서 여세요.');
  return s;
};

const bytes = (data: Uint8Array): Uint8Array<ArrayBuffer> => Uint8Array.from(data);

export const concat = (...parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

/** 한 방향의 암호. nonce는 12바이트 중 앞 4바이트가 0이고 뒤 8바이트가 빅엔디안 패킷 카운터다. */
export class Cipher {
  private counter = 0;

  constructor(private readonly key: CryptoKey) {}

  private nonce(): Uint8Array<ArrayBuffer> {
    const n = new Uint8Array(12);
    new DataView(n.buffer).setBigUint64(4, BigInt(this.counter), false);
    return n;
  }

  /**
   * 암호화해 (암호문 + 태그)를 돌려준다. 카운터는 호출 시점에 정해지므로 호출 순서가 전송 순서여야 한다.
   * aad는 인증만 하는 데이터(패킷 길이 헤더)다.
   */
  seal(plaintext: Uint8Array, aad: Uint8Array): Promise<Uint8Array> {
    const iv = this.nonce();
    this.counter++;
    return subtle()
      .encrypt({ name: 'AES-GCM', iv, additionalData: bytes(aad), tagLength: 128 }, this.key, bytes(plaintext))
      .then((out) => new Uint8Array(out));
  }

  /** 복호화한다. 인증에 실패하면(변조·순서 어긋남) 거절하고, 그 연결은 더 쓸 수 없다. */
  async open(ciphertext: Uint8Array, aad: Uint8Array): Promise<Uint8Array> {
    const iv = this.nonce();
    try {
      const out = await subtle().decrypt({ name: 'AES-GCM', iv, additionalData: bytes(aad), tagLength: 128 }, this.key, bytes(ciphertext));
      this.counter++;
      return new Uint8Array(out);
    } catch {
      throw new Error('secure: message authentication failed');
    }
  }
}

const info = (text: string) => new TextEncoder().encode(text);

async function deriveCiphers(shared: Uint8Array, clientPub: Uint8Array, serverPub: Uint8Array) {
  const ikm = await subtle().importKey('raw', bytes(shared), 'HKDF', false, ['deriveBits']);
  const salt = bytes(concat(clientPub, serverPub));
  const cipherFor = async (label: string) => {
    const bits = await subtle().deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: bytes(info(label)) }, ikm, 128);
    return new Cipher(await subtle().importKey('raw', bits, 'AES-GCM', false, ['encrypt', 'decrypt']));
  };
  return { send: await cipherFor('go-socket v1 client->server'), recv: await cipherFor('go-socket v1 server->client') };
}

/** 클라이언트 쪽 키 교환. 연결마다 하나 만들고, publicKey를 LoginReq에 실어 보낸 뒤 LoginRes의 서버 키로 finish 한다. */
export class Handshake {
  private constructor(
    private readonly privateKey: CryptoKey,
    readonly publicKey: Uint8Array,
  ) {}

  static async create(): Promise<Handshake> {
    const pair = (await subtle().generateKey({ name: 'X25519' }, true, ['deriveBits'])) as CryptoKeyPair;
    const raw = new Uint8Array(await subtle().exportKey('raw', pair.publicKey));
    return new Handshake(pair.privateKey, raw);
  }

  /** 테스트용: 정해진 키로 만든다(Go 쪽 테스트 벡터와 맞춰 보기 위함). */
  static async fromRawPrivate(privateRaw: Uint8Array, publicRaw: Uint8Array): Promise<Handshake> {
    // PKCS#8 (RFC 8410): X25519 개인키는 고정 접두 + 32바이트
    const prefix = Uint8Array.from([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x6e, 0x04, 0x22, 0x04, 0x20]);
    const key = await subtle().importKey('pkcs8', bytes(concat(prefix, privateRaw)), { name: 'X25519' }, false, ['deriveBits']);
    return new Handshake(key, publicRaw);
  }

  async finish(serverPub: Uint8Array): Promise<{ send: Cipher; recv: Cipher }> {
    if (serverPub.length !== PUBLIC_KEY_SIZE) throw new Error('secure: invalid public key');
    const peer = await subtle().importKey('raw', bytes(serverPub), { name: 'X25519' }, false, []);
    const shared = new Uint8Array(await subtle().deriveBits({ name: 'X25519', public: peer }, this.privateKey, 256));
    return deriveCiphers(shared, this.publicKey, serverPub);
  }
}

/**
 * 서버 쪽 키 교환(go-socket secure.Accept 와 같다). 실제 서버는 Go 이고 이 함수는 테스트용 가짜 서버가 쓴다.
 * send 는 서버가 보내는 방향(서버→클라이언트), recv 는 클라이언트가 보내는 방향이다.
 */
export async function acceptHandshake(clientPub: Uint8Array): Promise<{ serverPub: Uint8Array; send: Cipher; recv: Cipher }> {
  const pair = (await subtle().generateKey({ name: 'X25519' }, true, ['deriveBits'])) as CryptoKeyPair;
  const serverPub = new Uint8Array(await subtle().exportKey('raw', pair.publicKey));
  const peer = await subtle().importKey('raw', bytes(clientPub), { name: 'X25519' }, false, []);
  const shared = new Uint8Array(await subtle().deriveBits({ name: 'X25519', public: peer }, pair.privateKey, 256));
  const { send, recv } = await deriveCiphers(shared, clientPub, serverPub);
  return { serverPub, send: recv, recv: send };
}

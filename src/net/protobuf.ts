// 필요한 만큼만 구현한 protobuf(proto3) 인코더/디코더. 스키마(proto.ts)를 따라 일반 객체와 바이트를 오간다.
// 지원: string, bytes, bool, int32/uint32/int64/uint64, float, enum(int32), 중첩 메시지, repeated(비패킹 메시지·문자열).
// 모르는 필드는 건너뛴다. 값이 기본값(0, '', false, 빈 bytes)이면 인코딩에서 생략한다(proto3와 같음).

export type Scalar = 'string' | 'bytes' | 'bool' | 'int32' | 'uint32' | 'int64' | 'uint64' | 'float' | 'enum';

export interface Field {
  no: number;
  name: string;
  type: Scalar | Schema;
  repeated?: boolean;
}

export interface Schema {
  readonly fields: readonly Field[];
}

export const schema = (...fields: Field[]): Schema => ({ fields: [...fields].sort((a, b) => a.no - b.no) });
export const f = (no: number, name: string, type: Scalar | Schema, repeated = false): Field => ({ no, name, type, repeated });

const enc = new TextEncoder();
const dec = new TextDecoder();

// wire type: 0 varint, 1 fixed64, 2 length-delimited, 5 fixed32
const wireOf = (type: Scalar | Schema): number => {
  if (typeof type !== 'string') return 2;
  switch (type) {
    case 'string':
    case 'bytes':
      return 2;
    case 'float':
      return 5;
    default:
      return 0;
  }
};

class Writer {
  private bytes: number[] = [];

  varint(value: bigint) {
    let v = BigInt.asUintN(64, value);
    while (v > 0x7fn) {
      this.bytes.push(Number(v & 0x7fn) | 0x80);
      v >>= 7n;
    }
    this.bytes.push(Number(v));
  }

  tag(no: number, wire: number) {
    this.varint(BigInt(no * 8 + wire));
  }

  raw(data: ArrayLike<number>) {
    for (let i = 0; i < data.length; i++) this.bytes.push(data[i]);
  }

  finish(): Uint8Array {
    return Uint8Array.from(this.bytes);
  }
}

const isDefault = (v: unknown): boolean => v === undefined || v === null || v === '' || v === 0 || v === false || (v instanceof Uint8Array && v.length === 0);

function writeValue(w: Writer, field: Field, value: unknown, force: boolean) {
  const type = field.type;
  if (typeof type !== 'string') {
    const body = encode(type, value as Record<string, unknown>);
    w.tag(field.no, 2);
    w.varint(BigInt(body.length));
    w.raw(body);
    return;
  }
  if (!force && isDefault(value)) return;
  switch (type) {
    case 'string': {
      const body = enc.encode(value as string);
      w.tag(field.no, 2);
      w.varint(BigInt(body.length));
      w.raw(body);
      return;
    }
    case 'bytes': {
      const body = value as Uint8Array;
      w.tag(field.no, 2);
      w.varint(BigInt(body.length));
      w.raw(body);
      return;
    }
    case 'bool':
      w.tag(field.no, 0);
      w.varint(value ? 1n : 0n);
      return;
    case 'float': {
      const buffer = new DataView(new ArrayBuffer(4));
      buffer.setFloat32(0, value as number, true);
      w.tag(field.no, 5);
      w.raw(new Uint8Array(buffer.buffer));
      return;
    }
    default:
      w.tag(field.no, 0);
      w.varint(BigInt(value as number));
  }
}

export function encode(s: Schema, message: Record<string, unknown> = {}): Uint8Array {
  const w = new Writer();
  for (const field of s.fields) {
    const value = message[field.name];
    if (field.repeated) {
      for (const item of (value as unknown[] | undefined) ?? []) writeValue(w, field, item, true);
    } else if (typeof field.type !== 'string') {
      if (value !== undefined && value !== null) writeValue(w, field, value, true);
    } else {
      writeValue(w, field, value, false);
    }
  }
  return w.finish();
}

class Reader {
  pos = 0;
  constructor(private readonly data: Uint8Array) {}

  get done() {
    return this.pos >= this.data.length;
  }

  varint(): bigint {
    let result = 0n;
    let shift = 0n;
    for (let i = 0; i < 10; i++) {
      if (this.pos >= this.data.length) throw new Error('protobuf: truncated varint');
      const byte = this.data[this.pos++];
      result |= BigInt(byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) return result;
      shift += 7n;
    }
    throw new Error('protobuf: varint too long');
  }

  take(n: number): Uint8Array {
    if (n < 0 || this.pos + n > this.data.length) throw new Error('protobuf: truncated field');
    const out = this.data.subarray(this.pos, this.pos + n);
    this.pos += n;
    return out;
  }
}

const defaultOf = (field: Field): unknown => {
  if (field.repeated) return [];
  if (typeof field.type !== 'string') return undefined;
  switch (field.type) {
    case 'string':
      return '';
    case 'bytes':
      return new Uint8Array(0);
    case 'bool':
      return false;
    default:
      return 0;
  }
};

function readScalar(type: Scalar, wire: number, r: Reader): unknown {
  if (wire === 2 && (type === 'string' || type === 'bytes')) {
    const body = r.take(Number(r.varint()));
    return type === 'string' ? dec.decode(body) : Uint8Array.from(body);
  }
  if (type === 'float' && wire === 5) {
    const b = r.take(4);
    return new DataView(b.buffer, b.byteOffset, 4).getFloat32(0, true);
  }
  if (wire !== 0) throw new Error('protobuf: wrong wire type');
  const v = r.varint();
  switch (type) {
    case 'bool':
      return v !== 0n;
    case 'int32':
    case 'enum':
      return Number(BigInt.asIntN(32, v));
    case 'int64':
      return Number(BigInt.asIntN(64, v));
    default:
      return Number(v); // uint32, uint64
  }
}

export function decode<T = Record<string, unknown>>(s: Schema, data: Uint8Array): T {
  const out: Record<string, unknown> = {};
  for (const field of s.fields) out[field.name] = defaultOf(field);
  const byNo = new Map(s.fields.map((field) => [field.no, field]));
  const r = new Reader(data);
  while (!r.done) {
    const key = Number(r.varint());
    const no = key >>> 3;
    const wire = key & 7;
    const field = byNo.get(no);
    if (!field || wireOf(field.type) !== wire) {
      // 모르는 필드(또는 패킹된 repeated 등 지원하지 않는 모양)는 건너뛴다.
      if (wire === 0) r.varint();
      else if (wire === 1) r.take(8);
      else if (wire === 2) r.take(Number(r.varint()));
      else if (wire === 5) r.take(4);
      else throw new Error('protobuf: bad wire type');
      continue;
    }
    const value =
      typeof field.type === 'string' ? readScalar(field.type, wire, r) : decode(field.type, r.take(Number(r.varint())));
    if (field.repeated) (out[field.name] as unknown[]).push(value);
    else out[field.name] = value;
  }
  return out as T;
}

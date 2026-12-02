import type { RedisLike } from './store';

type BitfieldArgs = Parameters<RedisLike['bitfield']> extends [string, ...infer R] ? R : never;

/**
 * In-memory stand-in for the Devvit Redis client, covering only the commands
 * in `RedisLike`. Used by unit tests and the local preview server.
 * Expiry is recorded but not enforced.
 */
export class MemoryRedis implements RedisLike {
  readonly strings = new Map<string, string>();
  readonly hashes = new Map<string, Map<string, string>>();
  readonly bits = new Map<string, Uint8Array>();
  readonly ttl = new Map<string, number>();

  async get(key: string): Promise<string | undefined> {
    return this.strings.get(key);
  }

  async set(key: string, value: string, options?: { nx?: boolean }): Promise<string> {
    if (options?.nx && this.strings.has(key)) return '';
    this.strings.set(key, value);
    return 'OK';
  }

  async del(...keys: string[]): Promise<void> {
    for (const key of keys) {
      this.strings.delete(key);
      this.hashes.delete(key);
      this.bits.delete(key);
      this.ttl.delete(key);
    }
  }

  async incrBy(key: string, value: number): Promise<number> {
    const next = Number(this.strings.get(key) ?? '0') + value;
    this.strings.set(key, String(next));
    return next;
  }

  async expire(key: string, seconds: number): Promise<void> {
    this.ttl.set(key, seconds);
  }

  private hash(key: string): Map<string, string> {
    let h = this.hashes.get(key);
    if (!h) {
      h = new Map();
      this.hashes.set(key, h);
    }
    return h;
  }

  async hGet(key: string, field: string): Promise<string | undefined> {
    return this.hashes.get(key)?.get(field);
  }

  async hSet(key: string, fieldValues: { [field: string]: string }): Promise<number> {
    const h = this.hash(key);
    let added = 0;
    for (const [f, v] of Object.entries(fieldValues)) {
      if (!h.has(f)) added += 1;
      h.set(f, v);
    }
    return added;
  }

  async hSetNX(key: string, field: string, value: string): Promise<number> {
    const h = this.hash(key);
    if (h.has(field)) return 0;
    h.set(field, value);
    return 1;
  }

  async hGetAll(key: string): Promise<Record<string, string>> {
    return Object.fromEntries(this.hashes.get(key) ?? []);
  }

  async hDel(key: string, fields: string[]): Promise<number> {
    const h = this.hashes.get(key);
    if (!h) return 0;
    let removed = 0;
    for (const f of fields) if (h.delete(f)) removed += 1;
    return removed;
  }

  async hIncrBy(key: string, field: string, value: number): Promise<number> {
    const h = this.hash(key);
    const next = Number(h.get(field) ?? '0') + value;
    h.set(field, String(next));
    return next;
  }

  /** Supports `get` and `set` on unsigned encodings, like Redis BITFIELD. */
  async bitfield(key: string, ...cmds: BitfieldArgs): Promise<number[]> {
    const args: (string | number)[] = [...cmds];
    const out: number[] = [];
    let bytes = this.bits.get(key) ?? new Uint8Array(0);
    for (let i = 0; i < args.length; ) {
      const op = args[i];
      const encoding = String(args[i + 1]);
      const width = Number(encoding.slice(1));
      if (!encoding.startsWith('u') || !(width >= 1 && width <= 32)) {
        throw new Error(`MemoryRedis.bitfield: unsupported encoding ${encoding}`);
      }
      const rawOffset = String(args[i + 2]);
      const offset = rawOffset.startsWith('#')
        ? Number(rawOffset.slice(1)) * width
        : Number(rawOffset);
      if (op === 'get') {
        out.push(readBits(bytes, offset, width));
        i += 3;
      } else if (op === 'set') {
        out.push(readBits(bytes, offset, width));
        bytes = writeBits(bytes, offset, width, Number(args[i + 3]));
        i += 4;
      } else {
        throw new Error(`MemoryRedis.bitfield: unsupported op ${String(op)}`);
      }
    }
    this.bits.set(key, bytes);
    return out;
  }
}

const bitAt = (bytes: Uint8Array, pos: number): number => {
  const byte = bytes[pos >> 3] ?? 0;
  return (byte >> (7 - (pos & 7))) & 1;
};

const readBits = (bytes: Uint8Array, offset: number, width: number): number => {
  let value = 0;
  for (let i = 0; i < width; i++) value = value * 2 + bitAt(bytes, offset + i);
  return value;
};

const writeBits = (
  bytes: Uint8Array,
  offset: number,
  width: number,
  value: number
): Uint8Array => {
  const needed = (offset + width + 7) >> 3;
  const next = new Uint8Array(Math.max(bytes.length, needed));
  next.set(bytes);
  for (let i = 0; i < width; i++) {
    const bit = Math.floor(value / 2 ** (width - 1 - i)) % 2;
    const pos = offset + i;
    const mask = 1 << (7 - (pos & 7));
    const index = pos >> 3;
    const current = next[index] ?? 0;
    next[index] = bit ? current | mask : current & ~mask;
  }
  return next;
};

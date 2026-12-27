import type { PushKvStore, VapidConfig } from '../worker/push.ts';

export interface MockKv extends PushKvStore {
  map: Map<string, string>;
}

export function createMockKv(initial: Record<string, unknown> = {}): MockKv {
  const map = new Map<string, string>(
    Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)])
  );
  return {
    map,
    async get<T>(key: string): Promise<T | null> {
      const raw = map.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    },
    async put(key: string, value: string): Promise<void> {
      map.set(key, value);
    },
    async delete(key: string): Promise<void> {
      map.delete(key);
    },
    async list(options?: { prefix?: string; cursor?: string }) {
      const prefix = options?.prefix ?? '';
      const keys = Array.from(map.keys())
        .filter((k) => k.startsWith(prefix))
        .sort()
        .map((name) => ({ name }));
      return { keys, list_complete: true };
    },
  };
}

export function createCountingKv(initial: Record<string, unknown> = {}) {
  const kv = createMockKv(initial);
  const counts = { get: 0, put: 0, delete: 0, list: 0 };
  const counted: MockKv = {
    map: kv.map,
    async get<T>(key: string, type: 'json'): Promise<T | null> {
      counts.get++;
      return kv.get<T>(key, type);
    },
    async put(key: string, value: string, options?: { expirationTtl?: number }) {
      counts.put++;
      await kv.put(key, value, options);
    },
    async delete(key: string) {
      counts.delete++;
      await kv.delete(key);
    },
    async list(options?: { prefix?: string; cursor?: string }) {
      counts.list++;
      return kv.list(options);
    },
  };
  return { kv: counted, counts };
}

export async function generateTestVapid(): Promise<VapidConfig> {
  const kp = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  const pubRaw = Buffer.from(await crypto.subtle.exportKey('raw', kp.publicKey)).toString('base64url');
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  return {
    subject: 'mailto:test@example.com',
    publicKey: pubRaw,
    privateKey: jwk.d ?? '',
  };
}

export const SAMPLE_PUSH_KEYS = {
  p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
  auth: 'tBHItJI5svbpez7KI4CCXg',
};

export const SAMPLE_PUSH_SUB = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/example-token-123456',
  keys: SAMPLE_PUSH_KEYS,
};

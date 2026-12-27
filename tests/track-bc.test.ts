import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { saveArchivedNotice } from '../worker/archive.ts';
import { createHandler } from '../worker/handler.ts';
import type { RenderPageFn, WorkerEnv } from '../worker/handler.ts';
import type { SundayEventNotice } from '../worker/nexon.ts';
import {
  KV_LAST_REMINDER_PREFIX,
  PUSH_SUB_PREFIX,
  PUSH_WEBHOOK_LAST_PREFIX,
  buildSundayPushPayload,
  dispatchRetryQueue,
  dispatchSundayReminder,
  dispatchWebhookNotifications,
  hashEndpoint,
  isReminderAlreadyNotified,
  notifySubscribersIfNewImage,
  saveSubscription,
  validatePushSubscription,
} from '../worker/push.ts';
import type { PushKvStore, StoredPushSubscription, VapidConfig } from '../worker/push.ts';
import { KV_CACHE_KEY, dispatchDueReminders } from '../worker/sync.ts';
import type { InitialPage } from '../src/page-types.ts';

const now = new Date('2026-12-26T01:00:00Z');

function createMockKv(initial: Record<string, unknown> = {}) {
  const map = new Map<string, string>(
    Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)])
  );
  const kv = {
    map,
    async get<T>(key: string, _type?: string): Promise<T | null> {
      const raw = map.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    },
    async put(key: string, value: string, _options?: { expirationTtl?: number }): Promise<void> {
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
  return kv;
}

async function generateTestVapid(): Promise<VapidConfig> {
  const kp = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  const pubRaw = Buffer.from(await crypto.subtle.exportKey('raw', kp.publicKey)).toString('base64url');
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  return { subject: 'mailto:test@example.com', publicKey: pubRaw, privateKey: jwk.d ?? '' };
}

function subFor(suffix: string) {
  return {
    endpoint: `https://fcm.googleapis.com/fcm/send/example-token-${suffix}`,
    keys: {
      p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
      auth: 'tBHItJI5svbpez7KI4CCXg',
    },
  };
}

function sampleNotice(id = 1453, title = '[썬데이 메이플] 테스트'): SundayEventNotice {
  return {
    noticeId: id,
    title,
    url: `https://maplestory.nexon.com/News/Event/${id}`,
    imageUrl: `https://cdn.example.com/sunday-${id}.png`,
    startAt: '2026-12-27 00:00',
    endAt: '2026-12-27 23:59',
    dateEventEnd: '2026-12-27T23:59:00+09:00',
    contentsHtml: `<p>공지 내용 ${id}</p>`,
  };
}

function createApp(kv: PushKvStore) {
  const renderPage: RenderPageFn = async (_request, _env, page: InitialPage, status = 200) =>
    Response.json(page, { status });
  const handler = createHandler({ renderPage });
  const env = {
    SUNDAY_KV: kv,
    ASSETS: { fetch: async () => new Response('') },
  } as unknown as WorkerEnv;
  return (path: string, init?: RequestInit) =>
    handler.fetch(new Request(`https://sundaynotification.yunyun.page${path}`, init), env);
}

// ---------- B3: 구독 preferences ----------

test('B3: validatePushSubscription preferences boolean만 보존하고 잘못된 값은 무시', () => {
  const base = subFor('prefs-123456');
  const kept = validatePushSubscription({ ...base, preferences: { editAlerts: false, reminders: true } });
  assert.deepEqual(kept?.preferences, { editAlerts: false, reminders: true });

  const invalid = validatePushSubscription({
    ...base,
    preferences: { editAlerts: 'no', reminders: 1 },
  });
  assert.equal(invalid?.preferences, undefined);

  const partial = validatePushSubscription({ ...base, preferences: { reminders: false, bogus: true } });
  assert.deepEqual(partial?.preferences, { reminders: false });
});

test('B3: saveSubscription은 preferences를 저장하고 변경 시 갱신한다', async () => {
  const kv = createMockKv();
  const sub = subFor('prefs-save-123456');
  const first = await saveSubscription(kv, { ...sub, preferences: { editAlerts: false } }, now);
  assert.equal(first.outcome, 'created');
  const stored = await kv.get<StoredPushSubscription>(first.key, 'json');
  assert.deepEqual(stored?.preferences, { editAlerts: false });

  const same = await saveSubscription(kv, { ...sub, preferences: { editAlerts: false } }, new Date(now.getTime() + 1000));
  assert.equal(same.outcome, 'unchanged');

  const changed = await saveSubscription(
    kv,
    { ...sub, preferences: { editAlerts: true, reminders: false } },
    new Date(now.getTime() + 2000)
  );
  assert.equal(changed.outcome, 'refreshed');
  const updated = await kv.get<StoredPushSubscription>(changed.key, 'json');
  assert.deepEqual(updated?.preferences, { editAlerts: true, reminders: false });
});

test('B3: 수정 푸시는 editAlerts=false 구독을 건너뛰고 신규 푸시는 모두 보낸다', async () => {
  const kv = createMockKv();
  const vapid = await generateTestVapid();
  const muted = subFor('muted-edit-123456');
  const normal = subFor('normal-edit-123456');
  await saveSubscription(kv, { ...muted, preferences: { editAlerts: false } }, now);
  await saveSubscription(kv, normal, now);

  const called: string[] = [];
  const okFetch = (async (input: string | URL | Request) => {
    called.push(String(input));
    return new Response(null, { status: 201 });
  }) as typeof fetch;

  const edit = await notifySubscribersIfNewImage(kv, vapid, sampleNotice(5001), now, okFetch, 5000, '수정 요약', 'edit-hash-1');
  assert.deepEqual(edit, { action: 'dispatched', sent: 1, failed: 0, removed: 0 });
  assert.deepEqual(called, [normal.endpoint]);

  called.length = 0;
  const fresh = await notifySubscribersIfNewImage(kv, vapid, sampleNotice(5002), now, okFetch);
  assert.deepEqual(fresh, { action: 'dispatched', sent: 2, failed: 0, removed: 0 });
  assert.equal(called.length, 2);
});

// ---------- B1: D-1 / D-day 리마인더 ----------

test('B1: dispatchSundayReminder는 reminders=false를 건너뛰고 종류별 1회만 발송한다', async () => {
  const kv = createMockKv();
  const vapid = await generateTestVapid();
  const normal = subFor('reminder-normal-123456');
  const muted = subFor('reminder-muted-123456');
  await saveSubscription(kv, normal, now);
  await saveSubscription(kv, { ...muted, preferences: { reminders: false } }, now);

  const called: string[] = [];
  const okFetch = (async (input: string | URL | Request) => {
    called.push(String(input));
    return new Response(null, { status: 201 });
  }) as typeof fetch;

  const notice = sampleNotice(5101);
  const d1 = await dispatchSundayReminder(kv, vapid, notice, 'd1', now, okFetch, 5000);
  assert.deepEqual(d1, { action: 'dispatched', sent: 1, failed: 0, removed: 0 });
  assert.deepEqual(called, [normal.endpoint]);
  assert.equal(await isReminderAlreadyNotified(kv, 5101, 'd1'), true);
  assert.equal(await isReminderAlreadyNotified(kv, 5101, 'day'), false);

  const repeat = await dispatchSundayReminder(kv, vapid, notice, 'd1', now, okFetch, 5000);
  assert.deepEqual(repeat, { action: 'skipped_already_notified', sent: 0, failed: 0, removed: 0 });
  assert.equal(called.length, 1);

  const day = await dispatchSundayReminder(kv, vapid, notice, 'day', now, okFetch, 5000);
  assert.deepEqual(day, { action: 'dispatched', sent: 1, failed: 0, removed: 0 });
  assert.equal(called.length, 2);
  assert.equal(await isReminderAlreadyNotified(kv, 5101, 'day'), true);
});

test('B1: 리마인더 발송이 모두 실패하면 완료 표시를 남기지 않아 다음 실행에서 재시도한다', async () => {
  const kv = createMockKv();
  const vapid = await generateTestVapid();
  await saveSubscription(kv, subFor('reminder-fail-123456'), now);
  const notice = sampleNotice(5102);

  const failFetch = (async () => new Response(null, { status: 500 })) as typeof fetch;
  const failed = await dispatchSundayReminder(kv, vapid, notice, 'day', now, failFetch, 5000);
  assert.deepEqual(failed, { action: 'dispatched', sent: 0, failed: 1, removed: 0 });
  assert.equal(await kv.get(`${KV_LAST_REMINDER_PREFIX}5102:day`, 'json'), null);

  const okFetch = (async () => new Response(null, { status: 201 })) as typeof fetch;
  const recovered = await dispatchSundayReminder(kv, vapid, notice, 'day', now, okFetch, 5000);
  assert.deepEqual(recovered, { action: 'dispatched', sent: 1, failed: 0, removed: 0 });
  assert.ok(await kv.get(`${KV_LAST_REMINDER_PREFIX}5102:day`, 'json'));
});

test('B1: dispatchDueReminders는 KST 기준 D-1·D-day에만 발송한다', async () => {
  const kv = createMockKv();
  const vapid = await generateTestVapid();
  await saveSubscription(kv, subFor('due-reminder-123456'), now);
  const notice = sampleNotice(5103);
  await kv.put(
    KV_CACHE_KEY,
    JSON.stringify({ fetchedAt: '2026-12-25T00:00:00.000Z', notice })
  );

  let calls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    calls++;
    return new Response(null, { status: 201 });
  }) as typeof fetch;
  try {
    // 금요일(12/25): 아직 리마인더 대상 아님
    await dispatchDueReminders(kv, vapid, new Date('2026-12-25T09:00:00+09:00'));
    assert.equal(calls, 0);
    assert.equal((await kv.list({ prefix: KV_LAST_REMINDER_PREFIX })).keys.length, 0);

    // 토요일(12/26): D-1
    await dispatchDueReminders(kv, vapid, new Date('2026-12-26T09:00:00+09:00'));
    assert.equal(calls, 1);
    assert.ok(await kv.get(`${KV_LAST_REMINDER_PREFIX}5103:d1`, 'json'));

    // 일요일(12/27): D-day (이미 d1 발송분은 건너뛰고 day만 발송)
    await dispatchDueReminders(kv, vapid, new Date('2026-12-27T09:00:00+09:00'));
    assert.equal(calls, 2);
    assert.ok(await kv.get(`${KV_LAST_REMINDER_PREFIX}5103:day`, 'json'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// ---------- B2: 아카이브 ?q= 검색 ----------

test('B2: GET /events?q= 는 제목·본문 텍스트(태그 제외) 부분일치, 대소문자 무시, 공백은 전체', async () => {
  const kv = createMockKv();
  const archivedAt = new Date();
  const past = '2020-01-01T23:59:00+09:00';
  await saveArchivedNotice(
    kv,
    { ...sampleNotice(3001, '스타포스 코인 이벤트'), dateEventEnd: past, contentsHtml: '<p>보상</p>' },
    archivedAt
  );
  await saveArchivedNotice(
    kv,
    {
      ...sampleNotice(3002, '경험치 이벤트'),
      dateEventEnd: past,
      contentsHtml: '<p>본문에 <strong>코인</strong> 포함</p>',
    },
    archivedAt
  );
  await saveArchivedNotice(
    kv,
    { ...sampleNotice(3003, 'Star Force'), dateEventEnd: past, contentsHtml: '<p>nothing</p>' },
    archivedAt
  );

  const app = createApp(kv);
  const idsOf = async (path: string) => {
    const res = await app(path);
    assert.equal(res.status, 200);
    const page = (await res.json()) as Extract<InitialPage, { kind: 'archive' }>;
    return page.events.map((event) => event.noticeId).sort();
  };

  assert.deepEqual(await idsOf('/events'), [3001, 3002, 3003]);
  assert.deepEqual(await idsOf(`/events?q=${encodeURIComponent('코인')}`), [3001, 3002]);
  assert.deepEqual(await idsOf('/events?q=star'), [3003]);
  assert.deepEqual(await idsOf(`/events?q=${encodeURIComponent('  ')}`), [3001, 3002, 3003]);
  assert.deepEqual(await idsOf(`/events?q=${encodeURIComponent('없는키워드')}`), []);
});

// ---------- B4: Discord 웹훅 + HMAC 서명 ----------

test('B4: dispatchWebhookNotifications는 등록 웹훅에 서명 헤더와 함께 발송하고 중복을 막는다', async () => {
  const kv = createMockKv({
    'push:webhook:1': { url: 'https://discord.example.com/api/webhooks/1' },
    'push:webhook:2': { url: 'https://discord.example.com/api/webhooks/2' },
  });
  const notice = sampleNotice(5201);
  const requests: Array<{ url: string; method: string; headers: Headers; body: string }> = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    requests.push({
      url,
      method: init?.method ?? '',
      headers: new Headers(init?.headers),
      body: String(init?.body ?? ''),
    });
    return new Response(null, { status: url.endsWith('/2') ? 500 : 204 });
  }) as typeof fetch;

  const sent = await dispatchWebhookNotifications(kv, notice, '요약 문구', fetchImpl, 'webhook-secret');
  assert.equal(sent, 1);
  assert.equal(requests.length, 2);

  const expectedBody = JSON.stringify(buildSundayPushPayload(notice, '요약 문구', 'new'));
  const expectedSignature = createHmac('sha256', 'webhook-secret').update(expectedBody).digest('hex');
  for (const req of requests) {
    assert.equal(req.method, 'POST');
    assert.equal(req.headers.get('content-type'), 'application/json');
    assert.equal(req.headers.get('x-webhook-signature'), expectedSignature);
    assert.equal(req.body, expectedBody);
  }

  // 같은 공지+이미지는 다시 보내지 않는다 (새 접두사 키에 저장)
  assert.ok(await kv.get(`${PUSH_WEBHOOK_LAST_PREFIX}${notice.noticeId}`, 'json'));
  const again = await dispatchWebhookNotifications(kv, notice, '요약 문구', fetchImpl, 'webhook-secret');
  assert.equal(again, 0);
  assert.equal(requests.length, 2);

  // 구 접두사 키(push:webhook:last:{id})만 남아 있어도 중복 발송을 막고,
  // 웹훅이 0건이면 잔재 키를 대상으로 삼거나 새 중복방지 키를 쓰지 않는다.
  let legacyPutCalls = 0;
  const legacyBase = createMockKv({
    'push:webhook:last:5299': { imageUrl: sampleNotice(5299).imageUrl },
  });
  const legacyKv: PushKvStore = {
    ...legacyBase,
    async put(key: string, value: string, options?: { expirationTtl?: number }) {
      legacyPutCalls++;
      await legacyBase.put(key, value, options);
    },
  };
  assert.equal(await dispatchWebhookNotifications(legacyKv, sampleNotice(5299), null, fetchImpl), 0);
  assert.equal(legacyPutCalls, 0);

  const legacyOnlyList = createMockKv({
    'push:webhook:last:5298': { imageUrl: 'https://cdn.example.com/old.png' },
  });
  let listOnlyPuts = 0;
  const listOnlyKv: PushKvStore = {
    ...legacyOnlyList,
    async put(key: string, value: string, options?: { expirationTtl?: number }) {
      listOnlyPuts++;
      await legacyOnlyList.put(key, value, options);
    },
  };
  assert.equal(await dispatchWebhookNotifications(listOnlyKv, sampleNotice(5299), null, fetchImpl), 0);
  assert.equal(listOnlyPuts, 0);
});

test('B4: 웹훅 시크릿이 없으면 서명 헤더를 생략하고 웹훅이 없으면 0을 반환한다', async () => {
  const kv = createMockKv({
    'push:webhook:1': { url: 'https://discord.example.com/api/webhooks/1' },
  });
  const requests: Array<{ headers: Headers }> = [];
  const fetchImpl = (async (_input: string | URL | Request, init?: RequestInit) => {
    requests.push({ headers: new Headers(init?.headers) });
    return new Response(null, { status: 204 });
  }) as typeof fetch;

  assert.equal(await dispatchWebhookNotifications(kv, sampleNotice(5202), null, fetchImpl), 1);
  assert.equal(requests[0]?.headers.has('x-webhook-signature'), false);

  assert.equal(await dispatchWebhookNotifications(createMockKv(), sampleNotice(5203), null, fetchImpl), 0);
  assert.equal(await dispatchWebhookNotifications(kv, null, null, fetchImpl), 0);
});

test('B4: scheduled-sync 워크플로가 PUSH_WEBHOOK_SECRET 시크릿을 러너에 전달한다', async () => {
  const yaml = await readFile(new URL('../.github/workflows/scheduled-sync.yml', import.meta.url), 'utf-8');
  assert.match(yaml, /PUSH_WEBHOOK_SECRET:\s*\$\{\{\s*secrets\.PUSH_WEBHOOK_SECRET\s*\}\}/);
});

// ---------- B5: /api/stats + 일별 발송 통계 ----------

test('B5: GET /api/stats 는 일별 통계를 최신순으로 30개까지 공개한다', async () => {
  const kv = createMockKv({
    'push:stats:daily:v1:2026-12-25': { sent: 3, failed: 1, removed: 0, subscribers: 2 },
    'push:stats:daily:v1:2026-12-26': { sent: 5, failed: 0, removed: 1, subscribers: 4 },
    'push:sub:other': { endpoint: 'https://fcm.googleapis.com/fcm/send/ignored' },
  });
  const app = createApp(kv);
  const res = await app('/api/stats');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Cache-Control'), 'public, max-age=60');
  assert.deepEqual(await res.json(), {
    daily: [
      { date: '2026-12-26', sent: 5, failed: 0, removed: 1, subscribers: 4 },
      { date: '2026-12-25', sent: 3, failed: 1, removed: 0, subscribers: 2 },
    ],
  });

  const head = await app('/api/stats', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');

  // 90일 키가 있어도 최신 30개 키만 kv.get으로 조회한다.
  const many: Record<string, unknown> = {};
  const baseDate = Date.UTC(2026, 0, 1);
  for (let i = 0; i < 90; i++) {
    const date = new Date(baseDate + i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    many[`push:stats:daily:v1:${date}`] = { sent: i, failed: 0, removed: 0, subscribers: 1 };
  }
  const manyKv = createMockKv(many);
  let getCount = 0;
  const countedKv: PushKvStore = {
    ...manyKv,
    async get<T>(key: string, type: 'json'): Promise<T | null> {
      getCount++;
      return manyKv.get<T>(key, type);
    },
  };
  const manyRes = await createApp(countedKv)('/api/stats');
  assert.equal(manyRes.status, 200);
  assert.equal(manyRes.headers.get('CDN-Cache-Control'), 'public, max-age=60');
  const manyBody = (await manyRes.json()) as { daily: Array<{ date: string; sent: number }> };
  assert.equal(manyBody.daily.length, 30);
  assert.equal(getCount, 30);
  assert.equal(manyBody.daily[0]?.sent, 89);
  assert.equal(manyBody.daily[29]?.sent, 60);
});

test('B5: 발송 결과가 일별 통계 키에 누적된다', async () => {
  const kv = createMockKv();
  const vapid = await generateTestVapid();
  await saveSubscription(kv, subFor('stats-123456'), now);

  const okFetch = (async () => new Response(null, { status: 201 })) as typeof fetch;
  await notifySubscribersIfNewImage(kv, vapid, sampleNotice(5301), now, okFetch);
  assert.deepEqual(await kv.get('push:stats:daily:v1:2026-12-26', 'json'), {
    sent: 1,
    failed: 0,
    removed: 0,
    subscribers: 1,
  });

  const failFetch = (async () => new Response(null, { status: 500 })) as typeof fetch;
  await notifySubscribersIfNewImage(kv, vapid, sampleNotice(5302), now, failFetch);
  assert.deepEqual(await kv.get('push:stats:daily:v1:2026-12-26', 'json'), {
    sent: 1,
    failed: 1,
    removed: 0,
    subscribers: 1,
  });
});

// ---------- C2: 실패 재시도 큐 ----------

test('C2: 발송 실패 구독은 재시도 큐에 저장되고 dispatchRetryQueue가 성공 시 삭제한다', async () => {
  const kv = createMockKv();
  const vapid = await generateTestVapid();
  const sub = subFor('retry-ok-123456');
  await saveSubscription(kv, sub, now);

  const failFetch = (async () => new Response(null, { status: 500 })) as typeof fetch;
  const first = await notifySubscribersIfNewImage(kv, vapid, sampleNotice(5401), now, failFetch);
  assert.deepEqual(first, { action: 'dispatched', sent: 0, failed: 1, removed: 0 });

  const retryKey = `push:retry:v1:${await hashEndpoint(sub.endpoint)}`;
  const record = await kv.get<{ sub: StoredPushSubscription; payload: { tag: string }; topic: string }>(
    retryKey,
    'json'
  );
  assert.equal(record?.sub.endpoint, sub.endpoint);
  assert.equal(record?.payload.tag, 'sunday-new-5401');
  assert.equal(record?.topic, 'sunday-new-5401');

  let calls = 0;
  const okFetch = (async () => {
    calls++;
    return new Response(null, { status: 201 });
  }) as typeof fetch;
  const dispatched = await dispatchRetryQueue(kv, vapid, okFetch);
  assert.deepEqual(dispatched, { processed: 1, sent: 1, failed: 0 });
  assert.equal(calls, 1);
  assert.equal(await kv.get(retryKey, 'json'), null);
});

test('C2: 재시도 실패 시 큐를 유지하고 만료(410) 구독은 정리한다', async () => {
  const kv = createMockKv();
  const vapid = await generateTestVapid();
  const sub = subFor('retry-expire-123456');
  await saveSubscription(kv, sub, now);

  const failFetch = (async () => new Response(null, { status: 500 })) as typeof fetch;
  await notifySubscribersIfNewImage(kv, vapid, sampleNotice(5402), now, failFetch);
  const retryKey = `push:retry:v1:${await hashEndpoint(sub.endpoint)}`;
  assert.ok(await kv.get(retryKey, 'json'));

  const stillFail = await dispatchRetryQueue(kv, vapid, failFetch);
  assert.deepEqual(stillFail, { processed: 1, sent: 0, failed: 1 });
  assert.ok(await kv.get(retryKey, 'json'));

  const goneFetch = (async () => new Response(null, { status: 410 })) as typeof fetch;
  const expired = await dispatchRetryQueue(kv, vapid, goneFetch);
  assert.deepEqual(expired, { processed: 1, sent: 0, failed: 0 });
  assert.equal(await kv.get(retryKey, 'json'), null);
  assert.equal(await kv.get(`${PUSH_SUB_PREFIX}${await hashEndpoint(sub.endpoint)}`, 'json'), null);

  // VAPID 미설정이면 아무것도 하지 않는다
  const kv2 = createMockKv();
  await saveSubscription(kv2, sub, now);
  await notifySubscribersIfNewImage(kv2, vapid, sampleNotice(5403), now, failFetch);
  assert.deepEqual(await dispatchRetryQueue(kv2, null, failFetch), { processed: 0, sent: 0, failed: 0 });
});

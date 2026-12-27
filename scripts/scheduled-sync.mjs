#!/usr/bin/env node
// GitHub Actions 스케줄 동기화: 러너에서 넥슨 수집·요약·푸시까지 끝낸 뒤
// Cloudflare KV(SUNDAY_KV)에 wrangler CLI로 직접 기록한다 (Worker HTTP 경유 없음).
// 수집 로직은 worker/sync.ts 등을 그대로 재사용한다. Worker 런타임은 이 결과를 읽어 서빙하기만 한다.
//
// 사용법:
//   node scripts/scheduled-sync.mjs
// 필요 환경변수: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID,
//   NEXON_API_KEY, GEMINI_API_KEY(선택), VAPID_PRIVATE_KEY(선택),
//   VAPID_PUBLIC_KEY/VAPID_SUBJECT(선택, 없으면 wrangler.jsonc vars 폴백),
//   PUSH_WEBHOOK_SECRET(선택, Discord 웹훅 HMAC 서명)
import { execFile } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { backfillArchivedNoticeImageSize, refreshDueArchivedNotices } from '../worker/archive.ts';
import { probeImageDimensions } from '../worker/image-size.ts';
import { dispatchWebhookNotifications, dispatchRetryQueue } from '../worker/push.ts';
import { createNoticeSanitizer } from './sanitize-notice.mjs';
import {
  DEFAULT_NOTICE_FETCH_RETRY,
  KV_CACHE_KEY,
  KV_TTL_SECONDS,
  dispatchDueReminders,
  isNoticeEventActive,
  readCachedAiSummary,
  readCachedSundayEvent,
  readSyncState,
  runPeriodicRefresh,
  runScheduledSync,
} from '../worker/sync.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WRANGLER_BIN = join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const BINDING = 'SUNDAY_KV';
// Cloudflare KV expiration_ttl 최소값(60초) 미만으로 내려가는 TTL은 클램프한다.
const MIN_EXPIRATION_TTL_SECONDS = 60;
const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_RETRY_DELAY_MS = 1000;
const CF_KV_API_TIMEOUT_MS = 30_000;
const CF_KV_BULK_LIMIT = 10_000;
const RETRYABLE_WRANGLER_ERROR_RE =
  /\b(429|500|502|503|504|520|521|522|523|524|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|ENOTFOUND|EPIPE|UND_ERR_[A-Z_]+)\b|rate limit|too many requests|internal server error|bad gateway|service unavailable|gateway timeout|temporarily unavailable|overloaded|socket hang up|fetch failed|network|timeout|timed out|abort/i;

export function isRetryableWranglerError(detail) {
  return Boolean(detail && RETRYABLE_WRANGLER_ERROR_RE.test(detail));
}

function defaultRunWranglerAsync(args) {
  return new Promise((resolve, reject) => {
    execFile(
      process.execPath,
      [WRANGLER_BIN, ...args],
      {
        cwd: ROOT,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        env: process.env,
      },
      (error, stdout, stderr) => {
        if (error && typeof error.code !== 'number') {
          reject(error);
          return;
        }
        resolve({
          status: error ? (typeof error.code === 'number' ? error.code : 1) : 0,
          stdout: stdout ?? '',
          stderr: stderr ?? '',
        });
      }
    );
  });
}

function wranglerDetail(res) {
  return `${res.stderr || ''}${res.stdout || ''}`.trim().slice(-1500);
}

// 원격 KV를 읽고 쓰기/삭제는 버퍼링했다가 flush()에서 bulk put/delete로 일괄 반영하는 어댑터.
// API 토큰/계정 ID/네임스페이스 ID가 모두 있으면 Cloudflare KV REST API로 직접 병렬 호출하고,
// 명시적 runWrangler 주입(테스트) 또는 자격증명 부재 시에는 비동기 wrangler CLI로 폴백한다.
export function createRemoteKvStore(options = {}) {
  const binding = options.binding ?? BINDING;
  const maxAttempts = Math.max(1, options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS);
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
  const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const readCache = new Map(); // key -> raw string | null(없음 확인됨)
  const pendingPuts = new Map(); // key -> { value, expirationTtl? }
  const pendingDeletes = new Set();
  const remoteListCache = new Map(); // prefix -> remote key names

  const explicitWrangler = options.runWrangler;
  const apiToken = (options.apiToken ?? process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
  const accountId = (options.accountId ?? process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  const namespaceId = (options.namespaceId ?? readWranglerKvNamespaceId(binding) ?? '').trim();
  const useRestApi = !explicitWrangler && Boolean(apiToken && accountId && namespaceId);
  const fetchImpl = options.fetchImpl ?? fetch;
  const requestTimeoutMs = options.requestTimeoutMs ?? CF_KV_API_TIMEOUT_MS;
  const runWrangler = explicitWrangler ?? defaultRunWranglerAsync;
  const apiBase = useRestApi
    ? `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/storage/kv/namespaces/${encodeURIComponent(namespaceId)}`
    : '';

  async function invokeWrangler(args, { allowNotFound = false } = {}) {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const res = await runWrangler(args);
      if (res.status === 0) return res;
      const detail = wranglerDetail(res);
      if (allowNotFound && /404|not found/i.test(detail)) return null;
      if (isRetryableWranglerError(detail) && attempt < maxAttempts) {
        const delayMs = retryDelayMs * 2 ** (attempt - 1);
        console.warn(
          JSON.stringify({
            message: 'wrangler_kv_retry',
            command: args.slice(0, 3).join(' '),
            attempt,
            maxAttempts,
            delayMs,
          })
        );
        await sleep(delayMs);
        continue;
      }
      throw new Error(`wrangler ${args.join(' ')} failed (exit ${res.status}):\n${detail}`);
    }
  }

  async function invokeRestApi(url, init = {}, { allowNotFound = false, opLabel = 'kv' } = {}) {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), requestTimeoutMs);
      let res;
      try {
        res = await fetchImpl(url, {
          ...init,
          headers: {
            Authorization: `Bearer ${apiToken}`,
            ...(init.headers ?? {}),
          },
          signal: controller.signal,
        });
      } catch (err) {
        clearTimeout(timer);
        const detail = err instanceof Error ? err.message : String(err);
        if (isRetryableWranglerError(detail) && attempt < maxAttempts) {
          const delayMs = retryDelayMs * 2 ** (attempt - 1);
          console.warn(
            JSON.stringify({
              message: 'cf_kv_api_retry',
              op: opLabel,
              attempt,
              maxAttempts,
              delayMs,
              error: detail,
            })
          );
          await sleep(delayMs);
          continue;
        }
        throw new Error(`Cloudflare KV API ${opLabel} failed: ${detail}`);
      }
      clearTimeout(timer);

      if (allowNotFound && res.status === 404) return null;
      if (res.ok) return res;
      const detail = (await res.text().catch(() => '')).trim().slice(-1500);
      if (isRetryableWranglerError(`${res.status} ${detail}`) && attempt < maxAttempts) {
        const delayMs = retryDelayMs * 2 ** (attempt - 1);
        console.warn(
          JSON.stringify({
            message: 'cf_kv_api_retry',
            op: opLabel,
            status: res.status,
            attempt,
            maxAttempts,
            delayMs,
          })
        );
        await sleep(delayMs);
        continue;
      }
      throw new Error(`Cloudflare KV API ${opLabel} failed (HTTP ${res.status}):\n${detail}`);
    }
  }

  async function fetchRemoteRaw(key) {
    if (useRestApi) {
      const res = await invokeRestApi(`${apiBase}/values/${encodeURIComponent(key)}`, { method: 'GET' }, {
        allowNotFound: true,
        opLabel: 'get',
      });
      if (res === null) return null;
      return await res.text();
    }
    const args = ['kv', 'key', 'get', key, '--binding', binding, '--remote'];
    const res = await invokeWrangler(args, { allowNotFound: true });
    if (res === null) return null;
    return res.stdout.replace(/\r?\n$/, '');
  }

  async function resolveRaw(key) {
    if (pendingDeletes.has(key)) return null;
    const pending = pendingPuts.get(key);
    if (pending) return pending.value;
    if (readCache.has(key)) return readCache.get(key);
    const raw = await fetchRemoteRaw(key);
    readCache.set(key, raw);
    return raw;
  }

  async function fetchRemoteList(prefix) {
    if (useRestApi) {
      const names = [];
      let cursor = '';
      do {
        const params = new URLSearchParams({ limit: '1000' });
        if (prefix) params.set('prefix', prefix);
        if (cursor) params.set('cursor', cursor);
        const res = await invokeRestApi(`${apiBase}/keys?${params.toString()}`, { method: 'GET' }, {
          opLabel: 'list',
        });
        const payload = await res.json();
        if (!payload?.success || !Array.isArray(payload.result)) {
          throw new Error(`Cloudflare KV API list returned invalid payload: ${JSON.stringify(payload?.errors ?? payload)}`);
        }
        for (const entry of payload.result) {
          if (entry && typeof entry.name === 'string') names.push(entry.name);
        }
        cursor = typeof payload.result_info?.cursor === 'string' ? payload.result_info.cursor : '';
      } while (cursor);
      return names;
    }
    const args = ['kv', 'key', 'list', '--binding', binding, '--remote'];
    if (prefix) args.push('--prefix', prefix);
    const res = await invokeWrangler(args);
    const start = res.stdout.indexOf('[');
    if (start < 0) throw new Error('wrangler kv key list output is not JSON');
    const entries = JSON.parse(res.stdout.slice(start));
    return entries
      .filter((entry) => entry && typeof entry.name === 'string')
      .map((entry) => entry.name);
  }

  return {
    async get(key, type) {
      const raw = await resolveRaw(key);
      if (raw === null) return null;
      return type === 'json' ? JSON.parse(raw) : raw;
    },
    async put(key, value, putOptions) {
      pendingPuts.set(key, { value, expirationTtl: putOptions?.expirationTtl });
      pendingDeletes.delete(key);
      readCache.set(key, value);
    },
    async delete(key) {
      pendingPuts.delete(key);
      pendingDeletes.add(key);
      readCache.set(key, null);
    },
    async list(listOptions = {}) {
      const prefix = listOptions?.prefix ?? '';
      if (!remoteListCache.has(prefix)) {
        remoteListCache.set(prefix, await fetchRemoteList(prefix));
      }
      const merged = new Set(remoteListCache.get(prefix));
      for (const key of pendingDeletes) merged.delete(key);
      for (const key of pendingPuts.keys()) {
        if (key.startsWith(prefix)) merged.add(key);
      }
      const keys = [...merged].sort().map((name) => ({ name }));
      return { keys, list_complete: true };
    },
    async flush() {
      if (pendingPuts.size === 0 && pendingDeletes.size === 0) return;
      if (useRestApi) {
        if (pendingDeletes.size > 0) {
          const allDeletes = [...pendingDeletes];
          for (let i = 0; i < allDeletes.length; i += CF_KV_BULK_LIMIT) {
            const chunk = allDeletes.slice(i, i + CF_KV_BULK_LIMIT);
            const res = await invokeRestApi(
              `${apiBase}/bulk/delete`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(chunk),
              },
              { opLabel: 'bulk_delete' }
            );
            const payload = await res.json().catch(() => null);
            if (payload && payload.success === false) {
              throw new Error(`Cloudflare KV API bulk_delete failed: ${JSON.stringify(payload.errors ?? payload)}`);
            }
          }
          pendingDeletes.clear();
        }
        if (pendingPuts.size > 0) {
          const entries = [...pendingPuts.entries()].map(([key, { value, expirationTtl }]) => ({
            key,
            value,
            ...(expirationTtl
              ? { expiration_ttl: Math.max(MIN_EXPIRATION_TTL_SECONDS, Math.floor(expirationTtl)) }
              : {}),
          }));
          for (let i = 0; i < entries.length; i += CF_KV_BULK_LIMIT) {
            const chunk = entries.slice(i, i + CF_KV_BULK_LIMIT);
            const res = await invokeRestApi(
              `${apiBase}/bulk`,
              {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(chunk),
              },
              { opLabel: 'bulk_put' }
            );
            const payload = await res.json().catch(() => null);
            if (payload && payload.success === false) {
              throw new Error(`Cloudflare KV API bulk_put failed: ${JSON.stringify(payload.errors ?? payload)}`);
            }
          }
          pendingPuts.clear();
        }
        return;
      }

      const tmpDir = mkdtempSync(join(tmpdir(), 'sunday-kv-sync-'));
      try {
        if (pendingDeletes.size > 0) {
          const filePath = join(tmpDir, 'delete.json');
          writeFileSync(filePath, JSON.stringify([...pendingDeletes]));
          const args = ['kv', 'bulk', 'delete', filePath, '--binding', binding, '--remote', '--force'];
          await invokeWrangler(args);
          pendingDeletes.clear();
        }
        if (pendingPuts.size > 0) {
          const entries = [...pendingPuts.entries()].map(([key, { value, expirationTtl }]) => ({
            key,
            value,
            ...(expirationTtl
              ? { expiration_ttl: Math.max(MIN_EXPIRATION_TTL_SECONDS, Math.floor(expirationTtl)) }
              : {}),
          }));
          const filePath = join(tmpDir, 'put.json');
          writeFileSync(filePath, JSON.stringify(entries));
          const args = ['kv', 'bulk', 'put', filePath, '--binding', binding, '--remote'];
          await invokeWrangler(args);
          pendingPuts.clear();
        }
      } finally {
        rmSync(tmpDir, { recursive: true, force: true });
      }
    },
  };
}

// 크기 저장 기능 이전에 받아온 진행 중 공지는 넥슨 조회를 멈춘 사이라 크기를 못 채운다.
// 대표 이미지만 1회 조회해 캐시 공지에 덧붙인다. 본문과 fetchedAt 은 그대로라 수정 감지·푸시에 영향이 없다.
export async function backfillActiveNoticeImageSize(kv, cached, fetchImpl = fetch, now = new Date()) {
  const notice = cached?.notice;
  if (!notice?.imageUrl || notice.imageWidth) return false;
  const size = await probeImageDimensions(notice.imageUrl, fetchImpl);
  if (!size) return false;
  await kv.put(
    KV_CACHE_KEY,
    JSON.stringify({
      ...cached,
      notice: { ...notice, imageWidth: size.width, imageHeight: size.height },
    }),
    { expirationTtl: KV_TTL_SECONDS }
  );
  await backfillArchivedNoticeImageSize(kv, notice.noticeId, size, now);
  console.log(
    JSON.stringify({
      message: 'active_notice_image_size_backfilled',
      noticeId: notice.noticeId,
      width: size.width,
      height: size.height,
    })
  );
  return true;
}

// 당일 1회 동기화 → (건너뛴 경우에만) 주기 갱신 → 만료 예정 아카이브 갱신 순서로 실행한다.
// 이번 주 공지를 이미 받아왔으면 일요일(이벤트 종료)까지 넥슨 조회를 멈춘다.
// probeImage·sanitizeHtml 은 러너 전용 후처리다(대표 이미지 크기 조회, 파서 기반 새니타이즈).
export async function runScheduledSyncJob({
  kv,
  apiKey,
  vapid = null,
  gemini = null,
  now = new Date(),
  fetchImpl = fetch,
  retry = null,
  sanitizeHtml = null,
  probeImage = true,
  webhookSecret = null,
}) {
  const postProcess = {
    probeImage,
    ...(sanitizeHtml ? { sanitizeHtml } : {}),
  };
  const syncOptions = {
    vapid,
    gemini,
    ...(retry ? { fetchRetry: retry } : {}),
    ...postProcess,
  };
  const cached = await readCachedSundayEvent(kv);
  const summaryPending = Boolean(cached?.summaryPendingSince && gemini?.apiKey?.trim());
  if (cached?.notice && !summaryPending && isNoticeEventActive(cached.notice, now)) {
    const state = await readSyncState(kv);
    console.log(
      JSON.stringify({
        message: 'scheduled_sync_skipped_active_notice',
        noticeId: cached.notice.noticeId,
        dateEventEnd: cached.notice.dateEventEnd,
      })
    );
    if (probeImage) await backfillActiveNoticeImageSize(kv, cached, fetchImpl, now);
    await refreshDueArchivedNotices(kv, apiKey, now, fetchImpl, postProcess);
    await dispatchDueReminders(kv, vapid, now);
    const activeSummary = (await readCachedAiSummary(kv, cached.notice))?.summary ?? null;
    await dispatchWebhookNotifications(kv, cached.notice, activeSummary, fetchImpl, webhookSecret);
    await dispatchRetryQueue(kv, vapid, fetchImpl);
    return {
      scheduled: { action: 'skipped_active_notice', attempts: state?.attempts ?? 0 },
      periodic: { action: 'skipped_active_notice' },
      ok: true,
    };
  }

  const { fetchRetry: _ignoredRetry, ...periodicOptions } = syncOptions;
  const scheduled = await runScheduledSync(kv, apiKey, now, fetchImpl, syncOptions);
  // 평일 일일 4회 시도가 모두 소진된(skipped_exhausted) 뒤에도 수동 workflow_dispatch로
  // 복구할 수 있도록 주기 갱신(runPeriodicRefresh) 경로는 열어 둔다.
  const periodic =
    scheduled.action === 'skipped_success' || scheduled.action === 'skipped_exhausted'
      ? await runPeriodicRefresh(kv, apiKey, now, fetchImpl, periodicOptions)
      : scheduled.action === 'failed'
        ? { action: 'skipped_after_scheduled' }
        : { action: 'skipped_fresh' };
  await refreshDueArchivedNotices(kv, apiKey, now, fetchImpl, postProcess);
  await dispatchDueReminders(kv, vapid, now);
  const afterSync = await readCachedSundayEvent(kv);
  const afterSummary = afterSync?.notice
    ? (await readCachedAiSummary(kv, afterSync.notice))?.summary ?? null
    : null;
  await dispatchWebhookNotifications(kv, afterSync?.notice ?? null, afterSummary, fetchImpl, webhookSecret);
  await dispatchRetryQueue(kv, vapid, fetchImpl);
  const ok = scheduled.action !== 'failed' && periodic.action !== 'failed';
  return { scheduled, periodic, ok };
}

function readWranglerConfig() {
  try {
    const parsed = JSON.parse(readFileSync(join(ROOT, 'wrangler.jsonc'), 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function readWranglerVars() {
  const config = readWranglerConfig();
  return config.vars && typeof config.vars === 'object' ? config.vars : {};
}

function readWranglerKvNamespaceId(binding = BINDING) {
  const config = readWranglerConfig();
  const list = Array.isArray(config.kv_namespaces) ? config.kv_namespaces : [];
  const found = list.find((entry) => entry && entry.binding === binding && typeof entry.id === 'string');
  return found ? found.id : null;
}

export function resolveSyncConfig(env = process.env) {
  const vars = readWranglerVars();
  const vapidPublicKey = env.VAPID_PUBLIC_KEY?.trim() || vars.VAPID_PUBLIC_KEY;
  const vapidPrivateKey = env.VAPID_PRIVATE_KEY?.trim();
  const vapidSubject = env.VAPID_SUBJECT?.trim() || vars.VAPID_SUBJECT;
  const geminiApiKey = env.GEMINI_API_KEY?.trim();
  const geminiModel = env.GEMINI_MODEL?.trim();
  return {
    apiKey: env.NEXON_API_KEY?.trim() ?? '',
    vapid:
      vapidPublicKey && vapidPrivateKey && vapidSubject
        ? { publicKey: vapidPublicKey, privateKey: vapidPrivateKey, subject: vapidSubject }
        : null,
    gemini: geminiApiKey ? { apiKey: geminiApiKey, ...(geminiModel ? { model: geminiModel } : {}) } : null,
    webhookSecret: env.PUSH_WEBHOOK_SECRET?.trim() || null,
  };
}

const ACTION_LABELS = {
  synced: '당일 동기화 완료',
  waiting_notice: '금요일 공지 대기',
  failed: '실패',
  skipped_success: '이미 성공해 생략',
  skipped_exhausted: '오늘 최대 시도 소진',
  skipped_active_notice: '이번 주 공지 진행 중으로 생략',
  skipped_after_scheduled: '예약 동기화 실패로 생략',
  skipped_fresh: '캐시 최신으로 생략',
  refreshed: '주기 갱신 완료',
};

function labelAction(action) {
  return ACTION_LABELS[action] ?? action ?? '알 수 없음';
}

function oneLine(value) {
  return String(value).replace(/\s+/g, ' ').trim();
}

function formatKstTime(now) {
  try {
    return new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul',
      dateStyle: 'medium',
      timeStyle: 'medium',
    }).format(now);
  } catch {
    return now.toISOString();
  }
}

export function summarizeScheduledSyncFailure(result) {
  const parts = [];
  if (result?.scheduled?.action === 'failed') {
    parts.push(
      `예약 동기화 실패 (시도 ${result.scheduled.attempts ?? 0}회): ${oneLine(
        result.scheduled.error ?? '원인 미상'
      )}`
    );
  }
  if (result?.periodic?.action === 'failed') {
    parts.push(`주기 갱신 실패: ${oneLine(result.periodic.error ?? '원인 미상')}`);
  }
  return parts.length > 0 ? parts.join(' / ') : '동기화 작업이 실패했습니다.';
}

export function buildScheduledSyncFailureMarkdown(result, now = new Date()) {
  const scheduled = result?.scheduled;
  const periodic = result?.periodic;
  const lines = [
    '## ❌ Scheduled Sync 실패',
    '',
    `- 실행 시각: ${formatKstTime(now)} (${now.toISOString()})`,
    `- 요약: ${summarizeScheduledSyncFailure(result)}`,
  ];
  if (scheduled) {
    lines.push(
      `- 예약 동기화: ${labelAction(scheduled.action)}${
        scheduled.action === 'failed' ? ` — ${oneLine(scheduled.error ?? '원인 미상')}` : ''
      }`
    );
  }
  if (periodic) {
    lines.push(
      `- 주기 갱신: ${labelAction(periodic.action)}${
        periodic.action === 'failed' ? ` — ${oneLine(periodic.error ?? '원인 미상')}` : ''
      }`
    );
  }
  lines.push('', '상세 원인은 로그의 `gemini_summary_*`, `nexon_*`, `wrangler_kv_retry` 항목을 확인하세요.');
  return `${lines.join('\n')}\n`;
}

function buildActionFailureMarkdown(message, now = new Date()) {
  return [
    '## ❌ Scheduled Sync 실패',
    '',
    `- 실행 시각: ${formatKstTime(now)} (${now.toISOString()})`,
    `- 원인: ${oneLine(message)}`,
    '',
    '상세 로그를 확인하세요.',
    '',
  ].join('\n');
}

function escapeWorkflowCommand(value) {
  return String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

export function reportActionFailure({
  title = 'Scheduled Sync 실패',
  message,
  markdown,
  result,
  summaryPath = process.env.GITHUB_STEP_SUMMARY,
} = {}) {
  const payload = { status: 'error', message };
  if (result) {
    payload.scheduled = result.scheduled;
    payload.periodic = result.periodic;
  }
  console.error(JSON.stringify(payload));
  console.error(`::error title=${title}::${escapeWorkflowCommand(message)}`);
  if (summaryPath && markdown) {
    try {
      appendFileSync(summaryPath, markdown.endsWith('\n') ? markdown : `${markdown}\n`);
    } catch (err) {
      console.error(
        JSON.stringify({
          message: 'github_step_summary_write_failed',
          error: err instanceof Error ? err.message : String(err),
        })
      );
    }
  }
}

async function main() {
  const { apiKey, vapid, gemini, webhookSecret } = resolveSyncConfig();
  if (!apiKey) {
    const message = 'NEXON_API_KEY가 설정되지 않아 동기화를 실행할 수 없습니다. GitHub Actions Secret을 확인하세요.';
    console.error(JSON.stringify({ message: 'scheduled_sync_missing_api_key' }));
    reportActionFailure({
      message,
      markdown: buildActionFailureMarkdown(message),
    });
    process.exit(1);
  }
  const kv = createRemoteKvStore();
  // 파서 기반 새니타이즈는 러너에서만 한다 (불러오지 못하면 null → 정규식 필터만 사용).
  const sanitizeHtml = await createNoticeSanitizer();
  let result;
  try {
    result = await runScheduledSyncJob({
      kv,
      apiKey,
      vapid,
      gemini,
      retry: DEFAULT_NOTICE_FETCH_RETRY,
      sanitizeHtml,
      webhookSecret,
    });
  } finally {
    // 실패 경로에서도 동기화 상태/캐시 기록은 반영해 다음 실행의 재시도 판정을 유지한다.
    await kv.flush();
  }
  if (result.ok) {
    console.log(
      JSON.stringify({ status: 'ok', scheduled: result.scheduled, periodic: result.periodic })
    );
    return;
  }
  reportActionFailure({
    message: summarizeScheduledSyncFailure(result),
    markdown: buildScheduledSyncFailureMarkdown(result),
    result,
  });
  process.exit(1);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main().catch((err) => {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(errorMessage);
    reportActionFailure({
      message: `동기화 스크립트 예외: ${oneLine(errorMessage)}`,
      markdown: buildActionFailureMarkdown(`동기화 스크립트 예외: ${errorMessage}`),
    });
    process.exit(1);
  });
}

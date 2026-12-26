import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { buildSundayPushPayload } from '../worker/push.ts';
import type { SundayEventNotice } from '../worker/nexon.ts';
import { PUSH_FALLBACK_TIMEOUT_MS, attachAiSummary } from '../worker/sync.ts';
import { buildShareText } from '../src/share.ts';
import { showTestNotification } from '../src/test-notification.ts';
import { sundayTitle } from '../worker/seo.ts';
import { noticeHash } from '../worker/change.ts';

function sampleNotice(noticeId = 1453, title = '스페셜 썬데이 메이플'): SundayEventNotice {
  return {
    noticeId,
    title,
    url: `https://maplestory.nexon.com/News/Event/${noticeId}`,
    imageUrl: 'https://lwi.nexon.com/maplestory/2026/1217_sundaymaple/test.png',
    startAt: '2026-12-27 00:00',
    endAt: '2026-12-27 23:59',
    dateEventEnd: '2026-12-27T23:59+09:00',
    contentsHtml: '<div>본문</div>',
  };
}

test('A2: buildSundayPushPayload 신규/수정 tag·renotify·actions 분리', () => {
  const fresh = buildSundayPushPayload(sampleNotice(), '요약 문구');
  assert.equal(fresh.tag, 'sunday-new-1453');
  assert.equal(fresh.renotify, false);
  assert.deepEqual(fresh.actions, [{ action: 'open_notice', title: '공지 보기' }]);
  assert.equal(fresh.noticeUrl, 'https://maplestory.nexon.com/News/Event/1453');

  const edit = buildSundayPushPayload(sampleNotice(), '수정 요약', 'edit');
  assert.equal(edit.tag, 'sunday-edit-1453');
  assert.equal(edit.renotify, true);
  assert.equal(edit.body, '수정 요약');
});

test('A2: 수정 푸시 fallback 본문 유지', () => {
  const edit = buildSundayPushPayload(sampleNotice(), null, 'edit');
  assert.equal(edit.body, '새로운 썬데이 메이플 이벤트가 도착했어요!');
  assert.equal(edit.renotify, true);
});

test('A3: PUSH_FALLBACK_TIMEOUT_MS는 30분', () => {
  assert.equal(PUSH_FALLBACK_TIMEOUT_MS, 30 * 60 * 1000);
});

test('A1: sw.js 알림 옵션 renotify 기본 false·actions 파싱·noticeUrl 우선', async () => {
  const sw = await readFile(new URL('../public/sw.js', import.meta.url), 'utf-8');
  assert.match(sw, /renotify:\s*payload\.renotify === true/);
  assert.match(sw, /Array\.isArray\(payload\.actions\)/);
  assert.match(sw, /const rawUrl = data\.noticeUrl \|\| data\.url \|\| '\/'/);
  assert.match(sw, /addEventListener\('notificationclick'/);
});

test('A4: attachAiSummary highlights 첨부(최대 5개)', async () => {
  const notice = sampleNotice();
  const contentsHash = await noticeHash(notice);
  const kv = {
    async get() {
      return {
        noticeId: 1453,
        imageUrl: 'https://lwi.nexon.com/maplestory/2026/1217_sundaymaple/test.png',
        contentsHash,
        summary: '요약',
        highlights: ['혜택1', '혜택2', '', '혜택4', '혜택5', '혜택6'],
        model: 'gemini-helium',
        createdAt: '2026-12-26T00:00:00.000Z',
      };
    },
    async put() {},
    async delete() {},
    async list() {
      return { keys: [], list_complete: true };
    },
  } as never;
  const attached = await attachAiSummary(kv as never, notice);
  assert.equal(attached.summary, '요약');
  assert.deepEqual(attached.highlights, ['혜택1', '혜택2', '혜택4', '혜택5', '혜택6']);
});

test('A4: attachAiSummary highlights 없으면 원본 유지', async () => {
  const kv = {
    async get() {
      return null;
    },
    async put() {},
    async delete() {},
    async list() {
      return { keys: [], list_complete: true };
    },
  } as never;
  const attached = await attachAiSummary(kv as never, sampleNotice());
  assert.equal(attached.summary, undefined);
  assert.equal(attached.highlights, undefined);
});

test('A4: buildShareText highlights 불릿 추가(없으면 기존 3단 형식)', () => {
  const notice = sampleNotice(1421, '특별 이벤트');
  const plain = buildShareText(notice);
  assert.equal(
    plain,
    `${sundayTitle(notice.startAt)}\n2026-12-27 00:00부터 2026-12-27 23:59까지 진행하는 특별 이벤트 이벤트 내용과 공식 공지를 확인하세요.\n\nhttps://sundaynotification.yunyun.page/?notice=1421`
  );

  const withHighlights = buildShareText({ ...notice, summary: '요약 문구', highlights: ['혜택 A', '혜택 B'] });
  assert.match(withHighlights, /요약 문구\n• 혜택 A\n• 혜택 B\n\nhttps:\/\/sundaynotification\.yunyun\.page\/\?notice=1421$/);
});

test('A5: showTestNotification은 권한이 있으면 로컬 알림을 띄우고 없으면 거부한다', async () => {
  const shown: Array<{ title: string; options: unknown }> = [];
  const registration = {
    async showNotification(title: string, options: { body: string; tag: string; data: { url: string; noticeUrl: string } }) {
      shown.push({ title, options });
    },
  };

  assert.equal(await showTestNotification(registration, 'granted', 1234), 'shown');
  assert.equal(shown.length, 1);
  assert.equal(shown[0]?.title, '썬데이 메이플 알림 테스트');
  assert.deepEqual(shown[0]?.options, {
    body: '이 알림이 보이면 알림 설정이 정상이에요.',
    tag: 'sunday-test-1234',
    data: { url: '/', noticeUrl: '' },
  });

  assert.equal(await showTestNotification(registration, 'default', 1234), 'denied');
  assert.equal(await showTestNotification(registration, 'denied', 1234), 'denied');
  assert.equal(shown.length, 1);

  const failing = {
    async showNotification() {
      throw new Error('boom');
    },
  };
  assert.equal(await showTestNotification(failing, 'granted', 1234), 'failed');
});

test('A5: 알림 모달의 테스트 알림 버튼이 훅·App까지 연결돼 있다', async () => {
  const header = await readFile(new URL('../src/components/Header.tsx', import.meta.url), 'utf-8');
  assert.match(header, /onTestPush\?: \(\) => void/);
  assert.match(header, /테스트 알림 보내기/);
  assert.match(header, /onClick=\{handleTestPush\}/);

  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf-8');
  assert.match(app, /onTestPush=\{\(\) => void push\.sendTestNotification\(\)\}/);

  const hook = await readFile(new URL('../src/hooks/usePushNotification.ts', import.meta.url), 'utf-8');
  assert.match(hook, /showTestNotification\(reg, Notification\.permission\)/);
  assert.match(hook, /sendTestNotification/);
});

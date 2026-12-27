# 일요일 요정 (sundaynotification)

Last updated: 2026-12-27

메이플스토리 `썬데이` 이벤트의 최신 공지와 수집된 이벤트 아카이브를 제공하는 페이지입니다.
Cloudflare Workers (서버 렌더링 + API + KV + Web Push) 위에서 동작하는 Vite + React + TypeScript 앱입니다. 주기 동기화는 Cloudflare Workers Cron이 아니라 GitHub Actions schedule이 러너에서 수집·가공 후 wrangler CLI로 KV에 직접 기록해 수행합니다 (내부 지침은 `AGENTS.md` 참고).

운영 사이트: https://sundaynotification.yunyun.page/

## 실제 작동 화면

2026-12-12에 운영 사이트에서 직접 캡처한 화면입니다. 아래 캡처는 뷰포트가 아닌 **페이지 전체를 한 장으로 찍은 뒤 축소해 표시**한 것입니다 (원본 너비 1893px → 표시 너비 720px, 약 38% 축소).

### 홈 (이번 주 썬데이)

<img src="docs/screenshots/home-full.png" alt="홈 화면 - 진행 중인 이번 주 썬데이 메이플 공지 (전체 페이지 캡처, 원본 1893×2129px를 너비 720px로 약 38% 축소 표시)" width="720">

- 진행 중인 공지의 본문 이미지·기간이 그대로 렌더링되고, 상단에서 공식 공지 링크와 공유를 제공합니다.
- 푸시 알림 토글(종 아이콘)과 테마 토글(해 아이콘)이 헤더에 있습니다.

### 지난 썬데이 아카이브 목록 (`/events`)

<img src="docs/screenshots/events-full.png" alt="지난 썬데이 아카이브 목록 (전체 페이지 캡처, 원본 1893×1611px를 너비 720px로 약 38% 축소 표시)" width="720">

- 종료된 공지만 최신 순으로 표시됩니다. 진행 중인 공지는 목록에서 제외됩니다.

### 이벤트 상세 (`/events/:noticeId`)

<img src="docs/screenshots/event-1425-full.png" alt="이벤트 상세 화면 - 12월 13일 썬데이 메이플 (전체 페이지 캡처, 원본 1893×2229px를 너비 720px로 약 38% 축소 표시)" width="720">

- 개별 공지 페이지도 서버 렌더링되며, 공유 시 OG 미리보기에도 같은 제목/요약이 적용됩니다.

## 핵심 기능

- 이번 주 썬데이 공지 표시 — 본문 이미지·기간 렌더링, 공식 공지 링크·공유 제공
- 지난 썬데이 아카이브 — 목록 `/events`(키워드 검색 `?q=`), 상세 `/events/:noticeId` (종료 공지만 노출)
- Web Push 알림 — 구독/해제/발송(RFC 8291 + VAPID), 알림 종류별 설정(본문 수정 알림·이벤트 리마인더), D-1/D-day 마감 리마인더, 실패 구독 재시도 큐, 테스트 알림 버튼, 만료 구독 자동 정리
- Discord 웹훅 알림 — 등록된 웹훅으로 새 공지 발송(HMAC-SHA256 서명 선택)
- 발송 통계 — `/api/stats`에서 최근 30일 일별 발송 결과 공개
- AI 본문 요약 (Gemini, 무료 티어 모델 폴백 체인, 선택 기능) — OG·공유 미리보기·푸시 본문에 활용
- 개인정보 처리방침 `/privacy`, 검색 색인 경로 `/sitemap.xml`·`/robots.txt`

## Tech Stack

| 구분 | 내용 |
|---|---|
| 런타임·인프라 | Cloudflare Workers + KV(`SUNDAY_KV`), Node 24 (`engines.node >= 24`) |
| 프런트엔드 | Vite 8 + React 19 + TypeScript 7 (`tsc -b`), `@vitejs/plugin-react`, `@cloudflare/vite-plugin` |
| 워커 | `wrangler` 4 (`wrangler.jsonc`, `nodejs_compat`, assets SPA fallback) |
| 의존성 | `dompurify`(본문 방어), `@block65/webcrypto-web-push`(푸시), `jsdom`(러너 전용) |
| 테스트 | node:test 단위 테스트 6종 |

## Prerequisites & Setup

- Node 24 이상 (`package.json` `engines`, CI `node-version: 24`)
- 설치: `npm ci`
- 로컬 시크릿: `cp .dev.vars.example .dev.vars` 후 `VAPID_PUBLIC_KEY`·`VAPID_PRIVATE_KEY`·`VAPID_SUBJECT`·`PUSH_TEST_SECRET` 입력 (`.dev.vars`는 git에 올라가지 않음)
- 로컬 실행: `npm run dev` — **localhost 요청은 워커가 운영 API(`/api/*`)를 실시간 조회**해 SSR·API에 사용하며, 실패하면 로컬 KV로 폴백
- 로컬 러너(`npm run sync:scheduled`) 실행 시 셸 환경변수로 `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `NEXON_API_KEY`, `GEMINI_API_KEY`(선택) 등을 직접 지정

## Commands

```bash
npm ci                    # 설치
npm run dev               # HMR 개발 서버
npm run dev:cloud         # 운영 KV 스냅샷(pull) 후 dev
npm run preview:cloud     # 배포 빌드 서빙 (페이지 이동 플래시 없음, 권장)
npm run kv:pull           # 운영 KV를 로컬 KV로 스냅샷 복사
npm run cf:types          # wrangler types (worker-configuration.d.ts 생성)
npm run typecheck         # tsc -b
npm test                  # node:test 단위 테스트
npm run build             # tsc -b && vite build
npm run deploy            # build 후 wrangler deploy
npm run deploy:dry-run    # 배포 드라이런
npm run sync:scheduled    # 주기 동기화 러너 수동 실행 (환경변수 필요)
npm run push:test         # 푸시 드라이런 (대상 수만 확인)
npm run push:test-sunday  # 실제 썬데이 페이로드 드라이런
npm run push:test -- --send   # 실제 발송 (y 확인)
```

Worker 시크릿 수동 등록: `npx wrangler login`, `npx wrangler secret put VAPID_PRIVATE_KEY`, `npx wrangler secret put PUSH_TEST_SECRET`.

## Project Structure

```text
worker/        Cloudflare Worker (SSR 페이지·API 라우트·KV·Web Push·Gemini·SEO·보안 헤더)
scripts/       러너 스크립트 (scheduled-sync.mjs, sanitize-notice.mjs, pull-cloud-kv.mjs, test-push.mjs)
src/           React UI (페이지·컴포넌트·훅·스타일 토큰)
tests/         node:test 단위 테스트
public/        sw.js, manifest.webmanifest, favicon, theme-init.js, _headers
docs/          감사 노트, 스크린샷
.github/workflows/deploy.yml          main 푸시 시 단일 job 검증 + Cloudflare 배포 (수동 dispatch 시 시크릿 동기화, 문서 paths-ignore)
.github/workflows/scheduled-sync.yml  한국 시각 매일 09~12시(매 시 07분) 러너 동기화 실행
.github/workflows/keepalive.yml       매주 월요일 heartbeat 커밋(공개 저장소 60일 무활동 스케줄 비활성화 방지)
wrangler.jsonc Workers, KV, VAPID 공개 설정 (Cron 트리거 없음)
AGENTS.md      내부 지침 (스케줄링 규칙 등)
```

홈, 이벤트 아카이브(`/events`, `/events/:noticeId`), 개인정보 처리방침(`/privacy`)은 Worker가 첫 HTML을 서버 렌더링합니다. `/events`는 `?q=` 키워드로 제목·본문 텍스트를 대소문자 구분 없이 필터링합니다. 수집된 이벤트 공지는 KV에 보관하고 25일 경과 시 넥슨 API에서 갱신하며, `/sitemap.xml`과 `/robots.txt`에서 검색 색인 경로를 제공합니다. API 데이터가 30일 이내 갱신되지 않으면 아카이브에서 제외됩니다.

## Deployment

`main` 브랜치 푸시 또는 `workflow_dispatch` 시 `.github/workflows/deploy.yml`의 단일 job(`verify-and-deploy`)이 타입체크·단위 테스트·프로덕션 빌드(`vite build` + `postbuild`)를 검증한 뒤 Cloudflare Workers로 자동 배포합니다. 문서 변경(`docs/**`, `*.md`, `.github/heartbeat.md`)은 `paths-ignore`로 생략하며, `VAPID_PRIVATE_KEY` 시크릿 동기화는 `workflow_dispatch`의 `sync_secrets` 옵션으로 실행합니다. Workers Cron은 사용하지 않으며(`wrangler.jsonc`에 `triggers` 없음), 주기 실행은 `.github/workflows/scheduled-sync.yml`의 GitHub Actions schedule이 담당합니다. 세 워크플로의 모든 job에는 `timeout-minutes` 상한이 있고(검증·배포 20분, 동기화 45분, keepalive 10분), Node 24 이상이 필요합니다. PR 실행은 `cancel-in-progress: true`로 최신 커밋만 검증합니다.

## API & 운영 예시

### 헬스 체크 (`GET /api/health`)

```bash
curl https://sundaynotification.yunyun.page/api/health
```

```json
{"status":"ok","service":"sundaynotification","lastSyncAt":"2026-12-19T00:07:41.321Z","summaryPending":false,"summaryPendingSince":null,"stale":false}
```

- `lastSyncAt`은 러너가 마지막으로 넥슨 원본을 동기화한 시각(UTC)입니다. `summaryPending`은 AI 요약을 아직 확보하지 못한 공지라는 뜻이고, `summaryPendingSince`는 그 상태가 시작된 시각입니다.
- `stale`은 러너 정체 감지용입니다. 캐시가 없거나, **마지막 동기화 시각과 이번 주 공지 종료 시각 중 늦은 쪽**에서 30시간이 지났으면 `true`입니다. 공지 종료 시각을 기준에 넣는 이유는 러너가 이번 주 공지를 받아온 뒤 일요일 종료까지 갱신을 멈추기 때문입니다(그동안 `lastSyncAt`이 며칠 전 값으로 남는 것은 정상입니다). 단, AI 요약이 보류 중(`summaryPendingSince` 존재)일 때는 러너가 계속 재시도해야 하므로 종료 시각 유예를 두지 않고 마지막 동기화 시각 기준으로 판정합니다.
- `/api/health`는 정체 여부와 관계없이 항상 HTTP 200입니다. 따라서 외부 업타임 모니터에는 HTTP 상태 감시만으로는 미발화·정체를 알 수 없으니 본문 검사 규칙(예: 본문에 `"stale":false`가 없으면 알림)을 함께 걸어야 합니다.

### 발송 통계 (`GET /api/stats`)

```json
{"daily":[{"date":"2026-12-26","sent":12,"failed":1,"removed":0,"subscribers":30}]}
```

- 러너가 발송 결과를 `push:stats:daily:v1:{YYYY-MM-DD}`(UTC 날짜, 90일 TTL)에 누적하고, `/api/stats`는 최신순 최대 30일을 `Cache-Control: public, max-age=60`으로 반환합니다.

### API 라우트 (Worker `handler.ts` `API_ROUTES`)

- `GET /api/health`, `GET /api/stats`, `GET /api/sunday-event`, `GET /api/sunday-events`, `GET /api/push/vapid-public-key`
- `POST /api/push/subscribe`, `POST /api/push/unsubscribe`, `POST /api/push/test`

공지 기간이 끝난 캐시는 응답 시점에 자동으로 `notice: null`이 됩니다. `summary`는 AI 요약(`GEMINI_API_KEY` 설정 시)이 있으면 채워지고 없으면 `null`입니다. Worker는 KV 캐시를 읽어 서빙만 하며 갱신은 GitHub Actions 스케줄 동기화가 담당합니다.

### 푸시 구독 (`POST /api/push/subscribe`)

브라우저의 PushManager 구독 결과를 그대로 보냅니다. Origin이 없으면 403, 형식이 잘못되면 400을 반환합니다. 구독 해제는 `POST /api/push/unsubscribe`입니다. 구독 등록은 열려 있는 엔드포인트라 아래 제한을 둡니다.

- **푸시 서비스 화이트리스트**: 엔드포인트 호스트가 `fcm.googleapis.com`(Chrome·Edge·삼성 인터넷 등), `updates.push.services.mozilla.com`(Firefox), `web.push.apple.com`(Safari·iOS 홈 화면 앱), `notify.windows.com`(Windows Edge) 중 하나여야 합니다. 그 외 호스트, 사설·링크로컬 IP(IPv6 포함), 기본 포트 외 포트, 사용자정보가 붙은 주소는 400입니다. 목록에 없는 브라우저의 푸시 서비스는 Worker 변수 `PUSH_ALLOWED_ENDPOINT_HOSTS`(쉼표 구분)로 추가합니다.
- **구독 수 상한**: `PUSH_MAX_SUBSCRIPTIONS`(기본 500, `worker/push.ts` `DEFAULT_MAX_PUSH_SUBSCRIPTIONS`)까지 저장하고 가득 차면 `503`(`code: subscription_limit_reached`)을 반환합니다. 판정은 카운터 키(`push:stats:subscription-count:v1`) 1회 읽기로 끝내고 상한 근처에서만 실제 목록 수로 재집계합니다. 카운터 갱신은 구독 본문을 저장한 뒤 best-effort로 수행해 동시 구독으로 KV 단일 키 쓰기 제한(초당 1회)에 걸려도 정상 구독이 실패하지 않습니다. 같은 구독 정보의 재등록은 30일 이내면 KV에 쓰지 않습니다. 구독 보관은 최대 365일(`PUSH_SUB_TTL_SECONDS`)입니다.
- **알림 종류 설정**: 구독 본문에 `preferences: { editAlerts?: boolean, reminders?: boolean }`를 함께 보내면 `push:sub:*` 레코드에 저장됩니다. `editAlerts: false`는 본문 수정 푸시를, `reminders: false`는 D-1/D-day 리마인더를 건너뜁니다. 값이 없으면 전체 수신(구버전 구독 호환)이고 boolean이 아닌 값은 무시합니다. 알림 안내 모달의 체크박스가 이 값을 보냅니다.

### 푸시 테스트 발송 (`POST /api/push/test`)

`PUSH_TEST_SECRET`을 헤더(`x-push-test-secret`)로 보내야만 호출됩니다 (미설정 시 fail-closed 403). **기본은 드라이런**이라 대상 구독자 수만 세고, 본문에 `send: true`가 있어야 전 구독자에게 실제 발송합니다. 로컬 스크립트(`scripts/test-push.mjs`, `.dev.vars`의 `PUSH_TEST_SECRET` 사용)도 같은 규칙입니다.

알림 안내 모달의 **테스트 알림 보내기** 버튼은 이 서버 라우트(전 구독자 발송·시크릿 필요)를 쓰지 않고, 현재 기기의 서비스워커(`ServiceWorkerRegistration.showNotification`)로 로컬 알림을 띄워 알림 권한과 표시 경로를 확인합니다(`src/test-notification.ts`).

## 자동 동기화 & Web Push 알림

- **스케줄**: GitHub Actions(`.github/workflows/scheduled-sync.yml`)가 **한국 시각 매일 09~12시(매 시 07분)에만** 러너에서 `scripts/scheduled-sync.mjs`를 실행해 수집·요약·푸시 후 Cloudflare KV REST API(`GET /values`, `GET /keys`, `PUT /bulk`, `POST /bulk/delete`, 자격증명 부재 시 비동기 wrangler CLI 폴백)로 KV에 직접 기록합니다(Worker HTTP 동기화 엔드포인트 없음, Worker는 KV 읽기 전용). 스크립트는 당일 1회 동기화(`runScheduledSync`, KST 날짜 기준 첫 성공 후 당일 생략)와 캐시 15분 stale 시 원본 재조회(`runPeriodicRefresh`)를 순서대로 실행하되, 이번 주 공지를 받아오면 일요일(이벤트 종료)까지 건너뛰어 갱신을 멈춥니다. GitHub Actions cron은 best-effort(지연/누락 가능)이며, 지연·누락으로 하루 동기화 창이 통째로 비면 `/api/health`의 `stale`이 `true`가 됩니다(판정 기준은 헬스 체크 항목 참고).
- **재시도**: 넥슨 조회는 금요일(KST) 공지 대기 또는 조회 예외 시 1분 간격으로 최대 3회 재시도하며, 비금요일 정상 빈 응답(`notice: null`)과 `runPeriodicRefresh`에서는 빈 응답 재시도를 하지 않습니다. Gemini 요약은 **무료 티어(Free tier)에서 호출 가능한 모델만** 사용해야 하며, 기본 폴백 체인은 `gemini-helium` → `gemini-4-hydrogen` → `gemini-3.8-flash` → `gemini-3.6-flash`입니다(유료 전용 모델 `gemini-4-neon`, `gemini-4-carbon` 등 제외; `worker/gemini.ts` `GEMINI_MODEL_CHAIN`). 모델 한도 메시지(429/quota·`RESOURCE_EXHAUSTED` 등)를 받으면 바로 다음 모델로 폴백하고, 인증/권한 오류(401/403)는 재시도·폴백 없이 즉시 실패합니다. 그 외 비재시도 4xx(400/404 등, 408 제외)는 같은 모델 재시도 없이 바로 다음 모델로 넘어가며, `503 high demand` 응답은 1회만 재시도(총 2회 시도)하고 즉시 다음 무료 모델로 폴백합니다. 그 밖의 일시 오류(408·5xx·타임아웃·네트워크·파싱 실패)는 10초 간격으로 3회 재시도한 뒤 다음 모델로 넘어갑니다(모델별 최대 4회). 실패 시 기존 정상 캐시는 유지되고 다음 스케줄과 주기 갱신에서 다시 시도됩니다. 본문 수정이 감지됐지만 푸시가 보류된 경우(요약 실패 등) 수정 이력(`sunday:notice-change:v1:`)을 기준으로 다음 갱신 때 발송을 재시도합니다. 한쪽만 실패해도 전체 실패로 보고해 GitHub Actions UI에 실패가 노출되며, 실패 단계·시도 횟수·원인은 오류 어노테이션(`::error`)·Step Summary·KV 동기화 상태 `lastError`에 남습니다.
- **즉시 푸시 발송**: 썬데이 메이플 공지와 이미지를 가져오는 즉시, 동일한 `(noticeId, imageUrl)` 조합에 대해 최초 1회만 RFC 8291 암호화 + VAPID 서명으로 구독자에게 알림(이벤트 이미지 포함)을 발송합니다. 본문만 수정된 경우 별도 수정 키(`notice-change` 해시)로 1회만 수정 푸시를 보냅니다. 만료(`404`/`410`)된 구독은 자동 정리됩니다. 알림 클릭은 공식 공지(`noticeUrl`)를 우선 열며(외부 URL 및 `open_notice` 액션은 `openWindow`로 바로 이동), 수정 푸시는 신규 푸시와 tag/topic을 분리해 재알림(`renotify`)을 보냅니다.
- **마감 리마인더**: 러너가 매 실행마다 캐시 공지의 `dateEventEnd`(KST)를 기준으로 전날(D-1)·당일(D-day)에 `dispatchDueReminders`로 리마인더를 보냅니다. 종류별 중복 방지 키(`sunday:push:reminder:v1:{noticeId}:{d1|day}`)로 1회만 발송하고, `reminders: false` 구독은 건너뜁니다.
- **실패 재시도 큐**: 발송에 실패한 구독은 구독·페이로드 스냅샷을 `push:retry:v1:{해시}`(1일 TTL)에 저장하고, 다음 러너 실행의 `dispatchRetryQueue`가 재발송합니다. 성공·만료(410) 시 큐에서 지우고 만료 구독은 정리합니다.
- **Discord 웹훅**: `push:webhook:*`에 수동으로 등록된 웹훅 레코드(`{ "url": "https://..." }`)로 새 공지와 캐시된 AI 요약을 발송합니다. `PUSH_WEBHOOK_SECRET`이 설정돼 있으면 본문 HMAC-SHA256을 `x-webhook-signature` 헤더에 실어 보내며, 중복 방지는 `sunday:push:webhook-last:v1:{noticeId}`(구 `push:webhook:last:{noticeId}` 이중 읽기 호환)로 공지+이미지당 1회만 보냅니다.
- **아카이브 키워드 검색**: `/events?q=<키워드>`로 제목·본문 텍스트 부분일치 검색이 가능합니다(현재 별도 UI 검색 입력창 없이 URL 쿼리로 제공).
- **발송 통계**: 각 발송 결과를 `push:stats:daily:v1:{YYYY-MM-DD}`에 누적해 `/api/stats`로 공개합니다.
- **AI 본문 요약 (선택)**: `GEMINI_API_KEY`가 설정되어 있으면 무료 티어 지원 모델인 Gemini Helium(`gemini-helium`, `GEMINI_MODEL`로 변경 가능 — 반드시 무료 티어 호출 가능 모델만 지정)이 본문 이미지를 읽어 핵심 혜택을 추출하고, 실패 시 `gemini-4-hydrogen` → `gemini-3.8-flash` → `gemini-3.6-flash` 순으로 폴백합니다. 푸시 제목은 `{M}월 {D}일({요일}) 썬데이 메이플`이고, 본문에는 제목·기간 줄 없이 AI 요약만 실립니다. 요약은 KV(`sunday:ai-summary:v1:{noticeId}`, 30일)에 캐시해 재시도 시 재호출하지 않으며, 이미 발송한 공지여도 캐시에 요약이 없으면 OG/공유 미리보기용으로 생성하되 푸시는 중복 차단으로 다시 보내지 않습니다. Gemini가 설정된 경우 요약이 확보될 때까지 푸시를 보류하고(스케줄 동기화는 실패로 처리해 다음 시도에서 재시도), 키가 설정되지 않은 경우에는 `새로운 썬데이 메이플 이벤트가 도착했어요!` 폴백 본문으로 발송합니다. 단 A3 정책: 요약 보류가 30분(`worker/sync.ts` `PUSH_FALLBACK_TIMEOUT_MS`)을 경과하면 요약 없는 폴백 본문으로 즉시 발송하며, `summaryPendingSince`는 유지돼 OG/공유용 요약 재시도는 계속됩니다. 같은 요약은 `/api/sunday-event` 응답의 `summary` 필드(최상위 + `notice.summary`, 없으면 `null`)로 내려가 공유 문구와 홈/상세 OG 미리보기(`og:description`)에도 기간 템플릿보다 우선해 쓰이며, 지난 썬데이 아카이브의 설명은 meta/OG 모두 정적 문구를 사용합니다. 공유 문구는 `{M}월 {D}일(일) 썬데이 메이플 - 일요일 요정`(날짜 없으면 `썬데이 메이플 - 일요일 요정`) + 요약 + 공유 주소의 3단 형식으로(A4: AI highlights가 있으면 요약 아래 `• 항목` 불릿이 추가됨) `navigator.share`의 `text`와 클립보드에 함께 실며(`url` 분리 전달 없음, 카카오톡 `title - text` 강제 결합 방지를 위해 `title`도 넘기지 않음), 공유 주소는 홈(이번 주)이 `https://sundaynotification.yunyun.page/?notice={noticeId}`, 아카이브 상세(`/events/{noticeId}`)에서 공유하면 해당 공지의 상세 주소 `https://sundaynotification.yunyun.page/events/{noticeId}`입니다. `?notice=` 쿼리가 카카오톡 OG 캐시의 주간 갱신 키가 됩니다. 같은 제목 형식이 OG `og:title`과 문서 `<title>`에도 통일 적용됩니다.

## 접근성·성능·보안 헤더 메모

프런트엔드에서 지키고 있는 규칙입니다. 값을 바꿀 때는 아래 기준과 `tests/worker.test.ts`의 대응 테스트를 함께 확인합니다.

- **색 대비(WCAG AA 4.5:1)**: 텍스트 색은 `src/styles/tokens.css`의 Editorial Neutral 토큰으로 맞춥니다. 보조 텍스트(`--color-text-hint`)는 라이트 `#62626a`·다크 `#a1a1a7`, 기본 강조·링크(`--brand-primary`·`--color-link`)는 라이트 `#111118`·다크 `#f6f6f8`입니다.
- **새 배포 감지**: 빌드 시 `vite.config.ts`가 생성하는 정적 `/version.json`(`Cache-Control: no-cache`)을 가시 탭에서만 15분 주기·탭 복귀 시(최소 60초 간격) 조회해 번들 해시가 바뀌면 새로고침합니다(`src/hooks/useSiteUpdate.ts`).
- **상태 배지**: 홈 카드 배지는 시작 전 '예정' / 기간 중 '진행 중' / 종료 후 '종료됨' 3종입니다(`src/event-status.ts`). SSR 시점과 하이드레이션 시각이 달라 배지가 튀지 않도록, 서버 렌더 시각(`renderedAt`)을 기준으로 먼저 그린 뒤 경계 시각에 맞춰 갱신합니다.
- **모달 포커스**: 알림 안내·설치 안내 모달은 네이티브 `<dialog>` + `showModal()`이고 `src/hooks/useModalDialog.ts`가 포커스를 관리합니다(열릴 때 첫 포커스 가능 요소로 이동, Tab/Shift+Tab은 모달 안에서 순환, Escape·닫기 버튼·배경 클릭으로 닫고 연 버튼으로 복귀). 새 모달도 같은 훅을 씁니다.
- **모션 감소**: `prefers-reduced-motion: reduce`에서는 스크롤 애니메이션과 `animation`·`transition`을 끕니다(`src/styles/base.css` 전역 규칙).
- **터치 대상·헤딩**: 인라인 텍스트 링크('넥슨 공지', 푸터 링크)는 `padding`으로 24×24px 이상을 확보합니다. 페이지마다 `<h1>`은 하나뿐이며, `/events`에는 스크린 리더용 제목("지난 썬데이")이 있고 목록 항목은 `<h2>`입니다.
- **대표 이미지 로딩**: 대표 포스터 서버(`https://lwi.nexon.com`)에 `preconnect`를 걸었고(포스터는 `crossorigin` 없는 `<img>`라 preconnect에도 붙이지 않음), 러너가 저장한 이미지 크기로 `width`/`height` 속성을 그립니다(주기 동기화 항목 참고). Cloudflare Image Resizing(리사이즈·차세대 포맷 변환)는 유료 기능이라 쓰지 않습니다.
- **Pretendard SRI**: `index.html`의 Pretendard CSS 링크에 `integrity`(sha384)와 `crossorigin="anonymous"`를 걸었습니다. jsDelivr가 즉석 생성하는 `.min.css`는 내용이 고정되지 않아 SRI 대상이 아니므로 태그를 고정한 원본 `.css`에 겁니다. 버전을 올릴 때는 아래 명령으로 해시를 다시 계산해 갱신합니다.

  ```bash
  curl -sL "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.css" \
    | openssl dgst -sha384 -binary | openssl base64 -A
  ```

- **보안 헤더**: SSR·API 응답은 `worker/security.ts`, 정적 자산은 `public/_headers`가 헤더를 붙이며 두 CSP는 항상 같아야 합니다(일치 여부를 테스트가 검사합니다). `Cross-Origin-Resource-Policy: same-origin`을 함께 둡니다.
- **구독 해제**: 알림을 끌 때는 서버 해제(`POST /api/push/unsubscribe`)가 성공한 뒤에만 브라우저 구독을 버립니다. 서버 해제가 실패하면 구독을 유지하고 실패 안내를 보입니다(`src/push-unsubscribe.ts`).
- **개인정보 처리방침**: `/privacy`에는 푸시 구독 정보(구독 엔드포인트, 암호화 키 `p256dh`·`auth`)의 수집 목적·보관 기간(알림 해제·구독 만료 시 즉시 삭제, 최대 365일 = `PUSH_SUB_TTL_SECONDS`)·처리 위탁처(Cloudflare Workers KV, 브라우저별 푸시 서비스)·거부 권리·문의처를 적어 두고, 푸터와 알림·설치 모달에서 링크합니다. 보관 기간이나 저장 위치를 바꾸면 `src/components/PrivacyPolicy.tsx`의 내용과 시행일(`src/privacy.ts`)을 함께 고쳐야 합니다.

## 시크릿 및 환경 변수 (운영)

API 키와 VAPID 개인키는 코드에 두지 않고 GitHub Repository Secrets로 관리합니다. Worker 런타임은 KV 읽기 전용이라 넥슨/제미니 키가 필요 없고, 배포 시 GitHub Actions(`.github/workflows/deploy.yml`)는 `VAPID_PRIVATE_KEY`만 Worker secret으로 동기화합니다. 넥슨/제미니 키는 스케줄 동기화 러너(`scheduled-sync.yml`)가 사용합니다.

- **GitHub Secrets**: `CLOUDFLARE_API_TOKEN`, `NEXON_API_KEY`, `GEMINI_API_KEY`, `VAPID_PRIVATE_KEY`, `PUSH_WEBHOOK_SECRET`(선택, Discord 웹훅 HMAC-SHA256 서명) (넥슨/제미니 키는 러너 동기화 스크립트가, VAPID 개인키는 러너 푸시 발송과 Worker가 사용합니다. 동기화 전용 `SYNC_SECRET`은 폐기됐습니다)
- **GitHub Variables**: `CLOUDFLARE_ACCOUNT_ID`, `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` (`GEMINI_MODEL`은 러너 환경변수로 변경 가능하며 반드시 무료 티어에서 호출 가능한 모델만 지정)
- **Worker 선택 변수** (없으면 기본값): `PUSH_ALLOWED_ENDPOINT_HOSTS`(허용 푸시 서비스 호스트 추가, 쉼표 구분), `PUSH_MAX_SUBSCRIPTIONS`(구독 수 상한, 기본 500). `wrangler.jsonc`의 `vars`나 대시보드에서 설정합니다.

수동으로 Worker 시크릿을 등록해야 할 경우:

```bash
npx wrangler login
npx wrangler secret put VAPID_PRIVATE_KEY
npx wrangler secret put PUSH_TEST_SECRET
```

## 로컬 실행 참고

- **로컬 화면 확인은 `npm run preview:cloud`를 권장합니다.** 배포 빌드 그대로(CSS `<link>` 렌더 차단) 서빙하므로 페이지 이동 시 dev 특유의 무스타일/검은 화면 플래시가 없습니다. `npm run dev`는 코드 수정·HMR 확인용이며, 프리뷰는 코드 수정 후 `npm run build`를 먼저 해야 최신 빌드가 반영됩니다.
- **로컬 dev/preview(localhost)는 운영 데이터를 실시간으로 가져옵니다.** 요청 호스트가 `localhost`/`127.0.0.1`이면 워커가 운영 API(`/api/sunday-event`, `/api/sunday-events`, `/sitemap.xml`)를 매 요청 조회해 SSR·API 응답에 사용합니다 (`worker/handler.ts`의 live 분기). 운영 도메인에서는 이 분기가 절대 동작하지 않으며, 실패하면 로컬 KV로 폴백합니다. 로컬 쓰기(구독 등록 등)는 로컬 KV에 남습니다.
- `npm run kv:pull`(`scripts/pull-cloud-kv.mjs`): 운영 KV를 로컬 KV로 스냅샷 복사하는 보조 도구 (오프라인 작업·스케줄러 로컬 테스트용). `npm run dev:cloud`/`preview:cloud`는 pull 후 서버를 기동합니다.
- 실시간 원격 바인딩(`wrangler.jsonc` KV `remote: true`)은 이 계정에서 workers.dev가 Cloudflare Access 뒤에 있어 비대화형 세션으로는 연결이 막힙니다. Access 서비스 토큰(`CLOUDFLARE_ACCESS_CLIENT_ID`/`SECRET`)을 만들면 켤 수 있지만, 로컬 쓰기가 운영 KV에 그대로 반영되므로 기본값으로는 위 live 방식을 씁니다.

## 운영 노트

- **Cloudflare가 주입하는 스크립트와 CSP**: 운영 HTML에는 Cloudflare가 에지에서 넣는 스크립트가 있습니다. Bot Fight Mode의 JavaScript Detections(인라인 로더 + `/cdn-cgi/challenge-platform/…`)와 Web Analytics 자동 주입(`static.cloudflareinsights.com/beacon.min.js`)인데, 사이트 CSP가 `script-src 'self'`라 둘 다 차단되고 페이지를 열 때마다 콘솔 오류가 남습니다. 둘 다 이 서비스가 쓰는 기능이 아니므로 대시보드에서 끄는 것이 기본입니다.
  - Bot Fight Mode: Cloudflare 대시보드의 **Security Settings** 페이지에서 **Bot traffic** 필터를 적용한 뒤 **Bot Fight Mode**를 끕니다. Bot Fight Mode를 켜 두면 JavaScript Detections가 함께 켜지고 따로 끌 수 없습니다(Super Bot Fight Mode 이상이라면 같은 화면에서 JS detections 항목만 끄면 됩니다).
  - Web Analytics: **Web Analytics**에서 사이트 카드의 **Manage site**를 열어 자동 주입을 **Disable**합니다. 분석을 계속 보려면 **Enable with JS Snippet installation**으로 바꾼 뒤 안내된 스니펫을 `index.html`에 수동으로 넣고, `worker/security.ts`와 `public/_headers`의 CSP `script-src`·`connect-src`에 `https://static.cloudflareinsights.com`을 추가합니다(CSP 일치 테스트도 함께 갱신). JavaScript Detections의 인라인 로더는 요청마다 내용이 달라 해시로 허용할 수 없습니다.
  - 응답에 `Cache-Control: no-transform`을 붙이면 두 주입을 다 막을 수 있지만 Cloudflare의 gzip/brotli 압축도 함께 꺼져 HTML 전송량이 약 5~7배로 늘어납니다(운영 `/events` 4.7KB → 24.8KB, 상세 5.1KB → 38.2KB). 그래서 쓰지 않기로 했습니다.
- **모니터링**: `/api/health`를 외부 업타임 모니터에 연동할 때는 HTTP 상태 감시와 함께 본문 검사 규칙(`"stale":false`가 없거나 `"summaryPending":true`가 오래 이어질 때 알림)을 겁니다. 구독 엔드포인트(`/api/push/*`)의 남용은 코드의 화이트리스트·구독 수 상한이 1차 방어이고, Cloudflare 대시보드의 WAF Rate Limiting 규칙으로 추가로 막을 수 있습니다.
- **공공 저장소 스케줄**: 공공 저장소는 60일 무활동 시 스케줄이 자동 비활성화되고 cron 변경 커밋으로 재활성화됩니다(`docs/audit-2026-12-13-schedule-and-sync.md`).

## 롤백

배포는 `main` 푸시마다 자동으로 이뤄지므로 되돌리기는 **Cloudflare 배포 버전 단위**로 합니다. 롤백은 선택한 버전으로 트래픽 100%를 보내는 새 배포를 만드는 것이고, KV 등 연결된 리소스는 바뀌지 않습니다.

1. **되돌릴 버전 확인**: `npx wrangler versions list`(최근 10개 버전의 버전 ID) 또는 `npx wrangler deployments list`로 직전 정상 버전을 찾습니다.
2. **되돌리기**: Cloudflare 대시보드 → Workers & Pages → `sundaynotification` → **Deployments** 탭에서 대상 버전 옆 `⋯` 메뉴의 **Rollback**, 또는 `npx wrangler rollback <version-id> -m "사유"`입니다. 최근 100개 버전까지만 대상이 됩니다.
3. **되돌린 뒤 확인 체크리스트**
   - `curl -s https://sundaynotification.yunyun.page/api/health`: `"status":"ok"`이고 `stale`이 `false`인지
   - 홈 SSR: `curl -s https://sundaynotification.yunyun.page/ | grep -c 'data-server-rendered'`가 `1`인지
   - `/events`, `/privacy`가 200으로 열리고, 브라우저에서 알림(종) 모달이 열리는지
4. **복구**: 문제를 일으킨 커밋이 `main`에 남아 있으면 다음 푸시 때 그대로 다시 배포됩니다. 롤백과 함께 `git revert`(또는 수정 커밋)로 원인을 제거해 정상 배포 경로로 돌아갑니다.

**KV 키 계약 주의사항**

- 코드를 되돌려도 KV 내용은 그대로 남습니다. 키 이름이나 레코드 형태를 바꾼 커밋을 되돌릴 때는 이전 코드가 새 형태를 읽지 못할 수 있으므로, 그런 변경은 새 키를 두고 이전 코드도 읽을 수 있게(이중 읽기) 만든 뒤 배포합니다.
- 되돌려도 안전한 변경은 **추가 전용** 변경입니다. 공지의 `imageWidth`/`imageHeight`/`htmlSanitized` 필드, 구독 수 카운터(`push:stats:subscription-count:v1`), 구독 `preferences`·리마인더·재시도 큐·웹훅·일별 통계 키는 이전 버전이 아예 건드리지 않습니다. 이전 버전으로 돌아 있는 동안 카운터는 실제 구독 수와 어긋날 수 있는데, 새 코드로 돌아오면 상한 근처에서 실제 수로 다시 맞춰집니다.
- 현재 쓰는 키: `sunday:event:v1`(이번 주 공지 캐시), `sunday:sync-state:v1`(동기화 상태), `sunday:archive:v1:*`(아카이브), `sunday:ai-summary:v1:{noticeId}`(AI 요약), `sunday:notice-change:v1:*`(본문 수정 이력), `push:sub:*`(구독), `sunday:push:last-notified:v1`·`sunday:push:last-updated-notified:v1:*`(발송 중복 방지), `sunday:push:reminder:v1:*`(리마인더 중복 방지), `sunday:push:webhook-last:v1:{noticeId}`(웹훅 중복 방지, 구 `push:webhook:last:*` 이중 읽기 호환), `push:stats:subscription-count:v1`(구독 수), `push:stats:daily:v1:*`(일별 발송 통계), `push:retry:v1:*`(실패 재시도 큐), `push:webhook:*`(Discord 웹훅 URL).

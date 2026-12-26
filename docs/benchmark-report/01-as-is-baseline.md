# Phase 1 — 현재 프로젝트 기준점(Baseline): `일요일 요정` (sundaynotification)

- 조사 일시: 2026-12-26 (Sat)
- 대상 커밋: `main` @ origin/main 동기화 완료 상태 (0 ahead / 0 behind), 작업 트리 clean
- 운영 사이트: https://sundaynotification.yunyun.page/
- 저장소: sunday-notification (Vite + React + TypeScript + Cloudflare Workers)

---

## 1. 제품 정의

메이플스토리 `썬데이 메이플` 이벤트의 **최신 공지 표시 + 이벤트 아카이브 + Web Push 알림**을 제공하는
단일 페이지 서비스. 데이터 원본은 넥슨 Open API(`https://open.api.nexon.com/maplestory/v1`, `worker/nexon.ts` `API_BASE`).

핵심 사용자 가설: "매주 금요일 오전 10시 발표되는 썬데이 메이플 공지를 놓치지 않고, 알림으로 받고,
지난 이벤트를 아카이브에서 다시 확인하고 싶다." (`src/App.tsx` EmptyState 문구: "매주 금요일 오전 10시에 발표됩니다.")

### 1-1. 라우트/기능 인벤토리 (실제 코드 기준)

| 라우트 | 역할 | 구현 파일 |
|---|---|---|
| `/` (홈) | 이번 주 썬데이 공지 카드(본문 이미지·기간·공지 링크·공유), 상단 푸시 토글·테마 토글 | `worker/index.ts` renderPage → `src/App.tsx` home branch, `src/components/EventCard.tsx` |
| `/events` | 지난 썬데이 아카이브 목록 (종료 공지만, 최신 순) | `worker/handler.ts` handlePageRequest, `src/App.tsx` archive branch |
| `/events/:noticeId` | 이벤트 상세 (SSR + 공유 OG) | `worker/handler.ts` eventMatch, `src/App.tsx` event branch |
| `/privacy` | 개인정보 처리방침 (정적 SSR, KV 미읽기) | `worker/handler.ts`, `src/components/PrivacyPolicy.tsx`, `src/privacy.ts` |
| `/robots.txt`, `/sitemap.xml` | 검색 색인 경로 (아카이브 상세까지 lastmod) | `worker/handler.ts` handlePageRequest |
| `/api/health` | 상태/정체 감지 (항상 200, 본문 `stale`) | `worker/handler.ts`, `worker/sync.ts` `isSyncStale` |
| `/api/sunday-event` | 이번 주 공지 JSON (종료 시 `notice: null`) | `worker/handler.ts` handleSundayEvent |
| `/api/sunday-events` | 전체 아카이브 JSON | `worker/handler.ts` |
| `/api/push/vapid-public-key` | VAPID 공개키 | `worker/handler.ts` |
| `POST /api/push/subscribe` | 구독 등록 (화이트리스트+상한) | `worker/handler.ts` handleSubscribe, `worker/push.ts` saveSubscription |
| `POST /api/push/unsubscribe` | 구독 해제 | `worker/handler.ts` handleUnsubscribe, `worker/push.ts` deleteSubscription |
| `POST /api/push/test` | 푸시 테스트 (시크릿+드라이런 기본) | `worker/handler.ts` handleTestPush |
| 404/SPA 폴백 교정 | 확장자 경로 404 교정 | `worker/handler.ts` fetch catch-all |

### 1-2. 현재 동작하는 기능 (검증 완료)

1. **SSR 페이지 4종 + SEO**: HTML 셸 1회 캐시(`worker/index.ts` `getShell` isolate 내 재사용), `<title>`/meta/canonical/OG/Twitter 동적 치환(`worker/seo.ts` `applyMeta` 문자열 치환 + `applyOgTagsViaRewriter` HTMLRewriter 이중 경로), JSON-LD 삽입(`renderSeoData`), not-found 시 `noindex,follow`+canonical 제거.
2. **Web Push 전 주기**: 구독 등록(화이트리스트 `DEFAULT_PUSH_SERVICE_HOSTS` 4개 호스트, IP대역 차단, `BASE64URL_RE` 키 검증) → 저장(`push:sub:{sha256(endpoint)}`, TTL 365일) → 발송(RFC 8291+VAPID, `@block65/webcrypto-web-push` `buildPushPayload`, ttl 12h urgency high topic `sunday-{noticeId}`, batch 20병렬) → 만료(404/410) 구독 자동 삭제 → 중복 방지(`sunday:push:last-notified:v1`).
3. **즉시 푸시 발송**: 동일 `(noticeId, imageUrl)` 최초 1회; 본문 수정 시 `notice-change` 해시 키로 1회 수정 푸시(`worker/change.ts`, `sunday:notice-change:v1:*`, `sunday:push:last-updated-notified:v1:{noticeId}:{hash}`).
4. **AI 요약(Gemini)**: 이미지 5장까지 → `{summary, highlights}` JSON 스키마 강제, 300자/80자 클램프, 모델 폴백 체인 `gemini-helium→gemini-4-hydrogen→gemini-3.8-flash→gemini-3.6-flash`, 한도(429/quota) 즉시 폴백, 일시 오류 10초×3회 재시도, 401/403 즉시 실패, 캐시 `sunday:ai-summary:v1:{noticeId}` 30일 + 본문 해시 무효화.
5. **동기화 파이프라인**: GitHub Actions schedule(`7 0-3 * * *` KST 09~12시 매시 07분) → 러너 `scripts/scheduled-sync.mjs` → 넥슨 수집(`fetchSundayEventWithRetry` 3회×60초) → 새니타이즈 2단(정규식 `sanitizeNoticeHtml` + DOMPurify `sanitize-notice.mjs`) → 이미지 크기 프로브 → KV bulk 기록(`createRemoteKvStore` 버퍼+flush) → 푸시.
6. **아카이브**: `sunday:archive:v1:{noticeId}` TTL 30일, 25일 경과 시 넥슨 재조회 갱신, 30일 경과 제외+삭제, refreshAttemptDate 1일 1회 게이트.
7. **보안 헤더/CSP**: `worker/security.ts` CSP `script-src 'self'` 등 14개 지시문 + HSTS max-age=15552000 등, 정적 `public/_headers`와 CSP 일치 테스트 존재.
8. **PWA**: manifest(`public/manifest.webmanifest`), sw.js(push 전용, fetch 핸들러 캐시 없음), 설치 모달/가이드(`usePwaInstall`, `InstallGuideModal`), iOS 설치 안내, 업데이트 배너(`useSiteUpdate` 60초 주기 HTML 번들 해시 비교).
9. **헬스/정체 감지**: `stale` = 마지막 동기화 vs 공지 종료 중 늦은 쪽 30시간 초과(true), 요약 보류 시 유예 없음.

### 1-3. 미완성·임시·우회 처리 영역 (코드 근거)

- **홈 새로고침 로직 이중화**: SSR 시 `initialPage.home`가 있으면 `state.kind:'done'`으로 시작하지만 `useEffect` `if (initialPage) return;`로 최초 load 생략 — 재방문/뒤로가기 시 클라이언트가 `/api/sunday-event`를 다시 호출해 SSR 데이터를 무효화하는 구조 (`src/App.tsx` 70-72). CSR 전환 시 플래시 가능성.
- **`renderedAt` 배지 동기화 우회**: 서버 렌더 시각을 props로 내려 경계 시각 배지 튐 방지 — 하이드레이션 기준시각 정합을 props 전달로만 보정(`src/App.tsx` 183-186, `src/components/EventCard.tsx` 90).
- **로컬 live 분기**: localhost에서만 운영 API 실시간 조회(`worker/handler.ts` `LIVE_DATA_ORIGIN`, `fetchLiveJson`) — 운영 도메인 절대 미동작 보장은 `isLocalDevHost` 의존. 테스트/스테이징 환경이 없어 live 분기 검증은 localhost뿐.
- **푸시 구독 카운터 best-effort**: `push:stats:subscription-count:v1` 쓰기 실패 무시, 오차는 상한 근처 재집계로 교정 — 카운터 부정확 상태가 일상(`worker/push.ts` 384-398).
- **`notice-change` 수정 푸시 조건 축소**: `changedFields.includes('contentsHtml')`일 때만 수정 키 사용, 이미지 변경은 별도 처리 없음(`worker/sync.ts` 555-558).
- **Gemini `thinking_level:'low'` 고정** + `Api-Revision: 2026-05-20` 헤더 고정 — API 버전 변경 시 즉시 깨짐 위험.
- **`/api/push/test` sundayMode 409**: 캐시 공지 없으면 409 Conflict 반환 (`worker/handler.ts` 366).
- **KV `list` 전수조회**: 아카이브/구독 목록 조회 시 prefix 전체 pagination 순회 (`worker/archive.ts` listArchivedNotices, `worker/push.ts` listAllSubscriptionKeys) — KV list 1000키 제한 환경에서 대량 키 보유 시 반복 페이지네이션.
- **HTMLRewriter 폴백**: HTMLRewriter 없으면 OG 태그 미주입(정적 폴백) — 테스트 환경 분기 존재.
- **`getShell` 실패 시 shellPromise=null 재시도**는 있으나 ASSETS fetch 자체 실패 시 throw → 500.

### 1-4. 빠져 있는 핵심 사용자 흐름 (외부 벤치마크 전 기준)

- **구독자 대상 설정/필터**: 전체 구독자 1:n 브로드캐스트뿐, 알림 채널 선택(이벤트 타입별/공지 vs 수정) 불가.
- **읽음/관심 표시**: 아카이브 읽음 처리, 북마크, 나중에 보기 없음.
- **검색**: 아카이브 검색/필터(기간·키워드) 없음 — 목록 정렬만 dateEventEnd 내림차순.
- **공지 알림 이력**: 발송 이력 UI 없음(구독자는 알림 도착 외 확인 불가).
- **다국어/공유 확장**: 한국어 전용, 공유는 text+clipboard/navigator.share뿐.
- **오프라인**: sw.js 캐시 없음 → 오프라인 아카이브 열람 불가.
- **관리자/통계**: 구독자 수 추이, 알림 도달률(전송 성공/실패 집계는 콘솔 로그뿐), 방문 통계 없음.

---

## 2. 아키텍처 및 기술 스택

### 2-1. 스택 (package.json 기준)

| 계층 | 스택 |
|---|---|
| 런타임 | Cloudflare Workers (`wrangler.jsonc` main `./worker/index.ts`, compatibility_date 2026-11-24, flags `nodejs_compat`), Node 24 (`engines.node >= 24`) |
| 프런트 | Vite 8.4.5 + React 19.3.1 + TypeScript ~7.1.2 (`tsc -b`), `@vitejs/plugin-react` 6.3.1, `@cloudflare/vite-plugin` 1.70.1 |
| 워커 의존 | `@block65/webcrypto-web-push` 2.0.0 (푸시 암호화), `dompurify` 3.5.1 (클라이언트 재방어) |
| 러너 전용 | `jsdom` 31.3.0 (새니타이저), wrangler 4.176.0 CLI |
| 테스트 | node:test 단위 4종 (`tests/nexon.test.ts worker.test.ts gemini.test.ts scheduled-sync.test.ts`) |

### 2-2. 데이터 모델/스키마

- 넥슨 EventNotice: `title/url/thumbnail_url/notice_id/date/date_event_start/date_event_end` (`worker/nexon.ts` 7-15)
- SundayEventNotice 확장 필드: `imageWidth/imageHeight`(러너 프로브), `htmlSanitized`(파서 새니타이즈 완료 표시), `summary`(읽기 전용 응답 조립) (`worker/nexon.ts` 27-46)
- KV 키 계약 (README 롤백 절): `sunday:event:v1`, `sunday:sync-state:v1`, `sunday:archive:v1:*`, `sunday:ai-summary:v1:{noticeId}`, `sunday:notice-change:v1:*`, `push:sub:*`, `sunday:push:last-notified:v1`, `sunday:push:last-updated-notified:v1:*`, `push:stats:subscription-count:v1`
- TTL 정책: 캐시 14일, 요약 30일, 아카이브 30일(갱신 25일), 구독 365일, last-notified 365일

### 2-3. API/통신 계층

- 넥슨 Open API 2종: 목록 `/notice-event`(헤더 `x-nxopen-api-key`), 상세 `/notice-event/detail?notice_id=` (`worker/nexon.ts` `getJson`, timeout 15s)
- 넥슨 웹 폴백: 공지 URL `maplestory.nexon.com` 본문 HTML 파싱(`extractWebNoticeContents` `new_board_con`/`qs_text` div depth 스캔), 수정 시각 `data-modifytime` 비교로 API vs 웹 정본 판정
- Gemini: `https://generativelanguage.googleapis.com/v1beta/interactions` POST, `x-goog-api-key`, timeout 60s, 이미지 HEAD 10s
- 푸시: 구독 엔드포인트 직접 POST (AbortController 10s, 404/410=expired)
- Worker→ASSETS fetch 셸, 로컬 live 운영 API fetch

### 2-4. 모듈 결합도 및 구조적 한계

- `worker/handler.ts`(523줄) 1개 파일에 페이지 라우트+API 라우트+보안+폴백 모두 결합. 라우터 테이블(`API_ROUTES`)은 있으나 미들웨어 체인 없음.
- `src/App.tsx`(270줄)가 페이지 분기(`initialPage.kind` 5종 + client LoadState 3종) 모두 소유 — 컴포넌트 분리 미흡.
- Worker 런타임 KV 읽기 전용 원칙이 `KvStore` 인터페이스로 강제되나 `isPushKvStore` 타입 가드로 쓰기 인터페이스 확장 시점이 러너에만 열려 있음 (`worker/sync.ts` 260-263).
- 동기화 로직이 Worker 코드(`worker/sync.ts` 794줄) + 러너 래퍼(`scripts/scheduled-sync.mjs` 468줄) 이중 — GitHub Actions env 주입(`resolveSyncConfig`)이 러너에 숨겨져 로컬 재현 복잡.
- 상태 관리: React `useState` 지역 + props drilling(`showToast` 체인, `push` 객체 7개 props를 Header에 전달). 전역 스토어/Zustand 없음.
- CSS: 토큰 `src/styles/tokens.css` + layout/base 전역 파일, CSS module 없음, Tailwind 없음.

---

## 3. UX/UI 현황

### 3-1. 정보 구조(IA)

홈(이번 주) ─ 헤더(알림 토글·테마 토글·설치) → 본문 카드(배지·기간·제목 sr-only·본문 이미지·공지 버튼·공유 버튼) → 푸터(출처·방침·갱신 상태). 아카이브 `/events`(목록 h2) → 상세 `/events/:id`. 전역: 토스트(우하단 glass-toast), 업데이트 배너(상단), 모달 2종(설치 가이드·알림 안내 `<dialog>`).

### 3-2. 상태 피드백 현황 (코드 근거)

- 로딩: `state-card` 스피너 `role="status"` "이벤트를 불러오는 중..." — SSR 홈에서는 최초 로딩 상태를 거치지 않음(initialPage 우선).
- 에러: EmptyState(아이콘·제목·본문·재시도 버튼) 3분기(status error/unconfigured/client fetch fail) + catch-all "서버에 연결할 수 없습니다."
- 빈 상태: 아카이브 empty 문구, 홈 `notice:null` EmptyState "진행 중인 썬데이 메이플 이벤트가 없습니다./매주 금요일 오전 10시에 발표됩니다."
- 낙관적 업데이트: 없음. 푸시 토글은 서버 응답 후 토스트 순차(`usePushNotification.ts` 73-128: 등록 실패 시 `sub.unsubscribe()` 롤백은 있음).
- 스켈레톤: 없음(SSR 우선 정책). 스트리밍: 없음.
- 새로고침 버튼 `refreshing` 중복 클릭 방지 있음.

### 3-3. 마이크로 인터랙션·접근성

- 배지 3종(예정/진행 중/종료됨) SSR 기준시각 우선 + 경계 타이머 재판정(`EventCard.tsx` 100-110, setTimeout min(ms-now+1000, 2^31)).
- 모달 포커스 트랩(`useModalDialog.ts` Tab 순환·Escape·배경 닫기), `<dialog> showModal()`.
- prefers-reduced-motion 전역 해제(`src/styles/base.css`).
- 터치 24×24px 링크 패딩, 페이지당 h1 1개, sr-only 헤딩, 이미지 alt 강제 삽입(`ensureImageAlt`), WCAG AA 4.5:1 토큰 관리(README 접근성 메모).
- 키보드 단축키: 없음(`tests/worker.test.ts` 407은 keydown 미사용 단언).
- 다크모드: data-theme 토글 + theme-init.js FOUC 방지, 색 대비 다크 카드 불투명도 보정.

### 3-4. 마찰 지점 (코드 근거 추론 + README 운영 노트)

- iOS Safari 탭: PushManager 없어 알림 불가 → 홈 화면 추가 유도 토스트+상단 안내봉 2중 (`IosInstallNotice` dismissible) — 첫 방문자 인지 부하.
- 푸시 권한 요청 시점: 토글 클릭 직후 `Notification.requestPermission()` 동기 — 사전 설명 모달(알림 안내)이 있으나 권한 요청은 즉시.
- 공유: text 단일 필드 카카오톡 강제결합 회피 트릭(`share.ts`) — 플랫폼별 공유 미리보기 차이 대응.
- 페이지 이동 시 dev 무스타일 플래시 이슈 README 명시(`preview:cloud` 권장) — 배포 후 CSS render-blocking.

---

## 4. 성능·안정성 병목 후보

### 4-1. 렌더링/번들

- SSR 문자열 치환 `applyMeta` 12회 `.replace` 체인 + `renderToString(App)` 전체 앱 트리 — 홈/상세 매 요청 React SSR 전량.
- 클라이언트 번들: Vite 단일 `assets/index-*.js` (`useSiteUpdate.ts` 해시 비교 대상) — 코드 스플리팅 없음(라우트 lazy 없음). dist client assets 확인 불가(탐색 제외)하나 `index-BDQi8G-c.js` 단일 파일 존재(`dist/client/assets/`).
- CSS: `index-naD8nW9G.css` 단일 + Pretendard CDN(SRI) render-blocking link head.
- 이미지: 첫 img `fetchpriority=high`, 나머지 `loading=lazy decoding=async`(`sanitizeNoticeHtml` 171-183), width/height 프로브값 종횡비 확보, LWI preconnect.

### 4-2. KV/네트워크

- KV 단일 키 쓰기 제한 초당 1회 문서 인지 대응(`push.ts` 385 주석) — 동시 구독 경합 시 카운터 best-effort.
- KV Free 1,000회/일 쓰기 한도 소진 리스크 주석 존재(`push.ts` 296).
- 푸시 발송 batch 20 전부 `Promise.all` — 구독자 500 상한 시 25배치 순차; 실패 구독 재시도 없음 1회 실패=failed 카운트.
- fetch timeout 10s(푸시)·15s(넥슨)·60s(Gemini) AbortController — Workers CPU 10ms/요청 외부 호출 대기 시간 제한은 아직 초과 사례 없음(미확인).
- `Cache-Control: public, max-age=60` SSR HTML + CDN-Cache-Control 60s API — 에지 캐시 계층 얕음.

### 4-3. 동시성/에러 복구

- `inFlightSyncs WeakMap` 동일 KV 인스턴스 sync 중복 실행 합류(`sync.ts` 391-412) — isolate 간 경합은 KV 일관성 한계로 미보장(주석).
- fetch catch-all 500 JSON 로그(`worker_unhandled_error`) — 복구 UI는 EmptyState 재시도뿐.
- 러너 wrangler CLI 재시도 지수백오프(1s×2^n, 3회) + bulk 실패 시 flush finally 보장(`scheduled-sync.mjs` 439-442).
- GitHub Actions cron best-effort 지연·누락 → stale 감지 설계(`/api/health` 본문 검사 필요 — README 116).

### 4-4. 테스트 공백

- 단위 4종 존재(`npm test`) but E2E 없음, 푸시 발송 실제 네트워크 테스트 없음(모킹 fetchImpl 주입은 있음), SSR 스냅샷 없음, a11y 자동화 없음.
- CSP 일치 테스트는 있음(`tests/worker.test.ts`).

---

## 5. 운영 데이터 (README/감사노트 근거)

- 운영 `/events` SSR HTML 4.7KB, 상세 5.1KB; no-transform 시 24.8KB/38.2KB(5~7배) — README 운영 노트.
- 헬스 예시 `lastSyncAt 2026-12-19T00:07:41.321Z` 스케줄 09~12시 KST 매시 07분.
- KV Free 플랜 일일 쓰기 1,000회 한도 주석.
- 공공 저장소 60일 무활동 스케줄 자동 비활성화 정책 반영(`docs/audit-2026-12-13-schedule-and-sync.md`).

> 미확인 항목: 실제 구독자 수, 실제 KV 사용량, 실제 Cloudflare CPU/대기시간 프로파일, 실제 번들 사이즈 바이트(빌드 재실행 필요), Google Search Console 색인 상태.

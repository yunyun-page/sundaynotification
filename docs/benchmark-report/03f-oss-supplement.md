# Phase 3 보충 — 오픈소스 심층 해부 보조조사 검증분 (`03f-oss-supplement.md`, 색인: `03-deep-dive-analysis.md`)

보조조사(subagent OSS retry2) 결과(GitHub REST API 2026-12-26 실측) 중 에이전트 직접 재검증 원칙에 따라 주요 항목 재확인(web-push LICENSE 직접 fetch=MPL-2.0 확인 완료). star 수·푸시일 API 실측.

---

## A. block65/webcrypto-web-push — 대상 서비스 실제 의존성 소스 repo (최우선)

- 49★ / 최근 푸시 2026-10-21 / TypeScript / MIT(`packages/web-push/package.json` `"license": "MIT"`) — https://github.com/block65/webcrypto-web-push
- 현재 프로젝트는 `@block65/webcrypto-web-push@^2.0.0` 사용(package.json dependencies). pnpm monorepo 구조: `packages/web-push/lib/{main,vapid,jwt,hkdf,encrypt,payload,salt,client-keys,local-keys,types}.ts` + `test/`(vitest) + `e2e/` + `examples/`.
- **web-push-libs/web-push와의 핵심 차이: Node crypto 대신 Web Crypto(SubtleCrypto) 기반 암호화** — Workers(nodejs_compat) 환경에서의 HKDF/ECDH/aes128gcm 구현·VAPID JWT·만료(endpoint 410) 에러 형태를 이 repo에서 직접 읽을 수 있음(현재 worker/push.ts sendPayloadToSubscription 509-524의 buildPushPayload 동작 근거).
- 벤치마크: 의존성 fork 쌍 비교(web-push MPL-2.0·Node crypto vs block65 MIT·Web Crypto) — 라이선스 호환성(MIT)과 Workers 적합성 모두 현재 선택의 근거 재확인.

## B. bat1120/maple-sunday-bot 상세 (03b-E 보충)

- workflow `.github/workflows/check.yml` cron `*/30 * * * *`, `permissions: contents: write`, concurrency group (subagent API 실측) — 현재 scheduled-sync.yml `7 0-3 * * *`(매시 07분 4회)와 주기 전략 비교: 30분 고정 폴링 vs 한국 오전 창 집중.
- `src/maple_sunday_bot/notice.py`: `Notice{notice_id,title,url,date,date_event_start,date_event_end}` dataclass, `is_sunday()`=공백 제거 후 `"썬데이메이플"` 부분일치 — 현재 filterSundayEvents title.includes('썬데이')||includes('일요일')+date_event_end>now(worker/nexon.ts 57-62)와 판별 전략 비교(부분일치 vs includes; 스페셜 썬데이 포함 여부).
- `nexon.py` 재시도 MAX_ATTEMPTS=3 지수백오프(1s·2s) RETRY_STATUS{429,500,502,503,504} vs 현재 DEFAULT_NOTICE_FETCH_RETRY attempts 3 delayMs 60000(고정 1분)+Gemini 10s×3 — 백오프 정책 차이.
- 항목 파싱 실패 시 건너뛰기(stderr 로그) vs 현재 throwOnDetailError 경로.
- `state.py` seen.json **전송 성공 직후만 저장**(중복 방지) vs 현재 last-notified put 조건 sent>0||(failed===0&&removed>0)(worker/push.ts 613-630) — 조건 비교 벤치(03b-E 중복 사례와 연동).
- tests 6개+fixtures 실 API 샘플(03b-E), 최근 푸시 2026-12-24(활발).

## C. th0079/maple-income — KMS 썬데이 판별·KST 처리 (Electron)

- `src/shared/eventNotice.ts`+colocated `eventNotice.test.ts`: `isSundayMapleTitle`=공백 무시 `'썬데이메이플'` 포함(스페셜 포함) — bat1120 동일 전략 계열.
- `src/shared/kstTime.ts`+test: KST offset 상수 `KST_OFFSET_MS`; 현재 worker/nexon.ts formatKstDateTime는 ISO+9h 수동 산술(getUTCHours) — 상수+test 문화 차이.
- `src/renderer/src/utils/sundayMapleNotice.ts`: `activeSundayMapleNotice`=종료 안 됨+시작 가장 이른 것 선택; `sundayMapleDayLabel` 오늘/내일/일요일 라벨 — 현재 isEndedNotice+getEventBadgeState와 대조.
- LICENSE 없음(미확인). 최근 푸시 2026-12-24.

## D. mindongdong/maple-mate — 공지 API 폴링 의미론 문서

- `docs/api/notice.md`: 넥슨 공지 API 전 엔드포인트 카탈로그(`maplestory/v1/notice`, `/notice-update`, `/notice-event`, `/notice-cashshop`+detail, wrapper 키 `notice·update_notice·event_notice`, 정렬 `date` 내림차순, **폴링=마지막 notice_id/date 이후 신규 처리**), 실데이터 검증 노트(2026-06-04 spike). DTO 교차검증 소스로 SpiralMoon SDK 지목.
- `maple_mate/notification/service.py` `match_sunday`+`format_period`; `notification/{models,notice_service,scheduler,service,target,toggle,views,commands}.py` discord.py+FastAPI 단일 프로세스.
- 현재: pickLatestSundayEvent 최신 date_event_start 선택+웹 수정 시각 비교(resolveWebNoticePreference) vs maple-mate 마지막 id/date 이후 신규만 폴링 — 폴링 의미론 차이 벤치.

## E. cjh980402/Soyabot — HTML 스크래핑 대안 (OpenAPI 미사용)

- `commands/maple_sunday.js`: OpenAPI 미사용, `https://maplestory.nexon.com/News/Event` HTML을 undici+cheerio 직접 스크래핑, `.event_all_banner li dl dt a` 정규식 `/썬데이\s*메이플$/` 필터; `admin/maple_auto_notice.js` 자동 공지. 5★ MIT, 최근 푸시 2026-02-08.
- 현재는 Open API 우선+웹 폴백(resolveWebNoticePreference) — Soyabot 순스크래핑 대비 API 우선의 장단점(API 키 필요 vs DOM 의존) 벤치.

## F. dgtlmoon/changedetection.io — hash change feed 표준 (인접)

- 36,658★ Apache-2.0 최근 푸시 2026-12-25. `changedetectionio/model/Watch.py` watch 모델·`diff/`토크나이저·`content_fetchers/`·`processors/text_json_diff/processor.py`(**`hashlib.md5(json.dumps(config, sort_keys=True))` config 지문 해시** 검색 31건)·`notification/`+`notification_delivery/`·`api/{Watch,Changes,NotificationQueue,Import,Search}.py`·`store.py` snapshot 보관·재시도 큐.
- 현재 noticeHash SHA-256 JSON stringify(worker/change.ts 27-48) vs changedetection md5 sort_keys config 지문 — hash feed 설계 비교·watch 폴링 큐잉 차용 후보(Track C2).

## G. cloudflare/templates — 공식 KV SSR 템플릿

- 2,200★ MIT 최근 푸시 2026-12-23. `react-router-starter-template/`(React Router SSR+HMR+CF Vite plugin)·`to-do-list-kv-template/`(Workers Assets+Remix+KV: `server.ts`·`load-context.ts`·`app/`·`wrangler.jsonc`)·`react-starter-template/`(vite-react-template deprecated 안내). templates.json create-cloudflare 연동.
- 현재 구조(worker/index.ts ASSETS fetch 셸+KV) vs 공식 KV SSR 템플릿 로드컨텍스트 패턴 비교(Track C3/C4 참조).

## H. mozilla-services/autopush-rs — 실운영 Push Service 전체

- 366★ MPL-2.0 최근 푸시 2026-12-18 Rust. workspace: `autoendpoint/`(Actix-web HTTP: `src/routes/{registration,webpush,health,metrics}.rs`·extractors `authorization_check`·`new_channel_data`)·`autoconnect/`(WebSocket)·`autopush-common/`(`src/db/`·`src/notification.rs` TTL·topic·`src/endpoint.rs`·`src/redis_util.rs`·`src/reliability.rs` 배치/재전송). `registration.rs` POST /v1/{router_type}/{app_id}/registration 구독 등록·삭제(만료 정리) 라우트·statsd 메트릭.
- 현재 구독 CRUD 단순 KV 키 vs 실운영 Push Service 라우트·reliability 계층 — Track C2/C3 차용 후보(과잉 가능=선별).

## I. 제외 사유 기록 (subagent)

- Novu novuhq/novu 40,542★: `packages/providers/src/lib/push/`에 APNs/FCM/Expo/Pushpad/PusherBeams/OneSignal/push-webhook만, **WebPush(VAPID) provider 없어 제외**.
- Redth/PushSharp 4,363★ 최근 푸시 2023-06 비활성 제외. mozilla-services/autopush(Python) 227★ 2023-07 마지막=Rust 후속만 포함. flareact 1,822★ MIT 2023-05-16 유지보수 종료=역사 참조만.
- 라이선스 미확인 repos: bat1120/maple-sunday-bot·th0079/maple-income·mindongdong/maple-mate·honojs/examples·mastodon/webpush-fcm-relay(모두 root LICENSE 파일 없음 확인).

## J. 그 외 버킷 repo (URL·수치만)

- web-push-libs/pywebpush 383★ MPL-2.0 2026-12-15(sygnal 실사용) https://github.com/web-push-libs/pywebpush
- SherClockHolmes/webpush-go 461★ MIT 2026-04-22 https://github.com/SherClockHolmes/webpush-go
- mattermost/mattermost-push-proxy 286★ Apache-2.0 2026-11-30 Go push proxy routing·retry·stats https://github.com/mattermost/mattermost-push-proxy
- mastodon/webpush-fcm-relay 19★ 2026-07-28 Go Safari/iOS WebPush→FCM relay https://github.com/mastodon/webpush-fcm-relay (license 미확인)
- element-hq/sygnal 49★ AGPL-3.0 2026-12-23 Python Twisted multi-provider Push Gateway·DeferredSemaphore 동시발송 제한·prometheus https://github.com/element-hq/sygnal (AGPL=차용 시 라이선스 주의)
- nanpuhaha/MapleStory-OpenAPI 0★ Apache-2.0 2026-12-25 Rust notice serde 모델 https://github.com/nanpuhaha/MapleStory-OpenAPI
- psvm203/maplestory 3★ MIT Rust 56/SEA26/Taiwan27 엔드포인트 async client crates.io https://github.com/psvm203/maplestory
- yks118/oha.gg.open 0★ MIT PHP 실서비스 oha.gg 운영코드 per-game Nexon API wrapper https://github.com/yks118/oha.gg.open
- nexon-oss/nxopenapi-docs 2★ 2023-12-29 공식 docs repo https://github.com/nexon-oss/nxopenapi-docs
- thp/urlwatch 3,154★ BSD계 2026-12-21 CLI watch snapshot+diff+reporters https://github.com/thp/urlwatch
- ArchiveBox/ArchiveBox 29,263★ MIT 2026-12-26 snapshot archive https://github.com/ArchiveBox/ArchiveBox
- cloudflare/workers-sdk 4,849★ Apache-2.0 playground/bindings KV e2e·kv-asset-handler https://github.com/cloudflare/workers-sdk
- honojs/hono 33,651★ MIT examples/jsx-ssr·hono-vite-jsx(hydration) https://github.com/honojs/hono · honox 2,968★ MIT islands SSR https://github.com/honojs/honox
- vikejs/vike 5,844★ MIT vike-react·vike-cloudflare https://github.com/vikejs/vike
- FlareStarter/flarestarter 477★ Apache-2.0 D1+KV CACHE env staging/production 주석서+e2e playwright https://github.com/FlareStarter/flarestarter
- SpiralMoon/maplestory.openapi 상세: `js/src/maplestory/api/kms/dto/notice/eventNoticeList.ts` EventNoticeListItemDto snake→camel·KMS/SEA/TMS/MSEA 분기 https://github.com/SpiralMoon/maplestory.openapi

# Phase 3 — 심층 해부 2: 오픈소스 저장소 vs 현재 프로젝트 (`03b-oss.md`)

---

## A. web-push-libs/web-push (Node 표준 구현체) vs 현재 푸시 계층

현재: `@block65/webcrypto-web-push@2.0.0` `buildPushPayload({data, options:{ttl, urgency, topic}}, {endpoint, expirationTime:null, keys}, vapid)` — worker/push.ts 509-524. 발송 파라미터: ttl 60*60*12(12h), urgency 'high', topic `sunday-{noticeId}`(수정 푸시 `sunday-${noticeId}` 동일? worker/push.ts 597: topic `sunday-${notice.noticeId}`), fetch timeout 10s AbortController, 404/410=expired.

web-push 표준 대조 (README 직접 검증):
- TTL 기본 4주 vs 현재 12h 고정 — 트레이드오프: 12h는 오프라인 구독자 재전달 기회 상실(웹푸시 push service offline 큐잉 최대 TTL). 벤치마크: 메이플 공지 수신 즉시 알림 목적상 12h 합리적이나 금요일 10시 공지→일요일 이벤트까지 미수신자 재전달 고려 시 TTL 연장 옵션 필요.
- urgency very-low/low/normal/high vs 현재 'high' 고정 — 배터리 절약 정책 무시; 웹푸시 프로토콜 urgency는 push service가 battery 보존 시 high만 전달(web.dev: "useful in case the push service is preserving the client's battery life by only delivering high-priority messages"). 현재 매주 1회 알림에 high=적정이나 다수 구독자 글로벌 발송 시 normal 검토 대상.
- topic 최대 32문자 URL/filename-safe Base64 제약 vs 현재 `sunday-maple-{noticeId}`(예: sunday-maple-1453=17자 OK), 수정 푸시 topic `sunday-{noticeId}` 동일 키 사용 — **같은 topic으로 교체 시 pending message replace** 의미(web.dev: topic replaces pending same-topic messages). 현재 수정 푸시와 신규 푸시가 같은 topic이면 push service에서 collapse될 수 있는 설계상 리스크(미확인 동작).
- contentEncoding aes128gcm 기본 vs @block65/webcrypto-web-push 내부(미확인).
- VAPID subject localhost→Safari 403 BadJwtToken(web-push README Note) vs 현재 wrangler.jsonc vars mailto:admin@yunyun.page(유효).
- generateRequestDetails 분리(헤더/본문 조립+실제 fetch 분리) 아키텍처 vs 현재 buildPushPayload 한 번에 조립 후 fetchImpl 주입 — 테스트 용이성은 현재 우위(fetchImpl injectable), 재시도·프록시 지원은 web-push 우위(proxy/agent 옵션).
- Browser Support 표: Safari push v16+(macOS 13+)/payload v16+/VAPID v16+; Samsung v4.0.10-53+ push without payload only VAPID ✗ — 현재 화이트리스트에 삼성 인터넷=fcm.googleapis.com 포함하나 VAPID 미지원 구형 대응 공백(미확인).

## B. Chal-Ga-Bot (GitHub Actions 러너+webhook) vs 현재 러너 패턴

현재: `.github/workflows/scheduled-sync.yml` cron `7 0-3 * * *` KST 09~12시 매시 07분 → `node scripts/scheduled-sync.mjs` → 넥슨 수집→가공→wrangler CLI `kv bulk put/delete` 직접 기록(Worker HTTP 미경유). 재시도: wrangler 에러 지수백오프 1s×2^n 3회(RETRYABLE_WRANGLER_ERROR_RE 429|500|502|503|504|520-524|ETIMEDOUT|ECONNRESET|EAI_AGAIN|ENOTFOUND|EPIPE|UND_ERR_*|rate limit|...), bulk 실패 시 flush finally 보장.

Chal-Ga-Bot 대조 (직접 검증):
- 워크플로 `.github/workflows/maplestory_announcement.yml` 5분마다 체크(README는 "약 30분에 한번" 표기 vs workflow 설명 5분 — 문서 불일치 자체가 벤치마크 포인트), Secrets MAPLE_API+BOT_NOTIFICATION_SECRET+BOT_NOTIFICATION_URL로 GitHub Actions→봇 서버(CloudType.io Node) webhook 서명 통신.
- 상태: `last_checked_{announcement,cashshop,event,update}_url.txt` 파일 최신 URL 기록=마지막 체크 상태. 현재는 KV sync-state(v1)+fetchRetry 3회×60s+DEFAULT_NOTICE_FETCH_RETRY로 재시도 — 상태 파일 단순성 vs KV 상태 정교성.
- Firestore guild_settings 채널 저장+보안 규칙 봇 전용.
- 공개 버그: 썬메공지 삭제 시에도 공지 발송(README) — 현재는 noticeChange contentsHtml 수정 감지+삭제 미감지 동일 리스크(archive refreshDeleted 없음; 삭제된 공지 재조회 404 처리 확인 필요=미확인).
- 차용: 워커 없는 순수 러너 분리(현재 이미 동일), webhook 시크릿 서명(BOT_NOTIFICATION_SECRET HMAC 유사) vs 현재 직접 KV 쓰기(시크릿 CLOUDFLARE_API_TOKEN 노출 면적 비교).

## C. Me-in-U/DiscordBot (cog 아키텍처·구독 의미론) vs 현재

직접 검증 README 기반:
- 구독 의미론: "전용 구독 명령과 /채널설정 모두 **기존 공지를 초기 상태로 저장하고 새 변경부터 전달**합니다. 공지 조회나 초기 저장이 실패하면 이전 채널을 유지합니다." — 현재: last-notified (noticeId,imageUrl) 1회 중복 방지+notice-change 해시 수정 1회. Me-in-U는 채널별 baseline 저장→delta 전달(신규 구독자 과거 폭주 방지). 현재 신규 구독자가 과거 공지 알림을 받지 않는 보장은 KV last-notified 전역 키뿐(구독 시점 독립) — 신규 구독 직후 공지 발송 여부 경합 리스크.
- 수정 알림: "이미 전송한 글이 수정되면 기존 메시지를 갱신합니다. 동일 글의 점검 연장과 완료 처리는..." edit-in-place vs 현재 수정 푸시 별도 1회(new notification replace tag sunday-maple-{noticeId}). Discord embed 수정=채널 히스토리 정리 UX vs Web Push tag collapse UX.
- AI 요약: "메이플 공지와 같은 3~4줄 AI 요약 임베드를 사용하며, **요약 실패 시 원문 기반 요약을 제공**" vs 현재 Gemini 실패 시 푸시 보류(shouldSend=false→스케줄 실패 처리 재시도) — 폴백 정책 차이: Me-in-U는 서비스 연속성 우선, 현재는 요약 품질 우선(보류). 벤치마크: 현재 보류 정책이 알림 지연=사용자 이탈 트리거 가능.
- 공지 polling 3분+제목/본문 변경 감지("제목과 본문 변경도 감지합니다") vs 현재 15분 stale 재조회+웹 수정 시각 비교(nexon.ts resolveWebNoticePreference modifyTimeMs).
- 배포 복구: "배포 후 새로 만든 투표와 내전 모집은 저장된 명단과 남은 시간으로 복구... 음악은 저장된 대기 곡을 복원" vs 현재 롤백=Cloudflare 배포 버전 단위+KV 유지(README 롤백 절).
- 오류 이력: 별도 테이블 비동기 저장(500건 대기·3초 배치·7일 보관·매시간 분할 정리) vs 현재 console.error JSON+KV lastError 문자열 — 관측성 격차.
- retention: "매일 자정 30일 지난 완료 알림 본문 비우고 90일 지난 중복 방지 기록 삭제. 각 작업 하루 최대 1,000건 기본 꺼짐" vs 현재 KV TTL(구독 365일·아카이브 30일) — 명시적 retention 작업+상한.
- WebSub: YouTube WebSub 구독 12시간 갱신+Atom fallback polling+커뮤니티 10분 polling 조합 vs 현재 넥슨 REST 폴링 단일 — 이벤트 구독 프로토콜 계층 차용 후보(넥슨 Open API에 WebSub 없음=미확인).

## D. DestinyItemManager/DIM (장수 OSS 게임 도구) vs 현재

- stars 2.2k·forks 678·28,608 commits·MIT·React/TypeScript topics, e2e playwright+jest, i18n Crowdin(다국어), docker-compose, OpenCollective 후원.
- 현재: 비공개 1 star 저장소(직접 확인 github.com/yunyun-page/sundaynotification Public/Stars 1/Forks 0/PR 5), i18n 없음(한국어 전용), e2e 없음(node:test 단위 4종).
- 차용: i18n 인프라(Crowdin)는 한국어 단일 서비스에 과잉(Track C 후순위), e2e playwright 패턴은 푸시 E2E(가상 구독)에 차용 후보, funding OpenCollective 모델=운영비(Cloudflare Paid KV·Gemini 유료 모델) 대비 기부 채널 레퍼런스.

## E. bat1120/maple-sunday-bot — 동일 도메인·동일 인프라 패턴 최유사 OSS (직접 검증 README)

메이플스토리 썬데이 메이플 공지→Discord 채널 제목·링크·기간·본문 이미지 발송. GitHub Actions cron **30분마다**, 서버 불필요. Python, stars 0, 47 commits, updated 2026-11-06(활발).

대조 (현재 프로젝트와 동일 계열):
- **상태=커밋 파일**: `state/seen.json` 발송 이력을 repo에 커밋(중복 방지) vs 현재 KV `sunday:push:last-notified:v1`+TTL. 차이: repo 커밋=Git history에 이력(롤백 시 되돌아감·KV와 달리 배포 독립), KV=런타임 상태. README 명시 **"최초 1회 초기화 건너뛰면 과거 썬데이 공지가 한꺼번에 발송"**=baseline bootstrap 필요(Me-in-U 구독 의미론과 동일 원리) — 현재는 구독 시점 독립 last-notified 전역 키로 과거 폭주 방지(신규 구독자 과거 알림 미수신 보장 구조적 차이).
- **공개 운영 노트**: private repo 시 Actions 무료 2000분/월에 30분 주기 근접→cron `0 * * * *`(1시간) 권장(공개 권장); "공지 게시부터 알림까지 최대 1시간 정도 걸릴 수 있다. GitHub cron이 혼잡 시 지연되기 때문" — 현재 README 동일 인지(07분·정각 회피). 
- **문서화된 중복 알림 사례**: "알림을 두 번 받았다면 전송 성공 후 상태 커밋이 실패한 경우다. 드물고, 다음 회차부터 정상" — 상태 기록 실패=중복 발송의 실사례. 현재: last-notified KV put 실패 시(613-630 sent>0 조건 후 put) 동일 중복 리스크 존재(예외 catch 없음=미확인 경로) → 벤치마크 반영(Track C2 재시도 큐 설계 시 상태 기록 atomicity).
- **테스트**: pytest 네트워크 없음, tests/fixtures 실제 API 응답 샘플 vs 현재 node:test fetchImpl 모킹(유사).
- **구조**: notice.py(모델·판별·이미지추출 network없음)/state.py/nexon.py(호출+재시도)/webhook.py(조립+전송)/main.py 5파일 책임 분리 vs 현재 worker 13모듈+러너 래퍼(더 세분화).
- Secrets: NEXON_API_KEY+DISCORD_WEBHOOK_URL 2개 GitHub Secrets vs 현재 4 Secrets+3 Variables+Worker secrets(VAPID_PRIVATE_KEY 동기화) — 운영 단순성 우위.
- license: 없음(미확인).

## F. 봇이담. Maple_DIscordBot (정체 사례 OSS)

- 11 commits, 2022년 마지막(JDA 4.4.0·MySQL 8.0.29·EC2+RDS JAR), 크롤링 사이트 변경 대응(meso.kr 차단→wachan.me API 전환) 후 정체, 썬데이 알림·이벤트 1일 알림 "실험중"(미완료 상태 공개).
- 교훈: 제3자 크롤링 의존 서비스는 upstream 차단 시 전환 비용 발생(현재도 넥슨 웹 파싱 extractWebNoticeContents 의존 — maplestory.nexon.com DOM 변경 시 동일 리스크, HTML 구조 변경 대응 테스트 없음=미확인).

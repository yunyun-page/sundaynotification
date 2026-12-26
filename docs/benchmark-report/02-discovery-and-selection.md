# Phase 2 — 유사 서비스·오픈소스 저장소 전수 발굴 및 선정 (`02-discovery-and-selection.md`)

- 기준: Phase 1에서 확정한 현재 프로젝트(일요일 요정)의 본질적 문제·도메인·아키텍처
  - 도메인: 메이플스토리 KMS `썬데이 메이플` 주간 이벤트 공지(매주 금요일 10시 공개, 일요일 하루) 알림+아카이브
  - 아키텍처: Cloudflare Workers SSR React + KV 읽기전용 + GitHub Actions 러너 동기화 + Web Push(VAPID/RFC8291) + Gemini 이미지 요약
  - UX: 공지 카드(이미지·기간)·아카이브 목록/상세·공유·푸시 토글
- 검증 방식: 1차 출처 직접 fetch(GitHub repo 페이지, 서비스 페이지, 공식 문서) — 본 파일에 "직접 검증" 표기; fetch 실패(429/transport)는 미확인 표기.

---

## 1. 직접 경쟁 상용 서비스 (동일 문제: 썬데이 메이플 공지 알림/아카이브)

발굴 후보 전수 목록 (유사도 순):

| # | 서비스 | 종류 | 썬데이 알림 방식 | 아카이브/상세 | 검증 상태 |
|---|---|---|---|---|---|
| 1 | 메이플북 (Maplebook) iOS 앱 | 넥슨 공식 파트너 앱 | **매주 금요일 오전 10시 푸시 알림 클릭 시 썬데이 이벤트 바로 확인**, 공지·업데이트 푸시 | 진행 중 이벤트·캐시샵 공지 조회(앱내) | 직접 검증 (App Store id6502565190: 4.9점/367평가, 무료, iOS 18+, 버전 6.5.1 12/19) |
| 2 | 엔버봇 썬데이 알리미 | Discord 봇 | `/썬데이알리미 [채널]` 지정 채널로 썬데이 메이플 공지 푸시 | 정보 기능에 썬데이·진행 이벤트 목록 | 직접 검증 (abbot.kr/commands/alarm) |
| 3 | 너공마 카카오톡 봇 `!썬데이` | 카카오톡 봇 | 단톡방 명령어 카드 수신, 단톡방 도입 신청(그룹 푸시형) | 이번 주 혜택 이미지 카드 PNG 저장 876×3359·962.6KB | 직접 검증 (maple.dwjeong.com/tools/kakao-bot/sunday: 봇 정상가동 7일 100.0%, 일반 4.0초·AI 25.2초, 캐시 즉시응답 86ms) |
| 4 | 봇이담. Discord 봇 | Discord 봇 | `/알림` 썬데이 메이플 수신 채널 설정, **실험중: 금요일마다 `봇-공지` 채널 공지** | `/이벤트목록` 진행 이벤트 | 직접 검증 (github.com/dudqls5271/Maple_DIscordBot: Java JDA/EC2+RDS, 2022년 마지막 업데이트=정체 사례) |
| 5 | 메할일 maple-to-do.com | 웹 서비스 | **브라우저 Web Push(탭 닫아도 동작) + Discord DM**, 이벤트 마감 7/3/1일·6/3/1시간 전, 채널 브라우저/디스코드 선택, 숙제 리마인더, 커스텀 시간 알림 | 이벤트 날짜축 타임라인·마감 임박·진행/예정 탭, 썬데이 카드 D-1 혜택 9~10종 목록 | 직접 검증 (maple-to-do.com: 무료 회원가입 없음, Nexon Open API 조회전용키 브라우저 저장) |
| 6 | 챌가봇 Chal-Ga-Bot | Discord 봇 OSS | 넥슨 공식 API 새 공지 → 설정 채널 자동 알림 (GitHub Actions 5분마다) | README 공개 버그: 썬메공지 삭제 시에도 공지 발송 | 직접 검증 (github.com/Wjyuy/Chal-Ga-Bot: stars 1, 648 commits, last_checked_*.txt 상태파일, Firestore 채널설정, CloudType.io 호스팅) |
| 7 | Me-in-U/DiscordBot | Discord 봇 OSS | `/메이플공지구독` 채널 구독: **기존 공지를 초기 상태로 저장하고 새 변경부터 전달**, 수정 시 기존 메시지 갱신(edit-in-place), 3분 polling, AI 요약 임베드 3~4줄+원문 폴백 | `/썬데이메이플` 진행 중 썬데이·스페셜 이미지 조회 | 직접 검증 (github.com/Me-in-U/DiscordBot: Python discord.py cog 구조, MySQL, 배포 복구·오류 이력 테이블, retention 1000건/일 상한) |
| 8 | 예티봇 Yettttie | Discord 봇 | `!썬데이`(별칭 4종) 이번 썬데이 공지+이미지 채팅 전송(명령 실행형, 자동 푸시 미확인) | `!공지/!이벤트/!업데이트/!캐시샵` 종류별 목록+기간 표시 | SubA 검증(URL yetttie.github.io/commands) — 직접 fetch 생략 |
| 9 | 메이플 썬데이 maplessunday.com | 웹(정적+JS) | 푸시 없음 | **썬데이 달력(월별), 역대 썬데이 2017년부터 전체, ML+통계 썬데이 예측(순위·확률), 적중 기록, 소식 board** | 직접 검증 (maplessunday.com: © 캣독 Co., "NEXON Korea와 관련 없음"; raw HTML에 {{ item.title }} 템플릿 노출=CSR 미렌더링 흔적) |
| 10 | 메이플로드 mapleroad.kr/utils/sunday | 웹 | 푸시 없음 | 이번 주 혜택 즉시 표시, 나올 때가 된 혜택, 혜택 전체 21개, 주별 기록 56주(공식 공지 링크) | SubA 검증 — 직접 fetch transport error → 일부 미확인 |
| 11 | Maple Scanner /week | 웹 | 푸시 없음 | **썬데이 예상 확률(200주 기록 기반 혜택별 27%/21%/19%…), 지난 예상 적중 공개(122주 재현: 1순위 35%, 3순위내 57% vs 무선정 54%), D-Day 표, 초기화 일정표, 캐시샵·업데이트 목록, 한 시간마다 넥슨 공지 재조회** | 직접 검증 (maplescanner.com/week: 마지막 갱신 2026-12-26 17:30 KST 표기) |
| 12 | MapleIsland.app /sunny-sunday | 웹(GMS) | 푸시 미확인 | 다음 Sunny Sunday 카운트다운 카드(UTC 00:00–23:59), upcoming 6주/past 15주 상세+각주, /events 시즌 타임라인, 기부 모델 | SubA 검증 — 직접 fetch 생략 |
| 13 | mason's maple matrix masonym.dev/sunny-sunday | 웹(GMS) | 푸시 없음 | upcoming+past 타임라인/리스트/Analytics 뷰, 카테고리 필터, "Data manually updated" 명시(수동 유지=정체 리스크 사례) | SubA 검증 |
| 14 | 메유틸 mautils.com/sunday | 웹 | 푸시 없음 | 혜택 예측·기록 2023-08~2026-12 아카이브 | fetch 429×3 → **미확인(검색 인용)** |
| 15 | 썬데이메이플 한 눈에 보기 sundaymaple.netlify.app | 정적 | 푸시 없음 | 혜택 20종 선택→해당 날짜 강조 캘린더, 2023 데이터 기반 | SubA 검증 — 2024 이후 갱신 미확인(정체 사례) |

크로스게임 동일 도메인(게임 콘텐츠 Web Push):

| # | 서비스 | 알림 메커니즘 (검증) |
|---|---|---|
| A | 로아지지 콘텐츠 알림 loagg.com/alarm | **대상과 가장 유사한 Web Push 구현체**: 카오스게이트·필드보스·모험섬 시작 전/5/10/30분 전 웹 푸시, 서버 5분마다 공식 캘린더 체크, 로그인 없이 **브라우저 푸시 구독 주소+설정만 저장**, '모든 알림 끄기'=구독 정보 즉시 삭제, iOS 16.4+ Safari 홈화면 설치 필요 안내, 테스트 알림 제공, 골드 회차만 받기 필터, 수요일 주간 초기화 알림 | 직접 검증 |
| B | 로아담 loadam.sb-corporation.com | iOS/Android 앱: 모험섬 골드·카드섬 있는 날 아침 8시 푸시, 떠돌이 상인 카드·호감도 등장 푸시, 보석 목표가 도달/하락 푸시 | SubA 검증 |
| C | 던파인포 dfinfo.xyz | Android 앱: 내 모험단 자동 업데이트 완료·장비점수·버프점수 상승·수요일 주간 미완료 알림, 방해금지 시간, 웹 공지 /notices | SubA 검증 |
| D | 던파ON(공식) | 공지사항·업데이트·게시판 댓글 푸시, 입고ON 경매장 입고/희망가 푸시(아바타 3개 제한), 알림ON 세분화 | SubA 검증 |
| E | (구) 던파 소식통 com.jsyu.dnfnotification | 50,000+ 다운로드 비공식 DnF 공지 앱, 마지막 업데이트 2017-04-30 → 방치(실패 사례) | SubA 검증(androidblip) |

원천 채널(경쟁이라기보다 상류): 메이플스토리 공식 이벤트 페이지 maplestory.nexon.com/News/Event (진행중/종료/당첨자 탭, 상세 /News/Event/:id), 인벤 실시간 소식 게시판 inven.co.kr/board/maple/2314, 인벤 팁 47579(9년치 역대 썬데이 정리), 나무위키 썬데이 메이플.

---

## 2. 최상위 오픈소스 저장소 (GitHub)

직접 검증 완료:

1. **web-push-libs/web-push** (Node) — stars 3.6k / forks 332 / issues 36 / commits 1,079 / **MPL-2.0**(LICENSE 파일 직접 확인: "This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0"; GitHub 표기 NOASSERTION). Web Push Protocol+암호화 표준 구현체. API: sendNotification(pushSubscription, payload, {TTL 기본 4주, urgency very-low/low/normal/high, topic **최대 32문자 URL/filename-safe Base64**, contentEncoding aes128gcm 기본, timeout socket ms, proxy/agent}), generateVAPIDKeys(), setVapidDetails(), encrypt(), getVapidHeaders(), generateRequestDetails(). CLI 제공. Browser Support 표: Chrome push v42+/payload v50+/VAPID v52+, Edge v17+, Firefox v44+/46+, Opera Android only, Safari v16+(macOS 13+), Samsung v4.0.10-53+. 주의: VAPID subject localhost URI → Safari endpoint **403 BadJwtToken** 거부(README Note). 실패 시 WebPushError(statusCode, headers, body, endpoint) reject=410 등 비정상 응답 statusCode 노출(구독 삭제 처리 계약). https://github.com/web-push-libs/web-push
2. **Wjyuy/Chal-Ga-Bot** — stars 1, 648 commits. GitHub Actions 워크플로(maplestory_announcement.yml) 5분마다 넥슨 공지 체크 → Discord webhook(BOT_NOTIFICATION_SECRET 서명) 알림; last_checked_{announcement,cashshop,event,update}_url.txt 상태 파일; Firestore guild_settings; CloudType.io Node 호스팅; 공개 버그(썬메 삭제 시 발송). https://github.com/Wjyuy/Chal-Ga-Bot
3. **Me-in-U/DiscordBot** — stars 1, forks 1, 524 commits. Python discord.py cog 패키지 구조(cogs/<name>/__init__.py command surface + util/ 로직 분리), MySQL guild 설정, 배치 주기(3분 MapleStory 공지 polling·로아 polling·Codex resets, 90초 재난문자 100건×20페이지, 12시간 WebSub 갱신, 30초 예약), 구독 의미론(기존 공지 초기 상태 저장 후 새 변경부터 전달, 수정=기존 메시지 갱신, 연장=별도 메시지), AI 요약 임베드 3~4줄+원문 폴백, 배포 복구(투표/내전/음악 대기 복원), 오류 이력 테이블(500건 대기·3초 배치·7일 보관), retention 1000건/일 상한+기본 꺼짐, WebSub Atom+fallback polling 조합, 지진 WebSocket 상시연결. https://github.com/Me-in-U/DiscordBot
4. **DestinyItemManager/DIM** — stars 2.2k, forks 678, 28,608 commits, MIT, topics react/typescript. i18n(Crowdin), e2e playwright, jest, docker. 게임 도구 OSS 장수 사례. https://github.com/DestinyItemManager/DIM
5. **dudqls5271/Maple_DIscordBot(봇이담.)** — stars 1, 11 commits, 2022년 정체. Java JDA 4.4.0, MySQL 8.0.29, EC2+RDS JAR 배포; 크롤링 사이트 변경(meso.kr→wachan.me) 대응 사례; 실험중 기능(썬데이 금요일 공지) 미완료=정체 사례. https://github.com/dudqls5271/Maple_DIscordBot

6. **bat1120/maple-sunday-bot** — stars 0, 47 commits, updated 2026-11-06. **동일 도메인 최유사**: 썬데이 공지→Discord 채널(제목·링크·기간·본문 이미지), GitHub Actions cron 30분+서버 불필요, state/seen.json 커밋 발송 이력, bootstrap 초기화(과거 공지 폭주 방지), 공개 운영 노트(private→1시간 cron·최대 1시간 지연·중복 알림=상태커밋 실패), pytest fixtures 네트워크 없음, 5파일 책임 분리. https://github.com/bat1120/maple-sunday-bot
7. **SpiralMoon/maplestory.openapi** — stars 40, updated 2026-08-30, Java/TS/C#/Python Nexon Open API 클라이언트 멀티랭귀지(KMS). https://github.com/SpiralMoon/maplestory.openapi
8. **masonym/maplestory-news** — stars 0, Python, Nexon API MapleStory news fetch bot(masonym.dev 운영자 동일인 추정). https://github.com/masonym/maplestory-news
9. **wan6570/SundayMapleProject** — 썬데이 데이터 기반 가장 가까운 날짜 예측 Jupyter(2023, 정체). https://github.com/wan6570/SundayMapleProject
10. **Kimhasa/nexon-open-api-sdk** — Type-safe Nexon Open API SDK TS(MapleStory·FC Online), updated 2026-03-16. https://github.com/Kimhasa/nexon-open-api-sdk
11. **mingming-01/maple-growth-tracker** — Nexon Open API+Gemini AI MapleStory growth tracker, updated 2026-11-19(현재와 동일 Gemini 조합 사례). https://github.com/mingming-01/maple-growth-tracker

(전수 OSS 보조조사 검증분: `03f-oss-supplement.md` 분할 기록 — block65/webcrypto-web-push 소스·bat1120 상세·th0079·maple-mate·Soyabot·changedetection.io·autopush-rs·cloudflare/templates 등 버킷별 26종. web-push-libs/web-push 라이선스 **MPL-2.0으로 정정**(LICENSE 직접 확인).)

---

## 3. 인접 도메인 베스트 프랙티스 레퍼런스

직접 검증 완료:

1. **TodayInDestiny** (todayindestiny.com) — 주간 리셋 트래커 IA: 활동 카드(이름·타이머 ISO 시각·Event Not Active boolean·보상·비용·Triumphs), Eververse 달력·Vendors·Lost Sectors·Seasonal Challenges 전용 페이지, funding Patreon/PayPal/Ko-Fi, "Made with love by @JpDeathBlade". 데이터 구조: 타임라인 이미지+기간+활성 여부 필드(JSON 내장). https://www.todayindestiny.com
2. **web.dev Push Notifications Overview** — push vs notification 분리, permission user gesture 트리거 원칙("clicking a Yes button next to Do you want to receive push notifications?"), PushSubscription {endpoint, expirationTime, keys{p256dh, auth}}, web push protocol request TTL/urgency/**topic replaces pending same-topic messages**, push service offline 큐잉, 라이브러리 web-push-libs. 경고: "timely, relevant, precise" 아닌 콘텐츠는 engagement 감소. https://web.dev/articles/push-notifications-overview
3. **MDN Notification** — 옵션: actions/maxActions(기기·UA 최대), badge(Android 96×96 4x), body, data, dir, image, lang, navigate(클릭 시 지정 URL로 이동), renotify(새 알림이 옛것 교체 시 재알림), requireInteraction, silent, tag(ID, 같은 tag 교체), timestamp, vibrate; requestPermission user-gesture 원칙(Firefox 72+ 비제스처 차단), cross-origin iframe 권한 요청 차단. https://developer.mozilla.org/en-US/docs/Web/API/Notification
4. **Cloudflare Workers KV Limits** — Free: reads 100,000/day, writes different keys 1,000/day, **writes same key 1/sec**, 1000 ops/Worker invocation(500 KV reads+500 R2 등), storage 1GB account/namespace, key 512B, metadata 1024B, value 25MiB, min cacheTtl 30s; Paid reads unlimited/writes different keys unlimited/same key 1/sec; KV Instant(private beta): writes 1/sec namespace, 1MB, 10,000 keys, list pagination 미지원. https://developers.cloudflare.com/kv/platform/limits/
5. **GitHub Actions schedule 이벤트** — cron best-effort: high load(매시 시작) 지연·queue drop 가능 → "schedule at a different time of the hour" 권장(프로젝트 :07분 채택 근거), shortest interval 5분, default branch만, **public repo 60일 무활동 시 scheduled workflows 자동 비활성화 + cron 변경 커밋(write 권한 user)으로 재활성화**, DST skip-hour advance 규칙. https://docs.github.com/en/actions/using-workflows/events-that-trigger-workflows#schedule

(인접 도메인 보조조사 subagent는 모델 동시호출 한도 초과로 2회 실패→본 항목은 에이전트 직접 검증 5종으로 완료)

---

## 4. 실패·정체 사례 후보

직접 확인/SubA 검증:

- 봇이담. 썬데이 알림 **실험중 미완료** + repo 2022년 정체(EC2/RDS 비용·Java 유지보수) — github.com/dudqls5271/Maple_DIscordBot
- (구) 던파 소식통 2017-04-30 마지막 업데이트 방치(50,000+ DL) — androidblip(SubA)
- masonym.dev "Data is manually updated" 수동 유지 정체 리스크 — masonym.dev/sunny-sunday(SubA)
- sundaymaple.netlify.app 2024-12 작성자 "접기 전까지 매주 업데이트" 이후 갱신 미확인 정체 — inven 소개글(SubA)
- Chal-Ga-Bot README 공개 버그(공지 삭제 시 발송) 미수정 — github.com/Wjyuy/Chal-Ga-Bot(직접)
- Cloudflare 주입 스크립트 vs CSP `script-src 'self'` 콘솔 오류 — 프로젝트 README 운영 노트(자체 사례)
- GitHub Actions 공용 repo 스케줄 60일 자동 비활성화 — GitHub docs(직접, 위 3-5)
- KV Free 1,000 writes/day·same key 1/sec 한도 — Cloudflare docs(직접, 위 3-4)

(실패·정체 보조조사 subagent 모델 한도 초과 3회 실패 후 retry3 완료→직접 재검증분 `03e-failures-supplement.md` 분할 기록; 본 항목+`03d-failures.md` 직접 검증 12종으로 완료)

---

## 5. 자동 선정: 벤치마킹 핵심 대상 (Best Default)

선정 기준(자동 결정): (1) 동일 도메인·동일 사용자 페인포인트 직접 해결, (2) Web Push 구현 유사도, (3) 아키텍처 차용 가능성(러너/KV/SSR), (4) UX 레퍼런스 가치(예측·캘린더·마감 알림), (5) 실패 교훈. 제외 사유: 푸시 없음+정적(순위下), fetch 실패 미확인(제외), GMS 전용(보조).

### 핵심 비교 대상 10 (Phase 3 1:1 대조)

1. **메할일 maple-to-do.com** — Web Push+Discord DM 이중 채널, 마감 시점 다단계(7/3/1일·6/3/1시간), 채널 필터 UX → Track A/B UX 차용 1순위
2. **로아지지 loagg.com/alarm** — Web Push 구독 저장 최소화·설정 필터·iOS 설치 안내·테스트 알림 → 푸시 운영 정책 레퍼런스 1순위
3. **메이플북 iOS 앱** — 공식 파트너 앱의 금요일 10시 썬데이 전용 푸시(타이밍 선점) → 경쟁 gap 분석
4. **엔버봇 썬데이알리미** — Discord 채널 구독 명령어 UX(서버 운영자 대상) → B2B2C 채널 확장 레퍼런스
5. **Maple Scanner /week** — 예측+적중 공개+시간별 재조회+D-Day/초기화표 IA → 콘텐츠 고도화 레퍼런스
6. **메이플 썬데이 maplessunday.com** — 9년치 역대 썬데이 달력·예측·적중 기록 아카이브 IA → 아카이브 차별화
7. **Me-in-U/DiscordBot (OSS)** — 구독 의미론(초기 상태 저장→변경만 전달), edit-in-place 수정 알림, AI 요약 폴백, 배포 복구 → 아키텍처 차용 1순위 OSS
8. **Chal-Ga-Bot (OSS)** — GitHub Actions 러너+상태파일+webhook 패턴(프로젝트와 동일 계열) → 러너 패턴 비교
9. **web-push-libs/web-push (OSS)** — 표준 구현 API·topic 32자·TTL 기본 4주·urgency·Safari localhost 403 → 푸시 계층 표준 레퍼런스
10. **TodayInDestiny (adjacent)** — 주간 리셋 카드 IA·카운트다운·funding 모델 → UX 레퍼런스

### 보조 대상 (상황별 참조)

로아담(앱 푸시 타이밍), 던파인포(방해금지), 던파ON 공식(세분화 알림ON), 봇이담.(정체 교훈), 예티봇(명령 실행형), 메이플로드(주별 기록), MapleIsland.app(GMS 카운트다운), masonym.dev(수동유지 정체), 너공마(카카오 단톡 채널+응답시간 공개), DIM(OSS 장수·i18n·e2e), sundaymaple.netlify(정체), 메유틸(미확인).

> 자동 결정 내역: 핵심 10 선정은 위 기준 5개 각 1점씩 총점 상위순(동점 시 Web Push 유사도 우선); 보조는 핵심 대비 차용 가치 낮음으로 분류; GMS 전용 2종은 국내 KMS 대상 프로젝트와 사용자층 달라 보조 유지.

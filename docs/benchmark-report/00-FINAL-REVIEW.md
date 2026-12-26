# Phase 4 — 최종 종합 검토물 및 고도화 청사진 (`00-FINAL-REVIEW.md`)

- 작성: 2026-12-26 | 기준: `docs/benchmark-report/01-as-is-baseline.md`(현재) + 02(발굴/선정) + 03a~03d(심층 해부)
- 의사결정자용 요약 → 실행 지시 문서

---

## 1. Executive Summary & 자동 결정 내역

### 1-1. 현재 프로젝트의 객관적 위치
`일요일 요정`은 메이플 KMS 썬데이 메이플 공지 알림이라는 **초협소 도메인에서 Web Push+SSR+러너 동기화라는 실험적 아키텍처를 선구적으로 구현**한 서비스다. GitHub 공개 저장소 기준 stars 1/forks 0(직접 확인)으로 사용자 침투는 초기 단계. 경쟁 지형(Phase 2)에서 동일 문제를 Web Push로 푸는 국내 서비스는 메할일(브라우저 Push+Discord DM)·로아지지(크로스게임)뿐이고, 썬데이 전용 푸시는 Discord 봇(엔버봇 5,773 서버 실측·봇이담 실험중)·카카오톡 봇(너공마)·공식 파트너 앱(메이플북)·오픈소스 동일 패턴(bat1120/maple-sunday-bot GH Actions cron 30분+seen.json 커밋)이 선점 중. 현재의 차별점=AI 이미지 요약(Gemini)을 푸시 본문·OG·공유에 활용(경쟁에서 발견 못함=Phase 2 gap 노트)이나 이 차별점은 요약 보류 시 알림 지연이라는 약점과 공존.

### 1-2. 가장 치명적인 격차 5가지
1. **알림 트리거 단일화**: 신규공지 1회+수정 1회뿐. 경쟁(메할일)은 마감 7/3/1일·6/3/1h 다단계+조건부+방해금지(던파인포) — 사용자 체감 알림 가치의 격차(03a-A/G).
2. **아카이브 30일 TTL·검색/필터/예측 전무**: maplessunday 9년치·Maple Scanner 예측+적중 공개 vs 현재 목록+상세(03a-E).
3. **구독=전체 브로드캐스트, 필터/채널/그룹 기능 없음**: 로아지지 콘텐츠별 필터·골드회차만 받기 vs 현재 1:n 전체(03a-B).
4. **AI 요약 보류=푸시 지연**: Gemini 설정 시 요약 확보까지 발송 보류(worker/sync.ts 587-595 shouldSend=false→throwOnDetailError 실패 처리) — 금요일 10시 공지→알림 수 시간 지연 시 이탈 트리거(03c-F).
5. **공개 저장소 스케줄 60일 자동 비활성화+KV Free 1,000 writes/day**: 인프라 한계가 서비스 정체로 직결(03d-7/8).

### 1-3. 가장 강력한 벤치마크 톱3
1. **Me-in-U/DiscordBot** — 구독 의미론(baseline 저장→delta 전달)·edit-in-place 수정·AI 요약 원문 폴백·배포 복구·오류 이력 테이블(500건/3초/7일)·retention 상한(03b-C)
2. **메할일 maple-to-do.com** — 다단계 마감 알림+채널 2종+커스텀 시간+무료 회원가입 없음(03a-A)
3. **로아지지 loagg.com/alarm** — 구독 저장 최소화(주소+설정만)·모든 알림 끄기 즉시 삭제·iOS 16.4+ 설치 안내·테스트 알림(03a-B)

### 1-4. 자동 결정 내역 (조사 중 에이전트가 추천 값으로 자율 결정)
- 핵심 비교 10 선정: 5개 선정 기준(동일 도메인·Web Push 유사도·아키텍처 차용·UX 레퍼런스·실패 교훈) 각 1점 총점 상위순, 동점 시 Web Push 유사도 우선(02-5).
- GMS 전용(MapleIsland·masonym)은 KMS 대상 프로젝트와 사용자층 달라 보조 유지.
- fetch 실패(mapleroad transport error·mautils 429×3·npm 403·Apple docs 미응답·websearch 429)는 `미확인` 표기·제외, 추측 금지.
- Track 우선순위: 즉시 투입 고임팩트(Track A)→기존 구조 유지 범위 내; Track B는 차별화 기능(경쟁 약점 공략); Track C는 구조 개편(장기) 순으로 자율 배정(리스크 큰 순서로 후순위).
- Phase 3 분할 저장(03a~03d+색인) 결정; 보조조사(subagent) 결과 도착 시 supplement 파일로 분할 기록 예정.

---

## 2. 종합 비교 매트릭스

| 축 | 현재 프로젝트 | 메할일 | 로아지지 | 메이플북 | 엔버봇 | Maple Scanner | maplessunday | Me-in-U 봇 | Chal-Ga-Bot | web-push lib | TodayInDestiny |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 알림 트리거 | 신규 1회+수정 1회 | 마감 7/3/1일·6/3/1h+조건부+커스텀 | 콘텐츠 회차 시작/5/10/30분 전 | 금요일 10시 썬데이 전용+공지/업뎃 | 채널 공지·썬데이·테섭·주화 | 없음 | 없음 | 공지 polling 3분 delta 전달 | 공지 5분 webhook | (라이브러리) | 활동 카드 정적 |
| 채널 | Web Push | Web Push+Discord DM | Web Push | 앱 푸시 | Discord(일부 서버 제한) | 웹 | 웹 | Discord | Discord | - | 웹 |
| 필터/개인화 | 없음(전체) | 채널 선택+개별 ON/OFF | 콘텐츠·시간·골드회차 필터 | 앱 기능별 | 채널 지정 | 없음 | 없음 | 채널 구독 | 채널 설정 | - | 없음 |
| 아카이브 | 목록+상세 30일 TTL | 이벤트 날짜축·마감임박 | 없음(알림 전용) | 진행중 이벤트 앱내 | 이벤트목록 | D-Day·초기화표 | 9년치 달력·예측·적중 | 공지 목록 | 공지 목록 | - | 활동 페이지 전용 |
| AI 요약 | Gemini 이미지 요약(푸시/OG/공유) | 없음(공지 크롤링 정리) | 없음 | 미확인 | 없음 | 없음(확률 통계) | 없음 | 3~4줄 임베드+원문 폴백 | 없음 | - | 없음 |
| 아키텍처 | CF Workers SSR+KV 읽기전용+GH 러너 KV 직접기록 | 서버+브라우저 API키 격리 | 서버 5분 폴링+구독 최소 저장 | 앱+Nexon API | 봇 서버+Firestore | 정적+JS fetch | 정적+JS fetch(템플릿 노출) | Python cog+MySQL+Docker/Jenkins | GH Actions+CloudType+Firestore | Node lib | 정적 CDN+API |
| 성능 전략 | SSR 4.7KB·max-age 60·img fetchpriority/lazy·width/height 프로브 | 갱신시각 노출 | 5분 폴링 | 앱 네이티브 | 봇 embed | 1시간 재조회 | CSR fetch | 3분 polling+WebSub | 5분 체크 | aes128gcm | CDN 이미지 |
| 라이선스/가격 | 비공개·무료(Free CF) | 무료 회원가입 없음 | 무료 ©로아지지 | 무료 앱(Apple) | 무료 봇 | 무료 ver 2.1.003 | 무료 ©캣독 | OSS(license 미확인) | OSS(license 미확인) | MPL-2.0(직접 확인) | Patreon/PayPal/Ko-Fi 기부 |
| 핵심 강점 | AI 요약 통합·SSR·보안(화이트리스트·CSP·상수시간 비교) | 다단계 알림 UX·무료 | 구독 최소화 정책 | 공식 파트너+위젯 | 서버 침투 5,773(일부 제한) | 예측+적중 공개 | 9년치 아카이브 | 구독 의미론·복구 | 러너 자동화 | 표준 API | 구조화 카드 |
| 핵심 약점 | 알림 단일·아카이브 30일·요약보류 지연·1 star | 데스크톱 최적화(모바일 약함) | 게임 종속(로아) | iOS 전용 157MB | 플랫폼 종속 | 푸시 없음 | CSR 미렌더링 노출·푸시 없음 | 상시 서버 비용 | 공개 버그(삭제 미감지) | Node 전용 | 수동 데이터 일부 |

(현재 프로젝트 첫 열 고정; 라이선스 미확인 항목=미확인 표기 유지)

---

## 3. 차용할 베스트 프랙티스 vs 절대 피해야 할 안티패턴

### 베스트 프랙티스 (차용)
1. **구독 baseline→delta 전달**(Me-in-U): 신규 구독자 과거 폭주 방지·채널 재설정 시 기준 상태 저장. 현재 last-notified 전역 키 구조와 조합 가능.
2. **edit-in-place 수정 알림**(Me-in-U): Web Push에서는 tag collapse+renotify=false 재설계로 대응(현재 renotify true).
3. **AI 요약 원문 폴백**(Me-in-U): 서비스 연속성 우선 — 현재 보류 정책과 정반대; 알림 지연 트리거 해소.
4. **구독 저장 최소화+즉시 삭제**(로아지지): 개인정보 처리방침 간소화+해제 즉시 반영.
5. **다단계 마감 알림·커스텀 시간**(메할일): 알림 가치 다층화.
6. **예측+적중 공개**(Maple Scanner 35%/57% vs 54%): 신뢰 마케팅.
7. **운영 지표 공개**(너공마 100.0%/4.0s/86ms): 신뢰+차별화.
8. **iOS 16.4+ 설치 순서 안내+테스트 알림**(로아지지): 첫 방문자 전환률.
9. **retention 작업+상한**(Me-in-U 1,000건/일 기본 꺼짐): KV TTL 정책 보완.
10. **오류 이력 비동기 저장**(Me-in-U 500건/3초/7일): 관측성.
11. **라이선스 호환성 검토**: element-hq/sygnal AGPL-3.0(파일 헤더 `AGPL-3.0-only OR LicenseRef-Element-Commercial`)·mozilla autopush-rs MPL-2.0·web-push MPL-2.0 — OSS 차용 시 AGPL/MPL 의무 확인 필수(`03f-I` 제외 사유 포함).

### 안티패턴 (절대 금지)
1. **삭제 이벤트 미감지 알림**(Chal-Ga-Bot 공개 버그+현재 동일 설계) — 공지 삭제 시 알림 발송=신뢰 붕괴.
2. **upstream DOM 의존 크롤링 정체**(봇이담 meso.kr 차단 사례) — 넥슨 웹 파서 fallback 유지 필수.
3. **수동 업데이트 서비스**(masonym "manually updated"·sundaymaple 접기 전까지) — 자동화 없인 정체.
4. **공용 repo 스케줄 60일 사망 방치** — 커밋 활동 중단=동기화 사망.
5. **over-push renotify true+tag 교체** (web.dev timely/relevant/precise 경고) — 빈도 낮으나 중복 도착 시 재알림 피로.
6. **VAPID subject localhost**(web-push Safari 403 BadJwtToken) — 유효 subject 유지.
7. **CSR 정적 쉘 템플릿 노출**(maplessunday {{ meta.lastSunday }} raw 노출) — SSR 유지 우위 현재.
8. **실험중 기능 공개**(봇이담) — 사용자 기대만 생성.
9. **no-transform CSP 회피**(압축 5~7배 손실) — 대시보드 설정 off가 정답(프로젝트 README).
10. **구독 상한 도달=503 무조건** — 사용자 이탈 직접 트리거; 대기열/채널 분리 고려.
11. **hydration mismatch 방치**(react.dev: mismatch=bug·attribute 미패치·최악 핸들러 오부착) — 서버/클라이언트 다른 데이터·browser-only API(window.matchMedia) 분기 금지; 현재 renderedAt props 전달 설계 유지+신규 UI 검증 필수.
12. **cron 전용 repo heartbeat 없음**(tellmewhendown: scheduled run은 활동 clock 리셋 안 함) — A6 주간 커밋/외부 ping 없인 60일 사망.

---

## 4. 현 코드베이스 적용 고도화 청사진 (To-Be Upgrade Plan)

공통 명시 형식: **[벤치마크 출처 / 현재 프로젝트 문제점 및 실제 파일·모듈 경로 / 구체적 구현·리팩토링 방안 / 기대 효과 / 도입 리스크 및 기존 기능 영향(Breaking Change) 여부]**

### Track A (즉시 투입·고임팩트) — 기존 구조 유지, 체감 품질·성능·UX 최우선

**A1. 알림 딥링크 noticeUrl 활성화 + notificationclick 액션**
- 출처: 메이플북 "푸시 알림 클릭 시 썬데이 이벤트 바로 확인"(App Store) / MDN Notification.navigate
- 문제: `public/sw.js` push handler data에 noticeUrl 저장만 하고 notificationclick(49-71)은 targetUrl만 사용 — 공식 공지 딥링크 미제공; actions/requireInteraction/timestamp 미사용.
- 방안: sw.js notificationclick에서 data.noticeUrl 우선 focus/openWindow; payload actions=[{action:'open_notice', title:'공지 보기'}] 추가(server payload OutboundPushPayload에 actions 필드 확장은 Breaking Change 아님-추가 전용).
- 기대: 클릭→공지 전환율↑(메이플북 동일 UX).
- 리스크: 기존 알림 payload schema 확장=구버전 sw.js 무시(추가 전용 안전, README 롤백 원칙 추가전용 일치). Breaking Change: 없음(추가 전용).

**A2. 푸시 재알림 피로 제거: renotify=false 전환+수정 푸시 tag 분리**
- 출처: web.dev topic replace pending(같은 topic 최신만)/MDN renotify/03d-9
- 문제: `public/sw.js` 33 renotify:true+tag sunday-maple-{noticeId} 교체 시 재알림; worker/push.ts sendPayloadToSubscription topic sunday-{noticeId} 동일 키로 신규/수정 collapse 경합(03b-A topic 32자 제약 준수 확인 필요).
- 방안: 신규 tag=sunday-new-{noticeId}, 수정 tag=sunday-edit-{noticeId} 분리+renotify=false(수정 시에만 true), topic payload sunday-new-{id}/sunday-edit-{id} 분리.
- 기대: 중복 도착 피로 방지+수정 재알림 보장.
- 리스크: tag 변경=기존 표시 알림과 무관(신규만 적용). Breaking Change: 없음.

**A3. 알림 지연 방지 폴백: Gemini 미설정/실패 시 즉시 발송 fallback 복원 범위 확대**
- 출처: Me-in-U 원문 폴백(03b-C)/README 폴백본문 존재
- 문제: `worker/sync.ts` 587-595 Gemini 설정+요약 실패 시 shouldSend=false→스케줄 실패(알림 지연). 사용자 체감 최악.
- 방안: 요약 재시도 n회(현재 모델체인 전부) 실패 후 타임아웃(예: 공지 수신 30분) 경과 시 fallback 본문 발송+summaryPendingSince 유지(OG용 재시도 계속) — 단, README 계약(보류 정책) 변경=문서 동시 갱신 필요(AGENTS.md 내부지침 규칙).
- 기대: 알림 지연 제거(금요일 10시 공지→당일 알림 보장).
- 리스크: 요약 없는 알림 품질 저하(사용자 반응 미확인). Breaking Change: 알림 발송 정책 변경(README·테스트 갱신 필수).

**A4. highlights UI 노출 (OG/공유/카드)**
- 출처: TodayInDestiny 구조화 카드/메할일 혜택 9~10종 목록
- 문제: `worker/gemini.ts` CachedAiSummary.highlights 저장만(푸시 body=summary only) UI 미사용.
- 방안: EventCard에 혜택 뱃지 목록(최대 5×80자 클램프 기존) 렌더링+공유 문구에 highlights 추가(share.ts 확장).
- 기대: 이미지→텍스트 구조화 전환(접근성·공유 품질).
- 리스크: 카드 높이 증가. Breaking Change: 없음(추가 전용).

**A5. iOS 설치 안내 단일화+테스트 알림**
- 출처: 로아지지 iOS 16.4+ 설치 순서+테스트 알림(03a-B)/현재 IosInstallNotice 2중 노출(03a-3-4 마찰)
- 방안: 헤더 배지 통합(알림 토글 long-press/첫 방문 1회 모달)→IosInstallNotice 제거 통합; /api/push/test dry-run 이미 존재→UI 테스트 버튼 노출(기존 라우트 재사용).
- 기대: 첫 방문 인지 부하 감소.
- 리스크: iOS 사용자 비율 미확인. Breaking Change: UI 변경(기존 모달 제거=사용자 재적응).

**A6. GitHub 60일 스케줄 사망 방지: 주간 커밋 자동화**
- 출처: GitHub docs schedule 60일(직접 검증)/03d-7
- 문제: 저장소 활동 없으면 scheduled-sync.yml 자동 비활성화=동기화 사망(현재 인지+workflow_dispatch 존재).
- 방안: 월 1회 이상 커밋 보장(예: docs/benchmark-report 갱신 주기화 또는 빈 main 푸시 봇 금지 대신 README Last updated 갱신 커밋을 스케줄에 포함) — AGENTS.md "커밋 활동" 조건 충족.
- 기대: 스케줄 생존 보장.
- 리스크: 커밋=배포 트리거(deploy.yml main 푸시 시 배포=불필요 배포). Breaking Change: 없음(운영 절차).

### Track B (핵심 기능·UX 고도화 및 차별화) — 경쟁 약점 공략

**B1. 다단계 마감 알림 도입 (썬데이 D-1/D-0·이벤트 종료 임박)**
- 출처: 메할일 7/3/1일·6/3/1h(03a-A)/봇이담 이벤트 종료 7일·1일 전(실험중)
- 문제: 현재 알림=공지 도착 1회뿐; 일요일 당일 혜택 놓침 이탈.
- 방안: notice.dateEventEnd 기반 러너 스케줄에서 D-1/D-day 오전 발송 큐 추가(push payload 재사용, last-notified 키 확장 sunday:push:reminder:v1:{noticeId}:{kind}); 구독 필터(reminder on/off) subscribe payload 확장.
- 기대: 알림 가치 다층화(경쟁 메할일 대비 타이밍 특화).
- 리스크: 알림 빈도↑=피로(web.dev 경고); ON/OFF 기본값 off로 도입. Breaking Change: subscribe body schema 확장=구버전 무시 안전(추가 전용).

**B2. 아카이브 검색·필터+예측 페이지 (차별화)**
- 출처: Maple Scanner 예측+적중 공개(35%/57% vs 54%)/maplessunday 9년치 달력
- 문제: `worker/handler.ts` listArchivedNotices 단순 dateEventEnd 정렬; 검색 없음; 아카이브 TTL 30일(`worker/archive.ts` ARCHIVE_MAX_AGE_MS)로 장기 보존 불가(KV 1GB).
- 방안: (a) 키워드 필터 쿼리(/events?q=) 클라이언트 측 필터(현재 목록 전량 KV read 후 필터=성능 주의) (b) 예측 페이지 정적 생성(러너에서 혜택 주기 통계 산출→KV 정적 JSON) (c) 장기 아카이브=KV Instant 부적합→R2/D1 전환 검토(Track C).
- 기대: 아카이브 축 격차 해소(Phase 2 gap 1순위).
- 리스크: KV read 100,000/day 소진(필터 매요청 list 전수조회 현재도 동일). Breaking Change: 라우트 추가(추가 전용 안전).

**B3. 구독 필터·채널 선택 UI (로아지지식)**
- 출처: 로아지지 콘텐츠별/시간/골드회차 필터(03a-B)
- 문제: 구독=전체 브로드캐스트, subscribe payload endpoint+keys만 저장(`worker/push.ts` PushSubscriptionInput).
- 방안: subscribe body에 preferences {sundayOnly:true, editAlerts:false...} 저장(push:sub:{hash} JSON 확장, 구버전=기본 전체 호환); 발송 시 필터 평가.
- 기대: 알림 거부율↓(불필요 수정 알림 OFF).
- 리스크: 저장 schema 확장=롤백 시 이중 읽기 필요(README KV 계약 주의사항). Breaking Change: KV record 형태 변경(이중 읽기 배포 필요=경고).

**B4. Discord DM/카톡 채널 확장 게이트웨이 (B2B2C)**
- 출처: 엔버봇 채널 구독 명령어 UX/메할일 Discord DM
- 문제: Web Push 단일 채널=브라우저 종속(iOS 탭 미지원).
- 방안: Discord webhook 발송 라우트 추가(러너 notifySubscribersIfNewImage 병렬: pushKv 외 webhook URL KV 저장 push:webhook:*); 카카오톡=플랫폼 정책상 봇 초대 필요(너공마 단톡 도입 신청 방식=현재 불가 판단 미확인).
- 기대: 채널 확장으로 사용자층 확대.
- 리스크: Discord webhook 서명(BOT_NOTIFICATION_SECRET 유사) 필요=시크릿 추가 관리. Breaking Change: 없음(추가).

**B5. 운영 지표 공개 페이지**
- 출처: 너공마 100.0%/4.0s/86ms 공개(03a-D)
- 문제: /api/health stale만 공개; 발송 성공/실패 집계 콘솔 로그뿐(`worker/push.ts` 632-641 console.log).
- 방안: push_dispatch_completed 로그→KV 통계 키 일별 집계(러너) → /api/stats 읽기전용 라우트+푸터 링크.
- 기대: 신뢰 마케팅+운영 투명성.
- 리스크: KV 쓰기 일일 한도(Free 1,000) 소진=러너 집계로 오프로드. Breaking Change: 없음.

### Track C (구조적 리팩토링·성능 스케일링) — 장기 확장성

**C1. KV→R2/D1 아카이브 분리 (장기 보존+읽기 비용)**
- 출처: Cloudflare KV limits(Free reads 100,000/day·storage 1GB·value 25MiB)/KV Instant 1MB 부적합(03c-C)
- 문제: 아카이브 30일 TTL+KV 전수 list pagination(03a-E 격차 원인).
- 방안: 아카이브 메타 D1/SQLite-like(러너 기록)+본문 R2 객체; Worker 읽기전용 유지. 아카이브 9년치 보존 가능.
- 기대: 아카이브 축 차별화(maplessunday 수준)+KV 한도 해방.
- 리스크: 인프라 변경=배포·롤백 복잡(README 롤백 절 KV 계약 갱신 필수). Breaking Change: 저장소 계층 변경(대규모).

**C2. 발송 파이프라인 병렬화+재시도 큐 (queue 기반)**
- 출처: web-push TTL 4주 기본/Me-in-U 재시도(10초 20건/10초 간격 WebSub 후보 처리)
- 문제: `worker/push.ts` notifySubscribersIfNewImage batch 20 Promise.all 1회 실패=failed 카운트 재시도 없음(500 상한 시 25배치 순차=KV 1000 ops/invocation 리스크 03c-C).
- 방안: 실패 구독 재시도 큐(KV push:retry:* TTL) 러너 재발송+배치 동시성 상한(concurrency 20) 유지.
- 기대: 발송 신뢰성(도달률 지표 B5와 연동).
- 리스크: 중복 발송 위험(last-notified 기록 전 재시도=멱등 키 방어선 유지). Breaking Change: 없음(추가).

**C3. 프런트 상태 관리 도입 (Props drilling 해소)**
- 출처: DIM React/TypeScript 장수 구조(03b-D)/현재 App.tsx 270줄 5종 분기
- 문제: showToast 체인·push 객체 7 props Header 전달(props drilling).
- 방안: Zustand/Vanilla store 최소 도입(토스트·푸시 상태) — React 19 호환.
- 기대: 컴포넌트 분리 가속(Track B UI 다수).
- 리스크: 번들 증가(단일 번들 현재). Breaking Change: 없음(리팩터).

**C4. 코드 스플리팅+lazy 라우트 (초기 번들)**
- 출처: 현재 단일 assets/index-*.js(useSiteUpdate 해시 비교 대상)/Vite build 단일 CSS
- 문제: 방문 페이지 외 코드 초기 로드(SSR 우선 정책과 상충 최소화).
- 방안: /events·/privacy lazy(React.lazy) 단, SSR renderToString 즉시 필요 페이지 제외(홈·상세 유지).
- 기대: LCP/TTI 개선(수치 미확정=빌드 후 측정 필요).
- 리스크: SSR 하이드레이션 lazy 깜빡임. Breaking Change: 라우트 구조 변경(SSR 초기 페이지 계약 유지 필요).

**C5. E2E 푸시 테스트(Playwright)**
- 출처: DIM e2e playwright(03b-D)/현재 node:test 단위 4종
- 문제: 푸시 발송 실제 네트워크 테스트 없음(fetchImpl 모킹만).
- 방안: playwright push E2E(가상 구독 fcm mock endpoint)→CI deploy.yml 검증 job 추가(timeout 20분 상한 유지).
- 기대: 회귀 방지(알림 payload schema 변경 A2/B1 안전망).
- 리스크: CI 시간 증가. Breaking Change: 없음.

**C6. SSR CPU 10ms Free 한계 대응 (신규, 보조조사 검증)**
- 출처: Cloudflare Workers Limits docs(직접 검증): Free CPU 10ms/HTTP request·docs 스스로 "auth·server-side rendering·parse large payloads typically use 10-20 ms"→Error 1102 exceededCpu; Free 동시 outbound connections 6/request(초기 헤더 대기 queue); subrequests Free 50/request; 일 요청 100,000/day 초과 Error 1027(fail open/closed route 설정); Cron wall time 15분; 계정당 Cron Triggers Free 5.
- 문제: 현재 SSR(renderToString+replace 체인+HTMLRewriter)+푸시 dispatch batch 20 Promise.all fetch(6 connections queue)→Free 기본 초과 가능성(실측 미확인).
- 방안: (a) CPU 프로파일(wrangler/DevTools CPU profiling docs 절차)로 SSR 핫스팟 실측→캐시/스트리밍 최적화 (b) Paid 전환 시 redeploy 필수(docs: Free 시점 upload version은 Paid 기본 적용 안 됨=배포 새 버전 필요) (c) push dispatch 동시송신 concurrency 6 이하 청크(batch 20 유지하되 fetch 슬라이딩) (d) 100,000/day 근접 시 fail-open vs fail-closed 선택(보안 critical=현재 fail-closed 유지 권장).
- 기대: 1102/1027 무음 장애 방지(03e-13).
- 리스크: Paid 전환=월 비용(기부 채널 B5와 연동). Breaking Change: 없음(설정/배포 절차).

---

## 5. 검증된 1차 출처 목록 (실제 확인)

**공식 문서**
1. Cloudflare Workers KV Limits — https://developers.cloudflare.com/kv/platform/limits/ (Free reads 100,000/day·writes different keys 1,000/day·same key 1/sec·1000 ops/invocation·1GB·25MiB·cacheTtl 30s)
2. GitHub Actions events schedule — https://docs.github.com/en/actions/using-workflows/events-that-trigger-workflows#schedule (cron best-effort·매시 시작 지연·5분 최소·60일 자동 비활성화·cron 변경 재활성화)
3. web.dev Push Notifications Overview — https://web.dev/articles/push-notifications-overview (permission gesture·topic replace·TTL/urgency·offline queue·web-push-libs)
4. MDN Notification — https://developer.mozilla.org/en-US/docs/Web/API/Notification (actions/maxActions/badge 96×96/image/renotify/tag/timestamp/navigate/requireInteraction/silent·Firefox 72+ gesture)

**GitHub 저장소·코드**
5. web-push-libs/web-push README — https://github.com/web-push-libs/web-push (3.6k stars·API·topic 32자·TTL 기본 4주·urgency·Safari localhost 403 BadJwtToken·Browser Support 표)
6. Wjyuy/Chal-Ga-Bot — https://github.com/Wjyuy/Chal-Ga-Bot (GH Actions 5분·last_checked_*.txt·Firestore·공개버그)
7. Me-in-U/DiscordBot README — https://github.com/Me-in-U/DiscordBot (구독 의미론·edit-in-place·AI 폴백·복구·오류 이력·retention·WebSub)
8. DestinyItemManager/DIM — https://github.com/DestinyItemManager/DIM (2.2k stars·MIT·e2e·i18n Crowdin)
9. dudqls5271/Maple_DIscordBot — https://github.com/dudqls5271/Maple_DIscordBot (정체 사례·실험중 썬데이 알림)
9-2. bat1120/maple-sunday-bot README — https://github.com/bat1120/maple-sunday-bot (GH Actions cron 30분·seen.json·중복 알림 사례·운영 노트)
9-3. SpiralMoon/maplestory.openapi stars 40 — https://github.com/SpiralMoon/maplestory.openapi

**서비스 페이지 (직접 fetch)**
10. maple-to-do.com (알림 설정 모달·채널·다단계·FAQ 무료) — https://maple-to-do.com
11. loagg.com/alarm (콘텐츠 알림 정책·iOS 16.4+·저장 정보) — https://loagg.com/alarm
12. App Store 메이플북 id6502565190 (썬데이 알림 금요일 10시·4.9/367) — https://apps.apple.com/kr/app/id6502565190
12-2. App Store 로아담 id6758729914 (맞춤 푸시=떠상 등장·보석 목표가·v1.5.9) — https://apps.apple.com/kr/app/id6758729914
12-3. koreanbots 엔버봇 (서버 5,773·샤드 6·기능 제한 문구) — https://koreanbots.dev/bots/1000054332244377711
13. abbot.kr/commands/alarm (썬데이알리미 명령어) — https://abbot.kr/commands/alarm
14. maple.dwjeong.com/tools/kakao-bot/sunday (!썬데이 카드·100.0%/4.0s/86ms) — https://maple.dwjeong.com/tools/kakao-bot/sunday
15. yettttie.github.io/commands/commands/maple/sunday/ (!썬데이 별칭·실패 안내) — https://yettttie.github.io/commands/commands/maple/sunday/
16. maplessunday.com (+dashboard.html 에러 상태·템플릿 노출) — https://maplessunday.com/dashboard.html
17. maplescanner.com/week (예측 27%/적중 35%/57%/한시간 재조회) — https://maplescanner.com/week
18. todayindestiny.com (카드 구조·funding) — https://www.todayindestiny.com
19. 운영 사이트 실측: /api/health {lastSyncAt 2026-12-24T05:55:56.830Z stale:false} /api/sunday-event noticeId 1453 imageWidth 876 imageHeight 3359 htmlSanitized true — https://sundaynotification.yunyun.page/api/health
20. github.com/yunyun-page/sundaynotification (Public Stars 1/Forks 0/PR 5) — https://github.com/yunyun-page/sundaynotification

**미확인(추측 금지)**: mapleroad.kr/utils/sunday 세부(transport error 재시도 실패), mautils.com/sunday(429×3), npm @block65/webcrypto-web-push(403), Apple Web Push 공식 문서(미응답), HN/Reddit push fatigue 수치(websearch 429), 로아담 모험섬 아침 8시 푸시(SubA 인용·App Store 문구 미포함), 던파인포/던파ON 앱 상세(SubA 인용, 앱 스토어 직접 fetch 생략). **직접 검증 추가 완료**: 엔버봇 koreanbots(서버 5,773·샤드 6·제한 문구), 로아담 App Store(맞춤 푸시=떠상 등장·보석 목표가).

### 5-2. 보조조사(subagent 실패/정체) 검증 출처 — 직접 재검증 완료
21. Cloudflare Workers Limits(CPU 10ms Free·SSR 10-20ms 인용·1102·1027·subrequests 50·connections 6·cron wall 15분·Cron Triggers Free 5) — https://developers.cloudflare.com/workers/platform/limits/ (직접 fetch·인용 일치)
22. React hydrateRoot(치 mismatches bugs·attribute 미패치·핸들러 오부착 Pitfall) — https://react.dev/reference/react-dom/client/hydrateRoot (직접 fetch·인용 일치)
23. GitHub schedule disable docs Warning+banner — https://docs.github.com/en/actions/using-workflows/disabling-and-enabling-a-workflow ; 실발생 Discussion #214588 https://github.com/orgs/community/discussions/214588 · #208110 https://github.com/orgs/community/discussions/208110 · tellmewhendown 분석 https://tellmewhendown.com/blog/github-actions-scheduled-workflow-disabled · vivere-ping-action README https://github.com/bergesenlabs/vivere-ping-action (subagent 검증·URL 기록)
24. Airpush HN id=2493047 https://news.ycombinator.com/item?id=2493047 · CleverTap uninstalls https://clevertap.com/blog/app-uninstalls/ · LA County DHS push fatigue PDF https://file.lacounty.gov/SDSInter/dhs/1162902_June202024-SubstituteNotice-English.pdf · SecurityWeek https://www.securityweek.com/push-notification-fatigue-leads-to-la-county-health-department-data-breach/ (subagent 검증·URL 기록)
25. Twitter botpocalypse The Verge https://www.theverge.com/2023/2/2/23582982/twitter-api-free-access-cutoff-bot-developers-shutdown · https://www.theverge.com/2023/4/6/23673067/twitter-api-shutdown-bots-botpocalypse-begins (subagent)
26. 3mins.news HN id=47322794 https://news.ycombinator.com/item?id=47322794 · circuit breaker 상세 https://yingjiezhao.com/en/articles/Usage-Circuit-Breaker-for-Cloudflare-Workers (subagent)
27. Cloudflare 2019 outage https://blog.cloudflare.com/cloudflare-outage/ · status incidents https://www.cloudflarestatus.com/incidents/hv3mif375if3 · https://www.cloudflarestatus.com/incidents/h3h17rt2ph5g · https://www.cloudflarestatus.com/incidents/8xps7rlanp4j · CSP 요구사항 https://developers.cloudflare.com/fundamentals/reference/policies-compliances/content-security-policies/ · Rocket Loader https://developers.cloudflare.com/speed/optimization/content/rocket-loader/ (subagent)
28. akwkek11/MapleNoticeCrawler 방치(2021-05-14 created·2022-06-21 last push) https://github.com/akwkek11/MapleNoticeCrawler · aimyapp/mapleEventNotice 활성 https://github.com/aimyapp/mapleEventNotice (subagent GitHub 확인)

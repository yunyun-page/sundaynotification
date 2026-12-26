# Phase 3 — 심층 해부 3: 인접 도메인 베스트 프랙티스 vs 현재 프로젝트 (`03c-adjacent.md`)

---

## A. TodayInDestiny — 주간 리셋 트래커 IA·카운트다운·funding

직접 검증 todayindestiny.com:
- IA: Activities(당일 활동 카드 스트림)/EververseCalendar/Vendors/LostSectors/SeasonalChallenges/GuardianRanks 전용 페이지; Destiny Rising 분리 섹션; Support Us(Patron/PayPal/Ko-Fi)+Store.
- 카드 구조: 활동명+시각 ISO(2026-12-29T17:00:00Z)+"Event Not Active" boolean+보상(아이콘+이름+등급)+비용(Phantasmal Core 1)+Triumphs 조건 목록+Modifiers 배지(Shielded Foes·Champion Foes 등)+소스 각주(Source: Patch Notes masonym 유사).
- 타임라인: expansion/season icon+기간(2026-12-22~29)+활성 여부 필드 내장 JSON.
- 현재 대조: 현재 이벤트 카드=공지 본문 이미지 전량 렌더링(876×3359px 포스터)+기간 텍스트 2줄. TodayInDestiny는 활동별 구조화 필드(시각·보상·비용·조건) 분해 렌더링. 차용: 썬데이 혜택을 이미지→구조화(혜택 목록 9~10종·조건·수량)로 분해하는 카드(메할일/Maple Scanner가 이미 혜택 텍스트 목록 구현) — 현재는 Gemini 요약(summary 문자열)만 구조화 없음(highlights 필드 존재하나 UI 미사용=src 확인: push payload body=summary only, highlights 저장만 worker/gemini.ts CachedAiSummary.highlights).
- 카운트다운: 다음 Sunny Sunday 카드 로컬 시각 카운트다운(MapleIsland.app) vs 현재 배지 3종(예정/진행/종료) 정적+경계 타이머(EventCard.tsx 100-110 setTimeout). 차용: D-Day 카운트다운(메할일 D-1·Maple Scanner D-4 표) 홈 상단.
- funding: Patreon/PayPal/Ko-Fi/BuyMeACoffee(맵아일랜드) vs 현재 무후원. Cloudflare Paid KV(무제한 쓰기) 전환 시 운영비 기부 채널 필요.

## B. Web Push 프로토콜·Notification 옵션 표준 대조

web.dev Push Overview(직접 검증):
- permission user gesture 원칙: 버튼 클릭 후 requestPermission — 현재 토글 클릭 직후 동기 요청(usePushNotification.ts 88) = gesture 내 OK; 사전 설명 모달 먼저 띄우는 로아지지/메할일 패턴보다 빠르나 거부율 높을 수 있음(미확인).
- push service offline 큐잉+TLL 만료 drop — 현재 ttl 12h.
- topic: same-topic pending message replace(최신만 유지) — 현재 tag sunday-maple-{noticeId} NotificationOptions.tag+renotify:true(sw.js 31-34). renotify true+tag 교체=재알림 의도(수정 푸시)이나 신규 공지 중복 도착 시 같은 tag 교체+renotify로 사용자 재알림 발생=피로 리스크(web.dev warning timely/relevant/precise).
MDN Notification(직접 검증):
- actions/maxActions 기기·UA별 최대(Chrome 2개=미확인), badge Android 96×96 4x 마스킹, image URL, navigate(클릭 시 지정 URL 이동-현재 sw.js data.url 수동 처리와 대비), requireInteraction, silent, timestamp(현재 미사용), vibrate.
- 현재 sw.js push handler: title/body/image(https only)/tag/renotify true/data{url,noticeUrl}만 사용; actions·requireInteraction·timestamp 미사용 → 알림 인터랙션(액션 버튼 "공지 보기/나중에") 차용 후보.
- notificationclick: clients focus/openWindow targetUrl만(sw.js 49-71) noticeUrl(data) 저장만 하고 미활용=공식 공지 딥링크 미제공(버그성 gap; 메이플북은 클릭 시 이벤트 바로 확인).

## C. Cloudflare KV 한도 대 현재 설계 (직접 검증 developers.cloudflare.com/kv/platform/limits/)

- Free reads 100,000/day; writes different keys 1,000/day; **writes same key 1/sec**; 1000 ops/Worker invocation(500 KV reads+500 R2 등 예시); storage 1GB account/namespace; key 512B; metadata 1024B; value 25MiB; min cacheTtl 30s.
- 현재 설계 검증: 구독 카운터 best-effort(put 실패 무시)는 same-key 1/sec 대응(worker/push.ts 385 주석 일치); Free 일일 쓰기 1,000회=구독 500 상한+러너 bulk 일일 소진 리스크(러너 1일 bulk put 횟수=키 수; 아카이브 30일×주간 공지 갱신 시 일일 1,000 초과 가능=미확인 산출 필요); 1000 ops/Worker invocation: listAllSubscriptionKeys pagination(1000 keys/namespace Unlimited) 500 구독×list cursor 반복=1 invocation 내 1000 ops 초과 가능성(미확인, 벤치마크 항목).
- KV Instant private beta 1MB/10,000 keys/list pagination 미지원 — 아카이브 장기 보관에 부적합 확인.

## D. GitHub Actions schedule 운영 한계 (직접 검증 docs.github.com schedule)

- high load(매시 시작) delay·queue drop 가능→07분 채택 근거 일치; shortest interval 5분; default branch만 실행; public repo 60일 무활동 자동 비활성화+cron 변경 커밋 재활성화(write 권한 user=actor).
- 현재 대조: scheduled-sync.yml cron 7 0-3 * * * (매시 07분·UTC 00-03=KST 09-12) 일치; 60일 무활동=저장소 활동(커밋) 없으면 스케줄 사망 — 현재 main 푸시 잦지 않으면 자동 비활성화 리스크(프로젝트 AGENTS.md 인지). workflow_dispatch 복구 경로 존재(현재 yml에 dispatch 있음) — 그러나 수동 트리거 필요=운영 부담.
- actor EMU deprovisioned 시 scheduled workflows 실행 안 됨(enterprise) — 현재 org yunyun-page 개인 계정(미확인 영향).

## E. SSR React·CSP·Cloudflare 주입 (프로젝트 자체 사례+문서)

- README 운영 노트(직접): Cloudflare Bot Fight Mode JavaScript Detections 인라인 로더+Web Analytics beacon.min.js가 CSP script-src 'self' 차단→매 요청 콘솔 오류; no-transform 회피(gzip/brotli 꺼짐 5~7배: /events 4.7→24.8KB·상세 5.1→38.2KB). 대시보드 Bot Fight Mode off+Web Analytics disable 권장(프로젝트 이미 조치 가정=미확인).
- 벤치마크: CSP 'unsafe-inline' style-src 허용(security.ts CSP_POLICY style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net) — Pretendard CDN 폰트/CSS 인라인 스타일(넥슨 본문 style="...") 렌더 위해 불가피; style-src unsafe-inline 유지=CSS injection surface(본문 sanitize 의존).

## F. AI 요약 파이프라인 대조 (Gemini 폴백 체인)

- 현재: 모델 체인 gemini-helium→gemini-4-hydrogen→gemini-3.8-flash→gemini-3.6-flash(무료 티어), 한도(429/quota RESOURCE_EXHAUSTED) 즉시 폴백, 일시 오류 10s×3회 재시도(모델별 최대 4회), 401/403 즉시 실패, 비재시도 4xx(400/404, 408 제외) 다음 모델, 캐시 sunday:ai-summary:v1 30일+contentsHash 무효화, SUMMARY_MAX_IMAGES 5·300자·highlights 5×80자 JSON schema 강제, thinking_level low, Api-Revision 2026-05-20 고정.
- 벤치마크 대조: Me-in-U 원문 폴백(서비스 연속성) vs 현재 보류(품질). 너공마 AI 응답 25.2초 공개=사용자 체감 지표 관리 사례. 재시도 지연 합계 최악: 모델 4×4회×10s+60s timeout×… README 주석 "Gemini 모델 4개×4회×60초 등 20분 안쪽" (scheduled-sync.yml 주석) → job timeout 45분 상한 대비 여유.
- gap: highlights UI 미사용(03c A), 요약 실패 시 fallback 문구 "새로운 썬데이 메이플 이벤트가 도착했어요!"(README) 존재하나 Gemini 설정 시 보류=알림 지연 트리거.

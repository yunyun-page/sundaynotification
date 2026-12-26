# Phase 3 보충 — 실패·정체 사례 심층 해부 보조조사 검증분 (`03e-failures-supplement.md`, 색인: `03-deep-dive-analysis.md`)

보조조사 subagent 결과(1차 출처 URL 포함) 중 에이전트가 직접 재검증한 항목만 기록. 검증 방식: Cloudflare docs·react.dev 직접 fetch 완료(본문 인용 일치 확인). 미검증 URL은 `미확인` 유지.

---

## 13. Workers Free CPU 10ms vs SSR 10~20ms — Error 1102 직격 (직접 검증 developers.cloudflare.com/workers/platform/limits/)

- 수치(직접 인용): Workers Free **CPU 10ms/HTTP request·10ms/Cron Trigger**, Paid 5min(기본 30s)·Cron 1시간 이상 15min. Free 일 요청 **100,000/day 초과 시 Error 1027**(fail open=Worker 우회/fail closed=1027 에러 페이지, route 설정). Subrequests **Free 50/request**(Paid 10,000). Memory 128MB/isolate. Cron Trigger wall time **15분**. Cron Triggers 계정당 Free **5개**. Worker startup **1초**(초과 시 error 10021 `Script startup exceeded CPU time limit`). Versions retention 30일+최근 100 버전(README 롤백 "최근 100개 버전" 일치).
- 결정적 문장(직접 인용): "The average Worker uses approximately 2.2 ms per request. **Heavier workloads that handle authentication, server-side rendering, or parse large payloads typically use 10-20 ms.**" — 현재 서비스는 SSR(renderToString)+공지 HTML 파싱+OG 재작성(HTMLRewriter) = docs가 Free 기본 10ms 초과 가능성을 명시한 부류. 초과 시 **Error 1102 `Worker exceeded resource limits`**(outcome exceededCpu/exceededMemory). Isolate built-in flexibility 언급("infrequently runs over") 있으나 일관적 초과 시 termination.
- 프로젝트 영향: 홈/상세 SSR 매 요청 CPU 합계(셸 재사용+renderToString+replace 체인+HTMLRewriter) 실측 필요(미확인) — Track C 신규 항목 C6.
- 또한 Free 동시 outbound connections **6/request** 초기 헤더 대기 — push dispatch batch 20 Promise.all fetch 20 동시=6 초과 시 queue(문서: 7번째 시도 시 대기) — 발송 지연 구조 원인 후보(직접 문서 인용). Paid 6 동일.

## 14. React hydration mismatch — 핸들러 오부착·속성 미패치 (직접 검증 react.dev hydrateRoot)

- 직접 인용: "hydrateRoot() expects the rendered content to be identical... treat mismatches as bugs and fix them"; "There are no guarantees that attribute differences will be patched up in case of mismatches"; Pitfall: "In the best case, they'll lead to a slowdown; **in the worst case, event handlers can get attached to the wrong elements**." 주요 원인: root 내 whitespace·`typeof window !== 'undefined'` 분기·`window.matchMedia` 등 브라우저 전용 API·**서버/클라이언트 다른 데이터**. suppressHydrationWarning 1단계 escape hatch(React는 mismatched text content 패치 안 함). two-pass(isClient Effect)는 렌더 2회=느림.
- 프로젝트 대조: 현재 배지 기준시각을 props renderedAt로 내려 SSR/클라이언트 동일 입력 보장(EventCard.tsx 90·App.tsx 183-186)=React 공식 원칙 준수 설계(우위). 잔여 리스크: `useSiteUpdate` document.querySelector 서버 미존재 분기(의존성), `window.matchMedia('(display-mode: standalone)')` 브라우저 전용 API(usePushNotification.ts 22) — hydration 첫 렌더 분기 발생 가능=미확인(dev 경고 미확보). Next.js 실사례 이슈(useId 53110·dynamic 64741·link 56022·hash 20624)는 subagent 확인=URL만 기록(본문 미열람=미확인).

## 15. GitHub Actions schedule 60일 비활성화 실발생 사례·fork repo 기본 비활성화 (subagent 검증 URL)

- docs 배너: "This scheduled workflow is disabled because there hasn't been activity in this repository for at least 60 days."(docs.github.com disabling-and-enabling-a-workflow Warning·lastping.dev 모니터 페이지). fork된 공개 repo는 기본 schedule 비활성화 상태로 시작(subagent).
- 실발생 스레드: Community Discussion #214588(2026-12-02): schedule 미작동+dispatch 동작→60일 배너 원인·workflow 파일 사소 커밋 후 **15~30분 대기**로 재등록. #208110(2026-09-17): 비활성화 후 새로 추가한 scheduled workflow도 run count 0. #179495: high load 시 최대 15분 지연 인용(스니펫 기반=일부 미확인).
- tellmewhendown.com 분석: 활동=커밋/push이지 **워크플로 자신의 scheduled run은 clock을 리셋하지 않음**("the more reliably your cron does its one job and nothing else, the more certainly it gets disabled at the 60-day mark") — 프로젝트 A6(주간 커밋)의 근거 강화. 비활성화는 붉은 실패 run 없이 무음(dev.to kalemi).
- 대응 사례: bergesenlabs/vivere-ping-action README("A repository that exists only to run a nightly job switches itself off unless somebody commits to it."→heartbeat ping 필요).

## 16. 푸시 피로·opt-out 재앙 사례 (subagent 검증 URL·수치)

- Airpush(2011 HN id=2493047): 알림바 광고 push에 발신자 미표기→"1 star reviews and complaints on APN Droid"·원인 앱 uninstall 유도 영업 채팅록 공개=백래시 사례.
- CleverTap(2025-01-31) uninstall 집계: 다운로드 앱 **절반 이상 30일 내 uninstall**(AppsFlyer benchmark 링크)·**21% 첫 사용 후 이탈**(Localytics)·원인 top에 "Excessive notifications and ads: Bombarding users with irrelevant or frequent push notifications can irritate them and lead to app uninstalls" 명시.
- LA County DHS(2024-02-06 발생·6/21 공개): MFA **push notification spamming(push fatigue) 우회로 47,000명** 영향(이름·생일·SSN·건보 등 노출, 1년 무료 identity monitoring) — incident notice PDF file.lacounty.gov/SDSInter/dhs/1162902_June202024-SubstituteNotice-English.pdf·카운티 공지 lacounty.gov/2024/06/21/...·SecurityWeek 기사.
- Uber 2022 MFA fatigue 침해 세부 수치=미확인(fetch 실패).

## 17. 제3자 API 의존 alert bot 대량 사망 — Twitter botpocalypse (subagent 검증 URL)

- 2023-02-09 무료 API 차단→유료 전환: Cheap Bots Done Quick 운영 bot 계정 **약 54,000개** 정지 위기(운영자 Patreon 월 $270)·premium **월 $99부터**·SauceBot "하루 수천 API 요청... monthly thousands of dollars는 못 냄" 종료 선언·Earthquake Robot(지진 alert feed)·Alt Text Reader(접근성) 등 alert bot go dark(The Verge 2023-02-02·2023-04-06 botpocalypse begins).
- 프로젝트 직결: 넥슨 Open API 무료 정책 변경 시 동일 사망 경로(nexon.ts API_BASE) — 완화: 웹 폴백(resolveWebNoticePreference) 존재하나 Open API 키 자체 차단 시 수집 불가.

## 18. Workers 과금·cron 한계 실사례 — 3mins.news circuit breaker (subagent 검증 URL)

- Show HN id=47322794(2026-03-10): Workers Paid 월 1,000만 requests·KV writes 100만 한도, 초과 시 **KV writes $5/M 과금**; retry loop 버그 1개로 과금 폭탄 경험; 10+ cron trigger가 수분마다 RSS·클러스터링·LLM·email 전송; 사용량 circuit breaker(80% 경고/90% trip·hysteresis 85%·cron trigger는 막을 수 없어 첫 줄 bail) 자체 구축, KV reads spike 82% 적발. 상세 yingjiezhao.com/en/articles/Usage-Circuit-Breaker-for-Cloudflare-Workers.
- 프로젝트: 현재 Free 플랜+러너 cron(GitHub)이라 Workers cron 과금 경로 없음(AGENTS.md Workers Cron 사용 금지=부합)이나 Paid 전환 시 동일 과금 리스크(Track C1 R2/D1 전환 시 읽기 비용).

## 19. Cloudflare 인프라 사고·CSP 주입 (subagent 검증 URL+직접 docs)

- 2019-07-02 WAF regex PoP CPU 100%→전 도메인 502·최악 트래픽 82% drop·약 30분(13:42~14:09 UTC) rollback 복구, 해당 rule 목적="공격에 쓰이는 inline JavaScript 차단"(blog.cloudflare.com/cloudflare-outage/).
- 2026-12 incidents: 12-24 Workers static assets 배포 오류(02:15~02:36 UTC)·12-23 Durable Objects WNA 에러·12-04 Workers for Platforms deploy errors(cloudflarestatus.com incidents hv3mif375if3·h3h17rt2ph5g·8xps7rlanp4j).
- CSP 요구사항 표(docs fundamentals policies-compliances content-security-policies): Rocket Loader→script-src ajax.cloudflare.com·Scrape Shield→unsafe-inline·Web Analytics→static.cloudflareinsights.com+connect-src cloudflareinsights.com·"Cloudflare does modify CSP headers from origin... except Zaraz" — 엄격 CSP(script-src 'self') 환경에서 Cloudflare 기능 주입 차단=기능 깨짐 공식 메커니즘(프로젝트 README 운영 노트의 콘솔 오류 원리와 동일).
- Rocket Loader 한계(docs speed/optimization/content/rocket-loader/): JS/jQuery 이슈 시 disable and retest 권장·CSP 있으면 헤더 업데이트 필요·Email Obfuscation non-standard tag로 strict HTML validation 실패.

## 20. MapleStory 공지 crawler 방치 사례 (subagent GitHub 확인)

- akwkek11/MapleNoticeCrawler created 2021-05-14, last push 2022-06-21 사실상 방치(종료 사유 README 없음=미확인). Japanese Maple 이벤트 LINE bot aimyapp/mapleEventNotice 2026-11-28까지 push=활성(대조).
- 프로젝트: 공지 크롤러 단독 repo의 수명 한계 사례군.

## 미확인 유지 목록 (보조조사 실패·스니펫 기반)

Reddit API/Pushshift bot 사망 기사 URL, Pokémon GO 스캐너 C&D 기사, Uber 2022 세부, PortSwigger 본문, Discussion #179495 본문, Next.js 이슈 본문(번호만), 한국 메이플 알림 서비스 공식 종료 사유, KV 한계 공개 포스트모템(Cloudflare 커뮤니티 search 403).

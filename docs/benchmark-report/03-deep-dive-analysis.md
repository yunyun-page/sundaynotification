# Phase 3 — 현재 프로젝트 vs 외부 레퍼런스 6대 축 심층 해부 (색인)

본 파일은 `docs/benchmark-report/03a-direct-competitors.md`, `03b-oss.md`, `03c-adjacent.md`, `03d-failures.md` 4개 심층 해부 파일의 색인이다. 분량이 커 대상별로 분할 저장했으며 각 파일에서 아래 6개 축을 현재 프로젝트와 1:1 대조한다.

**6대 축**: (1) 기능 완성도 및 엣지 케이스 (2) UX/UI 및 인터랙션 디자인 (3) 아키텍처 및 코드베이스 설계 (4) 성능 및 최적화 (5) 안정성·보안·운영성·라이선스 (6) 실제 사용자 피드백 및 이탈 트리거

## 파일 분할 맵

| 파일 | 대상 | 비고 |
|---|---|---|
| `03a-direct-competitors.md` | 메할일·로아지지·메이플북·엔버봇·봇이담·예티봇·너공마·maplessunday·Maple Scanner·메이플로드·MapleIsland·masonym·로아담·던파인포·던파ON + 아카이브/예측 경쟁 종합 격차표 | 직접 경쟁 15종 |
| `03b-oss.md` | web-push-libs/web-push·Chal-Ga-Bot·Me-in-U/DiscordBot·DIM·Maple_DIscordBot·**bat1120/maple-sunday-bot(최유사 추가)** | 오픈소스 6종 |
| `03c-adjacent.md` | TodayInDestiny·web.dev Push Overview·MDN Notification·Cloudflare KV Limits·GitHub schedule docs·SSR/CSP 주입·Gemini 파이프라인 | 인접 베스트 프랙티스 |
| `03d-failures.md` | 정체·실패 사례 12종 | 실패·정체 |
| `03e-failures-supplement.md` | 보조조사 검증분: Workers CPU 10ms/SSR·hydration·schedule 60일 실발생·push fatigue·botpocalypse·3mins.news·CSP 주입·crawler 방치 | 실패·정체 보충(직접 재검증 완료) |
| `03f-oss-supplement.md` | OSS 보조조사 검증분: block65/webcrypto-web-push 소스·bat1120 상세·th0079 KST·maple-mate 폴링 문서·Soyabot 스크래핑·changedetection.io·autopush-rs 등 버킷별 repo | OSS 보충(API 실측·web-push MPL-2.0 직접 확인) |

## 핵심 10 대상별 6축 요약 (상세는 각 파일)

1. **메할일** — 알림 다단계(7/3/1일·6/3/1h)+채널 2종+커스텀: 현재 대비 알림 축 최강 격차(03a-A)
2. **로아지지** — 구독 저장 최소화+필터+iOS 설치 안내+테스트 알림: 푸시 운영 정책(03a-B)
3. **메이플북** — 금요일 10시 썬데이 전용 푸시+딥링크 클릭 시 바로 확인: 타이밍·딥링크(03a-C)
4. **엔버봇** — 채널 구독 명령어 UX+병렬 알리미: 채널 확장(03a-D)
5. **Maple Scanner /week** — 예측+적중 공개+시간별 재조회+D-Day/초기화표 IA(03a-E)
6. **maplessunday.com** — 9년치 달력·예측·적중 아카이브 IA(03a-E)
7. **Me-in-U/DiscordBot** — 구독 의미론(baseline→delta)·edit-in-place·AI 폴백·복구·오류 이력: 아키텍처 1순위(03b-C)
8. **Chal-Ga-Bot** — GH Actions 러너+상태파일+webhook 시크릿: 러너 패턴(03b-B)
9. **web-push-libs/web-push** — 표준 API·topic 32자·TTL 기본 4주·urgency·Safari localhost 403: 푸시 계층 표준(03b-A)
10. **TodayInDestiny** — 구조화 카드 IA·funding 모델(03c-A)

## 축 6 (실제 사용자 피드백) 커버리지 한계 명시

- Phase 3 축 6 요건(GitHub Issues·리뷰·커뮤니티 칭찬 Top 5·최악 불만 Top 5·대안 갈아타기 계기)은 경쟁 서비스 대부분이 리뷰 수집 불가(비공개 운영·웹 서비스)로 **직접 확보 실패**: App Store 메이플북 4.9/367점(직접)·로아담 리뷰 부족(직접 확인 "충분한 리뷰 또는 평가를 받지 않았습니다") 외 경쟁 불만 Top 5는 `미확인` 처리(추측 금지). web-push-libs issues 36 open(직접 확인 숫자) 존재하나 개별 불만 수집 생략=미확인.
- 대안 갈아타기 계기: Phase 2 gap 노트(썬데이 전용 Web Push 경쟁 부재→현재가 유일 Web Push 구현)와 엔버봇 기능 제한 문구(일부 명령어 특정 서버 참여 필요=마찰)만 근거로 기록.

## 자동 결정 내역 (Phase 3)

- 핵심 10의 6축 해부 범위: 직접 검증 완료 페이지/README 기준으로 제한(추측 금지), 미확인 항목 각 파일에 `미확인` 표기 완료.
- 분할 저장 결정: 4개 대상군 파일+색인으로 분할(토큰 한계 대응).
- 보조조사 subagent 실패/정체(retry3)·OSS(retry2) 완료→직접 재검증 후 `03e-failures-supplement.md`·`03f-oss-supplement.md` 분할 기록(색인 링크 추가). web-push 라이선스 MPL-2.0 직접 확인(기존 MIT 표기 정정). OSS 발굴 보완 직접 검증(`02` items 6-11·`03b` E/F)과 병합.

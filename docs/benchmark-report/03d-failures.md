# Phase 3 — 심층 해부 4: 실패·정체 사례와 교훈 (`03d-failures.md`)

---

## 1. 봇이담. 썬데이 알림 실험중 미완료+repo 정체 (직접 검증 github.com/dudqls5271/Maple_DIscordBot)
- 메커니즘: Java JDA 4.4.0+MySQL 8.0.29, EC2+RDS JAR 배포(서버 비용 발생 구조). README "실험중" 항목: 썬데이 메이플 알림(금요일마다 봇-공지 채널), 이벤트 1일 알림 — 2022-07-28 마지막 업데이트(11 commits). 크롤링 upstream meso.kr 차단→wachan.me API 전환 후 정체.
- 교훈: (1) upstream DOM/API 변경 대응 안 하면 기능 사망(현재 extractWebNoticeContents 'new_board_con'/'qs_text' div 클래스 의존 동일 리스크), (2) 실험중 기능 공개=사용자 기대만 생성, (3) EC2/RDS 상시 비용=개인 서비스 유지보수 한계(현재 Cloudflare Free+KV Free 구조가 우위).

## 2. (구) 던파 소식통 com.jsyu.dnfnotification 방치 (SubA 검증 androidblip)
- 50,000+ 다운로드 비공식 DnF 공지 앱, 마지막 업데이트 2017-04-30. 원인 미확인(API 정책·유지보수). 교훈: 공지 앱 단독 서비스 수명 제한 사례.

## 3. masonym.dev Sunny Sunday "Data is manually updated" 수동 유지 (SubA)
- 기록 2024-12-29~2026-12-27 유지 중이나 수동 업데이트 명시=자동화 부재. 확장 시 정체 리스크. 현재는 전자동(GitHub Actions) 우위.

## 4. sundaymaple.netlify.app 정체 (SubA inven 소개글 2024-12-29)
- "접기 전까지 매주 업데이트" 작성자 멘트 이후 갱신 미확인, 2023 데이터 기반 정적 페이지. 교훈: 1인 주간 수동 업데이트 서비스 지속 불가 사례.

## 5. Chal-Ga-Bot 공개 버그 미수정 (직접 검증 README)
- "현재 확인된 버그: 썬메공지 삭제 시에도 공지를 보낼 수 있음" — 삭제 이벤트 미감지. 현재 noticeChanges 필드 비교는 삭제 감지 없음(archive delete only by age) 동일 설계 공백=벤치마크 반영.

## 6. Cloudflare 주입 스크립트 vs CSP 콘솔 오류 (프로젝트 README 운영 노트+Cloudflare docs)
- Bot Fight Mode JavaScript Detections 인라인 로더(/cdn-cgi/challenge-platform/...) 요청마다 내용 달라 hash 허용 불가; Web Analytics beacon.min.js static.cloudflareinsights.com. CSP script-src 'self' 차단→페이지 열 때마다 콘솔 오류(사용자 체감은 없으나 개발자 콘솔 노이즈·기능 오작동 오해 소지). no-transform 대안=압축 꺼짐 5~7배 전송량(4.7→24.8KB) 기각.
- 교훈: 에지 주입 스크립트와 CSP 공존 설계=대시보드 설정 off가 유일 해결(현재 권장 조치 상태=미확인).

## 7. GitHub Actions 공용 repo 스케줄 60일 자동 비활성화 (직접 검증 docs.github.com schedule)
- 메커니즘: public repo 60일 무활동→scheduled workflows 자동 비활성화, cron 변경 커밋(write 권한 user)으로 재활성화+해당 user가 actor. 현재 저장소 활동(커밋) 없으면 주기 동기화 사망=정체 사례의 인프라 원인. 완화: 주간 커밋(예: report/문서 갱신) 또는 workflow_dispatch 수동 발동 체계 필요.

## 8. KV Free 1,000 writes/day·same key 1/sec 한도 (직접 검증 Cloudflare docs)
- 현재 구독 카운터 best-effort는 same-key 1/sec 인지 대응이지만 Free 일일 쓰기 1,000회 소진 시 구독 등록 실패(subscription_limit_reached와 다른 503? saveSubscription kv.put throw→catch 없음=미확인 예외 경로). 러너 bulk put 일일 건수=아카이브 키 수에 비례해 1,000 초과 가능(Free). Paid 전환 시 해소(비용 발생).

## 9. 푸시 피로·over-push (web.dev 경고+MDN gesture 원칙+로아지지 '모든 알림 끄기')
- web.dev: "If you try to use push notifications for content that your users don't find timely, relevant, and precise, you'll probably end up annoying your users and reducing overall engagement"(직접). MDN: Firefox 72+ 비제스처 requestPermission 차단+iframe 권한 요청 차단 진행. 현재: renotify true+tag 교체 구조=같은 공지 중복 도착 시 재알림 피로 리스크; 알림 주 1회+수정 1회로 억제 중(빈도 낮아 리스크 낮음=미확인 사용자 반응 없음).

## 10. 푸시 서비스 만료·재전달 실패 (web-push README Safari localhost 403 BadJwtToken 사례)
- VAPID subject localhost URI→Safari endpoint 403 거부(문서화된 실패). 현재 mailto:admin@yunyun.page 유효(미발생). 교훈: VAPID subject 유효성 유지=운영 체크리스트 항목(/api/health에 subject 검증 없음=미확인).

## 11. 제3자 크롤링 upstream 차단 (봇이담 meso.kr 사례+현재 넥슨 웹 의존)
- resolveWebNoticePreference는 API 본문과 웹 본문 비교+수정 시각 기준 정본 판정(nexon.ts 398-448)으로 upstream DOM 의존 최소화 시도 중이나 extractWebNoticeContents 실패 시 API 폴백(DETAIL_FALLBACK) 존재=부분 방어. 완전 차단(403/bot 감지) 시 아카이브 갱신 실패=정체 전이(미확인 사례 없음).

## 12. 2022년 구형 앱 정체 (던파 소식통) 외 크로스체크 미확인 사례
- HN/Reddit push fatigue 수치 사례: websearch rate limit(429)로 미확보 → `미확인` 표기. 보조조사 결과 도착 시 `04-failures-supplement.md` 분할 기록.

@AGENTS.md

# CLAUDE.md — 세무인 (구 TaxHub)

## 프로젝트
- 세무인: 세무사·세무사무소 직원·경리 직원 커뮤니티 사이트. Next.js, Vercel 배포(bethestar.vercel.app).
- 구 명칭 택스허브/TaxHub는 상표 문제로 쓰지 않는다. 새 코드·문구·메타데이터는 "세무인"으로 쓴다.
- 도메인: www.semuin.co.kr. 절대 URL·canonical·OG 태그에 taxhub.kr을 넣지 않는다.
- 출시 순서: 블로그 → 양도세 계산기+랜딩 → 법령검색 → 커뮤니티 → 구인구직 → 광고.

## 현황 (2026-12-06, 바뀌면 이 절만 고친다)
- 사이트 최신 브랜치: `claude/rename-semuin` (`ccr-6b7f10ec-ye155g` + 이름 변경 커밋 1개). 둘 다 main 미머지.
- semuin.co.kr은 구입 완료, Vercel 연결·DNS 설정 전이다.
- TaxDesk(세무사무소 내부 운영 플랫폼)는 `claude/korean-tax-office-platform-kyywry`에 있고 main과 공통 이력이 없다. 사이트 브랜치와 섞지 않는다.

## 실행
- 사용자 PC는 Windows, 경로 `C:\dev\bethestar`. PowerShell에서는 `npm` 대신 `npm.cmd`를 쓴다.
- 변경 후 `npm ci`, `npx tsc --noEmit`, `npm run lint`, `npm run build`가 통과해야 한다. 법령 표시를 건드렸으면 `npm run boxes:check`·`npm run diff:check`도 돌린다.

## 화면 재발 오류 점검표 (처음 만들 때부터 반영)
같은 깨짐을 여러 번 고쳤다. 화면을 새로 만들거나 고칠 때 처음부터 지키고, 보고에 점검 결과 숫자를 넣는다. 점검 순서는 `semuin-screen-check` 스킬을 따르고, PR 전에 반드시 이 스킬로 점검한다.
1. 법령·행정규칙·부칙 원문을 화면에 찍을 때는 `LawLineText`(`splitBoxTables`·`figs`)를 거친다. 원문 글자를 그대로 찍지 않는다. 선 문자 표·칸 맞춤 공백·산식 이미지가 깨진다. (#33·#34·#193)
2. 두 판 비교(연혁·개정)는 `diffLawLines` + `DiffLines`를 쓴다. 표·계산식·산식 이미지를 글자 단위로 비교하지 않고, 바뀌었으면 개정 전·후를 통째로 보인다. (`npm run diff:check`)
3. 폰 360px·PC 1024px에서 가로 넘침·두 줄 깨짐·좌우 흔들림이 없다. (24e2afd·#88·#161)
4. API 실패·인증 오류를 "0건"으로 보이지 않는다. (#171)
5. dev 콘솔에 React key 중복 경고가 없다.
6. 기존 기능·보이던 정보·들어오고 나가는 링크·기준일 같은 선택값이 그대로다.
7. 검증은 모의 데이터가 아니라 실제 자료 전수 점검(`npm run boxes:check`·`diff:check`·`formulas:check`, 새 화면이면 그 화면 점검 추가)으로 하고 숫자를 보고한다. 사용자에게 오류를 찾아 달라고 하지 않는다.
8. 새 유형의 화면 오류를 고치면 이 표에 한 줄 더한다.
9. 인쇄·PDF가 있는 화면은 실제 A4 PDF로 확인한다: 가로 스크롤 표 오른쪽 칸 잘림, 긴 표가 통째로 밀려 생기는 빈 쪽, tfoot 합계 쪽마다 반복, 끝 빈 쪽, 입력칸 인쇄가 없어야 한다. (#211)
10. 원문을 읽은 결과(파싱 결과)를 캐시·저장소에 두는 코드는 읽는 규칙을 고칠 때 캐시 키 버전을 함께 올린다. 안 올리면 켜 둔 서버·저장소가 고치기 전 화면을 계속 낸다. 행정규칙처럼 항·호·목이 한 줄로 붙어 오는 원문은 나눈 줄을 합쳐 원문 글자와 같은지 센다. (`npm run accounting:check`)

## 비밀 값
- `.env.local` 키: `DATA_GO_KR_API_KEY`, `BIZINFO_API_KEY`, `LAW_GO_KR_OC`. 절대 커밋하지 않는다. 코드·로그·PR에도 값을 적지 않는다.
- 기업마당(BIZINFO) API는 해외 클라우드에서 막힌다. 클라우드에서 실패하면 사용자 PC에서 확인을 요청한다.

## 법령 데이터
- 법령 본문은 국가법령정보센터 API(`src/lib/lawGoKr.ts`)에서 가져온다. 조문을 하드코딩하거나 기억으로 쓰지 않는다.
- 기본통칙·집행기준은 법령 API에 없다. 국세청 국세법령정보시스템에서 받는다: `npm run nts:fetch`(통칙·집행기준 PDF·지방세 운영예규, law.go.kr·nts.go.kr이 열리는 사용자 PC에서) → `npm run nts:pdf`(집행기준 PDF → `data/nts/exe/*.pages.json.gz`) → `node scripts/build-nts-rules.mjs --report` → `src/data/tax-rules`(통칙·운영예규), `src/data/exec-standards`(집행기준). 옛 `scripts/build-tax-rules.mjs`(PDF 통칙)는 더 쓰지 않는다.
- 사이트에 들어가는 세법 문구·계산 로직에는 근거 조문(법·시행령·시행규칙)을 주석이나 화면에 남긴다. 조문은 korean-law 도구로 현행본을 확인한 뒤 쓴다.
- 세액 계산기는 [가정 → 과세표준 산식 → 세율 → 결과]를 테스트 케이스로 검증한다.
- 확실하지 않은 세법 내용은 코드에 넣기 전에 묻는다.

## 작업 방식
- 보고는 결론 먼저: 무엇을 바꿨는지 → 검증 결과 → 남은 리스크 → 확인 필요 사항.
- 사실만 쓴다. 추측으로 설계·문구를 정해야 하면 먼저 묻는다.
- 사용자가 만든 문서·데이터 원본은 고치지 않고 새 버전 파일을 만든다.
- 커밋·푸시·PR·머지·Vercel 도메인 변경은 사용자가 요청하거나 승인한 때만 한다. 기본 브랜치에 직접 푸시하지 않는다.
- 외부 정보는 API·커넥터를 먼저 쓰고, 웹이 막히면 어사이드(Aside) 브라우저 사용 여부를 먼저 묻는다.
- 레포가 public이다. 고객명·내부 판단·수수료 같은 내부 사항을 코드·주석·문서에 넣지 않는다.

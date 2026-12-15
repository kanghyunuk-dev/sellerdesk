# 프로젝트: SellerDesk

아마존·쿠팡 셀러를 위한 사내 운영 대시보드와 주간 리포트 자동화 도구. 판매·광고·정산·재고·발주 CSV를 올리면 SKU별 마진, 광고 효율, 재고·발주 상태를 보여 주고 주간 리포트를 만든다. 서버 DB 없이 브라우저에서만 데이터를 처리하는 MVP다.

## 기술 스택
- Next.js 16 (App Router), TypeScript strict mode, Tailwind CSS
- papaparse(CSV), idb-keyval(브라우저 저장), Recharts(차트), exceljs(엑셀), zod(AI 라우트 입력 검증)
- @google/genai + server-only (AI 코멘트, 서버에서만)
- Vitest + Testing Library + jsdom
- 배포: Vercel

## 작업 분담
- 앱 구현(`phases/` step 실행)은 Codex가 `scripts/execute.py`로 한다. 문서, step 설계, 리뷰, PR, develop 머지는 Claude Code가 한다
- step을 실행하는 세션은 step 파일의 작업과 커밋까지만 한다. push, PR, 머지는 하지 않는다 (push는 execute.py, PR과 머지는 Claude Code가 한다)
- step을 실행하는 세션은 이미 만든 커밋을 고치지 않는다 (`git commit --amend`, `git rebase` 금지). 고칠 것이 있으면 새 커밋을 만든다. 이유: 이미 push된 브랜치에서 다시 실행하면 execute.py의 push가 거부된다
- step에 없는 도구나 런타임을 내려받거나 설치하지 않는다. 환경 문제로 AC를 실행할 수 없으면 우회하지 말고 `blocked`로 기록한다

## 아키텍처 규칙
- CRITICAL: 계산은 `src/lib/`의 순수 함수로만 한다. 0으로 나누면 `null`을 돌려주고, 화면에는 "—"로 표시한다
- CRITICAL: `src/lib/**`에서는 react와 next를 import하지 않는다 (ESLint로 강제)
- CRITICAL: 외부 AI 호출은 `src/app/api/`와 `src/services/`에서만 한다. `src/services/`의 파일은 `import 'server-only'`로 시작한다. API 키에 `NEXT_PUBLIC_`를 붙이지 않고, `.env*` 파일은 커밋하지 않는다(`.env.example`만 빈 값으로 커밋). 환경변수는 요청 시점에 읽어서, 키가 없어도 build와 test가 통과해야 한다
- CRITICAL: AI에는 집계 수치와 SKU 코드만 보낸다. 화면의 수치는 AI 응답이 아니라 `lib`의 계산 결과에서 가져온다
- CRITICAL: 금액 필드에는 통화 접미사(`_usd`, `_krw`)를 붙이고, KRW 환산은 `toKrw`로만 한다. 날짜는 `YYYY-MM-DD` 문자열이고 `src/lib/metrics/period.ts`의 헬퍼로만 계산한다 (`new Date('YYYY-MM-DD')` 금지)
- CRITICAL: SKU처럼 사용자 값을 키로 쓰는 집계에는 `Map`을 쓴다. 사용자 값과 AI 출력은 텍스트로만 렌더링한다 (`dangerouslySetInnerHTML` 금지)
- CRITICAL: `src/lib/import/`의 함수는 예외를 던지지 않는다. 오류는 결과 객체에 담아 돌려준다
- 폴더 구조와 모듈 경계는 `docs/ARCHITECTURE.md`, 화면과 플로우는 `docs/PRD.md`, 양식과 계산은 `docs/DATA_SPEC.md`, 스타일은 `docs/DESIGN.md`, 사용 흐름·단계 전환·문구는 `docs/UX_GUIDE.md`를 따르고, 브라우저 확인은 `docs/BROWSER_TESTING.md`의 시나리오로 한다
- 실제 회사·브랜드·상품명과 로고·사진을 쓰지 않는다. 샘플은 가상 브랜드 데이터다
- 문서에 없는 기능, 폴더, 추상화를 더하지 않는다. 폴더 안의 파일과 내부 함수는 step 지시와 테스트에 맞춰 정한다

## 개발 프로세스
- CRITICAL: 새 기능 구현 시 반드시 테스트를 먼저 작성하고, 테스트가 통과하는 구현을 작성할 것 (TDD)
  - `scripts/hooks/tdd-guard.sh`가 테스트 파일(같은 폴더의 `<이름>.test.ts(x)`) 없이 `.ts`·`.tsx`를 쓰는 것을 막는다 (Codex는 `.codex/hooks.json`, Claude Code는 `.claude/settings.json`으로 연결). 예외: `types/`, 설정 파일, Next.js의 `page`·`layout`·`error`·`loading`·`not-found`
  - 컴포넌트와 Provider도 렌더링 테스트를 먼저 쓴다. 컴포넌트 테스트 파일 맨 위에 `// @vitest-environment jsdom`을 적는다
- 커밋 메시지는 conventional commits 형식을 따를 것 (feat:, fix:, docs:, refactor:)

## Git 규칙
- CRITICAL: 커밋 메시지, PR 제목·본문, 이슈는 모두 한국어로 작성할 것. conventional commits 접두사(feat:, fix: 등)와 코드 식별자는 영어 그대로 둔다 (예: `feat: 로그인 폼 유효성 검사 추가`)
- 브랜치: main(릴리스, v0.0 = 하네스 기초 뼈대) ← develop(개발 통합) ← feat-<작업명>(기능 작업)
- main과 develop에는 직접 커밋하거나 push하지 않는다. develop에서 feat-<작업명> 브랜치를 만들어 작업하고, develop으로 PR을 연다
- develop으로 가는 PR은 CI(`.github/workflows/ci.yml`)를 통과해야 머지한다
- phase마다 feat-<작업명> 브랜치 하나, PR 하나만 쓴다. 그 phase의 문서 수정은 이 브랜치에 먼저 커밋하고, 같은 브랜치에서 scripts/execute.py를 실행한다 (develop에서 실행하면 execute.py가 브랜치를 만든다)

## 버전 규칙
- 버전 태그는 GitHub Actions(.github/workflows/version-tag.yml → scripts/version-tag.sh)가 자동으로 붙인다. 직접 붙이지 않는다
  - feat → develop 머지: 다음 버전의 개발 태그 vX.Y-dev.N (예: v0.1-dev.1, v0.1-dev.2)
  - develop → main 머지(릴리스): 다음 정식 버전 태그 vX.Y (예: v0.1). 이후 개발 태그는 그다음 버전으로 이어진다 (v0.2-dev.1)
- main에는 develop에서 온 릴리스 PR만 머지한다 (main에 머지될 때마다 릴리스 태그가 붙기 때문)
- 한 번 붙인 태그는 옮기지 않는다
- 메이저 버전(v1.0 등)은 자동으로 올라가지 않으므로, 필요하면 사용자와 상의해 직접 정한다

## 명령어
npm run dev      # 개발 서버
npm run build    # 프로덕션 빌드
npm run lint     # ESLint
npm run test     # 테스트
npx vitest run <테스트 파일>   # 테스트 파일 하나만
python scripts/execute.py <phase> --push   # phase의 step을 Codex로 실행 (Windows에서는 python3가 아니라 python)

# Step 0: project-setup

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/CLAUDE.md`
- `/docs/ARCHITECTURE.md`
- `/docs/ADR.md`
- `/.gitignore` (이미 `.env*`, `plan.md`, `coverage/`, `.vercel/` 등이 들어 있다)
- `/.claude/settings.json`, `/scripts/hooks/tdd-guard.sh` (이 세션에서 동작하는 훅)
- `/.github/workflows/version-tag.yml` (기존 워크플로 형식)

저장소에는 하네스 파일과 문서만 있고 앱 코드는 아직 없다.

## 작업

저장소 루트에 Next.js 16 + TypeScript strict + Tailwind v4 + Vitest + ESLint 프로젝트를 구성한다.

1. **패키지**: `package.json`(name `sellerdesk`, `private: true`)을 만들고 `npm install`로 최신 안정 버전을 설치한다. `package-lock.json`도 커밋 대상이다.
   - 런타임: `next`, `react`, `react-dom`
   - 개발: `typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `tailwindcss`, `@tailwindcss/postcss`, `eslint`, `eslint-config-next`, `vitest`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`
   - 그 밖의 런타임 패키지(papaparse 등)는 그것을 쓰는 step에서 설치한다.
2. **npm scripts**: `dev: next dev`, `build: next build`, `start: next start`, `lint: eslint .`, `test: vitest run`. Next.js 16에는 `next lint`가 없으므로 ESLint CLI를 쓴다.
3. **TypeScript**: `tsconfig.json` — `strict: true`, `paths: { "@/*": ["./src/*"] }`, Next.js 플러그인.
4. **Tailwind v4**: `postcss.config.mjs`(`@tailwindcss/postcss`), `src/app/globals.css`(`@import "tailwindcss";`, 페이지 배경 `bg-neutral-50` 정도의 최소 스타일).
5. **ESLint**: `eslint.config.mjs`(flat config)
   - `eslint-config-next`의 core-web-vitals·typescript 설정을 쓴다.
   - `src/lib/**/*.{ts,tsx}`에 `no-restricted-imports`: `react`, `react-dom`, `next`, `next/*`, `react/*` 금지. 메시지: "src/lib는 순수 TypeScript만 둔다 (CLAUDE.md)".
   - 무시: `.next/`, `node_modules/`, `phases/`, `scripts/`, `coverage/`, `next-env.d.ts`.
6. **Vitest**: `vitest.config.ts`
   - 기본 `environment: 'node'`, `include: ['src/**/*.test.{ts,tsx}']`, `@` → `src` 별칭, `@vitejs/plugin-react`.
   - `setupFiles: ['./vitest.setup.ts']` — `@testing-library/jest-dom/vitest`를 import하고 각 테스트 후 `cleanup()`.
   - 컴포넌트 테스트는 파일 맨 위 `// @vitest-environment jsdom` 주석으로 jsdom을 쓴다(lib 테스트는 node).
7. **앱 뼈대**
   - `src/app/layout.tsx`: `<html lang="ko">`, metadata title "SellerDesk · 셀러 운영 대시보드", `globals.css` import.
   - `src/app/page.tsx`: 제목 "SellerDesk"만 있는 임시 화면. 렌더링 테스트 `src/app/page.test.tsx`(jsdom)로 제목을 확인한다. (step 5에서 개요 화면으로 바뀐다)
   - `next.config.ts`: 기본값.
8. **CI**: `.github/workflows/ci.yml`
   - 이름 `CI`, `on: pull_request`(branches: develop, main), `permissions: contents: read`.
   - ubuntu-latest, `actions/checkout`(기존 워크플로와 같은 메이저 버전), `actions/setup-node`(Node LTS, npm 캐시), `npm ci` → `npm run lint` → `npm run test` → `npm run build`.
   - 환경변수나 시크릿을 넣지 않는다. 키 없이 build·test가 통과해야 한다.
9. **`.env.example`**: 첫 줄 주석 `# 실제 값은 .env.local에 넣는다. .env.local은 커밋하지 않는다`, 그 아래 `GEMINI_API_KEY=`, `GEMINI_MODEL=`(값은 비움).

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
echo "import { useState } from 'react'; export const x = useState;" | npx eslint --stdin --stdin-filename src/lib/check.ts | grep -q "no-restricted-imports" && echo "lib rule ok"
git check-ignore -q .env.local && git check-ignore -q plan.md && echo "gitignore ok"
```

## 검증 절차

1. 위 AC 커맨드를 실행한다. 마지막 두 줄은 각각 `lib rule ok`, `gitignore ok`를 출력해야 한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/app`, `@/` 별칭)
   - ADR 기술 스택을 벗어나지 않았는가? (ADR.md 의존성 목록 밖의 패키지가 없는가)
   - CLAUDE.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/0-mvp/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 (API 키, 외부 인증, 수동 설정 등) → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `create-next-app`을 실행하지 마라. 이유: 폴더가 비어 있지 않아 멈추거나 기존 `.gitignore` 등을 덮어쓸 수 있다. 필요한 파일을 직접 작성하라.
- `.gitignore`, `CLAUDE.md`, `docs/`, `scripts/`, `.claude/`, `.github/workflows/version-tag.yml`, `phases/`(이 step의 index.json 갱신은 예외)를 수정하지 마라. 이유: 하네스와 문서는 이 step의 범위가 아니다. 필요한 ignore 항목은 이미 있다.
- `.env`, `.env.local` 파일을 만들지 마라. 이유: execute.py가 `git add -A`로 커밋하므로 키가 공개 저장소에 올라갈 수 있다.
- `rm -rf`, `Remove-Item -Recurse`를 쓰지 마라. 이유: PreToolUse 훅이 막는다.
- 화면·도메인 코드와 README를 만들지 마라. 이유: 이후 step과 배포 단계의 범위다.
- 기존 테스트를 깨뜨리지 마라

# Step 0: project-setup

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md`
- `/docs/ADR.md` (ADR-001과 맨 아래 **의존성** 목록)
- `/docs/ARCHITECTURE.md` (디렉토리 구조, 패턴, 테스트)
- `/docs/DESIGN.md` (타이포그래피: Pretendard)
- `/.gitignore`
- `/.github/workflows/ci.yml` (CI는 `npm ci` → `npm run lint` → `npm run build` → `npm run test`를 실행한다)
- `/scripts/hooks/tdd-guard.sh` (테스트 파일 없이 `.ts`·`.tsx`를 쓰면 막힌다. 설정 파일, `types/`, Next.js의 `page`·`layout`·`error`는 예외)

저장소에는 아직 앱 코드가 없다. 이 step에서 Next.js 프로젝트의 뼈대를 만든다.

## 작업

### 1. 패키지

- `create-next-app` 같은 생성기를 쓰지 말고 파일을 직접 만든다.
- `package.json`: `"name": "sellerdesk"`, `"private": true`. scripts는 정확히 아래와 같다.
  ```json
  {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint .",
    "test": "vitest run"
  }
  ```
- `npm install`로 아래 패키지를 설치한다. ADR 의존성 목록과 같다.
  - dependencies: `next@16` `react@19` `react-dom@19` `papaparse` `idb-keyval` `recharts` `exceljs` `zod` `@google/genai` `server-only`
  - devDependencies: `typescript` `@types/node` `@types/react` `@types/react-dom` `@types/papaparse` `tailwindcss@4` `@tailwindcss/postcss@4` `eslint` `eslint-config-next@16` `vitest` `@vitejs/plugin-react` `jsdom` `@testing-library/react` `@testing-library/jest-dom` `@testing-library/user-event`
  - peer dependency 충돌이 나면 peer 범위를 만족하는 버전(예: `eslint-config-next@16`이 받는 `eslint` 메이저)을 골라 다시 설치한다. `@testing-library/react`의 peer인 `@testing-library/dom`은 npm이 자동으로 설치하게 둔다.
- `package-lock.json`을 커밋한다. CI가 `npm ci`를 쓴다.

### 2. 설정 파일

- `tsconfig.json`: Next.js 기본 형태. `"strict": true`, `"noEmit": true`, `"moduleResolution": "bundler"`, `"paths": { "@/*": ["./src/*"] }`, Next 플러그인. include는 `next-env.d.ts`, `**/*.ts`, `**/*.tsx`, `**/*.mts`, `.next/types/**/*.ts`.
- `next.config.ts`: 빈 설정 객체(`NextConfig` 타입).
- `postcss.config.mjs`: `@tailwindcss/postcss` 플러그인 하나.
- `eslint.config.mjs` (flat config):
  - `eslint-config-next/core-web-vitals`와 `eslint-config-next/typescript`를 펼쳐 넣는다.
  - 무시: `.next/**`, `out/**`, `coverage/**`, `node_modules/**`, `next-env.d.ts`.
  - `files: ['src/lib/**/*.{ts,tsx}']`에 `no-restricted-imports`를 `"error"`로 건다. paths `react`, `react-dom`, `next`와 patterns `react/*`, `react-dom/*`, `next/*`. 메시지: `src/lib에서는 react와 next를 import하지 않는다 (AGENTS.md)`.
- `vitest.config.mts`:
  - `@vitejs/plugin-react`
  - `resolve.alias`: `@` → `<저장소 루트>/src`
  - `test.environment: 'node'`. 컴포넌트 테스트는 파일 맨 위 `// @vitest-environment jsdom`으로 바꾼다.
  - `test.include: ['src/**/*.test.{ts,tsx}']`
  - `test.setupFiles: ['./vitest.setup.ts']`
- `vitest.setup.ts`: `@testing-library/jest-dom/vitest`를 불러온다. 컴포넌트 테스트끼리 렌더링 결과가 남지 않도록 테스트마다 Testing Library `cleanup`이 돌게 한다. 단, node 환경의 `lib` 테스트에서도 이 파일이 실행되므로 `document`가 없어도 오류가 나지 않아야 한다.

### 3. 앱 뼈대

- `src/app/globals.css`: `@import "tailwindcss";`. `body`의 글꼴은 `"Pretendard Variable", Pretendard, system-ui, sans-serif`.
- `src/app/layout.tsx` (서버 컴포넌트):
  - `<html lang="ko">`
  - `<head>`에 Pretendard dynamic subset CSS를 버전을 고정한 링크로 넣는다: `https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css`
  - `metadata.title`: `SellerDesk · 셀러 운영 대시보드`
  - `<body className="bg-neutral-50 text-neutral-900 antialiased">`
  - `DataProvider`는 다음 phase(2-overview)에서 감싼다. 지금은 넣지 않는다.
- `src/app/page.tsx`: 임시 페이지. `<main>` 안에 `SellerDesk` 제목 한 줄만 둔다. 2-overview에서 개요 화면으로 바뀐다.

### 4. lib 경계 규칙 테스트

`src/lib/boundary.test.ts` (node 환경). ESLint Node API(`import { ESLint } from 'eslint'`)의 `lintText(code, { filePath })`로 확인한다. 실제 파일은 만들지 않는다.

- `filePath: 'src/lib/__boundary__.ts'`, 코드 `import { useState } from 'react';` → `no-restricted-imports` 오류가 있다
- 같은 경로에서 `import Link from 'next/link';`, `import { createPortal } from 'react-dom';` → 각각 오류가 있다
- `filePath: 'src/components/__boundary__.tsx'`, 코드 `import { useState } from 'react';` → `no-restricted-imports` 오류가 없다
- ESLint 초기화가 느리면 이 테스트의 timeout을 늘린다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # boundary.test.ts 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/app`, `src/lib`만 생겼는가)
   - ADR 기술 스택과 의존성 목록을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
   - `git status`에 `node_modules/`, `.next/`가 나오지 않는가? (`.gitignore`에 있다)
3. 결과에 따라 `phases/0-setup/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (설치한 주요 버전, 설정 파일, 테스트 실행 방식을 담는다)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 (네트워크로 npm 설치 불가 등) → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `create-next-app` 같은 생성기를 쓰지 마라. 이유: 저장소에 이미 문서와 스크립트가 있고, 생성기는 문서에 없는 파일(README, `public/`의 svg, 예시 페이지)을 만든다.
- 위 목록에 없는 패키지를 설치하지 마라 (예: `clsx`, `date-fns`, `prettier`, `vite-tsconfig-paths`, shadcn). 이유: ADR 의존성 목록 밖이다.
- `--force`, `--legacy-peer-deps`를 쓰지 마라. 이유: CI의 `npm ci`가 같은 결과를 내야 한다.
- `src/lib/`에 `boundary.test.ts` 말고 다른 파일을 만들지 마라. 이유: 계산 코드는 다음 phase(1-metrics)에서 테스트와 함께 만든다.
- `public/` 폴더, README, `.env*` 파일을 만들지 마라. 이유: 이 step의 범위가 아니다. `.env.example`은 AI 코멘트(5순위) 때 만든다.
- `.gitignore`, `scripts/`, `.claude/`, `.codex/`, `.github/`, `AGENTS.md`, `CLAUDE.md`, `docs/`를 고치지 마라. 이유: 하네스와 문서는 이 step의 범위가 아니다.
- 기존 테스트를 깨뜨리지 마라

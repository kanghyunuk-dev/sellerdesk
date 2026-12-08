# Step 4: lint-boundary

ESLint의 lib 경계 빈틈을 막고, 설정 정리 2건을 한다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 설정을 파악하라:

- `/AGENTS.md`의 "아키텍처 규칙"(lib에서 react·next import 금지, `dangerouslySetInnerHTML` 금지, 외부 AI 호출은 `src/app/api/`와 `src/services/`에서만)
- `/docs/ARCHITECTURE.md`의 "디렉토리 구조"와 "패턴" 표
- `/eslint.config.mjs`
- `/src/lib/boundary.test.ts`
- `/package.json`, `/package-lock.json`의 맨 위 `packages[""]` 항목
- `/node_modules/jsdom/package.json`의 `engines`

## 작업

테스트를 먼저 쓰고, 실패를 확인한 뒤 설정을 고친다.

### 1. lib 경계 (`eslint.config.mjs`)

지금 규칙은 아래를 통과시킨다.

- `src/lib/**`의 `.js`·`.jsx`·`.mjs`·`.cjs` 파일(규칙의 `files`가 ts·tsx만 잡는다)
- 템플릿 리터럴 동적 import(`` import(`react`) ``)
- lib에서 `@/components/*`, `@/app/*`, `@/services/*` 또는 같은 곳을 가리키는 상대 경로(`../../components/Card`) import. 이 경로를 거치면 react·next와 서버 전용 코드가 lib에 들어온다.

바꿀 것:

- lib 규칙의 `files`를 `src/lib/**/*.{ts,tsx,js,jsx,mjs,cjs}`로 넓힌다.
- `no-restricted-imports`에 `@/components/*`, `@/app/*`, `@/services/*`와 그 상대 경로 import를 금지하는 패턴을 더한다. 메시지는 lib 경계를 설명하는 한국어 한 줄로 쓴다. lib 안끼리의 import(`@/lib/*`, `./x`, `../metrics/x`)와 `@/types`, 패키지(`exceljs` 등)는 계속 허용한다.
- lib에서 동적 import의 인자가 문자열 리터럴이 아니면(템플릿 리터럴 포함) 금지한다(`no-restricted-syntax`). `await import('exceljs')`처럼 리터럴인 것은 허용한다.
- `react/no-danger`를 `src/**` 전체에 `error`로 켠다(AGENTS.md: `dangerouslySetInnerHTML` 금지). 규칙이 지금 설정의 플러그인에 없으면 패키지를 더하지 말고 `blocked`로 기록한다.

### 2. 경계 테스트 (`src/lib/boundary.test.ts`)

규칙마다 `ruleId`까지 확인하는 테스트를 더한다(지금 테스트와 같은 모양).

- `src/lib/__boundary__.mjs`에서 `import React from 'react'` → `no-restricted-imports` error
- lib에서 `` await import(`react`) `` → `no-restricted-syntax` error
- lib에서 `import { Card } from '@/components/Card'`, `import { Card } from '../components/Card'`, `import Page from '@/app/page'`, `import { summarize } from '@/services/gemini'` → 각각 `no-restricted-imports` error
- lib에서 `import { toKrw } from '@/lib/metrics/fx'`, `import type { Dataset } from '@/types'`, `await import('exceljs')` → 경계 규칙 오류 없음
- `src/components/__boundary__.tsx`에서 `<div dangerouslySetInnerHTML={{ __html: x }} />` → `react/no-danger` error

### 3. 설정 정리

- `eslint.config.mjs`의 `globalIgnores`에 `.claude/**`를 더한다. 이유: 이 폴더에 git 워크트리를 만들면 그 안의 `.next`까지 lint가 검사해 실패한다.
- `package.json`에 `"engines": { "node": "^22.22.2 || ^24.15.0 || >=26.0.0" }`를 더한다(jsdom 31의 요구와 같음). `package-lock.json`의 `packages[""]`에도 같은 `engines`를 손으로 넣는다. `npm install`은 실행하지 않는다.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음 (지금 코드가 새 규칙을 어기면 규칙을 약하게 하지 말고 코드를 고친다)
npm run build   # 컴파일 에러 없음
npm run test    # 기존·추가 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md "패턴" 표의 강제 방법(ESLint `no-restricted-imports`)과 맞는가?
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/6-review-fixes/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `npm run dev`(`next dev`)를 실행하지 마라. 이유: 같은 폴더에서 이미 개발 서버가 돌고 있다.
- `npm install`, `npm update`로 패키지나 lock을 바꾸지 마라. 이유: 이번 수정은 설정뿐이고, lock은 `engines` 한 곳만 손으로 맞춘다.
- 기존 lib 규칙(react·react-dom·next import 금지)을 약하게 하거나 지우지 마라.
- `src/` 앱 코드는 새 규칙을 어기는 곳이 있을 때만 고친다. 고쳤다면 summary에 파일을 적는다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 push된다.

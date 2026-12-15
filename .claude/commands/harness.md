이 프로젝트는 Harness 프레임워크를 사용한다. 아래 워크플로우에 따라 작업을 진행하라.

---

## 워크플로우

### A. 탐색

`/docs/` 하위 문서(PRD, ARCHITECTURE, ADR 등)를 읽고 프로젝트의 기획·아키텍처·설계 의도를 파악한다. 필요시 Explore 에이전트를 병렬로 사용한다.

### B. 논의

구현을 위해 구체화하거나 기술적으로 결정해야 할 사항이 있으면 사용자에게 제시하고 논의한다.

### C. Step 설계

사용자가 구현 계획 작성을 지시하면 여러 step으로 나뉜 초안을 작성해 피드백을 요청한다.

설계 원칙:

1. **Scope 최소화** — 하나의 step에서 하나의 레이어 또는 모듈만 다룬다. 여러 모듈을 동시에 수정해야 하면 step을 쪼갠다.
2. **자기완결성** — 각 step 파일은 독립된 Codex 세션(`codex exec`)에서 실행된다. "이전 대화에서 논의한 바와 같이" 같은 외부 참조는 금지한다. 필요한 정보는 전부 파일 안에 적는다.
3. **사전 준비 강제** — 관련 문서 경로와 이전 step에서 생성/수정된 파일 경로를 명시한다. 세션이 코드를 읽고 맥락을 파악한 뒤 작업하도록 유도한다.
4. **시그니처 수준 지시** — 함수/클래스의 인터페이스만 제시하고 내부 구현은 에이전트 재량에 맡긴다. 단, 설계 의도에서 벗어나면 안 되는 핵심 규칙(멱등성, 보안, 데이터 무결성 등)은 반드시 명시한다.
5. **AC는 실행 가능한 커맨드** — "~가 동작해야 한다" 같은 추상적 서술이 아닌 `npm run build && npm test` 같은 실제 실행 가능한 검증 커맨드를 포함한다.
6. **주의사항은 구체적으로** — "조심해라" 대신 "X를 하지 마라. 이유: Y" 형식으로 적는다.
7. **네이밍** — step name은 kebab-case slug로, 해당 step의 핵심 모듈/작업을 한두 단어로 표현한다 (예: `project-setup`, `api-layer`, `auth-flow`).
8. **phase 크기** — phase 하나는 브랜치 하나, PR 하나가 된다. 사용자가 PR 하나로 확인하기 좋은 기능 단위로 나눈다. 여러 phase를 한 번에 설계해도 되며, 앞 phase가 develop에 머지된 뒤 다음 phase가 실행된다.

### D. 파일 생성

사용자가 승인하면 아래 파일들을 생성한다. 만들기 전에 develop 브랜치인지 확인하고 `git pull --ff-only`로 최신 상태를 맞춘다. 파일 생성이 끝나면 사용자에게 다시 묻지 않고 E로 넘어간다.

#### D-1. `phases/index.json` (전체 현황)

여러 task를 관리하는 top-level 인덱스. 이미 존재하면 `phases` 배열에 새 항목을 추가한다.

```json
{
  "phases": [
    {
      "dir": "0-mvp",
      "status": "pending"
    }
  ]
}
```

- `dir`: task 디렉토리명.
- `status`: `"pending"` | `"completed"` | `"error"` | `"blocked"`. execute.py가 실행 중 자동으로 업데이트한다.
- 타임스탬프(`completed_at`, `failed_at`, `blocked_at`)는 execute.py가 상태 변경 시 자동 기록한다. 생성 시 넣지 않는다.

#### D-2. `phases/{task-name}/index.json` (task 상세)

```json
{
  "project": "<프로젝트명>",
  "phase": "<task-name>",
  "steps": [
    { "step": 0, "name": "project-setup", "status": "pending" },
    { "step": 1, "name": "core-types", "status": "pending" },
    { "step": 2, "name": "api-layer", "status": "pending" }
  ]
}
```

필드 규칙:

- `project`: 프로젝트명 (AGENTS.md 참조).
- `phase`: task 이름. 디렉토리명과 일치시킨다.
- `steps[].step`: 0부터 시작하는 순번.
- `steps[].name`: kebab-case slug.
- `steps[].status`: 초기값은 모두 `"pending"`.

상태 전이와 자동 기록 필드:

| 전이 | 기록되는 필드 | 기록 주체 |
|------|-------------|----------|
| → `completed` | `completed_at`, `summary` | Codex 세션 (summary), execute.py (timestamp) |
| → `error` | `failed_at`, `error_message` | Codex 세션 (message), execute.py (timestamp) |
| → `blocked` | `blocked_at`, `blocked_reason` | Codex 세션 (reason), execute.py (timestamp) |

`summary`는 step 완료 시 산출물을 한 줄로 요약한 것으로, execute.py가 다음 step 프롬프트에 컨텍스트로 누적 전달한다. 따라서 다음 step에 유용한 정보(생성된 파일, 핵심 결정 등)를 담아야 한다.

`created_at`은 execute.py가 최초 실행 시 task 레벨에 한 번만 기록한다. step 레벨의 `started_at`도 execute.py가 각 step 시작 시 자동 기록한다. 생성 시 넣지 않는다.

#### D-3. `phases/{task-name}/step{N}.md` (각 step마다 1개)

```markdown
# Step {N}: {이름}

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/docs/ARCHITECTURE.md`
- `/docs/ADR.md`
- {이전 step에서 생성/수정된 파일 경로}

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

{구체적인 구현 지시. 파일 경로, 클래스/함수 시그니처, 로직 설명을 포함.
코드 스니펫은 인터페이스/시그니처 수준만 제시하고, 구현체는 에이전트에게 맡겨라.
단, 설계 의도에서 벗어나면 안 되는 핵심 규칙은 명확히 박아넣어라.}

## Acceptance Criteria

```bash
npm run build   # 컴파일 에러 없음
npm test        # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가?
   - ADR 기술 스택을 벗어나지 않았는가?
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/{task-name}/index.json`의 해당 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 (API 키, 외부 인증, 수동 설정 등) → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- {이 step에서 하지 말아야 할 것. "X를 하지 마라. 이유: Y" 형식}
- 기존 테스트를 깨뜨리지 마라
```

### E. 실행

```bash
python scripts/execute.py {task-name} --push
```

Windows에서는 `python3`가 아니라 `python`으로 실행한다.

1. 실행 전에 확인한다. 아니면 멈추고 사용자에게 알린다.
   - 현재 브랜치가 develop이거나 이번 phase의 `feat-{task-name}`이다.
   - 작업 트리에 이번 phase 파일(`phases/`) 말고 다른 변경이나 추적하지 않는 파일이 없다. 이유: execute.py가 `git add -A`로 모두 커밋한다.
2. 실행은 오래 걸리므로 백그라운드로 실행하고 끝날 때까지 기다린다. 기다리는 동안 저장소 파일을 고치거나 브랜치를 바꾸지 않는다. 이유: Codex가 같은 폴더에서 작업 중이다.
3. 종료 코드에 따라 진행한다.
   - `0` → F로 간다.
   - `1`(error), `2`(blocked) → 멈추고 `phases/{task-name}/index.json`의 `error_message` 또는 `blocked_reason`을 사용자에게 보고한다.

execute.py가 자동으로 처리하는 것:

- `feat-{task-name}` 브랜치 생성/checkout
- 각 step을 독립된 Codex 세션(`codex exec`)으로 실행 — 승인 없이 실행하고, `.codex/hooks.json`의 훅(TDD 가드, 위험 명령 차단, Stop 검사)이 걸린다
- 가드레일 주입 — AGENTS.md + docs/*.md 내용을 매 step 프롬프트에 포함
- 컨텍스트 누적 — 완료된 step의 summary를 다음 step 프롬프트에 전달
- 자가 교정 — 실패 시 최대 3회 재시도하며, 이전 에러 메시지를 프롬프트에 피드백
- 시간 제한 — Codex 한 번의 실행이 30분을 넘기면 자식 프로세스까지 모두 끄고, 재시도 없이 `error`(`[30분 초과로 중단, 재시도 안 함]`)로 멈춘다. 그 전에 Codex가 `completed`를 기록했으면 완료로 본다
- 2단계 커밋 — 코드 변경(`feat`)과 메타데이터(`chore`)를 분리 커밋
- 타임스탬프 — started_at, completed_at, failed_at, blocked_at 자동 기록
- `--push` — 모든 step이 끝나면 `feat-{task-name}` 브랜치를 origin에 push

에러 복구:

- **error 발생 시**: `phases/{task-name}/index.json`에서 해당 step의 `status`를 `"pending"`으로 바꾸고 `error_message`를 삭제한 뒤 재실행한다.
- **30분 초과로 멈췄을 때**: 그때까지의 변경은 커밋돼 있다. 사용자에게 보고하고, step이 너무 크면 나눌지 사용자와 정한 뒤 위와 같이 재실행한다.
- **blocked 발생 시**: `blocked_reason`에 적힌 사유를 해결한 뒤, `status`를 `"pending"`으로 바꾸고 `blocked_reason`을 삭제한 뒤 재실행한다.

### F. 리뷰

1. develop으로 Draft PR을 연다. 본문은 저장소 밖 임시 파일에 쓴다 (저장소 안에 두면 다음 execute.py 실행 때 커밋된다). PR을 열면 CI(`.github/workflows/ci.yml`)가 자동으로 돈다.
   ```bash
   gh pr create --base develop --head feat-{task-name} --draft --title "feat: {phase 요약}" --body-file <임시 파일>
   ```
2. `.claude/commands/review.md`의 체크리스트로 `git diff develop...feat-{task-name}` 변경을 리뷰한다.
3. `/code-review` 스킬을 `medium` 수준으로 이 PR 번호에 실행한다 (`/code-review medium <PR 번호>`).
4. CI 결과를 기다린다: `gh pr checks <PR 번호> --watch`
5. 나온 문제를 G의 기준으로 분류한다.

### G. 문제 처리

| 중요 → 멈추고 사용자 확인 | 사소 → 자동 수정 |
|---|---|
| AGENTS.md CRITICAL 규칙 위반 | 이름, 주석, 스타일 |
| 계산 오류 (마진, 환산, 0으로 나누기, 날짜) | 중복 코드, 작은 정리 |
| 보안 (API 키 노출, `dangerouslySetInnerHTML`, 사용자 값 렌더링) | 빠진 경계값 테스트 |
| 저장 데이터 구조 변경 | CI 실패 (lint, build, test) |
| 문서와 다른 동작, 문서에 없는 기능 | |
| 테스트를 지우거나 약하게 만든 것 | |

애매하면 중요로 분류한다.

- **문제가 없으면** H로 간다.
- **사소한 문제나 CI 실패가 있으면** 수정 step을 추가해 Codex가 고치게 한다. Claude Code가 직접 고치지 않는다.
  1. `phases/{task-name}/index.json`의 `steps`에 `{ "step": N, "name": "review-fixes", "status": "pending" }`을 추가한다 (N은 다음 번호).
  2. `phases/{task-name}/step{N}.md`를 D-3 형식으로 쓴다. 고칠 항목마다 파일, 위치, 고칠 내용을 구체적으로 적는다.
  3. `python scripts/execute.py {task-name} --push`를 다시 실행한다 (E의 2~3과 같다).
  4. F의 2~5를 다시 한다.
  - 자동 수정은 phase당 1회다. 다시 리뷰한 뒤 남은 사소한 문제는 PR 본문에 적고 H로 간다. 남은 CI 실패는 중요한 문제로 처리한다.
- **중요한 문제가 있으면** 사소한 문제는 위와 같이 먼저 고치되, 중요한 문제는 고치지 않는다. PR 본문 맨 위에 `## ⚠ 확인 필요`로 목록을 적고 Draft로 둔 채 멈춘다. 사용자에게 PR 링크와 목록을 보고한다.

### H. 머지와 다음 phase

다음을 모두 만족할 때만 머지한다: 중요한 문제 없음, CI 통과, PR의 base가 develop.

1. PR 본문을 최종 내용으로 고친다 (`gh pr edit <PR 번호> --body-file <임시 파일>`).
   - 개요: phase 이름과 step별 summary
   - 리뷰 결과: review.md 표
   - `/code-review` 결과: 항목마다 중요/사소 분류와 처리 결과
   - 자동 수정 내역: 수정 step에서 고친 것
   - CI 결과
2. `gh pr ready <PR 번호>`
3. `gh pr merge <PR 번호> --merge --subject "Merge #<PR 번호>: <PR 제목에서 접두사를 뺀 부분>" --body "feat-{task-name} 브랜치를 develop에 병합"`
4. `git checkout develop && git pull --ff-only`
5. `phases/index.json`에 `pending`인 phase가 남아 있으면 그 phase로 E부터 반복한다. 없으면 머지한 PR 목록을 사용자에게 요약해 보고하고 끝낸다.

main으로 가는 PR은 머지하지 않는다. 릴리스(develop → main)는 사용자가 한다.

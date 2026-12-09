# Step 3: settings-reset

데이터 화면의 설정 3칸(`SettingsForm`)과 [내 데이터 지우기](`ResetDataButton`)를 만든다. 페이지에 붙이는 것은 step 4다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md`의 "F5 설정·초기화" 절
- `/docs/UX_GUIDE.md`의 "단계 전환 규칙" 6, "데이터 화면 (4순위)", "피드백", "문구", "접근성" 절
- `/docs/DESIGN.md`의 "버튼"(Secondary, Danger), "입력 필드" 절
- `/docs/DATA_SPEC.md`의 "데이터 규칙"(설정 기본값과 범위) 절
- `/docs/BROWSER_TESTING.md`의 S10, S11
- `/src/components/DataProvider.tsx` (`settings`, `updateSettings`, `reset`, `mode`)
- `/src/lib/metrics/settings.ts` (`DEFAULT_SETTINGS`, `SETTING_LIMITS`, `validateSettings`)
- `/src/lib/format.ts` (`formatInt`)
- `/src/app/page.test.tsx` (`useData` mock 방식)

## 작업

테스트를 먼저 쓴 뒤 구현한다.

### 1. `SettingsForm` (`src/components/SettingsForm.tsx`)

```tsx
export function SettingsForm(): JSX.Element
```

`useData()`의 `settings`, `updateSettings`, `mode`를 쓴다. 칸 3개를 한 줄에 나란히 둔다(`grid grid-cols-3 gap-4`).

| 필드 | 라벨 | 단위 | 도움말 |
|---|---|---|---|
| `fx_krw_per_usd` | `환율($1당)` | `원` | `기본값 1,400 · 범위 500~3,000` |
| `safety_days` | `안전재고` | `일` | `기본값 14 · 범위 0~90` |
| `target_days` | `목표 보유일` | `일` | `기본값 60 · 범위 7~180` |

- 도움말의 숫자는 `DEFAULT_SETTINGS`와 `SETTING_LIMITS`를 `formatInt`로 써서 만든다(위 표의 글자와 같아야 한다).
- 묶음 하나 = `<label>` / 입력 + 단위 / 도움말 한 줄(`text-xs text-neutral-500`). 입력은 DESIGN "입력 필드" 클래스, `type="text"`, `inputMode="decimal"`, 라벨과 `htmlFor`로 잇고 `aria-describedby`로 도움말과 잇는다.
- 입력하는 동안에는 계산하지 않는다. 칸을 벗어나거나(`blur`) Enter를 누르면 반영한다.
- 반영할 때 글자를 숫자로 바꾼다: 앞뒤 공백과 쉼표를 지우고, 빈 문자열이면 `NaN`, 아니면 `Number(...)`. 이유: `Number('')`는 0이라 빈 칸이 안전재고 0일로 저장된다.
- 바뀐 숫자가 지금 설정과 같으면 아무것도 부르지 않고 오류만 지운다.
- 다르면 `updateSettings({ ...settings, [필드]: 값 })`. 사유가 오면 그 칸의 도움말 자리를 빨간 사유(`text-xs text-red-700`, `role="alert"`)로 바꾸고 입력에 `aria-invalid="true"`를 단다. 입력한 글자는 그대로 둔다(고칠 수 있게). 계산은 이전 값으로 계속된다.
- 성공하면 오류를 지운다.
- 설정이 밖에서 바뀌면(예: [내 데이터 지우기] 뒤 기본값) 칸의 글자와 오류를 새 설정에 맞춘다.
- `mode === 'sample'`이면 칸들 아래에 보조 색 `샘플 데이터에서는 설정을 저장하지 않습니다.`

### 2. `ResetDataButton` (`src/components/ResetDataButton.tsx`)

```tsx
export function ResetDataButton(): JSX.Element | null
```

- `mode !== 'user'`이면 `null`(샘플 모드에는 지울 데이터가 없다. UX_GUIDE).
- 처음: Secondary 버튼 [내 데이터 지우기].
- 누르면 버튼 자리에 확인 단계를 펼친다(모달·`window.confirm` 아님): `저장된 데이터와 설정을 모두 지웁니다. 되돌릴 수 없습니다.`와 Danger 버튼 [지우기], Secondary 버튼 [취소]. 펼칠 때 [취소]에 포커스를 둔다.
- [취소] → 확인 단계를 닫고 [내 데이터 지우기]에 포커스를 돌린다. 아무것도 바뀌지 않는다.
- [지우기] → `await reset()`. 기다리는 동안 [지우기]를 비활성으로 하고 글자를 `지우는 중…`으로 바꾼다. 끝나면 확인 단계를 닫는다(샘플 모드가 되어 이 컴포넌트는 사라진다).

### 3. 테스트

`src/components/SettingsForm.test.tsx` (`// @vitest-environment jsdom`, `useData` mock):
- 라벨 3개와 도움말 3개가 위 표의 글자, 칸의 값이 `1400`, `14`, `60`
- 환율에 `2000`을 입력하는 동안 `updateSettings`가 불리지 않고, Enter를 누르면 `{ ...settings, fx_krw_per_usd: 2000 }`로 한 번 불린다
- 칸 밖을 누르면(blur) 반영된다
- `updateSettings`가 사유를 돌려주면 그 칸의 도움말 대신 빨간 사유(`role="alert"`)와 `aria-invalid="true"`, 다른 칸의 도움말은 그대로
- 안전재고 칸을 비우고 반영하면 `safety_days: NaN`으로 불린다(0이 아님)
- `1,400`처럼 쉼표를 넣거나 같은 값이면 `updateSettings`가 불리지 않는다
- 샘플 모드에만 `샘플 데이터에서는 설정을 저장하지 않습니다.`
- 설정 mock 값을 바꿔 다시 렌더링하면 칸 글자가 새 값

`src/components/ResetDataButton.test.tsx` (`// @vitest-environment jsdom`, `useData` mock):
- 샘플 모드면 아무것도 그리지 않는다
- 내 데이터 모드: [내 데이터 지우기] → 확인 문구, [지우기], [취소]가 보이고 [취소]에 포커스
- [취소] → 확인 문구가 사라지고 `reset`이 불리지 않는다
- [지우기] → `reset`이 한 번 불리고, 끝나기 전에는 `지우는 중…`으로 비활성

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·새 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (`src/components/`에 파일 추가)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (범위 검사는 `validateSettings`(Provider가 부름)로만)
3. 결과에 따라 `phases/9-data-screen/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 컴포넌트에서 범위를 따로 검사하거나 범위 밖 값을 잘라 넣지 마라. 사유는 `updateSettings`가 돌려준 것만 보여 준다. 이유: 규칙이 두 곳에 있으면 어긋난다.
- 입력하는 글자마다 `updateSettings`를 부르지 마라. 이유: UX_GUIDE는 칸을 벗어나거나 Enter를 누를 때 반영하도록 정했다.
- `type="number"` 입력을 쓰지 마라. 이유: 브라우저마다 쉼표·빈 값 처리가 달라 "빈 칸 = 0" 같은 문제가 생긴다.
- Danger 버튼을 [지우기] 말고 다른 곳에 쓰지 마라. 이유: DESIGN 규칙이다.
- 이 step에서 `/data` 페이지, 업로드 영역, 보유 데이터 표를 만들지 마라. 이유: 다른 step의 범위다.
- `src/lib/`의 함수 동작을 바꾸지 마라.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 이 브랜치에서 고쳤고, 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지).

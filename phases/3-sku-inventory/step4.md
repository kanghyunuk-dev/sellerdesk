# Step 4: tooltip-follow

사용자가 정한 방향을 반영한다. 툴팁은 스크롤·창 크기 변경 때 닫지 않고 라벨을 따라 움직이며 화면 안에 머문다. 강조 행으로의 스크롤은 해시 하나당 한 번만 한다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 현재 코드와 테스트를 파악하라:

- `/docs/DESIGN.md` (용어 툴팁: "마우스를 올릴 때와 키보드로 포커스할 때 모두 보인다", "표의 가로 스크롤 영역에 잘리지 않게 띄운다")
- `/src/components/TermTooltip.tsx`, `/src/components/TermTooltip.test.tsx`
- `/src/components/useHashTarget.ts`, `/src/components/useHashTarget.test.tsx`
- `/src/app/sku/page.tsx`, `/src/app/inventory/page.tsx` (`useHashTarget` 사용처)

## 작업

각 항목은 테스트를 먼저 고치거나 더한 뒤 구현을 고친다.

### 1. 툴팁이 라벨을 따라간다 (`src/components/TermTooltip.tsx`)

지금은 툴팁이 열린 동안 스크롤(캡처)·리사이즈가 일어나면 닫는다. Tab으로 가로 스크롤 영역 밖의 칸에 포커스하면 브라우저가 그 칸을 화면 안으로 스크롤하고, 그 스크롤에 툴팁이 바로 닫혀 키보드 사용자가 근거를 볼 수 없다.

- 스크롤·리사이즈 때 닫지 않는다. 대신 트리거(`span`)의 현재 `getBoundingClientRect()`로 위치를 다시 계산한다. 트리거는 `ref`로 잡는다. 이벤트가 몰리면 `requestAnimationFrame`으로 한 프레임에 한 번만 계산해도 된다(그렇게 하면 닫힐 때 예약을 취소한다).
- 열고 닫는 조건은 지금 그대로다: 마우스 올림·포커스로 열고, 마우스 벗어남·포커스 잃음·`Escape`로 닫는다.
- 화면 안에 머물게 한다: 툴팁의 왼쪽은 `8px` 이상, 오른쪽 끝은 `window.innerWidth - 8px` 이하가 되게 `left`를 당긴다. 툴팁 너비는 렌더링된 툴팁 요소에서 잰다(`useLayoutEffect` 등). 세로 위치는 지금처럼 트리거 아래(`bottom`)다.
- 테스트 (`TermTooltip.test.tsx`):
  - 기존 `페이지 스크롤`·`표 가로 스크롤` 때 닫힌다는 테스트를 "닫히지 않고, 트리거의 새 위치로 옮겨진다"로 바꾼다(사용자 결정으로 바뀌는 기대값이다). 트리거의 `getBoundingClientRect`를 스크롤 전후로 다르게 모킹해 `style.top`·`style.left`가 새 값인지 확인한다.
  - 포커스로 연 직후 스크롤 이벤트가 와도 `role="tooltip"`이 남아 있다.
  - `resize`가 오면 위치를 다시 계산한다.
  - 오른쪽 끝: `window.innerWidth = 400`, 트리거 `left 350`, 툴팁 너비 200(측정 값을 모킹) → `left 192`. 왼쪽 끝: 트리거 `left -20` → `left 8`.
  - 기존 열기·닫기 테스트(마우스, Tab 포커스, `Escape`, 포커스 이동)는 그대로 통과해야 한다.

### 2. 강조 행으로의 스크롤은 해시 하나당 한 번 (`src/components/useHashTarget.ts`)

지금은 두 번째 인자(`deps`, 사용처에서 모델)가 바뀔 때마다 같은 행으로 다시 스크롤한다. 데이터·설정이 바뀌면 사용자가 읽던 자리에서 강조 행으로 튄다.

- 마지막으로 스크롤한 id를 `ref`에 기억한다. 해시 id가 있고 기억한 id와 다를 때만 그 요소를 찾아 `scrollIntoView({ block: 'center' })`하고, **요소를 찾아 스크롤한 경우에만** 기억한다. 요소가 아직 없으면(데이터 준비 전) 기억하지 않아서 다음 `deps` 변경 때 다시 시도한다.
- 해시가 없어지면(`null`) 기억을 지운다. 같은 해시로 다시 들어오면 다시 스크롤한다.
- 돌려주는 강조 id는 지금 그대로다(스크롤 여부와 관계없이 해시 id).
- 테스트 (`useHashTarget.test.tsx`):
  - 같은 해시에서 `deps`만 바뀌어 다시 렌더링 → `scrollIntoView`는 처음 한 번만 호출
  - 해시가 다른 id로 바뀌면 새 행으로 한 번 더 호출
  - 처음에 행이 없고 `deps`가 바뀐 뒤 행이 생기면 그때 한 번 호출(기존 `데이터가 준비되어 행이 생기면…` 테스트가 그대로 통과해야 한다)
  - 해시가 사라졌다가 같은 id로 돌아오면 다시 호출

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·추가 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - ARCHITECTURE.md 디렉토리 구조를 따르는가? (새 파일 없음)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음. 위치 계산 라이브러리를 쓰지 않는다)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/3-sku-inventory/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 툴팁 라이브러리(floating-ui 등)를 설치하지 마라. 이유: ADR 의존성 목록 밖이다.
- 툴팁의 문구, 스타일 클래스(`max-w-[280px] rounded-md bg-neutral-900 …`), 포털 위치(`document.body`), `role="tooltip"`·`aria-describedby` 연결을 바꾸지 마라.
- `useHashTarget`의 반환값(강조 id)과 사용처(`src/app/sku/page.tsx`, `src/app/inventory/page.tsx`)의 호출 방식을 바꾸지 마라.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 바꿀 수 있는 기대값은 1번의 "스크롤 때 닫힘" 테스트뿐이다.
- `src/lib/**`, `docs/`, `src/types/index.ts`, `package.json`, `package-lock.json`, `.gitignore`, `scripts/`, `.claude/`, `.codex/`, `.github/`, `AGENTS.md`, `CLAUDE.md`를 고치지 마라. 이유: 이 step의 범위가 아니다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 이미 push되어 있다.

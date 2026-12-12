# Step 7: profit-display

앞 step에서 채널별로 계산한 순이익을 화면과 엑셀에 보이고, 리뷰에서 남은 툴팁 문구를 고친다. 문서(`docs/PRD.md` 상태별 화면 "원가 정보 없음", `docs/UX_GUIDE.md` 문구, `docs/DESIGN.md` 용어 표 마진율과 배지 툴팁, `docs/BROWSER_TESTING.md` S5-6·S9-8)는 이 브랜치에서 이미 고쳤다.

## 읽어야 할 파일

먼저 아래 파일들을 읽고 규칙과 현재 코드를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md`의 "상태별 화면"
- `/docs/UX_GUIDE.md`의 "문구" 절(빠진 값 표기)
- `/docs/DESIGN.md`의 "용어 툴팁"(용어 표의 마진율, 배지 근거 툴팁 예)
- `/src/types/index.ts`의 `SkuRow`(앞 step에서 `amazon_profit_krw`, `coupang_profit_krw`를 더함)
- `/src/lib/metrics/sku.ts`(앞 step의 순이익 규칙)
- `/src/components/SkuTable.tsx`, `/src/components/SkuTable.test.tsx`
- `/src/lib/report/workbook.ts`, `/src/lib/report/workbook.test.ts`
- `/src/components/TermTooltip.tsx`의 `TERM_TIPS`
- `/src/components/ReorderTable.tsx`, `/src/components/ReorderTable.test.tsx`

## 작업

테스트를 먼저 쓰고, 실패를 확인한 뒤 구현을 고친다.

### 1. SKU 표 순이익 칸 (`SkuTable.tsx`)

- `profit_krw`가 `null`이 아니고 `amazon_profit_krw`가 `null`이면 금액 옆에 `아마존 제외`, `coupang_profit_krw`가 `null`이면 `쿠팡 제외`를 보조 색 작은 글씨(`text-xs text-neutral-500`, 줄바꿈 없음)로 붙인다. 금액 정렬(오른쪽)과 음수 색은 그대로다.
- `profit_krw`가 `null`이면 지금처럼 "—"이다. 두 채널 이익을 다 알면 아무것도 붙이지 않는다.
- 합계 행에는 붙이지 않는다(상단 경고가 알린다).
- 테스트: 쿠팡 제외, 아마존 제외, 둘 다 앎(붙지 않음), 순이익 `null`("—") 네 경우.

### 2. 엑셀 SKU 상세 비고 열 (`workbook.ts`)

- SKU 상세 시트 맨 오른쪽에 `{ header: '비고', width: 24 }` 열을 더한다. 값은 위 1과 같은 조건에서 `순이익에서 아마존 제외` 또는 `순이익에서 쿠팡 제외`이고, 아니면 셀을 비운다(빈 문자열을 쓰지 말고 값을 넣지 않는다).
- 테스트(`workbook.test.ts`): SKU 상세 머리 행 기대값에 `비고`를 더하고, 쿠팡 제외 SKU의 비고 셀 값과 샘플(모두 앎)의 비고 셀이 비어 있는지 확인한다.

### 3. 마진율 용어 설명 (`TERM_TIPS.margin`)

- 문구를 `순이익 ÷ 매출. 원가 정보가 빠져 이익을 계산하지 못한 SKU·채널의 매출은 나누는 값에서 뺍니다.`로 바꾼다(DESIGN.md 용어 표와 같음).
- 옛 문구를 글자 그대로 기대하는 테스트가 있으면 새 문구로 바꾼다.

### 4. 상품 마스터에 없는 SKU의 "리드타임 없음" 툴팁 (`ReorderTable.tsx`)

- `status === 'no_lead_time'`이고 `name === null`이면 툴팁 문구를 `상품 마스터에 없는 SKU라 리드타임을 알 수 없어 품절 위험을 판정하지 못했습니다. 상품 마스터에 추가하면 계산합니다.`로 쓴다. 배지 글자와 색은 그대로다. `name`이 있으면 지금 문구 그대로다.
- 테스트: 두 문구가 각각 나오는지.

## Acceptance Criteria

```bash
npm run lint    # 오류 없음
npm run build   # 컴파일 에러 없음
npm run test    # 기존·추가 테스트 모두 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - 화면은 `SkuRow` 값을 그리기만 하는가? (제외 여부를 다시 계산하지 않고 `amazon_profit_krw`·`coupang_profit_krw`·`profit_krw`의 `null` 여부만 본다)
   - ADR 기술 스택을 벗어나지 않았는가? (패키지 추가 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가? (사용자 값은 텍스트로만, 엑셀 셀은 수식 없음)
3. 결과에 따라 `phases/6-review-fixes/index.json`의 이 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `npm run dev`(`next dev`)를 실행하지 마라. 이유: 같은 폴더에서 이미 개발 서버가 돌고 있다.
- `src/lib/metrics/`의 계산과 경고 문장을 바꾸지 마라. 이유: 앞 step에서 했다.
- SKU 표의 열 순서·머리글, 엑셀의 다른 열·시트, KPI 카드를 바꾸지 마라. 이유: 이번 변경은 순이익 칸 표시와 비고 열뿐이다.
- `docs/`, `AGENTS.md`, `CLAUDE.md`, `package.json`, `package-lock.json`, `scripts/`, `.claude/`, `.codex/`, `.github/`를 고치지 마라. 이유: 문서는 이미 고쳤고 나머지는 범위가 아니다.
- 기존 테스트를 지우거나 기대값을 약하게 만들지 마라. 바꿀 수 있는 것은 SKU 상세 머리 행에 `비고`를 더하는 것과 위 3의 마진율 문구뿐이다.
- 이미 만든 커밋을 고치지 마라 (`git commit --amend`, `git rebase` 금지). 이유: 이 브랜치는 이미 push되어 있다.

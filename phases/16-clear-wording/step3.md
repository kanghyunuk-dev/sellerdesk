# Step 3: refund-label-icon

"환불 제외"는 "환불을 뺀 금액"으로 잘못 읽힐 수 있다. 순이익은 환불을 차감하지 않은 금액이므로 "환불 차감 전"으로 바꾼다. 브라우저 탭 아이콘도 더한다.

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/DESIGN.md`의 "용어 툴팁" 표 > 순이익, "아이콘"
- `/docs/DATA_SPEC.md`의 "메신저용 글" > `[KPI (전주 대비)]`
- `/docs/PRD.md`의 화면 표 `/sku`
- `/src/app/page.tsx`, `/src/app/sku/page.tsx`, `/src/components/KpiCompareTable.tsx`, `/src/components/TermTooltip.tsx`, `/src/lib/report/markdown.ts`, `/src/lib/report/workbook.ts`와 각각의 테스트

## 작업

테스트의 기대값을 먼저 바꾼다.

### 1. 문구

| 자리 | 바꾼 뒤 |
|---|---|
| 개요 KPI 카드(`src/app/page.tsx`), KPI 비교 표(`KpiCompareTable.tsx`), 메신저용 글(`markdown.ts`) | `순이익(환불 차감 전)` |
| 엑셀 KPI·SKU 상세(`workbook.ts`의 `PROFIT_LABEL`) | `순이익(원, 환불 차감 전)` |
| SKU 성과 표 아래 안내(`src/app/sku/page.tsx`) | `순이익은 환불을 차감하기 전 금액입니다. 아마존 수수료는 상품 마스터의 판매 수수료율과 FBA 수수료로 계산합니다.` |
| 순이익 툴팁(`TERM_TIPS.profit`) | `판매액 − 수수료 − 광고비 − 원가(공장 단가 + 운송·관세). 환불은 차감하지 않았습니다.` |

- 정산 요약 표의 "환불" 열과 정산 계산은 그대로 둔다.
- `KpiCard.test.tsx`처럼 예시 글로 옛 문구를 쓰는 테스트도 새 문구로 바꾼다.

### 2. 탭 아이콘 (`src/app/icon.svg`)

아래 내용 그대로 파일 하나를 만든다. Next.js가 `<link rel="icon">`을 자동으로 넣으므로 `layout.tsx`의 metadata는 고치지 않는다.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#1d4ed8"/><path fill="#fff" d="M8 18h4v6H8zM14 13h4v11h-4zM20 8h4v16h-4z"/></svg>
```

## Acceptance Criteria

```bash
npm run lint    # ESLint 에러 없음
npm run build   # 컴파일 에러 없음
npm run test    # 테스트 통과
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아래를 확인한다:
   - `git grep -n "환불 제외" -- src`의 결과가 없는가?
   - `npm run build`의 경로 목록에 `/icon.svg`가 있는가?
   - ARCHITECTURE.md 디렉토리 구조와 AGENTS.md CRITICAL 규칙을 어기지 않았는가?
3. 결과에 따라 `phases/16-clear-wording/index.json`의 step 3을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"`
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 순이익 계산을 바꾸지 마라. 이유: 문구만 바꾼다.
- `favicon.ico`, `apple-icon`, 다른 이미지 파일을 만들지 마라. 이유: SVG 하나로 충분하다.
- 아이콘을 화면 안에 넣지 마라.
- 문서(`docs/`, `README.md`)를 고치지 마라. 이유: 이 phase의 문서는 이미 이 브랜치에 반영돼 있다. 문서와 코드가 다르면 코드를 문서에 맞춘다.
- 기존 테스트를 지우거나 약하게 만들지 마라. 규칙이 바뀐 기대값만 새 규칙의 값으로 바꾼다.

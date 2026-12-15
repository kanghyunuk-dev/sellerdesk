# UI 디자인 가이드

## 디자인 원칙
1. 도구처럼 보여야 한다. 마케팅 페이지가 아니라 매일 쓰는 사내 대시보드다.
2. 결론과 숫자가 먼저다. 장식보다 정보 밀도를 우선한다. 표가 중심이다.
3. 경고에는 근거가 붙는다. 경고를 누르면 근거 행으로 가고, 근거 수치와 용어 설명은 툴팁으로 보여 준다.

## AI 슬롭 안티패턴 — 하지 마라
| 금지 사항 | 이유 |
|-----------|------|
| backdrop-filter: blur() | glass morphism은 AI 템플릿의 가장 흔한 징후 |
| gradient-text (배경 그라데이션 텍스트) | AI가 만든 SaaS 랜딩의 1번 특징 |
| "Powered by AI" 배지 | 기능이 아니라 장식. 사용자에게 가치 없음 |
| box-shadow 글로우 애니메이션 | 네온 글로우 = AI 슬롭 |
| 보라/인디고 브랜드 색상 | "AI = 보라색" 클리셰 |
| 모든 카드에 동일한 rounded-2xl | 균일한 둥근 모서리는 템플릿 느낌 |
| 배경 gradient orb (blur-3xl 원형) | 모든 AI 랜딩 페이지에 있는 장식 |
| 이모지 아이콘, 일러스트 | 업무 도구의 신뢰감을 떨어뜨림 |

## 색상
밝은 테마. 색은 상태를 알리는 데만 쓰고, 포인트 색은 파랑 하나다.

### 배경
| 용도 | 값 |
|------|------|
| 페이지 | bg-neutral-50 |
| 카드·표 | bg-white, border border-neutral-200 |
| 사이드바 | bg-white, border-r border-neutral-200 |
| 샘플 배너 | bg-orange-50, border-b border-orange-200 |
| 저장 실패 배너 | bg-red-50 text-red-700 |
| 활성 메뉴 | bg-blue-50 text-blue-700 font-semibold |

### 텍스트
| 용도 | 값 |
|------|------|
| 주 텍스트 | text-neutral-900 |
| 본문 | text-neutral-700 |
| 보조 | text-neutral-500 |
| 비활성, "—" | text-neutral-400 |

- `text-neutral-400`은 대비가 낮아 "—"와 비활성에만 쓴다. "전주 데이터 없음", "상품 마스터에 없음"처럼 정보를 담은 글자는 보조 색 이상을 쓴다.

### 데이터/시맨틱 색상
| 용도 | 값 |
|------|------|
| 포인트(링크, 강조, 활성 메뉴, 순이익 선) | text-blue-700 / #1d4ed8 |
| 부정(손실, 품절, 감소, 음수) | text-red-600 |
| 주의(품절 위험) | text-orange-700 |
| 긍정(정상, 증가) | text-emerald-700 |
| 중립(매출 막대) | #a3a3a3 |

## 컴포넌트
### 카드
```
rounded-md border border-neutral-200 bg-white p-4
```

### 버튼
```
Primary:   rounded-md bg-blue-700 px-3 py-1.5 text-sm text-white hover:bg-blue-800
Secondary: rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50
Text:      text-sm text-blue-700 hover:underline
Danger:    rounded-md bg-red-600 px-3 py-1.5 text-sm text-white hover:bg-red-700
Disabled:  disabled:border-neutral-300 disabled:bg-neutral-300 disabled:text-white
```
- Danger는 [내 데이터 지우기] 확인 단계의 [지우기]에만 쓴다.

### 입력 필드
```
rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600
```
- 설정 입력: 라벨 / 입력 + 단위 / 아래 한 줄 도움말("기본값 1,400 · 범위 500~3,000"). 오류면 도움말 자리에 빨간 사유.
- 메신저용 글: 주간 리포트 맨 아래 카드 "메신저용 글". 읽기 전용 textarea(`w-full rounded-md border border-neutral-300 bg-neutral-50 p-3 font-mono text-sm`, 14줄), 그 아래 [복사](Secondary). 복사에 실패하면 버튼 오른쪽에 빨간 문구(`text-sm text-red-700`, `role="alert"`).

### 표
```
table:  w-full text-sm
thead:  bg-neutral-50 text-left text-xs font-medium text-neutral-500
td:     border-t border-neutral-100 px-3 py-2
숫자:   text-right tabular-nums
강조 행(근거로 이동한 행): bg-blue-50, 첫 칸 왼쪽에 3px 파란 선
합계 행: bg-neutral-50 font-semibold
```
- 표 바깥은 `overflow-x-auto`로 감싸 좁은 화면에서 가로로 스크롤한다.
- 긴 상품명은 `truncate`로 자르고 `title` 속성에 전체 이름을 넣는다.

### 배지
```
rounded px-1.5 py-0.5 text-xs font-medium
손실·품절: bg-red-50 text-red-700 / 위험: bg-orange-50 text-orange-700 / 정상: bg-emerald-50 text-emerald-700
수요 없음·광고 없음·리드타임 없음: bg-neutral-100 text-neutral-500
개수(카드 제목·메뉴 옆 숫자): rounded bg-neutral-100 px-1.5 text-xs tabular-nums
메뉴의 확인 필요 개수: rounded bg-red-50 px-1.5 text-xs font-semibold text-red-700
```

### 용어 툴팁
- ACoS, 손익분기 ACoS, 순이익(환불 차감 전), 소진 예상일 같은 용어에 점선 밑줄(`underline decoration-dotted underline-offset-2`)을 긋고 한 줄 설명을 붙인다.
- 마우스를 올릴 때와 키보드로 포커스할 때 모두 보인다. 마우스를 툴팁 위로 옮겨도 닫히지 않고, Esc로 닫는다. 설명은 닫혀 있을 때도 `aria-describedby`로 연결해 스크린 리더가 포커스와 함께 읽는다.
- 툴팁: `max-w-[280px] rounded-md bg-neutral-900 px-2.5 py-1.5 text-xs text-white`. 표의 가로 스크롤 영역에 잘리지 않게 띄운다.
- 상태 배지(광고 손실·정상, 품절·품절 위험)와 쿠팡 미납의 지연 일수에도 근거 툴팁을 붙인다. 예: "ACoS 52.0% > 손익분기 ACoS 40.9% — 광고비가 광고로 번 이익보다 큽니다", "소진 예상 24일 < 리드타임 40일 + 안전재고 14일 = 54일", "기준일 2026-11-29 − 입고 예정일 2026-11-25", 리드타임 없음 "상품 마스터에 리드타임(lead_time_days)이 없어 품절 위험을 판정하지 못했습니다. 리드타임을 채우면 계산합니다."(상품 마스터에 없는 SKU는 "상품 마스터에 없는 SKU라 리드타임을 알 수 없어 품절 위험을 판정하지 못했습니다. 상품 마스터에 추가하면 계산합니다.")

| 용어 | 설명 |
|---|---|
| 순이익(환불 차감 전) | 판매액 − 수수료 − 광고비 − 원가(공장 단가 + 운송·관세). 환불은 차감하지 않았습니다. |
| 마진율 | 순이익 ÷ 매출. 원가 정보가 빠져 이익을 계산하지 못한 SKU·채널의 매출은 나누는 값에서 뺍니다. |
| ACoS | 광고비 ÷ 광고 매출 |
| 손익분기 ACoS | 광고비를 광고 매출의 몇 %까지 써도 손해가 아닌지. 광고 전 마진율과 같습니다. ACoS가 이보다 크면 광고 손실입니다. |
| 쿠팡 매출 | 쿠팡 로켓배송은 직매입이라 매출 = 공급가 × 입고 수량 |
| 재고 (가용 + 입고 예정) | 공장에 발주했지만 아직 창고에 들어오지 않은 수량 포함 |
| 일평균 수요 | 기준일까지 28일 동안의 아마존 판매 수량 + 쿠팡 입고 수량 ÷ 28 |
| 소진 예상일 | 재고(가용 + 입고 예정) ÷ 일평균 수요 |
| 기준 일수 | 리드타임 + 안전재고 일수. 소진 예상일이 이보다 짧으면 품절 위험입니다. |
| 추천 수량 | max(일평균 수요 × (리드타임 + 목표 보유일) − 재고, MOQ). 품절·품절 위험일 때만 계산합니다. |

### 근거로 이동
- 확인 필요 목록의 항목을 누르면 해당 화면의 SKU 행으로 이동해 스크롤하고, 그 행을 강조한다(해시 링크 규칙은 `docs/PRD.md`).

### 페이지 머리
- 왼쪽에 페이지 제목과 부제, 오른쪽에 버튼. 부제는 `text-sm text-neutral-500`: "기준일 2026-11-29 · 직전 완성 주 2026-11-23 ~ 2026-11-29 · 전주 11/16~11/22와 비교"
- 완성된 주가 없으면(`report = null`) 부제는 "기준일 2026-11-28 · 완성된 주 없음"이다. 본문의 "완성된 주가 없습니다"와 어긋나지 않게, 데이터가 없는 직전 완성 주 날짜를 쓰지 않는다. 기준일이 없으면 부제를 두지 않는다.
- 폭 768px 미만에서는 제목·부제와 버튼이 한 줄에 들어가지 않으면 버튼을 아래 줄로 내린다.
- 부제가 여러 줄이 되어도 날짜(`2026-11-29`, `11/16~11/22`) 중간에서는 줄을 바꾸지 않는다. 날짜 앞뒤의 공백에서만 바꾼다.

### KPI 카드
- 카드 안에 라벨(섹션·카드 제목 스타일) / 숫자 / 증감 한 줄(`text-xs`, 예: "▲ 12.3% 전주 대비").
- 폭 768px 미만(KPI 2열)에서는 숫자를 `text-lg`와 `tracking-tighter`로 줄인다. 카드 안쪽 폭(390px 화면에서 약 137px)에 `1,234,567,890원`까지 한 줄로 들어간다. 그보다 긴 값은 카드 밖으로 넘치지 않게 카드 안에서 줄을 바꾼다(`overflow-wrap: anywhere`). 768px 이상은 KPI 숫자 스타일(`text-2xl`) 그대로다.
- 증감은 좋아지면 긍정 색, 나빠지면 부정 색이다. 광고비는 감소가 긍정이다. 마진율 증감은 `%p`로 쓴다. 전주가 없으면 보조 색으로 "전주 데이터 없음".
- (6순위) ▲·▼ 기호는 `aria-hidden="true"`로 감추고, 화면 읽기용으로 같은 자리에 `sr-only` "증가"·"감소"를 둔다(화면 읽기 프로그램이 "증가 23.3% 전주 대비"로 읽는다). KPI 카드와 주간 리포트 결론의 성과 칸이 같다. 변화가 없는 `0.0%`에는 기호도 숨김 글자도 없다.

### 리포트 결론
- 주간 리포트의 결론 카드(제목 "결론")는 결론 문장을 그대로 쓰지 않고 같은 내용을 두 칸으로 나눈다. `md` 이상은 2열, 그보다 좁으면 위아래로 쌓는다. 문장은 엑셀 요약 시트와 메신저용 글에만 쓴다.
- 왼쪽(성과): 라벨 "전주 대비"(`text-xs` 보조 색) 아래에 매출과 순이익을 나란히 둔다. 각각 이름(`text-xs` 보조 색)과 값(KPI 숫자 스타일). 값은 KPI 카드의 증감 표시와 같다: `▲ 23.3%`·`▼ 4.5%`, 좋아지면 긍정 색, 나빠지면 부정 색, 반올림해 0.0%면 화살표 없이 보조 색. "아마존 증감"(`docs/DATA_SPEC.md`) 조건이면 각 값 아래에 작은 글씨(`mt-1 text-xs tabular-nums`)로 `아마존 ▼ 0.1%`, `아마존 ▼ 7.6%`를 둔다. 색과 화살표(화면 읽기용 "증가"·"감소" 포함) 규칙은 값과 같다. 조건이 아니면 이 줄을 두지 않는다.
- 증감률과 금액 중 무엇을 보여 줄지는 `docs/DATA_SPEC.md` 리포트 결론의 성과 규칙과 같다. 매출·순이익 증감률 중 하나라도 없으면 라벨을 주 날짜(`11/23~11/29`)로 바꾸고 값에 금액을 주 텍스트 색으로 쓴다. 금액이 없으면 "—"(비활성 색).
- 오른쪽(판단): 라벨 "결정할 일"(`text-xs` 보조 색) 아래에 합계 "3건"(KPI 숫자 스타일)과 종류별 개수 배지 "발주 1", "광고 축소 1", "쿠팡 미납 1"을 이 순서로 둔다. 배지 색은 결정할 일 목록과 같다(발주는 위험, 광고 축소·쿠팡 미납은 손실). 0인 종류도 "광고 축소 0"처럼 회색 배지(`bg-neutral-100 text-neutral-500`)로 둔다. 합계가 0이면 숫자와 배지 대신 "결정할 일이 없습니다"(본문 색)만 둔다.

### AI 코멘트 카드 (5순위)
- 주간 리포트의 ④ SKU 상세 아래, 메신저용 글 위에 둔다. 카드 제목은 "AI 코멘트"다.
- 카드 맨 위는 버튼 줄이다: [AI 코멘트 생성](Secondary)과 그 오른쪽 고지 "집계 수치만 Google Gemini로 전송됩니다"(`text-xs text-neutral-500`). 폭이 좁으면 고지가 아래 줄로 내려간다(`flex flex-wrap items-center gap-x-3 gap-y-1`). 버튼 줄은 코멘트가 있어도 남아, 다시 누르면 새 코멘트로 바꾼다.
- 만드는 중: 버튼을 비활성으로 하고 글자를 "만드는 중…"으로 바꾼다(`aria-busy="true"`).
- 성공: 버튼 줄 아래(`mt-3`)에 코멘트(`text-sm leading-relaxed text-neutral-700`, `whitespace-pre-line`). 그 아래에 "AI 생성 · 수치는 위 표 기준"(`mt-2 text-xs text-neutral-500`). 코멘트는 해석 2~3문장(한 줄에 한 문장)과 할 일 줄 최대 3개(`1. <SKU>(상품명) <할 일> — <이유>`)이고, 말투는 존댓말이다. SKU가 처음 나오는 곳 뒤 괄호에 상품명이 붙는다(DATA_SPEC "할 일 줄", "상품명 붙이기"). 줄마다 따로 꾸미지 않는다.
- 실패: 버튼 이름이 [다시 시도]로 바뀌고, 고지 자리 앞에 빨간 문구 "AI 코멘트를 만들지 못했습니다"(`text-sm text-red-700`, `role="alert"`)를 둔다. 이전 코멘트가 있으면 그대로 둔다. 다시 시도해 성공하면 문구를 지운다.
- 코멘트가 없고 실패도 아니면 버튼 줄만 보인다. AI 출력은 텍스트로만 그린다.

### 확인 필요 목록
- 카드 제목 옆에 개수. 한 행 = 배지 · 상품명과 SKU(보조 색) · 근거 한 줄 · 오른쪽 "근거 →".
- 행 전체가 링크다. `hover:bg-neutral-50`, 행 사이 `border-t border-neutral-100`.

### 경고와 빈 상태
- 경고(`warnings`): `rounded-md border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-sm text-orange-700`. 제목 "확인이 필요한 데이터" 아래에 목록.
- 빈 상태: 카드 안에 굵은 제목 한 줄 + 보조 색 설명 + 링크(예: "완성된 주가 없습니다" / 설명 / "데이터 화면으로 →").
- 화면 위 알림 띠(저장 실패, 저장된 데이터를 읽지 못함): 샘플 배너와 같은 자리·크기(`border-b`, 안쪽 `mx-auto max-w-6xl px-6 py-2.5 text-sm`)이고 색만 `border-red-200 bg-red-50 text-red-700`이다. 샘플 배너보다 위에 둔다.

### 업로드
- 업로드 영역: `rounded-md border border-dashed border-neutral-300 p-5`. 파일을 끌어 놓는 중에는 `border-blue-700 bg-blue-50`.
- 결과 카드: 최소 폭 260px 그리드. 파일명 + 배지(반영됨: 정상 배지 / 반영 안 됨: 손실 배지 + 카드 `border-red-200`), 그 아래 종류·기간·반영 행. 오류 행은 `bg-neutral-50` 상자에 최대 20개 + "외 n건".

## 레이아웃
- 데스크톱: 왼쪽 사이드바(w-56, 메뉴 5개: 개요, SKU 성과, 재고·발주, 주간 리포트, 데이터) + 본문(max-w-6xl, px-6 py-6).
- 사이드바: 위에 제품명, 그 아래 메뉴, 맨 아래 데이터 상태·기준일·환율(`border-t`, `text-xs text-neutral-500`).
- 폭 768px 미만: 사이드바 대신 위쪽에 제품명과 가로로 스크롤하는 메뉴. 개요의 KPI는 2열, 나머지 카드와 섹션은 1열로 쌓는다(KPI는 폭 1280px부터 4열이다. 사이드바가 있는 768~1279px에서 4열로 두면 KPI 숫자가 카드 안에서 줄이 나뉜다).
  - 위쪽 머리: `border-b border-neutral-200 bg-white`, 제품명 "SellerDesk"(부제 "셀러 운영 대시보드"는 숨김), 그 아래 메뉴 한 줄(`overflow-x-auto`, 항목은 줄바꿈 없이). 활성 메뉴 표시와 개요의 빨간 개수는 데스크톱과 같다. 메뉴는 데스크톱과 같은 `nav` 하나를 화면 폭에 따라 다르게 배치한다(같은 메뉴를 두 번 그리지 않는다).
  - 사이드바 아래의 데이터 상태·기준일·환율은 숨긴다. 기준일은 페이지 머리 부제에, 샘플 여부는 샘플 배너에 있다.
  - 본문 여백은 `px-4 py-4`(768px 이상은 `px-6 py-6`).
  - 표는 카드 안에서 가로로 스크롤한다(지금처럼 `overflow-x-auto`). 툴팁은 포털로 그려 잘리지 않는다.
- 정렬: 좌측 정렬이 기본이다. 중앙 정렬은 쓰지 않는다.
- 간격: 카드 그리드 gap-4, 섹션 간 space-y-6.

## 타이포그래피
- 글꼴: Pretendard Variable. `layout.tsx`에서 jsDelivr CDN의 dynamic subset CSS를 버전을 고정해 불러온다. `font-family: "Pretendard Variable", Pretendard, system-ui, sans-serif`
- 숫자는 모두 `tabular-nums`.

| 용도 | 스타일 |
|------|--------|
| 페이지 제목 | text-xl font-semibold text-neutral-900 |
| 섹션·카드 제목 | text-sm font-medium text-neutral-500 |
| KPI 숫자 | text-2xl font-semibold tabular-nums text-neutral-900 (KPI 카드는 768px 미만에서 text-lg tracking-tighter) |
| 본문 | text-sm text-neutral-700 leading-relaxed |

## 차트 (6순위)
- 개요 화면에 주별 매출·순이익 추세 차트 하나(최근 12주)만 둔다. 나머지는 모두 표로 보여 준다.
- 매출은 중립색 막대, 순이익은 포인트 색 선. 격자는 가로선만 옅게(neutral-200), 범례는 위쪽, 툴팁 숫자는 `lib/format` 형식.
- 카드 제목 "주별 매출·순이익", 차트 높이 240px. 매출 막대 neutral-300(`#d4d4d4`), 순이익 선 blue-700(`#1d4ed8`)과 점. 가로축은 주 시작일(`11/23`), 세로축은 만원 단위(`2,000만`, 음수 포함). 툴팁은 주(`11/23~11/29`)와 매출·순이익(`formatKrw`, 순이익이 `null`이면 "—").
- 자리는 3줄 요약·확인 필요 아래. `trend`가 비면 카드를 그리지 않는다(완성된 주가 없을 때, 또는 데이터가 직전 완성 주의 월요일보다 늦게 시작해 넣을 주가 없을 때. DATA_SPEC "추세").
- 위쪽 범례와 세로축 맨 위 눈금 글자가 겹치지 않게 범례 아래에 여백(12px)을 둔다.
- 화면 읽기 프로그램을 위해 같은 값을 표(주, 매출, 순이익)로 함께 둔다. 표는 `<div className="sr-only">`로 감싸고 `<table>`에는 `sr-only`를 주지 않는다(`<table>`은 높이가 내용보다 작아지지 않아, 직접 주면 보이지 않는 표가 페이지 아래에 빈 공간을 만든다).
- `recharts`는 브라우저에서만 불러온다(`next/dynamic`, `ssr: false`).

## 애니메이션
- 색 전환(`transition-colors`)만 허용한다.
- 그 외 모든 애니메이션 금지.

## 아이콘
- 쓰지 않는 것이 기본이다. 필요하면 SVG 인라인, strokeWidth 1.5.
- 아이콘 컨테이너(둥근 배경 박스)로 감싸지 않는다. 이모지는 쓰지 않는다.
- 브라우저 탭 아이콘은 `src/app/icon.svg` 하나다. blue-700(`#1d4ed8`) 둥근 사각형에 높이가 커지는 흰 막대 3개.

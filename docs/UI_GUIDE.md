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

### 텍스트
| 용도 | 값 |
|------|------|
| 주 텍스트 | text-neutral-900 |
| 본문 | text-neutral-700 |
| 보조 | text-neutral-500 |
| 비활성, "—" | text-neutral-400 |

### 데이터/시맨틱 색상
| 용도 | 값 |
|------|------|
| 포인트(링크, 강조, 활성 메뉴, 순이익 선) | text-blue-700 / #1d4ed8 |
| 부정(손실, 품절, 감소, 음수) | text-red-600 |
| 주의(품절 위험, 추정값) | text-orange-700 |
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
```

### 입력 필드
```
rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600
```

### 표
```
table:  w-full text-sm
thead:  bg-neutral-50 text-left text-xs font-medium text-neutral-500
td:     border-t border-neutral-100 px-3 py-2
숫자:   text-right tabular-nums
강조 행(근거로 이동한 행): bg-blue-50
```
- 표 바깥은 `overflow-x-auto`로 감싸 좁은 화면에서 가로로 스크롤한다.
- 긴 상품명은 `truncate`로 자르고 `title` 속성에 전체 이름을 넣는다.

### 배지
```
rounded px-1.5 py-0.5 text-xs font-medium
손실·품절: bg-red-50 text-red-700 / 위험·추정: bg-orange-50 text-orange-700 / 정상·실제: bg-emerald-50 text-emerald-700
```

### 용어 툴팁
- ACoS, 손익분기 ACoS, 순이익(환불 제외), 소진 예상일 같은 용어에 점선 밑줄(`underline decoration-dotted underline-offset-2`)을 긋고 한 줄 설명을 붙인다.
- 마우스를 올릴 때와 키보드로 포커스할 때 모두 보인다.

### 근거로 이동
- 확인 필요 목록의 항목을 누르면 해당 화면의 SKU 행으로 이동해 스크롤하고, 그 행을 강조한다(해시 링크 규칙은 `docs/PRD.md`).

## 레이아웃
- 데스크톱: 왼쪽 사이드바(w-56, 메뉴 5개: 개요, SKU 성과, 재고·발주, 주간 리포트, 데이터) + 본문(max-w-6xl, px-6 py-6).
- 폭 768px 미만: 사이드바 대신 위쪽 가로 메뉴. 개요의 KPI는 2열, 나머지 카드와 섹션은 1열로 쌓는다(데스크톱 KPI는 4열).
- 정렬: 좌측 정렬이 기본이다. 중앙 정렬은 쓰지 않는다.
- 간격: 카드 그리드 gap-4, 섹션 간 space-y-6.

## 타이포그래피
| 용도 | 스타일 |
|------|--------|
| 페이지 제목 | text-xl font-semibold text-neutral-900 |
| 섹션·카드 제목 | text-sm font-medium text-neutral-500 |
| KPI 숫자 | text-2xl font-semibold tabular-nums text-neutral-900 |
| 본문 | text-sm text-neutral-700 leading-relaxed |

## 차트
- 개요 화면에 주별 매출·순이익 추세 차트 하나(최근 12주)만 둔다. 나머지는 모두 표로 보여 준다.
- 매출은 중립색 막대, 순이익은 포인트 색 선. 격자는 가로선만 옅게(neutral-200), 범례는 위쪽, 툴팁 숫자는 `lib/format` 형식.
- `recharts`는 브라우저에서만 불러온다(`next/dynamic`, `ssr: false`).

## 애니메이션
- 색 전환(`transition-colors`)만 허용한다.
- 그 외 모든 애니메이션 금지.

## 아이콘
- 쓰지 않는 것이 기본이다. 필요하면 SVG 인라인, strokeWidth 1.5.
- 아이콘 컨테이너(둥근 배경 박스)로 감싸지 않는다. 이모지는 쓰지 않는다.

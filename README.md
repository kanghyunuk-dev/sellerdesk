# SellerDesk · 셀러 운영 대시보드

🔗 **[https://sellerdesk-six.vercel.app](https://sellerdesk-six.vercel.app)**

> 가입이나 로그인 없이 링크를 열면 가상 브랜드 샘플 데이터(상품 12개, 90일치)로 모든 화면을 바로 볼 수 있습니다. 올린 데이터는 서버로 가지 않고 쓰는 사람의 브라우저에만 저장됩니다.

아마존 미국과 쿠팡 로켓배송에서 파는 셀러 운영팀을 위한 대시보드이자 주간 리포트 자동화 도구입니다. 판매·광고·정산·재고·발주 CSV를 올리면 SKU별 마진, 광고 효율, 재고·발주 상태를 계산해 보여 주고, 주간 리포트를 엑셀과 메신저용 글로 만들어 줍니다. 리포트에는 Gemini가 쓴 원인 해석 코멘트를 붙일 수 있습니다. Next.js(TypeScript) 한 프로젝트로 화면과 AI API를 만들고 Vercel에 배포한 개인 프로젝트입니다.

## 목차

- [개발 동기](#개발-동기)
- [기술 스택](#기술-스택)
- [주요 기능](#주요-기능)
- [아키텍처](#아키텍처)
- [데이터 흐름](#데이터-흐름)
- [폴더 구조](#폴더-구조)
- [API 개요](#api-개요)
- [기술적 의사결정 / 트러블슈팅](#기술적-의사결정--트러블슈팅)
- [실행 방법](#실행-방법)
- [배포 범위](#배포-범위)
- [개선사항](#개선사항)

## 개발 동기

아마존과 쿠팡에 함께 파는 셀러 운영팀은 매주 셀러센트럴과 쿠팡에서 받은 판매·광고·재고 파일을 엑셀로 모아 마진과 발주를 계산하고 보고서를 만듭니다. 이 반복 작업을 CSV 업로드 한 번으로 줄이고, 품절과 광고 손실을 놓치지 않게 하는 도구를 만들고 싶었습니다.

처음부터 **숫자는 코드가 계산하고 테스트로 보장하며, AI는 설명만 한다**는 원칙을 세웠습니다. 화면과 리포트의 수치는 모두 순수 함수로 계산하고, AI 코멘트에는 틀린 숫자나 SKU가 섞이지 않도록 검사 규칙을 만든 뒤 실제 호출 결과를 모아 측정하며 고쳤습니다.

개발은 AI 코딩 에이전트(Claude Code, Codex)와 함께 진행했습니다. 기획 문서(PRD, 계산 규칙, 아키텍처, 결정 기록)를 먼저 확정하고 기능을 작은 단위로 나눠 테스트부터 쓰게 했으며, 모든 변경은 CI·코드 리뷰·브라우저 확인을 거쳐 반영하고 판단이 필요한 문제는 제가 직접 정했습니다.

## 기술 스택

<div align="center">

<b>Frontend · App</b><br/>
<img src="https://img.shields.io/badge/Next.js%2016-000000?style=for-the-badge&logo=nextdotjs&logoColor=white">
<img src="https://img.shields.io/badge/React%2019-61DAFB?style=for-the-badge&logo=react&logoColor=black">
<img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white">
<img src="https://img.shields.io/badge/Tailwind%20CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white">
<br/><br/>

<b>Data</b><br/>
<img src="https://img.shields.io/badge/PapaParse-5A5A5A?style=for-the-badge">
<img src="https://img.shields.io/badge/IndexedDB%20(idb--keyval)-5A5A5A?style=for-the-badge">
<img src="https://img.shields.io/badge/Recharts-22B5BF?style=for-the-badge">
<img src="https://img.shields.io/badge/ExcelJS-217346?style=for-the-badge">
<img src="https://img.shields.io/badge/Zod-3E67B1?style=for-the-badge&logo=zod&logoColor=white">
<br/><br/>

<b>AI</b><br/>
<img src="https://img.shields.io/badge/Google%20Gemini-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white">
<br/><br/>

<b>Test</b><br/>
<img src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white">
<img src="https://img.shields.io/badge/Testing%20Library-E33332?style=for-the-badge&logo=testinglibrary&logoColor=white">
<br/><br/>

<b>DevOps</b><br/>
<img src="https://img.shields.io/badge/Git-F05032?style=for-the-badge&logo=git&logoColor=white">
<img src="https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white">
<img src="https://img.shields.io/badge/GitHub%20Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white">
<img src="https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white">

</div>

## 주요 기능

### 개요
직전 완성 주의 KPI 4개(매출·순이익·마진율·광고비, 전주 대비), 규칙 기반 3줄 요약, 확인 필요 목록(품절 > 품절 위험 > 광고 손실 > 쿠팡 미납), 최근 12주 매출·순이익 추세. 확인 필요 항목의 [근거 →]를 누르면 근거가 되는 행으로 이동해 강조합니다.

<img src="docs/screenshots/overview.png" width="800" alt="개요 화면" />

### SKU 성과
SKU별 아마존·쿠팡 매출, 순이익, 마진율, 광고비, ACoS, 손익분기 ACoS, 상태. 용어에는 계산식 툴팁이 있고, 아래에 아마존 정산 요약을 보여 줍니다. 캡처는 개요의 "광고 손실" 근거로 이동해 해당 행이 강조된 모습입니다.

<img src="docs/screenshots/sku.png" width="800" alt="SKU 성과 화면" />

### 재고·발주
재고가 버티는 일수(소진 예상일)를 리드타임 + 안전재고와 비교해 품절 위험을 판단하고, 품절·품절 위험 SKU의 발주 추천 수량(MOQ 반영)을 계산합니다. 아래에는 쿠팡 발주 중 아직 입고되지 않은 미납 건을 보여 줍니다.

<img src="docs/screenshots/inventory.png" width="800" alt="재고·발주 화면" />

### 주간 리포트
결론(전주 대비 성과와 결정할 일 개수), ① 3줄 요약, ② 결정할 일(발주·광고 축소·쿠팡 미납), ③ 전주 대비 KPI, ④ SKU 상세 순서로 자동으로 만듭니다. [엑셀 다운로드] 한 번으로 요약·결정할 일·KPI·SKU 상세 시트가 든 엑셀 파일을 받습니다.

<img src="docs/screenshots/report.png" width="800" alt="주간 리포트 화면" />

### AI 코멘트
버튼을 누르면 Gemini가 이번 주 실적의 원인 해석과, 가장 급한 할 일(최대 3개)이 지금 급한 이유를 씁니다. 할 일의 순서·SKU·수량은 코드가 정해 붙이고, 응답에 입력에 없는 숫자가 있으면 버리고 다시 부릅니다. 상품명은 서버로 보내지 않고 브라우저에서 SKU 옆에 붙입니다.

<img src="docs/screenshots/ai-comment.png" width="800" alt="AI 코멘트" />

### 메신저용 글
표·제목 기호 없이 `[제목]`과 `- ` 목록으로 쓴 리포트 글입니다. 첫 줄이 결론이라 메신저에 붙여 넣어도 바로 읽힙니다. AI 코멘트를 만들었으면 함께 들어갑니다.

<img src="docs/screenshots/messenger.png" width="800" alt="메신저용 글" />

### 데이터
표준 양식 CSV 여러 개를 한 번에 올립니다. 파일마다 인코딩(UTF-8·EUC-KR)과 종류를 판별하고, 정상 행은 바로 반영하며 잘못된 파일·행은 결과 카드에 이유와 함께 보여 줍니다. 빈 양식·샘플 CSV 내려받기, 설정(환율, 안전재고 일수, 목표 보유일), 내 데이터 지우기도 이 화면에 있습니다.

<img src="docs/screenshots/data.png" width="800" alt="데이터 화면" />

### 반응형

좁은 화면에서는 사이드바가 위쪽 가로 메뉴로 바뀌고, 카드는 1~2열로 쌓이며, 표는 가로로 스크롤됩니다.

| 개요 | SKU 성과 | 주간 리포트 |
|---|---|---|
| <img src="docs/screenshots/overview-mobile.png" width="220" alt="개요 모바일" /> | <img src="docs/screenshots/sku-mobile.png" width="220" alt="SKU 성과 모바일" /> | <img src="docs/screenshots/report-mobile.png" width="220" alt="주간 리포트 모바일" /> |

## 아키텍처

서버 DB가 없습니다. 계산은 모두 브라우저에서 `src/lib`의 순수 함수로 하고, 데이터와 설정은 IndexedDB에 레코드 하나로 저장합니다. 서버는 AI 코멘트 API 하나뿐이며, Gemini API 키는 서버 환경변수에만 둡니다. PR마다 GitHub Actions가 lint·build·test를 돌리고, 머지되면 버전 태그를 자동으로 붙입니다. Vercel은 PR마다 미리보기를, `main`에 머지되면 운영 배포를 만듭니다.

```mermaid
flowchart TB
    User(["운영 담당자"])
    Gemini["Google Gemini API"]

    subgraph Browser["브라우저"]
        Pages["화면 5개<br/>개요 · SKU 성과 · 재고·발주 · 주간 리포트 · 데이터"]
        Provider["DataProvider<br/>앱 상태 하나"]
        Lib["src/lib 순수 함수<br/>CSV 가져오기 · 계산 · 리포트 · 엑셀 · 메신저 글"]
        IDB[("IndexedDB<br/>데이터 · 설정")]
    end

    subgraph Vercel["Vercel"]
        Route["POST /api/report/comment<br/>입력 검증 · 응답 검사 · 1회 재시도"]
    end

    subgraph GH["GitHub"]
        Repo[("Repository")]
        Actions["GitHub Actions<br/>CI · 버전 태그"]
    end

    User --> Pages
    Pages <--> Provider
    Provider --> Lib
    Provider <--> IDB
    Pages -->|"집계 수치 + SKU 코드"| Route
    Route <-->|"서버 환경변수의 키"| Gemini
    Repo -->|"PR · 머지"| Actions
    Repo -->|"PR → 미리보기 / main → 운영"| Vercel
```

## 데이터 흐름

화면은 계산 진입점 `computeDashboard` 하나가 만든 결과(`model`)를 그리기만 합니다. 그래서 개요, SKU 성과, 리포트, 엑셀, 메신저용 글의 숫자가 항상 같습니다.

```mermaid
flowchart LR
    CSV["CSV 6종<br/>UTF-8 · EUC-KR"] --> Import["importFile<br/>인코딩 · 양식 판별 · 행 검증"]
    Import --> Apply["applyImport<br/>같은 종류는 통째로 교체"]
    Apply --> Store[("IndexedDB")]
    Sample["generateSample<br/>가상 브랜드 90일"] --> Compute
    Apply --> Compute["computeDashboard"]
    Store -.->|"다음에 열 때"| Compute
    Compute --> Model["model<br/>KPI · SKU 행 · 발주 · 확인 필요 · 리포트 · 추세"]
    Model --> Screens["화면"]
    Model --> Excel["toWorkbook<br/>엑셀"]
    Model --> Msg["toMarkdown<br/>메신저용 글"]
    Model --> AiIn["toAiInput<br/>표시 글로 바꾼 집계 수치"]
    AiIn --> API["/api/report/comment"]
    API --> Check["숫자 검사 · 할 일 줄 검사<br/>할 일 줄 머리 붙이기"]
    Check --> Names["withProductNames<br/>브라우저에서 상품명 붙이기"]
```

표준 양식은 6종입니다. 열과 값 규칙, 계산 공식과 경계값은 [`docs/DATA_SPEC.md`](docs/DATA_SPEC.md)에 있습니다.

| 양식 | 주요 열 |
|---|---|
| 상품 마스터 | sku, name, 공장 단가, 아마존·쿠팡까지 운송비, 리드타임, MOQ, 판매 수수료율, FBA 수수료, 쿠팡 공급가 |
| 아마존 판매 | date, sku, units_ordered, ordered_product_sales_usd |
| 아마존 광고 | date, sku, spend_usd, sales_usd |
| 아마존 정산 | settlement_id, posted_date, sku, amount_type, amount_usd |
| 재고 | snapshot_date, sku, available, inbound |
| 쿠팡 발주·입고 | po_id, sku, confirmed_qty, received_qty, expected_date, received_date |

주요 계산:
- 기준일은 오늘이 아니라 올린 판매·광고 데이터의 마지막 날짜이고, 모든 화면은 기준일 직전의 완성된 주(월~일)를 전주와 비교합니다.
- 순이익 = 판매액 − 수수료 − 광고비 − 원가(공장 단가 + 운송·관세). 환불은 차감하지 않습니다.
- 쿠팡 로켓배송은 쿠팡이 물건을 사 가는 직매입이라 매출 = 공급가 × 입고 수량입니다. 매출이 입고된 주에만 잡히므로 결론과 3줄 요약에는 전체 증감 옆에 아마존 증감을 함께 씁니다.
- ACoS가 손익분기 ACoS보다 크면 광고 손실입니다.
- 소진 예상일(재고 ÷ 일평균 수요)이 리드타임 + 안전재고 일수보다 짧으면 품절 위험입니다. 발주 추천 수량은 품절·품절 위험 SKU에만 계산하며, 리드타임 + 목표 보유일 동안의 수요에서 재고(입고 예정 포함)를 뺀 값이고, MOQ보다 작으면 MOQ입니다.
- 0으로 나누는 등 계산할 수 없는 값은 `null`이고 화면에는 "—"로 표시합니다.

## 폴더 구조

```
sellerdesk/
├── src/
│   ├── app/                         # 페이지 5개, error·global-error
│   │   └── api/report/comment/      # 유일한 서버 API: 집계 수치 → Gemini AI 코멘트
│   ├── components/                  # 표, KPI 카드, 차트, 업로드 등 UI. DataProvider가 유일한 React 상태
│   ├── lib/                         # 순수 TypeScript. react·next import 금지(ESLint로 강제)
│   │   ├── import/                  # CSV 읽기와 검증(예외를 던지지 않고 결과 객체로)
│   │   ├── metrics/                 # 마진·광고·발주 계산, 날짜 헬퍼, 환율 환산
│   │   ├── report/                  # 주간 리포트, 엑셀, 메신저용 글, AI 입력·응답 검사
│   │   ├── sample/                  # 가상 브랜드 샘플과 빈 양식 CSV
│   │   ├── store.ts                 # 브라우저 저장(idb-keyval)
│   │   └── format.ts                # 금액·비율 표시
│   ├── services/gemini.ts           # Gemini 호출(server-only)
│   └── types/                       # 도메인 타입
├── docs/                            # 기획·설계 문서, 스크린샷
└── .github/workflows/               # CI, 버전 태그
```

## API 개요

| Method | Endpoint | 설명 |
|---|---|---|
| POST | `/api/report/comment` | 주간 리포트의 집계 수치로 AI 코멘트 만들기 |

- **요청**: `toAiInput`이 만든 JSON(16KB 이하). 이번 주·전주 KPI 6행, 최근 6주 채널별 추세, 순이익이 많이 바뀐 SKU 최대 5개, 할 일 최대 3개. 값은 모두 화면 표기 글(`24,825,330원`, `65.0%`)이고, zod `.strict()`로 정한 키와 값 모양만 받습니다.
- **처리**: Gemini 호출 → 기호·빈 줄 정리 → 입력에 없는 숫자 검사 → 할 일 줄 검사 → 할 일 줄 머리 붙이기. 일시적인 실패(5xx, 시간 초과)나 검사 실패는 한 번 다시 부릅니다(첫 시도 12초, 전체 27초 안).
- **응답**

| 상태 | 본문 | 경우 |
|---|---|---|
| 200 | `{ comment }` | 성공 |
| 400 | `{ error: 'invalid_input' }` | 본문이 16KB를 넘거나, JSON이 아니거나, 정한 키·값 모양이 아님 |
| 502 | `{ error: 'ai_unavailable' }` | 키·모델이 설정되지 않음, 두 번 모두 실패. 원인은 서버 로그에만 남김 |

## 기술적 의사결정 / 트러블슈팅

개발하면서 실제로 부딪힌 문제와 그렇게 정한 이유입니다. 결정 기록 전체는 [`docs/ADR.md`](docs/ADR.md), 규칙과 그 이유는 [`docs/DATA_SPEC.md`](docs/DATA_SPEC.md)·[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)에 있습니다.

1. 숫자는 코드가, AI는 설명만 — 입력에 없는 숫자가 나오면 버림
2. AI가 비슷한 SKU를 바꿔 씀 — 할 일 줄 머리는 코드가 씀
3. 격주 쿠팡 입고를 "성장"으로 해석 — 예시 문장 대신 코드가 센 사실을 넣음
4. AI 모델은 측정해서 고름 — `gemini-3.5-flash-lite`
5. Gemini 무료 티어 호출의 약 10% 실패 — 서버에서 1회 재시도와 시간 예산
6. AI 입력 칸으로 지시문을 넣을 수 없게 — 값 모양 검증, 상품명은 서버로 보내지 않음
7. 서버 DB 없이 IndexedDB 하나
8. 소진 예상일이 27.999…일 — 부동소수점 오차로 품절 위험 판정이 바뀜
9. 원가를 모르는 채널 — 순이익을 채널별로 계산하고 모르는 채널만 뺌
10. 짝이 맞지 않는 따옴표 뒤의 행이 조용히 사라짐
11. 잘못된 바이트 하나에 파일 전체가 깨짐 — UTF-8·EUC-KR 엄격 해석 3단계
12. 저장 데이터가 깨졌을 때 샘플이 내 데이터처럼 보임

<details>
<summary><b>펼쳐서 자세히 보기</b></summary>

### 1. 숫자는 코드가, AI는 설명만
AI가 계산하거나 지어낸 숫자가 코멘트에 섞이면 화면 표와 어긋납니다. 숫자는 코드가 화면 표기 글(`24,825,330원`, `65.0%`)로 만들어 보내고, AI에게는 옮겨 쓰기만 하게 했습니다. 응답의 숫자를 모두 뽑아 입력에 있는지 확인하고(`findUnknownNumbers`), 없는 숫자가 있으면 그 응답을 버리고 다시 부릅니다. 이 검사는 자리를 잘못 옮긴 숫자까지는 잡지 못해서, 코멘트 아래에 "AI 생성 · 수치는 위 표 기준"을 함께 보여 줍니다.

### 2. AI가 비슷한 SKU를 바꿔 씀
할 일 순서를 AI에 맡기면 매번 달랐고, 순서를 정해 줘도 `OF-LAM20` 자리에 `OF-LAM100`처럼 비슷한 SKU를 잘못 썼습니다. 번호 줄의 순서·SKU·할 일 이름·수량(`1. OF-LAM20 1,468개 발주 —`)은 코드가 붙이고 AI는 지금 급한 이유만 쓰게 바꾸자 시험 16번 모두 맞았습니다. 품절 전망("입고 예정 재고가 제때 들어오고 바로 발주해도 약 31일간 품절")이나 광고 손실액처럼 AI가 계산해야 하던 값도 코드가 만들어 줍니다. AI가 쓴 줄이 정한 형식과 다르면(`actionLinesMatch`) 버리고 다시 부릅니다.

### 3. 격주 쿠팡 입고를 "성장"으로 해석
샘플의 쿠팡 매출은 2주마다 입고된 주에만 잡히는데, AI는 이를 "쿠팡 새 매출로 매출 성장"이라고 해석했습니다. 지시문에 예시 문장을 넣어 보니 AI가 그대로 베껴, 쿠팡 매출이 매주 있는 데이터에도 "입고 따라 오르내리는 흐름"이라고 썼습니다(3번 중 2번). 데이터에 따라 맞는 말이 달라지는 사실은 예시 문장으로 주지 않고, 추세를 채널별로 나눠 보내며 쿠팡 매출이 있던 주 수를 코드가 세어(`coupang_weeks: 최근 6주 중 3주`) 넣었습니다. 그 뒤 14번 모두 맞게 썼습니다.

### 4. AI 모델은 측정해서 고름
같은 지시와 입력으로 모델마다 여러 번 호출해 시간과 성공률을 비교했습니다. 생각 단계가 있는 `gemini-3.5-flash`는 15초를 넘겼고, `gemini-3.8-flash`와 `gemini-4-hydrogen`은 무료 티어에서 503·504가 잦았습니다. `gemini-3.6-flash`는 생각 단계를 낮추면 2초 안에 답했지만 입력에 없는 말을 더 붙였습니다. 매번 1~2초에 짧고 정확하게 답한 `gemini-3.5-flash-lite`를 쓰고, 모델 이름은 환경변수로 바꿀 수 있게 했습니다.

### 5. Gemini 무료 티어 호출의 약 10% 실패
시험 호출의 약 10%가 503·504로 실패하거나 15초를 넘겼습니다. 라우트가 다시 해 볼 수 있는 실패(5xx, 시간 초과, 빈 응답, 숫자·할 일 줄 검사 실패)에 한해 한 번 더 부릅니다. 429(한도 초과)처럼 4xx는 다시 해도 같으므로 부르지 않습니다. 첫 시도는 12초, 두 시도를 합쳐 27초 안에 끝나게 하고, 서버 함수 제한은 30초, 브라우저는 35초로 둬서 서버의 답이 항상 먼저 오게 했습니다. 실패한 시도는 원인 종류만 서버 로그에 남기고 키·입력·응답 전문은 남기지 않습니다.

### 6. AI 입력 칸으로 지시문을 넣을 수 없게
로그인이 없는 공개 API라 누구나 본문을 보낼 수 있습니다. zod `.strict()`로 정한 키만 받고, 값은 화면 표기 모양(숫자·단위·증감 글, 30자 이하)이 아니면 400으로 거절해 값 칸에 지시문을 넣어 보낼 수 없게 했습니다. AI에는 집계 수치와 SKU 코드만 보내고, 상품명은 브라우저에서 응답의 SKU 뒤에 붙입니다. AI 출력과 사용자 값은 텍스트로만 렌더링하고(`dangerouslySetInnerHTML` 금지, ESLint로 강제), 엑셀에는 수식 셀을 쓰지 않습니다.

### 7. 서버 DB 없이 IndexedDB 하나
로그인 없이 링크로 여는 사내 도구라 서버 DB를 두지 않았습니다. 데이터와 설정은 `idb-keyval`로 IndexedDB에 레코드 하나(`{v: 1, dataset, settings}`)만 저장하고, 저장 코드는 `src/lib/store.ts` 한 곳에 모았습니다. 원본 데이터가 브라우저 밖으로 나가지 않고, 새로고침이나 다음 날에도 남습니다. 대신 다른 PC와 데이터가 공유되지 않아서, 팀 공유는 엑셀과 메신저용 글로 합니다.

### 8. 소진 예상일이 27.999…일
코드 리뷰에서 소진 예상일 계산의 부동소수점 오차를 찾았습니다. `재고 ÷ (28일 판매량 ÷ 28)`로 두 번 나누면 재고 9개, 28일 판매량 9개일 때 28이 아니라 `27.999999999999996`이 나옵니다. 기준 일수(리드타임 + 안전재고)가 28일이면 실제로는 같은 값인데 "품절 위험"으로 바뀝니다. `재고 × 28 ÷ 28일 판매량`으로 한 번에 나누게 바꾸고 경계값 테스트를 넣었습니다. 원화 환산(`toKrw`)도 소수 6자리에서 오차를 정리한 뒤 0.5원을 0에서 먼 쪽으로 반올림합니다.

### 9. 원가를 모르는 채널
쿠팡 공급가가 빈 SKU를 순이익 계산에서 통째로 빼자, 아마존 이익까지 빠지는데 경고 문장은 쿠팡 몫만 빠진 것처럼 읽혔습니다. 순이익을 아마존·쿠팡 채널별로 계산하고 모르는 채널만 빼도록 바꿨습니다. 마진율의 분모도 이익을 계산한 채널의 매출로 맞추고, 표에는 "쿠팡 제외", 엑셀에는 비고 열로 빠진 채널을 알려 줍니다.

### 10. 짝이 맞지 않는 따옴표 뒤의 행이 조용히 사라짐
CSV에 닫히지 않은 따옴표가 있으면 그 뒤의 행이 한 칸으로 합쳐져 오류 없이 사라지고, 남은 일부 행으로 기존 데이터가 교체됐습니다. 이런 파일은 전체를 반영하지 않고 "n행에 짝이 맞지 않는 따옴표가 있습니다"라고 알려 주게 바꿨습니다. `12,5`처럼 쉼표를 소수점으로 쓴 값도 숫자를 잘못 읽지 않도록 행 오류로 처리하고, 쉼표는 천 단위 구분일 때만 받습니다.

### 11. 잘못된 바이트 하나에 파일 전체가 깨짐
처음에는 UTF-8로 읽다 실패하면 EUC-KR로 다시 읽었는데, UTF-8 파일에 잘못된 바이트가 하나만 있어도 파일 전체가 EUC-KR로 읽혀 한글이 모두 깨졌습니다. UTF-8과 EUC-KR 모두 엄격하게 해석하고, 둘 다 실패하면 UTF-8로 읽되 깨진 글자만 대체 문자로 남기도록 3단계로 바꿨습니다. 브라우저 내장 `TextDecoder`만 써서 패키지를 늘리지 않았습니다.

### 12. 저장 데이터가 깨졌을 때 샘플이 내 데이터처럼 보임
저장된 데이터를 읽지 못하면 처음 방문처럼 샘플을 보여 주는 안이 있었지만, 그러면 샘플 숫자를 내 데이터로 오해할 수 있습니다. `load()`가 `empty`·`invalid`·`ok`를 나눠 돌려주게 하고, `invalid`면 샘플 없이 빈 데이터로 시작해 "저장된 데이터를 읽지 못했습니다. 데이터 화면에서 파일을 다시 올려 주세요"라고 안내합니다. 레이아웃에서 난 오류는 `error.tsx`가 잡지 못해 `global-error.tsx`를 두고, 두 오류 화면 모두 [저장 데이터 지우기]로 복구할 수 있게 했습니다.

</details>

## 실행 방법

### 로컬

Node.js 22(22.22.2 이상), 24(24.15.0 이상) 또는 26 이상이 필요합니다.

```bash
npm install
cp .env.example .env.local   # AI 코멘트를 쓸 때만 채운다
npm run dev                  # http://localhost:3000
```

`.env.local`:

```bash
GEMINI_API_KEY=              # Google AI Studio에서 발급한 키
GEMINI_MODEL=gemini-3.5-flash-lite
```

키가 없어도 AI 코멘트를 뺀 모든 기능과 build·test는 동작합니다. API 키에는 `NEXT_PUBLIC_`를 붙이지 않고, `.env*` 파일은 커밋하지 않습니다(`.env.example`만 빈 값으로 커밋).

```bash
npm run lint    # ESLint
npm run test    # Vitest
npm run build   # 프로덕션 빌드
```

### 배포 (Vercel)

저장소를 Vercel에 연결하면 PR마다 미리보기가, `main`에 머지되면 운영 배포가 만들어집니다. Vercel 환경변수(Production·Preview)에 `GEMINI_API_KEY`와 `GEMINI_MODEL`을 넣습니다. Gemini 무료 티어는 입력을 Google 제품 개선에 쓸 수 있으므로, 실제 판매 데이터로 AI 코멘트를 쓸 때는 유료 티어 키를 씁니다.

## 배포 범위

- 샘플 데이터와 개요(KPI, 3줄 요약, 확인 필요, 12주 추세 차트)
- SKU 성과(순이익·마진율·ACoS·손익분기 ACoS, 채널별 순이익)와 정산 요약
- 재고·발주(소진 예상일, 품절 위험, 발주 추천 수량, 쿠팡 미납)
- 주간 리포트(결론, 3줄 요약, 결정할 일, 전주 대비 KPI, SKU 상세), 엑셀 다운로드, 메신저용 글 복사
- CSV 업로드(표준 양식 6종, UTF-8·EUC-KR, 행 오류 안내), 빈 양식·샘플 CSV, 설정, 내 데이터 지우기
- Gemini AI 코멘트(원인 해석, 할 일 이유, 숫자·할 일 줄 검사, 1회 재시도)
- 모바일 화면(390px)
- GitHub Actions CI(lint·build·test), 버전 태그 자동화, Vercel 배포

## 개선사항

- 셀러센트럴·쿠팡 원본 리포트의 열 이름 자동 매칭, xlsx 업로드
- 서버 DB와 로그인: 팀 데이터 공유, 주별 누적 이력, 자동 수집·발송
- 정산서로 실제 수수료 구하기와 정산 대조, 정산일 환율
- AI API 호출 횟수 제한, 보안 헤더와 CSP
- AI 코멘트 모델 재평가(생각 단계를 낮춘 상위 모델)
- 아마존 유럽·일본, 쿠팡 로켓그로스 등 채널 확장

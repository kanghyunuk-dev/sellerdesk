# Architecture Decision Records

## 철학
빠른 배포가 최우선이다. 숫자는 코드로 계산하고 테스트로 보장한다. AI에는 설명만 맡긴다. 2차에 쓸 확장은 미리 만들지 않는다.

---

### ADR-001: Next.js(App Router) + TypeScript strict + Tailwind, Vercel 배포
**결정**: Next.js 16 App Router, TypeScript strict, Tailwind CSS, Vitest. Vercel 무료 플랜에 배포한다.
**이유**: 하네스(TDD 가드, lint·build·test 훅)가 이 스택을 기준으로 만들어져 있고, 무료로 배포할 수 있다.
**트레이드오프**: 서버 기능은 AI 라우트 하나만 쓰므로 Next.js의 서버 기능 대부분을 쓰지 않는다.

### ADR-002: 서버 DB 없이 브라우저에서만 처리
**결정**: 데이터는 브라우저 메모리에서 계산하고, `idb-keyval`로 IndexedDB에 레코드 1개(`{v: 1, dataset, settings}`)만 저장한다. 저장 코드는 `src/lib/store.ts` 한 곳에만 둔다.
**이유**: 로그인 없이 링크만 열면 동작한다. 원본 데이터가 브라우저 밖으로 나가지 않는다.
**트레이드오프**: 공유, 누적 이력, n8n 자동화는 2차에 서버 DB와 로그인을 붙인 뒤 가능하다.

### ADR-003: 표준 양식 CSV 6종, 종류별 통째 교체
**결정**: CSV·TSV(UTF-8, EUC-KR)로 표준 양식 6종(`docs/DATA_SPEC.md`)을 받는다. 같은 종류의 파일을 올리면 그 종류의 데이터를 통째로 교체한다.
**이유**: 실제 리포트 형식은 공개 자료로 다 확인할 수 없다. 교체 방식은 병합 키와 중복 처리가 필요 없다.
**트레이드오프**: 실제 파일은 양식에 맞게 옮겨 붙여야 하고, 누적 이력이 남지 않는다. 실제 형식은 2차에 컬럼 별칭으로 추가한다.

### ADR-004: 쿠팡은 로켓배송 직매입
**결정**: 쿠팡 매출 = 공급가 × 입고 수량. 발주·입고 파일 하나만 받는다.
**이유**: 직매입에서 공급사 매출은 쿠팡이 사 간 만큼이다. 소비자 판매가와 관계없다.
**트레이드오프**: 쿠팡 광고와 로켓그로스는 2차로 미룬다.

### ADR-005: 금액·날짜·기준일 규칙
**결정**: 금액은 숫자로 두고 필드명에 통화 접미사(`_usd`, `_krw`)를 붙인다. KRW 환산은 `toKrw`에서만 한다. 날짜는 `YYYY-MM-DD` 문자열이다. 기준일은 판매·광고 데이터의 마지막 날짜이고, 리포트는 완성된 주(월~일) 단위다.
**이유**: 통화가 섞이지 않는다. 시간대 문제가 없다. 날짜가 고정된 샘플도 시간이 지나 비지 않는다.
**트레이드오프**: 환율은 설정값 하나만 쓴다(정산일 환율은 2차).

### ADR-006: 순수 함수 계산, 진입점 하나, Context 하나
**결정**: 계산은 `src/lib`의 순수 함수로만 한다(0으로 나누면 `null`). 화면은 `computeDashboard` 하나만 호출하고, React 상태는 `DataProvider` 하나에 둔다.
**이유**: 테스트하기 쉽고, 화면마다 숫자가 어긋나지 않는다.
**트레이드오프**: 데이터가 커지면 전체를 다시 계산하는 비용이 있다. MVP 규모(수만 행)에서는 문제없다.

### ADR-007: AI는 Gemini 무료 티어, 버튼으로 생성
**결정**: `src/services/gemini.ts`(`server-only`)가 Gemini를 호출한다. 리포트의 버튼을 눌렀을 때만 만들고, 집계 수치와 SKU 코드만 보낸다. 실패해도 규칙 요약은 그대로 남는다.
**이유**: 비용이 0원이고, 실제로 동작하는 AI를 보여 줄 수 있다.
**트레이드오프**: 무료 티어에서는 입력이 Google 제품 개선에 쓰일 수 있어 실데이터에는 유료 티어가 필요하다. 호출 제한이 없어 쿼터가 소진되면 AI 코멘트만 실패한다.

### ADR-008: 보안은 최소선
**결정**: API 키는 서버 환경변수에만 둔다(키가 없어도 build·test 통과). `.env*`는 gitignore에 넣는다(`.env.example`만 커밋). 사용자 값과 AI 출력은 텍스트로만 렌더링하고, 엑셀에는 수식 셀을 쓰지 않는다.
**이유**: 인증도 쿠키도 없는 데모라서 실제 위험은 키 유출과 XSS 정도다.
**트레이드오프**: 보안 헤더, CSP, 호출 제한은 2차로 미룬다.

---

**의존성**: 런타임 `next` `react` `react-dom` `papaparse` `idb-keyval` `recharts` `exceljs`(동적 import) `zod` `@google/genai` `server-only` / 개발 `typescript` `tailwindcss` `eslint` `eslint-config-next` `vitest` `@vitejs/plugin-react` `jsdom` `@testing-library/react` `@testing-library/jest-dom` `@testing-library/user-event`. 여기에 필요한 `@types/*`와 `@tailwindcss/postcss`는 포함한다. 이 밖의 패키지는 추가하지 않는다.

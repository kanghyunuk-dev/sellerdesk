# 데이터 명세

> SellerDesk의 **표준 양식**이다. 실제 아마존·쿠팡 리포트를 단순화한 것이며, 실제 형식(컬럼 별칭)은 2차에 추가한다.

## 데이터 규칙
- 금액: 숫자, 필드명에 통화 접미사. KRW 환산은 `toKrw(usd, fx)`에서만 하고 원 단위로 반올림한다.
- 표시: 원화 `1,234,567원`, 달러 `$1,234.56`, 비율 소수 1자리 `31.2%`, 일수 `50일`, `null`은 `—`.
- 날짜: `YYYY-MM-DD` 문자열. 한 주는 월요일~일요일.
  - **기준일** = `amazon_sales.date`와 `amazon_ads.date` 중 가장 늦은 날. 정산일·발주일·재고 스냅샷일은 넣지 않는다.
  - **직전 완성 주** = 기준일이 일요일이면 그 주, 아니면 그 앞 주. 기간 프리셋 `last_week`는 이 주, `last_4_weeks`는 이 주로 끝나는 4주, `all`은 가장 이른 판매·광고 날짜~기준일.
- 업로드: 같은 종류는 통째로 교체한다. 한 번에 같은 종류 파일을 여러 개 올리면 그 행들을 이어 붙여 교체한다.
- 설정 기본값과 범위: 환율 1,400(500~3,000), 안전재고 14일(0~90), 목표 보유일 60일(7~180). 범위 밖이면 저장하지 않고 사유를 보여 준다.

## 표준 양식 6종
`?`가 붙은 컬럼은 선택이다(열이 없거나 값이 비면 `null`). 나머지는 필수(열이 없으면 그 종류로 인식하지 않고, 값이 비면 행 오류).

| 종류 (`FileKind`, 한글명) | 컬럼 |
|---|---|
| `products` 상품 마스터 | sku, name, category?, unit_cost_krw?(공장 단가), amazon_landing_cost_krw?(아마존 창고까지 1개당 운송·관세), coupang_inbound_cost_krw?(쿠팡 센터까지 1개당 운송), lead_time_days?, moq?, amazon_price_usd?, amazon_referral_rate?, amazon_fba_fee_usd?, coupang_supply_price_krw? |
| `amazon_sales` 아마존 판매 | date, sku, units_ordered, ordered_product_sales_usd |
| `amazon_ads` 아마존 광고 | date, campaign, sku, impressions, clicks, spend_usd, sales_usd, orders |
| `amazon_settlement` 아마존 정산 | settlement_id, posted_date, sku?, amount_type, amount_usd |
| `inventory` 재고 | snapshot_date, sku, location, available, inbound |
| `coupang_po` 쿠팡 발주·입고 | po_id, po_date, sku, ordered_qty, confirmed_qty, received_qty, expected_date, received_date? |

- 값 타입: `*_qty`·`units_ordered`·`impressions`·`clicks`·`orders`·`available`·`inbound`·`lead_time_days`·`moq` = int, `*_usd`·`*_krw` = money, `amazon_referral_rate` = rate, `date`·`*_date` = date, `location`(`warehouse`·`fba`)·`amount_type`(`sales`·`referral_fee`·`fba_fee`·`refund`·`other`) = enum, 나머지 = text.
- 정산 `amount_usd`는 아마존 정산 리포트처럼 수수료·환불이 음수다.

## 입력 검증
| 대상 | 규칙 |
|---|---|
| 파일 | 확장자 csv·tsv·txt만(그 밖: "엑셀 파일은 'CSV UTF-8'로 저장해 올려 주세요"). 10MB 초과: "파일이 너무 큽니다(최대 10MB)" |
| 인코딩·구분자 | UTF-8(BOM 제거) 엄격 디코딩 → 실패하면 EUC-KR. 구분자는 쉼표와 탭 중 자동 판별 |
| 헤더 | 앞뒤 공백 제거, 소문자. 필수 컬럼이 모두 있는 종류로 판별하고, 여럿이면 컬럼이 더 많이 일치하는 종류. 실패: "빈 양식과 열 이름을 맞춰 주세요" |
| text | 앞뒤 공백만 제거(앞자리 0 유지) |
| int | 쉼표 제거 후 0 이상의 정수 |
| money | 쉼표·`$`·`₩`·`원`·공백 제거 후 숫자. 음수는 `allow_negative` 컬럼(정산 `amount_usd`)만 |
| rate | `15%` 또는 `0.15`. 0 이상 1 미만 |
| date | `YYYY-MM-DD` 또는 `YYYY/MM/DD`(월·일 한 자리 허용, 뒤의 시간 부분은 버림). `YYYY-MM-DD`로 정규화한다. 달력에 없는 날짜는 오류 |
| 오류 행 | 그 행만 빼고 `n행: <컬럼> 값이 올바르지 않습니다`. 데이터 행이 0개면 파일 오류 "데이터 행이 없습니다" |

## 계산 규칙
| 항목 | 규칙 |
|---|---|
| 실제 수수료율 | 정산에 판매(`sales`) 합계가 0보다 큰 SKU: −(`referral_fee` 합계 + `fba_fee` 합계) ÷ `sales` 합계. 올린 정산 전체 기준 |
| 아마존 수수료 | 실제 수수료율이 있으면 판매액 × 그 비율(`fee_source='actual'`). 없으면 판매액 × `amazon_referral_rate` + 판매 수량 × `amazon_fba_fee_usd`(`'estimated'`). 추정에 필요한 값이 비면 `null` |
| 아마존 이익 | `toKrw(판매액 − 수수료 − 광고비) − (unit_cost_krw + amazon_landing_cost_krw) × 판매 수량`. 운송·관세가 비면 0, 공장 단가가 비면 `null` |
| 쿠팡 매출·이익 | 기간 안에 `received_date`가 있는 행: 매출 = `coupang_supply_price_krw × received_qty`, 이익 = `(공급가 − unit_cost_krw − coupang_inbound_cost_krw) × received_qty` |
| SKU 합계 | 매출 = 아마존(KRW) + 쿠팡, 순이익 = 아마존 이익 + 쿠팡 이익(하나라도 `null`이면 `null`), 마진율 = 순이익 ÷ 매출 |
| KPI 합계 | 매출·광고비는 전체 합. 순이익은 `null`이 아닌 SKU만 더한다(빠진 SKU는 `warnings`에 있다) |
| 광고 지표 | ACoS = 광고비 ÷ 광고 매출, ROAS = 광고 매출 ÷ 광고비, TACoS = 광고비 ÷ 아마존 판매액 |
| 손익분기 ACoS | 광고 전 마진율 = (`toKrw(판매액 − 수수료)` − 원가 × 판매 수량) ÷ `toKrw(판매액)` |
| 일평균 수요 | 기준일까지 28일(기준일 포함)의 (아마존 판매 수량 + 쿠팡 `received_qty`) ÷ min(28, 가장 이른 판매일부터 기준일까지 일수) |
| 재고 | SKU·위치별 가장 최근 `snapshot_date`의 (`available + inbound`)를 위치끼리 더한 값 |
| 발주 추천 | 소진 예상일 = 재고 ÷ 일평균 수요. 기준 일수 = 리드타임 + 안전재고. 추천 수량 = max(⌈수요 × (리드타임 + 목표 보유일) − 재고⌉, MOQ). MOQ는 최소 주문 수량이며 배수로 올리지 않는다 |
| 재고 상태 | 재고 0이고 수요 > 0 → `stockout` / 소진 예상일 < 기준 일수 → `risk` / 수요 0 → `no_demand` / 그 밖 `ok`. 표는 stockout, risk(소진 빠른 순), ok, no_demand 순 |
| 쿠팡 미납 | `expected_date < 기준일`이고 `received_qty < confirmed_qty`. 부족 수량 = 확정 − 입고, 지연 일수 = 기준일 − 예정일 |
| 정산 요약 | `settlement_id`별: 기간(최소·최대 `posted_date`), 판매, 수수료(referral+fba), 환불, 기타, 합계. 환불은 이익 계산에 넣지 않는다 |
| 확인 필요 | 품절 > 품절 위험(소진 빠른 순) > 광고 손실(`loss`·`no_ad_sales`·`pre_ad_loss`) > 쿠팡 미납. 광고 손실은 직전 완성 주 기준 |
| 주간 리포트 | 직전 완성 주와 그 전 주의 KPI. 전 주에 판매·광고 데이터가 없으면 `previous = null` |
| 3줄 요약 | ① 매출·순이익·마진율과 전주 대비 ② 발주 필요 SKU 수와 가장 급한 SKU ③ 광고 손실 SKU 수와 쿠팡 미납 건수(없으면 "없습니다") |
| 추세 | 직전 완성 주까지 최대 12주의 주별 매출·순이익 |
| 경고 (`warnings`) | ① 상품 마스터에 없는 SKU(상품 마스터가 비면 "마진 계산에는 상품 마스터가 필요합니다") ② 원가 정보가 없는 SKU(공장 단가, 또는 추정 수수료·쿠팡 공급가가 필요한데 빈 경우) |

## 경계값
| 조건 | 결과 |
|---|---|
| 매출 0 | 마진율·손익분기 ACoS `null` |
| 광고비 0 | ACoS·ROAS `null`, `ad_status='none'` |
| 광고비 > 0, 광고 매출 0 | ACoS `null`, `ad_status='no_ad_sales'` |
| 손익분기 ACoS ≤ 0, 광고비 > 0 | `ad_status='pre_ad_loss'` |
| ACoS > 손익분기 ACoS | `ad_status='loss'`, 아니면 `'ok'`. 손익분기 ACoS가 `null`이면 `null` |
| 수요 0 또는 판매 데이터 없음 | 일평균 수요 0·소진 예상일 `null`, 발주 추천 없음 |
| 리드타임 없음 | 기준 일수·추천 수량 `null` |
| MOQ 없음 또는 0 | 계산한 수량 그대로 |
| 계산한 수량 ≤ 0 | 추천 수량 `null` |

## 예시 (테스트 fixture, 환율 1,400원)
- 상품: 판매가 $19.99, 판매 수수료율 15%, FBA $3.50, 공장 단가 4,500원 + 운송·관세 1,500원.
- 한 주에 100개, 판매액 $1,999, 광고비 $300(광고 매출 $600), 정산 없음(추정 수수료).
  - 수수료 = 1,999 × 0.15 + 100 × 3.50 = $649.85
  - 손익분기 ACoS = (toKrw(1,349.15) − 600,000) ÷ 2,798,600 = 1,288,810 ÷ 2,798,600 ≈ 46.1%
  - 아마존 이익 = toKrw(1,049.15) − 600,000 = 868,810원, 마진율 ≈ 31.0%
  - ACoS = 50% > 46.1% → `loss`, TACoS ≈ 15.0%
- 발주: 수요 10개/일, 재고 500, 리드타임 45, 안전재고 14 → 소진 50일 < 59일 → `risk`. 추천 = max(10 × 105 − 500, MOQ) → MOQ 500이면 550, 1,000이면 1,000.

## 샘플 데이터 (`lib/sample`)
- 가상 브랜드 1개, 상품 12개(4개 카테고리 × 3), 판매가 $9.99~$29.99, 90일치(2026-09-01 ~ `SAMPLE_END_DATE` = 2026-11-29, 일요일). 시드 고정 PRNG로 항상 같은 결과.
  - 사무: 코팅 시트 20매·100매, 라벨 스티커 / 미술: 소프트 파스텔 24색·48색, 드로잉 페이퍼
  - 생활·유아: 세탁기 털 제거 볼, 아기옷 클립, 문손잡이 안전 커버 / 반려: 발바닥 미끄럼 방지 패드, 펫 브러시, 배변봉투
- 쿠팡에는 6개만 납품한다. 정산은 2주 주기로 만들고, 2~3개 SKU는 정산에서 빼서 '추정'도 보이게 한다.
- `SAMPLE_SCENARIO`로 지정한 경고 상황: 손익분기 ACoS를 넘는 SKU 1개, 소진 예상일이 기준 일수보다 짧은 SKU 1개, 쿠팡 미납 PO 1건.

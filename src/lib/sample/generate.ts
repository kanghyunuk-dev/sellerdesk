import { addDays, compareDates, diffDays, lastCompleteWeek } from '@/lib/metrics/period';
import type { AmazonAd, AmazonSale, CoupangPO, Dataset, Product, SettlementLine } from '@/types';

const SAMPLE_START_DATE = '2026-09-01';
export const SAMPLE_END_DATE = '2026-11-29';

const AMAZON_REFERRAL_RATE = 0.15;
const SETTLEMENT_DAYS = 14;
const AD_LOSS_SKU = 'AR-PST48';
const REORDER_RISK_SKU = 'OF-LAM20';
const OVERDUE_SKU = 'PE-GRIP';

interface SampleProduct {
  sku: string;
  name: string;
  price_usd: number;
  unit_cost_krw: number;
  amazon_landing_cost_krw: number;
  amazon_fba_fee_usd: number;
  lead_time_days: number;
  moq: number;
  coupang_supply_price_krw: number | null;
}

// 가상 브랜드 한 곳의 상품을 네 카테고리로 나눈다.
const CATALOG: SampleProduct[] = [
  {
    sku: 'OF-LAM20', name: '코팅 시트 20매', price_usd: 12.99,
    unit_cost_krw: 2_100, amazon_landing_cost_krw: 750, amazon_fba_fee_usd: 3.12,
    lead_time_days: 40, moq: 400, coupang_supply_price_krw: 6_500,
  },
  {
    sku: 'OF-LAM100', name: '코팅 시트 100매', price_usd: 24.99,
    unit_cost_krw: 6_200, amazon_landing_cost_krw: 1_900, amazon_fba_fee_usd: 4.75,
    lead_time_days: 45, moq: 500, coupang_supply_price_krw: 13_500,
  },
  {
    sku: 'OF-LABEL', name: '라벨 스티커', price_usd: 9.99,
    unit_cost_krw: 1_700, amazon_landing_cost_krw: 450, amazon_fba_fee_usd: 2.6,
    lead_time_days: 28, moq: 300, coupang_supply_price_krw: null,
  },
  {
    sku: 'AR-PST24', name: '소프트 파스텔 24색', price_usd: 19.99,
    unit_cost_krw: 4_500, amazon_landing_cost_krw: 1_500, amazon_fba_fee_usd: 3.5,
    lead_time_days: 35, moq: 300, coupang_supply_price_krw: 10_900,
  },
  {
    sku: AD_LOSS_SKU, name: '소프트 파스텔 48색', price_usd: 29.99,
    unit_cost_krw: 8_700, amazon_landing_cost_krw: 2_200, amazon_fba_fee_usd: 5.25,
    lead_time_days: 48, moq: 400, coupang_supply_price_krw: null,
  },
  {
    sku: 'AR-PAPER', name: '드로잉 페이퍼', price_usd: 17.99,
    unit_cost_krw: 3_600, amazon_landing_cost_krw: 1_350, amazon_fba_fee_usd: 4.1,
    lead_time_days: 32, moq: 350, coupang_supply_price_krw: null,
  },
  {
    sku: 'HO-LAUNDRY', name: '세탁기 털 제거 볼', price_usd: 15.99,
    unit_cost_krw: 2_900, amazon_landing_cost_krw: 1_050, amazon_fba_fee_usd: 3.55,
    lead_time_days: 38, moq: 350, coupang_supply_price_krw: 8_200,
  },
  {
    sku: 'HO-CLIP', name: '아기옷 클립', price_usd: 11.99,
    unit_cost_krw: 2_000, amazon_landing_cost_krw: 600, amazon_fba_fee_usd: 2.88,
    lead_time_days: 30, moq: 300, coupang_supply_price_krw: null,
  },
  {
    sku: 'HO-COVER', name: '문손잡이 안전 커버', price_usd: 18.99,
    unit_cost_krw: 4_000, amazon_landing_cost_krw: 1_300, amazon_fba_fee_usd: 3.9,
    lead_time_days: 36, moq: 400, coupang_supply_price_krw: 9_900,
  },
  {
    sku: OVERDUE_SKU, name: '발바닥 미끄럼 방지 패드', price_usd: 13.99,
    unit_cost_krw: 2_600, amazon_landing_cost_krw: 800, amazon_fba_fee_usd: 3.2,
    lead_time_days: 34, moq: 350, coupang_supply_price_krw: 7_600,
  },
  {
    sku: 'PE-BRUSH', name: '펫 브러시', price_usd: 21.99,
    unit_cost_krw: 5_200, amazon_landing_cost_krw: 1_450, amazon_fba_fee_usd: 4.15,
    lead_time_days: 42, moq: 400, coupang_supply_price_krw: null,
  },
  {
    sku: 'PE-BAG', name: '배변봉투', price_usd: 14.99,
    unit_cost_krw: 2_800, amazon_landing_cost_krw: 1_100, amazon_fba_fee_usd: 3.6,
    lead_time_days: 36, moq: 500, coupang_supply_price_krw: null,
  },
];

function createRandom(): () => number {
  let state = 20_261_129;
  return () => {
    state = (Math.imul(1_664_525, state) + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
}

function roundUsd(amountUsd: number): number {
  return Number(amountUsd.toFixed(2));
}

function generateAmazonActivity(
  nextRandom: () => number,
): Pick<Dataset, 'amazon_sales' | 'amazon_ads' | 'amazon_settlement'> {
  const sales: AmazonSale[] = [];
  const ads: AmazonAd[] = [];
  const settlements: SettlementLine[] = [];
  const sampleDays = diffDays(SAMPLE_END_DATE, SAMPLE_START_DATE) + 1;
  const lastWeek = lastCompleteWeek(SAMPLE_END_DATE);

  for (let day = 0; day < sampleDays; day += 1) {
    const date = addDays(SAMPLE_START_DATE, day);
    const settlementId = `ST-${String(Math.floor(day / SETTLEMENT_DAYS) + 1).padStart(2, '0')}`;
    const settlement = { settlement_id: settlementId, posted_date: date };

    for (const product of CATALOG) {
      const units = 5 + Math.floor(nextRandom() * 10);
      const salesUsd = roundUsd(units * product.price_usd);
      const adUnits = Math.floor(units * (0.3 + nextRandom() * 0.2));
      const adSalesUsd = roundUsd(adUnits * product.price_usd);
      const regularAcos = 0.16 + nextRandom() * 0.08;
      const acos = product.sku === AD_LOSS_SKU && compareDates(date, lastWeek.start) >= 0 ? 0.65 : regularAcos;

      sales.push({ date, sku: product.sku, units_ordered: units, ordered_product_sales_usd: salesUsd });
      ads.push({ date, sku: product.sku, spend_usd: roundUsd(adSalesUsd * acos), sales_usd: adSalesUsd });

      const line = { ...settlement, sku: product.sku };
      settlements.push(
        { ...line, amount_type: 'sales', amount_usd: salesUsd },
        { ...line, amount_type: 'referral_fee', amount_usd: roundUsd(-salesUsd * AMAZON_REFERRAL_RATE) },
        { ...line, amount_type: 'fba_fee', amount_usd: roundUsd(-units * product.amazon_fba_fee_usd) },
      );
    }

    if ((day + 1) % SETTLEMENT_DAYS === 0 || date === SAMPLE_END_DATE) {
      settlements.push(
        { ...settlement, sku: null, amount_type: 'refund', amount_usd: -9.99 },
        { ...settlement, sku: null, amount_type: 'other', amount_usd: -15 },
      );
    }
  }

  return { amazon_sales: sales, amazon_ads: ads, amazon_settlement: settlements };
}

function generateCoupangOrders(products: Product[], nextRandom: () => number): CoupangPO[] {
  const suppliers = products.filter(({ coupang_supply_price_krw }) => coupang_supply_price_krw !== null);
  const orders: CoupangPO[] = [];
  const lastExpectedDate = addDays(SAMPLE_END_DATE, -4);

  for (let date = addDays(SAMPLE_START_DATE, 1); compareDates(date, lastExpectedDate) <= 0; date = addDays(date, 14)) {
    for (const { sku } of suppliers) {
      const confirmedQty = 60 + Math.floor(nextRandom() * 5) * 12;
      const partial = sku === OVERDUE_SKU && date === lastExpectedDate;
      orders.push({
        po_id: `PO-${date}-${sku}`,
        sku,
        expected_date: date,
        received_date: date,
        confirmed_qty: confirmedQty,
        received_qty: partial ? confirmedQty - 36 : confirmedQty,
      });
    }
  }

  return orders;
}

export function generateSample(): Dataset {
  const nextRandom = createRandom();
  const products = CATALOG.map((product): Product => ({
    sku: product.sku,
    name: product.name,
    unit_cost_krw: product.unit_cost_krw,
    amazon_landing_cost_krw: product.amazon_landing_cost_krw,
    amazon_fba_fee_usd: product.amazon_fba_fee_usd,
    amazon_referral_rate: AMAZON_REFERRAL_RATE,
    lead_time_days: product.lead_time_days,
    moq: product.moq,
    coupang_supply_price_krw: product.coupang_supply_price_krw,
    coupang_inbound_cost_krw: product.coupang_supply_price_krw === null ? null : 550,
  }));
  const amazonActivity = generateAmazonActivity(nextRandom);
  const inventory = products.map(({ sku }) => {
    const stock = sku === REORDER_RISK_SKU
      ? { available: 120, inbound: 30 }
      : { available: 1_300 + Math.floor(nextRandom() * 350), inbound: 150 + Math.floor(nextRandom() * 120) };
    return { sku, snapshot_date: SAMPLE_END_DATE, ...stock };
  });

  return {
    products,
    ...amazonActivity,
    inventory,
    coupang_po: generateCoupangOrders(products, nextRandom),
  };
}

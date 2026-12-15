import type { Dataset, DateRange, KpiChange, Kpis, Product, SkuRow } from '@/types';
import { toKrw } from './fx';
import { inRange } from './period';

interface WeeklySku {
  product: Product | null;
  units: number;
  sales_usd: number;
  ad_spend_usd: number;
  ad_sales_usd: number;
  coupang_qty: number;
}

function collectWeeklySkus(ds: Dataset, week: DateRange): Map<string, WeeklySku> {
  const skus = new Map<string, WeeklySku>();

  function getSku(sku: string): WeeklySku {
    const existing = skus.get(sku);
    if (existing) return existing;

    const totals: WeeklySku = {
      product: null,
      units: 0,
      sales_usd: 0,
      ad_spend_usd: 0,
      ad_sales_usd: 0,
      coupang_qty: 0,
    };
    skus.set(sku, totals);
    return totals;
  }

  for (const product of ds.products) {
    getSku(product.sku).product = product;
  }

  for (const sale of ds.amazon_sales) {
    if (!inRange(sale.date, week)) continue;
    const totals = getSku(sale.sku);
    totals.units += sale.units_ordered;
    totals.sales_usd += sale.ordered_product_sales_usd;
  }

  for (const ad of ds.amazon_ads) {
    if (!inRange(ad.date, week)) continue;
    const totals = getSku(ad.sku);
    totals.ad_spend_usd += ad.spend_usd;
    totals.ad_sales_usd += ad.sales_usd;
  }

  for (const po of ds.coupang_po) {
    if (po.received_date === null || !inRange(po.received_date, week)) continue;
    getSku(po.sku).coupang_qty += po.received_qty;
  }

  return skus;
}

function divide(numerator: number | null, denominator: number): number | null {
  return numerator === null || denominator === 0 ? null : numerator / denominator;
}

function compareSku(a: { sku: string }, b: { sku: string }): number {
  if (a.sku === b.sku) return 0;
  return a.sku < b.sku ? -1 : 1;
}

function computeCoupang(product: Product | null, qty: number): Pick<SkuRow, 'coupang_revenue_krw' | 'coupang_profit_krw'> {
  if (qty === 0) return { coupang_revenue_krw: 0, coupang_profit_krw: 0 };

  const supplyPriceKrw = product?.coupang_supply_price_krw ?? null;
  if (supplyPriceKrw === null) return { coupang_revenue_krw: null, coupang_profit_krw: null };

  const unitCostKrw = product?.unit_cost_krw ?? null;
  const inboundCostKrw = product?.coupang_inbound_cost_krw ?? 0;
  return {
    coupang_revenue_krw: supplyPriceKrw * qty,
    coupang_profit_krw: unitCostKrw === null ? null : (supplyPriceKrw - unitCostKrw - inboundCostKrw) * qty,
  };
}

function revenueWithProfit(revenueKrw: number | null, profitKrw: number | null): number {
  return profitKrw === null ? 0 : revenueKrw ?? 0;
}

function getAdStatus(spendUsd: number, acos: number | null, breakEvenAcos: number | null): SkuRow['ad_status'] {
  if (spendUsd === 0) return 'none';
  if (acos === null) return 'loss';
  if (breakEvenAcos === null) return null;
  return breakEvenAcos <= 0 || acos > breakEvenAcos ? 'loss' : 'ok';
}

function computeSkuRow(sku: string, totals: WeeklySku, fx: number): SkuRow {
  const { product, units, sales_usd: salesUsd, ad_spend_usd: spendUsd, ad_sales_usd: adSalesUsd, coupang_qty: coupangQty } = totals;
  const amazonRevenueKrw = toKrw(salesUsd, fx);
  const adSpendKrw = toKrw(spendUsd, fx);
  const referralRate = product?.amazon_referral_rate ?? null;
  const fbaFeeUsd = product?.amazon_fba_fee_usd ?? null;
  const unitCostKrw = product?.unit_cost_krw ?? null;
  const landingCostKrw = product?.amazon_landing_cost_krw ?? 0;

  let amazonProfitKrw: number | null = null;
  let breakEvenAcos: number | null = null;
  if (salesUsd === 0 && units === 0) {
    amazonProfitKrw = 0 - adSpendKrw;
  } else if (referralRate !== null && fbaFeeUsd !== null && unitCostKrw !== null) {
    const feesUsd = salesUsd * referralRate + units * fbaFeeUsd;
    const costKrw = (unitCostKrw + landingCostKrw) * units;
    const salesAfterFeesUsd = salesUsd - feesUsd;
    amazonProfitKrw = toKrw(salesAfterFeesUsd - spendUsd, fx) - costKrw;
    if (salesUsd !== 0) {
      breakEvenAcos = divide(toKrw(salesAfterFeesUsd, fx) - costKrw, amazonRevenueKrw);
    }
  }

  const { coupang_revenue_krw: coupangRevenueKrw, coupang_profit_krw: coupangProfitKrw } = computeCoupang(product, coupangQty);
  const revenueKrw = amazonRevenueKrw + (coupangRevenueKrw ?? 0);
  const hasAmazonActivity = units !== 0 || salesUsd !== 0 || spendUsd !== 0;
  const hasCoupangActivity = coupangQty > 0;
  const hasKnownActiveProfit = (hasAmazonActivity && amazonProfitKrw !== null)
    || (hasCoupangActivity && coupangProfitKrw !== null);
  const profitKrw = (hasAmazonActivity || hasCoupangActivity) && !hasKnownActiveProfit
    ? null
    : (amazonProfitKrw ?? 0) + (coupangProfitKrw ?? 0);
  const marginRevenueKrw = revenueWithProfit(amazonRevenueKrw, amazonProfitKrw)
    + revenueWithProfit(coupangRevenueKrw, coupangProfitKrw);
  const acos = spendUsd === 0 ? null : divide(spendUsd, adSalesUsd);

  return {
    sku,
    name: product?.name ?? null,
    amazon_sales_usd: salesUsd,
    amazon_revenue_krw: amazonRevenueKrw,
    coupang_revenue_krw: coupangRevenueKrw,
    revenue_krw: revenueKrw,
    ad_spend_usd: spendUsd,
    ad_spend_krw: adSpendKrw,
    ad_sales_usd: adSalesUsd,
    amazon_profit_krw: amazonProfitKrw,
    coupang_profit_krw: coupangProfitKrw,
    profit_krw: profitKrw,
    margin: divide(profitKrw, marginRevenueKrw),
    acos,
    break_even_acos: breakEvenAcos,
    ad_status: getAdStatus(spendUsd, acos, breakEvenAcos),
  };
}

export function computeSkuRows(ds: Dataset, week: DateRange, fx: number): SkuRow[] {
  const rows = Array.from(collectWeeklySkus(ds, week), ([sku, totals]) => computeSkuRow(sku, totals, fx));
  return rows.sort((a, b) => b.revenue_krw - a.revenue_krw || compareSku(a, b));
}

export function computeKpis(rows: SkuRow[]): Kpis {
  let revenueKrw = 0;
  let amazonRevenueKrw = 0;
  let coupangRevenueKrw = 0;
  let adSpendKrw = 0;
  let profitKrw: number | null = null;
  let amazonProfitKrw: number | null = rows.length === 0 ? null : 0;
  let revenueWithProfitKrw = 0;

  for (const row of rows) {
    revenueKrw += row.revenue_krw;
    amazonRevenueKrw += row.amazon_revenue_krw;
    coupangRevenueKrw += row.coupang_revenue_krw ?? 0;
    adSpendKrw += row.ad_spend_krw;
    if (row.profit_krw !== null) {
      profitKrw = (profitKrw ?? 0) + row.profit_krw;
    }
    amazonProfitKrw = amazonProfitKrw === null || row.amazon_profit_krw === null
      ? null
      : amazonProfitKrw + row.amazon_profit_krw;
    revenueWithProfitKrw += revenueWithProfit(row.amazon_revenue_krw, row.amazon_profit_krw)
      + revenueWithProfit(row.coupang_revenue_krw, row.coupang_profit_krw);
  }

  return {
    revenue_krw: revenueKrw,
    amazon_revenue_krw: amazonRevenueKrw,
    coupang_revenue_krw: coupangRevenueKrw,
    ad_spend_krw: adSpendKrw,
    profit_krw: profitKrw,
    amazon_profit_krw: amazonProfitKrw,
    margin: divide(profitKrw, revenueWithProfitKrw),
  };
}

export function changeRate(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null) return null;
  return divide(current - previous, Math.abs(previous));
}

export function computeChange(current: Kpis, previous: Kpis): KpiChange {
  return {
    revenue_krw: changeRate(current.revenue_krw, previous.revenue_krw),
    profit_krw: changeRate(current.profit_krw, previous.profit_krw),
    margin_pp: current.margin === null || previous.margin === null ? null : current.margin - previous.margin,
    ad_spend_krw: changeRate(current.ad_spend_krw, previous.ad_spend_krw),
  };
}

interface MissingCostFields {
  sku: string;
  fields: string[];
  unpriced_coupang_qty: number;
}

export function findMissingCostFields(ds: Dataset, week: DateRange): MissingCostFields[] {
  const missing: MissingCostFields[] = [];
  for (const [sku, totals] of collectWeeklySkus(ds, week)) {
    const { product, units, sales_usd: salesUsd, coupang_qty: coupangQty } = totals;
    if (product === null) continue;

    const hasAmazonSales = units > 0 || salesUsd > 0;
    const fields: string[] = [];
    if (product.unit_cost_krw === null && (hasAmazonSales || coupangQty > 0)) {
      fields.push('공장 단가');
    }
    if ((product.amazon_referral_rate === null || product.amazon_fba_fee_usd === null) && hasAmazonSales) {
      fields.push('수수료율·FBA 수수료');
    }
    const unpricedCoupangQty = product.coupang_supply_price_krw === null ? coupangQty : 0;
    if (fields.length > 0 || unpricedCoupangQty > 0) {
      missing.push({ sku, fields, unpriced_coupang_qty: unpricedCoupangQty });
    }
  }

  return missing.sort(compareSku);
}

import { formatDays, formatDecimal1, formatInt, formatPercent } from '@/lib/format';
import type { ActionItem, Coverage, DashboardModel, Dataset, DateRange, OverdueRow, ReorderRow, Settings, SkuRow, WeeklyReport } from '@/types';
import { poRowId, skuRowId } from './anchor';
import { compareDates, inRange, lastCompleteWeek, previousWeek } from './period';
import { compareText, computeOverdue, computeReorder, findSkusMissingFromInventory } from './reorder';
import { computeChange, computeKpis, computeSkuRows, findMissingCostFields } from './sku';
import { reportHeadline, summaryLines } from './summary';

function findBaseDate(ds: Dataset): string | null {
  let baseDate: string | null = null;
  for (const rows of [ds.amazon_sales, ds.amazon_ads]) {
    for (const { date } of rows) {
      if (baseDate === null || compareDates(date, baseDate) > 0) baseDate = date;
    }
  }
  return baseDate;
}

function hasWeeklyData(ds: Dataset, week: DateRange): boolean {
  return ds.amazon_sales.some(({ date }) => inRange(date, week))
    || ds.amazon_ads.some(({ date }) => inRange(date, week));
}

function computeReport(
  ds: Dataset,
  week: DateRange,
  fx: number,
  reorder: ReorderRow[],
  overdue: OverdueRow[],
): WeeklyReport | null {
  if (!hasWeeklyData(ds, week)) return null;

  const prevWeek = previousWeek(week);
  const skuRows = computeSkuRows(ds, week, fx);
  const current = computeKpis(skuRows);
  const previous = hasWeeklyData(ds, prevWeek) ? computeKpis(computeSkuRows(ds, prevWeek, fx)) : null;
  const adLoss = skuRows.filter(({ ad_status }) => ad_status === 'loss');

  const report = {
    week,
    prev_week: prevWeek,
    current,
    previous,
    change: previous === null ? null : computeChange(current, previous),
    reorder,
    ad_loss: adLoss,
    overdue,
    sku_rows: skuRows,
  };

  return { ...report, headline: reportHeadline(report) };
}

function buildActions(
  reorder: ReorderRow[],
  adLoss: SkuRow[],
  overdue: OverdueRow[],
  safetyDays: number,
): ActionItem[] {
  const actions: ActionItem[] = [];
  for (const row of reorder) {
    const stockout = row.status === 'stockout';
    actions.push({
      kind: stockout ? 'stockout' : 'stockout_risk',
      sku: row.sku,
      name: row.name,
      detail: stockout
        ? `재고 0개 · 일평균 수요 ${formatDecimal1(row.daily_demand)}개`
        : `소진 예상 ${formatDays(row.days_of_cover)} < 리드타임 ${row.lead_time_days}일 + 안전재고 ${safetyDays}일`,
      href: `/inventory#${skuRowId(row.sku)}`,
    });
  }
  for (const row of adLoss) {
    actions.push({
      kind: 'ad_loss',
      sku: row.sku,
      name: row.name,
      detail: row.acos === null
        ? '광고 매출 없이 광고비 지출'
        : `ACoS ${formatPercent(row.acos)} > 손익분기 ${formatPercent(row.break_even_acos)}`,
      href: `/sku#${skuRowId(row.sku)}`,
    });
  }
  for (const row of overdue) {
    actions.push({
      kind: 'coupang_overdue',
      sku: row.sku,
      name: row.name,
      detail: `${row.po_id} · ${formatInt(row.shortfall_qty)}개 미입고 · ${row.days_overdue}일 지연`,
      href: `/inventory#${poRowId(row.po_id)}`,
    });
  }
  return actions;
}

function buildWarnings(
  ds: Dataset,
  report: WeeklyReport | null,
  reorder: ReorderRow[],
  overdue: OverdueRow[],
  baseDate: string | null,
): string[] {
  const warnings: string[] = [];
  const hasProducts = ds.products.length > 0;
  if (hasProducts) {
    const missingSkus = new Set((report?.sku_rows ?? []).filter(({ name }) => name === null).map(({ sku }) => sku));
    const otherMissingSkus = [...reorder, ...overdue]
      .filter(({ name }) => name === null)
      .map(({ sku }) => sku)
      .sort(compareText);
    for (const sku of otherMissingSkus) missingSkus.add(sku);
    if (missingSkus.size > 0) {
      warnings.push(`상품 마스터에 없는 SKU: ${[...missingSkus].join(', ')}`);
    }

    if (report !== null) {
      for (const { sku, fields, unpriced_coupang_qty: unpricedCoupangQty } of findMissingCostFields(ds, report.week)) {
        if (fields.length > 0) {
          const profitLabel = fields.includes('공장 단가') ? '순이익' : '아마존 순이익';
          warnings.push(`${sku}: ${fields.join(', ')} 값이 비어 있어 ${profitLabel}을 계산하지 않았습니다`);
        }
        if (unpricedCoupangQty > 0) {
          warnings.push(`${sku}: 쿠팡 공급가가 비어 있어 쿠팡 입고 ${formatInt(unpricedCoupangQty)}개를 매출과 순이익에 넣지 않았습니다`);
        }
      }
    }
  } else {
    warnings.push('마진 계산에는 상품 마스터가 필요합니다');
  }

  const missingInventory = findSkusMissingFromInventory(ds, baseDate);
  if (missingInventory !== null) {
    const { snapshot_date: snapshotDate, skus } = missingInventory;
    warnings.push(`재고 파일의 최신 날짜(${snapshotDate})에 없는 판매 SKU: ${skus.join(', ')}`);
  }

  if (hasProducts) {
    const missingLeadTimes = reorder
      .filter(({ name, daily_demand, lead_time_days }) => name !== null && daily_demand > 0 && lead_time_days === null)
      .map(({ sku }) => sku);
    if (missingLeadTimes.length > 0) {
      warnings.push(`리드타임이 비어 있어 품절 위험과 발주 수량을 계산하지 않은 SKU: ${missingLeadTimes.join(', ')}`);
    }
  }
  return warnings;
}

function dateCoverage<T>(rows: T[], getDate: (row: T) => string): Coverage[keyof Coverage] {
  let start: string | null = null;
  let end: string | null = null;
  for (const row of rows) {
    const date = getDate(row);
    if (start === null || compareDates(date, start) < 0) start = date;
    if (end === null || compareDates(date, end) > 0) end = date;
  }
  return { rows: rows.length, start, end };
}

export function computeDashboard(ds: Dataset, settings: Settings): DashboardModel {
  const baseDate = findBaseDate(ds);
  const week = baseDate === null ? null : lastCompleteWeek(baseDate);
  const reorder = computeReorder(ds, baseDate, settings);
  const overdue = computeOverdue(ds, baseDate);
  const urgentReorder = reorder.filter(({ status }) => status === 'stockout' || status === 'risk');
  const report = week === null
    ? null
    : computeReport(ds, week, settings.fx_krw_per_usd, urgentReorder, overdue);
  const warnings = buildWarnings(ds, report, reorder, overdue, baseDate);

  return {
    base_date: baseDate,
    week,
    report,
    summary: report === null ? [] : summaryLines(report),
    sku_rows: report?.sku_rows ?? [],
    reorder,
    overdue,
    actions: buildActions(urgentReorder, report?.ad_loss ?? [], overdue, settings.safety_days),
    warnings,
    coverage: {
      products: { rows: ds.products.length, start: null, end: null },
      amazon_sales: dateCoverage(ds.amazon_sales, ({ date }) => date),
      amazon_ads: dateCoverage(ds.amazon_ads, ({ date }) => date),
      amazon_settlement: dateCoverage(ds.amazon_settlement, ({ posted_date }) => posted_date),
      inventory: dateCoverage(ds.inventory, ({ snapshot_date }) => snapshot_date),
      coupang_po: dateCoverage(ds.coupang_po, ({ expected_date }) => expected_date),
    },
    trend: [],
    settlement: [],
  };
}

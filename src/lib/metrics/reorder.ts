import type { Dataset, InventorySnapshot, OverdueRow, ReorderRow, ReorderStatus, Settings } from '@/types';
import { addDays, compareDates, diffDays, inRange } from './period';

const DEMAND_DAYS = 28;
const REORDER_PRIORITY: Record<ReorderStatus, number> = {
  stockout: 0,
  risk: 1,
  no_lead_time: 2,
  ok: 3,
  no_demand: 4,
};

type InventoryTotals = Pick<InventorySnapshot, 'available' | 'inbound'>;

function collectLatestInventory(inventory: InventorySnapshot[]): {
  snapshotDate: string | null;
  totals: Map<string, InventoryTotals>;
} {
  let snapshotDate: string | null = null;
  for (const row of inventory) {
    if (snapshotDate === null || compareDates(row.snapshot_date, snapshotDate) > 0) snapshotDate = row.snapshot_date;
  }

  const totals = new Map<string, InventoryTotals>();
  for (const row of inventory) {
    if (row.snapshot_date !== snapshotDate) continue;
    const stock = totals.get(row.sku) ?? { available: 0, inbound: 0 };
    stock.available += row.available;
    stock.inbound += row.inbound;
    totals.set(row.sku, stock);
  }
  return { snapshotDate, totals };
}

function collectDemandUnits(ds: Dataset, baseDate: string | null): Map<string, number> {
  const units = new Map<string, number>();
  if (baseDate === null) return units;

  const range = { start: addDays(baseDate, -(DEMAND_DAYS - 1)), end: baseDate };
  for (const sale of ds.amazon_sales) {
    if (!inRange(sale.date, range)) continue;
    units.set(sale.sku, (units.get(sale.sku) ?? 0) + sale.units_ordered);
  }
  for (const po of ds.coupang_po) {
    if (po.received_date === null || !inRange(po.received_date, range)) continue;
    units.set(po.sku, (units.get(po.sku) ?? 0) + po.received_qty);
  }
  return units;
}

function getReorderStatus(stock: number, daysOfCover: number | null, thresholdDays: number | null): ReorderStatus {
  if (daysOfCover === null) return 'no_demand';
  if (stock === 0) return 'stockout';
  if (thresholdDays === null) return 'no_lead_time';
  return daysOfCover < thresholdDays ? 'risk' : 'ok';
}

export function isUrgentReorder(status: ReorderStatus): boolean {
  return status === 'stockout' || status === 'risk';
}

function computeSuggestedQty(
  dailyDemand: number,
  stock: number,
  leadTime: number | null,
  targetDays: number,
  moq: number | null,
): number | null {
  if (dailyDemand <= 0 || leadTime === null) return null;

  const quantity = dailyDemand * (leadTime + targetDays) - stock;
  // 부동소수점 오차로 정수보다 조금 커진 수를 올리면 1개가 더 붙는다.
  const roundedUp = Math.ceil(Number(quantity.toFixed(9)));
  return roundedUp <= 0 ? null : Math.max(roundedUp, moq ?? 0);
}

export function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function compareReorderRows(a: ReorderRow, b: ReorderRow): number {
  const priority = REORDER_PRIORITY[a.status] - REORDER_PRIORITY[b.status];
  if (priority !== 0) return priority;
  if (a.status === 'risk' && a.days_of_cover !== null && b.days_of_cover !== null) {
    return a.days_of_cover - b.days_of_cover || compareText(a.sku, b.sku);
  }
  return compareText(a.sku, b.sku);
}

export function computeReorder(ds: Dataset, baseDate: string | null, settings: Settings): ReorderRow[] {
  if (ds.inventory.length === 0) return [];

  const { totals: inventory } = collectLatestInventory(ds.inventory);
  const units = collectDemandUnits(ds, baseDate);
  const products = new Map(ds.products.map((product) => [product.sku, product]));
  const rows: ReorderRow[] = [];

  for (const [sku, { available, inbound }] of inventory) {
    const product = products.get(sku);
    const leadTime = product?.lead_time_days ?? null;
    const moq = product?.moq ?? null;
    const stock = available + inbound;
    const demandUnits = units.get(sku) ?? 0;
    const dailyDemand = demandUnits / DEMAND_DAYS;
    const daysOfCover = demandUnits > 0 ? (stock * DEMAND_DAYS) / demandUnits : null;
    const thresholdDays = leadTime === null ? null : leadTime + settings.safety_days;
    const status = getReorderStatus(stock, daysOfCover, thresholdDays);

    rows.push({
      sku,
      name: product?.name ?? null,
      available,
      inbound,
      stock,
      daily_demand: dailyDemand,
      days_of_cover: daysOfCover,
      lead_time_days: leadTime,
      threshold_days: thresholdDays,
      moq,
      suggested_qty: isUrgentReorder(status)
        ? computeSuggestedQty(dailyDemand, stock, leadTime, settings.target_days, moq)
        : null,
      status,
    });
  }

  return rows.sort(compareReorderRows);
}

export function stockoutGapDays({
  days_of_cover: daysOfCover,
  lead_time_days: leadTime,
}: Pick<ReorderRow, 'days_of_cover' | 'lead_time_days'>): number | null {
  if (daysOfCover === null || leadTime === null) return null;
  return Math.max(leadTime - Math.floor(daysOfCover), 0);
}

export function reliesOnInbound({
  available,
  inbound,
  daily_demand: dailyDemand,
  lead_time_days: leadTime,
}: Pick<ReorderRow, 'available' | 'inbound' | 'daily_demand' | 'lead_time_days'>): boolean {
  return inbound > 0 && leadTime !== null
    && (available === 0 || available < Number((leadTime * dailyDemand).toFixed(9)));
}

export function findSkusMissingFromInventory(
  ds: Dataset,
  baseDate: string | null,
): { snapshot_date: string; skus: string[] } | null {
  if (baseDate === null) return null;

  const { snapshotDate, totals } = collectLatestInventory(ds.inventory);
  if (snapshotDate === null) return null;

  const skus: string[] = [];
  for (const [sku, units] of collectDemandUnits(ds, baseDate)) {
    if (units > 0 && !totals.has(sku)) skus.push(sku);
  }
  return skus.length === 0 ? null : { snapshot_date: snapshotDate, skus: skus.sort(compareText) };
}

export function computeOverdue(ds: Dataset, baseDate: string | null): OverdueRow[] {
  if (baseDate === null) return [];

  const products = new Map(ds.products.map((product) => [product.sku, product]));
  const rows: OverdueRow[] = [];

  for (const po of ds.coupang_po) {
    if (compareDates(po.expected_date, baseDate) >= 0 || po.received_qty >= po.confirmed_qty) continue;

    rows.push({
      po_id: po.po_id,
      sku: po.sku,
      name: products.get(po.sku)?.name ?? null,
      expected_date: po.expected_date,
      confirmed_qty: po.confirmed_qty,
      received_qty: po.received_qty,
      shortfall_qty: po.confirmed_qty - po.received_qty,
      days_overdue: diffDays(baseDate, po.expected_date),
    });
  }

  return rows.sort((a, b) => b.days_overdue - a.days_overdue || compareText(a.po_id, b.po_id));
}

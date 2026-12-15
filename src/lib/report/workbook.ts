import { formatChangeRate, formatPointChange, formatWeek } from '@/lib/format';
import { summaryLines } from '@/lib/metrics/summary';
import type { AdStatus, DecisionKind, WeeklyReport } from '@/types';
import { cleanComment } from './ai';
import { decisionItems } from './decisions';

const KRW_FORMAT = '#,##0';
const PERCENT_FORMAT = '0.0%';
const PROFIT_LABEL = '순이익(원, 환불 차감 전)';
const MISSING_PRODUCT_NAME = '상품 마스터에 없음';

const decisionLabels: Record<DecisionKind, string> = {
  reorder: '발주',
  ad_cut: '광고 축소',
  overdue: '쿠팡 미납',
};

const adStatusLabels: Record<AdStatus, string> = {
  loss: '광고 손실',
  ok: '정상',
  none: '광고 없음',
};

const kpiIndicators = [
  ['매출(원)', 'revenue_krw'],
  [PROFIT_LABEL, 'profit_krw'],
  ['마진율', 'margin'],
  ['광고비(원)', 'ad_spend_krw'],
] as const;

export async function toWorkbook(
  report: WeeklyReport,
  warnings: string[],
  comment?: string | null,
): Promise<ArrayBuffer> {
  const exceljs = await import('exceljs');
  const { Workbook } = exceljs.default ?? exceljs;
  const workbook = new Workbook();

  const summary = workbook.addWorksheet('요약');
  summary.columns = [
    { width: 48 },
    { width: 100, style: { alignment: { wrapText: true } } },
  ];
  summary.addRow(['SellerDesk 주간 리포트']);
  summary.addRow(['기간', `${report.week.start} ~ ${report.week.end}`]);
  summary.addRow([]);
  summary.addRow(['결론', report.headline]);
  summary.addRow([]);
  summary.addRow(['3줄 요약']);
  summaryLines(report).forEach((line, index) => summary.addRow([String(index + 1), line]));
  if (warnings.length > 0) {
    summary.addRow([]);
    summary.addRow(['확인이 필요한 데이터']);
    warnings.forEach((warning, index) => summary.addRow([String(index + 1), warning]));
  }
  const cleanedComment = cleanComment(comment ?? '');
  if (cleanedComment) {
    summary.addRow([]);
    summary.addRow(['AI 코멘트 (AI 생성 · 수치는 표 기준)', cleanedComment]);
  }

  const decisions = workbook.addWorksheet('결정할 일');
  decisions.columns = [
    { header: '구분', width: 14 },
    { header: 'SKU', width: 18 },
    { header: '상품명', width: 28 },
    { header: '내용', width: 90, style: { alignment: { wrapText: true } } },
  ];
  for (const item of decisionItems(report)) {
    decisions.addRow([decisionLabels[item.kind], item.sku, item.name ?? MISSING_PRODUCT_NAME, item.text]);
  }

  const kpi = workbook.addWorksheet('KPI');
  kpi.columns = [
    { header: '지표', width: 28 },
    { header: formatWeek(report.week), width: 20 },
    { header: `전주 ${formatWeek(report.prev_week)}`, width: 22 },
    { header: '증감', width: 14 },
  ];
  for (const [label, key] of kpiIndicators) {
    const isMargin = key === 'margin';
    const change = isMargin
      ? formatPointChange(report.change?.margin_pp)
      : formatChangeRate(report.change?.[key]);
    const previous = report.previous === null ? '전주 데이터 없음' : report.previous[key] ?? undefined;
    const row = kpi.addRow([label, report.current[key] ?? undefined, previous, change]);
    const numFmt = isMargin ? PERCENT_FORMAT : KRW_FORMAT;
    row.getCell(2).numFmt = numFmt;
    if (report.previous !== null) row.getCell(3).numFmt = numFmt;
  }

  const skuDetails = workbook.addWorksheet('SKU 상세');
  skuDetails.columns = [
    { header: 'SKU', width: 18 },
    { header: '상품명', width: 28 },
    { header: '아마존 매출(원)', width: 20, style: { numFmt: KRW_FORMAT } },
    { header: '쿠팡 매출(원)', width: 20, style: { numFmt: KRW_FORMAT } },
    { header: PROFIT_LABEL, width: 28, style: { numFmt: KRW_FORMAT } },
    { header: '마진율', width: 12, style: { numFmt: PERCENT_FORMAT } },
    { header: '광고비(원)', width: 18, style: { numFmt: KRW_FORMAT } },
    { header: 'ACoS', width: 12, style: { numFmt: PERCENT_FORMAT } },
    { header: '손익분기 ACoS', width: 20, style: { numFmt: PERCENT_FORMAT } },
    { header: '광고 상태', width: 14 },
    { header: '비고', width: 24 },
  ];
  for (const row of report.sku_rows) {
    let profitNote: string | undefined;
    if (row.profit_krw !== null) {
      if (row.amazon_profit_krw === null) profitNote = '순이익에서 아마존 제외';
      else if (row.coupang_profit_krw === null) profitNote = '순이익에서 쿠팡 제외';
    }

    skuDetails.addRow([
      row.sku,
      row.name ?? MISSING_PRODUCT_NAME,
      row.amazon_revenue_krw,
      row.coupang_revenue_krw ?? undefined,
      row.profit_krw ?? undefined,
      row.margin ?? undefined,
      row.ad_spend_krw,
      row.acos ?? undefined,
      row.break_even_acos ?? undefined,
      row.ad_status === null ? undefined : adStatusLabels[row.ad_status],
      profitNote,
    ]);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  if (ArrayBuffer.isView(buffer)) {
    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength).slice().buffer;
  }
  return buffer;
}

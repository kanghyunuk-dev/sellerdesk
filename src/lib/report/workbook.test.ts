import { describe, expect, it } from 'vitest';
import { formatChangeRate, formatPointChange } from '@/lib/format';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { summaryLines } from '@/lib/metrics/summary';
import { generateSample } from '@/lib/sample/generate';
import type { WeeklyReport } from '@/types';
import { decisionItems } from './decisions';
import { toWorkbook } from './workbook';

const { report } = computeDashboard(generateSample(), DEFAULT_SETTINGS);
if (report === null) throw new Error('샘플 데이터에 주간 리포트가 필요합니다');

async function readWorkbook(weeklyReport: WeeklyReport, comment?: string | null) {
  const exceljs = await import('exceljs');
  const { Workbook } = exceljs.default ?? exceljs;
  const buffer = await toWorkbook(weeklyReport, comment);
  expect(buffer).toBeInstanceOf(ArrayBuffer);
  const workbook = await new Workbook().xlsx.load(buffer);
  workbook.eachSheet((worksheet) => {
    worksheet.eachRow((row) => {
      row.eachCell((cell) => {
        expect(cell.formula).toBeUndefined();
        expect(['number', 'string']).toContain(typeof cell.value);
      });
    });
  });
  return workbook;
}

describe('toWorkbook', { timeout: 15_000 }, () => {
  it('샘플 리포트의 네 시트에 기존 문구, KPI와 SKU 결과를 저장한다', async () => {
    const workbook = await readWorkbook(report);
    expect(workbook.worksheets.map(({ name }) => name)).toEqual(['요약', '결정할 일', 'KPI', 'SKU 상세']);
    const [summary, decisions, kpi, skuDetails] = workbook.worksheets;

    expect(summary.getCell('A1').value).toBe('SellerDesk 주간 리포트');
    expect(summary.getCell('B2').value).toBe(`${report.week.start} ~ ${report.week.end}`);
    expect(summary.getCell('B4').value).toBe(report.headline);
    expect(summary.getCell('A6').value).toBe('3줄 요약');
    expect([7, 8, 9].map((row) => summary.getCell(row, 2).value)).toEqual(summaryLines(report));
    expect(summary.actualRowCount).toBe(7);
    expect(summary.getCell('A11').value).toBeNull();
    expect(summary.getCell('A12').value).toBeNull();

    expect(decisions.actualRowCount - 1).toBe(3);
    expect(decisions.getRow(1).values).toEqual([undefined, '구분', 'SKU', '상품명', '내용']);
    const labels = ['발주', '광고 축소', '쿠팡 미납'];
    decisionItems(report).forEach(({ sku, name, text }, index) => {
      expect(decisions.getRow(index + 2).values).toEqual([undefined, labels[index], sku, name, text]);
    });

    expect(kpi.getRow(1).values).toEqual([undefined, '지표', '11/23~11/29', '전주 11/16~11/22', '증감']);
    expect(kpi.getCell('B2').value).toBe(report.current.revenue_krw);
    expect(kpi.getCell('B2').numFmt).toBe('#,##0');
    expect(kpi.getCell('C2').value).toBe(report.previous?.revenue_krw);
    expect(kpi.getCell('C2').numFmt).toBe('#,##0');
    expect(kpi.getCell('B4').value).toBe(report.current.margin);
    expect(kpi.getCell('B4').numFmt).toBe('0.0%');
    expect(kpi.getCell('D2').value).toBe(formatChangeRate(report.change?.revenue_krw));
    expect(kpi.getCell('D4').value).toBe(formatPointChange(report.change?.margin_pp));

    expect(skuDetails.actualRowCount - 1).toBe(12);
    expect(skuDetails.getRow(1).values).toEqual([
      undefined, 'SKU', '상품명', '아마존 매출(원)', '쿠팡 매출(원)', '순이익(원, 환불 제외)',
      '마진율', '광고비(원)', 'ACoS', '손익분기 ACoS', '광고 상태',
    ]);
    expect(skuDetails.getCell('A2').value).toBe(report.sku_rows[0].sku);
    expect(skuDetails.getCell('C2').value).toBe(report.sku_rows[0].amazon_revenue_krw);
    expect(skuDetails.getCell('C2').numFmt).toBe('#,##0');
    expect(skuDetails.getCell('H2').value).toBe(report.sku_rows[0].acos);
    expect(skuDetails.getCell('H2').numFmt).toBe('0.0%');
  });

  it('AI 코멘트와 수식처럼 보이는 사용자 값을 텍스트 셀에 저장한다', async () => {
    const comment = '=1+1\n광고비를 확인해 주세요.';
    const sku = '=2+2';
    const name = '=3+3';
    const workbook = await readWorkbook({
      ...report,
      reorder: [{ ...report.reorder[0], sku, name }],
      sku_rows: [{ ...report.sku_rows[0], sku, name }],
    }, comment);
    const [summary, decisions, , skuDetails] = workbook.worksheets;

    expect(summary.getCell('A11').value).toBe('AI 코멘트 (AI 생성 · 수치는 표 기준)');
    expect(summary.getCell('B11').value).toBe(comment);
    expect(summary.getCell('A12').value).toBeNull();
    expect(summary.getCell('B12').value).toBeNull();
    expect(decisions.getCell('B2').value).toBe(sku);
    expect(decisions.getCell('C2').value).toBe(name);
    expect(skuDetails.getCell('B2').value).toBe(name);
  });

  it('빠진 상품명과 전주 데이터 없음은 문구로 표시하고 계산 불가 SKU 수치는 빈 칸으로 둔다', async () => {
    const workbook = await readWorkbook({
      ...report,
      previous: null,
      change: null,
      current: { ...report.current, profit_krw: null, margin: null },
      reorder: [{ ...report.reorder[0], sku: report.sku_rows[0].sku, name: null }],
      sku_rows: [
        {
          ...report.sku_rows[0],
          name: null, coupang_revenue_krw: null, profit_krw: null,
          margin: null, acos: null, break_even_acos: null, ad_status: null,
        },
        { ...report.sku_rows[1], ad_status: 'none' },
        { ...report.sku_rows[2], ad_status: 'ok' },
        { ...report.sku_rows[3], ad_status: 'loss' },
      ],
    }, null);
    const [summary, decisions, kpi, skuDetails] = workbook.worksheets;

    expect(summary.actualRowCount).toBe(7);
    for (const row of [2, 3, 4, 5]) {
      expect(kpi.getCell(row, 3).value).toBe('전주 데이터 없음');
      expect(kpi.getCell(row, 4).value).toBe('—');
    }
    expect(kpi.getCell('B3').value).toBeNull();
    expect(kpi.getCell('B4').value).toBeNull();
    expect(decisions.getCell('C2').value).toBe('상품 마스터에 없음');
    expect(skuDetails.getCell('B2').value).toBe('상품 마스터에 없음');
    for (const column of ['D', 'E', 'F', 'H', 'I', 'J']) {
      expect(skuDetails.getCell(`${column}2`).value).toBeNull();
    }
    expect([3, 4, 5].map((row) => skuDetails.getCell(row, 10).value)).toEqual([
      '광고 없음', '정상', '광고 손실',
    ]);
  });
});

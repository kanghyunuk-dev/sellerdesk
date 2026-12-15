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

async function readWorkbook(weeklyReport: WeeklyReport, warnings: string[], comment?: string | null) {
  const exceljs = await import('exceljs');
  const { Workbook } = exceljs.default ?? exceljs;
  const buffer = await toWorkbook(weeklyReport, warnings, comment);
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
    const workbook = await readWorkbook(report, []);
    expect(workbook.worksheets.map(({ name }) => name)).toEqual(['요약', '결정할 일', 'KPI', 'SKU 상세']);
    const [summary, decisions, kpi, skuDetails] = workbook.worksheets;

    expect(summary.getCell('A1').value).toBe('SellerDesk 주간 리포트');
    expect(summary.getCell('B2').value).toBe(`${report.week.start} ~ ${report.week.end}`);
    expect(summary.getCell('B4').value).toBe(report.headline);
    expect(summary.getCell('B4').value).toContain('매출 +23.3%(아마존 −0.1%), 순이익 +26.4%(아마존 −7.6%)');
    expect(summary.getCell('A6').value).toBe('3줄 요약');
    expect([7, 8, 9].map((row) => summary.getCell(row, 2).value)).toEqual(summaryLines(report));
    expect(summary.getCell('B7').value).toContain('쿠팡 매출은 입고된 주에 잡히며 4,708,800원(전주 0원)입니다.');
    expect(summary.getCell('B8').value).toContain('리드타임이 40일이라 입고 예정 재고가 제때 들어오고 바로 발주해도 약 31일간 품절이 예상됩니다.');
    expect(summary.actualRowCount).toBe(7);
    expect(summary.getCell('A11').value).toBeNull();
    expect(summary.getCell('A12').value).toBeNull();
    workbook.eachSheet((worksheet) => {
      worksheet.eachRow((row) => {
        row.eachCell((cell) => expect(cell.value).not.toBe('확인이 필요한 데이터'));
      });
    });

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
      undefined, 'SKU', '상품명', '아마존 매출(원)', '쿠팡 매출(원)', '순이익(원, 환불 차감 전)',
      '마진율', '광고비(원)', 'ACoS', '손익분기 ACoS', '광고 상태', '비고',
    ]);
    expect(skuDetails.getCell('A2').value).toBe(report.sku_rows[0].sku);
    expect(skuDetails.getCell('C2').value).toBe(report.sku_rows[0].amazon_revenue_krw);
    expect(skuDetails.getCell('C2').numFmt).toBe('#,##0');
    expect(skuDetails.getCell('H2').value).toBe(report.sku_rows[0].acos);
    expect(skuDetails.getCell('H2').numFmt).toBe('0.0%');
    for (const [index] of report.sku_rows.entries()) {
      expect(skuDetails.getCell(`K${index + 2}`).value).toBeNull();
    }
  });

  it('한 채널만 계산한 순이익의 비고에 제외한 채널을 표시한다', async () => {
    const [amazon, coupang, unknown] = report.sku_rows;
    const workbook = await readWorkbook({
      ...report,
      sku_rows: [
        { ...amazon, amazon_profit_krw: 5_000, coupang_profit_krw: null, profit_krw: 5_000 },
        { ...coupang, amazon_profit_krw: null, coupang_profit_krw: 0, profit_krw: 0 },
        { ...unknown, amazon_profit_krw: null, coupang_profit_krw: null, profit_krw: null },
      ],
    }, []);
    const skuDetails = workbook.worksheets[3];

    expect(skuDetails.getCell('K2').value).toBe('순이익에서 쿠팡 제외');
    expect(skuDetails.getCell('K3').value).toBe('순이익에서 아마존 제외');
    expect(skuDetails.getCell('K4').value).toBeNull();
  });

  it('3줄 요약 다음에 번호를 붙인 데이터 경고를 저장하고 AI 코멘트를 맨 끝에 둔다', async () => {
    const warnings = [
      '상품 마스터에 없는 SKU: A, B',
      'C: 쿠팡 공급가가 비어 있어 쿠팡 입고 120개를 매출과 순이익에 넣지 않았습니다',
    ];
    const comment = '누락된 상품 정보를 확인해 주세요.';
    const workbook = await readWorkbook(report, warnings, comment);
    const [summary] = workbook.worksheets;

    expect([7, 8, 9].map((row) => summary.getCell(row, 2).value)).toEqual(summaryLines(report));
    expect(summary.getRow(10).values).toEqual([]);
    expect(summary.getRow(11).values).toEqual([undefined, '확인이 필요한 데이터']);
    expect(summary.getRow(12).values).toEqual([undefined, '1', warnings[0]]);
    expect(summary.getRow(13).values).toEqual([undefined, '2', warnings[1]]);
    expect(summary.getRow(14).values).toEqual([]);
    expect(summary.lastRow?.values).toEqual([undefined, 'AI 코멘트 (AI 생성 · 수치는 표 기준)', comment]);
  });

  it('AI 코멘트와 수식처럼 보이는 사용자 값을 텍스트 셀에 저장한다', async () => {
    const comment = '=1+1\n광고비를 확인해 주세요.';
    const sku = '=2+2';
    const name = '=3+3';
    const workbook = await readWorkbook({
      ...report,
      reorder: [{ ...report.reorder[0], sku, name }],
      sku_rows: [{ ...report.sku_rows[0], sku, name }],
    }, [], comment);
    const [summary, decisions, , skuDetails] = workbook.worksheets;

    expect(summary.getCell('A11').value).toBe('AI 코멘트 (AI 생성 · 수치는 표 기준)');
    expect(summary.getCell('B11').value).toBe(comment);
    expect(summary.getCell('A12').value).toBeNull();
    expect(summary.getCell('B12').value).toBeNull();
    expect(decisions.getCell('B2').value).toBe(sku);
    expect(decisions.getCell('C2').value).toBe(name);
    expect(skuDetails.getCell('B2').value).toBe(name);
  });

  it('요약 시트에 기호와 빈 줄을 정리한 AI 코멘트를 저장한다', async () => {
    const workbook = await readWorkbook(report, [], '## 요약\r\n\r\n**OF-LAM20** 발주\u2028* AR-PST48 광고 축소');
    const [summary] = workbook.worksheets;

    expect(summary.lastRow?.values).toEqual([
      undefined, 'AI 코멘트 (AI 생성 · 수치는 표 기준)', '요약\nOF-LAM20 발주\n- AR-PST48 광고 축소',
    ]);
  });

  it.each(['   ', '##\n**'])('코멘트가 %j이면 요약 시트에 AI 코멘트 행을 추가하지 않는다', async (comment) => {
    const workbook = await readWorkbook(report, [], comment);
    const [summary] = workbook.worksheets;

    expect(summary.actualRowCount).toBe(7);
    expect(summary.getCell('A11').value).toBeNull();
  });

  it.each(['+1+1', '-2+2', '@SUM(A1)'])('%s로 시작하는 값을 원문 그대로 텍스트 셀에 저장한다', async (sku) => {
    const name = `${sku} 상품`;
    const comment = `${sku}\n광고비를 확인해 주세요.`;
    const warning = `${sku}: 공장 단가 값이 비어 있어 순이익을 계산하지 않았습니다`;
    const workbook = await readWorkbook({
      ...report,
      reorder: [{ ...report.reorder[0], sku, name }],
      sku_rows: [{ ...report.sku_rows[0], sku, name }],
    }, [warning], comment);
    const [summary, decisions, , skuDetails] = workbook.worksheets;

    expect(decisions.getCell('B2').value).toBe(sku);
    expect(decisions.getCell('C2').value).toBe(name);
    expect(skuDetails.getCell('A2').value).toBe(sku);
    expect(skuDetails.getCell('B2').value).toBe(name);
    expect(summary.getCell('B12').value).toBe(warning);
    expect(summary.getCell('B14').value).toBe(comment);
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
    }, [], null);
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

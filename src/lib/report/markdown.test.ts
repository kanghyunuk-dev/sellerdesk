import { describe, expect, it } from 'vitest';
import { formatChangeArrow, formatKrw, formatPercent } from '@/lib/format';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { summaryLines } from '@/lib/metrics/summary';
import { generateSample } from '@/lib/sample/generate';
import { decisionItems } from './decisions';
import { toMarkdown } from './markdown';

const { report } = computeDashboard(generateSample(), DEFAULT_SETTINGS);
if (report === null || report.change === null) {
  throw new Error('샘플 데이터에 전주 대비 증감이 있는 주간 리포트가 필요합니다');
}
const { current, change } = report;

describe('toMarkdown', () => {
  it('샘플 리포트의 결론, 3줄 요약, 결정할 일, KPI를 순서대로 담는다', () => {
    const result = toMarkdown(report, []);
    const decisionLabels = ['발주', '광고 축소', '쿠팡 미납'];
    const decisions = decisionItems(report).map(({ name, sku, text }, index) =>
      `- ${decisionLabels[index]} · ${name}(${sku}): ${text}`,
    );

    expect(result.split('\n\n').map((section) => section.split('\n'))).toEqual([
      [report.headline, 'SellerDesk 주간 리포트 · 11/23~11/29'],
      ['[3줄 요약]', ...summaryLines(report).map((line) => `- ${line}`)],
      ['[결정할 일 3건]', ...decisions],
      [
        '[KPI (전주 대비)]',
        `- 매출 ${formatKrw(current.revenue_krw)} (${formatChangeArrow(change.revenue_krw)?.text})`,
        `- 순이익(환불 차감 전) ${formatKrw(current.profit_krw)} (${formatChangeArrow(change.profit_krw)?.text})`,
        `- 마진율 ${formatPercent(current.margin)} (${formatChangeArrow(change.margin_pp, { points: true })?.text})`,
        `- 광고비 ${formatKrw(current.ad_spend_krw)} (${formatChangeArrow(change.ad_spend_krw, { invert: true })?.text})`,
      ],
    ]);
    expect(result.split('\n')[0]).toContain('매출 +23.3%(아마존 −0.1%), 순이익 +26.4%(아마존 −7.6%)');
    expect(result).toContain('쿠팡 매출은 입고된 주에 잡히며 4,708,800원(전주 0원)입니다.');
    expect(result).toContain('리드타임이 40일이라 입고 예정 재고가 제때 들어오고 바로 발주해도 약 31일간 품절이 예상됩니다.');
    expect(result).toContain(`- 매출 ${formatKrw(current.revenue_krw)} (▲ `);
    expect(result).not.toMatch(/#|\*\*|\||\r|\n{3}/);
    expect(result.endsWith('\n')).toBe(false);
  });

  it('결정할 일이 없으면 개수 대신 없음으로 표시한다', () => {
    const result = toMarkdown({ ...report, reorder: [], ad_loss: [], overdue: [] }, []);

    expect(result.split('\n\n')[2]).toBe('[결정할 일]\n- 없음');
  });

  it('상품명이 없는 결정 항목에는 SKU만 표시한다', () => {
    const reorder = [{ ...report.reorder[0], name: null }];
    const reportWithoutName = { ...report, reorder };
    const [item] = decisionItems(reportWithoutName);

    expect(toMarkdown(reportWithoutName, []).split('\n\n')[2].split('\n')[1])
      .toBe(`- 발주 · ${item.sku}: ${item.text}`);
  });

  it.each(['\n', '\r', '\u0085', '\u2028', '\u2029', '\v', '\f'])(
    '결론과 상품명의 줄 구분 문자 %j를 공백으로 바꿔 목록 형식을 유지한다',
    (separator) => {
      const reorder = [{ ...report.reorder[0], name: `코팅 ${separator} 시트` }];
      const multilineReport = { ...report, headline: '성과. \r\n  결정.', reorder };
      const [item] = decisionItems(multilineReport);
      const lines = toMarkdown(multilineReport, []).split('\n');

      expect(lines).toContain(`- 발주 · 코팅 시트(${item.sku}): ${item.text}`);
      expect(lines.find((line) => line.startsWith('- 품절·품절 위험 SKU는')))
        .toContain('가장 급한 SKU는 코팅 시트(');
      expect(lines.filter((line) => line && !line.startsWith('- ') && !line.startsWith('[')))
        .toEqual(['성과. 결정.', 'SellerDesk 주간 리포트 · 11/23~11/29']);
    },
  );

  it('결론 끝의 줄바꿈을 지우고 상품명과 SKU의 앞뒤 공백을 조합 전에 지운다', () => {
    const reorder = [{ ...report.reorder[0], name: ' 코팅 시트\n', sku: '\tOF-LAM20\u0085' }];
    const multilineReport = { ...report, headline: ' 성과. 결정.\n', reorder };
    const [item] = decisionItems(multilineReport);
    const lines = toMarkdown(multilineReport, []).split('\n');

    expect(lines[0]).toBe('성과. 결정.');
    expect(lines).toContain(`- 발주 · 코팅 시트(OF-LAM20): ${item.text}`);
  });

  it('결정 항목의 SKU와 세부 문구 안의 줄바꿈을 정리하고 기호는 유지한다', () => {
    const overdue = [{ ...report.overdue[0], sku: 'A#\r B|', name: '**상품**', po_id: '\v PO\n 01' }];
    const result = toMarkdown({ ...report, overdue }, []);

    expect(result).toMatch(/^- 쿠팡 미납 · \*\*상품\*\*\(A# B\|\): PO 01 미입고 /m);
  });

  it('전주 데이터가 없으면 KPI 네 줄의 증감 자리에 같은 안내를 표시한다', () => {
    const result = toMarkdown({ ...report, previous: null, change: null }, []);
    const [, ...kpiLines] = result.split('\n\n')[3].split('\n');

    expect(kpiLines).toEqual([
      `- 매출 ${formatKrw(current.revenue_krw)} (전주 데이터 없음)`,
      `- 순이익(환불 차감 전) ${formatKrw(current.profit_krw)} (전주 데이터 없음)`,
      `- 마진율 ${formatPercent(current.margin)} (전주 데이터 없음)`,
      `- 광고비 ${formatKrw(current.ad_spend_krw)} (전주 데이터 없음)`,
    ]);
  });

  it('전주 데이터가 있어도 특정 지표의 증감을 계산할 수 없으면 그 지표에만 대시를 표시한다', () => {
    const result = toMarkdown({ ...report, change: { ...change, profit_krw: null } }, []);
    const [, ...kpiLines] = result.split('\n\n')[3].split('\n');

    expect(kpiLines.filter((line) => line.endsWith('(—)')))
      .toEqual([`- 순이익(환불 차감 전) ${formatKrw(current.profit_krw)} (—)`]);
  });

  it('경고 두 개를 마지막 절에 입력 순서대로 담는다', () => {
    const warnings = ['상품 마스터에 없는 SKU: A, B', '리드타임이 비어 있는 SKU: C'] as const;

    expect(toMarkdown(report, warnings).split('\n\n').at(-1))
      .toBe(`[확인이 필요한 데이터]\n- ${warnings[0]}\n- ${warnings[1]}`);
  });

  it('경고의 앞뒤 공백을 지우고 줄바꿈이 든 공백만 합친다', () => {
    expect(toMarkdown(report, [' \tA  B \r\n C \t']).split('\n\n').at(-1))
      .toBe('[확인이 필요한 데이터]\n- A  B C');
  });

  it('앞뒤 공백을 지운 AI 코멘트를 KPI 뒤와 경고 앞에 담는다', () => {
    const sections = toMarkdown(report, ['상품 마스터에 없는 SKU: A'], '  좋은 주였습니다.  ').split('\n\n');

    expect(sections[3]).toMatch(/^\[KPI \(전주 대비\)\]\n/);
    expect(sections[4]).toBe('[AI 코멘트 (AI 생성 · 수치는 위 목록 기준)]\n좋은 주였습니다.');
    expect(sections[5]).toBe('[확인이 필요한 데이터]\n- 상품 마스터에 없는 SKU: A');
  });

  it('여러 줄인 코멘트의 줄바꿈을 LF로 맞춘다', () => {
    const result = toMarkdown(report, [], '  좋은 주였습니다.\r\n광고비를 확인해 주세요.\r\n');

    expect(result.split('\n\n').at(-1))
      .toBe('[AI 코멘트 (AI 생성 · 수치는 위 목록 기준)]\n좋은 주였습니다.\n광고비를 확인해 주세요.');
  });

  it('AI 코멘트의 기호를 지우고 절 사이에만 빈 줄을 둔다', () => {
    const result = toMarkdown(report, ['데이터를 확인해 주세요.'], '## 요약\n\n**OF-LAM20** 발주\n\n• AR-PST48 광고 축소');
    const sections = result.split('\n\n');

    expect(sections).toHaveLength(6);
    expect(sections[4]).toBe('[AI 코멘트 (AI 생성 · 수치는 위 목록 기준)]\n요약\nOF-LAM20 발주\n- AR-PST48 광고 축소');
    expect(result).not.toMatch(/#|\*\*|\n{3}/);
  });

  it.each([undefined, '   ', '##\n**'])('코멘트가 %j이면 AI 코멘트 절을 생략한다', (comment) => {
    expect(toMarkdown(report, [], comment)).not.toContain('[AI 코멘트');
  });
});

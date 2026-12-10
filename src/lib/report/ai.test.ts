import { describe, expect, it } from 'vitest';
import { formatDays, formatDecimal1, formatInt, formatKrw, formatPercent, formatUsd } from '@/lib/format';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { generateSample } from '@/lib/sample/generate';
import { cleanComment, toAiInput } from './ai';

const { report, trend } = computeDashboard(generateSample(), DEFAULT_SETTINGS);
if (report === null) throw new Error('샘플 데이터에 주간 리포트가 필요합니다');

describe('toAiInput', () => {
  it('샘플 리포트에서 집계 수치와 SKU 코드만 보낸다', () => {
    const [reorder] = report.reorder;
    const [adLoss] = report.ad_loss;
    const [overdue] = report.overdue;
    const input = toAiInput(report, trend);

    expect(Object.keys(input).sort()).toEqual([
      'ad_loss', 'kpis', 'movers', 'overdue', 'prev_week', 'reorder', 'trend', 'week',
    ]);
    expect(input.week).toBe('11/23~11/29');
    expect(input.prev_week).toBe('11/16~11/22');
    expect(input.kpis.map(({ label }) => label)).toEqual(['매출', '아마존 매출', '쿠팡 매출', '순이익', '마진율', '광고비']);
    expect(input.kpis[0]).toStrictEqual({
      label: '매출', current: '24,825,330원', previous: '20,134,646원', change: '23.3% 증가',
    });
    expect(input.kpis[1].change).toBe('0.1% 감소');
    expect(input.kpis[2]).toMatchObject({ previous: '0원', change: '—' });
    expect(input.kpis[4].change).toBe('0.9%p 상승');
    expect(input.movers[0]).toMatchObject({ sku: 'OF-LAM100', profit_change: '734,768원 증가' });
    expect(input.movers.find(({ sku }) => sku === 'AR-PST48')?.profit_change).toBe('441,588원 감소');
    expect(input.reorder).toStrictEqual([{
      sku: 'OF-LAM20',
      status: '품절 위험',
      available: formatInt(reorder.available),
      inbound: formatInt(reorder.inbound),
      daily_demand: formatDecimal1(reorder.daily_demand),
      days_of_cover: '9일',
      lead_time: '40일',
      threshold: '54일',
      suggested_qty: '1,468',
      moq: formatInt(reorder.moq),
    }]);
    expect(input.ad_loss).toStrictEqual([{
      sku: adLoss.sku,
      acos: formatPercent(adLoss.acos),
      break_even_acos: formatPercent(adLoss.break_even_acos),
      ad_spend: formatUsd(adLoss.ad_spend_usd),
      ad_sales: formatUsd(adLoss.ad_sales_usd),
      revenue: formatKrw(adLoss.revenue_krw),
      profit: formatKrw(adLoss.profit_krw),
      margin: formatPercent(adLoss.margin),
    }]);
    expect(input.overdue).toStrictEqual([{
      sku: overdue.sku,
      expected_date: overdue.expected_date,
      confirmed_qty: formatInt(overdue.confirmed_qty),
      received_qty: formatInt(overdue.received_qty),
      shortfall_qty: formatInt(overdue.shortfall_qty),
      days_overdue: formatDays(overdue.days_overdue),
    }]);
    expect(input.trend.map(({ week }) => week)).toEqual([
      '10/19~10/25', '10/26~11/1', '11/2~11/8', '11/9~11/15', '11/16~11/22', '11/23~11/29',
    ]);
    expect(input.trend.at(-1)).toStrictEqual({
      week: '11/23~11/29', revenue: '24,825,330원', profit: formatKrw(report.current.profit_krw),
    });
    expect(JSON.stringify(input)).not.toContain('코팅 시트');
  });

  it('결정할 일 목록마다 원래 순서대로 앞 5개만 남긴다', () => {
    const skus = Array.from({ length: 7 }, (_, index) => `SKU-${7 - index}`);
    const input = toAiInput({
      ...report,
      reorder: skus.map((sku, index) => ({ ...report.reorder[0], sku, status: index === 0 ? 'stockout' : 'risk' })),
      ad_loss: skus.map((sku) => ({ ...report.ad_loss[0], sku })),
      overdue: skus.map((sku) => ({ ...report.overdue[0], sku })),
    }, trend);

    expect(input.reorder.map(({ sku }) => sku)).toEqual(skus.slice(0, 5));
    expect(input.reorder[0].status).toBe('품절');
    expect(input.ad_loss.map(({ sku }) => sku)).toEqual(skus.slice(0, 5));
    expect(input.overdue.map(({ sku }) => sku)).toEqual(skus.slice(0, 5));
  });

  it('한쪽 주에만 있는 SKU를 포함해 순이익 변화가 큰 5개를 고른다', () => {
    const row = {
      ...report.sku_rows[0],
      revenue_krw: 5_000,
      amazon_revenue_krw: 5_000,
      coupang_revenue_krw: null,
      ad_spend_usd: 2.5,
      margin: 0.2,
      acos: 0.3,
      break_even_acos: 0.4,
    };
    const input = toAiInput({
      ...report,
      sku_rows: [
        { ...row, sku: 'B', profit_krw: 1_000 },
        { ...row, sku: 'C', profit_krw: 500 },
        { ...row, sku: 'D', profit_krw: 400 },
        { ...row, sku: 'E', profit_krw: 300 },
        { ...row, sku: 'F', profit_krw: 200 },
        { ...row, sku: 'G', profit_krw: null },
        { ...row, sku: 'H', profit_krw: 9_000 },
        { ...row, sku: 'I', profit_krw: 9_000 },
      ],
      prev_sku_rows: [
        { ...row, sku: 'A', profit_krw: 1_000 },
        { ...row, sku: 'G', profit_krw: 9_000 },
        { ...row, sku: 'H', profit_krw: null },
        { ...row, sku: 'I', profit_krw: 9_000 },
      ],
    }, []);

    expect(input.movers.map(({ sku }) => sku)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(input.movers[0]).toStrictEqual({
      sku: 'A', profit_change: '1,000원 감소', revenue: '0원', prev_revenue: '5,000원',
      revenue_change: '100.0% 감소', profit: '0원', prev_profit: '1,000원', margin: '—', prev_margin: '20.0%',
      amazon_revenue: '0원', coupang_revenue: '0원', ad_spend: '$0.00', prev_ad_spend: '$2.50',
      acos: '—', break_even_acos: '—',
    });
    expect(input.movers[1]).toStrictEqual({
      sku: 'B', profit_change: '1,000원 증가', revenue: '5,000원', prev_revenue: '0원',
      revenue_change: '—', profit: '1,000원', prev_profit: '0원', margin: '20.0%', prev_margin: '—',
      amazon_revenue: '5,000원', coupang_revenue: '—', ad_spend: '$2.50', prev_ad_spend: '$0.00',
      acos: '30.0%', break_even_acos: '40.0%',
    });
  });

  it('전주 데이터가 없으면 전주 값과 증감은 —로 표시하고 순이익 변화 목록은 비운다', () => {
    const input = toAiInput({ ...report, previous: null }, trend);

    expect(input.kpis).toHaveLength(6);
    expect(input.kpis.every((row) => row.previous === '—' && row.change === '—')).toBe(true);
    expect(input.movers).toEqual([]);
  });

  it('증감 글에 반올림과 계산할 수 없는 값을 반영한다', () => {
    const input = toAiInput({
      ...report,
      change: { revenue_krw: 0.0004, profit_krw: null, margin_pp: -0.009, ad_spend_krw: -0.0004 },
      sku_rows: [{ ...report.sku_rows[0], sku: 'A', profit_krw: 0.6 }],
      prev_sku_rows: [{ ...report.sku_rows[0], sku: 'A', profit_krw: 1 }],
    }, [{ week_start: '2026-11-23', revenue_krw: 0, profit_krw: null }]);

    expect(input.kpis.map(({ change }) => change)).toEqual([
      '변화 없음', '0.1% 감소', '—', '—', '0.9%p 하락', '변화 없음',
    ]);
    expect(input.movers[0].profit_change).toBe('변화 없음');
    expect(input.trend).toStrictEqual([{ week: '11/23~11/29', revenue: '0원', profit: '—' }]);
  });
});

describe('cleanComment', () => {
  it('제목 기호와 굵게 표시와 빈 줄을 지우고 글머리 기호를 바꾼다', () => {
    const text = '## 요약\n\n**OF-LAM20**을 먼저 발주하세요.\n\n* AR-PST48 광고 축소';

    expect(cleanComment(text)).toBe('요약\nOF-LAM20을 먼저 발주하세요.\n- AR-PST48 광고 축소');
  });

  it.each(['\r\n', '\r', '\n', '\u0085', '\u2028', '\u2029', '\v', '\f'])(
    '줄 구분 문자 %j를 LF로 바꾼다',
    (separator) => {
      expect(cleanComment(`첫 줄${separator}둘째 줄`)).toBe('첫 줄\n둘째 줄');
    },
  );

  it('줄의 공백, 밑줄, 백틱을 정리하고 점 목록을 바꾼다', () => {
    expect(cleanComment('  • __광고__ `AR-PST48`  \n  ` `  ')).toBe('- 광고 AR-PST48');
  });

  it.each([' \t\n \r\n ', '###\n**\n__\n` `'])('정리할 내용만 있는 %j는 빈 글이 된다', (text) => {
    expect(cleanComment(text)).toBe('');
  });

  it.each(['SKU 2개의 광고를 확인하세요.', '- AR-PST48 광고 축소'])('%j를 그대로 둔다', (text) => {
    expect(cleanComment(text)).toBe(text);
  });
});

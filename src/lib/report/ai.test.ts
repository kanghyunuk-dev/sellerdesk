import { describe, expect, it } from 'vitest';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { generateSample } from '@/lib/sample/generate';
import {
  actionLinesMatch, cleanComment, findUnknownNumbers, productNames, toAiInput, withActionHeads, withProductNames,
} from './ai';

const { report, trend } = computeDashboard(generateSample(), DEFAULT_SETTINGS);
if (report === null) throw new Error('샘플 데이터에 주간 리포트가 필요합니다');

describe('toAiInput', () => {
  it('샘플 리포트에서 집계 수치와 SKU 코드만 보낸다', () => {
    const input = toAiInput(report, trend);

    expect(Object.keys(input).sort()).toEqual([
      'actions', 'coupang_weeks', 'kpis', 'movers', 'prev_week', 'trend', 'week',
    ]);
    expect(Object.keys(input).at(-1)).toBe('coupang_weeks');
    expect(input.coupang_weeks).toBe('최근 6주 중 3주');
    expect(input.week).toBe('11/23~11/29');
    expect(input.prev_week).toBe('11/16~11/22');
    expect(input.kpis.map(({ label }) => label)).toEqual(['매출', '아마존 매출', '쿠팡 매출', '순이익', '마진율', '광고비']);
    expect(input.kpis[0]).toStrictEqual({
      label: '매출', current: '24,825,330원', previous: '20,134,646원', change: '23.3% 증가',
    });
    expect(input.kpis[1].change).toBe('0.1% 감소');
    expect(input.kpis[2]).toMatchObject({ previous: '0원', change: '—' });
    expect(input.kpis[4].change).toBe('0.9%p 상승');
    expect(input.movers[0]).toMatchObject({
      sku: 'OF-LAM100', profit_change: '734,768원 증가',
      amazon_profit_change: '5,768원 증가', coupang_profit_change: '729,000원 증가',
    });
    expect(input.movers.find(({ sku }) => sku === 'AR-PST48')).toMatchObject({
      profit_change: '441,588원 감소',
      amazon_profit_change: '441,588원 감소', coupang_profit_change: '변화 없음',
    });
    expect(input.actions).toEqual([
      {
        kind: '발주', sku: 'OF-LAM20', status: '품절 위험', available: '120', inbound: '30', daily_demand: '16.2',
        days_of_cover: '9일', lead_time: '40일', suggested_qty: '1,468', stockout_outlook: '입고 예정 재고가 제때 들어오고 바로 발주해도 약 31일간 품절',
      },
      {
        kind: '광고 축소', sku: 'AR-PST48', acos: '65.0%', break_even_acos: '41.5%', ad_spend: '$467.84',
        prev_ad_spend: '$152.42', ad_loss: '236,462원', revenue_change: '변화 없음', margin: '18.9%',
      },
      {
        kind: '쿠팡 미납', sku: 'PE-GRIP', expected_date: '11/25', confirmed_qty: '60', received_qty: '24',
        shortfall_qty: '36', days_overdue: '4일',
      },
    ]);
    expect(input.actions.map((action) => Object.keys(action)[0])).toEqual(['kind', 'kind', 'kind']);
    expect(input.trend.map(({ week }) => week)).toEqual([
      '10/19~10/25', '10/26~11/1', '11/2~11/8', '11/9~11/15', '11/16~11/22', '11/23~11/29',
    ]);
    expect(input.trend[5]).toStrictEqual({
      week: '11/23~11/29', revenue: '24,825,330원', amazon_revenue: '20,116,530원',
      coupang_revenue: '4,708,800원', profit: '9,471,584원',
    });
    expect(Object.keys(input.trend[5])).toEqual(['week', 'revenue', 'amazon_revenue', 'coupang_revenue', 'profit']);
    expect(input.trend[4].coupang_revenue).toBe('0원');
    expect(JSON.stringify(input)).not.toContain('코팅 시트');
  });

  it('쿠팡 매출이 있었던 주는 AI에 보낸 최근 6주에서만 센다', () => {
    const lastSix = trend.slice(-6).map((point) => ({ ...point, coupang_revenue_krw: 1 }));
    expect(toAiInput(report, lastSix).coupang_weeks).toBe('최근 6주 중 6주');

    const earlierWeek = { ...trend[trend.length - 7], coupang_revenue_krw: 1 };
    const weekWithoutSales = { ...lastSix[0], coupang_revenue_krw: 0 };
    expect(toAiInput(report, [earlierWeek, weekWithoutSales, ...lastSix.slice(1)]).coupang_weeks)
      .toBe('최근 6주 중 5주');
  });

  it('할 일을 순서대로 합쳐 발주 2개와 첫 광고 축소만 남긴다', () => {
    const input = toAiInput({
      ...report,
      reorder: [
        { ...report.reorder[0], sku: 'STOCKOUT', status: 'stockout' },
        { ...report.reorder[0], sku: 'RISK', status: 'risk' },
      ],
      ad_loss: ['AD-B', 'AD-A'].map((sku) => ({ ...report.ad_loss[0], sku })),
      overdue: [{ ...report.overdue[0], sku: 'OVERDUE' }],
    }, trend);

    expect(input.actions).toMatchObject([
      { kind: '발주', sku: 'STOCKOUT', status: '품절' },
      { kind: '발주', sku: 'RISK', status: '품절 위험' },
      { kind: '광고 축소', sku: 'AD-B' },
    ]);
  });

  it.each([
    [50, 40, 810, 0, '바로 발주하면 품절 전 입고'],
    [40, 40, 648, 0, '바로 발주하면 품절 전 입고'],
    [43, 40, 0, 700, '입고 예정 재고가 제때 오면 품절 전 입고'],
    [0, 36, 120, 30, '입고 예정 재고가 제때 들어오고 바로 발주해도 약 36일간 품절'],
    [9.9, 40, 120, 30, '입고 예정 재고가 제때 들어오고 바로 발주해도 약 31일간 품절'],
    [37, 40, 600, 0, '바로 발주해도 약 3일간 품절'],
    [9, 0, 120, 30, '바로 발주하면 품절 전 입고'],
    [9, null, 120, 30, '리드타임 없음'],
    [null, 40, 120, 30, '—'],
  ] as const)(
    '소진 예상일 %s, 리드타임 %s, 가용 %i개, 입고 예정 %i개이면 품절 전망은 %s이다',
    (daysOfCover, leadTime, available, inbound, outlook) => {
      const input = toAiInput({
        ...report,
        reorder: [{
          ...report.reorder[0], available, inbound, stock: available + inbound, daily_demand: 16.2,
          days_of_cover: daysOfCover, lead_time_days: leadTime,
        }],
      }, []);

      expect(input.actions[0]).toMatchObject({ kind: '발주', stockout_outlook: outlook });
    },
  );

  it.each([
    [0, 0, '0일', '지금 품절'],
    [0, null, '리드타임 없음', '리드타임 없음'],
    [0, 40, '40일', '바로 발주해도 약 40일간 품절'],
    [null, 0, '0일', '—'],
    [null, null, '리드타임 없음', '리드타임 없음'],
  ] as const)('품절 행의 소진 예상일이 %s이고 리드타임이 %s이면 리드타임은 %s, 전망은 %s이다',
    (daysOfCover, leadTime, leadTimeText, outlook) => {
      const row = report.reorder[0];
      const input = toAiInput({
        ...report,
        reorder: [{
          ...row, available: 0, inbound: 0, stock: 0, status: 'stockout',
          days_of_cover: daysOfCover, lead_time_days: leadTime,
          suggested_qty: leadTime === null ? null : row.suggested_qty,
        }],
      }, []);

      expect(input.actions[0]).toMatchObject({
        kind: '발주', status: '품절', lead_time: leadTimeText, stockout_outlook: outlook,
        suggested_qty: leadTime === null ? '—' : '1,468',
      });
    },
  );

  it.each([
    [null, 0.4, '12,345원'],
    [null, null, '12,345원'],
    [0.65, null, '—'],
    [0, 0.4, '—'],
  ] as const)('ACoS가 %s이고 손익분기 ACoS가 %s이면 광고 손실액은 %s이다', (acos, breakEvenAcos, adLoss) => {
    const input = toAiInput({
      ...report,
      reorder: [],
      ad_loss: [{ ...report.ad_loss[0], acos, break_even_acos: breakEvenAcos, ad_spend_krw: 12_345 }],
      prev_sku_rows: [],
    }, []);

    expect(input.actions[0]).toMatchObject({
      kind: '광고 축소', ad_loss: adLoss, prev_ad_spend: '$0.00', revenue_change: '—',
    });
  });

  it('결정할 일이 없으면 할 일 목록을 비운다', () => {
    const input = toAiInput({ ...report, reorder: [], ad_loss: [], overdue: [] }, []);

    expect(input.actions).toEqual([]);
    expect(input.coupang_weeks).toBe('최근 0주 중 0주');
  });

  it('한쪽 주에만 있는 SKU를 포함해 순이익 변화가 큰 5개를 고른다', () => {
    const row = {
      ...report.sku_rows[0],
      revenue_krw: 5_000,
      amazon_revenue_krw: 5_000,
      coupang_revenue_krw: null,
      amazon_profit_krw: 1_000,
      coupang_profit_krw: null,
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
      acos: '—', break_even_acos: '—', amazon_profit_change: '1,000원 감소', coupang_profit_change: '—',
    });
    expect(input.movers[1]).toStrictEqual({
      sku: 'B', profit_change: '1,000원 증가', revenue: '5,000원', prev_revenue: '0원',
      revenue_change: '—', profit: '1,000원', prev_profit: '0원', margin: '20.0%', prev_margin: '—',
      amazon_revenue: '5,000원', coupang_revenue: '—', ad_spend: '$2.50', prev_ad_spend: '$0.00',
      acos: '30.0%', break_even_acos: '40.0%', amazon_profit_change: '1,000원 증가', coupang_profit_change: '—',
    });
  });

  it('양쪽 주에 행이 있어도 채널 순이익이 비어 있으면 해당 채널의 증감은 —이다', () => {
    const row = report.sku_rows[0];
    const input = toAiInput({
      ...report,
      sku_rows: [{ ...row, profit_krw: 2_000, amazon_profit_krw: null, coupang_profit_krw: 2_000 }],
      prev_sku_rows: [{ ...row, profit_krw: 1_000, amazon_profit_krw: 1_000, coupang_profit_krw: null }],
    }, []);

    expect(input.movers[0]).toMatchObject({
      profit_change: '1,000원 증가', amazon_profit_change: '—', coupang_profit_change: '—',
    });
  });

  it('전주 데이터가 없으면 KPI와 광고비에 그 이유를 표시하고 순이익 변화 목록은 비운다', () => {
    const input = toAiInput({ ...report, previous: null }, trend);

    expect(input.kpis).toHaveLength(6);
    expect(input.kpis.map(({ previous, change }) => [previous, change]))
      .toEqual(Array.from({ length: 6 }, () => ['전주 데이터 없음', '—']));
    expect(input.actions.find(({ kind }) => kind === '광고 축소')).toMatchObject({
      prev_ad_spend: '전주 데이터 없음', revenue_change: '—',
    });
    expect(input.movers).toEqual([]);
  });

  it('증감 글에 반올림과 계산할 수 없는 값을 반영한다', () => {
    const input = toAiInput({
      ...report,
      change: { revenue_krw: 0.0004, profit_krw: null, margin_pp: -0.009, ad_spend_krw: -0.0004 },
      sku_rows: [{ ...report.sku_rows[0], sku: 'A', profit_krw: 0.6 }],
      prev_sku_rows: [{ ...report.sku_rows[0], sku: 'A', profit_krw: 1 }],
    }, [{ week_start: '2026-11-23', revenue_krw: 0, amazon_revenue_krw: 0, coupang_revenue_krw: 0, profit_krw: null }]);

    expect(input.kpis.map(({ change }) => change)).toEqual([
      '변화 없음', '0.1% 감소', '—', '—', '0.9%p 하락', '변화 없음',
    ]);
    expect(input.movers[0].profit_change).toBe('변화 없음');
    expect(input.trend).toStrictEqual([{
      week: '11/23~11/29', revenue: '0원', amazon_revenue: '0원', coupang_revenue: '0원', profit: '—',
    }]);
    expect(input.coupang_weeks).toBe('최근 1주 중 0주');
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

  it('해석은 문장마다 나누고 할 일의 이유는 한 줄에 둔다', () => {
    const first = '매출이 줄었습니다.';
    const second = '쿠팡 입고가 없는 주입니다.';
    const action = '1. 바로 발주해도 약 31일간 품절이 예상됩니다. 리드타임이 40일입니다.';
    const otherAction = '2) 광고 손실이 발생했습니다. 광고비가 늘었습니다.';

    expect(cleanComment(`${first} ${second}\n${action}\n${otherAction}`))
      .toBe([first, second, action, otherAction].join('\n'));
  });

  it('다. 뒤의 공백만 줄바꿈으로 바꾼다', () => {
    const questions = '마진율은 38.2%인가요. 광고비는 $467.84인가요?';
    const first = `${questions} 마진율은 38.2%입니다.`;
    const second = '광고비는 $467.84입니다.';

    expect(cleanComment(`${first} \t  ${second}`)).toBe(`${first}\n${second}`);
  });

  it('문장과 기호를 한 번 정리한 결과를 다시 정리해도 같다', () => {
    const text = ' ## 매출이 줄었습니다.  **# 쿠팡** 입고가 없는 주입니다.\r\n\r\n2) 광고비가 늘었습니다. 손실이 발생했습니다.';
    const cleaned = cleanComment(text);

    expect(cleaned).toBe('매출이 줄었습니다.\n쿠팡 입고가 없는 주입니다.\n2) 광고비가 늘었습니다. 손실이 발생했습니다.');
    expect(cleanComment(cleaned)).toBe(cleaned);
  });
});

describe('actionLinesMatch', () => {
  const input = toAiInput(report, trend);
  const interpretation = '쿠팡 입고 흐름이 되풀이됩니다.\n아마존 광고비가 늘었습니다.';
  const actionLines = ['1. 품절이 예상됩니다.', '2) 광고 손실이 발생했습니다.', '3. 입고가 지연되었습니다.'];

  it('해석 뒤에 할 일 수만큼 번호 줄이 있고 이유에 SKU가 없어도 통과한다', () => {
    expect(actionLinesMatch([interpretation, ...actionLines].join('\n'), input)).toBe(true);
  });

  it('각 이유에 자기 SKU만 있으면 통과한다', () => {
    const lines = [
      '1. OF-LAM20은 품절이 예상됩니다. OF-LAM20의 리드타임이 40일입니다.',
      '2) AR-PST48의 광고 손실이 발생했습니다.',
      '3. PE-GRIP은 입고가 지연되었습니다.',
    ];

    expect(actionLinesMatch([interpretation, ...lines].join('\n'), input)).toBe(true);
  });

  it('품절 전망의 일수를 다른 SKU로 세지 않는다', () => {
    const withNumericSku = {
      ...input,
      movers: [{ ...input.movers[0], sku: '31' }],
      actions: input.actions.slice(0, 1),
    };

    expect(actionLinesMatch('1. 바로 발주해도 약 31일간 품절이 예상됩니다.', withNumericSku)).toBe(true);
  });

  it.each(['1. OF-LAM20', '1. OF-LAM20:', '1. OF-LAM20을  ', '1.   ', '1. OF-LAM20 1,468개 발주 —'])(
    '이유가 비어 있는 번호 줄은 실패한다 (%s)',
    (line) => {
      const comment = [interpretation, line, ...actionLines.slice(1)].join('\n');

      expect(actionLinesMatch(comment, input)).toBe(false);
    },
  );

  it.each([
    ['1. OF-LAM20 1,468개 발주', false],
    ['1. OF-LAM20 1,468개 발주.', false],
    ['1. 1,468개 발주', false],
    ['1. OF-LAM20 1,468개 발주 . — – - :', false],
    ['1. OF-LAM20 상품', false],
    ['1. OF-LAM20 —', false],
    ['1. OF-LAM20 상품은 지금 품절 상태입니다.', true],
    ['1. OF-LAM20 — 바로 발주해도 약 31일간 품절이 예상됩니다.', true],
  ] as const)('발주 줄에 실제 이유가 있는지 확인한다 (%s)', (line, expected) => {
    const comment = ['쿠팡 입고 흐름이 되풀이됩니다.', line, ...actionLines.slice(1)].join('\n');

    expect(actionLinesMatch(comment, input)).toBe(expected);
  });

  it.each([
    ['2. AR-PST48 광고 축소', false],
    ['2. AR-PST48 광고 축소가 필요합니다.', true],
  ] as const)('광고 축소 줄에 실제 이유가 있는지 확인한다 (%s)', (line, expected) => {
    const comment = [interpretation, actionLines[0], line, actionLines[2]].join('\n');

    expect(actionLinesMatch(comment, input)).toBe(expected);
  });

  it('추천 수량이 없는 발주도 이름만 쓰면 실패한다', () => {
    const [reorder, ...otherActions] = input.actions;
    if (reorder.kind !== '발주') throw new Error('샘플 첫 할 일은 발주여야 합니다');
    const withoutQuantity = {
      ...input,
      actions: [{ ...reorder, sku: 'HO-COVER', suggested_qty: '—' }, ...otherActions],
    };
    const comment = [interpretation, '1. HO-COVER 발주', ...actionLines.slice(1)].join('\n');

    expect(actionLinesMatch(comment, withoutQuantity)).toBe(false);
  });

  it.each([
    [2, actionLines.slice(0, 2)],
    [4, [...actionLines, '4. 입고를 확인합니다.']],
  ] as const)('할 일은 3개인데 번호 줄이 %d개이면 실패한다', (_, lines) => {
    expect(actionLinesMatch([interpretation, ...lines].join('\n'), input)).toBe(false);
  });

  it('할 일이 없으면 번호 줄도 없어야 한다', () => {
    const withoutActions = { ...input, actions: [] };

    expect(actionLinesMatch(interpretation, withoutActions)).toBe(true);
    expect(actionLinesMatch(`${interpretation}\n${actionLines[0]}`, withoutActions)).toBe(false);
  });

  it('첫 번호 줄 뒤에 번호 없는 줄이 있으면 실패한다', () => {
    expect(actionLinesMatch([actionLines[0], interpretation, ...actionLines.slice(1)].join('\n'), input)).toBe(false);
    expect(actionLinesMatch([...actionLines, interpretation].join('\n'), input)).toBe(false);
  });

  it('다른 할 일의 SKU나 순이익 변화 목록에만 있는 SKU가 나오면 실패한다', () => {
    expect(actionLinesMatch(['1. OF-LAM100은 품절이 예상됩니다.', ...actionLines.slice(1)].join('\n'), input))
      .toBe(false);
    expect(actionLinesMatch([actionLines[0], '2) AR-PST48과 OF-LAM20의 광고비가 늘었습니다.', actionLines[2]]
      .join('\n'), input)).toBe(false);
  });

  it('번호, 금액, 수량, 소수, 날짜에 들어 있는 숫자를 SKU로 세지 않는다', () => {
    const numericSkus = ['1', '468', '100', '12', '7'];
    const withNumericSkus = {
      ...input,
      movers: numericSkus.map((sku) => ({ ...input.movers[0], sku })),
    };
    const lines = [
      '1. OF-LAM20 1,468개를 발주합니다.',
      '2. 광고 손실 100,000원이 발생했습니다. ACoS는 100.5%입니다.',
      '3. 입고 예정일은 12/7입니다.',
    ];

    expect(actionLinesMatch(lines.join('\n'), withNumericSkus)).toBe(true);
    expect(actionLinesMatch(['1. 100의 재고가 부족합니다.', ...lines.slice(1)].join('\n'), withNumericSkus))
      .toBe(false);
  });
});

describe('withActionHeads', () => {
  const { actions } = toAiInput(report, trend);

  it('해석은 유지하고 할 일 번호와 SKU, 수량, 할 일 이름을 붙인다', () => {
    const interpretation = '쿠팡 입고 흐름이 되풀이됩니다.';
    const comment = [
      interpretation,
      '1. OF-LAM20은 바로 발주해도 약 31일간 품절이 예상됩니다.',
      '2) 광고 손실 236,462원이 발생했습니다.',
      '7. PE-GRIP 입고가 지연되었습니다.',
    ].join('\n');
    const result = withActionHeads(comment, actions);

    expect(result).toBe([
      interpretation,
      '1. OF-LAM20 1,468개 발주 — 바로 발주해도 약 31일간 품절이 예상됩니다.',
      '2. AR-PST48 광고 축소 — 광고 손실 236,462원이 발생했습니다.',
      '3. PE-GRIP 쿠팡 입고 일정 확인 — 입고가 지연되었습니다.',
    ].join('\n'));
    expect(withProductNames(result, productNames(report)))
      .toContain('1. OF-LAM20(코팅 시트 20매) 1,468개 발주 — 바로 발주해도 약 31일간 품절이 예상됩니다.');
  });

  it('입고 예정 전제가 있는 이유 앞에 발주 머리를 붙인다', () => {
    const comment = '1. 입고 예정 재고가 제때 들어오고 바로 발주해도 약 31일간 품절이 예상됩니다.';

    expect(withActionHeads(comment, actions.slice(0, 1)))
      .toBe('1. OF-LAM20 1,468개 발주 — 입고 예정 재고가 제때 들어오고 바로 발주해도 약 31일간 품절이 예상됩니다.');
  });

  it('추천 수량이 없으면 발주 머리에서 수량을 생략한다', () => {
    const [reorder] = actions;
    if (reorder.kind !== '발주') throw new Error('샘플 첫 할 일은 발주여야 합니다');

    expect(withActionHeads('8) 품절이 예상됩니다.', [{ ...reorder, suggested_qty: '—' }]))
      .toBe('1. OF-LAM20 발주 — 품절이 예상됩니다.');
  });

  it.each([
    'OF-LAM20 1,468개 발주 — 바로 발주해도 약 31일간 품절이 예상됩니다.',
    '1,468개 발주: 바로 발주해도 약 31일간 품절이 예상됩니다.',
    'OF-LAM20은 1,468개 발주–바로 발주해도 약 31일간 품절이 예상됩니다.',
  ])('발주 줄에 이미 있는 머리는 한 번만 붙인다 (%s)', (body) => {
    expect(withActionHeads(`1. ${body}`, actions.slice(0, 1)))
      .toBe('1. OF-LAM20 1,468개 발주 — 바로 발주해도 약 31일간 품절이 예상됩니다.');
  });

  it('광고 축소와 쿠팡 미납 줄에서 기호가 붙은 머리만 교체한다', () => {
    const comment = [
      '1. 품절이 예상됩니다.',
      '2. AR-PST48 광고 축소 - 광고 손실은 236,462원입니다.',
      '3. 쿠팡 입고 일정 확인: 입고가 지연되었습니다.',
    ].join('\n');

    expect(withActionHeads(comment, actions)).toBe([
      '1. OF-LAM20 1,468개 발주 — 품절이 예상됩니다.',
      '2. AR-PST48 광고 축소 — 광고 손실은 236,462원입니다.',
      '3. PE-GRIP 쿠팡 입고 일정 확인 — 입고가 지연되었습니다.',
    ].join('\n'));
    expect(withActionHeads('1. 품절이 예상됩니다.\n2. 광고 축소가 필요합니다.', actions.slice(0, 2)))
      .toContain('2. AR-PST48 광고 축소 — 광고 축소가 필요합니다.');
  });

  it.each([
    ['OF-LAM20을 오늘 발주해야 합니다.', '오늘 발주해야 합니다.'],
    ['OF-LAM20: 바로 발주해도 약 31일간 품절이 예상됩니다.', '바로 발주해도 약 31일간 품절이 예상됩니다.'],
    ['OF-LAM20이번 주에 품절됩니다.', 'OF-LAM20이번 주에 품절됩니다.'],
  ])('맨 앞 SKU 뒤가 조사나 기호로 시작할 때 그 다음 글자도 확인한다 (%s)', (text, reason) => {
    expect(withActionHeads(`1. ${text}`, actions.slice(0, 1))).toBe(`1. OF-LAM20 1,468개 발주 — ${reason}`);
  });

  it.each([
    ['OF-LAM20 상품은 지금 품절 상태입니다.', '지금 품절 상태입니다.'],
    ['OF-LAM20 상품의 재고가 없습니다.', '재고가 없습니다.'],
    ['OF-LAM20 상품 재고가 없습니다.', '재고가 없습니다.'],
    ['OF-LAM20 상품명은 코팅 시트입니다.', '상품명은 코팅 시트입니다.'],
    ['OF-LAM20 — 바로 발주해도 약 31일간 품절이 예상됩니다.', '바로 발주해도 약 31일간 품절이 예상됩니다.'],
    ['OF-LAM20 - 바로 발주해도 약 31일간 품절이 예상됩니다.', '바로 발주해도 약 31일간 품절이 예상됩니다.'],
    ['OF-LAM20– 재고가 없습니다.', '재고가 없습니다.'],
    ['OF-LAM20-B 재고가 없습니다.', 'OF-LAM20-B 재고가 없습니다.'],
  ])('발주 줄에서 맨 앞 SKU의 상품 표기나 대시를 정리한다 (%s)', (text, reason) => {
    expect(withActionHeads(`1. ${text}`, actions.slice(0, 1))).toBe(`1. OF-LAM20 1,468개 발주 — ${reason}`);
  });

  it('광고 축소 줄에서도 맨 앞 SKU의 상품 표기를 지운다', () => {
    const comment = '1. 품절이 예상됩니다.\n2. AR-PST48 상품은 ACoS 65.0%가 손익분기 ACoS 41.5%보다 높습니다.';

    expect(withActionHeads(comment, actions.slice(0, 2))).toBe([
      '1. OF-LAM20 1,468개 발주 — 품절이 예상됩니다.',
      '2. AR-PST48 광고 축소 — ACoS 65.0%가 손익분기 ACoS 41.5%보다 높습니다.',
    ].join('\n'));
  });

  it('다른 코드의 일부인 SKU와 연결할 할 일이 없는 번호 줄은 그대로 둔다', () => {
    const comment = '1. OF-LAM200은 품절이 예상됩니다.\n8) 광고를 확인합니다.';

    expect(withActionHeads(comment, actions.slice(0, 1)))
      .toBe('1. OF-LAM20 1,468개 발주 — OF-LAM200은 품절이 예상됩니다.\n8) 광고를 확인합니다.');
    expect(withActionHeads(comment, [])).toBe(comment);
  });
});

describe('findUnknownNumbers', () => {
  const input = toAiInput(report, trend);
  const [reorder, adLoss] = input.actions;

  it('입력과 같은 숫자는 허용하고 없는 숫자는 처음 나온 순서로 한 번씩 돌려준다', () => {
    const revenueInput = { ...input, trend: [], movers: [], actions: [] };

    expect(findUnknownNumbers('매출이 23.3% 증가한 24,825,330원', revenueInput)).toEqual([]);
    expect(findUnknownNumbers('매출이 25% 늘었다', revenueInput)).toEqual(['25']);
    expect(findUnknownNumbers('99999원, 1468개, 99999원', input)).toEqual(['99999', '1468']);
  });

  it('줄 맨 앞의 목록 번호만 뺀다', () => {
    expect(findUnknownNumbers('1. 발주합니다.\n2. 미납을 확인합니다. 본문에 있는 99. 항목', input))
      .toEqual(['99']);
  });

  it('괄호형 목록 번호도 줄 맨 앞에서만 뺀다', () => {
    const withoutTrend = { ...input, trend: [] };

    expect(findUnknownNumbers('발주를 검토합니다.\n1) 미납을 확인합니다.', withoutTrend)).toEqual([]);
    expect(findUnknownNumbers('본문에 있는 1) 항목', withoutTrend)).toEqual(['1']);
  });

  it('숫자 SKU와 천 단위 쉼표가 있는 금액을 구분한다', () => {
    const withNumericSku = {
      ...input,
      actions: [{ ...reorder, sku: '100' }],
      trend: [{ week: '11/23~11/29', revenue: '100,000원', amazon_revenue: '100,000원', coupang_revenue: '0원', profit: '—' }],
    };

    expect(findUnknownNumbers('100은 매출 100,000원이다', withNumericSku)).toEqual([]);
    expect(findUnknownNumbers('100은 매출 100,123원이다', withNumericSku)).toEqual(['100,123']);
  });

  it('숫자 SKU와 주 날짜를 구분하고 SKU로 시작하는 다른 숫자를 확인한다', () => {
    const withNumericSku = {
      ...input,
      week: '12/1~12/7',
      actions: [{ ...reorder, sku: '12' }],
    };

    expect(findUnknownNumbers('12/1~12/7 주에 12의 매출이 늘었다', withNumericSku)).toEqual([]);
    expect(findUnknownNumbers('12는 125개 팔렸다', withNumericSku)).toEqual(['125']);
  });

  it('단위가 붙은 숫자는 같은 SKU가 있어도 입력 값과 비교한다', () => {
    const withNumericSkus = {
      ...input,
      movers: ['31', '47'].map((sku) => ({ ...input.movers[0], sku })),
      actions: [reorder],
    };

    expect(findUnknownNumbers('바로 발주해도 약 31일간 품절', withNumericSkus)).toEqual([]);
    expect(findUnknownNumbers('바로 발주해도 약 47일간 품절', withNumericSkus)).toEqual(['47']);
  });

  it('긴 SKU부터 모든 출현을 지우고 SKU의 숫자를 허용 목록에 넣지 않는다', () => {
    const withOverlappingSkus = {
      ...input,
      actions: [{ ...reorder, sku: 'OF-LAM20' }, { ...adLoss, sku: 'OF-LAM209876' }],
    };

    expect(findUnknownNumbers('OF-LAM20, OF-LAM209876, OF-LAM20', withOverlappingSkus)).toEqual([]);
    expect(findUnknownNumbers('별도 수치 209876개', withOverlappingSkus)).toEqual(['209876']);
  });

  it('쉼표와 소수점을 유지하여 금액, 비율, 날짜에 쓰인 숫자를 비교한다', () => {
    expect(findUnknownNumbers('11/23~11/29: $467.84, 65.0%, 11/25, 1,468개, 236,462원, 바로 발주해도 약 31일간 품절', input))
      .toEqual([]);
    expect(findUnknownNumbers('입고 예정일 2026-11-25, 발주 수량 1468개', input)).toEqual(['2026', '1468']);
  });

  it('샘플 리포트에 있는 근거 값을 옮겨 쓴 코멘트를 허용한다', () => {
    const comment = '쿠팡 매출이 늘어 전체 매출이 23.3% 증가한 24,825,330원입니다. OF-LAM100의 순이익은 734,768원 증가했습니다.\n'
      + '1. OF-LAM20은 소진 예상 9일이 리드타임 40일보다 짧으므로 1,468개 발주를 먼저 검토합니다.';

    expect(findUnknownNumbers(comment, input)).toEqual([]);
  });
});

describe('productNames', () => {
  it('리포트의 순서대로 처음 본 유효한 이름을 넣고 줄 구분 문자를 정리한다', () => {
    const row = report.sku_rows[0];
    const names = productNames({
      ...report,
      sku_rows: [
        { ...row, sku: 'CURRENT', name: '  코팅 \t\r\n \t시트 \u0085 20매\u2028\u2029 \v\f ' },
        { ...row, sku: 'MISSING', name: null },
        { ...row, sku: 'BLANK', name: ' \t\u0085 ' },
      ],
      prev_sku_rows: [
        { ...row, sku: 'CURRENT', name: '전주 이름' },
        { ...row, sku: 'PREVIOUS', name: '전주 상품' },
      ],
      reorder: [{ ...report.reorder[0], sku: 'REORDER', name: '발주 상품' }],
      ad_loss: [{ ...row, sku: 'AD', name: '  광고  상품  ' }],
      overdue: [{ ...report.overdue[0], sku: 'OVERDUE', name: '미납 상품' }],
    });

    expect([...names]).toEqual([
      ['CURRENT', '코팅 시트 20매'],
      ['PREVIOUS', '전주 상품'],
      ['REORDER', '발주 상품'],
      ['AD', '광고  상품'],
      ['OVERDUE', '미납 상품'],
    ]);
  });
});

describe('withProductNames', () => {
  const names = new Map([['OF-LAM20', '코팅 시트 20매']]);

  it('SKU의 첫 자리에만 이름을 붙이고 나머지 글을 유지한다', () => {
    expect(withProductNames('OF-LAM20은 9일 후 소진됩니다.\n1. OF-LAM20 발주를 검토합니다.', names))
      .toBe('OF-LAM20(코팅 시트 20매)은 9일 후 소진됩니다.\n1. OF-LAM20 발주를 검토합니다.');
  });

  it('숫자 뒤에 단위가 붙으면 건너뛰고 조사가 붙으면 상품명을 더한다', () => {
    const codes = new Map([['31', '가'], ['36', '나'], ['5', '다']]);
    const quantities = '바로 발주해도 약 31일간 품절, 36개 부족, 5% 증가';

    expect(withProductNames(quantities, codes)).toBe(quantities);
    expect(withProductNames('31은 재고가 없습니다.', codes)).toBe('31(가)은 재고가 없습니다.');
  });

  it('숫자로 시작하는 영문 SKU 뒤에 단위 글자가 와도 상품명을 붙인다', () => {
    expect(withProductNames('3M-TAPE일 때 확인합니다.', new Map([['3M-TAPE', '라']]))).toBe('3M-TAPE(라)일 때 확인합니다.');
  });

  it.each([
    ['007은 1,007원, A007, 007-B, OF-LAM100', '007(숫자 코드)은 1,007원, A007, 007-B, OF-LAM100'],
    ['1,007원, $007, A007, _007, .007, 007-B, 007_A, 007Z, 007은',
      '1,007원, $007, A007, _007, .007, 007-B, 007_A, 007Z, 007(숫자 코드)은'],
    ['1,007원과 0.007', '1,007원과 0.007'],
  ])('금액과 다른 코드 안의 SKU를 건너뛴다 (%s)', (comment, expected) => {
    const codes = new Map([['007', '숫자 코드'], ['OF-LAM10', '코팅 시트 10매']]);

    expect(withProductNames(comment, codes)).toBe(expected);
  });

  it.each([
    ['A-01,B-02 광고를 줄인다', 'A-01(첫 상품),B-02(둘째 상품) 광고를 줄인다'],
    ['합계는 감소.B-02는', '합계는 감소.B-02(둘째 상품)는'],
  ])('쉼표나 마침표 바로 뒤의 영문 SKU에 이름을 붙인다 (%s)', (comment, expected) => {
    const codes = new Map([['A-01', '첫 상품'], ['B-02', '둘째 상품']]);

    expect(withProductNames(comment, codes)).toBe(expected);
  });

  it('여는 괄호가 붙은 자리를 건너뛰고 다음 자리에 이름을 붙인다', () => {
    expect(withProductNames('OF-LAM20(기존 이름)과 OF-LAM20은', names))
      .toBe('OF-LAM20(기존 이름)과 OF-LAM20(코팅 시트 20매)은');
  });

  it('상품명 안의 SKU를 다시 찾지 않고 SKU의 특수 문자를 그대로 읽는다', () => {
    const codes = new Map([['A[1]$', '007 상품'], ['007', '숫자 코드']]);

    expect(withProductNames('A[1]$은 007보다 앞입니다. UNKNOWN은 유지합니다.', codes))
      .toBe('A[1]$(007 상품)은 007(숫자 코드)보다 앞입니다. UNKNOWN은 유지합니다.');
  });

  it('자리가 겹치면 긴 SKU를 쓰고 짧은 SKU는 독립적으로 처음 나오는 자리에 붙인다', () => {
    const codes = new Map([['AB/CD', '짧은 코드'], ['CD/EF/GH', '긴 코드']]);

    expect(withProductNames('AB/CD/EF/GH, AB/CD/EF/GH, AB/CD', codes))
      .toBe('AB/CD/EF/GH(긴 코드), AB/CD/EF/GH, AB/CD(짧은 코드)');
  });
});

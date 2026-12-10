import { describe, expect, it } from 'vitest';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { generateSample } from '@/lib/sample/generate';
import { cleanComment, toAiInput } from './ai';

const { report } = computeDashboard(generateSample(), DEFAULT_SETTINGS);
if (report === null) throw new Error('샘플 데이터에 주간 리포트가 필요합니다');

describe('toAiInput', () => {
  it('샘플 리포트에서 집계 수치와 SKU 코드만 보낸다', () => {
    const [reorder] = report.reorder;
    const [adLoss] = report.ad_loss;
    const [overdue] = report.overdue;
    const input = toAiInput(report);

    expect(input).toStrictEqual({
      week: report.week,
      current: report.current,
      previous: report.previous,
      change: report.change,
      reorder: [{
        sku: reorder.sku,
        days_of_cover: reorder.days_of_cover,
        lead_time_days: reorder.lead_time_days,
        suggested_qty: reorder.suggested_qty,
      }],
      ad_loss: [{
        sku: adLoss.sku,
        acos: adLoss.acos,
        break_even_acos: adLoss.break_even_acos,
        ad_spend_usd: adLoss.ad_spend_usd,
      }],
      overdue: [{
        sku: overdue.sku,
        shortfall_qty: overdue.shortfall_qty,
        days_overdue: overdue.days_overdue,
      }],
    });
    expect(JSON.stringify(input)).not.toContain('코팅 시트');
  });

  it('각 목록에서 원래 순서대로 앞 10개만 남긴다', () => {
    const skus = Array.from({ length: 12 }, (_, index) => `SKU-${12 - index}`);
    const input = toAiInput({
      ...report,
      reorder: skus.map((sku) => ({ ...report.reorder[0], sku })),
      ad_loss: skus.map((sku) => ({ ...report.ad_loss[0], sku })),
      overdue: skus.map((sku) => ({ ...report.overdue[0], sku })),
    });

    expect(input.reorder.map(({ sku }) => sku)).toEqual(skus.slice(0, 10));
    expect(input.ad_loss.map(({ sku }) => sku)).toEqual(skus.slice(0, 10));
    expect(input.overdue.map(({ sku }) => sku)).toEqual(skus.slice(0, 10));
  });

  it('전주와 증감이 없으면 null을 그대로 둔다', () => {
    const input = toAiInput({ ...report, previous: null, change: null });

    expect(input.previous).toBeNull();
    expect(input.change).toBeNull();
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

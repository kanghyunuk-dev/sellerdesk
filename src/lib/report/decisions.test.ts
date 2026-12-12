import { describe, expect, it } from 'vitest';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { generateSample } from '@/lib/sample/generate';
import { decisionItems } from './decisions';

const { report } = computeDashboard(generateSample(), DEFAULT_SETTINGS);
if (report === null) throw new Error('샘플 데이터에 주간 리포트가 필요합니다');

describe('decisionItems', () => {
  it('발주, 광고 축소, 쿠팡 미납 순으로 원래 순서와 근거 링크를 유지한다', () => {
    const [reorder] = report.reorder;
    const [adLoss] = report.ad_loss;
    const [overdue] = report.overdue;
    const risk = {
      ...reorder, sku: 'A/1', name: '코팅 시트', status: 'risk' as const,
      suggested_qty: 550, days_of_cover: 24, threshold_days: 54,
    };
    const stockout = { ...risk, sku: 'A/2', status: 'stockout' as const, days_of_cover: 0 };
    const loss = {
      ...adLoss, sku: 'B/1', name: '소프트 파스텔',
      acos: 0.52, break_even_acos: 0.409, ad_spend_krw: 123_456,
    };
    const late = {
      ...overdue, sku: 'C/1', po_id: 'PO/1', name: '펫 브러시', shortfall_qty: 120, days_overdue: 4,
    };

    expect(decisionItems({
      ...report,
      reorder: [risk, stockout, { ...stockout, sku: 'A/3', name: null, suggested_qty: null }],
      ad_loss: [loss, { ...loss, sku: 'B/2', acos: null }],
      overdue: [late, { ...late, sku: 'C/2', po_id: 'PO/2', shortfall_qty: 1_200, days_overdue: 2 }],
    })).toEqual([
      {
        kind: 'reorder', sku: 'A/1', name: '코팅 시트', href: '/inventory#sku-A%2F1',
        text: '550개 발주 — 소진 예상 24일 < 기준 54일',
      },
      {
        kind: 'reorder', sku: 'A/2', name: '코팅 시트', href: '/inventory#sku-A%2F2',
        text: '550개 발주 — 품절',
      },
      {
        kind: 'reorder', sku: 'A/3', name: null, href: '/inventory#sku-A%2F3',
        text: '발주 수량 계산 불가 — 품절',
      },
      {
        kind: 'ad_cut', sku: 'B/1', name: '소프트 파스텔', href: '/sku#sku-B%2F1',
        text: '광고 축소 검토 — ACoS 52.0% > 손익분기 40.9%, 광고비 123,456원',
      },
      {
        kind: 'ad_cut', sku: 'B/2', name: '소프트 파스텔', href: '/sku#sku-B%2F2',
        text: '광고 축소 검토 — 광고 매출 없이 광고비 지출, 광고비 123,456원',
      },
      {
        kind: 'overdue', sku: 'C/1', name: '펫 브러시', href: '/inventory#po-PO%2F1',
        text: 'PO/1 미입고 120개, 4일 지연 — 쿠팡에 입고 일정 확인',
      },
      {
        kind: 'overdue', sku: 'C/2', name: '펫 브러시', href: '/inventory#po-PO%2F2',
        text: 'PO/2 미입고 1,200개, 2일 지연 — 쿠팡에 입고 일정 확인',
      },
    ]);
  });

  it('품절 위험의 추천 수량이 없으면 계산 불가 문구와 소진 근거를 표시한다', () => {
    const [decision] = decisionItems({
      ...report,
      reorder: [{
        ...report.reorder[0], status: 'risk', suggested_qty: null,
        days_of_cover: 24, threshold_days: 54,
      }],
    });

    expect(decision.text).toBe('발주 수량 계산 불가 — 소진 예상 24일 < 기준 54일');
  });

  it('결정할 일이 없으면 빈 목록을 반환한다', () => {
    expect(decisionItems({ ...report, reorder: [], ad_loss: [], overdue: [] })).toEqual([]);
  });
});

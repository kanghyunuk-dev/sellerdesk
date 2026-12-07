'use client';

import { useEffect, useId, useState, type FocusEvent, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type TermKey =
  | 'profit'
  | 'margin'
  | 'acos'
  | 'break_even_acos'
  | 'coupang_revenue'
  | 'stock'
  | 'daily_demand'
  | 'days_of_cover'
  | 'threshold_days'
  | 'suggested_qty';

export const TERM_TIPS: Record<TermKey, string> = {
  profit: '판매액 − 수수료 − 광고비 − 원가(공장 단가 + 운송·관세). 환불은 넣지 않습니다.',
  margin: '순이익 ÷ 매출. 합계는 순이익을 계산한 SKU의 매출로 나눕니다(원가 정보가 빠진 SKU 제외).',
  acos: '광고비 ÷ 광고 매출',
  break_even_acos: '광고비를 광고 매출의 몇 %까지 써도 손해가 아닌지. 광고 전 마진율과 같습니다. ACoS가 이보다 크면 광고 손실입니다.',
  coupang_revenue: '쿠팡 로켓배송은 직매입이라 매출 = 공급가 × 입고 수량',
  stock: '공장에 발주했지만 아직 창고에 들어오지 않은 수량 포함',
  daily_demand: '기준일까지 28일 동안의 아마존 판매 수량 + 쿠팡 입고 수량 ÷ 28',
  days_of_cover: '재고(가용 + 입고 예정) ÷ 일평균 수요',
  threshold_days: '리드타임 + 안전재고 일수. 소진 예상일이 이보다 짧으면 품절 위험입니다.',
  suggested_qty: 'max(일평균 수요 × (리드타임 + 목표 보유일) − 재고, MOQ)',
};

interface TermTooltipProps {
  tip: string;
  children: ReactNode;
  underline?: boolean;
}

export function TermTooltip({ tip, children, underline = true }: TermTooltipProps) {
  const tooltipId = useId();
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  function showTooltip(event: FocusEvent<HTMLSpanElement> | MouseEvent<HTMLSpanElement>) {
    const { bottom, left } = event.currentTarget.getBoundingClientRect();
    setPosition({ top: bottom, left });
  }

  function hideTooltip() {
    setPosition(null);
  }

  useEffect(() => {
    if (position === null) return;

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') hideTooltip();
    }

    document.addEventListener('keydown', dismissOnEscape);
    window.addEventListener('scroll', hideTooltip, true);
    window.addEventListener('resize', hideTooltip);
    return () => {
      document.removeEventListener('keydown', dismissOnEscape);
      window.removeEventListener('scroll', hideTooltip, true);
      window.removeEventListener('resize', hideTooltip);
    };
  }, [position]);

  return (
    <span
      tabIndex={0}
      className={underline ? 'underline decoration-dotted underline-offset-2' : undefined}
      aria-describedby={position === null ? undefined : tooltipId}
      onMouseEnter={showTooltip}
      onMouseLeave={hideTooltip}
      onFocus={showTooltip}
      onBlur={hideTooltip}
    >
      {children}
      {position !== null && createPortal(
        <span
          id={tooltipId}
          role="tooltip"
          className="fixed z-50 max-w-[280px] rounded-md bg-neutral-900 px-2.5 py-1.5 text-xs text-white"
          style={position}
        >
          {tip}
        </span>,
        document.body,
      )}
    </span>
  );
}

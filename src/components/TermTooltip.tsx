'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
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
  profit: '판매액 − 수수료 − 광고비 − 원가(공장 단가 + 운송·관세). 환불은 차감하지 않았습니다.',
  margin: '순이익 ÷ 매출. 원가 정보가 빠져 이익을 계산하지 못한 SKU·채널의 매출은 나누는 값에서 뺍니다.',
  acos: '광고비 ÷ 광고 매출',
  break_even_acos: '광고비를 광고 매출의 몇 %까지 써도 손해가 아닌지. 광고 전 마진율과 같습니다. ACoS가 이보다 크면 광고 손실입니다.',
  coupang_revenue: '쿠팡 로켓배송은 직매입이라 매출 = 공급가 × 입고 수량',
  stock: '공장에 발주했지만 아직 창고에 들어오지 않은 수량 포함',
  daily_demand: '기준일까지 28일 동안의 아마존 판매 수량 + 쿠팡 입고 수량 ÷ 28',
  days_of_cover: '재고(가용 + 입고 예정) ÷ 일평균 수요',
  threshold_days: '리드타임 + 안전재고 일수. 소진 예상일이 이보다 짧으면 품절 위험입니다.',
  suggested_qty: 'max(일평균 수요 × (리드타임 + 목표 보유일) − 재고, MOQ). 품절·품절 위험일 때만 계산합니다.',
};

interface TermTooltipProps {
  tip: string;
  children: ReactNode;
  underline?: boolean;
}

export function TermTooltip({ tip, children, underline = true }: TermTooltipProps) {
  const descriptionId = useId();
  const [trigger, setTrigger] = useState<HTMLSpanElement | null>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const closeTimer = useRef<number>(undefined);
  const isFocused = useRef(false);
  const hoverTarget = useRef<'trigger' | 'tooltip' | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  function showTooltip() {
    window.clearTimeout(closeTimer.current);
    setIsOpen(true);
  }

  function hideTooltip() {
    window.clearTimeout(closeTimer.current);
    // Escape로 툴팁을 제거하면 툴팁의 mouseLeave가 오지 않는다.
    if (hoverTarget.current === 'tooltip') hoverTarget.current = null;
    setIsOpen(false);
  }

  function handleMouseEnter(target: 'trigger' | 'tooltip') {
    hoverTarget.current = target;
    showTooltip();
  }

  function handleMouseLeave() {
    hoverTarget.current = null;
    window.clearTimeout(closeTimer.current);
    if (!isFocused.current) closeTimer.current = window.setTimeout(hideTooltip, 100);
  }

  function handleFocus() {
    isFocused.current = true;
    showTooltip();
  }

  function handleBlur() {
    isFocused.current = false;
    if (hoverTarget.current === null) hideTooltip();
  }

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  useLayoutEffect(() => {
    const tooltip = tooltipRef.current;
    if (!isOpen || !trigger || !tooltip) return;

    const updatePosition = () => {
      const { bottom, left } = trigger.getBoundingClientRect();
      const { width } = tooltip.getBoundingClientRect();
      const rightLimit = window.innerWidth - width - 8;
      tooltip.style.top = `${bottom}px`;
      tooltip.style.left = `${Math.max(8, Math.min(left, rightLimit))}px`;
    };

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') hideTooltip();
    }

    updatePosition();
    document.addEventListener('keydown', dismissOnEscape);
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      document.removeEventListener('keydown', dismissOnEscape);
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isOpen, tip, trigger]);

  return (
    <>
      <span
        ref={setTrigger}
        tabIndex={0}
        className={underline ? 'underline decoration-dotted underline-offset-2' : undefined}
        aria-describedby={descriptionId}
        onMouseEnter={() => handleMouseEnter('trigger')}
        onMouseLeave={handleMouseLeave}
        onFocus={handleFocus}
        onBlur={handleBlur}
      >
        {children}
      </span>
      {trigger && createPortal(
        <>
          <span id={descriptionId} hidden>{tip}</span>
          {isOpen && (
            <span
              ref={tooltipRef}
              role="tooltip"
              className="fixed z-50 max-w-[280px] rounded-md bg-neutral-900 px-2.5 py-1.5 text-xs text-white"
              style={{ width: 'max-content', maxWidth: 'min(280px, calc(100vw - 16px))' }}
              onMouseEnter={() => handleMouseEnter('tooltip')}
              onMouseLeave={handleMouseLeave}
            >
              {tip}
            </span>
          )}
        </>,
        trigger.ownerDocument.body,
      )}
    </>
  );
}

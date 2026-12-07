// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { TERM_TIPS, TermTooltip } from './TermTooltip';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('광고비 ÷ 광고 매출을 ACoS 설명으로 제공한다', () => {
  expect(TERM_TIPS.acos).toBe('광고비 ÷ 광고 매출');
});

it('마우스를 올리면 대상 아래에 설명을 띄우고 벗어나면 숨긴다', async () => {
  const user = userEvent.setup();
  render(
    <div className="overflow-x-auto">
      <TermTooltip tip={TERM_TIPS.acos}>ACoS</TermTooltip>
    </div>,
  );
  const trigger = screen.getByText('ACoS');
  vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue(new DOMRect(30, 40, 80, 20));

  expect(trigger).toHaveClass('underline', 'decoration-dotted', 'underline-offset-2');
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

  await user.hover(trigger);

  const tooltip = screen.getByRole('tooltip');
  expect(tooltip).toHaveTextContent('광고비 ÷ 광고 매출');
  expect(trigger).toHaveAccessibleDescription('광고비 ÷ 광고 매출');
  expect(tooltip.parentElement).toBe(document.body);
  expect(tooltip).toHaveClass('fixed');
  expect(tooltip).toHaveStyle({ top: '60px', left: '30px' });

  await user.unhover(trigger);

  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

it('Tab으로 포커스하면 설명이 보이고 Escape나 포커스 이동으로 숨긴다', async () => {
  const user = userEvent.setup();
  render(
    <>
      <TermTooltip tip={TERM_TIPS.acos}>ACoS</TermTooltip>
      <button type="button">다음</button>
    </>,
  );
  const trigger = screen.getByText('ACoS');

  await user.tab();

  expect(trigger).toHaveFocus();
  expect(screen.getByRole('tooltip')).toHaveTextContent(TERM_TIPS.acos);

  await user.keyboard('{Escape}');

  expect(trigger).toHaveFocus();
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

  await user.tab();
  await user.tab({ shift: true });

  expect(screen.getByRole('tooltip')).toBeInTheDocument();

  await user.tab();

  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

it('밑줄을 생략할 수 있고 포커스 없이 띄운 텍스트 설명도 Escape로 숨긴다', async () => {
  const user = userEvent.setup();
  const tip = '<strong>광고 손실</strong>';
  render(<TermTooltip tip={tip} underline={false}>손실</TermTooltip>);
  const trigger = screen.getByText('손실');

  expect(trigger).not.toHaveClass('underline');

  await user.hover(trigger);

  expect(trigger).not.toHaveFocus();
  expect(screen.getByRole('tooltip')).toHaveTextContent(tip);

  await user.keyboard('{Escape}');

  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

it.each([
  ['페이지 스크롤', () => fireEvent.scroll(window)],
  ['표 가로 스크롤', () => fireEvent.scroll(screen.getByRole('region', { name: '표 스크롤 영역' }))],
  ['창 크기 변경', () => fireEvent.resize(window)],
] as const)('%s 시 툴팁이 열린 채로 대상의 새 위치를 따라간다', async (_, changeViewport) => {
  const user = userEvent.setup();
  render(
    <section aria-label="표 스크롤 영역" className="overflow-x-auto">
      <TermTooltip tip={TERM_TIPS.acos}>ACoS</TermTooltip>
    </section>,
  );

  const trigger = screen.getByText('ACoS');
  const triggerRect = vi.spyOn(trigger, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(30, 40, 80, 20));

  await user.hover(trigger);
  expect(screen.getByRole('tooltip')).toHaveStyle({ top: '60px', left: '30px' });

  triggerRect.mockReturnValue(new DOMRect(15, 25, 80, 20));
  changeViewport();

  expect(screen.getByRole('tooltip')).toHaveStyle({ top: '45px', left: '15px' });
});

it('Tab으로 포커스한 직후 표가 스크롤되어도 툴팁이 열린 상태를 유지한다', async () => {
  const user = userEvent.setup();
  render(
    <section aria-label="표 스크롤 영역" className="overflow-x-auto">
      <TermTooltip tip={TERM_TIPS.acos}>ACoS</TermTooltip>
    </section>,
  );

  await user.tab();
  expect(screen.getByText('ACoS')).toHaveFocus();
  expect(screen.getByRole('tooltip')).toBeInTheDocument();

  fireEvent.scroll(screen.getByRole('region', { name: '표 스크롤 영역' }));

  expect(screen.getByRole('tooltip')).toBeInTheDocument();
});

it.each([
  ['오른쪽', 350, '192px'],
  ['왼쪽', -20, '8px'],
] as const)('툴팁이 화면 %s 끝에서 8px 여백을 유지한다', async (_, triggerLeft, tooltipLeft) => {
  const user = userEvent.setup();
  vi.stubGlobal('innerWidth', 400);
  render(<TermTooltip tip={TERM_TIPS.acos}>ACoS</TermTooltip>);
  const trigger = screen.getByText('ACoS');
  vi.spyOn(HTMLSpanElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLSpanElement) {
    return this === trigger ? new DOMRect(triggerLeft, 40, 80, 20) : new DOMRect(0, 0, 200, 20);
  });

  await user.hover(trigger);

  expect(screen.getByRole('tooltip')).toHaveStyle({ top: '60px', left: tooltipLeft });
});

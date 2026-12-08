// @vitest-environment jsdom

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { TERM_TIPS, TermTooltip } from './TermTooltip';

afterEach(() => {
  vi.useRealTimers();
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

  await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
});

it('툴팁을 열기 전에도 트리거에 접근 가능한 설명을 제공한다', () => {
  render(<TermTooltip tip={TERM_TIPS.acos}>ACoS</TermTooltip>);

  expect(screen.getByText('ACoS')).toHaveAccessibleDescription(TERM_TIPS.acos);
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

it('트리거에서 툴팁으로 마우스를 옮기면 설명을 유지하고 툴팁에서도 벗어나면 숨긴다', () => {
  vi.useFakeTimers();
  render(<TermTooltip tip={TERM_TIPS.acos}>ACoS</TermTooltip>);
  const trigger = screen.getByText('ACoS');

  fireEvent.mouseEnter(trigger);
  const tooltip = screen.getByRole('tooltip');
  fireEvent.mouseLeave(trigger);
  fireEvent.mouseEnter(tooltip);
  act(() => {
    vi.advanceTimersByTime(150);
  });

  expect(tooltip).toBeInTheDocument();

  fireEvent.mouseLeave(tooltip);
  act(() => {
    vi.advanceTimersByTime(150);
  });

  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

it('포커스가 있으면 마우스가 트리거를 벗어나도 열린 채로 있고 포커스가 빠지면 닫힌다', () => {
  vi.useFakeTimers();
  render(<TermTooltip tip={TERM_TIPS.acos}>ACoS</TermTooltip>);
  const trigger = screen.getByText('ACoS');
  act(() => trigger.focus());
  expect(screen.getByRole('tooltip')).toBeInTheDocument();

  fireEvent.mouseEnter(trigger);
  fireEvent.mouseLeave(trigger);
  act(() => {
    vi.advanceTimersByTime(150);
  });

  expect(screen.getByRole('tooltip')).toBeInTheDocument();

  act(() => trigger.blur());

  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

it('마우스가 툴팁 위에 있으면 포커스가 빠져도 열린 채로 있고 마우스가 벗어나면 닫힌다', () => {
  vi.useFakeTimers();
  render(<TermTooltip tip={TERM_TIPS.acos}>ACoS</TermTooltip>);
  const trigger = screen.getByText('ACoS');
  act(() => trigger.focus());
  fireEvent.mouseEnter(trigger);
  const tooltip = screen.getByRole('tooltip');
  fireEvent.mouseLeave(trigger);
  fireEvent.mouseEnter(tooltip);

  act(() => trigger.blur());

  expect(tooltip).toBeInTheDocument();

  fireEvent.mouseLeave(tooltip);
  expect(tooltip).toBeInTheDocument();
  act(() => {
    vi.advanceTimersByTime(150);
  });

  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

it('마우스가 툴팁 위에 있을 때 Escape로 닫은 뒤에는 다시 포커스로 열고 닫을 수 있다', () => {
  render(<TermTooltip tip={TERM_TIPS.acos}>ACoS</TermTooltip>);
  const trigger = screen.getByText('ACoS');
  fireEvent.mouseEnter(trigger);
  fireEvent.mouseLeave(trigger);
  fireEvent.mouseEnter(screen.getByRole('tooltip'));

  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

  act(() => trigger.focus());
  expect(screen.getByRole('tooltip')).toBeInTheDocument();

  act(() => trigger.blur());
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

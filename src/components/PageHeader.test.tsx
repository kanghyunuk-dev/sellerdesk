// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { generateSample } from '@/lib/sample/generate';
import { PageHeader, periodSubtitle } from './PageHeader';

const model = computeDashboard(generateSample(), DEFAULT_SETTINGS);
const period = '기준일 2026-11-29 · 직전 완성 주 2026-11-23 ~ 2026-11-29';

it('제목, 부제와 작업 버튼을 표시한다', () => {
  render(
    <PageHeader title="주간 리포트" subtitle={period} actions={<button type="button">엑셀 다운로드</button>} />,
  );

  expect(screen.getByRole('heading', { name: '주간 리포트', level: 1 })).toBeInTheDocument();
  expect(screen.getByText(period)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '엑셀 다운로드' })).toBeInTheDocument();
});

it('좁은 화면에서 자리가 부족하면 작업 버튼을 아래 줄에 배치한다', () => {
  const { container } = render(
    <PageHeader title="주간 리포트" subtitle={period} actions={<button type="button">엑셀 다운로드</button>} />,
  );

  expect(container.querySelector('header')).toHaveClass('flex-wrap', 'md:flex-nowrap');
});

it('숫자 0을 작업 영역 안에 표시한다', () => {
  render(<PageHeader title="주간 리포트" actions={0} />);

  expect(screen.getByText('0')).toHaveClass('shrink-0');
});

it.each([undefined, null, false])('작업 값이 %s이면 영역을 만들지 않는다', (actions) => {
  const { container } = render(<PageHeader title="주간 리포트" actions={actions} />);

  expect(container.querySelector('.shrink-0')).not.toBeInTheDocument();
});

it('빈 부제는 표시하지 않는다', () => {
  const { container } = render(<PageHeader title="주간 리포트" subtitle="" />);

  expect(container.querySelector('p')).not.toBeInTheDocument();
});

it('전주 데이터가 있으면 전주 기간을 표시한다', () => {
  expect(periodSubtitle(model)).toBe(`${period} · 전주 11/16~11/22와 비교`);
});

it('전주 데이터가 없으면 비교할 데이터가 없다고 표시한다', () => {
  if (model.report === null) throw new Error('샘플 리포트가 필요합니다');
  const report = { ...model.report, previous: null, change: null };

  expect(periodSubtitle({ ...model, report })).toBe(`${period} · 전주 데이터 없음`);
});

it.each([model.week, null])('리포트가 없으면 주 기간 %j와 관계없이 완성된 주가 없다고 표시한다', (week) => {
  expect(periodSubtitle({ ...model, week, report: null })).toBe('기준일 2026-11-29 · 완성된 주 없음');
});

it('기준일이 없으면 부제를 반환하지 않는다', () => {
  expect(periodSubtitle({ ...model, base_date: null, week: null, report: null })).toBeNull();
});

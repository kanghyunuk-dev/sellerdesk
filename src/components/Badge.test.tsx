// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Badge } from './Badge';

it.each([
  ['negative', '손실', 'bg-red-50', 'text-red-700'],
  ['warning', '위험', 'bg-orange-50', 'text-orange-700'],
  ['positive', '정상', 'bg-emerald-50', 'text-emerald-700'],
  ['neutral', '수요 없음', 'bg-neutral-100', 'text-neutral-500'],
] as const)('%s 배지에 상태별 색을 적용한다', (tone, label, background, foreground) => {
  render(<Badge tone={tone}>{label}</Badge>);

  expect(screen.getByText(label)).toHaveClass(background, foreground);
});

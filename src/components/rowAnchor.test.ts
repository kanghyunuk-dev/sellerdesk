// @vitest-environment jsdom

import { expect, it } from 'vitest';
import { HIGHLIGHT_CELL_CLASS, HIGHLIGHT_ROW_CLASS } from './rowAnchor';

it('강조 행의 파란 배경과 첫 칸의 파란 선 클래스를 제공한다', () => {
  expect(HIGHLIGHT_ROW_CLASS).toBe('bg-blue-50');
  expect(HIGHLIGHT_CELL_CLASS).toBe('shadow-[inset_3px_0_0_#1d4ed8]');
});

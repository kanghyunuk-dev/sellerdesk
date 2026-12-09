// @vitest-environment jsdom

import { renderToString } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import GlobalError from './global-error';

it('한국어 문서에 전역 오류 안내와 두 복구 버튼을 그린다', () => {
  const html = renderToString(<GlobalError error={new Error('테스트 오류')} retry={vi.fn()} />);

  expect(html).toContain('<html lang="ko"');
  expect(html).toContain('<title>SellerDesk · 셀러 운영 대시보드</title>');
  expect(html).toContain('예상하지 못한 오류가 발생했습니다.');
  expect(html).toContain('다시 시도</button>');
  expect(html).toContain('저장 데이터 지우기</button>');
});

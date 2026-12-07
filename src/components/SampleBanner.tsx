'use client';

import { useData } from '@/components/DataProvider';

export function SampleBanner() {
  const { mode } = useData();
  if (mode !== 'sample') return null;

  return (
    <div className="border-b border-orange-200 bg-orange-50">
      <p className="mx-auto max-w-6xl px-6 py-2.5 text-sm text-orange-700">
        샘플 데이터입니다. 가상 브랜드 상품 12개의 90일치로 계산한 화면입니다.
      </p>
    </div>
  );
}

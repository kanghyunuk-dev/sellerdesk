'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { JSX } from 'react';
import { useData } from '@/components/DataProvider';

export function AppNotices(): JSX.Element | null {
  const pathname = usePathname();
  const { loadError, storageError } = useData();
  if (!loadError && !storageError) return null;

  const showDataLink = pathname !== '/data' && !pathname.startsWith('/data/');

  return (
    <>
      {loadError && (
        <div className="border-b border-red-200 bg-red-50 text-red-700">
          <p className="mx-auto max-w-6xl px-6 py-2.5 text-sm" role="alert">
            저장된 데이터를 읽지 못했습니다. 데이터 화면에서 파일을 다시 올려 주세요
            {showDataLink && (
              <>
                {' '}
                <Link href="/data" className="inline-flex min-h-6 items-center text-sm text-blue-700 hover:underline">
                  데이터 화면으로 →
                </Link>
              </>
            )}
          </p>
        </div>
      )}
      {storageError && (
        <div className="border-b border-red-200 bg-red-50 text-red-700">
          <p className="mx-auto max-w-6xl px-6 py-2.5 text-sm" role="alert">
            브라우저에 저장할 수 없어 새로고침하면 사라집니다
          </p>
        </div>
      )}
    </>
  );
}

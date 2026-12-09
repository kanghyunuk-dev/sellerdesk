'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useData } from '@/components/DataProvider';
import { DASH, formatKrw } from '@/lib/format';

const NAV_ITEMS = [
  { href: '/', label: '개요' },
  { href: '/sku', label: 'SKU 성과' },
  { href: '/inventory', label: '재고·발주' },
  { href: '/report', label: '주간 리포트' },
  { href: '/data', label: '데이터' },
];

export function Sidebar() {
  const pathname = usePathname();
  const { ready, mode, model, settings } = useData();
  const currentModel = ready ? model : null;
  const actionCount = currentModel?.actions.length ?? 0;

  return (
    <aside className="flex w-full shrink-0 flex-col gap-2 border-b border-neutral-200 bg-white p-4 md:w-56 md:gap-6 md:border-b-0 md:border-r">
      <div>
        <div className="font-semibold text-neutral-900">SellerDesk</div>
        <div className="hidden text-xs text-neutral-500 md:block">셀러 운영 대시보드</div>
      </div>
      <nav aria-label="주 메뉴">
        <ul className="flex snap-x snap-proximity gap-1 overflow-x-auto scroll-px-0.5 p-0.5 md:block md:snap-none md:space-y-1 md:overflow-visible md:p-0">
          {NAV_ITEMS.map(({ href, label }) => {
            const active = pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));

            return (
              <li key={href} className="shrink-0 whitespace-nowrap">
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm focus-visible:snap-end ${
                    active ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  <span>{label}</span>
                  {href === '/' && actionCount > 0 && (
                    <span className="rounded bg-red-50 px-1.5 text-xs font-semibold tabular-nums text-red-700">
                      <span className="sr-only">확인 필요 </span>
                      {actionCount}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="mt-auto hidden space-y-1 border-t border-neutral-200 pt-4 text-xs tabular-nums text-neutral-500 md:block">
        <div>{mode === 'sample' ? '샘플 데이터' : '내 데이터'}</div>
        <div>기준일 {currentModel?.base_date ?? DASH}</div>
        <div>환율 $1 = {formatKrw(settings.fx_krw_per_usd)}</div>
      </div>
    </aside>
  );
}

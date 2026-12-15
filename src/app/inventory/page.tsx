'use client';

import Link from 'next/link';
import { Card } from '@/components/Card';
import { useData } from '@/components/DataProvider';
import { OverdueTable } from '@/components/OverdueTable';
import { PageHeader, periodSubtitle } from '@/components/PageHeader';
import { ReorderTable } from '@/components/ReorderTable';
import { useHashTarget } from '@/components/useHashTarget';
import { WarningBox } from '@/components/WarningBox';
import { isUrgentReorder } from '@/lib/metrics/reorder';

export default function InventoryPage() {
  const { ready, model, settings } = useData();
  const highlightId = useHashTarget(ready ? model : null);

  if (!ready || model === null) {
    return <p role="status" className="text-sm text-neutral-500">불러오는 중…</p>;
  }

  const urgentReorderCount = model.reorder.filter(({ status }) => isUrgentReorder(status)).length;

  return (
    <div className="space-y-6">
      <PageHeader title="재고·발주" subtitle={periodSubtitle(model)} />
      <WarningBox warnings={model.warnings} />
      <p className="text-sm text-neutral-500">
        안전재고 {settings.safety_days}일 · 목표 보유일 {settings.target_days}일 기준입니다. 설정은{' '}
        <Link href="/data" className="inline-flex min-h-6 items-center text-sm text-blue-700 hover:underline">
          데이터 화면
        </Link>에서 바꿉니다.
      </p>
      <Card title="발주 추천" count={urgentReorderCount}>
        <ReorderTable rows={model.reorder} settings={settings} highlightId={highlightId} />
      </Card>
      <Card title="쿠팡 미납" count={model.overdue.length}>
        <OverdueTable rows={model.overdue} baseDate={model.base_date} highlightId={highlightId} />
      </Card>
    </div>
  );
}

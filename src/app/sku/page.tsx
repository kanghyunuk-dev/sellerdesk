'use client';

import Link from 'next/link';
import { Card } from '@/components/Card';
import { useData } from '@/components/DataProvider';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader, periodSubtitle } from '@/components/PageHeader';
import { SettlementTable } from '@/components/SettlementTable';
import { SkuTable } from '@/components/SkuTable';
import { useHashTarget } from '@/components/useHashTarget';
import { WarningBox } from '@/components/WarningBox';

export default function SkuPage() {
  const { ready, model } = useData();
  const highlightId = useHashTarget(ready ? model?.report : null);

  if (!ready || model === null) {
    return <p role="status" className="text-sm text-neutral-500">불러오는 중…</p>;
  }

  const { report, warnings } = model;

  return (
    <div className="space-y-6">
      <PageHeader title="SKU 성과" subtitle={periodSubtitle(model)} />
      <WarningBox warnings={warnings} />
      {report === null ? (
        <EmptyState
          title="완성된 주가 없습니다"
          description="월요일부터 일요일까지 판매·광고 데이터가 있는 주가 있어야 계산합니다."
        >
          <Link href="/data" className="inline-flex min-h-6 items-center text-sm text-blue-700 hover:underline">
            데이터 화면으로 →
          </Link>
        </EmptyState>
      ) : (
        <Card title={`SKU ${report.sku_rows.length}개 · 매출 높은 순`}>
          <SkuTable rows={report.sku_rows} totals={report.current} highlightId={highlightId} />
          <p className="mt-2 text-sm text-neutral-500">
            순이익은 환불을 차감하기 전 금액입니다. 아마존 수수료는 상품 마스터의 판매 수수료율과 FBA 수수료로 계산합니다.
          </p>
        </Card>
      )}
      <Card title="정산 요약" note="이익 계산에는 쓰지 않습니다">
        <SettlementTable rows={model.settlement} />
      </Card>
    </div>
  );
}

'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ActionList } from '@/components/ActionList';
import { Card } from '@/components/Card';
import { useData } from '@/components/DataProvider';
import { EmptyState } from '@/components/EmptyState';
import { KpiCard } from '@/components/KpiCard';
import { PageHeader, periodSubtitle } from '@/components/PageHeader';
import { TERM_TIPS } from '@/components/TermTooltip';
import { WarningBox } from '@/components/WarningBox';
import { formatKrw, formatPercent } from '@/lib/format';

const TrendChart = dynamic(
  () => import('@/components/TrendChart').then((module) => module.TrendChart),
  { ssr: false, loading: () => <div className="h-[240px]" /> },
);

export default function Home() {
  const { ready, model } = useData();
  if (!ready || model === null) {
    return <p role="status" className="text-sm text-neutral-500">불러오는 중…</p>;
  }

  const { actions, report, summary, trend, warnings } = model;
  const actionCard = (
    <Card title="확인 필요" count={actions.length}>
      <ActionList items={actions} />
    </Card>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="개요"
        subtitle={periodSubtitle(model)}
        actions={
          <Link href="/report" className="inline-flex min-h-6 items-center text-sm text-blue-700 hover:underline">
            주간 리포트 →
          </Link>
        }
      />
      <WarningBox warnings={warnings} />
      {report === null ? (
        <>
          <EmptyState
            title="완성된 주가 없습니다"
            description="월요일부터 일요일까지 판매·광고 데이터가 있는 주가 있어야 계산합니다."
          >
            <Link href="/data" className="inline-flex min-h-6 items-center text-sm text-blue-700 hover:underline">
              데이터 화면으로 →
            </Link>
          </EmptyState>
          {actionCard}
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <KpiCard
              label="매출"
              value={formatKrw(report.current.revenue_krw)}
              change={report.change?.revenue_krw ?? null}
              previousMissing={report.previous === null}
            />
            <KpiCard
              label="순이익(환불 차감 전)"
              tip={TERM_TIPS.profit}
              value={formatKrw(report.current.profit_krw)}
              change={report.change?.profit_krw ?? null}
              previousMissing={report.previous === null}
            />
            <KpiCard
              label="마진율"
              value={formatPercent(report.current.margin)}
              change={report.change?.margin_pp ?? null}
              previousMissing={report.previous === null}
              kind="pp"
            />
            <KpiCard
              label="광고비"
              value={formatKrw(report.current.ad_spend_krw)}
              change={report.change?.ad_spend_krw ?? null}
              previousMissing={report.previous === null}
              invert
            />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card title="3줄 요약">
              <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed tabular-nums text-neutral-700">
                {summary.map((line, index) => <li key={`${index}:${line}`}>{line}</li>)}
              </ol>
            </Card>
            {actionCard}
          </div>
          {trend.length > 0 && (
            <Card title="주별 매출·순이익">
              <TrendChart points={trend} />
            </Card>
          )}
        </>
      )}
    </div>
  );
}

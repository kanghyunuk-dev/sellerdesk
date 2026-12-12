'use client';

import Link from 'next/link';
import { AiCommentCard } from '@/components/AiCommentCard';
import { Card } from '@/components/Card';
import { useData } from '@/components/DataProvider';
import { DecisionList } from '@/components/DecisionList';
import { EmptyState } from '@/components/EmptyState';
import { ExcelDownloadButton } from '@/components/ExcelDownloadButton';
import { KpiCompareTable } from '@/components/KpiCompareTable';
import { MessengerText } from '@/components/MessengerText';
import { PageHeader, periodSubtitle } from '@/components/PageHeader';
import { ReportHeadline } from '@/components/ReportHeadline';
import { SkuTable } from '@/components/SkuTable';
import { WarningBox } from '@/components/WarningBox';
import { decisionItems } from '@/lib/report/decisions';
import { toMarkdown } from '@/lib/report/markdown';

export default function ReportPage() {
  const { ready, model, aiComment } = useData();
  if (!ready || model === null) {
    return <p role="status" className="text-sm text-neutral-500">불러오는 중…</p>;
  }

  const { report, summary, warnings } = model;
  const decisions = report === null ? [] : decisionItems(report);

  return (
    <div className="space-y-6">
      <PageHeader
        title="주간 리포트"
        subtitle={periodSubtitle(model)}
        actions={report !== null && <ExcelDownloadButton report={report} warnings={warnings} comment={aiComment ?? undefined} />}
      />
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
        <>
          <ReportHeadline report={report} />
          <Card title="① 3줄 요약">
            <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed tabular-nums text-neutral-700">
              {summary.map((line, index) => <li key={`${index}:${line}`}>{line}</li>)}
            </ol>
          </Card>
          <Card title="② 결정할 일" count={decisions.length}>
            <DecisionList items={decisions} />
          </Card>
          <Card title="③ KPI (전주 대비)">
            <KpiCompareTable report={report} />
          </Card>
          <Card title="④ SKU 상세">
            <SkuTable rows={report.sku_rows} totals={report.current} />
          </Card>
          <Card title="AI 코멘트">
            <AiCommentCard report={report} trend={model.trend} />
          </Card>
          <Card title="메신저용 글">
            <MessengerText text={toMarkdown(report, warnings, aiComment ?? undefined)} />
          </Card>
        </>
      )}
    </div>
  );
}

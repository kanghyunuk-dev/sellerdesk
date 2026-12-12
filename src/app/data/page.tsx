'use client';

import { Card } from '@/components/Card';
import { CoverageTable } from '@/components/CoverageTable';
import { useData } from '@/components/DataProvider';
import { PageHeader, periodSubtitle } from '@/components/PageHeader';
import { ResetDataButton } from '@/components/ResetDataButton';
import { SettingsForm } from '@/components/SettingsForm';
import { UploadPanel } from '@/components/UploadPanel';

export default function DataPage() {
  const { ready, model, mode } = useData();

  if (!ready || model === null) {
    return <p role="status" className="text-sm text-neutral-500">불러오는 중…</p>;
  }

  return (
    <div className="space-y-6">
      <PageHeader title="데이터" subtitle={periodSubtitle(model)} />
      <UploadPanel />
      <Card title="보유 데이터 현황">
        <CoverageTable coverage={model.coverage} />
      </Card>
      <Card title="설정">
        <SettingsForm />
      </Card>
      {mode === 'user' && (
        <div className="border-t border-neutral-200 pt-6">
          <ResetDataButton />
        </div>
      )}
    </div>
  );
}

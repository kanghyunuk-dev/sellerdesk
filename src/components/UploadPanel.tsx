'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type JSX } from 'react';
import { Badge } from '@/components/Badge';
import { useData } from '@/components/DataProvider';
import { DASH, formatInt } from '@/lib/format';
import { FILE_ERRORS } from '@/lib/import/read';
import { FILE_KIND_LABELS } from '@/lib/import/schema';
import { coverageOf } from '@/lib/metrics/coverage';
import type { ImportResult } from '@/types';

const MAX_VISIBLE_ERRORS = 20;
const TEMPLATE_HINT = '빈 양식은 아래 보유 데이터 표에서 받습니다.';

function UploadResultCard({ result }: { result: ImportResult }): JSX.Element {
  const { file_name, kind, rows, errors, file_error } = result;
  const applied = file_error === null;
  const coverage = applied && kind !== null ? coverageOf(kind, rows) : null;
  const remainingErrors = errors.length - MAX_VISIBLE_ERRORS;

  return (
    <article className={`rounded-md border bg-white p-4 ${applied ? 'border-neutral-200' : 'border-red-200'}`}>
      <div className="flex items-center justify-between gap-2 whitespace-nowrap">
        <p className="min-w-0 truncate text-sm font-medium" title={file_name}>{file_name}</p>
        <Badge tone={applied ? 'positive' : 'negative'}>{applied ? '반영됨' : '반영 안 됨'}</Badge>
      </div>
      <div className="mt-2 space-y-1 text-sm text-neutral-500">
        <p>{kind === null ? '종류를 알 수 없음' : FILE_KIND_LABELS[kind]}</p>
        {applied ? (
          <>
            {coverage && kind !== 'products' && <p>기간 {coverage.start ?? DASH} ~ {coverage.end ?? DASH}</p>}
            <p>반영 {formatInt(coverage?.rows ?? rows.length)}행</p>
          </>
        ) : (
          <>
            <p className="text-red-700">{file_error}</p>
            <p>고친 파일만 다시 올리면 됩니다. 다른 종류의 데이터는 그대로입니다.</p>
            {file_error === FILE_ERRORS.unknownKind && <p>{TEMPLATE_HINT}</p>}
          </>
        )}
      </div>
      {errors.length > 0 && (
        <div className="mt-2 space-y-1 rounded bg-neutral-50 p-2 text-sm text-neutral-700">
          <ul className="space-y-1">
            {errors.slice(0, MAX_VISIBLE_ERRORS).map(({ row, message }) => <li key={row}>{row}행: {message}</li>)}
          </ul>
          {remainingErrors > 0 && <p>외 {formatInt(remainingErrors)}건</p>}
        </div>
      )}
    </article>
  );
}

export function UploadPanel(): JSX.Element {
  const { upload, dataset, model, mode } = useData();
  const fileButtonRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const uploading = useRef(false);
  const [isDragging, setDragging] = useState(false);
  const [isReading, setReading] = useState(false);
  const [results, setResults] = useState<ImportResult[] | null>(null);
  const [previousMode, setPreviousMode] = useState(mode);
  const [resetCount, setResetCount] = useState(0);

  if (mode !== previousMode) {
    setPreviousMode(mode);
    if (mode === 'sample') {
      setResults(null);
      setResetCount(resetCount + 1);
    }
  }

  useEffect(() => {
    const { activeElement, body } = document;
    if (resetCount > 0 && (activeElement === body || activeElement === null)) {
      fileButtonRef.current?.focus();
    }
  }, [resetCount]);

  const appliedCount = results?.filter(({ file_error }) => file_error === null).length ?? 0;

  async function readFiles(files: File[]) {
    if (uploading.current || files.length === 0) return;
    uploading.current = true;
    setReading(true);
    setResults(null);
    try {
      setResults(await upload(files));
    } finally {
      uploading.current = false;
      setReading(false);
    }
  }

  function selectFiles(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = '';
    void readFiles(files);
  }

  function dragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!uploading.current && event.dataTransfer.types.includes('Files')) setDragging(true);
  }

  function dragLeave() {
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  }

  function dropFiles(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    void readFiles(Array.from(event.dataTransfer.files));
  }

  return (
    <div>
      <div
        className={`rounded-md border border-dashed p-5 ${isDragging ? 'border-blue-700 bg-blue-50' : 'border-neutral-300'}`}
        onDragEnter={() => { dragDepth.current += 1; }}
        onDragOver={dragOver}
        onDragLeave={dragLeave}
        onDrop={dropFiles}
      >
        <div className="space-y-1 text-sm text-neutral-500">
          <p>표준 양식 CSV를 여러 개 한 번에 올릴 수 있습니다. 개요를 계산하려면 상품 마스터와 아마존 판매·광고가 필요합니다. {TEMPLATE_HINT}</p>
          <p>같은 종류를 다시 올리면 그 종류는 통째로 바뀝니다. 최근 4주 이상이 담긴 파일을 올려 주세요.</p>
        </div>
        <button
          type="button"
          ref={fileButtonRef}
          className="mt-3 rounded-md bg-blue-700 px-3 py-1.5 text-sm text-white hover:bg-blue-800 disabled:bg-neutral-300"
          onClick={() => inputRef.current?.click()}
          disabled={isReading}
        >
          {isReading ? '읽는 중…' : '파일 선택'}
        </button>
        <input ref={inputRef} type="file" multiple accept=".csv,text/csv" hidden onChange={selectFiles} />
      </div>

      <div role="status" className={appliedCount > 0 ? 'mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-neutral-700' : 'sr-only'}>
        {isReading && '읽는 중…'}
        {appliedCount > 0 && (
          <>
            <p>{formatInt(appliedCount)}개 파일을 반영했습니다 · 기준일 {model?.base_date ?? DASH}</p>
            <Link href="/" className="inline-flex min-h-6 items-center text-sm text-blue-700 hover:underline">개요에서 확인 →</Link>
          </>
        )}
      </div>

      {results !== null && (
        <>
          {appliedCount === 0 && <p role="alert" className="mt-4 text-sm text-red-700">반영한 파일이 없습니다</p>}
          {appliedCount > 0 && dataset?.products.length === 0 && (
            <p className="mt-1 text-sm text-orange-700">마진 계산에는 상품 마스터가 필요합니다</p>
          )}
          <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
            {results.map((result, index) => <UploadResultCard key={`${result.file_name}-${index}`} result={result} />)}
          </div>
        </>
      )}
    </div>
  );
}

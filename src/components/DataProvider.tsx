'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type ReactNode,
} from 'react';
import { applyImport, emptyDataset } from '@/lib/import/apply';
import { FILE_ERRORS, importFile } from '@/lib/import/read';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS, validateSettings } from '@/lib/metrics/settings';
import { generateSample } from '@/lib/sample/generate';
import { clear, load, save } from '@/lib/store';
import type { DashboardModel, Dataset, ImportResult, Settings, WeeklyReport } from '@/types';

export interface DataContextValue {
  ready: boolean;
  mode: 'sample' | 'user';
  dataset: Dataset | null;
  settings: Settings;
  model: DashboardModel | null;
  upload: (files: File[]) => Promise<ImportResult[]>;
  updateSettings: (settings: Settings) => string | null;
  reset: () => Promise<void>;
  storageError: boolean;
  loadError: boolean;
  aiComment: string | null;
  setAiComment: (comment: string | null, report: WeeklyReport) => void;
}

type DataState = Pick<DataContextValue, 'mode' | 'dataset' | 'settings' | 'loadError'>;

const initialState: DataState = {
  mode: 'sample',
  dataset: null,
  settings: DEFAULT_SETTINGS,
  loadError: false,
};
const DataContext = createContext<DataContextValue | null>(null);

function sampleState(): DataState {
  return { ...initialState, dataset: generateSample() };
}

async function readFile(file: File): Promise<ImportResult> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return importFile({ name: file.name, bytes });
  } catch {
    return { file_name: file.name, kind: null, rows: [], errors: [], file_error: FILE_ERRORS.readFailed };
  }
}

export function DataProvider({ children }: { children: ReactNode }): JSX.Element {
  const [state, setState] = useState(initialState);
  const [storageError, setStorageError] = useState(false);
  const currentState = useRef(initialState);
  const pendingReset = useRef<Promise<void> | null>(null);

  const updateState = useCallback((changes: Partial<DataState>) => {
    // React가 다시 렌더링하기 전에 끝난 작업도 다음 작업의 기준에 포함한다.
    const nextState = { ...currentState.current, ...changes };
    currentState.current = nextState;
    setState(nextState);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadInitialData() {
      if (!active || currentState.current.dataset !== null) return;
      const stored = await load();
      if (!active || currentState.current.dataset !== null) return;

      switch (stored.status) {
        case 'ok':
          updateState({ ...initialState, mode: 'user', dataset: stored.dataset, settings: stored.settings });
          break;
        case 'empty':
          updateState(sampleState());
          break;
        case 'invalid':
          updateState({ ...initialState, mode: 'user', dataset: emptyDataset(), loadError: true });
          break;
      }
    }

    queueMicrotask(() => {
      void loadInitialData();
    });

    return () => {
      active = false;
    };
  }, [updateState]);

  const upload = useCallback(async (files: File[]): Promise<ImportResult[]> => {
    const results = await Promise.all(files.map(readFile));
    if (!results.some(({ file_error }) => file_error === null)) return results;

    // 저장소를 지우는 동안에는 그 작업을 마친 뒤 업로드를 반영한다.
    while (pendingReset.current !== null) {
      await pendingReset.current;
    }
    const { mode, dataset, settings } = currentState.current;
    const nextDataset = applyImport(mode === 'sample' ? null : dataset, results);
    updateState({ mode: 'user', dataset: nextDataset, loadError: false });
    const saved = await save(nextDataset, settings);
    setStorageError(!saved);

    return results;
  }, [updateState]);

  const updateSettings = useCallback((next: Settings): string | null => {
    const error = validateSettings(next);
    if (error !== null) return error;

    updateState({ settings: next });
    const { mode, dataset } = currentState.current;
    if (mode === 'user' && dataset !== null && pendingReset.current === null) {
      void save(dataset, next).then((saved) => {
        setStorageError(!saved);
        if (saved && currentState.current.loadError) {
          updateState({ loadError: false });
        }
      });
    }
    return null;
  }, [updateState]);

  const reset = useCallback((): Promise<void> => {
    pendingReset.current ??= clear().then(() => {
      updateState(sampleState());
      setStorageError(false);
      pendingReset.current = null;
    });
    return pendingReset.current;
  }, [updateState]);

  const { dataset, settings } = state;
  const model = useMemo(
    () => (dataset === null ? null : computeDashboard(dataset, settings)),
    [dataset, settings],
  );
  const report = model?.report ?? null;
  const [reportComment, setReportComment] = useState<{ report: WeeklyReport | null; comment: string | null }>({
    report,
    comment: null,
  });

  if (reportComment.report !== report) {
    setReportComment({ report, comment: null });
  }

  const aiComment = reportComment.report === report ? reportComment.comment : null;
  const setAiComment = useCallback((comment: string | null, report: WeeklyReport) => {
    setReportComment((current) => current.report === report ? { report, comment } : current);
  }, []);

  const value = useMemo<DataContextValue>(
    () => ({
      ready: model !== null,
      ...state,
      model,
      upload,
      updateSettings,
      reset,
      storageError,
      aiComment,
      setAiComment,
    }),
    [state, model, upload, updateSettings, reset, storageError, aiComment, setAiComment],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const value = useContext(DataContext);
  if (value === null) {
    throw new Error('useData는 DataProvider 안에서만 쓸 수 있습니다');
  }
  return value;
}

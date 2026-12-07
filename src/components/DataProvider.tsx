'use client';

import { createContext, useContext, useEffect, useMemo, useState, type JSX, type ReactNode } from 'react';
import { computeDashboard } from '@/lib/metrics/dashboard';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { generateSample } from '@/lib/sample/generate';
import type { DashboardModel, Dataset, Settings } from '@/types';

export interface DataContextValue {
  ready: boolean;
  mode: 'sample' | 'user';
  dataset: Dataset | null;
  settings: Settings;
  model: DashboardModel | null;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: ReactNode }): JSX.Element {
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const settings = DEFAULT_SETTINGS;

  useEffect(() => {
    let active = true;

    queueMicrotask(() => {
      if (active) {
        setDataset(generateSample());
      }
    });

    return () => {
      active = false;
    };
  }, []);

  const model = useMemo(
    () => (dataset === null ? null : computeDashboard(dataset, settings)),
    [dataset, settings],
  );
  const value = useMemo<DataContextValue>(
    () => ({
      ready: model !== null,
      mode: 'sample',
      dataset,
      settings,
      model,
    }),
    [dataset, settings, model],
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

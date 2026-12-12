import type { Dataset, FileKind, ImportResult } from '@/types';
import { FILE_KINDS } from './schema';

export function emptyDataset(): Dataset {
  return {
    products: [],
    amazon_sales: [],
    amazon_ads: [],
    amazon_settlement: [],
    inventory: [],
    coupang_po: [],
  };
}

export function applyImport(base: Dataset | null, results: readonly ImportResult[]): Dataset {
  const dataset = emptyDataset();

  function applyKind<K extends FileKind>(kind: K): void {
    const importedRows = results.flatMap((result) =>
      result.file_error === null && result.kind === kind ? result.rows : [],
    );
    const rows = importedRows.length === 0 && base !== null ? [...base[kind]] : importedRows;
    // importFile은 판별한 양식에 맞는 행만 돌려준다.
    dataset[kind] = rows as Dataset[K];
  }

  FILE_KINDS.forEach(applyKind);
  return dataset;
}

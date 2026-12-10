import Papa from 'papaparse';
import type { AnyRecord, FileKind, ImportResult } from '@/types';
import { COLUMNS, FILE_KINDS } from './schema';
import { parseCell, type CellValue } from './values';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_SKU_LENGTH = 100;

export const FILE_ERRORS = {
  notCsv: "엑셀 파일은 'CSV UTF-8'로 저장해 올려 주세요",
  tooLarge: '파일이 너무 큽니다(최대 10MB)',
  readFailed: '파일을 읽지 못했습니다. 다시 올려 주세요',
  unknownKind: '빈 양식과 열 이름을 맞춰 주세요',
  noRows: '데이터 행이 없습니다',
  noValidRows: '올바른 데이터 행이 없습니다',
} as const;

export function unmatchedQuoteError(row: number | null): string {
  if (row === null) {
    return '짝이 맞지 않는 따옴표(")가 있습니다. 따옴표를 지우거나 짝을 맞춘 뒤 다시 올려 주세요';
  }
  return `${row}행에 짝이 맞지 않는 따옴표(")가 있습니다. 그 행의 따옴표를 지우거나 짝을 맞춘 뒤 다시 올려 주세요`;
}

function fileFailure(name: string, error: string, kind: FileKind | null = null): ImportResult {
  return { file_name: name, kind, rows: [], errors: [], file_error: error };
}

function detectKind(headerIndexes: ReadonlyMap<string, number>): FileKind | null {
  let bestKind: FileKind | null = null;
  let bestCount = 0;

  for (const kind of FILE_KINDS) {
    const required = COLUMNS[kind].filter((column) => column.required);
    if (required.length > bestCount && required.every((column) => headerIndexes.has(column.name))) {
      bestKind = kind;
      bestCount = required.length;
    }
  }

  return bestKind;
}

function decodeCsv(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder('euc-kr', { fatal: true }).decode(bytes);
    } catch {
      return new TextDecoder('utf-8').decode(bytes);
    }
  }
}

export function importFile({ name, bytes }: { name: string; bytes: Uint8Array }): ImportResult {
  try {
    if (!name.toLowerCase().endsWith('.csv')) return fileFailure(name, FILE_ERRORS.notCsv);
    if (bytes.length > MAX_FILE_BYTES) return fileFailure(name, FILE_ERRORS.tooLarge);

    const text = decodeCsv(bytes).replace(/^\uFEFF/, '');
    const { data, errors: parseErrors } = Papa.parse<string[]>(text, {
      header: false,
      delimiter: ',',
      skipEmptyLines: false,
    });

    const header = data[0]?.map((cell) => cell.trim().toLowerCase()) ?? [];
    if (header.length === 1 && /[\t;]/.test(header[0])) return fileFailure(name, FILE_ERRORS.notCsv);

    const headerIndexes = new Map<string, number>();
    header.forEach((columnName, index) => {
      if (!headerIndexes.has(columnName)) headerIndexes.set(columnName, index);
    });
    const kind = detectKind(headerIndexes);
    const quoteError = parseErrors.find((error) => error.type === 'Quotes');
    if (quoteError) {
      const row = typeof quoteError.row === 'number' ? quoteError.row + 1 : null;
      return fileFailure(name, unmatchedQuoteError(row), kind);
    }
    if (kind === null) return fileFailure(name, FILE_ERRORS.unknownKind);

    const columns = COLUMNS[kind].map((column) => ({
      ...column,
      index: headerIndexes.get(column.name) ?? -1,
    }));
    const rows: ImportResult['rows'] = [];
    const errors: ImportResult['errors'] = [];
    const firstProductRowBySku = kind === 'products' ? new Map<string, number>() : null;

    for (let index = 1; index < data.length; index += 1) {
      const cells = data[index];
      if (cells.every((cell) => cell.trim() === '')) continue;
      const row = index + 1;

      const record: Record<string, CellValue> = {};
      const invalidColumns: string[] = [];
      for (const column of columns) {
        const parsed = parseCell(column.type, cells[column.index] ?? '');
        if (
          !parsed.ok ||
          (column.required && parsed.value === null) ||
          (column.name === 'sku' && typeof parsed.value === 'string' && parsed.value.length > MAX_SKU_LENGTH)
        ) {
          invalidColumns.push(column.name);
        } else {
          record[column.name] = parsed.value;
        }
      }

      if (invalidColumns.length > 0) {
        errors.push({ row, message: `${invalidColumns.join(', ')} 값이 올바르지 않습니다` });
        continue;
      }

      const sku = record.sku;
      if (firstProductRowBySku && typeof sku === 'string') {
        const firstRow = firstProductRowBySku.get(sku);
        if (firstRow !== undefined) {
          errors.push({ row, message: `sku 값이 ${firstRow}행과 겹칩니다` });
          continue;
        }
        firstProductRowBySku.set(sku, row);
      }

      // 양식의 모든 필드를 값 타입과 필수 여부에 맞게 검증했다.
      rows.push(record as unknown as AnyRecord);
    }

    let fileError: string | null = null;
    if (rows.length === 0) {
      fileError = errors.length === 0 ? FILE_ERRORS.noRows : FILE_ERRORS.noValidRows;
    }
    return { file_name: name, kind, rows, errors, file_error: fileError };
  } catch {
    return fileFailure(name, FILE_ERRORS.notCsv);
  }
}

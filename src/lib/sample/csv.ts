import Papa from 'papaparse';
import { COLUMNS } from '@/lib/import/schema';
import type { FileKind, RecordByKind } from '@/types';

export function templateCsv(kind: FileKind): string {
  return toCsv(kind, []);
}

export function toCsv<K extends FileKind>(kind: K, rows: readonly RecordByKind[K][]): string {
  const fields = COLUMNS[kind].map(({ name }) => name);
  const data = rows.map((row) =>
    fields.map((field) => String(row[field as keyof RecordByKind[K]] ?? '')),
  );
  const csv = Papa.unparse([fields, ...data], { newline: '\r\n' });

  return `\uFEFF${csv}\r\n`;
}

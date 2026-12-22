import { downloadBlob } from './dom.js';

function normalizeCell(value) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.join(', ');
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  return value;
}

export function rowsToMatrix(rows, columns) {
  const header = columns.map((column) => column.label ?? column.key);
  const body = rows.map((row) => columns.map((column) => {
    const value = typeof column.value === 'function' ? column.value(row) : row?.[column.key];
    return normalizeCell(value);
  }));
  return [header, ...body];
}

function escapeCsvCell(value) {
  const text = String(value ?? '');
  if (/[",\r\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

export function matrixToCsv(matrix) {
  return matrix.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function buildCsv(rows, columns) {
  return matrixToCsv(rowsToMatrix(rows, columns));
}

export function downloadCsv(filename, rows, columns) {
  const csv = `\uFEFF${buildCsv(rows, columns)}`;
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), filename);
}

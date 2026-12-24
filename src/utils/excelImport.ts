import { readSheet } from 'read-excel-file/browser';
import writeXlsxFile, { SheetData } from 'write-excel-file/browser';

export interface ExcelTemplateColumn {
  key: string;
  header: string;
  required?: boolean;
  width?: number;
  aliases?: string[];
  description?: string;
}

export interface ParsedSpreadsheetRow {
  rowNumber: number;
  raw: Record<string, string>;
}

export interface BulkImportRowOutcome {
  rowNumber: number;
  status: 'created' | 'failed';
  label: string;
  error?: string;
}

export function normalizeHeaderKey(header: string): string {
  return String(header || '')
    .toLowerCase()
    .replace(/[*()[\]]/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return '';
    return val.toISOString().slice(0, 10);
  }
  return String(val).trim();
}

function parseCsvMatrix(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  return rows;
}

export async function parseSpreadsheetFile(
  file: File,
  columns: ExcelTemplateColumn[]
): Promise<{
  headers: string[];
  rows: ParsedSpreadsheetRow[];
}> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.xls')) {
    throw new Error(
      'Legacy .xls binary workbooks are not supported directly. Please Save As .xlsx or .csv in Excel and upload again.'
    );
  }

  let matrix: string[][];
  if (lowerName.endsWith('.csv') || file.type === 'text/csv') {
    const text = await file.text();
    matrix = parseCsvMatrix(text);
  } else if (lowerName.endsWith('.xlsx')) {
    const sheetData = await readSheet(file);
    matrix = sheetData.map((row) => row.map((cell) => cellToString(cell)));
  } else {
    throw new Error('Please upload an Excel (.xlsx) or CSV (.csv) file.');
  }

  if (matrix.length === 0) {
    throw new Error('The uploaded spreadsheet is empty.');
  }

  // Find the first non-empty row as header row
  const headerRowIndex = matrix.findIndex((row) => row.some((cell) => cell.length > 0));
  if (headerRowIndex === -1) {
    throw new Error('No header row or data found in the uploaded file.');
  }

  const headers = matrix[headerRowIndex];
  const normalizedHeaderToColKey = new Map<number, string>();

  const aliasMap = new Map<string, string>();
  for (const col of columns) {
    aliasMap.set(normalizeHeaderKey(col.key), col.key);
    aliasMap.set(normalizeHeaderKey(col.header), col.key);
    for (const alias of col.aliases || []) {
      aliasMap.set(normalizeHeaderKey(alias), col.key);
    }
  }

  headers.forEach((rawHeader, colIdx) => {
    const norm = normalizeHeaderKey(rawHeader);
    if (!norm) return;
    const mappedKey = aliasMap.get(norm);
    if (mappedKey) {
      normalizedHeaderToColKey.set(colIdx, mappedKey);
    }
  });

  if (normalizedHeaderToColKey.size === 0) {
    throw new Error(
      'None of the column headers matched the expected template. Please download the Excel template and keep its column headers.'
    );
  }

  const parsedRows: ParsedSpreadsheetRow[] = [];
  for (let i = headerRowIndex + 1; i < matrix.length; i++) {
    const rowCells = matrix[i];
    const hasAnyContent = rowCells.some((cell) => cell.trim().length > 0);
    if (!hasAnyContent) continue;

    const mapped: Record<string, string> = {};
    for (const col of columns) {
      mapped[col.key] = '';
    }
    normalizedHeaderToColKey.forEach((colKey, colIdx) => {
      mapped[colKey] = (rowCells[colIdx] || '').trim();
    });

    parsedRows.push({
      rowNumber: i + 1,
      raw: mapped,
    });
  }

  if (parsedRows.length === 0) {
    throw new Error('No data rows found below the header row.');
  }

  if (parsedRows.length > 500) {
    throw new Error('Maximum 500 rows can be imported in a single batch. Please split the file.');
  }

  return { headers, rows: parsedRows };
}

export async function downloadExcelTemplate(
  fileName: string,
  sheetName: string,
  columns: ExcelTemplateColumn[],
  sampleRows: Array<Record<string, string>>
): Promise<void> {
  const headerRow = columns.map((col) => ({
    value: col.required ? `${col.header} *` : col.header,
    type: String,
    fontWeight: 'bold' as const,
    backgroundColor: '#e2e8f0',
    color: '#0f172a',
  }));

  const dataRows = sampleRows.map((sample) =>
    columns.map((col) => ({
      value: sample[col.key] ?? '',
      type: String,
    }))
  );

  const sheetData: SheetData = [headerRow, ...dataRows];
  await writeXlsxFile(sheetData, {
    sheet: sheetName.slice(0, 31),
    columns: columns.map((c) => ({ width: c.width || Math.max(c.header.length + 6, 18) })),
    stickyRowsCount: 1,
  }).toFile(fileName);
}

export async function downloadImportReportXlsx(
  fileName: string,
  results: BulkImportRowOutcome[]
): Promise<void> {
  const headerRow = [
    { value: 'Excel Row #', type: String, fontWeight: 'bold' as const, backgroundColor: '#e2e8f0' },
    { value: 'Result', type: String, fontWeight: 'bold' as const, backgroundColor: '#e2e8f0' },
    { value: 'Record', type: String, fontWeight: 'bold' as const, backgroundColor: '#e2e8f0' },
    { value: 'Details / Error', type: String, fontWeight: 'bold' as const, backgroundColor: '#e2e8f0' },
  ];

  const rows = results.map((r) => [
    { value: String(r.rowNumber), type: String },
    { value: r.status === 'created' ? 'Imported' : 'Failed', type: String },
    { value: r.label, type: String },
    { value: r.status === 'created' ? 'Successfully registered' : r.error || 'Failed', type: String },
  ]);

  await writeXlsxFile([headerRow, ...rows], {
    sheet: 'Import Report',
    columns: [{ width: 14 }, { width: 14 }, { width: 34 }, { width: 52 }],
    stickyRowsCount: 1,
  }).toFile(fileName);
}

export interface ExcelExportColumn {
  key: string;
  header: string;
  width?: number;
}

export async function exportRowsToXlsx(
  fileName: string,
  sheetName: string,
  columns: ExcelExportColumn[],
  rows: Array<Record<string, string>>
): Promise<void> {
  const headerRow = columns.map((col) => ({
    value: col.header,
    type: String,
    fontWeight: 'bold' as const,
    backgroundColor: '#e2e8f0',
    color: '#0f172a',
  }));

  const dataRows = rows.map((row) =>
    columns.map((col) => ({
      value: row[col.key] ?? '',
      type: String,
    }))
  );

  const sheetData: SheetData = [headerRow, ...dataRows];
  await writeXlsxFile(sheetData, {
    sheet: sheetName.slice(0, 31) || 'Export',
    columns: columns.map((c) => ({
      width: c.width || Math.max(c.header.length + 6, 18),
    })),
    stickyRowsCount: 1,
  }).toFile(fileName);
}


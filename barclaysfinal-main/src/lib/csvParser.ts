/**
 * csvParser.ts
 * Utility for parsing both .csv and .xlsx files into raw row objects.
 * Leverages the `xlsx` package that is already in package.json.
 */

import * as XLSX from 'xlsx';

export interface RawFileData {
  headers: string[];
  rows: Record<string, string>[];
  totalRows: number;
  sheetName?: string;
}

/**
 * Parse a File object (either .csv or .xlsx/.xls) and return
 * structured header + row data.
 */
export async function parseFile(file: File): Promise<RawFileData> {
  const buffer = await file.arrayBuffer();

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'array', raw: false, cellDates: true });
  } catch (e) {
    throw new Error('Failed to read file. Please make sure it is a valid .csv or .xlsx file.');
  }

  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error('No sheets found in the uploaded file.');

  const sheet = workbook.Sheets[sheetName];
  // Convert to array-of-arrays first so we can separate header row from data rows
  const rawData: string[][] = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    raw: false,
    defval: '',
  }) as string[][];

  if (!rawData || rawData.length === 0) {
    throw new Error('The file appears to be empty.');
  }

  // Find the first non-empty row as the header
  let headerRowIndex = 0;
  while (
    headerRowIndex < rawData.length &&
    rawData[headerRowIndex].every(cell => String(cell).trim() === '')
  ) {
    headerRowIndex++;
  }

  if (headerRowIndex >= rawData.length) {
    throw new Error('No header row found in the file.');
  }

  const headers = rawData[headerRowIndex].map(h => String(h).trim()).filter(h => h !== '');

  if (headers.length === 0) {
    throw new Error('Header row is empty or contains only blank columns.');
  }

  // Parse data rows — only rows after the header
  const rows: Record<string, string>[] = [];
  for (let i = headerRowIndex + 1; i < rawData.length; i++) {
    const rawRow = rawData[i];

    // Skip completely empty rows
    if (rawRow.every(cell => String(cell).trim() === '')) continue;

    const rowObj: Record<string, string> = {};
    headers.forEach((header, colIndex) => {
      rowObj[header] = String(rawRow[colIndex] ?? '').trim();
    });

    rows.push(rowObj);
  }

  if (rows.length === 0) {
    throw new Error('The file has no data rows (only a header row was found).');
  }

  return {
    headers,
    rows,
    totalRows: rows.length,
    sheetName,
  };
}

/**
 * Detect file type from extension or MIME type.
 */
export function getFileType(file: File): 'csv' | 'xlsx' | 'xls' | 'unknown' {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv')) return 'csv';
  if (name.endsWith('.xlsx')) return 'xlsx';
  if (name.endsWith('.xls')) return 'xls';
  if (file.type === 'text/csv') return 'csv';
  if (file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') return 'xlsx';
  return 'unknown';
}

/**
 * Validate that the file is an acceptable type and size.
 */
export function validateFileBeforeParse(file: File): { ok: boolean; error?: string } {
  const type = getFileType(file);
  if (type === 'unknown') {
    return { ok: false, error: 'Unsupported file type. Please upload a .csv or .xlsx file.' };
  }
  const maxBytes = 10 * 1024 * 1024; // 10MB
  if (file.size > maxBytes) {
    return { ok: false, error: `File is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum allowed is 10 MB.` };
  }
  return { ok: true };
}

import Decimal from 'decimal.js';
import { isValidLocalDate } from '@/lib/dates';
import { getCurrencyMinorUnits, type DecimalString } from '@/lib/money';
import type { CashflowKind } from '@/types/database';

/**
 * Pure RFC-4180 CSV import & export engine for Personal Finance (FIN-12, FIN-13, ADR-07).
 * Supports both single Amount column and Indian bank dual Withdrawal / Deposit columns.
 */

export const MAX_CSV_IMPORT_ROWS = 10_000;

export type CsvDateFormat = 'auto' | 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'DD-MM-YYYY' | 'MM/DD/YYYY';

export interface ParsedCsv {
  headers: string[];
  rows: string[][];
}

export function parseCsvText(rawInput: string): ParsedCsv {
  const text = rawInput.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        records.push(row);
      }
      row = [];
      field = '';
      if (records.length > MAX_CSV_IMPORT_ROWS + 1) break;
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        records.push(row);
      }
      row = [];
      field = '';
      if (records.length > MAX_CSV_IMPORT_ROWS + 1) break;
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) {
      records.push(row);
    }
  }

  if (records.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = records[0]!.map((h, idx) => h || `Column ${idx + 1}`);
  const rows = records.slice(1, MAX_CSV_IMPORT_ROWS + 1);
  return { headers, rows };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function buildValidatedYmd(year: number, month: number, day: number): string | null {
  const fullYear = year < 100 ? 2000 + year : year;
  const candidate = `${fullYear}-${pad2(month)}-${pad2(day)}`;
  return isValidLocalDate(candidate) ? candidate : null;
}

export function parseCsvDate(raw: string, format: CsvDateFormat = 'auto'): string | null {
  const cleaned = raw.trim().split(' ')[0]?.split('T')[0] ?? '';
  if (!cleaned) return null;

  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(cleaned);
  if (format === 'YYYY-MM-DD' || (format === 'auto' && isoMatch)) {
    if (!isoMatch) return null;
    return buildValidatedYmd(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  const dmySlash = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(cleaned);
  const dmyDash = /^(\d{1,2})-(\d{1,2})-(\d{2,4})$/.exec(cleaned);

  if (format === 'DD/MM/YYYY') {
    if (!dmySlash) return null;
    return buildValidatedYmd(Number(dmySlash[3]), Number(dmySlash[2]), Number(dmySlash[1]));
  }
  if (format === 'DD-MM-YYYY') {
    if (!dmyDash) return null;
    return buildValidatedYmd(Number(dmyDash[3]), Number(dmyDash[2]), Number(dmyDash[1]));
  }
  if (format === 'MM/DD/YYYY') {
    const m = dmySlash ?? dmyDash;
    if (!m) return null;
    return buildValidatedYmd(Number(m[3]), Number(m[1]), Number(m[2]));
  }

  // auto fallback: prefer Indian DD/MM/YYYY or DD-MM-YYYY first, fall back to MM/DD/YYYY if day>12
  const m = dmySlash ?? dmyDash;
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  const y = Number(m[3]);
  const dmy = buildValidatedYmd(y, b, a);
  if (dmy) return dmy;
  return buildValidatedYmd(y, a, b);
}

export function parseCsvAmount(raw: string): Decimal | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-' || trimmed === '--') return null;

  let negative = false;
  let cleaned = trimmed;
  if (cleaned.startsWith('(') && cleaned.endsWith(')')) {
    negative = true;
    cleaned = cleaned.slice(1, -1).trim();
  }

  cleaned = cleaned
    .replace(/^(INR|USD|EUR|GBP|SGD|AUD|CAD|AED|Rs\.?|₹|\$|€|£)\s*/i, '')
    .replace(/\s*(INR|USD|EUR|GBP|CR|DR)$/i, '')
    .replace(/,/g, '')
    .replace(/\s+/g, '');

  if (!/^[+-]?\d+(\.\d+)?$/.test(cleaned)) return null;
  const dec = new Decimal(cleaned);
  return negative ? dec.negated() : dec;
}

export interface CsvColumnMapping {
  mode: 'single_amount' | 'debit_credit';
  dateColumn: number;
  descriptionColumn: number;
  amountColumn?: number | null;
  typeColumn?: number | null;
  withdrawalColumn?: number | null;
  depositColumn?: number | null;
  categoryColumn?: number | null;
  notesColumn?: number | null;
  dateFormat: CsvDateFormat;
  defaultType?: CashflowKind;
}

export interface MappedCsvRow {
  rowIndex: number;
  transactionDate: string;
  type: CashflowKind;
  amount: DecimalString;
  description: string;
  notes: string;
  categoryName: string | null;
  fingerprint: string;
  isDuplicate: boolean;
}

export interface CsvRowError {
  rowIndex: number;
  message: string;
}

export interface CsvMappingPreview {
  validRows: MappedCsvRow[];
  errors: CsvRowError[];
  duplicateCount: number;
}

/**
 * Pure synchronous SHA-256 (FIPS 180-4) so client previews and server commits
 * produce identical deterministic `import_fingerprint` hashes without async or Node deps.
 */
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

export function sha256Hex(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + SHA256_K[i]! + w[i]!) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

export function buildImportFingerprint(params: {
  accountId: string;
  transactionDate: string;
  type: CashflowKind;
  amount: DecimalString;
  description: string;
  occurrenceOrdinal: number;
}): string {
  const normalizedDesc = params.description.trim().toLowerCase().replace(/\s+/g, ' ');
  const payload = [
    params.accountId,
    params.transactionDate,
    params.type,
    new Decimal(params.amount).toFixed(4),
    normalizedDesc,
    String(params.occurrenceOrdinal),
  ].join('|');
  return sha256Hex(payload);
}

function classifyTypeString(raw: string): CashflowKind | null {
  const v = raw.trim().toLowerCase();
  if (['income', 'credit', 'cr', 'deposit', 'inflow', 'in', '+'].includes(v)) return 'income';
  if (['expense', 'debit', 'dr', 'withdrawal', 'outflow', 'out', '-'].includes(v)) return 'expense';
  return null;
}

export function mapCsvRows(options: {
  rows: string[][];
  mapping: CsvColumnMapping;
  accountId: string;
  accountCurrency: string;
  accountOpeningBalanceDate: string;
  existingFingerprints?: ReadonlySet<string>;
}): CsvMappingPreview {
  const {
    rows,
    mapping,
    accountId,
    accountCurrency,
    accountOpeningBalanceDate,
    existingFingerprints = new Set<string>(),
  } = options;
  const minorUnits = getCurrencyMinorUnits(accountCurrency);
  const validRows: MappedCsvRow[] = [];
  const errors: CsvRowError[] = [];
  const seenOccurrenceCounts = new Map<string, number>();
  let duplicateCount = 0;

  rows.forEach((cells, idx) => {
    const rowNumber = idx + 2; // 1-indexed including header row
    const rawDate = cells[mapping.dateColumn] ?? '';
    const parsedDate = parseCsvDate(rawDate, mapping.dateFormat);
    if (!parsedDate) {
      errors.push({ rowIndex: rowNumber, message: `Invalid date "${rawDate}".` });
      return;
    }
    if (parsedDate < accountOpeningBalanceDate) {
      errors.push({
        rowIndex: rowNumber,
        message: `Date ${parsedDate} is before account opening balance date (${accountOpeningBalanceDate}).`,
      });
      return;
    }

    let type: CashflowKind;
    let absAmount: Decimal;

    if (mapping.mode === 'debit_credit') {
      const wIdx = mapping.withdrawalColumn ?? -1;
      const dIdx = mapping.depositColumn ?? -1;
      const wRaw = wIdx >= 0 ? (cells[wIdx] ?? '') : '';
      const dRaw = dIdx >= 0 ? (cells[dIdx] ?? '') : '';
      const wVal = parseCsvAmount(wRaw);
      const dVal = parseCsvAmount(dRaw);

      const hasW = wVal !== null && !wVal.isZero();
      const hasD = dVal !== null && !dVal.isZero();

      if (hasW && hasD) {
        errors.push({
          rowIndex: rowNumber,
          message: 'Row has non-zero values in both Withdrawal and Deposit columns.',
        });
        return;
      }
      if (!hasW && !hasD) {
        errors.push({ rowIndex: rowNumber, message: 'Missing non-zero Withdrawal or Deposit amount.' });
        return;
      }

      if (hasW) {
        type = 'expense';
        absAmount = wVal!.abs();
      } else {
        type = 'income';
        absAmount = dVal!.abs();
      }
    } else {
      const aIdx = mapping.amountColumn ?? -1;
      const rawAmt = aIdx >= 0 ? (cells[aIdx] ?? '') : '';
      const parsedAmt = parseCsvAmount(rawAmt);
      if (!parsedAmt || parsedAmt.isZero()) {
        errors.push({ rowIndex: rowNumber, message: `Invalid or zero amount "${rawAmt}".` });
        return;
      }

      const rawType =
        mapping.typeColumn !== undefined && mapping.typeColumn !== null && mapping.typeColumn >= 0
          ? (cells[mapping.typeColumn] ?? '')
          : '';
      const explicitType = rawType ? classifyTypeString(rawType) : null;

      if (explicitType) {
        type = explicitType;
      } else if (parsedAmt.isNegative()) {
        type = 'expense';
      } else if (rawAmt.trim().startsWith('+')) {
        type = 'income';
      } else {
        type = mapping.defaultType ?? 'expense';
      }
      absAmount = parsedAmt.abs();
    }

    const rounded = absAmount.toDecimalPlaces(minorUnits, Decimal.ROUND_HALF_EVEN);
    if (rounded.lte(0)) {
      errors.push({ rowIndex: rowNumber, message: 'Amount rounds to zero.' });
      return;
    }

    const description = (cells[mapping.descriptionColumn] ?? '').trim().slice(0, 200);
    const notes =
      mapping.notesColumn !== undefined && mapping.notesColumn !== null && mapping.notesColumn >= 0
        ? (cells[mapping.notesColumn] ?? '').trim().slice(0, 2000)
        : '';
    const categoryName =
      mapping.categoryColumn !== undefined &&
      mapping.categoryColumn !== null &&
      mapping.categoryColumn >= 0
        ? (cells[mapping.categoryColumn] ?? '').trim() || null
        : null;

    const amountStr = rounded.toFixed(4);
    const baseKey = `${parsedDate}|${type}|${amountStr}|${description.toLowerCase()}`;
    const ordinal = (seenOccurrenceCounts.get(baseKey) ?? 0) + 1;
    seenOccurrenceCounts.set(baseKey, ordinal);

    const fingerprint = buildImportFingerprint({
      accountId,
      transactionDate: parsedDate,
      type,
      amount: amountStr,
      description,
      occurrenceOrdinal: ordinal,
    });
    const isDuplicate = existingFingerprints.has(fingerprint);
    if (isDuplicate) duplicateCount += 1;

    validRows.push({
      rowIndex: rowNumber,
      transactionDate: parsedDate,
      type,
      amount: amountStr,
      description,
      notes,
      categoryName,
      fingerprint,
      isDuplicate,
    });
  });

  return { validRows, errors, duplicateCount };
}

/**
 * Prevents spreadsheet formula injection (CWE-1236) in exported user text fields.
 */
export function neutralizeCsvCell(value: string): string {
  if (!value) return '';
  const first = value[0]!;
  if (first === '=' || first === '+' || first === '-' || first === '@' || first === '\t' || first === '\r') {
    return `'${value}`;
  }
  return value;
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export interface CsvExportRow {
  transactionDate: string;
  type: CashflowKind;
  amount: DecimalString;
  currency: string;
  accountName: string;
  categoryName: string;
  paymentMethod: string;
  description: string;
  notes: string;
  tags: string[];
}

export function serializeTransactionsCsv(rows: ReadonlyArray<CsvExportRow>): string {
  const header = [
    'Date',
    'Type',
    'Amount',
    'Currency',
    'Account',
    'Category',
    'Payment Method',
    'Description',
    'Notes',
    'Tags',
  ];

  const lines: string[] = [header.join(',')];
  for (const r of rows) {
    const minor = getCurrencyMinorUnits(r.currency);
    const plainAmount = new Decimal(r.amount).toDecimalPlaces(minor, Decimal.ROUND_HALF_EVEN).toFixed(minor);
    const cols = [
      r.transactionDate,
      r.type,
      plainAmount,
      r.currency,
      neutralizeCsvCell(r.accountName),
      neutralizeCsvCell(r.categoryName),
      neutralizeCsvCell(r.paymentMethod),
      neutralizeCsvCell(r.description),
      neutralizeCsvCell(r.notes),
      neutralizeCsvCell(r.tags.join('; ')),
    ];
    lines.push(cols.map(escapeCsvCell).join(','));
  }

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

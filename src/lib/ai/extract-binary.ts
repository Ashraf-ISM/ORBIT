import 'server-only';
import { inflateRawSync, inflateSync } from 'node:zlib';
import { normalizeExtractedText } from '@/features/ai/domain/documents-text';

/**
 * Zero-dependency server-side text extractor for Vault Document AI (VLT-09):
 * - Plain text / Markdown / CSV: direct UTF-8 decoding
 * - DOCX (OOXML ZIP): parses central directory, inflates `word/document.xml`, strips XML tags
 * - PDF: decompresses FlateDecode streams & extracts literal text operands (`Tj` / `TJ`)
 */

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => String.fromCodePoint(parseInt(hex, 16)));
}

function extractTextFromZipXml(bytes: Uint8Array, targetNames: readonly string[]): string {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Locate End of Central Directory (0x06054b50) from tail
  const minOffset = Math.max(0, bytes.byteLength - 65557);
  let eocdOffset = -1;
  for (let i = bytes.byteLength - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return '';

  const cdEntries = view.getUint16(eocdOffset + 10, true);
  let offset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const parts: string[] = [];

  for (let i = 0; i < cdEntries && offset + 46 <= bytes.byteLength; i += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const method = view.getUint16(offset + 10, true);
    const compSize = view.getUint32(offset + 20, true);
    const nameLen = view.getUint16(offset + 28, true);
    const extraLen = view.getUint16(offset + 30, true);
    const commentLen = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);

    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen));
    offset += 46 + nameLen + extraLen + commentLen;

    const matched = targetNames.some((t) => name === t || name.startsWith(t));
    if (!matched || localOffset + 30 > bytes.byteLength) continue;
    if (view.getUint32(localOffset, true) !== 0x04034b50) continue;

    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const dataEnd = Math.min(dataStart + compSize, bytes.byteLength);
    const slice = bytes.subarray(dataStart, dataEnd);

    let xml = '';
    try {
      if (method === 0) {
        xml = decoder.decode(slice);
      } else if (method === 8) {
        xml = decoder.decode(inflateRawSync(slice));
      }
    } catch {
      continue;
    }

    const text = decodeXmlEntities(
      xml
        .replace(/<\/w:p>/gi, '\n')
        .replace(/<\/a:p>/gi, '\n')
        .replace(/<\/si>/gi, '\n')
        .replace(/<w:tab\/>/gi, '\t')
        .replace(/<[^>]+>/g, ' '),
    );
    if (text.trim()) parts.push(text.trim());
  }

  return normalizeExtractedText(parts.join('\n\n'));
}

function unescapePdfLiteral(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]!;
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const next = raw[i + 1];
    if (!next) break;
    i += 1;
    if (next === 'n') out += '\n';
    else if (next === 'r') out += '\r';
    else if (next === 't') out += '\t';
    else if (next === '(' || next === ')' || next === '\\') out += next;
    else if (/[0-7]/.test(next)) {
      const oct = raw.slice(i, i + 3).match(/^[0-7]{1,3}/)?.[0] ?? next;
      i += oct.length - 1;
      out += String.fromCharCode(parseInt(oct, 8));
    } else {
      out += next;
    }
  }
  return out;
}

function extractPdfOperators(content: string): string {
  const chunks: string[] = [];
  // Match simple `(text) Tj` and array `[(text) -20 (more)] TJ`
  const tjPattern = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
  let m: RegExpExecArray | null;
  while ((m = tjPattern.exec(content)) !== null) {
    const decoded = unescapePdfLiteral(m[1] ?? '');
    if (decoded.trim()) chunks.push(decoded);
  }

  const tjArrayPattern = /\[([\s\S]*?)\]\s*TJ/g;
  while ((m = tjArrayPattern.exec(content)) !== null) {
    const inner = m[1] ?? '';
    const litPattern = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
    let lm: RegExpExecArray | null;
    const lineParts: string[] = [];
    while ((lm = litPattern.exec(inner)) !== null) {
      lineParts.push(unescapePdfLiteral(lm[1] ?? ''));
    }
    const joined = lineParts.join('');
    if (joined.trim()) chunks.push(joined);
  }

  return chunks.join(' ');
}

function extractTextFromPdf(bytes: Uint8Array): string {
  const rawLatin1 = Buffer.from(bytes).toString('latin1');
  const extractedParts: string[] = [];

  // Attempt stream decompression for FlateDecode content streams
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  let streamCount = 0;

  while ((match = streamRegex.exec(rawLatin1)) !== null && streamCount < 120) {
    streamCount += 1;
    const streamBody = match[1] ?? '';
    const streamBuf = Buffer.from(streamBody, 'latin1');

    let textCandidate = '';
    try {
      const inflated = inflateSync(streamBuf);
      textCandidate = inflated.toString('latin1');
    } catch {
      textCandidate = streamBody;
    }

    if (textCandidate.includes('Tj') || textCandidate.includes('TJ')) {
      const parsed = extractPdfOperators(textCandidate);
      if (parsed.trim()) extractedParts.push(parsed);
    }
  }

  // Fallback for uncompressed top-level text operators
  if (extractedParts.length === 0) {
    const top = extractPdfOperators(rawLatin1);
    if (top.trim()) extractedParts.push(top);
  }

  return normalizeExtractedText(extractedParts.join('\n\n'));
}

export function extractTextFromDocumentBytes(bytes: Uint8Array, mimeType: string): string {
  if (
    mimeType === 'text/plain' ||
    mimeType === 'text/markdown' ||
    mimeType === 'text/csv'
  ) {
    return normalizeExtractedText(new TextDecoder('utf-8', { fatal: false }).decode(bytes));
  }

  if (
    mimeType ===
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return extractTextFromZipXml(bytes, ['word/document.xml', 'word/header', 'word/footer']);
  }

  if (
    mimeType ===
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    return extractTextFromZipXml(bytes, ['xl/sharedStrings.xml']);
  }

  if (
    mimeType ===
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ) {
    return extractTextFromZipXml(bytes, ['ppt/slides/slide']);
  }

  if (mimeType === 'application/pdf') {
    return extractTextFromPdf(bytes);
  }

  return '';
}

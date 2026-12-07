import zlib from 'node:zlib';
import type { PdfInspectionResult } from '../types/index';

const unescapePdfString = (raw: string): string =>
  raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');

const extractTextFromPdfContentStream = (streamContent: string): string[] => {
  const chunks: string[] = [];

  const tjRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
  let match: RegExpExecArray | null;
  while ((match = tjRegex.exec(streamContent)) !== null) {
    const decoded = unescapePdfString(match[1]).trim();
    if (decoded) chunks.push(decoded);
  }

  const tjArrayRegex = /\[([^\]]+)\]\s*TJ/g;
  while ((match = tjArrayRegex.exec(streamContent)) !== null) {
    const inner = match[1];
    const parts: string[] = [];
    const literalRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
    let literalMatch: RegExpExecArray | null;
    while ((literalMatch = literalRegex.exec(inner)) !== null) {
      parts.push(unescapePdfString(literalMatch[1]));
    }
    const combined = parts.join('').trim();
    if (combined) chunks.push(combined);
  }

  return chunks;
};

/**
 * Lightweight PDF inspector for local development.
 * Detects valid PDF header, extracts selectable text from uncompressed or FlateDecode streams,
 * and identifies image-only / scanned PDFs.
 */
export const inspectPdfBuffer = (buffer: Buffer): PdfInspectionResult => {
  const header = buffer.subarray(0, 8).toString('latin1');
  const isValidPdfHeader = header.startsWith('%PDF-');
  if (!isValidPdfHeader) {
    return {
      isValidPdfHeader: false,
      extractedText: '',
      hasSelectableText: false,
      hasEmbeddedImageMarkers: false,
    };
  }

  const rawLatin1 = buffer.toString('latin1');
  const hasEmbeddedImageMarkers = /\/Subtype\s*\/Image\b|\/XObject\b/.test(rawLatin1);

  const collectedLines: string[] = [];

  let searchPos = 0;
  while (searchPos < buffer.length) {
    const streamIdx = buffer.indexOf('stream', searchPos, 'latin1');
    if (streamIdx === -1) break;

    let dataStart = streamIdx + 6;
    if (buffer[dataStart] === 0x0d && buffer[dataStart + 1] === 0x0a) {
      dataStart += 2;
    } else if (buffer[dataStart] === 0x0a) {
      dataStart += 1;
    }

    const endStreamIdx = buffer.indexOf('endstream', dataStart, 'latin1');
    if (endStreamIdx === -1) break;

    const streamSlice = buffer.subarray(dataStart, endStreamIdx);
    const dictWindowStart = Math.max(0, streamIdx - 300);
    const dictHeader = buffer.subarray(dictWindowStart, streamIdx).toString('latin1');

    let decodedContent: string | null = null;
    if (/\/FlateDecode\b/.test(dictHeader)) {
      try {
        decodedContent = zlib.inflateSync(streamSlice).toString('latin1');
      } catch {
        decodedContent = null;
      }
    } else if (!/\/DCTDecode\b|\/JPXDecode\b|\/JBIG2Decode\b/.test(dictHeader)) {
      decodedContent = streamSlice.toString('latin1');
    }

    if (decodedContent && (decodedContent.includes('Tj') || decodedContent.includes('TJ'))) {
      collectedLines.push(...extractTextFromPdfContentStream(decodedContent));
    }

    searchPos = endStreamIdx + 9;
  }

  if (collectedLines.length === 0 && (rawLatin1.includes('Tj') || rawLatin1.includes('TJ'))) {
    collectedLines.push(...extractTextFromPdfContentStream(rawLatin1));
  }

  const extractedText = collectedLines.join('\n').trim();
  const hasSelectableText = extractedText.replace(/\s+/g, '').length >= 10;

  return {
    isValidPdfHeader,
    extractedText,
    hasSelectableText,
    hasEmbeddedImageMarkers,
  };
};

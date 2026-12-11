#!/usr/bin/env node
/**
 * Generates valid, standards-compliant synthetic clinical PDF samples in ./sample-pdfs (gitignored)
 * for manual end-to-end testing of ClinicWorks upload, clinical rules, and retry flows.
 * Contains ONLY synthetic fictional test values — zero real patient data.
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const outputDir = path.resolve(process.cwd(), 'sample-pdfs');

const formatIsoOffsetDays = (daysAgo) => {
  const date = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
};

const assembleValidPdf = (objects) => {
  const header = '%PDF-1.4\n';
  const chunks = [header];
  const offsets = [0];
  let currentOffset = Buffer.byteLength(header, 'latin1');

  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(currentOffset);
    const body = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    chunks.push(body);
    currentOffset += Buffer.byteLength(body, 'latin1');
  }

  const xrefOffset = currentOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(xref, trailer);

  return Buffer.from(chunks.join(''), 'latin1');
};

const buildSelectablePdf = (lines) => {
  const escaped = lines
    .map((line) => `(${line.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')}) Tj`)
    .join('\nT*\n');

  const contentStream = `BT\n/F1 12 Tf\n72 720 Td\n18 TL\n${escaped}\nET\n`;
  const streamLength = Buffer.byteLength(contentStream, 'latin1');

  return assembleValidPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${streamLength} >>\nstream\n${contentStream}endstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]);
};

const buildScannedImageOnlyPdf = () => {
  // 1x1 light gray RGB image XObject drawn onto the page (no selectable text)
  const drawStream = 'q\n400 0 0 400 106 200 cm\n/Im0 Do\nQ\n';
  const drawLen = Buffer.byteLength(drawStream, 'latin1');
  const pixelData = '\xE5\xE7\xEB';

  return assembleValidPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${drawLen} >>\nstream\n${drawStream}endstream`,
    `<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length 3 >>\nstream\n${pixelData}\nendstream`,
  ]);
};

const main = async () => {
  await fs.mkdir(outputDir, { recursive: true });

  const today = formatIsoOffsetDays(0);
  const daysAgo7 = formatIsoOffsetDays(7);
  const daysAgo20 = formatIsoOffsetDays(20);
  const daysAgo60 = formatIsoOffsetDays(60);

  const samples = [
    {
      filename: 'synthetic-adult-complete.pdf',
      buffer: buildSelectablePdf([
        'ClinicWorks Synthetic Clinical Visit Note',
        'Patient Age: 54',
        `Goal BP: 120/80 mmHg ${today}`,
        `Previous BP: 150/94 mmHg ${daysAgo60}`,
        `BP: 134/86 mmHg ${daysAgo20}`,
        `BP: 128/80 mmHg ${today}`,
        'Reference HbA1c < 5.7%',
        `HbA1c: 6.4% ${today}`,
        `HbA1c: 5.8% ${daysAgo7}`,
      ]),
    },
    {
      filename: 'synthetic-pediatric-under18.pdf',
      buffer: buildSelectablePdf([
        'ClinicWorks Synthetic Pediatric Checkup',
        'Patient Age: 15',
        `BP: 112/70 mmHg ${today}`,
        `HbA1c: 5.4% ${today}`,
      ]),
    },
    {
      filename: 'synthetic-scanned-report.pdf',
      buffer: buildScannedImageOnlyPdf(),
    },
    {
      filename: 'synthetic-bp-only.pdf',
      buffer: buildSelectablePdf([
        'ClinicWorks Synthetic Blood Pressure Visit Note',
        'Patient Age: 48',
        `Goal BP: 120/80 mmHg ${today}`,
        `Blood Pressure: 138/88 mmHg ${today}`,
      ]),
    },
    {
      filename: 'synthetic-hba1c-only.pdf',
      buffer: buildSelectablePdf([
        'ClinicWorks Synthetic Lab Report - Hemoglobin A1c',
        'Patient Age: 52',
        'Reference range: < 5.7%',
        `Hemoglobin A1c: 7.4% ${today}`,
      ]),
    },
    {
      filename: 'synthetic-retry-recover-case.pdf',
      buffer: buildSelectablePdf([
        'ClinicWorks Synthetic Retry Recovery Case',
        'Patient Age: 62',
        `BP: 138/84 mmHg ${today}`,
        `HbA1c: 6.7% ${today}`,
      ]),
    },
  ];

  for (const sample of samples) {
    const target = path.join(outputDir, sample.filename);
    await fs.writeFile(target, sample.buffer);
    console.log(`Generated ${target}`);
  }
};

main().catch((err) => {
  console.error('Failed to generate sample PDFs:', err);
  process.exit(1);
});

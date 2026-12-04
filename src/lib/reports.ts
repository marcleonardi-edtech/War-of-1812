import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  ClassDashboardData,
  EnrolledClassInfo,
  StudentDashboardRow,
  StudentProgressBundle,
  UserProfile,
} from '../types/academy';

// --- Lightweight Zero-Dependency OOXML (.xlsx) Builder for Google Sheets ---

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function colIndexToLetter(colIdx: number): string {
  let num = colIdx + 1;
  let letters = '';
  while (num > 0) {
    const rem = (num - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    num = Math.floor((num - 1) / 26);
  }
  return letters;
}

type CellValue = string | number | boolean | null | undefined;

interface SheetSpec {
  name: string;
  rows: CellValue[][];
}

function buildWorksheetXml(rows: CellValue[][]): string {
  const rowXml = rows
    .map((row, rIdx) => {
      const rowNum = rIdx + 1;
      const cellsXml = row
        .map((cell, cIdx) => {
          const ref = `${colIndexToLetter(cIdx)}${rowNum}`;
          if (cell === null || cell === undefined || cell === '') {
            return `<c r="${ref}" t="inlineStr"><is><t></t></is></c>`;
          }
          if (typeof cell === 'number' && Number.isFinite(cell)) {
            const styleAttr = rIdx === 0 ? ' s="1"' : '';
            return `<c r="${ref}"${styleAttr}><v>${cell}</v></c>`;
          }
          const styleAttr = rIdx === 0 ? ' s="1"' : '';
          return `<c r="${ref}"${styleAttr} t="inlineStr"><is><t>${escapeXml(String(cell))}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowNum}">${cellsXml}</row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rowXml}</sheetData>
</worksheet>`;
}

function createZipBlob(entries: Array<{ name: string; content: string }>): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localParts.map((u) => u.buffer as ArrayBuffer),
    ...centralParts.map((u) => u.buffer as ArrayBuffer),
    endRecord.buffer as ArrayBuffer,
  ];

  return new Blob(blobParts, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadXlsxWorkbook(filename: string, sheets: SheetSpec[]): void {
  const safeSheets = sheets.map((s, idx) => ({
    name: s.name.replace(/[:\\/?*\[\]]/g, '').slice(0, 31) || `Sheet${idx + 1}`,
    rows: s.rows,
  }));

  const contentTypesOverrides = safeSheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  const workbookSheets = safeSheets
    .map(
      (s, i) =>
        `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
    )
    .join('');

  const workbookRels = safeSheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('');

  const entries: Array<{ name: string; content: string }> = [
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${contentTypesOverrides}
</Types>`,
    },
    {
      name: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${workbookSheets}</sheets>
</workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${workbookRels}
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
    },
    {
      name: 'xl/styles.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="2">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
  </fills>
  <borders count="1">
    <border><left/><right/><top/><bottom/><diagonal/></border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
  </cellXfs>
</styleSheet>`,
    },
  ];

  safeSheets.forEach((sheet, idx) => {
    entries.push({
      name: `xl/worksheets/sheet${idx + 1}.xml`,
      content: buildWorksheetXml(sheet.rows),
    });
  });

  const blob = createZipBlob(entries);
  triggerBlobDownload(blob, filename);
}

function escapeCsvCell(value: CellValue): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (safe.includes('"') || safe.includes(',') || safe.includes('\n')) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

function downloadCsv(filename: string, rows: CellValue[][]): void {
  const csvContent =
    '\uFEFF' + rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, filename);
}

export async function copyRowsForGoogleSheets(rows: CellValue[][]): Promise<void> {
  const tsv = rows
    .map((row) =>
      row
        .map((cell) => {
          const raw = cell === null || cell === undefined ? '' : String(cell);
          const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
          return safe.replaceAll('\t', ' ').replaceAll('\n', ' ');
        })
        .join('\t')
    )
    .join('\n');
  await navigator.clipboard.writeText(tsv);
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-CA', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function sanitizeFileSlug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'report'
  );
}

function getMetrics(progress: StudentProgressBundle) {
  const completedCount =
    (progress.m1.completed ? 1 : 0) +
    (progress.m2.completed ? 1 : 0) +
    (progress.m3.completed ? 1 : 0);
  const stars = progress.m1.stars + progress.m2.stars + progress.m3.stars;
  const attemptScore =
    progress.m1.insights.attemptScore +
    progress.m2.insights.attemptScore +
    progress.m3.insights.attemptScore;
  const maxAttemptScore =
    progress.m1.insights.maxAttemptScore +
    progress.m2.insights.maxAttemptScore +
    progress.m3.insights.maxAttemptScore;
  const attemptPct =
    maxAttemptScore > 0 ? Math.round((attemptScore / maxAttemptScore) * 100) : 0;
  const completionPct = Math.round((completedCount / 3) * 100);
  const certUnlocked =
    progress.m1.completed &&
    progress.m2.completed &&
    progress.m3.completed &&
    progress.m1.pct >= 50 &&
    progress.m2.pct >= 50 &&
    progress.m3.pct >= 50;
  return {
    completedCount,
    stars,
    attemptScore,
    maxAttemptScore,
    attemptPct,
    completionPct,
    certUnlocked,
  };
}

// --- Student Progress Reports ---

export function buildStudentSheetRows(
  user: UserProfile,
  enrolledClasses: EnrolledClassInfo[],
  progress: StudentProgressBundle
): CellValue[][] {
  const classSummary =
    enrolledClasses.length > 0
      ? enrolledClasses.map((c) => `${c.className} (${c.joinCode})`).join('; ')
      : 'Not enrolled in a class';

  const header: CellValue[] = [
    'Student Name',
    'School Login',
    'Connected Class',
    'Module',
    'Status',
    'Items Matched',
    'Out Of',
    'Attempt Score (Pts)',
    'Max Attempt Pts',
    'Attempt Score (%)',
    'Stars (of 3)',
    '1st Attempt Pts (x3)',
    '2nd Attempt Pts (x2)',
    '3rd Attempt Pts (x1)',
    '>3 Attempts Count (0 pts)',
    'Total Checks',
    'Last Updated',
  ];

  const rows: CellValue[][] = [
    header,
    [
      user.fullName,
      user.email,
      classSummary,
      '01 · Main Personalities & Alliances',
      progress.m1.completed ? 'Completed' : 'In Progress / Not Started',
      progress.m1.score,
      progress.m1.total,
      progress.m1.insights.attemptScore,
      progress.m1.insights.maxAttemptScore,
      progress.m1.insights.attemptPct,
      progress.m1.stars,
      progress.m1.insights.firstAttemptScore,
      progress.m1.insights.secondAttemptScore,
      progress.m1.insights.thirdAttemptScore,
      progress.m1.insights.overThreeTryCorrect,
      progress.m1.insights.checkCount,
      formatDate(progress.m1.updatedAt),
    ],
    [
      user.fullName,
      user.email,
      classSummary,
      '02 · Maps & Battle Theaters',
      progress.m2.completed ? 'Completed' : 'In Progress / Not Started',
      progress.m2.score,
      progress.m2.total,
      progress.m2.insights.attemptScore,
      progress.m2.insights.maxAttemptScore,
      progress.m2.insights.attemptPct,
      progress.m2.stars,
      progress.m2.insights.firstAttemptScore,
      progress.m2.insights.secondAttemptScore,
      progress.m2.insights.thirdAttemptScore,
      progress.m2.insights.overThreeTryCorrect,
      progress.m2.insights.checkCount,
      formatDate(progress.m2.updatedAt),
    ],
    [
      user.fullName,
      user.email,
      classSummary,
      '03 · Timeline Sequencing (1812–1815)',
      progress.m3.completed ? 'Completed' : 'In Progress / Not Started',
      progress.m3.score,
      progress.m3.total,
      progress.m3.insights.attemptScore,
      progress.m3.insights.maxAttemptScore,
      progress.m3.insights.attemptPct,
      progress.m3.stars,
      progress.m3.insights.firstAttemptScore,
      progress.m3.insights.secondAttemptScore,
      progress.m3.insights.thirdAttemptScore,
      progress.m3.insights.overThreeTryCorrect,
      progress.m3.insights.checkCount,
      formatDate(progress.m3.updatedAt),
    ],
  ];

  return rows;
}

export function downloadStudentGoogleSheetsXlsx(
  user: UserProfile,
  enrolledClasses: EnrolledClassInfo[],
  progress: StudentProgressBundle
): void {
  const m = getMetrics(progress);
  const summaryRows: CellValue[][] = [
    ['War of 1812 Learning Portal — Student Progress Summary', 'Value'],
    ['Student Full Name', user.fullName],
    ['School Login', user.email],
    [
      'Connected Classes',
      enrolledClasses.length > 0
        ? enrolledClasses
            .map((c) => `${c.className} (${c.joinCode} · ${c.teacherName})`)
            .join('; ')
        : 'None',
    ],
    ['Scoring Rubric', '1st Attempt = 3 pts, 2nd = 2 pts, 3rd = 1 pt, >3 = 0 pts'],
    ['Modules Completed', `${m.completedCount} / 3 (${m.completionPct}%)`],
    ['Total Attempt Score', `${m.attemptScore} / ${m.maxAttemptScore} pts (${m.attemptPct}%)`],
    ['Stars Earned', `${m.stars} / 9`],
    ['Certificate Unlocked', m.certUnlocked ? 'Yes' : 'No'],
    ['Report Generated', new Date().toISOString().slice(0, 10)],
  ];

  const moduleRows = buildStudentSheetRows(user, enrolledClasses, progress);
  downloadXlsxWorkbook(
    `war-of-1812-progress-${sanitizeFileSlug(user.fullName)}.xlsx`,
    [
      { name: 'Module Progress', rows: moduleRows },
      { name: 'Student Summary', rows: summaryRows },
    ]
  );
}

export function downloadStudentCsv(
  user: UserProfile,
  enrolledClasses: EnrolledClassInfo[],
  progress: StudentProgressBundle
): void {
  const rows = buildStudentSheetRows(user, enrolledClasses, progress);
  downloadCsv(`war-of-1812-progress-${sanitizeFileSlug(user.fullName)}.csv`, rows);
}

export function downloadStudentPdf(
  user: UserProfile,
  enrolledClasses: EnrolledClassInfo[],
  progress: StudentProgressBundle
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
  const m = getMetrics(progress);

  doc.setFont('times', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(23, 24, 26);
  doc.text('War of 1812 Learning Portal — Student Progress Report', 40, 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(86, 88, 92);
  doc.text(`Ontario Grade 7 History (Strand B: Canada, 1800–1850)`, 40, 66);
  doc.text(`Student: ${user.fullName} (${user.email})`, 40, 84);
  doc.text(
    `Connected Class: ${
      enrolledClasses.length > 0
        ? enrolledClasses
            .map((c) => `${c.className} [${c.joinCode}] — ${c.teacherName}`)
            .join(', ')
        : 'Not yet connected to a teacher class'
    }`,
    40,
    99
  );
  doc.text(
    `Generated: ${new Date().toLocaleDateString('en-CA')}   |   Completion: ${m.completedCount}/3 (${m.completionPct}%)   |   Attempt Score: ${m.attemptScore}/${m.maxAttemptScore} pts (${m.attemptPct}%)   |   Stars: ${m.stars}/9   |   Certificate: ${m.certUnlocked ? 'Unlocked' : 'In Progress'}`,
    40,
    114
  );

  autoTable(doc, {
    startY: 134,
    head: [
      [
        'Module',
        'Status',
        'Items',
        'Attempt Score',
        'Stars',
        '1st (x3)',
        '2nd (x2)',
        '3rd (x1)',
        '>3 (0 pt)',
        'Checks',
      ],
    ],
    body: [
      [
        '01 · Main Personalities & Alliances',
        progress.m1.completed ? 'Completed' : 'Pending',
        `${progress.m1.score} / 10`,
        `${progress.m1.insights.attemptScore}/30 (${progress.m1.insights.attemptPct}%)`,
        `${progress.m1.stars} / 3`,
        `${progress.m1.insights.firstAttemptScore} pts (${progress.m1.insights.firstTryCorrect})`,
        `${progress.m1.insights.secondAttemptScore} pts (${progress.m1.insights.secondTryCorrect})`,
        `${progress.m1.insights.thirdAttemptScore} pts (${progress.m1.insights.thirdTryCorrect})`,
        `0 pts (${progress.m1.insights.overThreeTryCorrect})`,
        String(progress.m1.insights.checkCount),
      ],
      [
        '02 · Maps & Battle Theaters',
        progress.m2.completed ? 'Completed' : 'Pending',
        `${progress.m2.score} / 6`,
        `${progress.m2.insights.attemptScore}/18 (${progress.m2.insights.attemptPct}%)`,
        `${progress.m2.stars} / 3`,
        `${progress.m2.insights.firstAttemptScore} pts (${progress.m2.insights.firstTryCorrect})`,
        `${progress.m2.insights.secondAttemptScore} pts (${progress.m2.insights.secondTryCorrect})`,
        `${progress.m2.insights.thirdAttemptScore} pts (${progress.m2.insights.thirdTryCorrect})`,
        `0 pts (${progress.m2.insights.overThreeTryCorrect})`,
        String(progress.m2.insights.checkCount),
      ],
      [
        '03 · Timeline Sequencing (1812–1815)',
        progress.m3.completed ? 'Completed' : 'Pending',
        `${progress.m3.score} / 7`,
        `${progress.m3.insights.attemptScore}/21 (${progress.m3.insights.attemptPct}%)`,
        `${progress.m3.stars} / 3`,
        `${progress.m3.insights.firstAttemptScore} pts (${progress.m3.insights.firstTryCorrect})`,
        `${progress.m3.insights.secondAttemptScore} pts (${progress.m3.insights.secondTryCorrect})`,
        `${progress.m3.insights.thirdAttemptScore} pts (${progress.m3.insights.thirdTryCorrect})`,
        `0 pts (${progress.m3.insights.overThreeTryCorrect})`,
        String(progress.m3.insights.checkCount),
      ],
    ],
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [31, 78, 95], textColor: 255 },
    alternateRowStyles: { fillColor: [250, 249, 245] },
  });

  doc.save(`war-of-1812-progress-${sanitizeFileSlug(user.fullName)}.pdf`);
}

// --- Teacher Class Progress Reports ---

export function buildClassRosterRows(data: ClassDashboardData): CellValue[][] {
  const header: CellValue[] = [
    'Class Name',
    'Join Code',
    'Student Name',
    'School Login',
    'Completion (%)',
    '01 Personalities Pts (of 30)',
    '02 Maps Pts (of 18)',
    '03 Timeline Pts (of 21)',
    'Total Attempt Score (of 69)',
    'Attempt Score (%)',
    'Stars (of 9)',
    '1st Attempt Pts (x3)',
    '2nd Attempt Pts (x2)',
    '3rd Attempt Pts (x1)',
    '>3 Attempts Count (0 pts)',
    'Total Module Checks',
    'Certificate Unlocked',
    'Last Active',
  ];

  const rows: CellValue[][] = [header];
  for (const stu of data.students) {
    const p1Pts =
      stu.progress.m1.insights.firstAttemptScore +
      stu.progress.m2.insights.firstAttemptScore +
      stu.progress.m3.insights.firstAttemptScore;
    const p2Pts =
      stu.progress.m1.insights.secondAttemptScore +
      stu.progress.m2.insights.secondAttemptScore +
      stu.progress.m3.insights.secondAttemptScore;
    const p3Pts =
      stu.progress.m1.insights.thirdAttemptScore +
      stu.progress.m2.insights.thirdAttemptScore +
      stu.progress.m3.insights.thirdAttemptScore;
    const over3Count =
      stu.progress.m1.insights.overThreeTryCorrect +
      stu.progress.m2.insights.overThreeTryCorrect +
      stu.progress.m3.insights.overThreeTryCorrect;
    const checks =
      stu.progress.m1.insights.checkCount +
      stu.progress.m2.insights.checkCount +
      stu.progress.m3.insights.checkCount;

    rows.push([
      data.classInfo.className,
      data.classInfo.joinCode,
      stu.fullName,
      stu.email,
      stu.completionPct,
      stu.progress.m1.insights.attemptScore,
      stu.progress.m2.insights.attemptScore,
      stu.progress.m3.insights.attemptScore,
      stu.attemptScore,
      stu.avgPct,
      stu.stars,
      p1Pts,
      p2Pts,
      p3Pts,
      over3Count,
      checks,
      stu.certUnlocked ? 'Yes' : 'No',
      formatDate(stu.lastActiveAt),
    ]);
  }
  return rows;
}

export function downloadTeacherGoogleSheetsXlsx(data: ClassDashboardData): void {
  const rosterRows = buildClassRosterRows(data);

  const summaryRows: CellValue[][] = [
    ['War of 1812 Class Summary', 'Value'],
    ['Class Name', data.classInfo.className],
    ['Subject', data.classInfo.subject],
    ['Class Join Code', data.classInfo.joinCode],
    ['Instructor', `${data.classInfo.teacherName} (${data.classInfo.teacherEmail})`],
    ['Scoring Rubric', '1st Attempt = 3 pts, 2nd = 2 pts, 3rd = 1 pt, >3 = 0 pts (Max 69 pts)'],
    ['Enrolled Students', data.students.length],
    ['Report Generated', new Date().toISOString().slice(0, 10)],
  ];

  downloadXlsxWorkbook(
    `war-of-1812-class-${sanitizeFileSlug(data.classInfo.className)}-${data.classInfo.joinCode}.xlsx`,
    [
      { name: 'Class Roster', rows: rosterRows },
      { name: 'Class Info', rows: summaryRows },
    ]
  );
}

export function downloadTeacherCsv(data: ClassDashboardData): void {
  const rows = buildClassRosterRows(data);
  downloadCsv(
    `war-of-1812-class-${sanitizeFileSlug(data.classInfo.className)}-${data.classInfo.joinCode}.csv`,
    rows
  );
}

export function downloadTeacherPdf(data: ClassDashboardData): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter' });
  const totalStudents = data.students.length;
  const avgMastery =
    totalStudents > 0
      ? Math.round(data.students.reduce((s, st) => s + st.avgPct, 0) / totalStudents)
      : 0;
  const fullCompletion =
    totalStudents > 0
      ? Math.round(
          (data.students.filter((st) => st.completedCount === 3).length / totalStudents) *
            100
        )
      : 0;

  doc.setFont('times', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(23, 24, 26);
  doc.text('War of 1812 Learning Portal — Instructor Class Report', 40, 44);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(86, 88, 92);
  doc.text(
    `Class: ${data.classInfo.className} (${data.classInfo.subject})   |   Join Code: ${data.classInfo.joinCode}   |   Instructor: ${data.classInfo.teacherName}`,
    40,
    64
  );
  doc.text(
    `Generated: ${new Date().toLocaleDateString('en-CA')}   |   Enrolled Students: ${totalStudents}   |   Class Avg Attempt Score: ${avgMastery}%   |   Full Completion: ${fullCompletion}%`,
    40,
    79
  );

  autoTable(doc, {
    startY: 98,
    head: [
      [
        'Student Name',
        'School Login',
        'Done',
        '01 Pers.',
        '02 Maps',
        '03 Time',
        'Total Pts',
        '1st / 2nd / 3rd / >3',
        'Checks',
        'Cert.',
      ],
    ],
    body: data.students.map((stu: StudentDashboardRow) => {
      const p1 =
        stu.progress.m1.insights.firstAttemptScore +
        stu.progress.m2.insights.firstAttemptScore +
        stu.progress.m3.insights.firstAttemptScore;
      const p2 =
        stu.progress.m1.insights.secondAttemptScore +
        stu.progress.m2.insights.secondAttemptScore +
        stu.progress.m3.insights.secondAttemptScore;
      const p3 =
        stu.progress.m1.insights.thirdAttemptScore +
        stu.progress.m2.insights.thirdAttemptScore +
        stu.progress.m3.insights.thirdAttemptScore;
      const over3 =
        stu.progress.m1.insights.overThreeTryCorrect +
        stu.progress.m2.insights.overThreeTryCorrect +
        stu.progress.m3.insights.overThreeTryCorrect;
      const checks =
        stu.progress.m1.insights.checkCount +
        stu.progress.m2.insights.checkCount +
        stu.progress.m3.insights.checkCount;
      return [
        stu.fullName,
        stu.email,
        `${stu.completionPct}% (${stu.completedCount}/3)`,
        stu.progress.m1.checked
          ? `${stu.progress.m1.insights.attemptScore}/30`
          : '—',
        stu.progress.m2.checked
          ? `${stu.progress.m2.insights.attemptScore}/18`
          : '—',
        stu.progress.m3.checked
          ? `${stu.progress.m3.insights.attemptScore}/21`
          : '—',
        `${stu.attemptScore}/69 (${stu.avgPct}%)`,
        `${p1}p / ${p2}p / ${p3}p / ${over3}`,
        String(checks),
        stu.certUnlocked ? 'Unlocked' : 'In Progress',
      ];
    }),
    styles: { fontSize: 8, cellPadding: 4.5 },
    headStyles: { fillColor: [23, 24, 26], textColor: 255 },
    alternateRowStyles: { fillColor: [250, 249, 245] },
  });

  doc.save(
    `war-of-1812-class-${sanitizeFileSlug(data.classInfo.className)}-${data.classInfo.joinCode}.pdf`
  );
}

import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type {
  AppSettings,
  BabyProfile,
  BabyRecord,
  DailyNote,
  DiaperRecord,
  ExportBackupPayload,
  FeedingRecord,
  GrowthRecord,
  SleepRecord,
} from '../types/baby';
import { calcBabyAge } from '../utils/age';
import { computeDaySummary, sideLabel } from '../utils/stats';
import { formatDurationMin, formatTimeHHMM, fromDateKey } from '../utils/time';

export interface ExportRangeFilter {
  startDateKey: string;
  endDateKey: string;
}

export interface DayReportGroup {
  dateKey: string;
  ageDisplay: string;
  records: BabyRecord[];
  feeding: FeedingRecord[];
  diaper: DiaperRecord[];
  sleep: SleepRecord[];
  supplements: string[];
  care: string[];
  growth: GrowthRecord[];
  solids: Extract<BabyRecord, { type: 'solid' }>[];
  dailyNote?: string;
  summary: ReturnType<typeof computeDaySummary>;
}

export interface StructuredReport {
  babyName: string;
  birthDate: string;
  currentAgeText: string;
  rangeLabel: string;
  generatedAt: string;
  totalDaysCount: number;
  totals: {
    feedingCount: number;
    totalMilkMl: number;
    breastDirectMinutes: number;
    peeCount: number;
    poopCount: number;
    totalSleepMinutes: number;
    avgSleepMinutesPerDay: number;
    latestWeightKg?: number;
    latestHeightCm?: number;
    latestTempC?: number;
  };
  days: DayReportGroup[];
}

export function formatRecordTypeLabel(r: BabyRecord): string {
  switch (r.type) {
    case 'feeding':
      if (r.subType === 'breast_direct') return '母乳亲喂';
      if (r.subType === 'breast_bottle') return '瓶喂母乳';
      if (r.subType === 'formula') return '配方奶';
      if (r.subType === 'water') return '喂水';
      return '吸奶';
    case 'diaper':
      return '换尿布';
    case 'sleep':
      return '睡眠';
    case 'supplement':
      return '营养补剂';
    case 'growth':
      return '成长测量';
    case 'care':
      return '日常护理';
    case 'solid':
      return '辅食';
  }
}

export function formatRecordDetail(r: BabyRecord): string {
  switch (r.type) {
    case 'feeding': {
      const parts: string[] = [];
      if (r.subType === 'breast_direct') {
        if (r.segments && r.segments.length > 0) {
          if (r.segments.length === 1) {
            const seg = r.segments[0];
            parts.push(
              `${sideLabel(seg.side)} ${formatTimeHHMM(seg.startTime)}–${formatTimeHHMM(seg.endTime)} · ${seg.durationMin}分钟`,
            );
          } else {
            const segTexts = r.segments.map(
              (seg) =>
                `${sideLabel(seg.side)} ${formatTimeHHMM(seg.startTime)}–${formatTimeHHMM(seg.endTime)}(${seg.durationMin}分)`,
            );
            const totalMin =
              r.durationMin || r.segments.reduce((sum, seg) => sum + seg.durationMin, 0);
            parts.push(`${segTexts.join(' → ')} · 共${totalMin}分钟`);
          }
        } else if (r.startTime && r.endTime) {
          if (r.side) parts.push(sideLabel(r.side));
          parts.push(`${formatTimeHHMM(r.startTime)}–${formatTimeHHMM(r.endTime)}`);
          if (r.durationMin) parts.push(`${r.durationMin}分钟`);
        } else {
          if (r.side) parts.push(sideLabel(r.side));
          if (r.durationMin) parts.push(`${r.durationMin}分钟`);
        }
      } else {
        if (r.amountMl) parts.push(`${r.amountMl} ml`);
        if (r.subType === 'pumping' && r.side) parts.push(sideLabel(r.side));
      }
      if (r.tags && r.tags.length > 0) parts.push(r.tags.join('、'));
      if (r.note) parts.push(`备注:${r.note}`);
      return parts.join(' · ') || '已记录';
    }
    case 'diaper': {
      const kind = r.diaperType === 'pee' ? '小便' : r.diaperType === 'poop' ? '大便' : '大小便都有';
      const details: string[] = [kind];
      if (r.poopColor) details.push(`颜色:${r.poopColor}`);
      if (r.poopTexture) details.push(`性状:${r.poopTexture}`);
      if (r.poopAmount) details.push(`量:${r.poopAmount}`);
      if (r.rashCare) details.push('已涂护臀膏');
      if (r.note) details.push(`备注:${r.note}`);
      return details.join(' · ');
    }
    case 'sleep': {
      const span = `${formatTimeHHMM(r.startTime)}–${formatTimeHHMM(r.endTime)}`;
      return `${span}（${formatDurationMin(r.durationMin)}）${r.note ? ` · ${r.note}` : ''}`;
    }
    case 'supplement':
      return `${r.name}${r.dosage ? ` (${r.dosage})` : ''}${r.note ? ` · ${r.note}` : ''}`;
    case 'growth': {
      const items: string[] = [];
      if (r.weightKg !== undefined) items.push(`体重 ${r.weightKg}kg`);
      if (r.heightCm !== undefined) items.push(`身长 ${r.heightCm}cm`);
      if (r.headCm !== undefined) items.push(`头围 ${r.headCm}cm`);
      if (r.tempC !== undefined) items.push(`体温 ${r.tempC}℃`);
      if (r.note) items.push(r.note);
      return items.join(' · ') || '测量记录';
    }
    case 'care':
      return `${r.items.join('、')}${r.note ? ` · ${r.note}` : ''}`;
    case 'solid':
      return `${r.foodName}${r.amount ? ` (${r.amount})` : ''}${r.reaction ? ` · 反应:${r.reaction}` : ''}${r.note ? ` · ${r.note}` : ''}`;
  }
}

export function buildStructuredReport(
  profile: BabyProfile,
  records: BabyRecord[],
  dailyNotes: DailyNote[],
  range: ExportRangeFilter,
): StructuredReport {
  const filtered = records
    .filter((r) => r.dateKey >= range.startDateKey && r.dateKey <= range.endDateKey)
    .sort((a, b) => a.timestamp - b.timestamp);

  const noteMap = new Map<string, string>();
  for (const n of dailyNotes) {
    if (n.dateKey >= range.startDateKey && n.dateKey <= range.endDateKey && n.content.trim()) {
      noteMap.set(n.dateKey, n.content.trim());
    }
  }

  const dayKeySet = new Set<string>();
  for (const r of filtered) dayKeySet.add(r.dateKey);
  for (const dk of noteMap.keys()) dayKeySet.add(dk);

  const sortedDateKeys = Array.from(dayKeySet).sort((a, b) => b.localeCompare(a));

  let totalFeedingCount = 0;
  let totalMilkMl = 0;
  let totalBreastMin = 0;
  let totalPee = 0;
  let totalPoop = 0;
  let totalSleepMin = 0;
  let latestWeightKg: number | undefined;
  let latestHeightCm: number | undefined;
  let latestTempC: number | undefined;

  const days: DayReportGroup[] = sortedDateKeys.map((dateKey) => {
    const dayRecords = filtered.filter((r) => r.dateKey === dateKey);
    const summary = computeDaySummary(dayRecords);
    const age = calcBabyAge(profile.birthDate, fromDateKey(dateKey));

    totalFeedingCount += summary.feedingCount;
    totalMilkMl += summary.totalMilkMl;
    totalBreastMin += summary.breastDirectMinutes;
    totalPee += summary.peeCount;
    totalPoop += summary.poopCount;
    totalSleepMin += summary.sleepMinutes;

    const growth = dayRecords.filter((r): r is GrowthRecord => r.type === 'growth');
    for (const g of growth) {
      if (g.weightKg !== undefined) latestWeightKg = g.weightKg;
      if (g.heightCm !== undefined) latestHeightCm = g.heightCm;
      if (g.tempC !== undefined) latestTempC = g.tempC;
    }

    return {
      dateKey,
      ageDisplay: age.displayText,
      records: dayRecords,
      feeding: dayRecords.filter((r): r is FeedingRecord => r.type === 'feeding'),
      diaper: dayRecords.filter((r): r is DiaperRecord => r.type === 'diaper'),
      sleep: dayRecords.filter((r): r is SleepRecord => r.type === 'sleep'),
      supplements: summary.takenSupplements,
      care: summary.careItems,
      growth,
      solids: dayRecords.filter((r): r is Extract<BabyRecord, { type: 'solid' }> => r.type === 'solid'),
      dailyNote: noteMap.get(dateKey),
      summary,
    };
  });

  // Ensure latest growth across ascending chronological order
  for (const r of filtered) {
    if (r.type === 'growth') {
      if (r.weightKg !== undefined) latestWeightKg = r.weightKg;
      if (r.heightCm !== undefined) latestHeightCm = r.heightCm;
      if (r.tempC !== undefined) latestTempC = r.tempC;
    }
  }

  const currentAge = calcBabyAge(profile.birthDate, new Date());
  const rangeLabel =
    range.startDateKey === range.endDateKey
      ? range.startDateKey
      : `${range.startDateKey} 至 ${range.endDateKey}`;

  return {
    babyName: profile.name,
    birthDate: profile.birthDate,
    currentAgeText: `${currentAge.displayText}（${currentAge.dayCountText}）`,
    rangeLabel,
    generatedAt: new Date().toLocaleString('zh-CN'),
    totalDaysCount: days.length,
    totals: {
      feedingCount: totalFeedingCount,
      totalMilkMl,
      breastDirectMinutes: totalBreastMin,
      peeCount: totalPee,
      poopCount: totalPoop,
      totalSleepMinutes: totalSleepMin,
      avgSleepMinutesPerDay: days.length > 0 ? Math.round(totalSleepMin / days.length) : 0,
      latestWeightKg,
      latestHeightCm,
      latestTempC,
    },
    days,
  };
}

function makeDocxCell(text: string, bold = false, shaded = false): TableCell {
  return new TableCell({
    shading: shaded ? { fill: 'F5F2EB' } : undefined,
    margins: { top: 80, bottom: 80, left: 110, right: 110 },
    children: [
      new Paragraph({
        children: [
          new TextRun({
            text,
            bold,
            size: 20,
            font: 'PingFang SC',
          }),
        ],
      }),
    ],
  });
}

function makeBorderlessTableBorders() {
  const border = { style: BorderStyle.SINGLE, size: 4, color: 'DDD6CC' };
  return {
    top: border,
    bottom: border,
    left: border,
    right: border,
    insideHorizontal: border,
    insideVertical: border,
  };
}

export async function generateWordDocxBlob(report: StructuredReport): Promise<Blob> {
  const children: (Paragraph | Table)[] = [];

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: `${report.babyName} · 科学育婴成长记录报告`,
          bold: true,
          size: 36,
          font: 'PingFang SC',
          color: 'C85A3F',
        }),
      ],
    }),
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 240 },
      children: [
        new TextRun({
          text: `出生日期：${report.birthDate}  |  当前月龄：${report.currentAgeText}  |  统计区间：${report.rangeLabel}`,
          size: 20,
          font: 'PingFang SC',
          color: '666666',
        }),
      ],
    }),
  );

  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 120, after: 100 },
      children: [new TextRun({ text: '一、阶段汇总统计', bold: true, size: 26, font: 'PingFang SC' })],
    }),
  );

  const summaryRows = [
    ['有效记录天数', `${report.totalDaysCount} 天`, '总喂养次数', `${report.totals.feedingCount} 次`],
    [
      '瓶喂/配方奶总量',
      `${report.totals.totalMilkMl} ml`,
      '母乳亲喂累计',
      `${report.totals.breastDirectMinutes} 分钟`,
    ],
    [
      '换尿布（小便 / 大便）',
      `小便 ${report.totals.peeCount} 次 / 大便 ${report.totals.poopCount} 次`,
      '日均睡眠时长',
      formatDurationMin(report.totals.avgSleepMinutesPerDay),
    ],
  ];

  if (
    report.totals.latestWeightKg !== undefined ||
    report.totals.latestHeightCm !== undefined ||
    report.totals.latestTempC !== undefined
  ) {
    summaryRows.push([
      '最近体重 / 身长',
      `${report.totals.latestWeightKg ?? '-'} kg / ${report.totals.latestHeightCm ?? '-'} cm`,
      '最近体温记录',
      report.totals.latestTempC !== undefined ? `${report.totals.latestTempC} ℃` : '-',
    ]);
  }

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: makeBorderlessTableBorders(),
      rows: summaryRows.map(
        (cols) =>
          new TableRow({
            children: [
              makeDocxCell(cols[0], true, true),
              makeDocxCell(cols[1]),
              makeDocxCell(cols[2], true, true),
              makeDocxCell(cols[3]),
            ],
          }),
      ),
    }),
  );

  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 280, after: 120 },
      children: [new TextRun({ text: '二、每日详细记录（育儿日志）', bold: true, size: 26, font: 'PingFang SC' })],
    }),
  );

  if (report.days.length === 0) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: '所选日期区间内暂无记录。', size: 22, font: 'PingFang SC' })],
      }),
    );
  }

  for (const day of report.days) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_3,
        spacing: { before: 240, after: 80 },
        children: [
          new TextRun({
            text: `${day.dateKey}（${day.ageDisplay}）`,
            bold: true,
            size: 24,
            font: 'PingFang SC',
            color: '333333',
          }),
        ],
      }),
    );

    children.push(
      new Paragraph({
        spacing: { after: 100 },
        children: [
          new TextRun({
            text: `当日小计：喂养 ${day.summary.feedingCount} 次（奶量 ${day.summary.totalMilkMl} ml${
              day.summary.breastDirectMinutes > 0 ? `，亲喂 ${day.summary.breastDirectMinutes} 分钟` : ''
            }） | 小便 ${day.summary.peeCount} 次 · 大便 ${day.summary.poopCount} 次 | 睡眠 ${formatDurationMin(
              day.summary.sleepMinutes,
            )}`,
            size: 19,
            font: 'PingFang SC',
            color: '57534E',
          }),
        ],
      }),
    );

    if (day.records.length > 0) {
      const headerRow = new TableRow({
        tableHeader: true,
        children: [
          makeDocxCell('时间', true, true),
          makeDocxCell('类型', true, true),
          makeDocxCell('记录详情', true, true),
        ],
      });

      const bodyRows = day.records.map(
        (rec) =>
          new TableRow({
            children: [
              makeDocxCell(formatTimeHHMM(rec.timestamp)),
              makeDocxCell(formatRecordTypeLabel(rec)),
              makeDocxCell(formatRecordDetail(rec)),
            ],
          }),
      );

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: makeBorderlessTableBorders(),
          rows: [headerRow, ...bodyRows],
        }),
      );
    }

    if (day.supplements.length > 0 || day.care.length > 0) {
      children.push(
        new Paragraph({
          spacing: { before: 80, after: 40 },
          children: [
            new TextRun({
              text: `补剂与护理：${[
                day.supplements.length > 0 ? `补剂(${day.supplements.join('、')})` : '',
                day.care.length > 0 ? `护理(${day.care.join('、')})` : '',
              ]
                .filter(Boolean)
                .join('；')}`,
              size: 19,
              font: 'PingFang SC',
            }),
          ],
        }),
      );
    }

    if (day.dailyNote) {
      children.push(
        new Paragraph({
          spacing: { before: 60, after: 80 },
          children: [
            new TextRun({ text: '喂养心得/备注：', bold: true, size: 19, font: 'PingFang SC' }),
            new TextRun({ text: day.dailyNote, size: 19, font: 'PingFang SC' }),
          ],
        }),
      );
    }
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { before: 280 },
      children: [
        new TextRun({
          text: `由「宝宝成长记」导出 · 生成时间：${report.generatedAt}`,
          size: 18,
          font: 'PingFang SC',
          color: '888888',
        }),
      ],
    }),
  );

  const doc = new Document({
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  const buf = await Packer.toArrayBuffer(doc);
  return new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

export function generateMarkdownReport(report: StructuredReport): string {
  const lines: string[] = [];
  lines.push(`# ${report.babyName} · 科学育婴成长记录报告`);
  lines.push('');
  lines.push(`- **出生日期**：${report.birthDate}`);
  lines.push(`- **当前月龄**：${report.currentAgeText}`);
  lines.push(`- **统计区间**：${report.rangeLabel}`);
  lines.push(`- **导出时间**：${report.generatedAt}`);
  lines.push('');
  lines.push('## 一、阶段汇总');
  lines.push('');
  lines.push(`| 指标 | 数值 |`);
  lines.push(`| :--- | :--- |`);
  lines.push(`| 有效记录天数 | ${report.totalDaysCount} 天 |`);
  lines.push(`| 喂养总次数 | ${report.totals.feedingCount} 次 |`);
  lines.push(`| 配方奶/瓶喂总奶量 | ${report.totals.totalMilkMl} ml |`);
  lines.push(`| 亲喂总时长 | ${report.totals.breastDirectMinutes} 分钟 |`);
  lines.push(`| 换尿布次数 | 小便 ${report.totals.peeCount} 次 / 大便 ${report.totals.poopCount} 次 |`);
  lines.push(`| 日均睡眠 | ${formatDurationMin(report.totals.avgSleepMinutesPerDay)} |`);
  if (report.totals.latestWeightKg !== undefined) {
    lines.push(`| 最近体重 | ${report.totals.latestWeightKg} kg |`);
  }
  if (report.totals.latestHeightCm !== undefined) {
    lines.push(`| 最近身长 | ${report.totals.latestHeightCm} cm |`);
  }
  if (report.totals.latestTempC !== undefined) {
    lines.push(`| 最近体温 | ${report.totals.latestTempC} ℃ |`);
  }
  lines.push('');
  lines.push('## 二、每日详细记录');
  lines.push('');

  if (report.days.length === 0) {
    lines.push('> 所选日期区间内暂无记录。');
  }

  for (const day of report.days) {
    lines.push(`### ${day.dateKey}（${day.ageDisplay}）`);
    lines.push(
      `> 当日小计：喂养 ${day.summary.feedingCount} 次（奶量 ${day.summary.totalMilkMl} ml，亲喂 ${day.summary.breastDirectMinutes} 分钟）｜ 小便 ${day.summary.peeCount} 次 / 大便 ${day.summary.poopCount} 次 ｜ 睡眠 ${formatDurationMin(day.summary.sleepMinutes)}`,
    );
    lines.push('');

    if (day.records.length > 0) {
      lines.push('| 时间 | 类型 | 详情 |');
      lines.push('| :--- | :--- | :--- |');
      for (const r of day.records) {
        lines.push(
          `| ${formatTimeHHMM(r.timestamp)} | ${formatRecordTypeLabel(r)} | ${formatRecordDetail(r).replace(/\|/g, '/')} |`,
        );
      }
      lines.push('');
    }

    if (day.dailyNote) {
      lines.push(`**喂养心得 / 备注**：${day.dailyNote}`);
      lines.push('');
    }
  }

  return lines.join('\n');
}

function escapeCsvCell(val: string): string {
  if (val.includes(',') || val.includes('"') || val.includes('\n') || val.includes('\r')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function generateCsvContent(
  profile: BabyProfile,
  records: BabyRecord[],
  range: ExportRangeFilter,
): string {
  const filtered = records
    .filter((r) => r.dateKey >= range.startDateKey && r.dateKey <= range.endDateKey)
    .sort((a, b) => a.timestamp - b.timestamp);

  const header = ['宝宝名字', '日期', '月龄', '时间', '记录类型', '记录详情', '备注'];
  const rows: string[] = [header.map(escapeCsvCell).join(',')];

  for (const r of filtered) {
    const age = calcBabyAge(profile.birthDate, fromDateKey(r.dateKey));
    const cols = [
      profile.name,
      r.dateKey,
      age.displayText,
      formatTimeHHMM(r.timestamp),
      formatRecordTypeLabel(r),
      formatRecordDetail(r),
      r.note || '',
    ];
    rows.push(cols.map(escapeCsvCell).join(','));
  }

  return `\uFEFF${rows.join('\r\n')}`;
}

export function parseBackupJson(rawText: string): ExportBackupPayload {
  const parsed = JSON.parse(rawText) as Partial<ExportBackupPayload>;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.records)) {
    throw new Error('无效的备份文件格式：缺少 records 数据');
  }
  return {
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    exportedAt: parsed.exportedAt || new Date().toISOString(),
    profile: parsed.profile ?? null,
    settings: parsed.settings as AppSettings,
    records: parsed.records,
    dailyNotes: Array.isArray(parsed.dailyNotes) ? parsed.dailyNotes : [],
  };
}

export function triggerDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerDownloadText(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  triggerDownloadBlob(blob, filename);
}

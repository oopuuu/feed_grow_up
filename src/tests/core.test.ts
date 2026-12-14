import { describe, expect, it, vi, beforeEach } from 'vitest';
import { calcBabyAge, mapMonthToGuideKey } from '../utils/age';
import { computeDaySummary, computeSleepDurationMinutes } from '../utils/stats';
import {
  buildStructuredReport,
  generateCsvContent,
  generateMarkdownReport,
  generateWordDocxBlob,
} from '../services/exportService';
import { DEFAULT_SETTINGS } from '../types/baby';
import type { BabyProfile, BabyRecord, CachedGuideEntry, StageGuide } from '../types/baby';

const memGuideCache = new Map<string, CachedGuideEntry>();

vi.mock('../db/database', () => ({
  getCachedGuide: vi.fn(async (key: string) => memGuideCache.get(key) ?? null),
  saveCachedGuide: vi.fn(async (entry: CachedGuideEntry) => {
    memGuideCache.set(entry.cacheKey, entry);
  }),
}));

import { fetchStageGuide } from '../services/guideService';

describe('calcBabyAge', () => {
  it('handles exact 1 month full-moon date and month-end boundary (10/31 -> 11/30)', () => {
    const exact1Month = calcBabyAge('2026-11-09', new Date(2026, 11, 9));
    expect(exact1Month.months).toBe(1);
    expect(exact1Month.days).toBe(0);
    expect(exact1Month.displayText).toBe('满 1 个月');
    expect(exact1Month.stageMonth).toBe(1);

    const monthEndBoundary = calcBabyAge('2026-10-31', new Date(2026, 10, 30));
    expect(monthEndBoundary.months).toBe(1);
    expect(monthEndBoundary.days).toBe(0);
    expect(monthEndBoundary.displayText).toBe('满 1 个月');
  });

  it('handles newborn under 1 month and 1 month + N days', () => {
    const newborn = calcBabyAge('2026-11-25', new Date(2026, 11, 9));
    expect(newborn.months).toBe(0);
    expect(newborn.days).toBe(14);
    expect(newborn.totalDays).toBe(15);
    expect(newborn.stageMonth).toBe(0);

    const oneMonthPlus = calcBabyAge('2026-11-01', new Date(2026, 11, 9));
    expect(oneMonthPlus.months).toBe(1);
    expect(oneMonthPlus.days).toBe(8);
    expect(oneMonthPlus.displayText).toBe('满 1 月零 8 天');
  });

  it('maps months 13-17 to 12 and >=18 to 18', () => {
    expect(mapMonthToGuideKey(0)).toBe(0);
    expect(mapMonthToGuideKey(6)).toBe(6);
    expect(mapMonthToGuideKey(14)).toBe(12);
    expect(mapMonthToGuideKey(20)).toBe(18);
  });
});

describe('stats & sleep duration', () => {
  it('computes across-midnight sleep duration accurately', () => {
    const start = new Date(2026, 11, 8, 23, 15).getTime();
    const end = new Date(2026, 11, 8, 2, 0).getTime(); // next morning 02:00 entered on same base date
    const mins = computeSleepDurationMinutes(start, end);
    expect(mins).toBe(165);
  });

  it('summarizes feeding, milk volume, diaper, sleep, and supplements', () => {
    const records: BabyRecord[] = [
      {
        id: '1',
        type: 'feeding',
        subType: 'formula',
        amountMl: 90,
        timestamp: 1000,
        dateKey: '2026-12-09',
      },
      {
        id: '2',
        type: 'feeding',
        subType: 'breast_bottle',
        amountMl: 60,
        timestamp: 2000,
        dateKey: '2026-12-09',
      },
      {
        id: '3',
        type: 'feeding',
        subType: 'breast_direct',
        side: 'left',
        durationMin: 18,
        timestamp: 3000,
        dateKey: '2026-12-09',
      },
      {
        id: '4',
        type: 'feeding',
        subType: 'water',
        amountMl: 20,
        timestamp: 3500,
        dateKey: '2026-12-09',
      },
      {
        id: '5',
        type: 'diaper',
        diaperType: 'both',
        poopColor: '金黄',
        timestamp: 4000,
        dateKey: '2026-12-09',
      },
      {
        id: '6',
        type: 'diaper',
        diaperType: 'pee',
        timestamp: 4500,
        dateKey: '2026-12-09',
      },
      {
        id: '7',
        type: 'sleep',
        startTime: 5000,
        endTime: 5000 + 95 * 60000,
        durationMin: 95,
        timestamp: 5000,
        dateKey: '2026-12-09',
      },
      {
        id: '8',
        type: 'supplement',
        name: '维生素D3',
        timestamp: 6000,
        dateKey: '2026-12-09',
      },
    ];

    const s = computeDaySummary(records);
    expect(s.totalMilkMl).toBe(150);
    expect(s.waterMl).toBe(20);
    expect(s.feedingCount).toBe(3);
    expect(s.breastDirectMinutes).toBe(18);
    expect(s.peeCount).toBe(2);
    expect(s.poopCount).toBe(1);
    expect(s.sleepMinutes).toBe(95);
    expect(s.takenSupplements).toEqual(['维生素D3']);
  });
});

describe('document export', () => {
  const profile: BabyProfile = {
    id: 'b1',
    name: '小糯米',
    birthDate: '2026-11-09',
    feedingMode: 'mixed',
    createdAt: 1000,
  };
  const records: BabyRecord[] = [
    {
      id: 'f1',
      type: 'feeding',
      subType: 'formula',
      amountMl: 100,
      timestamp: new Date(2026, 11, 9, 8, 30).getTime(),
      dateKey: '2026-12-09',
      tags: ['拍嗝顺畅'],
    },
    {
      id: 'd1',
      type: 'diaper',
      diaperType: 'poop',
      poopColor: '金黄',
      poopTexture: '糊状',
      timestamp: new Date(2026, 11, 9, 9, 15).getTime(),
      dateKey: '2026-12-09',
    },
  ];

  it('generates valid Word .docx blob with PK zip signature', async () => {
    const report = buildStructuredReport(
      profile,
      records,
      [{ dateKey: '2026-12-09', content: '满月状态很好', updatedAt: 1000 }],
      { startDateKey: '2026-12-09', endDateKey: '2026-12-09' },
    );
    const blob = await generateWordDocxBlob(report);
    expect(blob.size).toBeGreaterThan(1000);
    const buf = await new Promise<Uint8Array>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(blob);
    });
    expect(String.fromCharCode(buf[0], buf[1])).toBe('PK');
  });

  it('generates Markdown and UTF-8 BOM CSV reports', () => {
    const report = buildStructuredReport(profile, records, [], {
      startDateKey: '2026-12-09',
      endDateKey: '2026-12-09',
    });
    const md = generateMarkdownReport(report);
    expect(md).toContain('# 小糯米 · 科学育婴成长记录报告');
    expect(md).toContain('配方奶');
    expect(md).toContain('100 ml');

    const csv = generateCsvContent(profile, records, {
      startDateKey: '2026-12-09',
      endDateKey: '2026-12-09',
    });
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('小糯米');
    expect(csv).toContain('100 ml');
  });
});

describe('guideService dynamic network fetch', () => {
  const sampleGuide: StageGuide = {
    month: 1,
    stageLabel: '满月期',
    ageRange: '1–2 月龄',
    headline: '关注 42 天体检与预防肠胀气',
    updatedAt: '2026-12-09',
    recommendSolids: false,
    keyMetrics: {
      feedingRef: '按需喂养',
      sleepRef: '14-17小时',
      diaperRef: '6片以上湿尿布',
      supplementsRef: 'VD3 400IU',
    },
    precautions: [{ title: '仰卧睡眠', detail: '保持床面空白', level: 'important' }],
    parentingTips: [{ category: '防胀气', title: '排气操', steps: ['蹬自行车'] }],
    vaccines: ['乙肝第二针'],
    disclaimer: '仅供参考',
  };

  beforeEach(() => {
    memGuideCache.clear();
    vi.restoreAllMocks();
  });

  it('fetches from network HTTP API and caches locally, then falls back to cache when offline', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => sampleGuide,
    });
    vi.stubGlobal('fetch', fetchMock);

    const netRes = await fetchStageGuide(1, DEFAULT_SETTINGS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/guides/month-1.json');
    expect(netRes.source).toBe('network');
    expect(netRes.guide.stageLabel).toBe('满月期');

    // Simulate offline failure on second request -> should fallback to IndexedDB cache
    fetchMock.mockRejectedValueOnce(new Error('Network offline'));
    const cacheRes = await fetchStageGuide(1, DEFAULT_SETTINGS);
    expect(cacheRes.source).toBe('cache');
    expect(cacheRes.offlineNotice).toContain('网络不可用');
    expect(cacheRes.guide.headline).toBe(sampleGuide.headline);
  });
});

describe('elderMode defaults', () => {
  it('defaults elderMode to false in DEFAULT_SETTINGS', () => {
    expect(DEFAULT_SETTINGS.elderMode).toBe(false);
  });
});

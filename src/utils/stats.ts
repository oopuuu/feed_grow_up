import type {
  ActiveTimer,
  BabyRecord,
  DiaperRecord,
  FeedingRecord,
  FeedingSide,
  FeedingSubType,
  GrowthRecord,
  SleepRecord,
} from '../types/baby';
import { shiftDateKey, toDateKey } from './time';

export interface DaySummary {
  totalMilkMl: number;
  formulaMl: number;
  breastBottleMl: number;
  waterMl: number;
  pumpingMl: number;
  feedingCount: number;
  breastDirectMinutes: number;
  peeCount: number;
  poopCount: number;
  sleepMinutes: number;
  sleepCount: number;
  takenSupplements: string[];
  careItems: string[];
  latestGrowth?: GrowthRecord;
}

export interface StatusSnapshot {
  lastFeed?: FeedingRecord;
  lastBreastSide?: FeedingSide;
  lastDiaper?: DiaperRecord;
  lastSleep?: SleepRecord;
  isSleepingNow: boolean;
  isFeedingNow: boolean;
  awakeSinceTs?: number;
}

export interface FeedingDefaults {
  lastSubType?: FeedingSubType;
  amountBySubType: Partial<Record<Exclude<FeedingSubType, 'breast_direct'>, number>>;
  lastPumpingSide?: FeedingSide;
  lastBreastDurationMin?: number;
}

export interface DailySeriesPoint {
  dateKey: string;
  label: string;
  milkMl: number;
  breastDirectMinutes: number;
  sleepMinutes: number;
  peeCount: number;
  poopCount: number;
}

export interface GrowthSeriesPoint {
  dateKey: string;
  timestamp: number;
  weightKg?: number;
  heightCm?: number;
  headCm?: number;
  tempC?: number;
}

export function computeSleepDurationMinutes(startTime: number, endTime: number): number {
  let effectiveEnd = endTime;
  if (effectiveEnd < startTime) {
    effectiveEnd += 86400000;
  }
  return Math.max(1, Math.round((effectiveEnd - startTime) / 60000));
}

export function computeDaySummary(records: BabyRecord[]): DaySummary {
  let formulaMl = 0;
  let breastBottleMl = 0;
  let waterMl = 0;
  let pumpingMl = 0;
  let feedingCount = 0;
  let breastDirectMinutes = 0;
  let peeCount = 0;
  let poopCount = 0;
  let sleepMinutes = 0;
  let sleepCount = 0;
  const supSet = new Set<string>();
  const careSet = new Set<string>();
  let latestGrowth: GrowthRecord | undefined;

  for (const r of records) {
    if (r.type === 'feeding') {
      if (r.subType === 'pumping') {
        pumpingMl += r.amountMl || 0;
      } else if (r.subType === 'water') {
        waterMl += r.amountMl || 0;
      } else {
        feedingCount += 1;
        if (r.subType === 'formula') {
          formulaMl += r.amountMl || 0;
        } else if (r.subType === 'breast_bottle') {
          breastBottleMl += r.amountMl || 0;
        } else if (r.subType === 'breast_direct') {
          breastDirectMinutes += r.durationMin || 0;
        }
      }
    } else if (r.type === 'diaper') {
      if (r.diaperType === 'pee' || r.diaperType === 'both') peeCount += 1;
      if (r.diaperType === 'poop' || r.diaperType === 'both') poopCount += 1;
    } else if (r.type === 'sleep') {
      sleepCount += 1;
      sleepMinutes += r.durationMin || computeSleepDurationMinutes(r.startTime, r.endTime);
    } else if (r.type === 'supplement') {
      supSet.add(r.name);
    } else if (r.type === 'care') {
      for (const item of r.items) careSet.add(item);
    } else if (r.type === 'growth') {
      if (!latestGrowth || r.timestamp > latestGrowth.timestamp) {
        latestGrowth = r;
      }
    }
  }

  return {
    totalMilkMl: formulaMl + breastBottleMl,
    formulaMl,
    breastBottleMl,
    waterMl,
    pumpingMl,
    feedingCount,
    breastDirectMinutes,
    peeCount,
    poopCount,
    sleepMinutes,
    sleepCount,
    takenSupplements: Array.from(supSet),
    careItems: Array.from(careSet),
    latestGrowth,
  };
}

export function computeStatusSnapshot(
  allRecords: BabyRecord[],
  activeTimer: ActiveTimer | null,
): StatusSnapshot {
  let lastFeed: FeedingRecord | undefined;
  let lastBreastDirect: FeedingRecord | undefined;
  let lastDiaper: DiaperRecord | undefined;
  let lastSleep: SleepRecord | undefined;

  for (const r of allRecords) {
    if (r.type === 'feeding' && r.subType !== 'pumping' && r.subType !== 'water') {
      if (!lastFeed || r.timestamp > lastFeed.timestamp) lastFeed = r;
      if (r.subType === 'breast_direct' && (!lastBreastDirect || r.timestamp > lastBreastDirect.timestamp)) {
        lastBreastDirect = r;
      }
    } else if (r.type === 'diaper') {
      if (!lastDiaper || r.timestamp > lastDiaper.timestamp) lastDiaper = r;
    } else if (r.type === 'sleep') {
      if (!lastSleep || r.endTime > lastSleep.endTime) lastSleep = r;
    }
  }

  const isSleepingNow = activeTimer?.type === 'sleep';
  const isFeedingNow = activeTimer?.type === 'breast_direct';
  const awakeSinceTs = !isSleepingNow && lastSleep ? lastSleep.endTime : undefined;
  const lastBreastSide: FeedingSide | undefined = lastBreastDirect?.segments?.length
    ? lastBreastDirect.segments[lastBreastDirect.segments.length - 1].side
    : lastBreastDirect?.side;

  return {
    lastFeed,
    lastBreastSide,
    lastDiaper,
    lastSleep,
    isSleepingNow,
    isFeedingNow,
    awakeSinceTs,
  };
}

export function computeFeedingDefaults(allRecords: BabyRecord[]): FeedingDefaults {
  let latestMainFeedTs = -1;
  let lastSubType: FeedingSubType | undefined;

  const latestAmountTs: Partial<Record<Exclude<FeedingSubType, 'breast_direct'>, number>> = {};
  const amountBySubType: Partial<Record<Exclude<FeedingSubType, 'breast_direct'>, number>> = {};

  let latestPumpingSideTs = -1;
  let lastPumpingSide: FeedingSide | undefined;

  let latestBreastTs = -1;
  let lastBreastDurationMin: number | undefined;

  for (const r of allRecords) {
    if (r.type !== 'feeding') continue;

    if (r.subType === 'breast_direct' || r.subType === 'breast_bottle' || r.subType === 'formula') {
      if (r.timestamp > latestMainFeedTs) {
        latestMainFeedTs = r.timestamp;
        lastSubType = r.subType;
      }
    }

    if (r.subType === 'breast_direct') {
      if (r.timestamp > latestBreastTs) {
        const rawDuration = r.segments?.length
          ? r.segments[r.segments.length - 1].durationMin
          : r.durationMin;
        if (typeof rawDuration === 'number' && rawDuration > 0) {
          latestBreastTs = r.timestamp;
          lastBreastDurationMin = Math.min(60, Math.max(5, rawDuration));
        }
      }
    } else {
      if (typeof r.amountMl === 'number' && r.amountMl > 0) {
        const prevTs = latestAmountTs[r.subType] ?? -1;
        if (r.timestamp > prevTs) {
          latestAmountTs[r.subType] = r.timestamp;
          amountBySubType[r.subType] = r.amountMl;
        }
      }
      if (r.subType === 'pumping' && r.side && r.timestamp > latestPumpingSideTs) {
        latestPumpingSideTs = r.timestamp;
        lastPumpingSide = r.side;
      }
    }
  }

  return {
    lastSubType,
    amountBySubType,
    lastPumpingSide,
    lastBreastDurationMin,
  };
}

export function computeRangeSeries(
  records: BabyRecord[],
  days: number,
  endDateKey: string = toDateKey(new Date()),
): { daily: DailySeriesPoint[]; growth: GrowthSeriesPoint[] } {
  const byDate = new Map<string, BabyRecord[]>();
  const growth: GrowthSeriesPoint[] = [];

  for (const r of records) {
    const list = byDate.get(r.dateKey) || [];
    list.push(r);
    byDate.set(r.dateKey, list);

    if (r.type === 'growth') {
      growth.push({
        dateKey: r.dateKey,
        timestamp: r.timestamp,
        weightKg: r.weightKg,
        heightCm: r.heightCm,
        headCm: r.headCm,
        tempC: r.tempC,
      });
    }
  }

  const daily: DailySeriesPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dk = shiftDateKey(endDateKey, -i);
    const dayRecords = byDate.get(dk) || [];
    const summary = computeDaySummary(dayRecords);
    daily.push({
      dateKey: dk,
      label: dk.slice(5),
      milkMl: summary.totalMilkMl,
      breastDirectMinutes: summary.breastDirectMinutes,
      sleepMinutes: summary.sleepMinutes,
      peeCount: summary.peeCount,
      poopCount: summary.poopCount,
    });
  }

  growth.sort((a, b) => a.timestamp - b.timestamp);

  return { daily, growth };
}

export function sideLabel(side?: FeedingSide): string {
  if (side === 'left') return '左侧';
  if (side === 'right') return '右侧';
  if (side === 'both') return '双侧';
  return '';
}

export function nextRecommendedSide(lastSide?: FeedingSide): 'left' | 'right' {
  if (lastSide === 'left') return 'right';
  if (lastSide === 'right') return 'left';
  return 'left';
}

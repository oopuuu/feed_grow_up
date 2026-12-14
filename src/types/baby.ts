export type FeedingMode = 'breast' | 'formula' | 'mixed';
export type Gender = 'boy' | 'girl' | 'unspecified';
export type ThemePreference = 'light' | 'dark' | 'system';

export interface BabyProfile {
  id: string;
  name: string;
  birthDate: string; // YYYY-MM-DD
  gender?: Gender;
  feedingMode: FeedingMode;
  createdAt: number;
}

export type GuideSourceMode = 'default' | 'custom_url' | 'ai_api';

export interface GuideSourceConfig {
  mode: GuideSourceMode;
  customBaseUrl: string;
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
}

export interface AppSettings {
  enableSolids: boolean;
  enablePumping: boolean;
  enableWater: boolean;
  supplements: string[];
  guideSource: GuideSourceConfig;
  theme: ThemePreference;
  elderMode: boolean;
}

export const DEFAULT_SUPPLEMENTS = ['维生素AD', '维生素D3', '益生菌', 'DHA'];

export const DEFAULT_CARE_ITEMS = [
  '沐浴',
  '日光浴',
  '抚触',
  '排气操/被动操',
  '趴趴练习',
  '黑白卡早教',
  '剪指甲',
  '疫苗接种',
];

export const DEFAULT_SETTINGS: AppSettings = {
  enableSolids: false,
  enablePumping: false,
  enableWater: true,
  supplements: [...DEFAULT_SUPPLEMENTS],
  guideSource: {
    mode: 'default',
    customBaseUrl: '',
    aiBaseUrl: 'https://api.deepseek.com/v1',
    aiApiKey: '',
    aiModel: 'deepseek-chat',
  },
  theme: 'system',
  elderMode: false,
};

export type FeedingSubType =
  | 'breast_direct'
  | 'breast_bottle'
  | 'formula'
  | 'water'
  | 'pumping';

export type FeedingSide = 'left' | 'right' | 'both';
export type FeedingTag = '拍嗝顺畅' | '轻微溢奶' | '吐奶';

export type DiaperType = 'pee' | 'poop' | 'both';
export type PoopColor = '金黄' | '黄绿' | '墨绿' | '偏褐' | '异常偏白';
export type PoopTexture = '糊状' | '带奶瓣' | '偏稀水' | '偏干成形';
export type PoopAmount = '少' | '中' | '多';

export type SolidReaction = '正常' | '不爱吃' | '疑似过敏';

interface BaseRecord {
  id: string;
  timestamp: number;
  dateKey: string; // YYYY-MM-DD
  note?: string;
}

export interface BreastFeedingSegment {
  side: 'left' | 'right';
  startTime: number;
  endTime: number;
  durationMin: number;
}

export interface FeedingRecord extends BaseRecord {
  type: 'feeding';
  subType: FeedingSubType;
  side?: FeedingSide;
  startTime?: number;
  endTime?: number;
  durationMin?: number;
  segments?: BreastFeedingSegment[];
  amountMl?: number;
  tags?: FeedingTag[];
}

export interface DiaperRecord extends BaseRecord {
  type: 'diaper';
  diaperType: DiaperType;
  poopColor?: PoopColor;
  poopTexture?: PoopTexture;
  poopAmount?: PoopAmount;
  rashCare?: boolean;
}

export interface SleepRecord extends BaseRecord {
  type: 'sleep';
  startTime: number;
  endTime: number;
  durationMin: number;
}

export interface SupplementRecord extends BaseRecord {
  type: 'supplement';
  name: string;
  dosage?: string;
}

export interface GrowthRecord extends BaseRecord {
  type: 'growth';
  weightKg?: number;
  heightCm?: number;
  headCm?: number;
  tempC?: number;
}

export interface CareRecord extends BaseRecord {
  type: 'care';
  items: string[];
}

export interface SolidRecord extends BaseRecord {
  type: 'solid';
  foodName: string;
  amount?: string;
  reaction?: SolidReaction;
}

export type BabyRecord =
  | FeedingRecord
  | DiaperRecord
  | SleepRecord
  | SupplementRecord
  | GrowthRecord
  | CareRecord
  | SolidRecord;

export type RecordType = BabyRecord['type'];

export interface DailyNote {
  dateKey: string;
  content: string;
  updatedAt: number;
}

export interface ActiveTimer {
  type: 'breast_direct' | 'sleep';
  startTime: number;
  side?: 'left' | 'right';
  paused?: boolean;
  segments?: BreastFeedingSegment[];
}

export interface GuidePrecaution {
  title: string;
  detail: string;
  level: 'important' | 'normal';
}

export interface GuideParentingTip {
  category: string;
  title: string;
  steps: string[];
}

export interface StageGuide {
  month: number;
  stageLabel: string;
  ageRange: string;
  headline: string;
  updatedAt: string;
  recommendSolids: boolean;
  keyMetrics: {
    feedingRef: string;
    sleepRef: string;
    diaperRef: string;
    supplementsRef: string;
  };
  precautions: GuidePrecaution[];
  parentingTips: GuideParentingTip[];
  vaccines: string[];
  disclaimer: string;
}

export interface CachedGuideEntry {
  cacheKey: string;
  month: number;
  mode: GuideSourceMode;
  fetchedAt: number;
  guide: StageGuide;
}

export interface ExportBackupPayload {
  version: number;
  exportedAt: string;
  profile: BabyProfile | null;
  settings: AppSettings;
  records: BabyRecord[];
  dailyNotes: DailyNote[];
}

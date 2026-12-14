import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Baby,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  CloudOff,
  Droplets,
  Eye,
  HeartPulse,
  Milk,
  Moon,
  Pill,
  RefreshCw,
  Sparkles,
  Square,
  Sun,
  Utensils,
  X,
} from 'lucide-react';
import type {
  ActiveTimer,
  AppSettings,
  BabyProfile,
  BabyRecord,
  RecordType,
  StageGuide,
  SupplementRecord,
} from '../types/baby';
import { calcBabyAge } from '../utils/age';
import { computeDaySummary, computeStatusSnapshot, sideLabel } from '../utils/stats';
import {
  combineDateKeyAndTime,
  createRecordId,
  formatDateZh,
  formatDurationMin,
  formatElapsedSince,
  formatTimeHHMM,
  formatTimerClock,
  fromDateKey,
  shiftDateKey,
  toDateKey,
} from '../utils/time';
import { formatRecordDetail, formatRecordTypeLabel } from '../services/exportService';
import type { SyncStatus } from '../services/syncService';

interface TodayPageProps {
  profile: BabyProfile;
  settings: AppSettings;
  dateKey: string;
  onChangeDateKey: (next: string) => void;
  dayRecords: BabyRecord[];
  allRecords: BabyRecord[];
  dailyNote: string;
  onSaveDailyNote: (content: string) => Promise<void>;
  activeTimer: ActiveTimer | null;
  onPauseBreastSide: () => void;
  onSwitchBreastSide: (side: 'left' | 'right') => void;
  onFinishTimer: () => Promise<void>;
  onCancelTimer: () => void;
  onOpenFeeding: () => void;
  onOpenDiaper: () => void;
  onOpenSleep: () => void;
  onOpenCareGrowth: (tab?: 'care' | 'growth' | 'solid') => void;
  onEditRecord: (record: BabyRecord) => void;
  onToggleSupplement: (name: string) => Promise<void>;
  onToggleTheme: () => void;
  isDark: boolean;
  elderMode: boolean;
  onToggleElderMode: () => void;
  currentGuide: StageGuide | null;
  guideSourceStatus: 'network' | 'cache' | 'loading' | 'error';
  onGoToGuide: () => void;
  syncStatus: SyncStatus;
  pendingSyncCount: number;
  onManualSync: () => void;
}

type TimelineFilter = 'all' | 'feeding' | 'diaper' | 'sleep' | 'other';

function getRecordIcon(r: BabyRecord) {
  switch (r.type) {
    case 'feeding':
      return <Milk className="w-4 h-4 text-[#E07A5F]" />;
    case 'diaper':
      return <Droplets className="w-4 h-4 text-sky-500" />;
    case 'sleep':
      return <Moon className="w-4 h-4 text-indigo-500" />;
    case 'supplement':
      return <Pill className="w-4 h-4 text-emerald-500" />;
    case 'growth':
      return <HeartPulse className="w-4 h-4 text-rose-500" />;
    case 'care':
      return <Sparkles className="w-4 h-4 text-amber-500" />;
    case 'solid':
      return <Utensils className="w-4 h-4 text-orange-500" />;
  }
}

function getRecordIconBg(type: RecordType): string {
  switch (type) {
    case 'feeding':
      return 'bg-[#FCECE6] dark:bg-[#E07A5F]/20';
    case 'diaper':
      return 'bg-sky-50 dark:bg-sky-950/60';
    case 'sleep':
      return 'bg-indigo-50 dark:bg-indigo-950/60';
    case 'supplement':
      return 'bg-emerald-50 dark:bg-emerald-950/60';
    case 'growth':
      return 'bg-rose-50 dark:bg-rose-950/60';
    case 'care':
      return 'bg-amber-50 dark:bg-amber-950/60';
    case 'solid':
      return 'bg-orange-50 dark:bg-orange-950/60';
  }
}

export const TodayPage: React.FC<TodayPageProps> = ({
  profile,
  settings,
  dateKey,
  onChangeDateKey,
  dayRecords,
  allRecords,
  dailyNote,
  onSaveDailyNote,
  activeTimer,
  onPauseBreastSide,
  onSwitchBreastSide,
  onFinishTimer,
  onCancelTimer,
  onOpenFeeding,
  onOpenDiaper,
  onOpenSleep,
  onOpenCareGrowth,
  onEditRecord,
  onToggleSupplement,
  onToggleTheme,
  isDark,
  elderMode,
  onToggleElderMode,
  currentGuide,
  guideSourceStatus,
  onGoToGuide,
  syncStatus,
  pendingSyncCount,
  onManualSync,
}) => {
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [filter, setFilter] = useState<TimelineFilter>('all');
  const [noteDraft, setNoteDraft] = useState(dailyNote);
  const [noteSavedHint, setNoteSavedHint] = useState(false);
  const noteDebounceRef = useRef<number | null>(null);

  useEffect(() => {
    if (noteDebounceRef.current) {
      window.clearTimeout(noteDebounceRef.current);
      noteDebounceRef.current = null;
    }
    setNoteDraft(dailyNote);
  }, [dailyNote, dateKey]);

  useEffect(() => {
    const intervalMs = activeTimer ? 1000 : 30000;
    const timer = window.setInterval(() => setNowTick(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [activeTimer]);

  const flushNoteSave = async (val: string) => {
    if (noteDebounceRef.current) {
      window.clearTimeout(noteDebounceRef.current);
      noteDebounceRef.current = null;
    }
    if (val === dailyNote) return;
    await onSaveDailyNote(val);
    setNoteSavedHint(true);
    window.setTimeout(() => setNoteSavedHint(false), 1800);
  };

  const handleNoteChange = (val: string) => {
    setNoteDraft(val);
    setNoteSavedHint(false);
    if (noteDebounceRef.current) {
      window.clearTimeout(noteDebounceRef.current);
    }
    noteDebounceRef.current = window.setTimeout(async () => {
      noteDebounceRef.current = null;
      await onSaveDailyNote(val);
      setNoteSavedHint(true);
      window.setTimeout(() => setNoteSavedHint(false), 1800);
    }, 500);
  };

  const todayKey = toDateKey(new Date(nowTick));
  const isToday = dateKey === todayKey;

  const ageInfo = useMemo(
    () => calcBabyAge(profile.birthDate, isToday ? new Date(nowTick) : fromDateKey(dateKey)),
    [profile.birthDate, dateKey, isToday, nowTick],
  );

  const summary = useMemo(() => computeDaySummary(dayRecords), [dayRecords]);
  const snapshot = useMemo(
    () => computeStatusSnapshot(allRecords, activeTimer),
    [allRecords, activeTimer],
  );

  const filteredTimeline = useMemo(() => {
    return dayRecords.filter((r) => {
      if (filter === 'all') return true;
      if (filter === 'other') {
        return r.type === 'supplement' || r.type === 'care' || r.type === 'growth' || r.type === 'solid';
      }
      return r.type === filter;
    });
  }, [dayRecords, filter]);

  const guideHighlight = currentGuide?.precautions?.[0];

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <header className={`flex items-center justify-between gap-2 ${elderMode ? 'flex-wrap' : ''}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#FCECE6] dark:bg-[#E07A5F]/20 flex items-center justify-center text-[#E07A5F] shrink-0">
            <Baby className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-stone-800 dark:text-stone-100 truncate">
                {profile.name}
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-[#FCECE6] dark:bg-[#E07A5F]/20 text-[#C85A3F] dark:text-[#F4A28C] text-[11px] font-semibold shrink-0">
                {ageInfo.displayText}
              </span>
            </div>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              {ageInfo.dayCountText}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {syncStatus !== 'local_only' && (
            <button
              type="button"
              onClick={onManualSync}
              title="点击立即同步 NAS 数据"
              className={`h-9 px-2.5 rounded-2xl border text-[11px] font-semibold inline-flex items-center gap-1 shadow-2xs transition-colors ${
                syncStatus === 'synced'
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : syncStatus === 'syncing'
                    ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300'
                    : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
              }`}
            >
              {syncStatus === 'synced' ? (
                <Cloud className="w-3.5 h-3.5" />
              ) : syncStatus === 'syncing' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CloudOff className="w-3.5 h-3.5" />
              )}
              <span>
                {syncStatus === 'synced'
                  ? '已同步'
                  : syncStatus === 'syncing'
                    ? '同步中'
                    : pendingSyncCount > 0
                      ? `待同步${pendingSyncCount}`
                      : '离线'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleElderMode}
            aria-label="切换长辈大字模式"
            title={elderMode ? '关闭长辈大字模式' : '开启长辈大字模式（适合老花眼）'}
            className={`h-9 px-2.5 rounded-2xl border text-xs font-bold inline-flex items-center gap-1 shadow-2xs shrink-0 transition-colors ${
              elderMode
                ? 'bg-[#FCECE6] dark:bg-[#E07A5F]/25 border-[#E07A5F] text-[#C85A3F] dark:text-[#F4A28C]'
                : 'bg-white dark:bg-[#1E1E24] border-stone-200/80 dark:border-stone-800 text-stone-600 dark:text-stone-300'
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>{elderMode ? '大字开' : '大字'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? '切换日间模式' : '切换夜间护眼模式'}
            className="w-9 h-9 rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/80 dark:border-stone-800 flex items-center justify-center text-stone-600 dark:text-amber-300 shadow-2xs shrink-0"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Date Switcher */}
      <div className="flex items-center justify-between bg-white dark:bg-[#1E1E24] rounded-2xl px-2 py-1.5 border border-stone-200/70 dark:border-stone-800">
        <button
          type="button"
          onClick={() => onChangeDateKey(shiftDateKey(dateKey, -1))}
          className="p-2 rounded-xl text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
          aria-label="前一天"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => onChangeDateKey(todayKey)}
          className="text-sm font-semibold text-stone-700 dark:text-stone-200 px-3 py-1 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800"
        >
          {formatDateZh(dateKey)}
          {!isToday && <span className="ml-1.5 text-[11px] text-[#E07A5F]">回今天</span>}
        </button>

        <button
          type="button"
          disabled={dateKey >= todayKey}
          onClick={() => onChangeDateKey(shiftDateKey(dateKey, 1))}
          className="p-2 rounded-xl text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-30"
          aria-label="后一天"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Active Timer Banner */}
      {activeTimer && activeTimer.type === 'breast_direct' && (
        <div className="rounded-2xl bg-[#E07A5F] text-white p-3.5 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Clock
                className={`w-5 h-5 shrink-0 ${activeTimer.paused ? 'opacity-85' : 'animate-pulse'}`}
              />
              <div className="min-w-0">
                <div className="text-xs font-medium opacity-95">
                  {activeTimer.paused
                    ? '本侧已喝完 · 可拍嗝后换边或保存'
                    : `正在亲喂（${sideLabel(activeTimer.side)}）· ${formatTimeHHMM(activeTimer.startTime)} 开始`}
                </div>
                {!activeTimer.paused && (
                  <div className="text-xl font-bold tabular-nums leading-tight mt-0.5">
                    {formatTimerClock(activeTimer.startTime, nowTick)}
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onCancelTimer}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 shrink-0"
              aria-label="取消计时"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {activeTimer.segments && activeTimer.segments.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {activeTimer.segments.map((seg, idx) => (
                <span
                  key={`${seg.side}-${seg.startTime}-${idx}`}
                  className="px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-medium tabular-nums"
                >
                  {sideLabel(seg.side)} {formatTimeHHMM(seg.startTime)}–{formatTimeHHMM(seg.endTime)} ({seg.durationMin}分)
                </span>
              ))}
            </div>
          )}

          {(() => {
            const lastSegSide =
              activeTimer.segments?.[activeTimer.segments.length - 1]?.side ||
              activeTimer.side ||
              'left';
            const runningSide = activeTimer.side || 'left';
            const otherSide = (activeTimer.paused ? lastSegSide : runningSide) === 'left' ? 'right' : 'left';
            const btnBase = elderMode ? 'py-3 px-3 text-sm' : 'py-2 px-2.5 text-xs';

            return activeTimer.paused ? (
              <div className={`grid gap-2 ${elderMode ? 'grid-cols-1' : 'grid-cols-3'}`}>
                <button
                  type="button"
                  onClick={() => onSwitchBreastSide(otherSide)}
                  className={`${btnBase} rounded-xl bg-white text-[#C85A3F] font-bold text-center`}
                >
                  开始吸{sideLabel(otherSide)}
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchBreastSide(lastSegSide)}
                  className={`${btnBase} rounded-xl bg-white/20 hover:bg-white/30 text-white font-semibold text-center`}
                >
                  再吸{sideLabel(lastSegSide)}
                </button>
                <button
                  type="button"
                  onClick={onFinishTimer}
                  className={`${btnBase} rounded-xl bg-stone-900/25 hover:bg-stone-900/35 text-white font-bold inline-flex items-center justify-center gap-1`}
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  结束保存
                </button>
              </div>
            ) : (
              <div className={`grid gap-2 ${elderMode ? 'grid-cols-1' : 'grid-cols-3'}`}>
                <button
                  type="button"
                  onClick={onPauseBreastSide}
                  className={`${btnBase} rounded-xl bg-white/20 hover:bg-white/30 text-white font-bold text-center`}
                >
                  本侧喝完
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchBreastSide(otherSide)}
                  className={`${btnBase} rounded-xl bg-white/20 hover:bg-white/30 text-white font-bold text-center`}
                >
                  换{sideLabel(otherSide)}
                </button>
                <button
                  type="button"
                  onClick={onFinishTimer}
                  className={`${btnBase} rounded-xl bg-white text-[#C85A3F] font-bold inline-flex items-center justify-center gap-1`}
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  结束保存
                </button>
              </div>
            );
          })()}
        </div>
      )}

      {activeTimer && activeTimer.type === 'sleep' && (
        <div className="rounded-2xl bg-[#E07A5F] text-white p-3.5 shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Clock className="w-5 h-5 animate-pulse shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-medium opacity-90">宝宝正在睡眠中</div>
              <div className="text-xl font-bold tabular-nums leading-tight">
                {formatTimerClock(activeTimer.startTime, nowTick)}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onCancelTimer}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25"
              aria-label="取消计时"
            >
              <X className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onFinishTimer}
              className="px-3.5 py-2 rounded-xl bg-white text-[#C85A3F] text-xs font-bold inline-flex items-center gap-1"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              结束保存
            </button>
          </div>
        </div>
      )}

      {/* 4 Big Single-Hand Quick Action Buttons */}
      <div className={`grid ${elderMode ? 'grid-cols-2 gap-3' : settings.enableSolids ? 'grid-cols-5 gap-2.5' : 'grid-cols-4 gap-2.5'}`}>
        <button
          type="button"
          onClick={onOpenFeeding}
          className={`rounded-2xl bg-[#FCECE6] dark:bg-[#E07A5F]/20 border border-[#E07A5F]/30 flex flex-col items-center gap-1.5 active:scale-95 transition-transform ${
            elderMode ? 'py-4 px-3 gap-2' : 'py-3 px-1.5'
          }`}
        >
          <div className={`rounded-xl bg-white dark:bg-[#1E1E24] flex items-center justify-center text-[#E07A5F] shadow-2xs ${elderMode ? 'w-11 h-11' : 'w-9 h-9'}`}>
            <Milk className={elderMode ? 'w-6 h-6' : 'w-5 h-5'} />
          </div>
          <span className="text-xs font-bold text-stone-800 dark:text-stone-100">记喂奶</span>
        </button>

        <button
          type="button"
          onClick={onOpenDiaper}
          className={`rounded-2xl bg-sky-50 dark:bg-sky-950/50 border border-sky-300/40 dark:border-sky-800 flex flex-col items-center gap-1.5 active:scale-95 transition-transform ${
            elderMode ? 'py-4 px-3 gap-2' : 'py-3 px-1.5'
          }`}
        >
          <div className={`rounded-xl bg-white dark:bg-[#1E1E24] flex items-center justify-center text-sky-500 shadow-2xs ${elderMode ? 'w-11 h-11' : 'w-9 h-9'}`}>
            <Droplets className={elderMode ? 'w-6 h-6' : 'w-5 h-5'} />
          </div>
          <span className="text-xs font-bold text-stone-800 dark:text-stone-100">记尿布</span>
        </button>

        <button
          type="button"
          onClick={onOpenSleep}
          className={`rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-300/40 dark:border-indigo-800 flex flex-col items-center gap-1.5 active:scale-95 transition-transform ${
            elderMode ? 'py-4 px-3 gap-2' : 'py-3 px-1.5'
          }`}
        >
          <div className={`rounded-xl bg-white dark:bg-[#1E1E24] flex items-center justify-center text-indigo-500 shadow-2xs ${elderMode ? 'w-11 h-11' : 'w-9 h-9'}`}>
            <Moon className={elderMode ? 'w-6 h-6' : 'w-5 h-5'} />
          </div>
          <span className="text-xs font-bold text-stone-800 dark:text-stone-100">记睡眠</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenCareGrowth('care')}
          className={`rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300/40 dark:border-emerald-800 flex flex-col items-center gap-1.5 active:scale-95 transition-transform ${
            elderMode ? 'py-4 px-3 gap-2' : 'py-3 px-1.5'
          }`}
        >
          <div className={`rounded-xl bg-white dark:bg-[#1E1E24] flex items-center justify-center text-emerald-600 dark:text-emerald-400 shadow-2xs ${elderMode ? 'w-11 h-11' : 'w-9 h-9'}`}>
            <HeartPulse className={elderMode ? 'w-6 h-6' : 'w-5 h-5'} />
          </div>
          <span className="text-xs font-bold text-stone-800 dark:text-stone-100">护理测量</span>
        </button>

        {settings.enableSolids && (
          <button
            type="button"
            onClick={() => onOpenCareGrowth('solid')}
            className={`rounded-2xl bg-orange-50 dark:bg-orange-950/50 border border-orange-300/40 dark:border-orange-800 flex flex-col items-center gap-1.5 active:scale-95 transition-transform ${
              elderMode ? 'col-span-2 py-4 px-3 gap-2' : 'py-3 px-1.5'
            }`}
          >
            <div className={`rounded-xl bg-white dark:bg-[#1E1E24] flex items-center justify-center text-orange-500 shadow-2xs ${elderMode ? 'w-11 h-11' : 'w-9 h-9'}`}>
              <Utensils className={elderMode ? 'w-6 h-6' : 'w-5 h-5'} />
            </div>
            <span className="text-xs font-bold text-stone-800 dark:text-stone-100">记辅食</span>
          </button>
        )}
      </div>

      {/* Time Since Last Snapshot */}
      <div className={`grid gap-2 ${elderMode ? 'grid-cols-1 gap-2.5' : 'grid-cols-3'}`}>
        <div
          className={`rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 ${
            elderMode ? 'px-4 py-3.5 flex items-center justify-between gap-3' : 'p-3'
          }`}
        >
          <div className={elderMode ? 'min-w-0' : ''}>
            <div className="text-[11px] text-stone-500 dark:text-stone-400">距上次喂奶</div>
            {elderMode && (
              <div className="text-[10px] text-[#E07A5F] mt-0.5">
                {snapshot.lastBreastSide
                  ? `上次亲喂${sideLabel(snapshot.lastBreastSide)}`
                  : snapshot.lastFeed
                    ? formatRecordTypeLabel(snapshot.lastFeed)
                    : '点击上方快记'}
              </div>
            )}
          </div>
          <div className={`font-bold text-stone-800 dark:text-stone-100 ${elderMode ? 'text-lg shrink-0' : 'text-sm mt-0.5 truncate'}`}>
            {snapshot.lastFeed ? formatElapsedSince(snapshot.lastFeed.timestamp, nowTick) : '暂无'}
          </div>
          {!elderMode && (
            <div className="text-[10px] text-[#E07A5F] mt-0.5 truncate">
              {snapshot.lastBreastSide
                ? `上次亲喂${sideLabel(snapshot.lastBreastSide)}`
                : snapshot.lastFeed
                  ? formatRecordTypeLabel(snapshot.lastFeed)
                  : '点击上方快记'}
            </div>
          )}
        </div>

        <div
          className={`rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 ${
            elderMode ? 'px-4 py-3.5 flex items-center justify-between gap-3' : 'p-3'
          }`}
        >
          <div className={elderMode ? 'min-w-0' : ''}>
            <div className="text-[11px] text-stone-500 dark:text-stone-400">距上次尿布</div>
            {elderMode && (
              <div className="text-[10px] text-sky-600 dark:text-sky-400 mt-0.5">
                {snapshot.lastDiaper
                  ? snapshot.lastDiaper.diaperType === 'pee'
                    ? '小便'
                    : snapshot.lastDiaper.diaperType === 'poop'
                      ? '大便'
                      : '大小便都有'
                  : '等待记录'}
              </div>
            )}
          </div>
          <div className={`font-bold text-stone-800 dark:text-stone-100 ${elderMode ? 'text-lg shrink-0' : 'text-sm mt-0.5 truncate'}`}>
            {snapshot.lastDiaper ? formatElapsedSince(snapshot.lastDiaper.timestamp, nowTick) : '暂无'}
          </div>
          {!elderMode && (
            <div className="text-[10px] text-sky-600 dark:text-sky-400 mt-0.5 truncate">
              {snapshot.lastDiaper
                ? snapshot.lastDiaper.diaperType === 'pee'
                  ? '小便'
                  : snapshot.lastDiaper.diaperType === 'poop'
                    ? '大便'
                    : '大小便都有'
                : '等待记录'}
            </div>
          )}
        </div>

        <div
          className={`rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 ${
            elderMode ? 'px-4 py-3.5 flex items-center justify-between gap-3' : 'p-3'
          }`}
        >
          <div className={elderMode ? 'min-w-0' : ''}>
            <div className="text-[11px] text-stone-500 dark:text-stone-400">
              {snapshot.isSleepingNow ? '已睡时长' : '已清醒'}
            </div>
            {elderMode && (
              <div className="text-[10px] text-indigo-500 dark:text-indigo-400 mt-0.5">
                {snapshot.isSleepingNow ? '睡眠计时中' : '留意困倦信号'}
              </div>
            )}
          </div>
          <div className={`font-bold text-stone-800 dark:text-stone-100 ${elderMode ? 'text-lg shrink-0' : 'text-sm mt-0.5 truncate'}`}>
            {snapshot.isSleepingNow && activeTimer
              ? formatElapsedSince(activeTimer.startTime, nowTick).replace('前', '')
              : snapshot.awakeSinceTs
                ? formatElapsedSince(snapshot.awakeSinceTs, nowTick).replace('前', '')
                : '暂无'}
          </div>
          {!elderMode && (
            <div className="text-[10px] text-indigo-500 dark:text-indigo-400 mt-0.5 truncate">
              {snapshot.isSleepingNow ? '睡眠计时中' : '留意困倦信号'}
            </div>
          )}
        </div>
      </div>

      {/* Daily Supplement Quick Check-in Pills */}
      {settings.supplements.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 p-3.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-stone-700 dark:text-stone-200 flex items-center gap-1.5">
              <Pill className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              每日补剂一键打卡
            </span>
            <span className="text-[11px] text-stone-400">
              {summary.takenSupplements.length}/{settings.supplements.length} 已完成
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {settings.supplements.map((name) => {
              const checked = summary.takenSupplements.includes(name);
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => onToggleSupplement(name)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                    checked
                      ? 'bg-emerald-500 border-emerald-500 text-white shadow-2xs'
                      : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-emerald-400'
                  }`}
                >
                  {checked && <Check className="w-3.5 h-3.5" />}
                  {name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Day Summary Strip */}
      {elderMode ? (
        <div className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 px-4 divide-y divide-stone-200 dark:divide-stone-700">
          <div className="py-3 flex items-center justify-between gap-3">
            <div className="text-xs font-semibold text-stone-500 dark:text-stone-400">今日奶量/次数</div>
            <div className="text-right">
              <div className="text-base font-bold text-stone-800 dark:text-stone-100">
                {summary.totalMilkMl > 0 ? `${summary.totalMilkMl} ml` : `${summary.feedingCount} 次`}
              </div>
              {summary.totalMilkMl > 0 && (
                <div className="text-[10px] text-stone-400">
                  共 {summary.feedingCount} 次{summary.breastDirectMinutes > 0 ? ` · 亲喂${summary.breastDirectMinutes}分` : ''}
                </div>
              )}
              {summary.totalMilkMl === 0 && summary.breastDirectMinutes > 0 && (
                <div className="text-[10px] text-stone-400">亲喂 {summary.breastDirectMinutes} 分钟</div>
              )}
            </div>
          </div>

          <div className="py-3 flex items-center justify-between gap-3">
            <div className="text-xs font-semibold text-stone-500 dark:text-stone-400">今日尿布</div>
            <div className="text-right">
              <div className="text-base font-bold text-stone-800 dark:text-stone-100">
                小{summary.peeCount} / 大{summary.poopCount}
              </div>
              <div className="text-[10px] text-stone-400">
                合计 {summary.peeCount + summary.poopCount} 次记录
              </div>
            </div>
          </div>

          <div className="py-3 flex items-center justify-between gap-3">
            <div className="text-xs font-semibold text-stone-500 dark:text-stone-400">今日睡眠</div>
            <div className="text-right">
              <div className="text-base font-bold text-stone-800 dark:text-stone-100">
                {summary.sleepMinutes > 0 ? formatDurationMin(summary.sleepMinutes) : '0 分钟'}
              </div>
              <div className="text-[10px] text-stone-400">共 {summary.sleepCount} 段</div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 px-4 py-3 grid grid-cols-3 gap-2 text-center">
          <div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400">今日奶量/次数</div>
            <div className="text-sm font-bold text-stone-800 dark:text-stone-100 mt-0.5">
              {summary.totalMilkMl > 0 ? `${summary.totalMilkMl} ml` : `${summary.feedingCount} 次`}
            </div>
            {summary.totalMilkMl > 0 && (
              <div className="text-[10px] text-stone-400">
                共 {summary.feedingCount} 次{summary.breastDirectMinutes > 0 ? ` · 亲喂${summary.breastDirectMinutes}分` : ''}
              </div>
            )}
            {summary.totalMilkMl === 0 && summary.breastDirectMinutes > 0 && (
              <div className="text-[10px] text-stone-400">亲喂 {summary.breastDirectMinutes} 分钟</div>
            )}
          </div>
          <div className="border-x border-stone-100 dark:border-stone-800">
            <div className="text-[11px] text-stone-500 dark:text-stone-400">今日尿布</div>
            <div className="text-sm font-bold text-stone-800 dark:text-stone-100 mt-0.5">
              小{summary.peeCount} / 大{summary.poopCount}
            </div>
            <div className="text-[10px] text-stone-400">
              合计 {summary.peeCount + summary.poopCount} 次记录
            </div>
          </div>
          <div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400">今日睡眠</div>
            <div className="text-sm font-bold text-stone-800 dark:text-stone-100 mt-0.5">
              {summary.sleepMinutes > 0 ? formatDurationMin(summary.sleepMinutes) : '0 分钟'}
            </div>
            <div className="text-[10px] text-stone-400">共 {summary.sleepCount} 段</div>
          </div>
        </div>
      )}

      {/* Current Stage Dynamic Guide Highlight */}
      <button
        type="button"
        onClick={onGoToGuide}
        className="w-full text-left rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-900/50 p-3.5 transition-colors hover:bg-amber-50 dark:hover:bg-amber-950/40"
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            {currentGuide ? `${currentGuide.stageLabel} · 养育重点提醒` : '本月龄养育指南'}
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/80 dark:bg-stone-900/70 text-stone-500 dark:text-stone-400">
            {guideSourceStatus === 'network'
              ? '🌐 已联网获取'
              : guideSourceStatus === 'cache'
                ? '离线缓存'
                : guideSourceStatus === 'loading'
                  ? '加载中...'
                  : '点击查看'}
          </span>
        </div>
        <p className="text-xs text-amber-900/85 dark:text-amber-100/85 line-clamp-2 leading-relaxed">
          {guideHighlight
            ? `${guideHighlight.title}：${guideHighlight.detail}`
            : currentGuide?.headline || '点击查看当前月龄的科学喂养注意事项与抚养技巧 →'}
        </p>
      </button>

      {/* Timeline */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-stone-800 dark:text-stone-100">今日时间轴</h2>
          <div className="flex gap-1 overflow-x-auto no-scrollbar">
            {(
              [
                { key: 'all', label: '全部' },
                { key: 'feeding', label: '喂养' },
                { key: 'diaper', label: '尿布' },
                { key: 'sleep', label: '睡眠' },
                { key: 'other', label: '护理/补剂' },
              ] as const
            ).map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => setFilter(chip.key)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors ${
                  filter === chip.key
                    ? 'bg-stone-800 dark:bg-stone-100 text-white dark:text-stone-900'
                    : 'bg-white dark:bg-[#1E1E24] text-stone-500 dark:text-stone-400 border border-stone-200/70 dark:border-stone-800'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {filteredTimeline.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-dashed border-stone-200 dark:border-stone-800 py-8 px-4 text-center">
            <p className="text-xs text-stone-400">
              {dayRecords.length === 0
                ? '今天还没有记录哦，点击上方按钮开始记一笔吧'
                : '该分类下暂无记录'}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredTimeline.map((rec) => (
              <button
                key={rec.id}
                type="button"
                onClick={() => onEditRecord(rec)}
                className="w-full text-left rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 px-3.5 py-3 flex items-center gap-3 hover:border-stone-300 dark:hover:border-stone-700 transition-colors"
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${getRecordIconBg(
                    rec.type,
                  )}`}
                >
                  {getRecordIcon(rec)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-stone-800 dark:text-stone-100">
                      {formatRecordTypeLabel(rec)}
                    </span>
                    <span className="text-xs font-medium text-stone-400 tabular-nums">
                      {formatTimeHHMM(rec.timestamp)}
                    </span>
                  </div>
                  <p className={`text-xs text-stone-600 dark:text-stone-300 mt-0.5 ${elderMode ? 'leading-relaxed break-words' : 'truncate'}`}>
                    {formatRecordDetail(rec)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Daily Note / Reflection */}
      <section className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 p-3.5">
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-xs font-bold text-stone-700 dark:text-stone-200">
            今日喂养心得 / 备注
          </label>
          {noteSavedHint && (
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400">已自动保存</span>
          )}
        </div>
        <textarea
          rows={3}
          value={noteDraft}
          onChange={(e) => handleNoteChange(e.target.value)}
          onBlur={() => flushNoteSave(noteDraft)}
          placeholder="记录今天宝宝的小进步、胀气表现、拍嗝情况或心情随笔..."
          className="w-full rounded-xl bg-stone-50 dark:bg-stone-900/70 border border-stone-200/80 dark:border-stone-800 px-3 py-2 text-xs text-stone-800 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#E07A5F]/30 resize-none"
        />
      </section>
    </div>
  );
};

export function createSupplementQuickRecord(name: string, dateKey: string): SupplementRecord {
  const now = new Date();
  const isToday = dateKey === toDateKey(now);
  const ts = isToday ? now.getTime() : combineDateKeyAndTime(dateKey, '09:00');
  return {
    id: createRecordId('sup'),
    type: 'supplement',
    name,
    timestamp: ts,
    dateKey,
  };
}

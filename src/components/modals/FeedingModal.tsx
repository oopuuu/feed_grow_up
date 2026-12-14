import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ActiveTimer,
  AppSettings,
  BreastFeedingSegment,
  FeedingMode,
  FeedingRecord,
  FeedingSide,
  FeedingSubType,
  FeedingTag,
} from '../../types/baby';
import {
  computeSleepDurationMinutes,
  FeedingDefaults,
  nextRecommendedSide,
  sideLabel,
} from '../../utils/stats';
import { combineDateKeyAndTime, createRecordId, formatTimeHHMM, toDateKey } from '../../utils/time';
import { BottomSheet } from './BottomSheet';

interface FeedingModalProps {
  open: boolean;
  dateKey: string;
  settings: AppSettings;
  defaultFeedingMode: FeedingMode;
  lastBreastSide?: FeedingSide;
  feedingDefaults?: FeedingDefaults;
  editingRecord?: FeedingRecord | null;
  activeTimer: ActiveTimer | null;
  onStartBreastTimer: (side: 'left' | 'right') => void;
  onSave: (record: FeedingRecord) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onClose: () => void;
}

const MILK_PRESETS = [30, 60, 90, 120, 150];
const ELDER_MILK_PRESETS = [30, 60, 90, 120, 150, 180];
const DURATION_PRESETS = [10, 15, 20, 30];
const TAG_OPTIONS: FeedingTag[] = ['拍嗝顺畅', '轻微溢奶', '吐奶'];

interface EditableBreastSegment {
  side: 'left' | 'right';
  startStr: string;
  endStr: string;
}

const SUBTYPE_HINTS: Record<FeedingSubType, string> = {
  formula: '奶粉冲调',
  breast_bottle: '奶瓶喝母乳',
  breast_direct: '直接喂奶',
  water: '喝温开水',
  pumping: '吸奶器吸出',
};

export const FeedingModal: React.FC<FeedingModalProps> = ({
  open,
  dateKey,
  settings,
  defaultFeedingMode,
  lastBreastSide,
  feedingDefaults,
  editingRecord,
  activeTimer,
  onStartBreastTimer,
  onSave,
  onDelete,
  onClose,
}) => {
  const recommended = nextRecommendedSide(lastBreastSide);

  const [subType, setSubType] = useState<FeedingSubType>('formula');
  const [side, setSide] = useState<FeedingSide>('left');
  const [breastSegments, setBreastSegments] = useState<EditableBreastSegment[]>([
    { side: 'left', startStr: '12:00', endStr: '12:15' },
  ]);
  const [amountMl, setAmountMl] = useState<number>(90);
  const [amountTouched, setAmountTouched] = useState<boolean>(false);
  const [tags, setTags] = useState<FeedingTag[]>([]);
  const [timeStr, setTimeStr] = useState<string>('12:00');
  const [note, setNote] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [elderStep, setElderStep] = useState<1 | 2>(1);
  const [showMoreOptions, setShowMoreOptions] = useState(false);

  const isElderWizard = Boolean(settings.elderMode) && !editingRecord;

  const getDefaultAmount = (st: FeedingSubType): number => {
    if (st === 'water') return feedingDefaults?.amountBySubType.water ?? 30;
    if (st === 'pumping') return feedingDefaults?.amountBySubType.pumping ?? 90;
    if (st === 'formula') {
      return (
        feedingDefaults?.amountBySubType.formula ??
        feedingDefaults?.amountBySubType.breast_bottle ??
        90
      );
    }
    if (st === 'breast_bottle') {
      return (
        feedingDefaults?.amountBySubType.breast_bottle ??
        feedingDefaults?.amountBySubType.formula ??
        90
      );
    }
    return 90;
  };

  const getDefaultBreastDuration = (): number =>
    feedingDefaults?.lastBreastDurationMin ?? 15;

  useEffect(() => {
    if (!open) return;
    setElderStep(1);
    setShowMoreOptions(false);
    setAmountTouched(false);
    const now = Date.now();
    const defaultDur = feedingDefaults?.lastBreastDurationMin ?? 15;
    if (editingRecord) {
      setSubType(editingRecord.subType);
      setSide(editingRecord.side || recommended);
      if (editingRecord.subType === 'breast_direct') {
        if (editingRecord.segments && editingRecord.segments.length > 0) {
          setBreastSegments(
            editingRecord.segments.map((seg) => ({
              side: seg.side,
              startStr: formatTimeHHMM(seg.startTime),
              endStr: formatTimeHHMM(seg.endTime),
            })),
          );
        } else {
          const startTs = editingRecord.startTime ?? editingRecord.timestamp;
          const endTs =
            editingRecord.endTime ?? startTs + (editingRecord.durationMin || 15) * 60000;
          setBreastSegments([
            {
              side: editingRecord.side === 'right' ? 'right' : 'left',
              startStr: formatTimeHHMM(startTs),
              endStr: formatTimeHHMM(endTs),
            },
          ]);
        }
      } else {
        setBreastSegments([
          {
            side: recommended,
            startStr: formatTimeHHMM(now - defaultDur * 60000),
            endStr: formatTimeHHMM(now),
          },
        ]);
      }
      setAmountMl(editingRecord.amountMl || 90);
      setTags(editingRecord.tags || []);
      setTimeStr(formatTimeHHMM(editingRecord.timestamp));
      setNote(editingRecord.note || '');
    } else {
      const initialSub: FeedingSubType =
        feedingDefaults?.lastSubType ??
        (defaultFeedingMode === 'breast' ? 'breast_direct' : 'formula');
      setSubType(initialSub);
      setSide(
        initialSub === 'pumping'
          ? (feedingDefaults?.lastPumpingSide ?? 'both')
          : recommended,
      );
      setBreastSegments([
        {
          side: recommended,
          startStr: formatTimeHHMM(now - defaultDur * 60000),
          endStr: formatTimeHHMM(now),
        },
      ]);
      setAmountMl(getDefaultAmount(initialSub));
      setTags([]);
      setTimeStr(formatTimeHHMM(now));
      setNote('');
    }
  }, [open, editingRecord, defaultFeedingMode, recommended, feedingDefaults]);

  const updateAmountMl = (next: number | ((prev: number) => number)) => {
    setAmountTouched(true);
    setAmountMl(next);
  };

  const handleSelectSubType = (nextSub: FeedingSubType, advanceElderStep = false) => {
    setSubType(nextSub);
    if (!editingRecord) {
      if (advanceElderStep || !amountTouched) {
        setAmountMl(getDefaultAmount(nextSub));
        if (advanceElderStep) {
          setAmountTouched(false);
        }
      }
      if (nextSub === 'pumping' && feedingDefaults?.lastPumpingSide) {
        setSide(feedingDefaults.lastPumpingSide);
      }
    }
    if (advanceElderStep) {
      setElderStep(2);
    }
  };

  const targetDateKey = editingRecord ? editingRecord.dateKey : dateKey;

  const resolveSegment = (seg: EditableBreastSegment): BreastFeedingSegment => {
    const startTime = combineDateKeyAndTime(targetDateKey, seg.startStr);
    let endTime = combineDateKeyAndTime(targetDateKey, seg.endStr);
    if (endTime < startTime) {
      endTime += 86400000;
    }
    return {
      side: seg.side,
      startTime,
      endTime,
      durationMin: computeSleepDurationMinutes(startTime, endTime),
    };
  };

  const resolvedBreastSegments = breastSegments.map(resolveSegment);
  const totalBreastMinutes = resolvedBreastSegments.reduce((sum, seg) => sum + seg.durationMin, 0);

  const updateSegment = (idx: number, patch: Partial<EditableBreastSegment>) => {
    setBreastSegments((prev) =>
      prev.map((seg, i) => (i === idx ? { ...seg, ...patch } : seg)),
    );
  };

  const removeSegment = (idx: number) => {
    setBreastSegments((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const addNextSideSegment = () => {
    const defaultDur = getDefaultBreastDuration();
    setBreastSegments((prev) => {
      const last = prev[prev.length - 1];
      if (!last) {
        const now = Date.now();
        return [
          {
            side: recommended,
            startStr: formatTimeHHMM(now - defaultDur * 60000),
            endStr: formatTimeHHMM(now),
          },
        ];
      }
      const nextSide = last.side === 'left' ? 'right' : 'left';
      const lastEndTs = combineDateKeyAndTime(targetDateKey, last.endStr);
      const nextEndTs = Math.max(Date.now(), lastEndTs + defaultDur * 60000);
      return [
        ...prev,
        {
          side: nextSide,
          startStr: last.endStr,
          endStr: formatTimeHHMM(nextEndTs),
        },
      ];
    });
  };

  const applyDurationPresetToLastSegment = (minutes: number) => {
    setBreastSegments((prev) => {
      if (prev.length === 0) return prev;
      const lastIdx = prev.length - 1;
      const last = prev[lastIdx];
      const endTs = combineDateKeyAndTime(targetDateKey, last.endStr);
      const startStr = formatTimeHHMM(endTs - minutes * 60000);
      return prev.map((seg, i) => (i === lastIdx ? { ...seg, startStr } : seg));
    });
  };

  const subTypes: { key: FeedingSubType; label: string }[] = [
    { key: 'breast_direct', label: '母乳亲喂' },
    { key: 'breast_bottle', label: '瓶喂母乳' },
    { key: 'formula', label: '配方奶' },
    ...(settings.enableWater ? [{ key: 'water' as const, label: '喂水' }] : []),
    ...(settings.enablePumping ? [{ key: 'pumping' as const, label: '吸奶' }] : []),
  ];

  const toggleTag = (t: FeedingTag) => {
    setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (subType === 'breast_direct') {
        const segments = resolvedBreastSegments;
        const firstStart = segments[0].startTime;
        const lastEnd = segments[segments.length - 1].endTime;
        const sides = new Set(segments.map((s) => s.side));
        const resolvedSide: FeedingSide = sides.size > 1 ? 'both' : segments[0].side;
        const record: FeedingRecord = {
          id: editingRecord ? editingRecord.id : createRecordId('feed'),
          type: 'feeding',
          subType: 'breast_direct',
          side: resolvedSide,
          startTime: firstStart,
          endTime: lastEnd,
          durationMin: totalBreastMinutes,
          segments,
          timestamp: firstStart,
          dateKey: toDateKey(firstStart),
          ...(tags.length > 0 ? { tags } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        };
        await onSave(record);
        onClose();
        return;
      }

      const timestamp = combineDateKeyAndTime(targetDateKey, timeStr);
      const record: FeedingRecord = {
        id: editingRecord ? editingRecord.id : createRecordId('feed'),
        type: 'feeding',
        subType,
        timestamp,
        dateKey: toDateKey(timestamp),
        amountMl: Math.max(5, Number(amountMl) || 5),
        ...(subType === 'pumping' ? { side } : {}),
        ...(tags.length > 0 ? { tags } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      };
      await onSave(record);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const activeSubTypeLabel = subTypes.find((st) => st.key === subType)?.label ?? '喂养';
  const inheritedAmount =
    !editingRecord && subType !== 'breast_direct'
      ? feedingDefaults?.amountBySubType[subType]
      : undefined;

  return (
    <BottomSheet
      open={open}
      title={editingRecord ? '编辑喂养记录' : '记喂养'}
      onClose={onClose}
    >
      {isElderWizard ? (
        <div className="space-y-4">
          {elderStep === 1 ? (
            <>
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-[#E07A5F]">第 1 步 / 共 2 步</div>
                <h3 className="text-lg font-bold text-stone-800 dark:text-stone-100">
                  这次喂的是什么？
                </h3>
              </div>

              <div className="space-y-2.5">
                {subTypes.map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => handleSelectSubType(st.key, true)}
                    className={`w-full px-4 py-4 rounded-2xl border text-left flex items-center justify-between gap-3 active:scale-[0.99] transition-transform ${
                      subType === st.key
                        ? 'bg-[#FCECE6] dark:bg-[#E07A5F]/20 border-[#E07A5F] text-stone-800 dark:text-stone-100'
                        : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-100'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-base font-bold">{st.label}</div>
                      <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                        {SUBTYPE_HINTS[st.key]}
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#E07A5F] shrink-0" />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setElderStep(1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 text-xs font-semibold text-stone-700 dark:text-stone-200"
                >
                  <ChevronLeft className="w-4 h-4" />
                  重选类型
                </button>
                <span className="text-[11px] font-semibold text-[#E07A5F]">
                  第 2 步 / 共 2 步 · {activeSubTypeLabel}
                </span>
              </div>

              {subType !== 'breast_direct' ? (
                <div className="space-y-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-lg font-bold text-stone-800 dark:text-stone-100">
                      {subType === 'pumping' ? '吸出了多少毫升？' : '喝了多少毫升？'}
                    </h3>
                    {inheritedAmount !== undefined && (
                      <span className="text-[11px] text-stone-500 dark:text-stone-400 shrink-0">
                        上次 {inheritedAmount} ml
                      </span>
                    )}
                  </div>

                  {subType === 'pumping' && (
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { val: 'left', label: '左侧' },
                          { val: 'right', label: '右侧' },
                          { val: 'both', label: '双侧' },
                        ] as const
                      ).map((s) => (
                        <button
                          key={s.val}
                          type="button"
                          onClick={() => setSide(s.val)}
                          className={`py-3 rounded-2xl text-sm font-bold border ${
                            side === s.val
                              ? 'bg-[#FCECE6] dark:bg-[#E07A5F]/20 border-[#E07A5F] text-[#C85A3F] dark:text-[#F4A28C]'
                              : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="rounded-2xl bg-[#FCECE6]/50 dark:bg-[#E07A5F]/10 border border-[#E07A5F]/30 p-3.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => updateAmountMl((v) => Math.max(5, v - 10))}
                      className="px-4 py-3 rounded-xl bg-white dark:bg-[#1E1E24] border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-100 text-base font-bold"
                    >
                      -10
                    </button>
                    <div className="text-center">
                      <div className="text-xl font-bold text-[#E07A5F] tabular-nums">
                        {amountMl} ml
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateAmountMl((v) => Math.min(500, v + 10))}
                      className="px-4 py-3 rounded-xl bg-white dark:bg-[#1E1E24] border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-100 text-base font-bold"
                    >
                      +10
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    {ELDER_MILK_PRESETS.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => updateAmountMl(v)}
                        className={`py-3 rounded-2xl text-sm font-bold border transition-colors ${
                          amountMl === v
                            ? 'bg-[#E07A5F] text-white border-[#E07A5F]'
                            : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200'
                        }`}
                      >
                        {v} ml
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-stone-800 dark:text-stone-100">
                      开始吸奶计时，或补录起止时间
                    </h3>
                    {lastBreastSide && (
                      <p className="text-xs text-[#E07A5F] font-semibold">
                        上次喂的是{sideLabel(lastBreastSide)} · 建议先吸{sideLabel(recommended)}
                      </p>
                    )}
                  </div>

                  {activeTimer?.type !== 'breast_direct' && (
                    <div className="rounded-2xl bg-[#FCECE6]/60 dark:bg-[#E07A5F]/15 border border-[#E07A5F]/40 p-3.5 space-y-2.5">
                      <div className="text-xs font-bold text-[#C85A3F] dark:text-[#F4A28C]">
                        刚吸上？点一下开始记时间（喝完可随时换边）
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        {(['left', 'right'] as const).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => {
                              onStartBreastTimer(s);
                              onClose();
                            }}
                            className={`py-3.5 px-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-1.5 border ${
                              s === recommended
                                ? 'bg-[#E07A5F] border-[#E07A5F] text-white shadow-xs'
                                : 'bg-white dark:bg-[#1E1E24] border-[#E07A5F]/40 text-[#C85A3F] dark:text-[#F4A28C]'
                            }`}
                          >
                            <Play className="w-4 h-4 shrink-0" />
                            <span>开始吸{sideLabel(s)}</span>
                            {s === recommended && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/20">
                                推荐
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                        已经喂完了？记每侧开始/结束时间
                      </span>
                      <span className="text-xs font-bold text-[#E07A5F]">
                        共 {totalBreastMinutes} 分钟
                      </span>
                    </div>

                    {breastSegments.map((seg, idx) => {
                      const resolved = resolvedBreastSegments[idx];
                      return (
                        <div
                          key={idx}
                          className="rounded-2xl bg-stone-50 dark:bg-stone-900/70 border border-stone-200 dark:border-stone-700 p-3.5 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-stone-700 dark:text-stone-200">
                              第 {idx + 1} 段 · {resolved.durationMin} 分钟
                            </span>
                            {breastSegments.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeSegment(idx)}
                                className="p-1.5 rounded-lg text-stone-400 hover:text-red-500"
                                aria-label="删除此段"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            {(['left', 'right'] as const).map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => updateSegment(idx, { side: s })}
                                className={`py-2.5 rounded-xl text-sm font-bold border ${
                                  seg.side === s
                                    ? 'bg-[#FCECE6] dark:bg-[#E07A5F]/20 border-[#E07A5F] text-[#C85A3F] dark:text-[#F4A28C]'
                                    : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                                }`}
                              >
                                {sideLabel(s)}
                              </button>
                            ))}
                          </div>

                          <div className="grid grid-cols-2 gap-2.5">
                            <div className="min-w-0">
                              <label className="block text-[11px] text-stone-500 dark:text-stone-400 mb-1">
                                开始时间
                              </label>
                              <input
                                type="time"
                                value={seg.startStr}
                                onChange={(e) => updateSegment(idx, { startStr: e.target.value })}
                                className="w-full min-w-0 px-2.5 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100"
                              />
                            </div>
                            <div className="min-w-0">
                              <label className="block text-[11px] text-stone-500 dark:text-stone-400 mb-1">
                                喝完时间
                              </label>
                              <input
                                type="time"
                                value={seg.endStr}
                                onChange={(e) => updateSegment(idx, { endStr: e.target.value })}
                                className="w-full min-w-0 px-2.5 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    <button
                      type="button"
                      onClick={addNextSideSegment}
                      className="w-full py-3 rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 text-xs font-bold text-stone-600 dark:text-stone-300 flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      添加换边记录（换另一侧继续）
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="w-full py-4 rounded-2xl bg-[#E07A5F] hover:bg-[#cf6b50] text-white font-bold text-base shadow-xs disabled:opacity-60"
              >
                {saving ? '保存中...' : '确认保存'}
              </button>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowMoreOptions((prev) => !prev)}
                  className="w-full py-2.5 px-3 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 text-xs font-semibold text-stone-600 dark:text-stone-300 flex items-center justify-between gap-2"
                >
                  <span>
                    {subType === 'breast_direct'
                      ? '补充细节（可选）'
                      : `改时间 / 补充细节（可选）${!showMoreOptions ? ` · 当前 ${timeStr}` : ''}`}
                  </span>
                  {showMoreOptions ? (
                    <ChevronUp className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  )}
                </button>

                {showMoreOptions && (
                  <div className="mt-3 space-y-3 rounded-2xl bg-stone-50 dark:bg-stone-900/70 p-3.5 border border-stone-200/80 dark:border-stone-800">
                    {subType !== 'breast_direct' && (
                      <div>
                        <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                          时间
                        </label>
                        <input
                          type="time"
                          value={timeStr}
                          onChange={(e) => setTimeStr(e.target.value)}
                          className="w-full min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100"
                        />
                      </div>
                    )}

                    {subType !== 'pumping' && (
                      <div>
                        <span className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1.5">
                          状态标签（可选）
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {TAG_OPTIONS.map((tag) => {
                            const active = tags.includes(tag);
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => toggleTag(tag)}
                                className={`px-3 py-2 rounded-full text-xs font-semibold border ${
                                  active
                                    ? 'bg-amber-100 dark:bg-amber-900/50 border-amber-400 text-amber-800 dark:text-amber-200'
                                    : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                                }`}
                              >
                                {tag}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                        备注（可选）
                      </label>
                      <input
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="如：吃得香、边吃边睡..."
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100"
                      />
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
        {/* SubType Tabs */}
        <div className="flex flex-wrap gap-2">
          {subTypes.map((st) => (
            <button
              key={st.key}
              type="button"
              onClick={() => handleSelectSubType(st.key, false)}
              className={`px-3.5 py-2 rounded-2xl text-xs font-semibold border transition-colors ${
                subType === st.key
                  ? 'bg-[#E07A5F] border-[#E07A5F] text-white'
                  : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        {/* Direct Breastfeeding Controls */}
        {subType === 'breast_direct' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                实时计时（边喂边记）
              </span>
              {lastBreastSide && (
                <span className="text-[11px] text-[#E07A5F] font-medium">
                  上次喂了{sideLabel(lastBreastSide)} · 建议先{sideLabel(recommended)}
                </span>
              )}
            </div>

            {!editingRecord && activeTimer?.type !== 'breast_direct' && (
              <div className="grid grid-cols-2 gap-2">
                {(['left', 'right'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      onStartBreastTimer(s);
                      onClose();
                    }}
                    className={`py-2.5 px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                      s === recommended
                        ? 'border-[#E07A5F] bg-[#FCECE6]/70 dark:bg-[#E07A5F]/20 text-[#C85A3F] dark:text-[#F4A28C]'
                        : 'border-dashed border-[#E07A5F]/50 bg-[#FCECE6]/30 dark:bg-[#E07A5F]/10 text-[#C85A3F] dark:text-[#F4A28C]'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5 shrink-0" />
                    <span>开始{sideLabel(s)}计时</span>
                    {s === recommended && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#E07A5F] text-white">
                        推荐
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                  {editingRecord ? '调整喂养时段' : '或补录开始/结束时间'}
                </span>
                <span className="text-xs font-bold text-[#E07A5F]">
                  合计 {totalBreastMinutes} 分钟
                </span>
              </div>

              {breastSegments.map((seg, idx) => {
                const resolved = resolvedBreastSegments[idx];
                return (
                  <div
                    key={idx}
                    className="rounded-2xl bg-stone-50 dark:bg-stone-900/70 border border-stone-200/80 dark:border-stone-800 p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex rounded-xl bg-white dark:bg-stone-800 p-0.5 border border-stone-200 dark:border-stone-700">
                        {(['left', 'right'] as const).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => updateSegment(idx, { side: s })}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                              seg.side === s
                                ? 'bg-[#E07A5F] text-white'
                                : 'text-stone-600 dark:text-stone-300'
                            }`}
                          >
                            {sideLabel(s)}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-stone-600 dark:text-stone-300 tabular-nums">
                          {resolved.durationMin} 分钟
                        </span>
                        {breastSegments.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeSegment(idx)}
                            className="p-1 rounded-lg text-stone-400 hover:text-red-500"
                            aria-label="删除此段"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="min-w-0">
                        <label className="block text-[11px] text-stone-500 dark:text-stone-400 mb-1">
                          开始时间
                        </label>
                        <input
                          type="time"
                          value={seg.startStr}
                          onChange={(e) => updateSegment(idx, { startStr: e.target.value })}
                          className="w-full min-w-0 h-9 px-2.5 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100"
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="block text-[11px] text-stone-500 dark:text-stone-400 mb-1">
                          结束时间
                        </label>
                        <input
                          type="time"
                          value={seg.endStr}
                          onChange={(e) => updateSegment(idx, { endStr: e.target.value })}
                          className="w-full min-w-0 h-9 px-2.5 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-stone-400 mr-1">快捷调整最后一段:</span>
                {DURATION_PRESETS.map((m) => {
                  const lastResolved = resolvedBreastSegments[resolvedBreastSegments.length - 1];
                  const active = lastResolved?.durationMin === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => applyDurationPresetToLastSegment(m)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-medium border ${
                        active
                          ? 'bg-stone-800 dark:bg-stone-100 text-white dark:text-stone-900 border-transparent'
                          : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      {m}分
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={addNextSideSegment}
                className="w-full py-2 rounded-xl border border-dashed border-stone-300 dark:border-stone-700 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:border-[#E07A5F] hover:text-[#E07A5F] flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                添加另一侧（换边记录）
              </button>
            </div>
          </div>
        )}

        {/* Bottle / Formula / Water / Pumping Volume */}
        {subType !== 'breast_direct' && (
          <div className="space-y-3">
            {subType === 'pumping' && (
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { val: 'left', label: '左侧' },
                    { val: 'right', label: '右侧' },
                    { val: 'both', label: '双侧' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.val}
                    type="button"
                    onClick={() => setSide(s.val)}
                    className={`py-2 rounded-xl text-xs font-medium border ${
                      side === s.val
                        ? 'bg-[#FCECE6] dark:bg-[#E07A5F]/20 border-[#E07A5F] text-[#C85A3F] dark:text-[#F4A28C]'
                        : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                  {subType === 'water' ? '饮水量 (ml)' : subType === 'pumping' ? '吸出奶量 (ml)' : '喂奶量 (ml)'}
                </span>
                <div className="flex items-baseline gap-2">
                  {inheritedAmount !== undefined && (
                    <span className="text-[11px] text-stone-400">上次 {inheritedAmount} ml</span>
                  )}
                  <span className="text-lg font-bold text-[#E07A5F]">{amountMl} ml</span>
                </div>
              </div>
              <div className="grid grid-cols-5 gap-1.5 mb-2.5">
                {MILK_PRESETS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => updateAmountMl(v)}
                    className={`py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      amountMl === v
                        ? 'bg-[#E07A5F] text-white border-[#E07A5F]'
                        : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateAmountMl((v) => Math.max(5, v - 10))}
                  className="px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 text-sm font-bold"
                >
                  -10
                </button>
                <input
                  type="number"
                  min={5}
                  max={500}
                  step={5}
                  value={amountMl}
                  onChange={(e) => updateAmountMl(Number(e.target.value))}
                  className="flex-1 py-2 px-3 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-center text-sm font-semibold text-stone-800 dark:text-stone-100"
                />
                <button
                  type="button"
                  onClick={() => updateAmountMl((v) => Math.min(500, v + 10))}
                  className="px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 text-sm font-bold"
                >
                  +10
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tags */}
        {subType !== 'pumping' && (
          <div>
            <span className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1.5">
              状态标签（可选）
            </span>
            <div className="flex flex-wrap gap-2">
              {TAG_OPTIONS.map((tag) => {
                const active = tags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border ${
                      active
                        ? 'bg-amber-100 dark:bg-amber-900/50 border-amber-400 text-amber-800 dark:text-amber-200'
                        : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Time & Note */}
        <div
          className={
            subType === 'breast_direct'
              ? ''
              : 'grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-2.5 items-end'
          }
        >
          {subType !== 'breast_direct' && (
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                时间
              </label>
              <input
                type="time"
                value={timeStr}
                onChange={(e) => setTimeStr(e.target.value)}
                className="w-full min-w-0 h-10 px-2.5 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100"
              />
            </div>
          )}
          <div className="min-w-0">
            <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
              备注（可选）
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="如：吃得香、边吃边睡..."
              className="w-full min-w-0 h-10 px-3 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center gap-2.5 pt-1">
          {editingRecord && onDelete && (
            <button
              type="button"
              onClick={async () => {
                await onDelete(editingRecord.id);
                onClose();
              }}
              className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 hover:bg-red-100"
              aria-label="删除记录"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="flex-1 py-3 rounded-2xl bg-[#E07A5F] hover:bg-[#cf6b50] text-white font-semibold text-sm shadow-xs disabled:opacity-60"
          >
            {saving ? '保存中...' : '保存喂养记录'}
          </button>
        </div>
        </div>
      )}
    </BottomSheet>
  );
};

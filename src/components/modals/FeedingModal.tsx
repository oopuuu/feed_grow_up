import React, { useEffect, useState } from 'react';
import { Play, Trash2 } from 'lucide-react';
import type {
  ActiveTimer,
  AppSettings,
  FeedingMode,
  FeedingRecord,
  FeedingSide,
  FeedingSubType,
  FeedingTag,
} from '../../types/baby';
import { nextRecommendedSide, sideLabel } from '../../utils/stats';
import { combineDateKeyAndTime, createRecordId, formatTimeHHMM, toDateKey } from '../../utils/time';
import { BottomSheet } from './BottomSheet';

interface FeedingModalProps {
  open: boolean;
  dateKey: string;
  settings: AppSettings;
  defaultFeedingMode: FeedingMode;
  lastBreastSide?: FeedingSide;
  editingRecord?: FeedingRecord | null;
  activeTimer: ActiveTimer | null;
  onStartBreastTimer: (side: 'left' | 'right') => void;
  onSave: (record: FeedingRecord) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onClose: () => void;
}

const MILK_PRESETS = [30, 60, 90, 120, 150];
const DURATION_PRESETS = [10, 15, 20, 30];
const TAG_OPTIONS: FeedingTag[] = ['拍嗝顺畅', '轻微溢奶', '吐奶'];

export const FeedingModal: React.FC<FeedingModalProps> = ({
  open,
  dateKey,
  settings,
  defaultFeedingMode,
  lastBreastSide,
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
  const [durationMin, setDurationMin] = useState<number>(15);
  const [amountMl, setAmountMl] = useState<number>(90);
  const [tags, setTags] = useState<FeedingTag[]>([]);
  const [timeStr, setTimeStr] = useState<string>('12:00');
  const [note, setNote] = useState<string>('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingRecord) {
      setSubType(editingRecord.subType);
      setSide(editingRecord.side || recommended);
      setDurationMin(editingRecord.durationMin || 15);
      setAmountMl(editingRecord.amountMl || 90);
      setTags(editingRecord.tags || []);
      setTimeStr(formatTimeHHMM(editingRecord.timestamp));
      setNote(editingRecord.note || '');
    } else {
      const initialSub: FeedingSubType =
        defaultFeedingMode === 'breast'
          ? 'breast_direct'
          : defaultFeedingMode === 'formula'
            ? 'formula'
            : 'formula';
      setSubType(initialSub);
      setSide(recommended);
      setDurationMin(15);
      setAmountMl(90);
      setTags([]);
      setTimeStr(formatTimeHHMM(Date.now()));
      setNote('');
    }
  }, [open, editingRecord, defaultFeedingMode, recommended]);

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
      const targetDateKey = editingRecord ? editingRecord.dateKey : dateKey;
      const timestamp = combineDateKeyAndTime(targetDateKey, timeStr);
      const record: FeedingRecord = {
        id: editingRecord ? editingRecord.id : createRecordId('feed'),
        type: 'feeding',
        subType,
        timestamp,
        dateKey: toDateKey(timestamp),
        ...(subType === 'breast_direct'
          ? { side, durationMin: Math.max(1, Number(durationMin) || 1) }
          : {
              amountMl: Math.max(5, Number(amountMl) || 5),
              ...(subType === 'pumping' ? { side } : {}),
            }),
        ...(tags.length > 0 ? { tags } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      };
      await onSave(record);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      title={editingRecord ? '编辑喂养记录' : '记喂养'}
      onClose={onClose}
    >
      <div className="space-y-4">
        {/* SubType Tabs */}
        <div className="flex flex-wrap gap-2">
          {subTypes.map((st) => (
            <button
              key={st.key}
              type="button"
              onClick={() => setSubType(st.key)}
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
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                喂养侧别
              </span>
              {lastBreastSide && (
                <span className="text-[11px] text-[#E07A5F] font-medium">
                  上次喂的是{sideLabel(lastBreastSide)} · 建议优先{sideLabel(recommended)}
                </span>
              )}
            </div>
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
                  className={`py-2.5 rounded-2xl text-sm font-semibold border transition-colors ${
                    side === s.val
                      ? 'bg-[#FCECE6] dark:bg-[#E07A5F]/20 border-[#E07A5F] text-[#C85A3F] dark:text-[#F4A28C]'
                      : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {!editingRecord && activeTimer?.type !== 'breast_direct' && side !== 'both' && (
              <button
                type="button"
                onClick={() => {
                  onStartBreastTimer(side);
                  onClose();
                }}
                className="w-full py-2.5 rounded-2xl border border-dashed border-[#E07A5F] bg-[#FCECE6]/50 dark:bg-[#E07A5F]/10 text-[#C85A3F] dark:text-[#F4A28C] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#FCECE6]"
              >
                <Play className="w-3.5 h-3.5" />
                现在开始{sideLabel(side)}亲喂实时计时
              </button>
            )}

            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1.5">
                或手动填写时长（分钟）
              </label>
              <div className="flex items-center gap-2">
                {DURATION_PRESETS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDurationMin(m)}
                    className={`px-3 py-2 rounded-xl text-xs font-medium border ${
                      durationMin === m
                        ? 'bg-stone-800 dark:bg-stone-100 text-white dark:text-stone-900 border-transparent'
                        : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {m}分
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={durationMin}
                  onChange={(e) => setDurationMin(Number(e.target.value))}
                  className="w-20 px-2.5 py-2 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-sm text-center text-stone-800 dark:text-stone-100"
                />
              </div>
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
                <span className="text-lg font-bold text-[#E07A5F]">{amountMl} ml</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5 mb-2.5">
                {MILK_PRESETS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setAmountMl(v)}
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
                  onClick={() => setAmountMl((v) => Math.max(5, v - 10))}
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
                  onChange={(e) => setAmountMl(Number(e.target.value))}
                  className="flex-1 py-2 px-3 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-center text-sm font-semibold text-stone-800 dark:text-stone-100"
                />
                <button
                  type="button"
                  onClick={() => setAmountMl((v) => Math.min(500, v + 10))}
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
        <div className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-2.5 items-end">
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
    </BottomSheet>
  );
};

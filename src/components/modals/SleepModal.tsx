import React, { useEffect, useState } from 'react';
import { Moon, Trash2 } from 'lucide-react';
import type { ActiveTimer, SleepRecord } from '../../types/baby';
import { computeSleepDurationMinutes } from '../../utils/stats';
import {
  combineDateKeyAndTime,
  createRecordId,
  formatDurationMin,
  formatTimeHHMM,
  toDateKey,
} from '../../utils/time';
import { BottomSheet } from './BottomSheet';

interface SleepModalProps {
  open: boolean;
  dateKey: string;
  editingRecord?: SleepRecord | null;
  activeTimer: ActiveTimer | null;
  onStartSleepTimer: () => void;
  onSave: (record: SleepRecord) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onClose: () => void;
}

export const SleepModal: React.FC<SleepModalProps> = ({
  open,
  dateKey,
  editingRecord,
  activeTimer,
  onStartSleepTimer,
  onSave,
  onDelete,
  onClose,
}) => {
  const [startStr, setStartStr] = useState('12:00');
  const [endStr, setEndStr] = useState('13:30');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingRecord) {
      setStartStr(formatTimeHHMM(editingRecord.startTime));
      setEndStr(formatTimeHHMM(editingRecord.endTime));
      setNote(editingRecord.note || '');
    } else {
      const now = Date.now();
      setStartStr(formatTimeHHMM(now - 60 * 60000));
      setEndStr(formatTimeHHMM(now));
      setNote('');
    }
  }, [open, editingRecord]);

  const targetDateKey = editingRecord ? editingRecord.dateKey : dateKey;
  const startTs = combineDateKeyAndTime(targetDateKey, startStr);
  let endTs = combineDateKeyAndTime(targetDateKey, endStr);
  const crossesMidnight = endTs < startTs;
  if (crossesMidnight) {
    endTs += 86400000;
  }
  const previewDuration = computeSleepDurationMinutes(startTs, endTs);

  const handleSave = async () => {
    setSaving(true);
    try {
      const record: SleepRecord = {
        id: editingRecord ? editingRecord.id : createRecordId('sleep'),
        type: 'sleep',
        startTime: startTs,
        endTime: endTs,
        durationMin: previewDuration,
        timestamp: startTs,
        dateKey: toDateKey(startTs),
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
      title={editingRecord ? '编辑睡眠记录' : '记睡眠'}
      onClose={onClose}
    >
      <div className="space-y-4">
        {!editingRecord && activeTimer?.type !== 'sleep' && (
          <button
            type="button"
            onClick={() => {
              onStartSleepTimer();
              onClose();
            }}
            className="w-full py-3.5 rounded-2xl bg-indigo-500 hover:bg-indigo-600 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-xs"
          >
            <Moon className="w-4 h-4" />
            宝宝刚睡着 · 立即开始睡眠计时
          </button>
        )}

        <div className="rounded-2xl bg-stone-50 dark:bg-stone-900/70 border border-stone-200/70 dark:border-stone-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-600 dark:text-stone-300">
              {editingRecord ? '调整起止时间' : '或手动补录一段睡眠'}
            </span>
            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
              时长约 {formatDurationMin(previewDuration)}
              {crossesMidnight ? '（跨午夜）' : ''}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label className="block text-[11px] text-stone-500 dark:text-stone-400 mb-1">
                入睡时间
              </label>
              <input
                type="time"
                value={startStr}
                onChange={(e) => setStartStr(e.target.value)}
                className="w-full min-w-0 h-10 px-3 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-sm font-medium text-stone-800 dark:text-stone-100"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] text-stone-500 dark:text-stone-400 mb-1">
                醒来时间
              </label>
              <input
                type="time"
                value={endStr}
                onChange={(e) => setEndStr(e.target.value)}
                className="w-full min-w-0 h-10 px-3 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-sm font-medium text-stone-800 dark:text-stone-100"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
            备注（可选）
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="如：自主入睡、中途接觉一次..."
            className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100"
          />
        </div>

        <div className="flex items-center gap-2.5">
          {editingRecord && onDelete && (
            <button
              type="button"
              onClick={async () => {
                await onDelete(editingRecord.id);
                onClose();
              }}
              className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400"
              aria-label="删除记录"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="flex-1 py-3 rounded-2xl bg-stone-800 dark:bg-stone-100 text-white dark:text-stone-900 font-semibold text-sm disabled:opacity-60"
          >
            {saving ? '保存中...' : '保存睡眠段'}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
};

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import type {
  DiaperRecord,
  DiaperType,
  PoopAmount,
  PoopColor,
  PoopTexture,
} from '../../types/baby';
import { combineDateKeyAndTime, createRecordId, formatTimeHHMM, toDateKey } from '../../utils/time';
import { BottomSheet } from './BottomSheet';

interface DiaperModalProps {
  open: boolean;
  dateKey: string;
  editingRecord?: DiaperRecord | null;
  onSave: (record: DiaperRecord) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onClose: () => void;
}

const POOP_COLORS: { val: PoopColor; dot: string }[] = [
  { val: '金黄', dot: 'bg-amber-400' },
  { val: '黄绿', dot: 'bg-lime-500' },
  { val: '墨绿', dot: 'bg-emerald-800' },
  { val: '偏褐', dot: 'bg-amber-800' },
  { val: '异常偏白', dot: 'bg-stone-200 border border-stone-400' },
];

const POOP_TEXTURES: PoopTexture[] = ['糊状', '带奶瓣', '偏稀水', '偏干成形'];
const POOP_AMOUNTS: PoopAmount[] = ['少', '中', '多'];

export const DiaperModal: React.FC<DiaperModalProps> = ({
  open,
  dateKey,
  editingRecord,
  onSave,
  onDelete,
  onClose,
}) => {
  const [diaperType, setDiaperType] = useState<DiaperType>('pee');
  const [poopColor, setPoopColor] = useState<PoopColor | undefined>(undefined);
  const [poopTexture, setPoopTexture] = useState<PoopTexture | undefined>(undefined);
  const [poopAmount, setPoopAmount] = useState<PoopAmount | undefined>(undefined);
  const [rashCare, setRashCare] = useState(false);
  const [timeStr, setTimeStr] = useState('12:00');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingRecord) {
      setDiaperType(editingRecord.diaperType);
      setPoopColor(editingRecord.poopColor);
      setPoopTexture(editingRecord.poopTexture);
      setPoopAmount(editingRecord.poopAmount);
      setRashCare(Boolean(editingRecord.rashCare));
      setTimeStr(formatTimeHHMM(editingRecord.timestamp));
      setNote(editingRecord.note || '');
    } else {
      setDiaperType('pee');
      setPoopColor(undefined);
      setPoopTexture(undefined);
      setPoopAmount(undefined);
      setRashCare(false);
      setTimeStr(formatTimeHHMM(Date.now()));
      setNote('');
    }
  }, [open, editingRecord]);

  const showPoopDetails = diaperType === 'poop' || diaperType === 'both';

  const handleSave = async () => {
    setSaving(true);
    try {
      const targetDateKey = editingRecord ? editingRecord.dateKey : dateKey;
      const timestamp = combineDateKeyAndTime(targetDateKey, timeStr);
      const record: DiaperRecord = {
        id: editingRecord ? editingRecord.id : createRecordId('diaper'),
        type: 'diaper',
        diaperType,
        timestamp,
        dateKey: toDateKey(timestamp),
        ...(showPoopDetails && poopColor ? { poopColor } : {}),
        ...(showPoopDetails && poopTexture ? { poopTexture } : {}),
        ...(showPoopDetails && poopAmount ? { poopAmount } : {}),
        ...(rashCare ? { rashCare: true } : {}),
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
      title={editingRecord ? '编辑换尿布' : '记换尿布'}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2.5">
          {(
            [
              { val: 'pee', label: '小便 (嘘嘘)', emoji: '💧' },
              { val: 'poop', label: '大便 (便便)', emoji: '💩' },
              { val: 'both', label: '大小便都有', emoji: '✨' },
            ] as const
          ).map((item) => (
            <button
              key={item.val}
              type="button"
              onClick={() => setDiaperType(item.val)}
              className={`py-3.5 px-2 rounded-2xl border text-center transition-colors ${
                diaperType === item.val
                  ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-500 text-sky-700 dark:text-sky-300'
                  : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
              }`}
            >
              <div className="text-xl mb-1">{item.emoji}</div>
              <div className="text-xs font-semibold">{item.label}</div>
            </button>
          ))}
        </div>

        {showPoopDetails && (
          <div className="space-y-3 rounded-2xl bg-stone-50 dark:bg-stone-900/70 p-3.5 border border-stone-200/70 dark:border-stone-800">
            <div>
              <span className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1.5">
                大便颜色（可选）
              </span>
              <div className="flex flex-wrap gap-2">
                {POOP_COLORS.map((c) => (
                  <button
                    key={c.val}
                    type="button"
                    onClick={() => setPoopColor(poopColor === c.val ? undefined : c.val)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border ${
                      poopColor === c.val
                        ? 'bg-white dark:bg-stone-800 border-sky-500 text-sky-700 dark:text-sky-300'
                        : 'bg-white/70 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    <span className={`w-3 h-3 rounded-full ${c.dot}`} />
                    {c.val}
                  </button>
                ))}
              </div>
              {poopColor === '异常偏白' && (
                <p className="mt-2 text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  持续陶土白/灰白便需警惕胆道问题，请拍照并及时咨询儿科医生。
                </p>
              )}
            </div>

            <div>
              <span className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1.5">
                性状（可选）
              </span>
              <div className="flex flex-wrap gap-2">
                {POOP_TEXTURES.map((tex) => (
                  <button
                    key={tex}
                    type="button"
                    onClick={() => setPoopTexture(poopTexture === tex ? undefined : tex)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border ${
                      poopTexture === tex
                        ? 'bg-white dark:bg-stone-800 border-sky-500 text-sky-700 dark:text-sky-300'
                        : 'bg-white/70 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {tex}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1.5">
                量（可选）
              </span>
              <div className="grid grid-cols-3 gap-2">
                {POOP_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setPoopAmount(poopAmount === amt ? undefined : amt)}
                    className={`py-1.5 rounded-xl text-xs font-medium border ${
                      poopAmount === amt
                        ? 'bg-white dark:bg-stone-800 border-sky-500 text-sky-700 dark:text-sky-300'
                        : 'bg-white/70 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {amt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <label className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-stone-50 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 cursor-pointer">
          <span className="text-xs font-semibold text-stone-700 dark:text-stone-200">
            涂抹了护臀膏 / 护理红屁屁
          </span>
          <input
            type="checkbox"
            checked={rashCare}
            onChange={(e) => setRashCare(e.target.checked)}
            className="w-4 h-4 accent-sky-600"
          />
        </label>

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
              placeholder="如：红屁屁好转..."
              className="w-full min-w-0 h-10 px-3 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100"
            />
          </div>
        </div>

        <div className="flex items-center gap-2.5 pt-1">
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
            className="flex-1 py-3 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-sm shadow-xs disabled:opacity-60"
          >
            {saving ? '保存中...' : '保存换尿布记录'}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
};

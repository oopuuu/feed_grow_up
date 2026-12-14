import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Trash2,
} from 'lucide-react';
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
  elderMode?: boolean;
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
  elderMode = false,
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
  const [elderStep, setElderStep] = useState<1 | 2>(1);
  const [showPoopDetailPicker, setShowPoopDetailPicker] = useState(false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);

  const isElderWizard = Boolean(elderMode) && !editingRecord;

  useEffect(() => {
    if (!open) return;
    setElderStep(1);
    setShowPoopDetailPicker(false);
    setShowMoreOptions(false);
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

  const hasAnyPoopDetail = Boolean(poopColor || poopTexture || poopAmount);

  return (
    <BottomSheet
      open={open}
      title={editingRecord ? '编辑换尿布' : '记换尿布'}
      onClose={onClose}
    >
      {isElderWizard ? (
        <div className="space-y-4">
          {elderStep === 1 ? (
            <>
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                  第 1 步 / 共 2 步
                </div>
                <h3 className="text-lg font-bold text-stone-800 dark:text-stone-100">
                  宝宝这次是？
                </h3>
              </div>

              <div className="space-y-2.5">
                {(
                  [
                    {
                      val: 'pee',
                      label: '小便（嘘嘘）',
                      emoji: '💧',
                      hint: '下一步确认保存',
                    },
                    {
                      val: 'poop',
                      label: '大便（便便）',
                      emoji: '💩',
                      hint: '下一步确认大便情况',
                    },
                    {
                      val: 'both',
                      label: '大小便都有',
                      emoji: '✨',
                      hint: '下一步确认大便情况',
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.val}
                    type="button"
                    onClick={() => {
                      setDiaperType(item.val);
                      setShowPoopDetailPicker(false);
                      setElderStep(2);
                    }}
                    className={`w-full py-4 px-4 rounded-2xl border text-left flex items-center justify-between gap-3 active:scale-[0.99] transition-transform ${
                      diaperType === item.val
                        ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-500 text-stone-800 dark:text-stone-100'
                        : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-100'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-2xl shrink-0">{item.emoji}</span>
                      <div className="min-w-0">
                        <div className="text-base font-bold">{item.label}</div>
                        <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                          {item.hint}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0" />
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
                <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                  第 2 步 / 共 2 步
                </span>
              </div>

              {diaperType === 'pee' ? (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-300/60 dark:border-sky-800 p-4 flex items-center gap-3">
                    <span className="text-2xl shrink-0">💧</span>
                    <div>
                      <div className="text-base font-bold text-stone-800 dark:text-stone-100">
                        这次是：小便（嘘嘘）
                      </div>
                      <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                        时间：{timeStr}
                      </div>
                    </div>
                  </div>

                  <label className="flex items-center justify-between px-4 py-3.5 rounded-2xl bg-stone-50 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 cursor-pointer">
                    <span className="text-sm font-semibold text-stone-700 dark:text-stone-200">
                      涂抹了护臀膏 / 护理红屁屁
                    </span>
                    <input
                      type="checkbox"
                      checked={rashCare}
                      onChange={(e) => setRashCare(e.target.checked)}
                      className="accent-sky-600"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="w-full py-4 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-base shadow-xs disabled:opacity-60"
                  >
                    {saving ? '保存中...' : '确认保存'}
                  </button>
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-stone-800 dark:text-stone-100">
                      大便看着正常吗？
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      已选：{diaperType === 'poop' ? '大便（便便）' : '大小便都有'}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="w-full py-4 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-base shadow-xs disabled:opacity-60"
                  >
                    {saving
                      ? '保存中...'
                      : showPoopDetailPicker && hasAnyPoopDetail
                        ? '保存换尿布记录'
                        : '大便正常，直接保存'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowPoopDetailPicker((prev) => !prev)}
                    className={`w-full py-3.5 px-4 rounded-2xl border text-sm font-bold flex items-center justify-between gap-2 ${
                      showPoopDetailPicker
                        ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-400 text-sky-700 dark:text-sky-300'
                        : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200'
                    }`}
                  >
                    <span>补充颜色 / 性状 / 异常记录</span>
                    {showPoopDetailPicker ? (
                      <ChevronUp className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    )}
                  </button>

                  {showPoopDetailPicker && (
                    <div className="space-y-4 rounded-2xl bg-stone-50 dark:bg-stone-900/70 p-4 border border-stone-200/80 dark:border-stone-800">
                      <div>
                        <span className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-2">
                          大便颜色（可选）
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {POOP_COLORS.map((c) => (
                            <button
                              key={c.val}
                              type="button"
                              onClick={() => setPoopColor(poopColor === c.val ? undefined : c.val)}
                              className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full text-xs font-semibold border ${
                                poopColor === c.val
                                  ? 'bg-white dark:bg-stone-800 border-sky-500 text-sky-700 dark:text-sky-300'
                                  : 'bg-white/70 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                              }`}
                            >
                              <span className={`w-3.5 h-3.5 rounded-full ${c.dot}`} />
                              {c.val}
                            </button>
                          ))}
                        </div>
                        {poopColor === '异常偏白' && (
                          <p className="mt-2.5 text-xs text-red-600 dark:text-red-400 flex items-center gap-1.5 font-semibold">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            持续陶土白/灰白便需警惕胆道问题，请拍照并及时咨询儿科医生。
                          </p>
                        )}
                      </div>

                      <div>
                        <span className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-2">
                          性状（可选）
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          {POOP_TEXTURES.map((tex) => (
                            <button
                              key={tex}
                              type="button"
                              onClick={() => setPoopTexture(poopTexture === tex ? undefined : tex)}
                              className={`py-2.5 px-3 rounded-xl text-xs font-semibold border ${
                                poopTexture === tex
                                  ? 'bg-white dark:bg-stone-800 border-sky-500 text-sky-700 dark:text-sky-300'
                                  : 'bg-white/70 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                              }`}
                            >
                              {tex}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-2">
                          量（可选）
                        </span>
                        <div className="grid grid-cols-3 gap-2">
                          {POOP_AMOUNTS.map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => setPoopAmount(poopAmount === amt ? undefined : amt)}
                              className={`py-2.5 rounded-xl text-xs font-semibold border ${
                                poopAmount === amt
                                  ? 'bg-white dark:bg-stone-800 border-sky-500 text-sky-700 dark:text-sky-300'
                                  : 'bg-white/70 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                              }`}
                            >
                              {amt}
                            </button>
                          ))}
                        </div>
                      </div>

                      <label className="flex items-center justify-between px-3.5 py-3 rounded-2xl bg-white dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700 cursor-pointer">
                        <span className="text-xs font-semibold text-stone-700 dark:text-stone-200">
                          涂抹了护臀膏 / 护理红屁屁
                        </span>
                        <input
                          type="checkbox"
                          checked={rashCare}
                          onChange={(e) => setRashCare(e.target.checked)}
                          className="accent-sky-600"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowMoreOptions((prev) => !prev)}
                  className="w-full py-2.5 px-3 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 text-xs font-semibold text-stone-600 dark:text-stone-300 flex items-center justify-between gap-2"
                >
                  <span>
                    改时间 / 写备注（可选）{!showMoreOptions ? ` · 当前 ${timeStr}` : ''}
                  </span>
                  {showMoreOptions ? (
                    <ChevronUp className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  )}
                </button>

                {showMoreOptions && (
                  <div className="mt-3 space-y-3 rounded-2xl bg-stone-50 dark:bg-stone-900/70 p-3.5 border border-stone-200/80 dark:border-stone-800">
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
                    <div>
                      <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                        备注（可选）
                      </label>
                      <input
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="如：红屁屁好转..."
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
      )}
    </BottomSheet>
  );
};

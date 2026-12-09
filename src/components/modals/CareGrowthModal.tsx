import React, { useEffect, useState } from 'react';
import { AlertCircle, Check, Plus, Trash2 } from 'lucide-react';
import {
  AppSettings,
  BabyRecord,
  CareRecord,
  DEFAULT_CARE_ITEMS,
  GrowthRecord,
  SolidReaction,
  SolidRecord,
} from '../../types/baby';
import { combineDateKeyAndTime, createRecordId, formatTimeHHMM, toDateKey } from '../../utils/time';
import { BottomSheet } from './BottomSheet';

type SubTab = 'care' | 'growth' | 'solid';

interface CareGrowthModalProps {
  open: boolean;
  dateKey: string;
  settings: AppSettings;
  initialTab?: SubTab;
  editingRecord?: CareRecord | GrowthRecord | SolidRecord | null;
  onSave: (record: BabyRecord) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onClose: () => void;
}

export const CareGrowthModal: React.FC<CareGrowthModalProps> = ({
  open,
  dateKey,
  settings,
  initialTab = 'care',
  editingRecord,
  onSave,
  onDelete,
  onClose,
}) => {
  const [tab, setTab] = useState<SubTab>(initialTab);
  const [timeStr, setTimeStr] = useState('12:00');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  // Care state
  const [selectedCare, setSelectedCare] = useState<string[]>([]);
  const [customCareInput, setCustomCareInput] = useState('');

  // Growth state
  const [weightKg, setWeightKg] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [headCm, setHeadCm] = useState('');
  const [tempC, setTempC] = useState('');

  // Solid state
  const [foodName, setFoodName] = useState('');
  const [foodAmount, setFoodAmount] = useState('');
  const [reaction, setReaction] = useState<SolidReaction>('正常');

  useEffect(() => {
    if (!open) return;
    if (editingRecord) {
      setTimeStr(formatTimeHHMM(editingRecord.timestamp));
      setNote(editingRecord.note || '');
      if (editingRecord.type === 'care') {
        setTab('care');
        setSelectedCare(editingRecord.items);
      } else if (editingRecord.type === 'growth') {
        setTab('growth');
        setWeightKg(editingRecord.weightKg !== undefined ? String(editingRecord.weightKg) : '');
        setHeightCm(editingRecord.heightCm !== undefined ? String(editingRecord.heightCm) : '');
        setHeadCm(editingRecord.headCm !== undefined ? String(editingRecord.headCm) : '');
        setTempC(editingRecord.tempC !== undefined ? String(editingRecord.tempC) : '');
      } else if (editingRecord.type === 'solid') {
        setTab('solid');
        setFoodName(editingRecord.foodName);
        setFoodAmount(editingRecord.amount || '');
        setReaction(editingRecord.reaction || '正常');
      }
    } else {
      setTab(initialTab);
      setTimeStr(formatTimeHHMM(Date.now()));
      setNote('');
      setSelectedCare([]);
      setCustomCareInput('');
      setWeightKg('');
      setHeightCm('');
      setHeadCm('');
      setTempC('');
      setFoodName('');
      setFoodAmount('');
      setReaction('正常');
    }
  }, [open, initialTab, editingRecord]);

  const toggleCareItem = (item: string) => {
    setSelectedCare((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  };

  const addCustomCare = () => {
    const val = customCareInput.trim();
    if (!val) return;
    if (!selectedCare.includes(val)) {
      setSelectedCare((prev) => [...prev, val]);
    }
    setCustomCareInput('');
  };

  const parsedTemp = tempC ? Number(tempC) : undefined;
  const isFever = parsedTemp !== undefined && !Number.isNaN(parsedTemp) && parsedTemp >= 37.5;

  const handleSave = async () => {
    const targetDateKey = editingRecord ? editingRecord.dateKey : dateKey;
    const timestamp = combineDateKeyAndTime(targetDateKey, timeStr);
    const resolvedDateKey = toDateKey(timestamp);

    setSaving(true);
    try {
      if (tab === 'care') {
        if (selectedCare.length === 0) return;
        const rec: CareRecord = {
          id: editingRecord ? editingRecord.id : createRecordId('care'),
          type: 'care',
          items: selectedCare,
          timestamp,
          dateKey: resolvedDateKey,
          ...(note.trim() ? { note: note.trim() } : {}),
        };
        await onSave(rec);
      } else if (tab === 'growth') {
        const w = weightKg ? Number(weightKg) : undefined;
        const h = heightCm ? Number(heightCm) : undefined;
        const head = headCm ? Number(headCm) : undefined;
        const t = tempC ? Number(tempC) : undefined;
        if (w === undefined && h === undefined && head === undefined && t === undefined) return;
        const rec: GrowthRecord = {
          id: editingRecord ? editingRecord.id : createRecordId('growth'),
          type: 'growth',
          timestamp,
          dateKey: resolvedDateKey,
          ...(w !== undefined && !Number.isNaN(w) ? { weightKg: w } : {}),
          ...(h !== undefined && !Number.isNaN(h) ? { heightCm: h } : {}),
          ...(head !== undefined && !Number.isNaN(head) ? { headCm: head } : {}),
          ...(t !== undefined && !Number.isNaN(t) ? { tempC: t } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        };
        await onSave(rec);
      } else if (tab === 'solid') {
        if (!foodName.trim()) return;
        const rec: SolidRecord = {
          id: editingRecord ? editingRecord.id : createRecordId('solid'),
          type: 'solid',
          foodName: foodName.trim(),
          timestamp,
          dateKey: resolvedDateKey,
          ...(foodAmount.trim() ? { amount: foodAmount.trim() } : {}),
          reaction,
          ...(note.trim() ? { note: note.trim() } : {}),
        };
        await onSave(rec);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const canSave =
    tab === 'care'
      ? selectedCare.length > 0
      : tab === 'growth'
        ? Boolean(weightKg || heightCm || headCm || tempC)
        : Boolean(foodName.trim());

  const allCareChips = Array.from(new Set([...DEFAULT_CARE_ITEMS, ...selectedCare]));

  return (
    <BottomSheet
      open={open}
      title={editingRecord ? '编辑护理与测量' : '护理 · 成长测量'}
      onClose={onClose}
    >
      <div className="space-y-4">
        {!editingRecord && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('care')}
              className={`flex-1 py-2 rounded-2xl text-xs font-semibold border ${
                tab === 'care'
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
              }`}
            >
              日常护理
            </button>
            <button
              type="button"
              onClick={() => setTab('growth')}
              className={`flex-1 py-2 rounded-2xl text-xs font-semibold border ${
                tab === 'growth'
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
              }`}
            >
              体重/身高/体温
            </button>
            {settings.enableSolids && (
              <button
                type="button"
                onClick={() => setTab('solid')}
                className={`flex-1 py-2 rounded-2xl text-xs font-semibold border ${
                  tab === 'solid'
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                }`}
              >
                辅食记录
              </button>
            )}
          </div>
        )}

        {tab === 'care' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {allCareChips.map((item) => {
                const active = selectedCare.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleCareItem(item)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border ${
                      active
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                        : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" />}
                    {item}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={customCareInput}
                onChange={(e) => setCustomCareInput(e.target.value)}
                placeholder="其他项目（如：飞机抱、脐部消毒...）"
                className="flex-1 px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-800 dark:text-stone-100"
              />
              <button
                type="button"
                onClick={addCustomCare}
                className="px-3 py-2 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                添加
              </button>
            </div>
          </div>
        )}

        {tab === 'growth' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  体重 (kg)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0.5}
                  max={30}
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="例如 4.65"
                  className="w-full px-3 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  身长 (cm)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={30}
                  max={130}
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  placeholder="例如 55.2"
                  className="w-full px-3 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  头围 (cm，可选)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={25}
                  max={60}
                  value={headCm}
                  onChange={(e) => setHeadCm(e.target.value)}
                  placeholder="例如 37.5"
                  className="w-full px-3 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  体温 (°C)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={34}
                  max={42}
                  value={tempC}
                  onChange={(e) => setTempC(e.target.value)}
                  placeholder="例如 36.6"
                  className={`w-full px-3 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-900 border text-sm text-stone-800 dark:text-stone-100 ${
                    isFever
                      ? 'border-red-400 focus:ring-red-400'
                      : 'border-stone-200 dark:border-stone-700'
                  }`}
                />
              </div>
            </div>
            {isFever && (
              <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-2 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  测量体温偏高（≥37.5℃）。未满 3 个月新生儿若体温达到或超过 38.0℃，请务必及时就医评估。
                </span>
              </div>
            )}
          </div>
        )}

        {tab === 'solid' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                食物名称
              </label>
              <input
                type="text"
                value={foodName}
                onChange={(e) => setFoodName(e.target.value)}
                placeholder="例如：强化铁原味米粉、南瓜泥"
                className="w-full px-3 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  食量（可选）
                </label>
                <input
                  type="text"
                  value={foodAmount}
                  onChange={(e) => setFoodAmount(e.target.value)}
                  placeholder="例如：2 勺 / 30g"
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  进食反应
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {(['正常', '不爱吃', '疑似过敏'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setReaction(r)}
                      className={`py-2 rounded-lg text-[11px] font-medium border ${
                        reaction === r
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                          : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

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
              placeholder="如：42天体检数据 / 洗澡后很开心"
              className="w-full min-w-0 h-10 px-3 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100"
            />
          </div>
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
            disabled={!canSave || saving}
            onClick={handleSave}
            className="flex-1 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-xs disabled:opacity-45"
          >
            {saving ? '保存中...' : '保存记录'}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
};

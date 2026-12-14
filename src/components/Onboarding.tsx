import React, { useState } from 'react';
import { Baby, Check, Eye, Heart, Sparkles } from 'lucide-react';
import {
  BabyProfile,
  DEFAULT_SUPPLEMENTS,
  FeedingMode,
  Gender,
} from '../types/baby';
import { createRecordId, shiftDateKey, toDateKey } from '../utils/time';

interface OnboardingProps {
  onComplete: (profile: BabyProfile, supplements: string[]) => Promise<void>;
  elderMode?: boolean;
  onToggleElderMode?: () => void;
}

export const Onboarding: React.FC<OnboardingProps> = ({
  onComplete,
  elderMode = false,
  onToggleElderMode,
}) => {
  // Default to ~1 month ago so parents of a 1-month-old can adjust in seconds
  const defaultBirthDate = shiftDateKey(toDateKey(new Date()), -30);

  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState(defaultBirthDate);
  const [gender, setGender] = useState<Gender>('unspecified');
  const [feedingMode, setFeedingMode] = useState<FeedingMode>('mixed');
  const [supplements, setSupplements] = useState<string[]>([...DEFAULT_SUPPLEMENTS]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const toggleSupplement = (item: string) => {
    setSupplements((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('请先填写宝宝的小名或昵称');
      return;
    }
    if (!birthDate) {
      setError('请选择宝宝出生日期');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const profile: BabyProfile = {
        id: createRecordId('baby'),
        name: trimmed,
        birthDate,
        gender,
        feedingMode,
        createdAt: Date.now(),
      };
      await onComplete(profile, supplements);
    } catch {
      setError('保存档案时出错，请重试');
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#141418] px-4 py-8 flex items-center justify-center">
      <div className="w-full max-w-md bg-white dark:bg-[#1E1E24] rounded-3xl shadow-sm border border-stone-200/80 dark:border-stone-800 p-6 sm:p-7">
        <div className="flex items-start justify-between gap-3 mb-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#FCECE6] dark:bg-[#E07A5F]/20 flex items-center justify-center text-[#E07A5F] shrink-0">
              <Baby className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-stone-800 dark:text-stone-100">
                欢迎使用 · 宝宝成长记
              </h1>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                1 分钟建立宝宝档案，开启科学喂养与护理记录
              </p>
            </div>
          </div>
          {onToggleElderMode && (
            <button
              type="button"
              onClick={onToggleElderMode}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border inline-flex items-center gap-1 shrink-0 transition-colors ${
                elderMode
                  ? 'bg-[#FCECE6] dark:bg-[#E07A5F]/25 border-[#E07A5F] text-[#C85A3F] dark:text-[#F4A28C]'
                  : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{elderMode ? '大字开' : '大字模式'}</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-semibold text-stone-700 dark:text-stone-200 mb-1.5">
              宝宝名字 / 昵称 <span className="text-[#E07A5F]">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：小糯米、团子、乐乐"
              maxLength={20}
              autoFocus
              className="w-full px-4 py-3 rounded-2xl bg-stone-50 dark:bg-stone-900/70 border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#E07A5F]/40 focus:border-[#E07A5F]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="min-w-0">
              <label className="block text-sm font-semibold text-stone-700 dark:text-stone-200 mb-1.5">
                出生日期
              </label>
              <input
                type="date"
                value={birthDate}
                max={toDateKey(new Date())}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full min-w-0 h-11 px-3 rounded-2xl bg-stone-50 dark:bg-stone-900/70 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#E07A5F]/40"
              />
            </div>

            <div className="min-w-0">
              <label className="block text-sm font-semibold text-stone-700 dark:text-stone-200 mb-1.5">
                性别（可选）
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { val: 'unspecified', label: '保密' },
                    { val: 'boy', label: '男宝' },
                    { val: 'girl', label: '女宝' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.val}
                    type="button"
                    onClick={() => setGender(item.val)}
                    className={`h-11 rounded-xl text-xs font-medium border transition-colors ${
                      gender === item.val
                        ? 'bg-[#FCECE6] dark:bg-[#E07A5F]/20 border-[#E07A5F] text-[#C85A3F] dark:text-[#F4A28C]'
                        : 'bg-stone-50 dark:bg-stone-900/60 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-stone-700 dark:text-stone-200 mb-1.5">
              当前主要喂养方式
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { val: 'mixed', label: '混合喂养' },
                  { val: 'breast', label: '母乳亲喂' },
                  { val: 'formula', label: '配方奶' },
                ] as const
              ).map((item) => (
                <button
                  key={item.val}
                  type="button"
                  onClick={() => setFeedingMode(item.val)}
                  className={`py-2.5 px-2 rounded-2xl text-xs font-medium border transition-colors ${
                    feedingMode === item.val
                      ? 'bg-[#E07A5F] border-[#E07A5F] text-white shadow-xs'
                      : 'bg-stone-50 dark:bg-stone-900/60 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-stone-700 dark:text-stone-200 mb-1.5">
              每日补充打卡项（可随时在设置中增删）
            </label>
            <div className="flex flex-wrap gap-2">
              {DEFAULT_SUPPLEMENTS.map((item) => {
                const active = supplements.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleSupplement(item)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400/70 text-emerald-700 dark:text-emerald-300'
                        : 'bg-stone-50 dark:bg-stone-900/60 border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" />}
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/60 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
            <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>
              当前默认隐藏「辅食记录」保持新生儿界面清爽，宝宝满 4–6 个月后可在「我的」中随时一键开启。
            </span>
          </div>

          {error && (
            <p className="text-xs text-red-600 dark:text-red-400 font-medium">{error}</p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-2xl bg-[#E07A5F] hover:bg-[#cf6b50] active:scale-[0.99] text-white font-semibold text-base shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Heart className="w-4 h-4" />
            {submitting ? '正在进入...' : '开始记录宝宝成长'}
          </button>
        </form>
      </div>
    </div>
  );
};

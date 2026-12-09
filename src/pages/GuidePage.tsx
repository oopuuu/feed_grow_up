import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Globe,
  Lightbulb,
  RefreshCw,
  Syringe,
  Utensils,
  WifiOff,
} from 'lucide-react';
import { GUIDE_STAGE_TABS } from '../services/guideService';
import type { GuideFetchResult } from '../services/guideService';
import type { AppSettings, BabyProfile } from '../types/baby';
import { calcBabyAge } from '../utils/age';

interface GuidePageProps {
  profile: BabyProfile;
  settings: AppSettings;
  selectedMonth: number;
  onSelectMonth: (month: number) => void;
  guideResult: GuideFetchResult | null;
  loading: boolean;
  errorMsg: string;
  onRefresh: () => void;
  onEnableSolids: () => Promise<void>;
}

export const GuidePage: React.FC<GuidePageProps> = ({
  profile,
  settings,
  selectedMonth,
  onSelectMonth,
  guideResult,
  loading,
  errorMsg,
  onRefresh,
  onEnableSolids,
}) => {
  const currentAge = calcBabyAge(profile.birthDate, new Date());
  const currentStageMonth = currentAge.stageMonth;
  const activeTabRef = useRef<HTMLButtonElement | null>(null);
  const [expandedTipIdx, setExpandedTipIdx] = useState<number | null>(0);

  useEffect(() => {
    if (activeTabRef.current) {
      activeTabRef.current.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [selectedMonth]);

  const guide = guideResult?.guide;
  const modeLabel =
    settings.guideSource.mode === 'ai_api'
      ? 'AI 实时生成接口'
      : settings.guideSource.mode === 'custom_url'
        ? '自定义远程接口'
        : '动态知识库接口';

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-stone-800 dark:text-stone-100 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#E07A5F]" />
            分月龄养育指南
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            {profile.name}当前：{currentAge.displayText} · 实时联网动态获取阶段建议
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#1E1E24] border border-stone-200/80 dark:border-stone-800 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          刷新
        </button>
      </header>

      {/* Horizontal Stage Pills */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {GUIDE_STAGE_TABS.map((tab) => {
          const isSelected = tab.month === selectedMonth;
          const isCurrent = tab.month === currentStageMonth;
          return (
            <button
              key={tab.month}
              ref={isSelected ? activeTabRef : undefined}
              type="button"
              onClick={() => onSelectMonth(tab.month)}
              className={`px-3 py-2 rounded-2xl text-xs font-semibold whitespace-nowrap border transition-colors flex items-center gap-1 ${
                isSelected
                  ? 'bg-[#E07A5F] border-[#E07A5F] text-white shadow-xs'
                  : 'bg-white dark:bg-[#1E1E24] border-stone-200/80 dark:border-stone-800 text-stone-600 dark:text-stone-300'
              }`}
            >
              <span>{tab.shortLabel}</span>
              {isCurrent && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    isSelected
                      ? 'bg-white/25 text-white'
                      : 'bg-[#FCECE6] dark:bg-[#E07A5F]/25 text-[#C85A3F] dark:text-[#F4A28C]'
                  }`}
                >
                  当前
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Network Source Status Bar */}
      <div className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          {guideResult?.source === 'cache' && guideResult.offlineNotice ? (
            <WifiOff className="w-4 h-4 text-amber-500 shrink-0" />
          ) : (
            <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <span className="text-stone-600 dark:text-stone-300 truncate">
            {guideResult?.offlineNotice
              ? guideResult.offlineNotice
              : guideResult?.source === 'network'
                ? `已从网络动态拉取（${modeLabel}）`
                : guideResult?.source === 'cache'
                  ? `使用本地缓存（${modeLabel}）`
                  : `正在连接 ${modeLabel}...`}
          </span>
        </div>
        {guideResult && (
          <span className="text-[11px] text-stone-400 shrink-0">
            {new Date(guideResult.fetchedAt).toLocaleTimeString('zh-CN', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        )}
      </div>

      {/* Loading Skeleton */}
      {loading && !guide && (
        <div className="space-y-3 animate-pulse">
          <div className="h-24 rounded-2xl bg-stone-200/70 dark:bg-stone-800/70" />
          <div className="h-36 rounded-2xl bg-stone-200/70 dark:bg-stone-800/70" />
          <div className="h-44 rounded-2xl bg-stone-200/70 dark:bg-stone-800/70" />
        </div>
      )}

      {/* Error State */}
      {!loading && errorMsg && !guide && (
        <div className="rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-5 text-center space-y-3">
          <p className="text-sm font-semibold text-red-700 dark:text-red-300">{errorMsg}</p>
          <button
            type="button"
            onClick={onRefresh}
            className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold"
          >
            重新从网络加载
          </button>
        </div>
      )}

      {/* Main Guide Content */}
      {guide && (
        <div className="space-y-4">
          {/* Headline Card */}
          <div className="rounded-3xl bg-gradient-to-br from-[#FCECE6] to-amber-50 dark:from-[#2C1F1D] dark:to-[#1E1E24] border border-[#E07A5F]/25 p-4">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-[#C85A3F] dark:text-[#F4A28C]">
                {guide.stageLabel} · {guide.ageRange}
              </span>
              <span className="text-[10px] text-stone-500 dark:text-stone-400">
                更新于 {guide.updatedAt}
              </span>
            </div>
            <p className="text-sm font-semibold text-stone-800 dark:text-stone-100 leading-relaxed">
              {guide.headline}
            </p>
          </div>

          {/* Solids Reminder Banner for 6m+ when disabled */}
          {guide.recommendSolids && !settings.enableSolids && (
            <div className="rounded-2xl bg-orange-50 dark:bg-orange-950/35 border border-orange-200 dark:border-orange-900 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Utensils className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-orange-800 dark:text-orange-200">
                    该阶段可准备开始添加辅食
                  </div>
                  <div className="text-[11px] text-orange-700/85 dark:text-orange-300/85 mt-0.5">
                    可在首页开启「辅食记录」功能，记录食材与过敏反应
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onEnableSolids}
                className="px-3 py-1.5 rounded-xl bg-orange-600 text-white text-xs font-semibold shrink-0"
              >
                开启辅食
              </button>
            </div>
          )}

          {/* Key Metrics Reference */}
          <div className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 p-4 space-y-2.5">
            <h2 className="text-xs font-bold text-stone-500 dark:text-stone-400 uppercase tracking-wide">
              日常照护参考范围
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-stone-50 dark:bg-stone-900/70 p-3">
                <div className="font-bold text-[#C85A3F] dark:text-[#F4A28C] mb-1">🍼 喂养参考</div>
                <p className="text-stone-600 dark:text-stone-300 leading-relaxed">{guide.keyMetrics.feedingRef}</p>
              </div>
              <div className="rounded-xl bg-stone-50 dark:bg-stone-900/70 p-3">
                <div className="font-bold text-indigo-600 dark:text-indigo-400 mb-1">🌙 睡眠与清醒</div>
                <p className="text-stone-600 dark:text-stone-300 leading-relaxed">{guide.keyMetrics.sleepRef}</p>
              </div>
              <div className="rounded-xl bg-stone-50 dark:bg-stone-900/70 p-3">
                <div className="font-bold text-sky-600 dark:text-sky-400 mb-1">💧 大小便参考</div>
                <p className="text-stone-600 dark:text-stone-300 leading-relaxed">{guide.keyMetrics.diaperRef}</p>
              </div>
              <div className="rounded-xl bg-stone-50 dark:bg-stone-900/70 p-3">
                <div className="font-bold text-emerald-600 dark:text-emerald-400 mb-1">💊 营养补剂</div>
                <p className="text-stone-600 dark:text-stone-300 leading-relaxed">{guide.keyMetrics.supplementsRef}</p>
              </div>
            </div>
          </div>

          {/* Precautions */}
          <section className="space-y-2.5">
            <h2 className="text-sm font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              本阶段注意事项
            </h2>
            <div className="space-y-2">
              {guide.precautions.map((p, idx) => (
                <div
                  key={idx}
                  className={`rounded-2xl p-3.5 border ${
                    p.level === 'important'
                      ? 'bg-amber-50/75 dark:bg-amber-950/25 border-amber-300/60 dark:border-amber-800/70'
                      : 'bg-white dark:bg-[#1E1E24] border-stone-200/70 dark:border-stone-800'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    {p.level === 'important' && (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-bold">
                        重点
                      </span>
                    )}
                    <h3 className="text-xs font-bold text-stone-800 dark:text-stone-100">
                      {p.title}
                    </h3>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                    {p.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Parenting Tips */}
          <section className="space-y-2.5">
            <h2 className="text-sm font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
              <Lightbulb className="w-4 h-4 text-[#E07A5F]" />
              对应阶段抚养技巧
            </h2>
            <div className="space-y-2">
              {guide.parentingTips.map((tip, idx) => {
                const isOpen = expandedTipIdx === idx || expandedTipIdx === null;
                return (
                  <div
                    key={idx}
                    className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedTipIdx(expandedTipIdx === idx ? -1 : idx)}
                      className="w-full px-4 py-3 flex items-center justify-between text-left"
                    >
                      <div>
                        <span className="inline-block text-[10px] font-semibold text-[#E07A5F] bg-[#FCECE6] dark:bg-[#E07A5F]/20 px-2 py-0.5 rounded-full mb-1">
                          {tip.category}
                        </span>
                        <h3 className="text-xs font-bold text-stone-800 dark:text-stone-100">
                          {tip.title}
                        </h3>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-stone-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-stone-400 shrink-0" />
                      )}
                    </button>
                    {isOpen && (
                      <ul className="px-4 pb-3.5 pt-0.5 space-y-1.5 border-t border-stone-100 dark:border-stone-800/70">
                        {tip.steps.map((step, sIdx) => (
                          <li
                            key={sIdx}
                            className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed flex items-start gap-2 pt-1.5"
                          >
                            <span className="w-4 h-4 rounded-full bg-stone-100 dark:bg-stone-800 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5 text-stone-600 dark:text-stone-300">
                              {sIdx + 1}
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Vaccines & Checkups */}
          {guide.vaccines.length > 0 && (
            <section className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 p-4 space-y-2">
              <h2 className="text-xs font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
                <Syringe className="w-4 h-4 text-sky-500" />
                疫苗接种与儿保体检提醒
              </h2>
              <ul className="space-y-1.5">
                {guide.vaccines.map((v, idx) => (
                  <li key={idx} className="text-xs text-stone-600 dark:text-stone-300 flex items-start gap-2">
                    <span className="text-sky-500 font-bold">•</span>
                    <span>{v}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <p className="text-[11px] text-stone-400 dark:text-stone-500 leading-relaxed px-1">
            {guide.disclaimer}
          </p>
        </div>
      )}
    </div>
  );
};

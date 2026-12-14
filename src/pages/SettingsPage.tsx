import React, { useEffect, useRef, useState } from 'react';
import {
  Baby,
  Check,
  Cloud,
  CloudOff,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Globe,
  HardDriveUpload,
  KeyRound,
  Plus,
  Printer,
  RefreshCw,
  Settings2,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildStructuredReport,
  generateCsvContent,
  generateMarkdownReport,
  generateWordDocxBlob,
  parseBackupJson,
  StructuredReport,
  triggerDownloadBlob,
  triggerDownloadText,
} from '../services/exportService';
import { testGuideSourceConnection } from '../services/guideService';
import type { SyncStatus } from '../services/syncService';
import type {
  AppSettings,
  BabyProfile,
  BabyRecord,
  DailyNote,
  ExportBackupPayload,
  FeedingMode,
  Gender,
  GuideSourceMode,
  ThemePreference,
} from '../types/baby';
import { calcBabyAge } from '../utils/age';
import { shiftDateKey, toDateKey } from '../utils/time';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface SettingsPageProps {
  profile: BabyProfile;
  settings: AppSettings;
  allRecords: BabyRecord[];
  allDailyNotes: DailyNote[];
  installPrompt: BeforeInstallPromptEvent | null;
  onUpdateProfile: (profile: BabyProfile) => Promise<void>;
  onUpdateSettings: (settings: AppSettings) => Promise<void>;
  onToggleElderMode: () => void;
  onExportJsonBackup: () => Promise<ExportBackupPayload>;
  onImportJsonBackup: (payload: ExportBackupPayload) => Promise<void>;
  onClearAll: () => Promise<void>;
  onPreparePrintReport: (report: StructuredReport) => void;
  onNotify: (msg: string) => void;
  syncStatus: SyncStatus;
  syncRevision: number;
  pendingSyncCount: number;
  authEnabled: boolean;
  onManualSync: () => void;
  onClearPasscode: () => void;
}

type ExportPreset = 'today' | '7d' | '30d' | 'all' | 'custom';

export const SettingsPage: React.FC<SettingsPageProps> = ({
  profile,
  settings,
  allRecords,
  allDailyNotes,
  installPrompt,
  onUpdateProfile,
  onUpdateSettings,
  onToggleElderMode,
  onExportJsonBackup,
  onImportJsonBackup,
  onClearAll,
  onPreparePrintReport,
  onNotify,
  syncStatus,
  syncRevision,
  pendingSyncCount,
  authEnabled,
  onManualSync,
  onClearPasscode,
}) => {
  const todayKey = toDateKey(new Date());
  const [exportPreset, setExportPreset] = useState<ExportPreset>('7d');
  const [customStart, setCustomStart] = useState(shiftDateKey(todayKey, -6));
  const [customEnd, setCustomEnd] = useState(todayKey);
  const [exportingDocx, setExportingDocx] = useState(false);

  // Profile Draft
  const [name, setName] = useState(profile.name);
  const [birthDate, setBirthDate] = useState(profile.birthDate);
  const [gender, setGender] = useState<Gender>(profile.gender || 'unspecified');
  const [feedingMode, setFeedingMode] = useState<FeedingMode>(profile.feedingMode);

  // Supplement Add
  const [newSupplement, setNewSupplement] = useState('');

  // Network Source Draft
  const [guideMode, setGuideMode] = useState<GuideSourceMode>(settings.guideSource.mode);
  const [customBaseUrl, setCustomBaseUrl] = useState(settings.guideSource.customBaseUrl);
  const [aiBaseUrl, setAiBaseUrl] = useState(settings.guideSource.aiBaseUrl);
  const [aiApiKey, setAiApiKey] = useState(settings.guideSource.aiApiKey);
  const [aiModel, setAiModel] = useState(settings.guideSource.aiModel);
  const [testingConn, setTestingConn] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setName(profile.name);
    setBirthDate(profile.birthDate);
    setGender(profile.gender || 'unspecified');
    setFeedingMode(profile.feedingMode);
  }, [profile]);

  useEffect(() => {
    setGuideMode(settings.guideSource.mode);
    setCustomBaseUrl(settings.guideSource.customBaseUrl);
    setAiBaseUrl(settings.guideSource.aiBaseUrl);
    setAiApiKey(settings.guideSource.aiApiKey);
    setAiModel(settings.guideSource.aiModel);
  }, [settings.guideSource]);

  const resolvedRange = (): { startDateKey: string; endDateKey: string } => {
    if (exportPreset === 'today') return { startDateKey: todayKey, endDateKey: todayKey };
    if (exportPreset === '7d') return { startDateKey: shiftDateKey(todayKey, -6), endDateKey: todayKey };
    if (exportPreset === '30d') return { startDateKey: shiftDateKey(todayKey, -29), endDateKey: todayKey };
    if (exportPreset === 'custom') {
      return customStart <= customEnd
        ? { startDateKey: customStart, endDateKey: customEnd }
        : { startDateKey: customEnd, endDateKey: customStart };
    }
    const minDate = allRecords.reduce(
      (min, r) => (r.dateKey < min ? r.dateKey : min),
      profile.birthDate || todayKey,
    );
    return { startDateKey: minDate, endDateKey: todayKey };
  };

  const handleExportWord = async () => {
    setExportingDocx(true);
    try {
      const range = resolvedRange();
      const report = buildStructuredReport(profile, allRecords, allDailyNotes, range);
      const blob = await generateWordDocxBlob(report);
      triggerDownloadBlob(blob, `${profile.name}_育儿记录_${range.startDateKey}_${range.endDateKey}.docx`);
      onNotify('Word 文档 (.docx) 已生成并下载');
    } catch {
      onNotify('导出 Word 失败，请重试');
    } finally {
      setExportingDocx(false);
    }
  };

  const handleExportPdf = () => {
    const range = resolvedRange();
    const report = buildStructuredReport(profile, allRecords, allDailyNotes, range);
    onPreparePrintReport(report);
    window.setTimeout(() => {
      window.print();
    }, 180);
  };

  const handleExportMarkdown = () => {
    const range = resolvedRange();
    const report = buildStructuredReport(profile, allRecords, allDailyNotes, range);
    const md = generateMarkdownReport(report);
    triggerDownloadText(
      md,
      `${profile.name}_育儿记录_${range.startDateKey}_${range.endDateKey}.md`,
      'text/markdown;charset=utf-8',
    );
    onNotify('Markdown 文档 (.md) 已导出');
  };

  const handleExportCsv = () => {
    const range = resolvedRange();
    const csv = generateCsvContent(profile, allRecords, range);
    triggerDownloadText(
      csv,
      `${profile.name}_育儿明细_${range.startDateKey}_${range.endDateKey}.csv`,
      'text/csv;charset=utf-8',
    );
    onNotify('CSV 表格已导出（支持 Excel 直接打开）');
  };

  const handleSaveProfile = async () => {
    if (!name.trim()) {
      onNotify('宝宝名字不能为空');
      return;
    }
    await onUpdateProfile({
      ...profile,
      name: name.trim(),
      birthDate,
      gender,
      feedingMode,
    });
    onNotify('宝宝档案已更新');
  };

  const handleAddSupplement = async () => {
    const val = newSupplement.trim();
    if (!val) return;
    if (!settings.supplements.includes(val)) {
      await onUpdateSettings({
        ...settings,
        supplements: [...settings.supplements, val],
      });
    }
    setNewSupplement('');
  };

  const handleRemoveSupplement = async (target: string) => {
    await onUpdateSettings({
      ...settings,
      supplements: settings.supplements.filter((s) => s !== target),
    });
  };

  const handleSaveGuideSource = async () => {
    await onUpdateSettings({
      ...settings,
      guideSource: {
        mode: guideMode,
        customBaseUrl: customBaseUrl.trim(),
        aiBaseUrl: aiBaseUrl.trim(),
        aiApiKey: aiApiKey.trim(),
        aiModel: aiModel.trim() || 'deepseek-chat',
      },
    });
    onNotify('育儿指南网络数据源已保存');
  };

  const handleTestGuideSource = async () => {
    setTestingConn(true);
    setTestResult(null);
    const draftSettings: AppSettings = {
      ...settings,
      guideSource: {
        mode: guideMode,
        customBaseUrl: customBaseUrl.trim(),
        aiBaseUrl: aiBaseUrl.trim(),
        aiApiKey: aiApiKey.trim(),
        aiModel: aiModel.trim() || 'deepseek-chat',
      },
    };
    const age = calcBabyAge(profile.birthDate, new Date());
    const res = await testGuideSourceConnection(draftSettings, age.stageMonth);
    setTestResult({ ok: res.ok, msg: res.message });
    setTestingConn(false);
  };

  const handleBackupDownload = async () => {
    const payload = await onExportJsonBackup();
    triggerDownloadText(
      JSON.stringify(payload, null, 2),
      `${profile.name}_完整备份_${todayKey}.json`,
      'application/json;charset=utf-8',
    );
    onNotify('JSON 完整备份已导出');
  };

  const handleBackupUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const payload = parseBackupJson(text);
      await onImportJsonBackup(payload);
      onNotify(`成功导入 ${payload.records.length} 条记录`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '备份文件解析失败');
    } finally {
      e.target.value = '';
    }
  };

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-stone-800 dark:text-stone-100 flex items-center gap-2">
            <Settings2 className="w-5 h-5 text-[#E07A5F]" />
            我的与导出文档
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            导出报告文档、管理宝宝信息与联网数据源
          </p>
        </div>
      </header>

      {/* Export Documents Card */}
      <section className="rounded-3xl bg-white dark:bg-[#1E1E24] border border-[#E07A5F]/30 p-4 space-y-3 shadow-2xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-[#E07A5F]" />
            导出成长记录为文档
          </h2>
          <span className="text-[11px] text-stone-400">共 {allRecords.length} 条记录</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: 'today', label: '仅今天' },
              { key: '7d', label: '近7天' },
              { key: '30d', label: '近30天' },
              { key: 'all', label: '全部记录' },
              { key: 'custom', label: '自定义区间' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setExportPreset(item.key)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border ${
                exportPreset === item.key
                  ? 'bg-[#E07A5F] border-[#E07A5F] text-white'
                  : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {exportPreset === 'custom' && (
          <div className="grid grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className="block text-[11px] text-stone-500 mb-1">开始日期</label>
              <input
                type="date"
                value={customStart}
                max={todayKey}
                onChange={(e) => setCustomStart(e.target.value)}
                className="w-full min-w-0 h-10 px-2.5 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-800 dark:text-stone-100"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] text-stone-500 mb-1">结束日期</label>
              <input
                type="date"
                value={customEnd}
                max={todayKey}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="w-full min-w-0 h-10 px-2.5 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-800 dark:text-stone-100"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={exportingDocx}
            onClick={handleExportWord}
            className="py-3 px-3 rounded-2xl bg-[#FCECE6] dark:bg-[#E07A5F]/20 border border-[#E07A5F]/40 text-[#C85A3F] dark:text-[#F4A28C] text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50"
          >
            <FileText className="w-4 h-4" />
            {exportingDocx ? '生成中...' : '导出 Word (.docx)'}
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="py-3 px-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-90"
          >
            <Printer className="w-4 h-4" />
            打印 / 另存为 PDF
          </button>

          <button
            type="button"
            onClick={handleExportMarkdown}
            className="py-2.5 px-3 rounded-2xl bg-stone-100 dark:bg-stone-800/80 text-stone-700 dark:text-stone-200 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Markdown (.md)
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="py-2.5 px-3 rounded-2xl bg-stone-100 dark:bg-stone-800/80 text-stone-700 dark:text-stone-200 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel 表格 (.csv)
          </button>
        </div>
      </section>

      {/* Baby Profile Editor */}
      <section className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 p-4 space-y-3">
        <h2 className="text-sm font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
          <Baby className="w-4 h-4 text-[#E07A5F]" />
          宝宝档案设置
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label className="block text-[11px] text-stone-500 mb-1">宝宝名字</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-w-0 h-10 px-3 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-800 dark:text-stone-100"
            />
          </div>
          <div className="min-w-0">
            <label className="block text-[11px] text-stone-500 mb-1">出生日期</label>
            <input
              type="date"
              value={birthDate}
              max={todayKey}
              onChange={(e) => setBirthDate(e.target.value)}
              className="w-full min-w-0 h-10 px-2.5 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-800 dark:text-stone-100"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label className="block text-[11px] text-stone-500 mb-1">性别</label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as Gender)}
              className="w-full min-w-0 h-10 px-2.5 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-800 dark:text-stone-100"
            >
              <option value="unspecified">保密</option>
              <option value="boy">男宝</option>
              <option value="girl">女宝</option>
            </select>
          </div>
          <div className="min-w-0">
            <label className="block text-[11px] text-stone-500 mb-1">主要喂养方式</label>
            <select
              value={feedingMode}
              onChange={(e) => setFeedingMode(e.target.value as FeedingMode)}
              className="w-full min-w-0 h-10 px-2.5 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-800 dark:text-stone-100"
            >
              <option value="mixed">混合喂养</option>
              <option value="breast">母乳亲喂</option>
              <option value="formula">配方奶</option>
            </select>
          </div>
        </div>
        <button
          type="button"
          onClick={handleSaveProfile}
          className="w-full py-2.5 rounded-xl bg-stone-800 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold"
        >
          保存档案修改
        </button>
      </section>

      {/* Modules & Supplements & Theme */}
      <section className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 p-4 space-y-3.5">
        <h2 className="text-sm font-bold text-stone-800 dark:text-stone-100">功能模块与外观</h2>

        <div className="space-y-2.5 text-xs">
          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <div className="font-semibold text-stone-800 dark:text-stone-100">启用「辅食记录」模块</div>
              <div className="text-[11px] text-stone-400">建议满 4–6 月龄开始添加辅食时开启</div>
            </div>
            <input
              type="checkbox"
              checked={settings.enableSolids}
              onChange={(e) =>
                onUpdateSettings({ ...settings, enableSolids: e.target.checked })
              }
              className="w-4 h-4 accent-[#E07A5F]"
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <div className="font-semibold text-stone-800 dark:text-stone-100">启用「吸奶记录」选项</div>
              <div className="text-[11px] text-stone-400">在喂养记录中显示泵奶产量</div>
            </div>
            <input
              type="checkbox"
              checked={settings.enablePumping}
              onChange={(e) =>
                onUpdateSettings({ ...settings, enablePumping: e.target.checked })
              }
              className="w-4 h-4 accent-[#E07A5F]"
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <div className="font-semibold text-stone-800 dark:text-stone-100">显示「喂水」选项</div>
              <div className="text-[11px] text-stone-400">6 月龄前纯奶宝宝通常无需额外喂水</div>
            </div>
            <input
              type="checkbox"
              checked={settings.enableWater}
              onChange={(e) =>
                onUpdateSettings({ ...settings, enableWater: e.target.checked })
              }
              className="w-4 h-4 accent-[#E07A5F]"
            />
          </label>
        </div>

        <div className="pt-2 border-t border-stone-100 dark:border-stone-800">
          <div className="text-xs font-semibold text-stone-700 dark:text-stone-200 mb-2">
            每日补充项自定义（首页一键打卡）
          </div>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {settings.supplements.map((s) => (
              <span
                key={s}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs border border-emerald-200 dark:border-emerald-800"
              >
                {s}
                <button
                  type="button"
                  onClick={() => handleRemoveSupplement(s)}
                  className="hover:text-red-500"
                  aria-label={`删除 ${s}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newSupplement}
              onChange={(e) => setNewSupplement(e.target.value)}
              placeholder="新增补剂（如：钙剂、乳铁蛋白）"
              className="flex-1 px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-800 dark:text-stone-100"
            />
            <button
              type="button"
              onClick={handleAddSupplement}
              className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 text-xs font-semibold text-stone-700 dark:text-stone-200 inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              添加
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-stone-100 dark:border-stone-800">
          <div className="rounded-2xl bg-stone-50 dark:bg-stone-900/70 border border-stone-200/80 dark:border-stone-700 p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-[#E07A5F] shrink-0" />
                长辈模式（老花眼大字高对比）
              </div>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1 leading-relaxed">
                放大字体与按钮、提升文字对比度并优化单栏排版（仅对本机生效，不影响其他家人手机）
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleElderMode}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 border transition-colors ${
                settings.elderMode
                  ? 'bg-[#E07A5F] border-[#E07A5F] text-white shadow-2xs'
                  : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200'
              }`}
            >
              {settings.elderMode ? '已开启' : '未开启'}
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-stone-100 dark:border-stone-800">
          <div className="text-xs font-semibold text-stone-700 dark:text-stone-200 mb-2">
            外观与夜间护眼模式
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { val: 'system', label: '跟随系统' },
                { val: 'light', label: '柔和日间' },
                { val: 'dark', label: '夜间护眼' },
              ] as { val: ThemePreference; label: string }[]
            ).map((t) => (
              <button
                key={t.val}
                type="button"
                onClick={() => onUpdateSettings({ ...settings, theme: t.val })}
                className={`py-2 rounded-xl text-xs font-medium border ${
                  settings.theme === t.val
                    ? 'bg-[#E07A5F] border-[#E07A5F] text-white'
                    : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Dynamic Stage Guide Data Source */}
      <section className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 p-4 space-y-3">
        <h2 className="text-sm font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
          <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          分月龄指南网络数据源
        </h2>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { val: 'default', label: '内置动态接口' },
              { val: 'custom_url', label: '自定义远程JSON' },
              { val: 'ai_api', label: 'AI 实时生成' },
            ] as const
          ).map((m) => (
            <button
              key={m.val}
              type="button"
              onClick={() => setGuideMode(m.val)}
              className={`py-2 px-1.5 rounded-xl text-[11px] font-semibold border ${
                guideMode === m.val
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {guideMode === 'default' && (
          <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
            每次打开或切换月龄时通过 HTTP 网络动态拉取 <code className="text-[10px]">/api/guides/month-*.json</code>，并在本地自动缓存供无网络时离线阅读。
          </p>
        )}

        {guideMode === 'custom_url' && (
          <div>
            <label className="block text-[11px] text-stone-500 mb-1">
              远程接口模板（支持 <code className="text-[10px]">{'{month}'}</code> 占位符）
            </label>
            <input
              type="url"
              value={customBaseUrl}
              onChange={(e) => setCustomBaseUrl(e.target.value)}
              placeholder="https://example.com/api/guides/month-{month}.json"
              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-800 dark:text-stone-100"
            />
          </div>
        )}

        {guideMode === 'ai_api' && (
          <div className="space-y-2.5">
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              直连兼容 OpenAI 格式的大模型接口（如 DeepSeek、通义千问等），密钥仅保存在你的设备本地。
            </p>
            <div>
              <label className="block text-[11px] text-stone-500 mb-1">API Base URL</label>
              <input
                type="url"
                value={aiBaseUrl}
                onChange={(e) => setAiBaseUrl(e.target.value)}
                placeholder="https://api.deepseek.com/v1"
                className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-800 dark:text-stone-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-stone-500 mb-1">API Key</label>
                <input
                  type="password"
                  value={aiApiKey}
                  onChange={(e) => setAiApiKey(e.target.value)}
                  placeholder="sk-..."
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-800 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-stone-500 mb-1">模型名称</label>
                <input
                  type="text"
                  value={aiModel}
                  onChange={(e) => setAiModel(e.target.value)}
                  placeholder="deepseek-chat"
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs text-stone-800 dark:text-stone-100"
                />
              </div>
            </div>
          </div>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            disabled={testingConn}
            onClick={handleTestGuideSource}
            className="px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 text-xs font-semibold disabled:opacity-50"
          >
            {testingConn ? '测试中...' : '测试连接'}
          </button>
          <button
            type="button"
            onClick={handleSaveGuideSource}
            className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
          >
            <Check className="w-3.5 h-3.5" />
            保存数据源配置
          </button>
        </div>

        {testResult && (
          <p
            className={`text-xs font-medium ${
              testResult.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
            }`}
          >
            {testResult.msg}
          </p>
        )}
      </section>

      {/* NAS Multi-Device Sync Card */}
      <section className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
            {syncStatus === 'offline' || syncStatus === 'local_only' ? (
              <CloudOff className="w-4 h-4 text-amber-500" />
            ) : (
              <Cloud className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            )}
            NAS 多设备实时同步
          </h2>
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
              syncStatus === 'synced'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                : syncStatus === 'syncing'
                  ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                  : syncStatus === 'local_only'
                    ? 'bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400'
                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
            }`}
          >
            {syncStatus === 'synced'
              ? '实时已连接'
              : syncStatus === 'syncing'
                ? '同步中...'
                : syncStatus === 'local_only'
                  ? '纯本地模式'
                  : '离线 / 待重连'}
          </span>
        </div>

        <div className="text-xs text-stone-500 dark:text-stone-400 space-y-1">
          {syncStatus === 'local_only' ? (
            <p>当前未检测到 NAS 同步后端，数据仅保存在本机浏览器；部署到 NAS Docker 后将自动启用多手机实时同步。</p>
          ) : (
            <div className="flex items-center justify-between">
              <span>云端数据版本：v{syncRevision}</span>
              <span>待上传离线操作：{pendingSyncCount} 条</span>
            </div>
          )}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onManualSync}
            className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
            立即同步 / 检查连接
          </button>

          {authEnabled && (
            <button
              type="button"
              onClick={onClearPasscode}
              className="py-2.5 px-3 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5" />
              清除本机口令
            </button>
          )}
        </div>
      </section>

      {/* PWA Install Guide & JSON Backup */}
      <section className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 p-4 space-y-3">
        <h2 className="text-sm font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
          <Smartphone className="w-4 h-4 text-sky-500" />
          安装到手机桌面 & 数据备份
        </h2>

        {!isStandalone && (
          <div className="rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-900 p-3 text-xs text-sky-900 dark:text-sky-200 space-y-2">
            {installPrompt ? (
              <button
                type="button"
                onClick={async () => {
                  await installPrompt.prompt();
                }}
                className="w-full py-2 rounded-xl bg-sky-600 text-white font-semibold"
              >
                一键安装「宝宝成长记」到主屏幕
              </button>
            ) : (
              <p className="leading-relaxed">
                <strong>添加到主屏幕（PWA 全屏体验）</strong>：iPhone 请点击 Safari 底部「分享」图标 →「添加到主屏幕」；Android Chrome 请点击右上角菜单 →「安装应用」。
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleBackupDownload}
            className="py-2.5 px-3 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            备份 JSON 文件
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="py-2.5 px-3 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <HardDriveUpload className="w-3.5 h-3.5" />
            恢复 JSON 备份
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleBackupUpload}
            className="hidden"
          />
        </div>

        {!confirmClear ? (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="w-full py-2 rounded-xl text-xs font-medium text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            清空本地所有数据并重新初始化
          </button>
        ) : (
          <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 flex items-center justify-between gap-2">
            <span className="text-xs text-red-700 dark:text-red-300 font-medium">
              确认清空全部记录？建议先备份 JSON
            </span>
            <div className="flex gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-800 text-xs text-stone-600 dark:text-stone-300"
              >
                取消
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onClearAll();
                  setConfirmClear(false);
                }}
                className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold"
              >
                确定清空
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

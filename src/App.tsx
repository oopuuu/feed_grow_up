import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, BookOpen, CalendarHeart, KeyRound, User } from 'lucide-react';
import { Onboarding } from './components/Onboarding';
import { PrintReport } from './components/PrintReport';
import { CareGrowthModal } from './components/modals/CareGrowthModal';
import { DiaperModal } from './components/modals/DiaperModal';
import { FeedingModal } from './components/modals/FeedingModal';
import { SleepModal } from './components/modals/SleepModal';
import { BottomSheet } from './components/modals/BottomSheet';
import {
  clearAllData,
  deleteRecord,
  exportAllData,
  getActiveTimer,
  getAllDailyNotes,
  getAllRecords,
  getPendingOps,
  getProfile,
  getSettings,
  getStoredPasscode,
  importAllData,
  PendingSyncOpPayload,
  putRecord,
  replaceLocalMirror,
  saveActiveTimer,
  saveDailyNote,
  saveProfile,
  saveSettings,
  saveStoredPasscode,
  ServerStateSnapshot,
  syncElderModeToStorage,
  syncThemeToStorage,
} from './db/database';
import { GuidePage } from './pages/GuidePage';
import { SettingsPage } from './pages/SettingsPage';
import { StatsPage } from './pages/StatsPage';
import { createSupplementQuickRecord, TodayPage } from './pages/TodayPage';
import type { StructuredReport } from './services/exportService';
import { fetchStageGuide, GuideFetchResult } from './services/guideService';
import {
  checkSyncHealth,
  clearServerData,
  fetchServerState,
  flushPendingQueue,
  pushImportToServer,
  subscribeSyncStream,
  syncMutation,
  SyncStatus,
} from './services/syncService';
import {
  ActiveTimer,
  AppSettings,
  BabyProfile,
  BabyRecord,
  BreastFeedingSegment,
  CareRecord,
  DailyNote,
  DEFAULT_SETTINGS,
  DiaperRecord,
  ExportBackupPayload,
  FeedingRecord,
  GrowthRecord,
  SleepRecord,
  SolidRecord,
  SupplementRecord,
  ThemePreference,
} from './types/baby';
import { calcBabyAge } from './utils/age';
import {
  computeFeedingDefaults,
  computeSleepDurationMinutes,
  computeStatusSnapshot,
  sideLabel,
} from './utils/stats';
import { createRecordId, formatTimeHHMM, toDateKey } from './utils/time';

type NavTab = 'today' | 'guide' | 'stats' | 'settings';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const [booting, setBooting] = useState(true);
  const [profile, setProfile] = useState<BabyProfile | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [allRecords, setAllRecords] = useState<BabyRecord[]>([]);
  const [allDailyNotes, setAllDailyNotes] = useState<DailyNote[]>([]);
  const [activeTimer, setActiveTimer] = useState<ActiveTimer | null>(() => getActiveTimer());

  const [tab, setTab] = useState<NavTab>('today');
  const [dateKey, setDateKey] = useState<string>(() => toDateKey(new Date()));
  const [toast, setToast] = useState<string>('');
  const [isDark, setIsDark] = useState<boolean>(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  // Modals state
  const [feedingOpen, setFeedingOpen] = useState(false);
  const [editingFeeding, setEditingFeeding] = useState<FeedingRecord | null>(null);

  const [diaperOpen, setDiaperOpen] = useState(false);
  const [editingDiaper, setEditingDiaper] = useState<DiaperRecord | null>(null);

  const [sleepOpen, setSleepOpen] = useState(false);
  const [editingSleep, setEditingSleep] = useState<SleepRecord | null>(null);

  const [careGrowthOpen, setCareGrowthOpen] = useState(false);
  const [careGrowthTab, setCareGrowthTab] = useState<'care' | 'growth' | 'solid'>('care');
  const [editingCareGrowth, setEditingCareGrowth] = useState<
    CareRecord | GrowthRecord | SolidRecord | null
  >(null);

  const [editingSupplement, setEditingSupplement] = useState<SupplementRecord | null>(null);

  // Dynamic guide state
  const [selectedGuideMonth, setSelectedGuideMonth] = useState<number>(1);
  const [guideResult, setGuideResult] = useState<GuideFetchResult | null>(null);
  const [guideLoading, setGuideLoading] = useState<boolean>(false);
  const [guideError, setGuideError] = useState<string>('');
  const [homeGuideResult, setHomeGuideResult] = useState<GuideFetchResult | null>(null);
  const [homeGuideLoading, setHomeGuideLoading] = useState<boolean>(false);
  const [homeGuideError, setHomeGuideError] = useState<string>('');

  // Print report state
  const [printReport, setPrintReport] = useState<StructuredReport | null>(null);

  // NAS multi-device sync state
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local_only');
  const [syncRevision, setSyncRevision] = useState<number>(0);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [nasAvailable, setNasAvailable] = useState<boolean>(false);
  const [authEnabled, setAuthEnabled] = useState<boolean>(false);
  const [authPromptOpen, setAuthPromptOpen] = useState<boolean>(false);
  const [passcodeInput, setPasscodeInput] = useState<string>(() => getStoredPasscode());
  const [passcodeError, setPasscodeError] = useState<string>('');
  const nasSeenRef = useRef<boolean>(false);
  const syncingLockRef = useRef<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 2600);
  }, []);

  // Load initial IndexedDB state
  const reloadDatabase = useCallback(async () => {
    const [loadedProfile, loadedSettings, loadedRecords, loadedNotes] = await Promise.all([
      getProfile(),
      getSettings(),
      getAllRecords(),
      getAllDailyNotes(),
    ]);
    setProfile(loadedProfile);
    setSettings(loadedSettings);
    setAllRecords(loadedRecords);
    setAllDailyNotes(loadedNotes);
    syncThemeToStorage(loadedSettings.theme);
    syncElderModeToStorage(Boolean(loadedSettings.elderMode));
    if (loadedProfile) {
      const age = calcBabyAge(loadedProfile.birthDate, new Date());
      setSelectedGuideMonth(age.stageMonth);
    }
  }, []);

  const applyServerState = useCallback(async (state: ServerStateSnapshot) => {
    const mergedSettings = await replaceLocalMirror(state);
    setProfile(state.profile);
    setSettings(mergedSettings);
    setAllRecords([...(state.records || [])].sort((a, b) => b.timestamp - a.timestamp));
    setAllDailyNotes(state.dailyNotes || []);
    setActiveTimer(state.activeTimer ?? null);
    setSyncRevision(state.revision);
    if (state.profile) {
      const age = calcBabyAge(state.profile.birthDate, new Date());
      setSelectedGuideMonth((prev) => (prev === 1 && age.stageMonth !== 1 ? age.stageMonth : prev));
    }
  }, []);

  const performSync = useCallback(
    async (explicitPasscode?: string, quiet = false) => {
      if (syncingLockRef.current) return;
      syncingLockRef.current = true;
      try {
        const health = await checkSyncHealth();
        if (!health.available) {
          const pending = await getPendingOps();
          setPendingSyncCount(pending.length);
          setNasAvailable(false);
          setSyncStatus(nasSeenRef.current || pending.length > 0 ? 'offline' : 'local_only');
          if (!quiet) {
            showToast(nasSeenRef.current ? '暂未连接上 NAS，已保留本地离线记录' : '当前为纯本地运行模式');
          }
          return;
        }

        nasSeenRef.current = true;
        setNasAvailable(true);
        setAuthEnabled(health.authRequired);
        setSyncStatus('syncing');

        const code = explicitPasscode !== undefined ? explicitPasscode : getStoredPasscode();

        // 1. Flush any offline operations queued on this device
        const flushRes = await flushPendingQueue(code);
        if (flushRes.authRequired) {
          setSyncStatus('auth_required');
          setAuthPromptOpen(true);
          if (explicitPasscode !== undefined) {
            setPasscodeError('访问口令不正确，请重试');
          }
          return;
        }
        if (!flushRes.synced) {
          setPendingSyncCount(flushRes.queuedCount);
          setSyncStatus('offline');
          return;
        }

        // 2. Pull authoritative state from NAS SQLite
        const stateRes = await fetchServerState(code);
        if (!stateRes.ok) {
          if (stateRes.authRequired) {
            setSyncStatus('auth_required');
            setAuthPromptOpen(true);
            if (explicitPasscode !== undefined) {
              setPasscodeError('访问口令不正确，请重试');
            }
          } else {
            setSyncStatus('offline');
          }
          return;
        }

        if (explicitPasscode !== undefined) {
          saveStoredPasscode(code);
        }
        setAuthPromptOpen(false);
        setPasscodeError('');

        // 3. If NAS database is empty while local device already has baby data, migrate upward once
        const serverEmpty =
          stateRes.state.profile === null && (stateRes.state.records?.length ?? 0) === 0;
        const [localProfile, localRecords] = await Promise.all([getProfile(), getAllRecords()]);
        if (serverEmpty && (localProfile !== null || localRecords.length > 0)) {
          const localDump = await exportAllData();
          const pushRes = await pushImportToServer(localDump, code);
          if (pushRes.ok) {
            await applyServerState(pushRes.state);
            setSyncStatus('synced');
            setPendingSyncCount(0);
            if (!quiet) showToast('已将本机记录自动同步到 NAS');
            return;
          }
        }

        await applyServerState(stateRes.state);
        setPendingSyncCount(0);
        setSyncStatus('synced');
        if (!quiet) showToast('已与 NAS 同步最新数据');
      } finally {
        syncingLockRef.current = false;
      }
    },
    [applyServerState, showToast],
  );

  useEffect(() => {
    reloadDatabase()
      .then(() => performSync(undefined, true))
      .finally(() => setBooting(false));
  }, [reloadDatabase, performSync]);

  // Subscribe to real-time SSE updates & online/foreground sync
  useEffect(() => {
    if (!nasAvailable || authPromptOpen) return;
    const unsubscribe = subscribeSyncStream(
      getStoredPasscode(),
      () => {
        performSync(undefined, true);
      },
      (connected) => {
        if (connected) {
          setSyncStatus((prev) => (prev === 'offline' ? 'synced' : prev));
        }
      },
    );

    const onOnline = () => {
      performSync(undefined, true);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        performSync(undefined, true);
      }
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      unsubscribe();
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [nasAvailable, authPromptOpen, performSync]);

  // Listen to PWA install prompt
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // Apply theme class & sync theme-color meta tags
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark =
        settings.theme === 'dark' || (settings.theme === 'system' && media.matches);
      setIsDark(dark);
      document.documentElement.classList.toggle('dark', dark);
      const color = dark ? '#141418' : '#FAF9F6';
      document.querySelectorAll('meta[name="theme-color"]').forEach((el) => {
        el.setAttribute('content', color);
      });
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [settings.theme]);

  // Apply elder mode class on root html element
  useEffect(() => {
    document.documentElement.classList.toggle('elder', Boolean(settings.elderMode));
  }, [settings.elderMode]);

  // Dynamic network fetch for stage guide (both current home stage & selected guide tab stage)
  const loadGuide = useCallback(
    async (monthKey: number, forceRefresh = false) => {
      if (!profile) return;
      setGuideLoading(true);
      setGuideError('');
      try {
        const age = calcBabyAge(profile.birthDate, new Date());
        const result = await fetchStageGuide(monthKey, settings, {
          forceRefresh,
          babyAgeText: age.displayText,
        });
        setGuideResult(result);
        if (monthKey === age.stageMonth) {
          setHomeGuideResult(result);
        }
      } catch (err) {
        setGuideError(err instanceof Error ? err.message : '加载月龄指南失败');
      } finally {
        setGuideLoading(false);
      }
    },
    [profile, settings],
  );

  const loadHomeGuide = useCallback(async () => {
    if (!profile) return;
    setHomeGuideLoading(true);
    setHomeGuideError('');
    try {
      const age = calcBabyAge(profile.birthDate, new Date());
      const result = await fetchStageGuide(age.stageMonth, settings, {
        forceRefresh: false,
        babyAgeText: age.displayText,
      });
      setHomeGuideResult(result);
    } catch (err) {
      setHomeGuideError(err instanceof Error ? err.message : '加载月龄指南失败');
    } finally {
      setHomeGuideLoading(false);
    }
  }, [profile, settings]);

  useEffect(() => {
    if (profile) {
      loadHomeGuide();
    }
  }, [profile, settings.guideSource, loadHomeGuide]);

  useEffect(() => {
    if (profile) {
      loadGuide(selectedGuideMonth, false);
    }
  }, [profile, selectedGuideMonth, settings.guideSource, loadGuide]);

  const dayRecords = useMemo(
    () =>
      allRecords
        .filter((r) => r.dateKey === dateKey)
        .sort((a, b) => b.timestamp - a.timestamp),
    [allRecords, dateKey],
  );

  const dailyNoteText = useMemo(
    () => allDailyNotes.find((n) => n.dateKey === dateKey)?.content || '',
    [allDailyNotes, dateKey],
  );

  const statusSnapshot = useMemo(
    () => computeStatusSnapshot(allRecords, activeTimer),
    [allRecords, activeTimer],
  );

  const feedingDefaults = useMemo(() => computeFeedingDefaults(allRecords), [allRecords]);

  const dispatchSyncOp = useCallback(
    async (op: PendingSyncOpPayload) => {
      if (!nasSeenRef.current) return;
      const res = await syncMutation(op);
      if (res.authRequired) {
        setSyncStatus('auth_required');
        setAuthPromptOpen(true);
        setPendingSyncCount(res.queuedCount);
        return;
      }
      if (res.synced) {
        if (res.state) {
          await applyServerState(res.state);
        } else if (typeof res.revision === 'number') {
          setSyncRevision(res.revision);
        }
        setPendingSyncCount(0);
        setSyncStatus('synced');
      } else {
        setPendingSyncCount(res.queuedCount);
        setSyncStatus('offline');
      }
    },
    [applyServerState],
  );

  const handleOnboardingComplete = async (newProfile: BabyProfile, supplements: string[]) => {
    const nextSettings: AppSettings = {
      ...DEFAULT_SETTINGS,
      supplements,
      theme: settings.theme,
      elderMode: settings.elderMode,
    };
    await saveProfile(newProfile);
    await saveSettings(nextSettings);
    const age = calcBabyAge(newProfile.birthDate, new Date());
    setProfile(newProfile);
    setSettings(nextSettings);
    setSelectedGuideMonth(age.stageMonth);
    showToast(`欢迎 ${newProfile.name}！档案已创建`);
    await dispatchSyncOp({ kind: 'save_profile', profile: newProfile });
    await dispatchSyncOp({ kind: 'save_settings', settings: nextSettings });
  };

  const handleSaveRecord = async (record: BabyRecord) => {
    await putRecord(record);
    setAllRecords((prev) => {
      const idx = prev.findIndex((r) => r.id === record.id);
      const next = idx >= 0 ? prev.map((r) => (r.id === record.id ? record : r)) : [record, ...prev];
      return next.sort((a, b) => b.timestamp - a.timestamp);
    });
    showToast('已保存记录');
    await dispatchSyncOp({ kind: 'upsert_record', record });
  };

  const handleDeleteRecord = async (id: string) => {
    await deleteRecord(id);
    setAllRecords((prev) => prev.filter((r) => r.id !== id));
    showToast('已删除该条记录');
    await dispatchSyncOp({ kind: 'delete_record', id });
  };

  const handleSaveDailyNote = async (content: string) => {
    await saveDailyNote(dateKey, content);
    setAllDailyNotes((prev) => {
      const others = prev.filter((n) => n.dateKey !== dateKey);
      if (!content.trim()) return others;
      return [...others, { dateKey, content, updatedAt: Date.now() }];
    });
    await dispatchSyncOp({ kind: 'save_note', dateKey, content });
  };

  const handleToggleSupplement = async (name: string) => {
    const existing = dayRecords.find(
      (r): r is SupplementRecord => r.type === 'supplement' && r.name === name,
    );
    if (existing) {
      await handleDeleteRecord(existing.id);
      showToast(`已取消今日「${name}」打卡`);
    } else {
      const rec = createSupplementQuickRecord(name, dateKey);
      await handleSaveRecord(rec);
      showToast(`已打卡「${name}」`);
    }
  };

  const handleStartBreastTimer = (side: 'left' | 'right') => {
    const timer: ActiveTimer = {
      type: 'breast_direct',
      startTime: Date.now(),
      side,
      paused: false,
      segments: [],
    };
    saveActiveTimer(timer);
    setActiveTimer(timer);
    showToast(`已开始${sideLabel(side)}亲喂计时`);
    dispatchSyncOp({ kind: 'save_timer', timer });
  };

  const handlePauseBreastSide = () => {
    if (!activeTimer || activeTimer.type !== 'breast_direct' || activeTimer.paused) return;
    const now = Date.now();
    const seg: BreastFeedingSegment = {
      side: activeTimer.side || 'left',
      startTime: activeTimer.startTime,
      endTime: now,
      durationMin: Math.max(1, Math.round((now - activeTimer.startTime) / 60000)),
    };
    const nextTimer: ActiveTimer = {
      ...activeTimer,
      paused: true,
      segments: [...(activeTimer.segments || []), seg],
    };
    saveActiveTimer(nextTimer);
    setActiveTimer(nextTimer);
    showToast(`已记录${sideLabel(seg.side)}喝完（${seg.durationMin}分钟）`);
    dispatchSyncOp({ kind: 'save_timer', timer: nextTimer });
  };

  const handleSwitchBreastSide = (nextSide: 'left' | 'right') => {
    if (!activeTimer || activeTimer.type !== 'breast_direct') return;
    const now = Date.now();
    let nextSegments = activeTimer.segments || [];
    if (!activeTimer.paused) {
      const seg: BreastFeedingSegment = {
        side: activeTimer.side || 'left',
        startTime: activeTimer.startTime,
        endTime: now,
        durationMin: Math.max(1, Math.round((now - activeTimer.startTime) / 60000)),
      };
      nextSegments = [...nextSegments, seg];
    }
    const nextTimer: ActiveTimer = {
      type: 'breast_direct',
      side: nextSide,
      startTime: now,
      paused: false,
      segments: nextSegments,
    };
    saveActiveTimer(nextTimer);
    setActiveTimer(nextTimer);
    showToast(`已开始${sideLabel(nextSide)}亲喂计时`);
    dispatchSyncOp({ kind: 'save_timer', timer: nextTimer });
  };

  const handleStartSleepTimer = () => {
    const timer: ActiveTimer = {
      type: 'sleep',
      startTime: Date.now(),
    };
    saveActiveTimer(timer);
    setActiveTimer(timer);
    showToast('已开始睡眠计时');
    dispatchSyncOp({ kind: 'save_timer', timer });
  };

  const handleFinishTimer = async () => {
    if (!activeTimer) return;
    const now = Date.now();
    if (activeTimer.type === 'breast_direct') {
      let finalSegments = activeTimer.segments || [];
      if (!activeTimer.paused) {
        const seg: BreastFeedingSegment = {
          side: activeTimer.side || 'left',
          startTime: activeTimer.startTime,
          endTime: now,
          durationMin: Math.max(1, Math.round((now - activeTimer.startTime) / 60000)),
        };
        finalSegments = [...finalSegments, seg];
      }
      if (finalSegments.length > 0) {
        const firstStart = finalSegments[0].startTime;
        const lastEnd = finalSegments[finalSegments.length - 1].endTime;
        const totalDuration = finalSegments.reduce((sum, s) => sum + s.durationMin, 0);
        const sides = new Set(finalSegments.map((s) => s.side));
        const resolvedSide = sides.size > 1 ? 'both' : finalSegments[0].side;
        const rec: FeedingRecord = {
          id: createRecordId('feed'),
          type: 'feeding',
          subType: 'breast_direct',
          side: resolvedSide,
          startTime: firstStart,
          endTime: lastEnd,
          durationMin: totalDuration,
          segments: finalSegments,
          timestamp: firstStart,
          dateKey: toDateKey(firstStart),
        };
        await handleSaveRecord(rec);
      }
    } else {
      const durationMin = computeSleepDurationMinutes(activeTimer.startTime, now);
      const rec: SleepRecord = {
        id: createRecordId('sleep'),
        type: 'sleep',
        startTime: activeTimer.startTime,
        endTime: now,
        durationMin,
        timestamp: activeTimer.startTime,
        dateKey: toDateKey(activeTimer.startTime),
      };
      await handleSaveRecord(rec);
    }
    saveActiveTimer(null);
    setActiveTimer(null);
    await dispatchSyncOp({ kind: 'save_timer', timer: null });
  };

  const handleCancelTimer = () => {
    saveActiveTimer(null);
    setActiveTimer(null);
    showToast('已取消当前计时');
    dispatchSyncOp({ kind: 'save_timer', timer: null });
  };

  const handleUpdateSettings = async (next: AppSettings) => {
    await saveSettings(next);
    setSettings(next);
    await dispatchSyncOp({ kind: 'save_settings', settings: next });
  };

  const handleUpdateProfile = async (next: BabyProfile) => {
    await saveProfile(next);
    setProfile(next);
    const age = calcBabyAge(next.birthDate, new Date());
    setSelectedGuideMonth(age.stageMonth);
    await dispatchSyncOp({ kind: 'save_profile', profile: next });
  };

  const handleToggleTheme = async () => {
    const nextTheme: ThemePreference = isDark ? 'light' : 'dark';
    const nextSettings: AppSettings = { ...settings, theme: nextTheme };
    // Theme stays local to each phone/device
    await saveSettings(nextSettings);
    setSettings(nextSettings);
  };

  const handleToggleElderMode = async () => {
    const nextEnabled = !settings.elderMode;
    const nextSettings: AppSettings = { ...settings, elderMode: nextEnabled };
    // Elder mode stays local to each phone/device
    await saveSettings(nextSettings);
    setSettings(nextSettings);
    showToast(nextEnabled ? '已开启长辈大字模式' : '已切换回标准模式');
  };

  const handleEditRecord = (r: BabyRecord) => {
    if (r.type === 'feeding') {
      setEditingFeeding(r);
      setFeedingOpen(true);
    } else if (r.type === 'diaper') {
      setEditingDiaper(r);
      setDiaperOpen(true);
    } else if (r.type === 'sleep') {
      setEditingSleep(r);
      setSleepOpen(true);
    } else if (r.type === 'care' || r.type === 'growth' || r.type === 'solid') {
      setEditingCareGrowth(r);
      setCareGrowthTab(r.type);
      setCareGrowthOpen(true);
    } else if (r.type === 'supplement') {
      setEditingSupplement(r);
    }
  };

  const handleImportJsonBackup = async (payload: ExportBackupPayload) => {
    await importAllData(payload);
    await reloadDatabase();
    if (nasSeenRef.current) {
      const res = await pushImportToServer(payload);
      if (res.ok) {
        await applyServerState(res.state);
        setSyncStatus('synced');
        setPendingSyncCount(0);
      } else if (res.authRequired) {
        setSyncStatus('auth_required');
        setAuthPromptOpen(true);
      } else {
        setSyncStatus('offline');
      }
    }
  };

  const handleClearAll = async () => {
    await clearAllData();
    if (nasSeenRef.current) {
      const res = await clearServerData();
      if (res.ok) {
        setSyncRevision(res.state.revision);
      }
    }
    setProfile(null);
    setSettings({
      ...DEFAULT_SETTINGS,
      theme: settings.theme,
      elderMode: settings.elderMode,
    });
    setAllRecords([]);
    setAllDailyNotes([]);
    setActiveTimer(null);
    setTab('today');
    showToast('数据已清空');
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#141418] flex items-center justify-center text-sm text-stone-400">
        正在加载宝宝成长数据...
      </div>
    );
  }

  if (authPromptOpen) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#141418] px-4 pt-safe flex items-center justify-center">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setPasscodeError('');
            await performSync(passcodeInput, false);
          }}
          className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#1E1E24] border border-stone-200/80 dark:border-stone-800 p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FCECE6] dark:bg-[#E07A5F]/20 flex items-center justify-center text-[#E07A5F]">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-stone-800 dark:text-stone-100">
                输入家庭访问口令
              </h1>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                NAS 已开启访问口令保护（ACCESS_PASSCODE）
              </p>
            </div>
          </div>

          <input
            type="password"
            value={passcodeInput}
            onChange={(e) => setPasscodeInput(e.target.value)}
            placeholder="请输入家庭共享口令"
            autoFocus
            className="w-full px-4 py-3 rounded-2xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-sm text-stone-800 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#E07A5F]/40"
          />

          {passcodeError && (
            <p className="text-xs text-red-600 dark:text-red-400 font-medium">{passcodeError}</p>
          )}

          <button
            type="submit"
            className="w-full py-3 rounded-2xl bg-[#E07A5F] hover:bg-[#cf6b50] text-white text-sm font-semibold"
          >
            验证并同步宝宝记录
          </button>
        </form>
      </div>
    );
  }

  if (!profile) {
    return (
      <Onboarding
        onComplete={handleOnboardingComplete}
        elderMode={settings.elderMode}
        onToggleElderMode={handleToggleElderMode}
      />
    );
  }

  const homeGuideSourceStatus: 'network' | 'cache' | 'loading' | 'error' = homeGuideLoading
    ? 'loading'
    : homeGuideError && !homeGuideResult
      ? 'error'
      : homeGuideResult?.source || 'loading';

  return (
    <>
      <div className={`min-h-screen bg-[#FAF9F6] dark:bg-[#141418] no-print ${settings.elderMode ? 'pb-32' : 'pb-24'}`}>
        <main className="max-w-lg mx-auto px-4 pt-safe">
          {tab === 'today' && (
            <TodayPage
              profile={profile}
              settings={settings}
              dateKey={dateKey}
              onChangeDateKey={setDateKey}
              dayRecords={dayRecords}
              allRecords={allRecords}
              dailyNote={dailyNoteText}
              onSaveDailyNote={handleSaveDailyNote}
              activeTimer={activeTimer}
              onPauseBreastSide={handlePauseBreastSide}
              onSwitchBreastSide={handleSwitchBreastSide}
              onFinishTimer={handleFinishTimer}
              onCancelTimer={handleCancelTimer}
              onOpenFeeding={() => {
                setEditingFeeding(null);
                setFeedingOpen(true);
              }}
              onOpenDiaper={() => {
                setEditingDiaper(null);
                setDiaperOpen(true);
              }}
              onOpenSleep={() => {
                setEditingSleep(null);
                setSleepOpen(true);
              }}
              onOpenCareGrowth={(subTab = 'care') => {
                setEditingCareGrowth(null);
                setCareGrowthTab(subTab);
                setCareGrowthOpen(true);
              }}
              onEditRecord={handleEditRecord}
              onToggleSupplement={handleToggleSupplement}
              onToggleTheme={handleToggleTheme}
              isDark={isDark}
              elderMode={settings.elderMode}
              onToggleElderMode={handleToggleElderMode}
              currentGuide={homeGuideResult?.guide ?? null}
              guideSourceStatus={homeGuideSourceStatus}
              onGoToGuide={() => {
                const age = calcBabyAge(profile.birthDate, new Date());
                setSelectedGuideMonth(age.stageMonth);
                setTab('guide');
              }}
              syncStatus={syncStatus}
              pendingSyncCount={pendingSyncCount}
              onManualSync={() => performSync(undefined, false)}
            />
          )}

          {tab === 'guide' && (
            <GuidePage
              profile={profile}
              settings={settings}
              selectedMonth={selectedGuideMonth}
              onSelectMonth={(m) => setSelectedGuideMonth(m)}
              guideResult={guideResult}
              loading={guideLoading}
              errorMsg={guideError}
              onRefresh={() => loadGuide(selectedGuideMonth, true)}
              onEnableSolids={async () => {
                await handleUpdateSettings({ ...settings, enableSolids: true });
                showToast('已开启「辅食记录」模块');
              }}
            />
          )}

          {tab === 'stats' && (
            <StatsPage profile={profile} allRecords={allRecords} elderMode={settings.elderMode} />
          )}

          {tab === 'settings' && (
            <SettingsPage
              profile={profile}
              settings={settings}
              allRecords={allRecords}
              allDailyNotes={allDailyNotes}
              installPrompt={installPrompt}
              onUpdateProfile={handleUpdateProfile}
              onUpdateSettings={handleUpdateSettings}
              onToggleElderMode={handleToggleElderMode}
              onExportJsonBackup={exportAllData}
              onImportJsonBackup={handleImportJsonBackup}
              onClearAll={handleClearAll}
              onPreparePrintReport={(rep) => setPrintReport(rep)}
              onNotify={showToast}
              syncStatus={syncStatus}
              syncRevision={syncRevision}
              pendingSyncCount={pendingSyncCount}
              authEnabled={authEnabled}
              onManualSync={() => performSync(undefined, false)}
              onClearPasscode={() => {
                saveStoredPasscode('');
                setPasscodeInput('');
                setAuthPromptOpen(true);
              }}
            />
          )}
        </main>

        {/* Bottom 4-Tab Navigation */}
        <nav className="fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#1E1E24]/95 backdrop-blur-md border-t border-stone-200/80 dark:border-stone-800 pb-safe">
          <div className={`max-w-lg mx-auto grid grid-cols-4 ${settings.elderMode ? 'min-h-[5rem]' : 'h-14'}`}>
            {(
              [
                { key: 'today', label: '今日', Icon: CalendarHeart },
                { key: 'guide', label: '指南', Icon: BookOpen },
                { key: 'stats', label: '统计', Icon: BarChart3 },
                { key: 'settings', label: '我的', Icon: User },
              ] as const
            ).map(({ key, label, Icon }) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 font-semibold transition-colors ${
                    settings.elderMode ? 'text-xs py-1.5' : 'text-[11px]'
                  } ${
                    active
                      ? 'text-[#E07A5F]'
                      : 'text-stone-400 dark:text-stone-500 hover:text-stone-600'
                  }`}
                >
                  {settings.elderMode && active && (
                    <span className="absolute top-0 inset-x-5 h-0.5 rounded-full bg-[#E07A5F]" />
                  )}
                  <Icon className={settings.elderMode ? 'w-6 h-6' : 'w-5 h-5'} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Toast Notification */}
        {toast && (
          <div
            style={{ top: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
            className="fixed left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-stone-800 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold shadow-lg pointer-events-none"
          >
            {toast}
          </div>
        )}

        {/* Quick Log Modals */}
        <FeedingModal
          open={feedingOpen}
          dateKey={dateKey}
          settings={settings}
          defaultFeedingMode={profile.feedingMode}
          lastBreastSide={statusSnapshot.lastBreastSide}
          feedingDefaults={feedingDefaults}
          editingRecord={editingFeeding}
          activeTimer={activeTimer}
          onStartBreastTimer={handleStartBreastTimer}
          onSave={handleSaveRecord}
          onDelete={handleDeleteRecord}
          onClose={() => {
            setFeedingOpen(false);
            setEditingFeeding(null);
          }}
        />

        <DiaperModal
          open={diaperOpen}
          dateKey={dateKey}
          elderMode={settings.elderMode}
          editingRecord={editingDiaper}
          onSave={handleSaveRecord}
          onDelete={handleDeleteRecord}
          onClose={() => {
            setDiaperOpen(false);
            setEditingDiaper(null);
          }}
        />

        <SleepModal
          open={sleepOpen}
          dateKey={dateKey}
          editingRecord={editingSleep}
          activeTimer={activeTimer}
          onStartSleepTimer={handleStartSleepTimer}
          onSave={handleSaveRecord}
          onDelete={handleDeleteRecord}
          onClose={() => {
            setSleepOpen(false);
            setEditingSleep(null);
          }}
        />

        <CareGrowthModal
          open={careGrowthOpen}
          dateKey={dateKey}
          settings={settings}
          initialTab={careGrowthTab}
          editingRecord={editingCareGrowth}
          onSave={handleSaveRecord}
          onDelete={handleDeleteRecord}
          onClose={() => {
            setCareGrowthOpen(false);
            setEditingCareGrowth(null);
          }}
        />

        {/* Lightweight Supplement Edit/Delete Sheet */}
        <BottomSheet
          open={Boolean(editingSupplement)}
          title="补剂打卡详情"
          onClose={() => setEditingSupplement(null)}
        >
          {editingSupplement && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 p-4 text-sm">
                <div className="font-bold text-emerald-800 dark:text-emerald-200">
                  {editingSupplement.name}
                </div>
                <div className="text-xs text-emerald-700/80 dark:text-emerald-300/80 mt-1">
                  打卡时间：{editingSupplement.dateKey} {formatTimeHHMM(editingSupplement.timestamp)}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await handleDeleteRecord(editingSupplement.id);
                  setEditingSupplement(null);
                }}
                className="w-full py-3 rounded-2xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 text-xs font-bold"
              >
                撤销 / 删除此次打卡
              </button>
            </div>
          )}
        </BottomSheet>
      </div>

      {/* Print / PDF Report Layout (hidden on screen, shown during print) */}
      <PrintReport report={printReport} />
    </>
  );
}

export default App;

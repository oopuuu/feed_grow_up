import { getCachedGuide, saveCachedGuide } from '../db/database';
import type { AppSettings, GuideSourceConfig, StageGuide } from '../types/baby';

export interface GuideFetchResult {
  guide: StageGuide;
  source: 'network' | 'cache';
  fetchedAt: number;
  offlineNotice?: string;
}

export const SUPPORTED_GUIDE_MONTHS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18] as const;

export const GUIDE_STAGE_TABS: { month: number; shortLabel: string }[] = [
  { month: 0, shortLabel: '0月新生' },
  { month: 1, shortLabel: '1月满月' },
  { month: 2, shortLabel: '2月龄' },
  { month: 3, shortLabel: '3月龄' },
  { month: 4, shortLabel: '4月龄' },
  { month: 5, shortLabel: '5月龄' },
  { month: 6, shortLabel: '6月辅食' },
  { month: 7, shortLabel: '7月龄' },
  { month: 8, shortLabel: '8月龄' },
  { month: 9, shortLabel: '9月龄' },
  { month: 10, shortLabel: '10月龄' },
  { month: 11, shortLabel: '11月龄' },
  { month: 12, shortLabel: '12–17月' },
  { month: 18, shortLabel: '18–24月' },
];

function validateStageGuide(data: unknown, expectedMonth: number): StageGuide {
  if (!data || typeof data !== 'object') {
    throw new Error('返回的育儿指南格式无效');
  }
  const obj = data as Partial<StageGuide>;
  if (!obj.stageLabel || !obj.headline || !obj.keyMetrics || !Array.isArray(obj.precautions) || !Array.isArray(obj.parentingTips)) {
    throw new Error('育儿指南缺少必要字段');
  }
  return {
    month: typeof obj.month === 'number' ? obj.month : expectedMonth,
    stageLabel: obj.stageLabel,
    ageRange: obj.ageRange || `${expectedMonth} 月龄`,
    headline: obj.headline,
    updatedAt: obj.updatedAt || new Date().toISOString().slice(0, 10),
    recommendSolids: Boolean(obj.recommendSolids),
    keyMetrics: {
      feedingRef: obj.keyMetrics.feedingRef || '',
      sleepRef: obj.keyMetrics.sleepRef || '',
      diaperRef: obj.keyMetrics.diaperRef || '',
      supplementsRef: obj.keyMetrics.supplementsRef || '',
    },
    precautions: obj.precautions.map((p) => ({
      title: String(p.title || ''),
      detail: String(p.detail || ''),
      level: p.level === 'important' ? 'important' : 'normal',
    })),
    parentingTips: obj.parentingTips.map((t) => ({
      category: String(t.category || '育儿技巧'),
      title: String(t.title || ''),
      steps: Array.isArray(t.steps) ? t.steps.map(String) : [],
    })),
    vaccines: Array.isArray(obj.vaccines) ? obj.vaccines.map(String) : [],
    disclaimer: obj.disclaimer || '本指南仅供科学育儿日常参考，如有异常请及时就医。',
  };
}

function buildCustomGuideUrl(baseUrl: string, monthKey: number): string {
  const trimmed = baseUrl.trim();
  if (!trimmed) {
    throw new Error('请先在设置中填写自定义远程 JSON 地址');
  }
  if (trimmed.includes('{month}')) {
    return trimmed.replace(/\{month\}/g, String(monthKey));
  }
  const normalized = trimmed.replace(/\/+$/, '');
  return `${normalized}/month-${monthKey}.json`;
}

async function fetchFromDefaultApi(monthKey: number): Promise<StageGuide> {
  const url = `/api/guides/month-${monthKey}.json?_t=${Date.now()}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`指南接口请求失败 (${res.status})`);
  }
  const json = await res.json();
  return validateStageGuide(json, monthKey);
}

async function fetchFromCustomUrl(monthKey: number, cfg: GuideSourceConfig): Promise<StageGuide> {
  const rawUrl = buildCustomGuideUrl(cfg.customBaseUrl, monthKey);
  const sep = rawUrl.includes('?') ? '&' : '?';
  const url = `${rawUrl}${sep}_t=${Date.now()}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`自定义远程地址请求失败 (${res.status})`);
  }
  const json = await res.json();
  // Support wrapped { data: StageGuide } API convention as well as direct StageGuide JSON
  const payload = json && typeof json === 'object' && 'data' in json && json.data ? json.data : json;
  return validateStageGuide(payload, monthKey);
}

function extractJsonObject(rawText: string): unknown {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('AI 未返回有效 JSON 内容');
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}

async function fetchFromAiApi(
  monthKey: number,
  cfg: GuideSourceConfig,
  babyAgeText?: string,
): Promise<StageGuide> {
  const endpoint = cfg.aiBaseUrl.trim().replace(/\/+$/, '');
  if (!endpoint || !cfg.aiApiKey.trim()) {
    throw new Error('请先在设置中填写完整的 AI 接口地址和 API Key');
  }
  const chatUrl = endpoint.endsWith('/chat/completions') ? endpoint : `${endpoint}/chat/completions`;
  const systemPrompt =
    '你是一位权威的中国三甲医院儿科保健医生与科学育儿专家。请严格只输出一段合法的 JSON，不要输出任何额外说明或 Markdown 以外的文字。';
  const userPrompt = `请针对「${monthKey} 月龄」婴幼儿${babyAgeText ? `（当前宝宝实际月龄：${babyAgeText}）` : ''}，生成专业、温暖、实操性强的养育注意事项与抚养技巧 JSON，严格遵守以下字段结构：
{
  "month": ${monthKey},
  "stageLabel": "如：满月期",
  "ageRange": "如：1–2 月龄",
  "headline": "一句话核心重点",
  "updatedAt": "${new Date().toISOString().slice(0, 10)}",
  "recommendSolids": ${monthKey >= 6},
  "keyMetrics": {
    "feedingRef": "喂养参考",
    "sleepRef": "睡眠与清醒窗口参考",
    "diaperRef": "大小便参考",
    "supplementsRef": "补剂参考（如VD3/AD）"
  },
  "precautions": [
    { "title": "注意事项标题", "detail": "具体细节", "level": "important" }
  ],
  "parentingTips": [
    { "category": "分类如防胀气/睡眠/互动", "title": "技巧标题", "steps": ["实操步骤1", "实操步骤2"] }
  ],
  "vaccines": ["当月龄推荐疫苗与体检"],
  "disclaimer": "医学参考免责提示"
}`;

  const res = await fetch(chatUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.aiApiKey.trim()}`,
    },
    body: JSON.stringify({
      model: cfg.aiModel.trim() || 'deepseek-chat',
      temperature: 0.4,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`AI 接口请求失败 (${res.status})`);
  }

  const data = await res.json();
  const content: string = data?.choices?.[0]?.message?.content ?? '';
  const parsed = extractJsonObject(content);
  return validateStageGuide(parsed, monthKey);
}

export async function fetchStageGuide(
  monthKey: number,
  settings: AppSettings,
  options?: { forceRefresh?: boolean; babyAgeText?: string },
): Promise<GuideFetchResult> {
  const mode = settings.guideSource.mode;
  const cacheKey = `${mode}:${monthKey}`;
  const now = Date.now();

  try {
    let guide: StageGuide;
    if (mode === 'custom_url') {
      guide = await fetchFromCustomUrl(monthKey, settings.guideSource);
    } else if (mode === 'ai_api') {
      // Avoid burning AI tokens repeatedly unless user asks for refresh or cache is stale (>24h)
      if (!options?.forceRefresh) {
        const cached = await getCachedGuide(cacheKey);
        if (cached && now - cached.fetchedAt < 24 * 60 * 60 * 1000) {
          return {
            guide: cached.guide,
            source: 'cache',
            fetchedAt: cached.fetchedAt,
          };
        }
      }
      guide = await fetchFromAiApi(monthKey, settings.guideSource, options?.babyAgeText);
    } else {
      guide = await fetchFromDefaultApi(monthKey);
    }

    await saveCachedGuide({
      cacheKey,
      month: monthKey,
      mode,
      fetchedAt: now,
      guide,
    });

    return {
      guide,
      source: 'network',
      fetchedAt: now,
    };
  } catch (err) {
    // Fallback to IndexedDB cache when offline or network request fails
    const cached = await getCachedGuide(cacheKey);
    if (cached) {
      const msg = err instanceof Error ? err.message : '网络不可用';
      return {
        guide: cached.guide,
        source: 'cache',
        fetchedAt: cached.fetchedAt,
        offlineNotice: `当前网络不可用（${msg}），已显示上次缓存内容`,
      };
    }

    // Secondary fallback: try default mode cache if user switched modes offline
    if (mode !== 'default') {
      const fallbackCached = await getCachedGuide(`default:${monthKey}`);
      if (fallbackCached) {
        return {
          guide: fallbackCached.guide,
          source: 'cache',
          fetchedAt: fallbackCached.fetchedAt,
          offlineNotice: '自定义接口连接失败，已临时回退到默认缓存指南',
        };
      }
    }

    throw err;
  }
}

export async function testGuideSourceConnection(
  settings: AppSettings,
  testMonth = 1,
): Promise<{ ok: boolean; message: string }> {
  try {
    const result = await fetchStageGuide(testMonth, settings, { forceRefresh: true });
    if (result.source === 'network') {
      return {
        ok: true,
        message: `连接成功！已动态获取「${result.guide.stageLabel}」最新指南。`,
      };
    }
    return {
      ok: false,
      message: result.offlineNotice || '未能通过网络拉取，仅命中本地缓存。',
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : '连接测试失败，请检查网络或配置。',
    };
  }
}

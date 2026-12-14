import React, { useMemo, useState } from 'react';
import { BarChart3, Droplets, HeartPulse, Milk, Moon } from 'lucide-react';
import type { BabyProfile, BabyRecord } from '../types/baby';
import { computeRangeSeries } from '../utils/stats';
import { formatDurationMin, toDateKey } from '../utils/time';

interface StatsPageProps {
  profile: BabyProfile;
  allRecords: BabyRecord[];
  elderMode?: boolean;
}

interface BarChartProps {
  items: { label: string; value: number; tooltip?: string }[];
  colorClass: string;
  barFill: string;
  unit: string;
  emptyText: string;
  elderMode?: boolean;
}

const SimpleBarChart: React.FC<BarChartProps> = ({
  items,
  barFill,
  unit,
  emptyText,
  elderMode = false,
}) => {
  const maxVal = Math.max(...items.map((i) => i.value), 0);
  if (maxVal === 0) {
    return (
      <div className="h-28 flex items-center justify-center text-xs text-stone-400">
        {emptyText}
      </div>
    );
  }

  const width = 320;
  const height = 112;
  const padBottom = 18;
  const padTop = 14;
  const plotH = height - padBottom - padTop;
  const step = width / items.length;
  const barW = Math.max(4, Math.min(20, step * 0.6));

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={`w-full overflow-visible ${elderMode ? 'h-40' : 'h-32'}`}>
      <line
        x1={0}
        y1={height - padBottom}
        x2={width}
        y2={height - padBottom}
        className="stroke-stone-200 dark:stroke-stone-800"
        strokeWidth={1}
      />
      {items.map((item, idx) => {
        const barH = maxVal > 0 ? (item.value / maxVal) * plotH : 0;
        const x = idx * step + (step - barW) / 2;
        const y = height - padBottom - barH;
        const showLabel =
          items.length <= 10 || idx === 0 || idx === items.length - 1 || idx % 5 === 0;
        return (
          <g key={item.label}>
            <title>{`${item.label}: ${item.value}${unit}`}</title>
            <rect
              x={x}
              y={y}
              width={barW}
              height={Math.max(barH, item.value > 0 ? 2 : 0)}
              rx={3}
              fill={barFill}
              className="transition-all"
            />
            {items.length <= 10 && item.value > 0 && (
              <text
                x={x + barW / 2}
                y={Math.max(10, y - 3)}
                textAnchor="middle"
                className={
                  elderMode
                    ? 'fill-stone-700 dark:fill-stone-200 text-[10px] font-semibold'
                    : 'fill-stone-500 dark:fill-stone-400 text-[8px]'
                }
              >
                {item.value}
              </text>
            )}
            {showLabel && (
              <text
                x={x + barW / 2}
                y={height - 4}
                textAnchor="middle"
                className={
                  elderMode
                    ? 'fill-stone-700 dark:fill-stone-200 text-[10px] font-semibold'
                    : 'fill-stone-400 text-[8px]'
                }
              >
                {item.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

export const StatsPage: React.FC<StatsPageProps> = ({ profile, allRecords, elderMode = false }) => {
  const [rangeDays, setRangeDays] = useState<7 | 30>(7);
  const todayKey = toDateKey(new Date());

  const { daily, growth } = useMemo(
    () => computeRangeSeries(allRecords, rangeDays, todayKey),
    [allRecords, rangeDays, todayKey],
  );

  const avgMilk = useMemo(() => {
    const active = daily.filter((d) => d.milkMl > 0);
    if (active.length === 0) return 0;
    return Math.round(active.reduce((s, d) => s + d.milkMl, 0) / active.length);
  }, [daily]);

  const avgSleepMin = useMemo(() => {
    const active = daily.filter((d) => d.sleepMinutes > 0);
    if (active.length === 0) return 0;
    return Math.round(active.reduce((s, d) => s + d.sleepMinutes, 0) / active.length);
  }, [daily]);

  const weightPoints = growth.filter((g) => g.weightKg !== undefined);
  const heightPoints = growth.filter((g) => g.heightCm !== undefined);

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-stone-800 dark:text-stone-100 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#E07A5F]" />
            趋势与成长曲线
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            {profile.name}的喂养、睡眠、尿布及生长发育趋势
          </p>
        </div>

        <div className="flex rounded-xl bg-white dark:bg-[#1E1E24] border border-stone-200/80 dark:border-stone-800 p-0.5">
          {([7, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setRangeDays(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                rangeDays === d
                  ? 'bg-[#E07A5F] text-white'
                  : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              近{d}天
            </button>
          ))}
        </div>
      </header>

      {/* Milk Chart */}
      <section className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
            <Milk className="w-4 h-4 text-[#E07A5F]" />
            每日奶量趋势（瓶喂/配方奶 ml）
          </h2>
          <span className="text-[11px] text-stone-500 dark:text-stone-400">
            有记录日均 {avgMilk} ml
          </span>
        </div>
        <SimpleBarChart
          items={daily.map((d) => ({ label: d.label, value: d.milkMl }))}
          colorClass="text-[#E07A5F]"
          barFill="#E07A5F"
          unit=" ml"
          emptyText="近阶段暂无瓶喂/配方奶奶量记录"
          elderMode={elderMode}
        />
      </section>

      {/* Sleep Chart */}
      <section className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
            <Moon className="w-4 h-4 text-indigo-500" />
            每日睡眠时长（小时）
          </h2>
          <span className="text-[11px] text-stone-500 dark:text-stone-400">
            有记录日均 {formatDurationMin(avgSleepMin)}
          </span>
        </div>
        <SimpleBarChart
          items={daily.map((d) => ({
            label: d.label,
            value: Number((d.sleepMinutes / 60).toFixed(1)),
          }))}
          colorClass="text-indigo-500"
          barFill="#6366F1"
          unit=" 小时"
          emptyText="近阶段暂无睡眠时长记录"
          elderMode={elderMode}
        />
      </section>

      {/* Diaper Chart */}
      <section className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
            <Droplets className="w-4 h-4 text-sky-500" />
            每日换尿布次数（小便 + 大便）
          </h2>
          <div className="flex items-center gap-2 text-[10px] text-stone-500">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-sky-500" /> 小便
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500" /> 大便
            </span>
          </div>
        </div>
        {daily.every((d) => d.peeCount === 0 && d.poopCount === 0) ? (
          <div className="h-24 flex items-center justify-center text-xs text-stone-400">
            近阶段暂无换尿布记录
          </div>
        ) : (
          <svg viewBox="0 0 320 112" className={`w-full overflow-visible ${elderMode ? 'h-40' : 'h-32'}`}>
            <line
              x1={0}
              y1={94}
              x2={320}
              y2={94}
              className="stroke-stone-200 dark:stroke-stone-800"
              strokeWidth={1}
            />
            {(() => {
              const maxD = Math.max(...daily.map((d) => Math.max(d.peeCount, d.poopCount)), 1);
              const step = 320 / daily.length;
              const bw = Math.max(3, Math.min(10, step * 0.34));
              return daily.map((d, idx) => {
                const cx = idx * step + step / 2;
                const h1 = (d.peeCount / maxD) * 68;
                const h2 = (d.poopCount / maxD) * 68;
                const showLabel =
                  daily.length <= 10 || idx === 0 || idx === daily.length - 1 || idx % 5 === 0;
                return (
                  <g key={d.dateKey}>
                    <title>{`${d.label} 小便${d.peeCount}次 / 大便${d.poopCount}次`}</title>
                    <rect
                      x={cx - bw - 1}
                      y={94 - h1}
                      width={bw}
                      height={h1}
                      rx={2}
                      fill="#0EA5E9"
                    />
                    <rect
                      x={cx + 1}
                      y={94 - h2}
                      width={bw}
                      height={h2}
                      rx={2}
                      fill="#F59E0B"
                    />
                    {showLabel && (
                      <text
                        x={cx}
                        y={108}
                        textAnchor="middle"
                        className={
                          elderMode
                            ? 'fill-stone-700 dark:fill-stone-200 text-[10px] font-semibold'
                            : 'fill-stone-400 text-[8px]'
                        }
                      >
                        {d.label}
                      </text>
                    )}
                  </g>
                );
              });
            })()}
          </svg>
        )}
      </section>

      {/* Growth Curve & Records */}
      <section className="rounded-2xl bg-white dark:bg-[#1E1E24] border border-stone-200/70 dark:border-stone-800 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
            <HeartPulse className="w-4 h-4 text-rose-500" />
            身高体重与体温记录
          </h2>
          <span className="text-[11px] text-stone-400">共 {growth.length} 次测量</span>
        </div>

        {weightPoints.length >= 2 && (
          <div className="space-y-1">
            <div className="text-[11px] text-stone-500 dark:text-stone-400">体重变化 (kg)</div>
            <svg viewBox="0 0 320 96" className={`w-full overflow-visible ${elderMode ? 'h-32' : 'h-24'}`}>
              {(() => {
                const vals = weightPoints.map((p) => p.weightKg!);
                const minV = Math.min(...vals);
                const maxV = Math.max(...vals);
                const span = Math.max(0.5, maxV - minV);
                const coords = weightPoints.map((p, i) => {
                  const x = 18 + (i / (weightPoints.length - 1)) * 284;
                  const y = 76 - ((p.weightKg! - minV) / span) * 54;
                  return { x, y, val: p.weightKg!, label: p.dateKey.slice(5) };
                });
                const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
                return (
                  <>
                    <polyline
                      fill="none"
                      stroke="#E07A5F"
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={polyline}
                    />
                    {coords.map((c, idx) => (
                      <g key={idx}>
                        <circle cx={c.x} cy={c.y} r={3.5} fill="#E07A5F" />
                        <text
                          x={c.x}
                          y={c.y - 7}
                          textAnchor="middle"
                          className={
                            elderMode
                              ? 'fill-stone-700 dark:fill-stone-200 text-[10px] font-semibold'
                              : 'fill-stone-600 dark:fill-stone-300 text-[8px] font-semibold'
                          }
                        >
                          {c.val}
                        </text>
                        <text
                          x={c.x}
                          y={92}
                          textAnchor="middle"
                          className={
                            elderMode
                              ? 'fill-stone-700 dark:fill-stone-200 text-[10px] font-semibold'
                              : 'fill-stone-400 text-[8px]'
                          }
                        >
                          {c.label}
                        </text>
                      </g>
                    ))}
                  </>
                );
              })()}
            </svg>
          </div>
        )}

        {growth.length === 0 ? (
          <p className="text-xs text-stone-400 text-center py-4">
            暂无成长测量记录，可在首页「护理测量」中添加体重、身长、体温
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-stone-100 dark:border-stone-800 text-stone-400">
                  <th className="py-1.5 font-medium">日期</th>
                  <th className="py-1.5 font-medium">体重</th>
                  <th className="py-1.5 font-medium">身长</th>
                  <th className="py-1.5 font-medium">头围</th>
                  <th className="py-1.5 font-medium">体温</th>
                </tr>
              </thead>
              <tbody>
                {[...growth]
                  .reverse()
                  .slice(0, 12)
                  .map((g, i) => (
                    <tr
                      key={i}
                      className="border-b border-stone-50 dark:border-stone-800/60 text-stone-700 dark:text-stone-200"
                    >
                      <td className="py-2 tabular-nums">{g.dateKey}</td>
                      <td className="py-2">{g.weightKg !== undefined ? `${g.weightKg} kg` : '-'}</td>
                      <td className="py-2">{g.heightCm !== undefined ? `${g.heightCm} cm` : '-'}</td>
                      <td className="py-2">{g.headCm !== undefined ? `${g.headCm} cm` : '-'}</td>
                      <td
                        className={`py-2 ${
                          g.tempC !== undefined && g.tempC >= 37.5
                            ? 'text-red-500 font-bold'
                            : ''
                        }`}
                      >
                        {g.tempC !== undefined ? `${g.tempC} ℃` : '-'}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        {heightPoints.length > 0 && (
          <p className="text-[11px] text-stone-400">
            最新身长：{heightPoints[heightPoints.length - 1].heightCm} cm（{heightPoints[heightPoints.length - 1].dateKey}）
          </p>
        )}
      </section>
    </div>
  );
};

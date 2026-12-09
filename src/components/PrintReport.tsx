import React from 'react';
import type { StructuredReport } from '../services/exportService';
import { formatRecordDetail, formatRecordTypeLabel } from '../services/exportService';
import { formatDurationMin, formatTimeHHMM } from '../utils/time';

interface PrintReportProps {
  report: StructuredReport | null;
}

export const PrintReport: React.FC<PrintReportProps> = ({ report }) => {
  if (!report) return null;

  return (
    <div className="print-only-sheet text-stone-900 bg-white">
      <div className="border-b-2 border-[#E07A5F] pb-3 mb-4 text-center">
        <h1 className="text-xl font-bold text-stone-900">
          {report.babyName} · 科学育婴成长记录报告
        </h1>
        <p className="text-xs text-stone-600 mt-1">
          出生日期：{report.birthDate} ｜ 当前月龄：{report.currentAgeText} ｜ 统计区间：{report.rangeLabel}
        </p>
      </div>

      <div className="mb-4">
        <h2 className="text-sm font-bold mb-2 text-stone-800">一、阶段汇总</h2>
        <table className="w-full border-collapse text-xs print-table">
          <tbody>
            <tr>
              <td className="border border-stone-300 bg-stone-100 px-2.5 py-1.5 font-semibold w-1/4">有效记录天数</td>
              <td className="border border-stone-300 px-2.5 py-1.5 w-1/4">{report.totalDaysCount} 天</td>
              <td className="border border-stone-300 bg-stone-100 px-2.5 py-1.5 font-semibold w-1/4">总喂养次数</td>
              <td className="border border-stone-300 px-2.5 py-1.5 w-1/4">{report.totals.feedingCount} 次</td>
            </tr>
            <tr>
              <td className="border border-stone-300 bg-stone-100 px-2.5 py-1.5 font-semibold">奶量合计（瓶喂/配方）</td>
              <td className="border border-stone-300 px-2.5 py-1.5">{report.totals.totalMilkMl} ml</td>
              <td className="border border-stone-300 bg-stone-100 px-2.5 py-1.5 font-semibold">母乳亲喂累计</td>
              <td className="border border-stone-300 px-2.5 py-1.5">{report.totals.breastDirectMinutes} 分钟</td>
            </tr>
            <tr>
              <td className="border border-stone-300 bg-stone-100 px-2.5 py-1.5 font-semibold">换尿布（小便/大便）</td>
              <td className="border border-stone-300 px-2.5 py-1.5">
                小便 {report.totals.peeCount} 次 / 大便 {report.totals.poopCount} 次
              </td>
              <td className="border border-stone-300 bg-stone-100 px-2.5 py-1.5 font-semibold">日均睡眠</td>
              <td className="border border-stone-300 px-2.5 py-1.5">
                {formatDurationMin(report.totals.avgSleepMinutesPerDay)}
              </td>
            </tr>
            {(report.totals.latestWeightKg !== undefined ||
              report.totals.latestHeightCm !== undefined ||
              report.totals.latestTempC !== undefined) && (
              <tr>
                <td className="border border-stone-300 bg-stone-100 px-2.5 py-1.5 font-semibold">最近体重 / 身长</td>
                <td className="border border-stone-300 px-2.5 py-1.5">
                  {report.totals.latestWeightKg ?? '-'} kg / {report.totals.latestHeightCm ?? '-'} cm
                </td>
                <td className="border border-stone-300 bg-stone-100 px-2.5 py-1.5 font-semibold">最近体温</td>
                <td className="border border-stone-300 px-2.5 py-1.5">
                  {report.totals.latestTempC !== undefined ? `${report.totals.latestTempC} ℃` : '-'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div>
        <h2 className="text-sm font-bold mb-2 text-stone-800">二、每日详细记录</h2>
        {report.days.length === 0 ? (
          <p className="text-xs text-stone-500">所选区间暂无记录。</p>
        ) : (
          report.days.map((day) => (
            <div key={day.dateKey} className="print-day-block border border-stone-300 rounded-md p-2.5">
              <div className="flex justify-between items-baseline border-b border-stone-200 pb-1 mb-1.5">
                <span className="font-bold text-xs">
                  {day.dateKey}（{day.ageDisplay}）
                </span>
                <span className="text-[11px] text-stone-600">
                  喂养 {day.summary.feedingCount} 次 · 奶量 {day.summary.totalMilkMl} ml · 小便 {day.summary.peeCount} / 大便 {day.summary.poopCount} · 睡眠 {formatDurationMin(day.summary.sleepMinutes)}
                </span>
              </div>

              {day.records.length > 0 && (
                <table className="w-full border-collapse text-[11px] print-table mb-1.5">
                  <thead>
                    <tr className="bg-stone-100">
                      <th className="border border-stone-300 px-2 py-1 text-left w-14">时间</th>
                      <th className="border border-stone-300 px-2 py-1 text-left w-20">类型</th>
                      <th className="border border-stone-300 px-2 py-1 text-left">详情</th>
                    </tr>
                  </thead>
                  <tbody>
                    {day.records.map((rec) => (
                      <tr key={rec.id}>
                        <td className="border border-stone-300 px-2 py-1">{formatTimeHHMM(rec.timestamp)}</td>
                        <td className="border border-stone-300 px-2 py-1">{formatRecordTypeLabel(rec)}</td>
                        <td className="border border-stone-300 px-2 py-1">{formatRecordDetail(rec)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {(day.supplements.length > 0 || day.care.length > 0) && (
                <p className="text-[11px] text-stone-700">
                  <strong>补剂与护理：</strong>
                  {[
                    day.supplements.length > 0 ? `补剂(${day.supplements.join('、')})` : '',
                    day.care.length > 0 ? `护理(${day.care.join('、')})` : '',
                  ]
                    .filter(Boolean)
                    .join('；')}
                </p>
              )}
              {day.dailyNote && (
                <p className="text-[11px] text-stone-700 mt-0.5">
                  <strong>喂养心得/备注：</strong>
                  {day.dailyNote}
                </p>
              )}
            </div>
          ))
        )}
      </div>

      <p className="text-[10px] text-stone-500 text-right mt-3">
        由「宝宝成长记」导出 · {report.generatedAt}
      </p>
    </div>
  );
};

export interface BabyAgeInfo {
  months: number;
  days: number;
  totalDays: number;
  stageMonth: number;
  displayText: string;
  dayCountText: string;
}

function parseYmd(ymd: string): { year: number; month: number; day: number } {
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
  }
  return { year: parts[0], month: parts[1], day: parts[2] };
}

function daysInMonth(year: number, month1Based: number): number {
  return new Date(year, month1Based, 0).getDate();
}

export function mapMonthToGuideKey(months: number): number {
  if (months <= 0) return 0;
  if (months <= 12) return months;
  if (months <= 17) return 12;
  return 18;
}

export function calcBabyAge(birthDate: string, targetDate: Date = new Date()): BabyAgeInfo {
  const birth = parseYmd(birthDate);
  const tYear = targetDate.getFullYear();
  const tMonth = targetDate.getMonth() + 1;
  const tDay = targetDate.getDate();

  const birthUtc = Date.UTC(birth.year, birth.month - 1, birth.day);
  const targetUtc = Date.UTC(tYear, tMonth - 1, tDay);
  const diffDays = Math.floor((targetUtc - birthUtc) / 86400000);

  if (diffDays < 0) {
    return {
      months: 0,
      days: 0,
      totalDays: 0,
      stageMonth: 0,
      displayText: '尚未出生',
      dayCountText: '预产/待出生',
    };
  }

  let months = (tYear - birth.year) * 12 + (tMonth - birth.month);
  let anchorDay = Math.min(birth.day, daysInMonth(tYear, tMonth));

  if (tDay < anchorDay) {
    months -= 1;
    const prevMonthYear = tMonth === 1 ? tYear - 1 : tYear;
    const prevMonth = tMonth === 1 ? 12 : tMonth - 1;
    const prevMonthLen = daysInMonth(prevMonthYear, prevMonth);
    const prevAnchorDay = Math.min(birth.day, prevMonthLen);
    const days = prevMonthLen - prevAnchorDay + tDay;
    const safeMonths = Math.max(0, months);
    return {
      months: safeMonths,
      days,
      totalDays: diffDays + 1,
      stageMonth: mapMonthToGuideKey(safeMonths),
      displayText: formatAgeDisplay(safeMonths, days),
      dayCountText: `出生第 ${diffDays + 1} 天`,
    };
  }

  const days = tDay - anchorDay;
  const safeMonths = Math.max(0, months);
  return {
    months: safeMonths,
    days,
    totalDays: diffDays + 1,
    stageMonth: mapMonthToGuideKey(safeMonths),
    displayText: formatAgeDisplay(safeMonths, days),
    dayCountText: `出生第 ${diffDays + 1} 天`,
  };
}

function formatAgeDisplay(months: number, days: number): string {
  if (months === 0) {
    return `出生第 ${days} 天`;
  }
  if (days === 0) {
    return `满 ${months} 个月`;
  }
  return `满 ${months} 月零 ${days} 天`;
}

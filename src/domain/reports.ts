export type ConsumptionSource = 'manual' | 'label';
export interface ConsumptionRecord {
  id: string;
  timestamp: string;
  volumeMl: number;
  waterType: string;
  source: ConsumptionSource;
  isExample: boolean;
}
export interface MonthTotal { year: number; month: number; liters: number }

const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const liters = (ml: number) => ml / 1000;

export function monthlyTotals(records: ConsumptionRecord[], year: number): MonthTotal[] {
  const byMonth = new Map<number, number>();
  records.forEach((record) => {
    const date = new Date(record.timestamp);
    if (date.getFullYear() === year && Number.isFinite(date.getTime())) {
      byMonth.set(date.getMonth() + 1, (byMonth.get(date.getMonth() + 1) ?? 0) + liters(record.volumeMl));
    }
  });
  return Array.from({ length: 12 }, (_, i) => ({ year, month: i + 1, liters: byMonth.get(i + 1) ?? 0 }));
}

export function annualSummary(records: ConsumptionRecord[], year: number) {
  const months = monthlyTotals(records, year);
  const bestMonth = months.reduce<MonthTotal | null>((best, current) => current.liters > (best?.liters ?? 0) ? current : best, null);
  const activeDays = new Set(records.filter((r) => new Date(r.timestamp).getFullYear() === year).map((r) => new Date(r.timestamp).toISOString().slice(0, 10))).size;
  const daysElapsed = year === new Date().getFullYear() ? new Date().getDate() + (new Date().getMonth() * 30) : 365;
  return { months, bestMonth: bestMonth?.liters ? bestMonth : null, activeDays, consistencyPercent: daysElapsed > 0 ? Math.min(100, Math.round(activeDays / daysElapsed * 100)) : 0 };
}

export function monthlyComparison(records: ConsumptionRecord[], year: number, month: number) {
  const totalFor = (y: number, m: number) => records.filter((r) => {
    const d = new Date(r.timestamp); return d.getFullYear() === y && d.getMonth() + 1 === m;
  }).reduce((sum, r) => sum + r.volumeMl, 0);
  const previousDate = new Date(year, month - 2, 1);
  const currentMl = totalFor(year, month);
  const previousMl = totalFor(previousDate.getFullYear(), previousDate.getMonth() + 1);
  return { currentMl, previousMl, deltaMl: currentMl - previousMl, deltaPercent: previousMl === 0 ? null : ((currentMl - previousMl) / previousMl) * 100 };
}

export function totalBreakdown(records: ConsumptionRecord[]) {
  const byType: Record<string, number> = {};
  const bySource: Record<ConsumptionSource, number> = { manual: 0, label: 0 };
  records.forEach((r) => { byType[r.waterType] = (byType[r.waterType] ?? 0) + r.volumeMl; bySource[r.source] += r.volumeMl; });
  const totalMl = records.reduce((sum, r) => sum + r.volumeMl, 0);
  const byMonth = new Map<string, number>();
  records.forEach((r) => { const date = new Date(r.timestamp); if (!Number.isNaN(date.getTime())) byMonth.set(monthKey(date), (byMonth.get(monthKey(date)) ?? 0) + r.volumeMl); });
  return { totalMl, byType, bySource, timeline: [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, ml]) => ({ month, liters: liters(ml) })) };
}

function csvCell(value: unknown): string {
  const text = String(value ?? '');
  return /[;",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
export function recordsToCsv(records: ConsumptionRecord[]): string {
  const header = ['ID', 'Data e hora', 'Volume (ml)', 'Tipo de água', 'Origem', 'Exemplo'];
  const rows = records.map((r) => [r.id, r.timestamp, r.volumeMl, r.waterType, r.source === 'manual' ? 'Manual' : 'Rótulo', r.isExample ? 'Sim' : 'Não']);
  return `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n')}`;
}

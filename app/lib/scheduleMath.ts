// Shared date/schedule math for the cost-weighted construction schedule —
// used wherever we need to turn a project's (start_date, duration_months)
// baseline plus each POW item's (start_month_offset, end_month_offset) into
// a planned % complete as of some date. Kept in one place so the S-Curve,
// Gantt chart, and Record Actual Progress table all agree on the formula.

const MS_PER_MONTH = 30.4375 * 86400000;

/** Fractional months between two ISO ("YYYY-MM-DD") dates, floored at 0. */
export function monthsBetween(fromDate: string, toDate: string): number {
  const from = new Date(fromDate + "T00:00:00");
  const to = new Date(toDate + "T00:00:00");
  return Math.max(0, (to.getTime() - from.getTime()) / MS_PER_MONTH);
}

/** Today as an ISO date string (local time). */
export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Last calendar day of a "YYYY-MM" period, as an ISO date string. */
export function periodEndDate(period: string): string {
  const [y, m] = period.split("-").map(Number);
  const last = new Date(y, m, 0); // day 0 of next month = last day of this month
  return `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, "0")}-${String(last.getDate()).padStart(2, "0")}`;
}

/**
 * Planned cumulative % complete for one POW item, given how many months
 * have elapsed since the project's schedule start date, and that item's own
 * planned start/end month offsets within the overall schedule.
 */
export function plannedPctForItem(elapsedMonths: number, startOffset: number, endOffset: number): number {
  if (elapsedMonths <= startOffset) return 0;
  if (elapsedMonths >= endOffset) return 100;
  if (endOffset > startOffset) {
    return ((elapsedMonths - startOffset) / (endOffset - startOffset)) * 100;
  }
  return 100;
}

export function monthLabel(period: string): string {
  return new Date(period + "T00:00:00").toLocaleString("en", { month: "short", year: "numeric" });
}

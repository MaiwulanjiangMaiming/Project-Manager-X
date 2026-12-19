/** Date-only deadlines expire at the end of the selected local calendar day. */
export function parseDueDate(input: string): number | undefined {
  if (!input) return undefined;
  const timestamp = new Date(input + 'T23:59:59.999').getTime();
  return Number.isFinite(timestamp) ? timestamp : undefined;
}

export function dateInputValue(timestamp?: number): string {
  if (timestamp == null) return '';
  const date = new Date(timestamp);
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return [year, month, day].join('-');
}

// Compare calendar dates, including 23- and 25-hour days across daylight saving changes.
export function daysUntil(timestamp: number, now: Date): number {
  const calendarDay = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return (calendarDay(new Date(timestamp)) - calendarDay(now)) / 86_400_000;
}

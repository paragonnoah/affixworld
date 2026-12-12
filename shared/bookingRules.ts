export function bookingDays(start: string, end: string): number {
  const parse = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
      throw new Error("Choose valid booking dates.");
    const date = new Date(value + "T00:00:00Z");
    if (
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    )
      throw new Error("Choose valid booking dates.");
    return date.getTime();
  };
  const days = (parse(end) - parse(start)) / 86400000;
  if (days < 1) throw new Error("The end date must be after the start date.");
  return days;
}
export function requireMinimumDays(
  start: string,
  end: string,
  minimum = 1
): number {
  const days = bookingDays(start, end);
  if (days < minimum)
    throw new Error(
      `This listing requires a minimum booking of ${minimum} days.`
    );
  return days;
}
export function earliestEndDate(start: string, minimum: number): string {
  if (!start) return "";
  const date = new Date(start + "T00:00:00Z");
  if (!Number.isFinite(date.getTime())) return "";
  date.setUTCDate(date.getUTCDate() + minimum);
  return date.toISOString().slice(0, 10);
}
export function durationDiscount(
  units: number,
  weekly: unknown,
  monthly: unknown
): number {
  const discount =
    units >= 28 && Number(monthly) > 0
      ? Number(monthly)
      : units >= 7
        ? Number(weekly || 0)
        : 0;
  return Math.max(0, Math.min(100, Number.isFinite(discount) ? discount : 0));
}
export function discountedTotal(
  inclusiveUnit: number,
  units: number,
  discount: number
): number {
  return (
    Math.round(Math.round(inclusiveUnit * 100) * units * (1 - discount / 100)) /
    100
  );
}

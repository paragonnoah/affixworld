import crypto from "crypto";

export function generateCalendarToken(stayId: number): string {
  return crypto
    .createHmac("sha256", process.env.JWT_SECRET ?? "affix_ical_secret")
    .update(`stay-${stayId}`)
    .digest("hex")
    .slice(0, 32);
}

export function formatICalDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

export function formatICalDateOnly(date: Date): string {
  return date.toISOString().split("T")[0].replace(/-/g, "");
}

/** Generate an iCal (.ics) feed for a stay listing */
export function buildICalFeed(opts: {
  stayId: number;
  title: string;
  location: string;
  appUrl: string;
  blockedRanges: { start: Date; end: Date; summary?: string }[];
}): string {
  const now = formatICalDate(new Date());
  const events = opts.blockedRanges.map((range, i) => {
    const uid = `affix-stay-${opts.stayId}-${i}@affix.com`;
    return [
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${formatICalDateOnly(range.start)}`,
      `DTEND;VALUE=DATE:${formatICalDateOnly(range.end)}`,
      `SUMMARY:${range.summary ?? "Not available"}`,
      `DESCRIPTION:Booked via Affix - ${opts.title}`,
      "END:VEVENT",
    ].join("\r\n");
  });

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Affix//Stay Booking Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${opts.title} – Affix`,
    `X-WR-TIMEZONE:Africa/Nairobi`,
    ...events,
    "END:VCALENDAR",
  ].join("\r\n");
}

/** Parse an iCal feed and return blocked date ranges */
export function parseICalFeed(ical: string): { start: Date; end: Date; summary: string }[] {
  const ranges: { start: Date; end: Date; summary: string }[] = [];
  const eventBlocks = ical.split("BEGIN:VEVENT").slice(1);

  for (const block of eventBlocks) {
    const get = (key: string) => {
      const match = block.match(new RegExp(`${key}[^:]*:([^\r\n]+)`));
      return match ? match[1].trim() : "";
    };

    const rawStart = get("DTSTART");
    const rawEnd   = get("DTEND");
    const summary  = get("SUMMARY") || "Blocked";

    if (!rawStart) continue;

    const parseDate = (raw: string): Date | null => {
      const clean = raw.replace(/[TZ]/g, "");
      if (clean.length === 8) {
        // DATE-only: YYYYMMDD
        return new Date(`${clean.slice(0,4)}-${clean.slice(4,6)}-${clean.slice(6,8)}T00:00:00Z`);
      }
      if (clean.length >= 14) {
        return new Date(`${clean.slice(0,4)}-${clean.slice(4,6)}-${clean.slice(6,8)}T${clean.slice(8,10)}:${clean.slice(10,12)}:${clean.slice(12,14)}Z`);
      }
      return null;
    };

    const start = parseDate(rawStart);
    const end   = rawEnd ? parseDate(rawEnd) : start;
    if (start && end) ranges.push({ start, end, summary });
  }

  return ranges;
}

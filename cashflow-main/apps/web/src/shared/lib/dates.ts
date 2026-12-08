/*
 * Date-divider ladder adapted from crafter-station/whatsapp-components (MIT):
 * Today, Yesterday, a weekday within the last week, then a date.
 */

export function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function calendarDaysAgo(date: Date, now: Date) {
  const startOf = (value: Date) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  return Math.round((startOf(now) - startOf(date)) / 86_400_000);
}

const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "long" });
const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long" });
const dayMonthYear = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const shortDate = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
});
const time = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });

export function formatDateDivider(date: Date, now = new Date()) {
  const daysAgo = calendarDaysAgo(date, now);
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  if (daysAgo > 1 && daysAgo < 7) return weekday.format(date);
  return date.getFullYear() === now.getFullYear()
    ? dayMonth.format(date)
    : dayMonthYear.format(date);
}

export const formatTime = (date: Date) => time.format(date);

const stampDate = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});
const stampTime = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Transaction bubble stamp, "25 Apr 2024 | 10:30" (shown uppercase). */
export const formatStamp = (date: Date) => `${stampDate.format(date)} | ${stampTime.format(date)}`;

/** Chat-list timestamp: time today, "Yesterday", weekday this week, else a short date. */
export function formatListTime(date: Date, now = new Date()) {
  const daysAgo = calendarDaysAgo(date, now);
  if (daysAgo === 0) return formatTime(date);
  if (daysAgo === 1) return "Yesterday";
  if (daysAgo > 1 && daysAgo < 7) return weekday.format(date);
  return shortDate.format(date);
}

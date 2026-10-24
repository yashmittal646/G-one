import { differenceInCalendarDays, format, parseISO } from "date-fns";

export const isoToday = () => format(new Date(), "yyyy-MM-dd");

/** "Today", "Tomorrow", "in 5 days", "3 days overdue", or "12 Nov" for far dates. */
export function dueLabel(iso: string) {
  const days = differenceInCalendarDays(parseISO(iso), new Date());
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  if (days < 0) return `${-days} days overdue`;
  if (days <= 14) return `in ${days} days`;
  return format(parseISO(iso), "d MMM");
}

export const shortDate = (iso: string) => format(parseISO(iso), "d MMM yyyy");

export function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** "08:00" -> "8:00 am" */
export function slotLabel(slot: string) {
  const [h, m] = slot.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0];

/**
 * Plain Thai formatting for the identity admin screens, in the Bangkok time zone. Pure, so
 * a Server Component renders the same text on every server.
 */
const TIME_ZONE = "Asia/Bangkok";

const dateTime = new Intl.DateTimeFormat("th-TH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: TIME_ZONE,
});

/** A calendar date (`@db.Date`) is stored at UTC midnight: format it in UTC so it never shifts a day. */
const calendarDate = new Intl.DateTimeFormat("th-TH", { dateStyle: "long", timeZone: "UTC" });

const dayOnly = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeZone: TIME_ZONE });

export function formatDateTime(value: Date): string {
  return dateTime.format(value);
}

export function formatDay(value: Date): string {
  return dayOnly.format(value);
}

export function formatBirthDate(value: Date): string {
  return calendarDate.format(value);
}

/** U+2011, a hyphen the browser never breaks a line at: staff read the number in one piece. */
const NO_BREAK_HYPHEN = "\u2011";

/** 0812345678 → 081‑234‑5678 on one line; anything else is shown as stored. */
export function formatPhone(phone: string): string {
  if (!/^\d{10}$/.test(phone)) return phone;
  return [phone.slice(0, 3), phone.slice(3, 6), phone.slice(6)].join(NO_BREAK_HYPHEN);
}

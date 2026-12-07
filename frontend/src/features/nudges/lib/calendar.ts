/**
 * "Hẹn Sóc mỗi tối" (B1): a daily event in the learner's own calendar, since a web app cannot send reminders itself.
 * iPhone / Mac Safari get an .ics file (Calendar opens it); everyone else gets Google Calendar's "add event" page.
 * Times are floating local times: "21:00" stays 21:00 wherever the phone is.
 */
export const REMINDER_TITLE = 'Sóc nhắc: Phiên 5 phút';
const MINUTES = 10;

const pad = (n: number) => String(n).padStart(2, '0');

/** "20261207T210000" for the day and "HH:MM", plus `addMinutes`. */
export function localStamp(day: string, time: string, addMinutes = 0): string {
  const [y, m, d] = day.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const at = new Date(Date.UTC(y, m - 1, d, hh, mm + addMinutes));
  return `${at.getUTCFullYear()}${pad(at.getUTCMonth() + 1)}${pad(at.getUTCDate())}T${pad(at.getUTCHours())}${pad(at.getUTCMinutes())}00`;
}

const utcStamp = (now: Date) => now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** RFC 5545 text: backslash, semicolon, comma and newlines escaped. */
export const icsText = (text: string) => text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Lines longer than 75 bytes continue on the next line after a space (counted in UTF-8 bytes, never splitting a letter). */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes + size > limit) { parts.push(current); current = ''; bytes = 0; }
    current += char;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

export const reminderDetails = (link: string) => `Mở app học 5 phút cùng Sóc: ${link}`;

export function buildReminderIcs({ day, time, link, now = new Date(), uid }: { day: string; time: string; link: string; now?: Date; uid?: string }): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//toeic progress//Soc nhac hoc//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid ?? `soc-nhac-${utcStamp(now)}`}@toeic-progress`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${localStamp(day, time)}`,
    `DTEND:${localStamp(day, time, MINUTES)}`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${icsText(REMINDER_TITLE)}`,
    `DESCRIPTION:${icsText(reminderDetails(link))}`,
    `URL:${link}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsText(REMINDER_TITLE)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ];
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

export function googleCalendarUrl({ day, time, link }: { day: string; time: string; link: string }): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: REMINDER_TITLE,
    dates: `${localStamp(day, time)}/${localStamp(day, time, MINUTES)}`,
    recur: 'RRULE:FREQ=DAILY',
    details: reminderDetails(link)
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** iPhone, iPad and Mac Safari use the system Calendar (.ics); others open Google Calendar. */
export const usesIcsFile = (device: { ios: boolean; macSafari: boolean }) => device.ios || device.macSafari;

/** Adds the daily reminder in the way this device supports. Browser only. */
export function addReminderToCalendar({ day, time, device }: { day: string; time: string; device: { ios: boolean; macSafari: boolean } }): 'ics' | 'google' {
  const link = window.location.origin;
  if (usesIcsFile(device)) {
    const blob = new Blob([buildReminderIcs({ day, time, link })], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'soc-nhac-hoc.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return 'ics';
  }
  window.open(googleCalendarUrl({ day, time, link }), '_blank', 'noopener,noreferrer');
  return 'google';
}

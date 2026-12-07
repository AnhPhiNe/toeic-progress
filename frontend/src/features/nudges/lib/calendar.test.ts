import { describe, expect, it } from 'vitest';
import { buildReminderIcs, foldLine, googleCalendarUrl, icsText, localStamp, REMINDER_TITLE, usesIcsFile } from './calendar';

const LINK = 'https://toeictracking.vercel.app';
const NOW = new Date('2026-12-07T05:30:00.000Z');

describe('.ics reminder', () => {
  const ics = buildReminderIcs({ day: '2026-12-07', time: '21:00', link: LINK, now: NOW, uid: 'test' });
  const unfolded = ics.replace(/\r\n /g, '');
  const lines = unfolded.split('\r\n');

  it('is a daily 10-minute event at the chosen local time, starting today', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(lines).toContain('DTSTART:20261207T210000');
    expect(lines).toContain('DTEND:20261207T211000');
    expect(lines).toContain('RRULE:FREQ=DAILY');
    expect(lines).toContain('DTSTAMP:20261207T053000Z');
    expect(lines).toContain('UID:test@toeic-progress');
  });

  it('carries the title, the app link and an alarm at the start', () => {
    expect(lines).toContain(`SUMMARY:${REMINDER_TITLE}`);
    expect(lines).toContain(`URL:${LINK}`);
    expect(lines.find(line => line.startsWith('DESCRIPTION:Mở app'))).toContain(LINK);
    const alarm = lines.slice(lines.indexOf('BEGIN:VALARM'), lines.indexOf('END:VALARM') + 1);
    expect(alarm).toEqual(['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${REMINDER_TITLE}`, 'TRIGGER:PT0M', 'END:VALARM']);
  });

  it('folds long lines at 75 bytes without splitting a Vietnamese letter', () => {
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    const long = 'DESCRIPTION:' + 'ộ'.repeat(40);
    expect(foldLine(long).replace(/\r\n /g, '')).toBe(long);
  });

  it('escapes text and rolls minutes past midnight', () => {
    expect(icsText('a, b; c\\d\ne')).toBe('a\\, b\\; c\\\\d\\ne');
    expect(localStamp('2026-12-31', '23:55', 10)).toBe('20270101T000500');
  });
});

describe('Google Calendar link', () => {
  it('opens a daily event template with the link in the details', () => {
    const url = new URL(googleCalendarUrl({ day: '2026-12-07', time: '20:00', link: LINK }));
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(url.searchParams.get('action')).toBe('TEMPLATE');
    expect(url.searchParams.get('text')).toBe(REMINDER_TITLE);
    expect(url.searchParams.get('dates')).toBe('20261207T200000/20261207T201000');
    expect(url.searchParams.get('recur')).toBe('RRULE:FREQ=DAILY');
    expect(url.searchParams.get('details')).toContain(LINK);
  });

  it('iPhone and Mac Safari get the file, others Google', () => {
    expect(usesIcsFile({ ios: true, macSafari: false })).toBe(true);
    expect(usesIcsFile({ ios: false, macSafari: true })).toBe(true);
    expect(usesIcsFile({ ios: false, macSafari: false })).toBe(false);
  });
});

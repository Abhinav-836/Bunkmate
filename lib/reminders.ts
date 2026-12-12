/*
 * Which reminders to schedule, worked out from the data alone (no Expo calls),
 * so it can be tested. lib/notifications.ts turns these plans into
 * notifications.
 *
 * Class reminders are dated (one per class per day, for the next couple of
 * weeks) instead of repeating weekly, so that a day marked as a holiday and
 * the days after the semester ends get no reminders. They are planned again
 * every time the app opens on a new day or the timetable changes.
 */
import { addDays, startOfDay } from 'date-fns';
import { dateKey, isoWeekday, toMinutes } from './dates';
import type { AppData, AttendanceRecord, Slot } from './types';

export type ClassReminder = { id: string; when: number; slot: Slot; subjectName: string; date: string };

/** True when this class on this date is marked cancelled (a holiday or a cancelled class). */
export function isCancelled(records: AttendanceRecord[], date: string, slotId: string): boolean {
  return records.some((r) => r.date === date && r.slotId === slotId && r.status === 'cancelled');
}

/** True when `date` (yyyy-MM-dd) is after the semester's last day. */
export function afterSemester(semesterEnd: string | null, date: string): boolean {
  return semesterEnd !== null && date > semesterEnd;
}

/** Classes on `date` that are still on (not cancelled), sorted by start time. */
export function classesOn(data: Pick<AppData, 'slots' | 'subjects' | 'records'>, date: Date): Slot[] {
  const key = dateKey(date);
  const subjectIds = new Set(data.subjects.map((s) => s.id));
  return data.slots
    .filter((s) => s.day === isoWeekday(date) && subjectIds.has(s.subjectId) && !isCancelled(data.records, key, s.id))
    .sort((a, b) => a.start.localeCompare(b.start));
}

/** Every class reminder from `now` over the next `days` days, soonest first. */
export function planClassReminders(data: AppData, now: Date, days: number): ClassReminder[] {
  const before = data.settings.classReminderMinutes;
  if (before <= 0) return [];
  const names = new Map(data.subjects.map((s) => [s.id, s.name]));
  const out: ClassReminder[] = [];
  const first = startOfDay(now);
  for (let i = 0; i < days; i++) {
    const day = addDays(first, i);
    const key = dateKey(day);
    if (afterSemester(data.settings.semesterEnd, key)) break;
    for (const slot of classesOn(data, day)) {
      const when = new Date(day);
      // setHours handles negative minutes, so a 12:05 AM class reminds the evening before
      when.setHours(0, toMinutes(slot.start) - before, 0, 0);
      if (when.getTime() <= now.getTime() + 30_000) continue;
      out.push({ id: `class-${slot.id}-${key}`, when: when.getTime(), slot, subjectName: names.get(slot.subjectId) ?? '', date: key });
    }
  }
  return out.sort((a, b) => a.when - b.when);
}

/** Days since the last backup (null = never backed up). */
export function daysSinceBackup(lastBackupAt: string | null, now: Date): number | null {
  if (!lastBackupAt) return null;
  const t = Date.parse(lastBackupAt);
  if (Number.isNaN(t)) return null;
  return Math.floor((now.getTime() - t) / 864e5);
}

/** Show the "back up your data" nudge: there is real data and no backup in the last 14 days. */
export function needsBackupNudge(data: AppData, now: Date): boolean {
  if (data.subjects.length === 0 || data.records.length < 10) return false;
  const days = daysSinceBackup(data.settings.lastBackupAt, now);
  return days === null || days >= 14;
}

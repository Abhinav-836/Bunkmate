import { test } from 'node:test';
import assert from 'node:assert/strict';

import { afterSemester, classesOn, daysSinceBackup, needsBackupNudge, planClassReminders } from '../reminders';
import type { AppData, AttendanceRecord, Slot } from '../types';
import { emptyDataForTests } from './helpers';

// Mon 14 Dec 2026, 08:00 local time
const MON_8AM = new Date(2026, 11, 14, 8, 0);

function dataWith(over: Partial<AppData['settings']> = {}, records: AttendanceRecord[] = []): AppData {
  const d = emptyDataForTests();
  d.subjects = [{ id: 's1', name: 'DBMS', code: 'CS305', color: '#000000', target: 75, baseAttended: 0, baseTotal: 0, createdAt: '' }];
  const slot = (id: string, day: Slot['day'], start: string): Slot => ({ id, subjectId: 's1', day, start, end: '23:59', room: '', kind: 'lecture' });
  // Monday 9:00 and Wednesday 10:00
  d.slots = [slot('mon9', 1, '09:00'), slot('wed10', 3, '10:00')];
  d.records = records;
  d.settings = { ...d.settings, classReminderMinutes: 10, ...over };
  return d;
}

const cancelled = (date: string, slotId: string): AttendanceRecord => ({
  id: `${date}-${slotId}`, subjectId: 's1', date, slotId, status: 'cancelled', createdAt: '',
});

test('two weeks of reminders: 2 classes a week -> 4 reminders, 10 min before', () => {
  const plan = planClassReminders(dataWith(), MON_8AM, 14);
  assert.deepEqual(plan.map((r) => r.date), ['2026-12-14', '2026-12-16', '2026-12-21', '2026-12-23']);
  assert.equal(new Date(plan[0].when).getHours(), 8);
  assert.equal(new Date(plan[0].when).getMinutes(), 50);
});

test('a class whose reminder time has passed is skipped', () => {
  const plan = planClassReminders(dataWith(), new Date(2026, 11, 14, 8, 55), 7);
  assert.deepEqual(plan.map((r) => r.date), ['2026-12-16']);
});

test('a day marked as a holiday gets no reminder', () => {
  const plan = planClassReminders(dataWith({}, [cancelled('2026-12-16', 'wed10')]), MON_8AM, 14);
  assert.deepEqual(plan.map((r) => r.date), ['2026-12-14', '2026-12-21', '2026-12-23']);
});

test('no reminders after the semester ends (the last day itself still counts)', () => {
  const plan = planClassReminders(dataWith({ semesterEnd: '2026-12-16' }), MON_8AM, 14);
  assert.deepEqual(plan.map((r) => r.date), ['2026-12-14', '2026-12-16']);
  assert.equal(afterSemester('2026-12-16', '2026-12-16'), false);
  assert.equal(afterSemester('2026-12-16', '2026-12-17'), true);
  assert.equal(afterSemester(null, '2030-01-01'), false);
});

test('reminders off -> nothing planned', () => {
  assert.equal(planClassReminders(dataWith({ classReminderMinutes: 0 }), MON_8AM, 14).length, 0);
});

test('a 12:05 AM class reminds at 11:55 PM the night before', () => {
  const d = dataWith();
  d.slots = [{ id: 'late', subjectId: 's1', day: 2, start: '00:05', end: '01:00', room: '', kind: 'lecture' }];
  const plan = planClassReminders(d, MON_8AM, 3);
  const when = new Date(plan[0].when);
  assert.deepEqual([when.getDate(), when.getHours(), when.getMinutes()], [14, 23, 55]);
});

test('ids are unique per class per day', () => {
  const plan = planClassReminders(dataWith(), MON_8AM, 14);
  assert.equal(new Set(plan.map((r) => r.id)).size, plan.length);
});

test('classesOn leaves out cancelled classes', () => {
  const wed = new Date(2026, 11, 16);
  assert.equal(classesOn(dataWith(), wed).length, 1);
  assert.equal(classesOn(dataWith({}, [cancelled('2026-12-16', 'wed10')]), wed).length, 0);
});

test('backup nudge: only with real data, and after 14 days', () => {
  const now = new Date(2026, 11, 14);
  const d = dataWith();
  assert.equal(needsBackupNudge(d, now), false); // fewer than 10 marks
  d.records = Array.from({ length: 12 }, (_, i) => ({ ...cancelled(`2026-11-${10 + i}`, 'mon9'), status: 'present' as const }));
  assert.equal(needsBackupNudge(d, now), true); // never backed up
  d.settings.lastBackupAt = new Date(2026, 11, 4).toISOString();
  assert.equal(needsBackupNudge(d, now), false); // 10 days ago
  d.settings.lastBackupAt = new Date(2026, 10, 25).toISOString();
  assert.equal(needsBackupNudge(d, now), true); // 19 days ago
  assert.equal(daysSinceBackup(null, now), null);
  assert.equal(daysSinceBackup('not a date', now), null);
});

// Unit tests for the app's core logic (no phone needed). Run with: npm test
import { addDays, dateFromKey, dayKey, isSameDayKey } from '../src/logic/dates';
import { describe, expect, test } from '@jest/globals';
import { CHECKIN_CATEGORY, buildNotificationPlan } from '../src/logic/notificationPlan';
import { getNextPrayer, getPrayerTimes, hasStarted } from '../src/logic/prayerTimes';
import { currentStreak, daysSinceLastLog, shouldShowWelcomeBack } from '../src/logic/streaks';
import { DEFAULT_SETTINGS, formatCityLabel, sanitizeCity, sanitizeDayLog, sanitizeSettings } from '../src/logic/validation';
import { DayLog } from '../src/types';

const MPLS = { latitude: 44.98, longitude: -93.27 };
const at = (h: number, m = 0) => new Date(2026, 10, 22, h, m); // Nov 22, 2026 local time

describe('prayer time engine', () => {
  test('calculates five prayers in the right order', () => {
    const t = getPrayerTimes(MPLS.latitude, MPLS.longitude, at(12), DEFAULT_SETTINGS);
    expect(t.fajr < t.dhuhr && t.dhuhr < t.asr && t.asr < t.maghrib && t.maghrib < t.isha).toBe(true);
  });

  test('Hanafi Asr is later than standard Asr', () => {
    const std = getPrayerTimes(MPLS.latitude, MPLS.longitude, at(12), DEFAULT_SETTINGS);
    const han = getPrayerTimes(MPLS.latitude, MPLS.longitude, at(12), { ...DEFAULT_SETTINGS, madhab: 'hanafi' });
    expect(han.asr.getTime()).toBeGreaterThan(std.asr.getTime());
  });

  test('changing the calculation method changes Fajr', () => {
    const isna = getPrayerTimes(MPLS.latitude, MPLS.longitude, at(12), DEFAULT_SETTINGS);
    const mwl = getPrayerTimes(MPLS.latitude, MPLS.longitude, at(12), { ...DEFAULT_SETTINGS, calcMethod: 'MWL' });
    expect(mwl.fajr.getTime()).not.toBe(isna.fajr.getTime());
  });

  test('next prayer after Isha rolls over to tomorrow Fajr', () => {
    const next = getNextPrayer(MPLS.latitude, MPLS.longitude, at(23), DEFAULT_SETTINGS);
    expect(next.name).toBe('fajr');
    expect(next.time.getDate()).toBe(23);
  });

  test('Week 3 bug fix: Asr cannot be logged before it starts', () => {
    const t = getPrayerTimes(MPLS.latitude, MPLS.longitude, at(13, 25), DEFAULT_SETTINGS);
    expect(hasStarted('asr', t, at(13, 25))).toBe(false);
    expect(hasStarted('dhuhr', t, at(13, 25))).toBe(true);
  });
});

describe('notification plan', () => {
  test('schedules a reminder and check-in for each enabled prayer, within the iOS limit', () => {
    const plan = buildNotificationPlan(at(0, 1), DEFAULT_SETTINGS, MPLS, {});
    // Updated in Week 6: 5 prayers x 2 notifications x 6 days = 60, plus 1 "open the app" reminder
    expect(plan.length).toBe(61);
    expect(plan.length).toBeLessThanOrEqual(64);
  });

  test('reminder fires the chosen number of minutes before the prayer', () => {
    const settings = { ...DEFAULT_SETTINGS, reminderOffsetMin: 10 };
    const t = getPrayerTimes(MPLS.latitude, MPLS.longitude, at(12), settings);
    const plan = buildNotificationPlan(at(12), settings, MPLS, {});
    const asr = plan.find((n) => n.id === `reminder-${dayKey(at(12))}-asr`)!;
    expect(t.asr.getTime() - asr.date.getTime()).toBe(10 * 60_000);
  });

  test('logging a prayer removes its check-in', () => {
    const logs: Record<string, DayLog> = { [dayKey(at(12))]: { asr: 'prayed' } };
    const plan = buildNotificationPlan(at(14, 30), DEFAULT_SETTINGS, MPLS, logs);
    expect(plan.find((n) => n.id === `checkin-${dayKey(at(12))}-asr`)).toBeUndefined();
  });

  test('check-in always comes before the next prayer starts', () => {
    const settings = { ...DEFAULT_SETTINGS, checkInDelayMin: 90 };
    const t = getPrayerTimes(MPLS.latitude, MPLS.longitude, at(12), settings);
    const plan = buildNotificationPlan(at(0, 1), settings, MPLS, {});
    const asrCheckIn = plan.find((n) => n.id === `checkin-${dayKey(at(12))}-asr`)!;
    expect(asrCheckIn.date.getTime()).toBeLessThan(t.maghrib.getTime());
  });

  test('turned off prayers get no notifications', () => {
    const settings = { ...DEFAULT_SETTINGS, enabledPrayers: { ...DEFAULT_SETTINGS.enabledPrayers, fajr: false } };
    const plan = buildNotificationPlan(at(0, 1), settings, MPLS, {});
    expect(plan.some((n) => n.id.endsWith('-fajr'))).toBe(false);
  });
});

describe('streaks', () => {
  const today = at(12);
  // Updated in Week 6: logs now save the goal they were made with (pass `goal`), like the real app does
  const logsFor = (days: number[], count: number, goal = 5): Record<string, DayLog> => {
    const all = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
    const result: Record<string, DayLog> = {};
    for (const d of days) {
      const log: DayLog = { goal };
      all.slice(0, count).forEach((p) => (log[p] = 'prayed'));
      result[dayKey(addDays(today, -d))] = log;
    }
    return result;
  };

  test('counts days in a row that met the goal', () => {
    expect(currentStreak(logsFor([0, 1, 2], 5), 5, today)).toBe(3);
  });

  test('today not finished yet does not break the streak', () => {
    expect(currentStreak(logsFor([1, 2], 5), 5, today)).toBe(2);
  });

  test('a gap ends the streak', () => {
    expect(currentStreak(logsFor([0, 1, 3, 4], 5), 5, today)).toBe(2);
  });

  test('a lower goal counts days with fewer prayers', () => {
    expect(currentStreak(logsFor([0, 1], 2, 2), 2, today)).toBe(2); // prayed 2, goal was 2
    expect(currentStreak(logsFor([0, 1], 2, 3), 3, today)).toBe(0); // prayed 2, goal was 3
  });

  test('days since last log is used for the welcome back message', () => {
    expect(daysSinceLastLog(logsFor([4], 1), today)).toBe(4);
    expect(daysSinceLastLog({}, today)).toBeNull();
  });
});

describe('input validation', () => {
  test('out of range settings are clamped', () => {
    const s = sanitizeSettings({ reminderOffsetMin: 999, dailyGoal: -3, checkInDelayMin: 'abc' });
    expect(s.reminderOffsetMin).toBe(30);
    expect(s.dailyGoal).toBe(1);
    expect(s.checkInDelayMin).toBe(DEFAULT_SETTINGS.checkInDelayMin);
  });

  test('bad calculation method falls back to ISNA', () => {
    expect(sanitizeSettings({ calcMethod: 'hacked' }).calcMethod).toBe('ISNA');
  });

  test('saved location is rounded to 2 decimals for privacy', () => {
    const s = sanitizeSettings({ location: { latitude: 44.977812, longitude: -93.265011, label: 'Home' } });
    expect(s.location).toEqual({ latitude: 44.98, longitude: -93.27, label: 'Home' });
  });

  test('invalid prayer statuses are thrown out', () => {
    expect(sanitizeDayLog({ fajr: 'prayed', dhuhr: 'yes', fake: 'prayed' })).toEqual({ fajr: 'prayed' });
  });

  test('city names are checked', () => {
    expect(sanitizeCity('  Minneapolis,  MN ')).toBe('Minneapolis, MN');
    expect(sanitizeCity("Coeur d'Alene")).toBe("Coeur d'Alene");
    expect(sanitizeCity('<script>')).toBeNull();
    expect(sanitizeCity('a')).toBeNull();
    expect(sanitizeCity('x'.repeat(61))).toBeNull();
  });
});

// ---------------- Week 5 additions ----------------

describe('Week 5: goals saved per day', () => {
  test('a day keeps the goal it was logged with, even if the goal changes later', () => {
    const today = at(12);
    const logs: Record<string, DayLog> = {
      [dayKey(addDays(today, -1))]: { fajr: 'prayed', dhuhr: 'prayed', goal: 2 }, // met its goal of 2
    };
    // current goal is now 5, but yesterday still counts because it was logged with a goal of 2
    expect(currentStreak(logs, 5, today)).toBe(1);
  });

  test('logging "missed" does not count as activity for the streak, but does count as a log', () => {
    const today = at(12);
    const logs: Record<string, DayLog> = { [dayKey(today)]: { fajr: 'missed' } };
    expect(currentStreak(logs, 1, today)).toBe(0);
    expect(daysSinceLastLog(logs, today)).toBe(0);
  });

  test('a saved goal alone (no prayers) is not counted as a log', () => {
    const today = at(12);
    expect(daysSinceLastLog({ [dayKey(today)]: { goal: 3 } }, today)).toBeNull();
  });
});

describe('Week 5: welcome back message', () => {
  const today = at(12);
  test('shows after 3 or more days with no logs', () => {
    expect(shouldShowWelcomeBack(5, null, today)).toBe(true);
    expect(shouldShowWelcomeBack(2, null, today)).toBe(false);
    expect(shouldShowWelcomeBack(null, null, today)).toBe(false);
  });

  test('stays hidden after being closed during the same break (Week 4 known issue fixed)', () => {
    const closedYesterday = addDays(today, -1).getTime();
    expect(shouldShowWelcomeBack(5, closedYesterday, today)).toBe(false);
  });

  test('shows again on a new break after the user logged again', () => {
    const closedTwoWeeksAgo = addDays(today, -14).getTime();
    expect(shouldShowWelcomeBack(4, closedTwoWeeksAgo, today)).toBe(true);
  });
});

describe('Week 5: check-in notifications', () => {
  test('check-ins have the button category and the data needed to log from the notification', () => {
    const plan = buildNotificationPlan(at(0, 1), DEFAULT_SETTINGS, MPLS, {});
    const checkIn = plan.find((n) => n.id === `checkin-${dayKey(at(12))}-dhuhr`)!;
    expect(checkIn.categoryId).toBe(CHECKIN_CATEGORY);
    expect(checkIn.data).toEqual({ dayKey: dayKey(at(12)), prayer: 'dhuhr' });
  });

  test('reminders do not have buttons (you cannot log a prayer before it starts)', () => {
    const plan = buildNotificationPlan(at(0, 1), DEFAULT_SETTINGS, MPLS, {});
    expect(plan.filter((n) => n.id.startsWith('reminder-')).every((n) => !n.categoryId)).toBe(true);
  });
});

describe('Week 5: helpers and validation', () => {
  test('day keys turn back into dates, and bad keys are rejected', () => {
    expect(dateFromKey('log-2026-12-6')?.getDate()).toBe(6);
    expect(dateFromKey('settings')).toBeNull();
    expect(dateFromKey('log-abc')).toBeNull();
    expect(isSameDayKey(dayKey(addDays(at(12), -1)), at(12), -1)).toBe(true);
  });

  test('city labels are cleaned up (Week 4 "Chicago il" issue fixed)', () => {
    expect(formatCityLabel('chicago il')).toBe('Chicago, IL');
    expect(formatCityLabel('Chicago, IL')).toBe('Chicago, IL');
    expect(formatCityLabel('new york')).toBe('New York');
    expect(formatCityLabel('  saint   paul,   mn ')).toBe('Saint Paul, MN');
  });

  test('settings from an older version get safe defaults for new fields', () => {
    const s = sanitizeSettings({ calcMethod: 'MWL', dailyGoal: 3 }); // Week 4 settings had no onboarded field
    expect(s.onboarded).toBe(false);
    expect(s.welcomeDismissedAt).toBeNull();
    expect(s.calcMethod).toBe('MWL');
  });

  test('a saved goal on a day log is kept in range', () => {
    expect(sanitizeDayLog({ fajr: 'prayed', goal: 99 })).toEqual({ fajr: 'prayed', goal: 5 });
  });
});

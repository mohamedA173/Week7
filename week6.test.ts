// Week 6: tests written for the defects found during testing.
// Each one failed before the fix and passes after it (see the test report).
import { describe, expect, test } from '@jest/globals';
import { addDays, dayKey } from '../src/logic/dates';
import { buildNotificationPlan, DAYS_AHEAD } from '../src/logic/notificationPlan';
import { getNextPrayer, getPrayerTimes, isValidTime } from '../src/logic/prayerTimes';
import { currentStreak, goalLabel } from '../src/logic/streaks';
import { DEFAULT_SETTINGS } from '../src/logic/validation';
import { DayLog, PRAYERS } from '../src/types';

const S = { ...DEFAULT_SETTINGS, onboarded: true };
const TROMSO = { latitude: 69.65, longitude: 18.96 }; // Norway, above the Arctic Circle
const OSLO = { latitude: 59.91, longitude: 10.75 };
const EDMONTON = { latitude: 53.55, longitude: -113.49 };
const MPLS = { latitude: 44.98, longitude: -93.27 };
const june21 = new Date(2026, 5, 21, 12);

describe('D1: far north locations (midnight sun) gave "Invalid Date"', () => {
  test('every prayer time in Tromso in June is a real time', () => {
    const t = getPrayerTimes(TROMSO.latitude, TROMSO.longitude, june21, S);
    for (const p of PRAYERS) expect(isValidTime(t[p])).toBe(true);
  });

  test('next prayer in Tromso is a real time', () => {
    const n = getNextPrayer(TROMSO.latitude, TROMSO.longitude, new Date(2026, 5, 21, 23), S);
    expect(isValidTime(n.time)).toBe(true);
  });

  test('every notification planned for Tromso has a real date', () => {
    const plan = buildNotificationPlan(new Date(2026, 5, 21, 0, 1), S, TROMSO, {});
    expect(plan.length).toBeGreaterThan(0);
    expect(plan.every((n) => isValidTime(n.date))).toBe(true);
  });
});

describe('D2: high latitude summer nights put Fajr and Isha at the same time', () => {
  test.each([
    ['Oslo', OSLO],
    ['Edmonton', EDMONTON],
  ])('%s in June: prayers stay in order and Isha ends before the next Fajr', (_name, c) => {
    const t = getPrayerTimes(c.latitude, c.longitude, june21, S);
    const tomorrowFajr = getPrayerTimes(c.latitude, c.longitude, addDays(june21, 1), S).fajr;
    expect(t.fajr < t.dhuhr && t.dhuhr < t.asr && t.asr < t.maghrib && t.maghrib < t.isha).toBe(true);
    expect(t.isha.getTime()).toBeLessThan(tomorrowFajr.getTime());
  });

  test('normal cities like Minneapolis are not changed by the fix', () => {
    const t = getPrayerTimes(MPLS.latitude, MPLS.longitude, new Date(2026, 10, 22, 12), S);
    const hm = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
    expect([hm(t.fajr), hm(t.dhuhr), hm(t.asr), hm(t.maghrib), hm(t.isha)]).toEqual(['5:54', '12:00', '14:17', '16:38', '18:04']);
  });
});

describe('D3: reminders ran out if the app was not opened for 2 days', () => {
  test('reminders are planned about 6 days ahead and stay under the iPhone limit of 64', () => {
    const plan = buildNotificationPlan(new Date(2026, 10, 22, 0, 1), S, MPLS, {});
    expect(DAYS_AHEAD).toBeGreaterThanOrEqual(6);
    expect(plan.length).toBeLessThanOrEqual(64);
    const last = plan.filter((n) => !n.id.startsWith('keepalive')).at(-1)!;
    expect(last.date.getTime()).toBeGreaterThan(addDays(new Date(2026, 10, 22), 5).getTime());
  });

  test('a final "open the app" notification comes after the last planned reminder', () => {
    const plan = buildNotificationPlan(new Date(2026, 10, 22, 0, 1), S, MPLS, {});
    const keep = plan.find((n) => n.id.startsWith('keepalive'));
    expect(keep).toBeDefined();
    expect(plan.at(-1)!.id).toBe(keep!.id);
  });

  test('planning late at night still covers the next several days', () => {
    const plan = buildNotificationPlan(new Date(2026, 10, 22, 23, 59), S, MPLS, {});
    expect(plan.length).toBeGreaterThanOrEqual(50);
  });
});

describe('D4: Home said "2 / 1 goal" when you went past your goal', () => {
  test('the goal label reads naturally', () => {
    expect(goalLabel(0, 1)).toBe('0 of 1 prayers (goal)');
    expect(goalLabel(1, 1)).toBe('1 of 1 prayers ✓');
    expect(goalLabel(2, 1)).toBe('2 prayed, goal was 1 ✓');
    expect(goalLabel(3, 5)).toBe('3 of 5 prayers (goal)');
  });
});

describe('D5: logs from before Week 5 used the current goal', () => {
  test('an old log with no saved goal is judged by the original goal of 5, not the current one', () => {
    const today = new Date(2026, 11, 6, 12);
    const logs: Record<string, DayLog> = {
      [dayKey(addDays(today, -1))]: { fajr: 'prayed', dhuhr: 'prayed', asr: 'prayed', maghrib: 'prayed' }, // 4 prayed, no goal saved
    };
    expect(currentStreak(logs, 1, today)).toBe(0);
  });
});

describe('Performance', () => {
  test('a full year of logs: streak calculation takes under 50 ms', () => {
    const today = new Date(2026, 11, 6, 12);
    const logs: Record<string, DayLog> = {};
    for (let i = 0; i < 365; i++) logs[dayKey(addDays(today, -i))] = { fajr: 'prayed', dhuhr: 'prayed', asr: 'prayed', maghrib: 'prayed', isha: 'prayed', goal: 5 };
    const start = performance.now();
    const streak = currentStreak(logs, 5, today);
    const ms = performance.now() - start;
    console.log(`[perf] streak for 365 days: ${ms.toFixed(2)} ms`);
    expect(streak).toBe(365);
    expect(ms).toBeLessThan(50);
  });

  test('building a full notification plan takes under 100 ms', () => {
    const start = performance.now();
    buildNotificationPlan(new Date(2026, 10, 22, 0, 1), S, MPLS, {});
    const ms = performance.now() - start;
    console.log(`[perf] notification plan: ${ms.toFixed(2)} ms`);
    expect(ms).toBeLessThan(100);
  });

  test('calculating prayer times 1000 times takes under 1 second', () => {
    const start = performance.now();
    for (let i = 0; i < 1000; i++) getPrayerTimes(MPLS.latitude, MPLS.longitude, addDays(june21, i), S);
    const ms = performance.now() - start;
    console.log(`[perf] 1000 prayer time calculations: ${ms.toFixed(2)} ms (${(ms / 1000).toFixed(3)} ms each)`);
    expect(ms).toBeLessThan(1000);
  });
});

describe('Security and invalid input (boundary tests)', () => {
  const { sanitizeCity, sanitizeSettings, sanitizeDayLog } = require('../src/logic/validation');

  test('city name length limits: 2 and 60 characters are allowed, 1 and 61 are not', () => {
    expect(sanitizeCity('ab')).toBe('ab');
    expect(sanitizeCity('a')).toBeNull();
    expect(sanitizeCity('a'.repeat(60))).toBe('a'.repeat(60));
    expect(sanitizeCity('a'.repeat(61))).toBeNull();
  });

  test('code, SQL, numbers, and emoji in a city name are rejected', () => {
    for (const bad of ['<script>alert(1)</script>', "Robert'); DROP TABLE logs;--", '12345', 'Chicago 🙂', '../../etc/passwd', '   ']) {
      expect(sanitizeCity(bad)).toBeNull();
    }
  });

  test('city names in other languages are allowed', () => {
    expect(sanitizeCity('São Paulo')).toBe('São Paulo');
    expect(sanitizeCity('القاهرة')).toBe('القاهرة');
  });

  test('goal and reminder settings at and past their limits', () => {
    expect(sanitizeSettings({ dailyGoal: 0 }).dailyGoal).toBe(1);
    expect(sanitizeSettings({ dailyGoal: 6 }).dailyGoal).toBe(5);
    expect(sanitizeSettings({ reminderOffsetMin: 4 }).reminderOffsetMin).toBe(5);
    expect(sanitizeSettings({ reminderOffsetMin: 31 }).reminderOffsetMin).toBe(30);
    expect(sanitizeSettings({ dailyGoal: '3' }).dailyGoal).toBe(5); // text instead of a number gets the default
  });

  test('impossible coordinates in saved settings are thrown out', () => {
    expect(sanitizeSettings({ location: { latitude: 200, longitude: 0, label: 'x' } }).location).toBeNull();
    expect(sanitizeSettings({ location: { latitude: 'a', longitude: 0 } }).location).toBeNull();
  });

  test('D6: saved logs with extra, fake, or inherited fields are cleaned', () => {
    expect(sanitizeDayLog({ fajr: 'prayed', __proto__: { isha: 'prayed' }, admin: true })).toEqual({ fajr: 'prayed' });
    expect(sanitizeDayLog('not an object')).toEqual({});
    expect(sanitizeDayLog(null)).toEqual({});
    // the same trick coming from storage as JSON text
    expect(sanitizeDayLog(JSON.parse('{"fajr":"prayed","__proto__":{"isha":"prayed"}}'))).toEqual({ fajr: 'prayed' });
  });

  test('D6: settings with inherited fields are cleaned too', () => {
    const sneaky = Object.create({ dailyGoal: 2, onboarded: true });
    const s = sanitizeSettings(sneaky);
    expect(s.dailyGoal).toBe(5);
    expect(s.onboarded).toBe(false);
  });
});

describe('Reliability edge cases', () => {
  test('daylight saving time change (March 14, 2027) still plans a normal set of reminders', () => {
    const plan = buildNotificationPlan(new Date(2027, 2, 13, 12), S, MPLS, {});
    expect(plan.every((n) => isValidTime(n.date))).toBe(true);
    expect(plan.length).toBeGreaterThanOrEqual(55);
  });

  test('turning off every prayer schedules nothing (no stray "open the app" reminder)', () => {
    const off = { ...S, enabledPrayers: { fajr: false, dhuhr: false, asr: false, maghrib: false, isha: false } };
    expect(buildNotificationPlan(new Date(2026, 10, 22, 0, 1), off, MPLS, {})).toEqual([]);
  });

  test('a city near the equator (Jakarta) and in the southern hemisphere (Cape Town) both work', () => {
    for (const c of [{ latitude: -6.2, longitude: 106.85 }, { latitude: -33.92, longitude: 18.42 }]) {
      const t = getPrayerTimes(c.latitude, c.longitude, june21, S);
      expect(PRAYERS.every((p) => isValidTime(t[p]))).toBe(true);
    }
  });
});

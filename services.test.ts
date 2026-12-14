// Tests for the services, using fake ("mock") versions of the phone APIs so they run without a phone.
import { beforeEach, describe, expect, jest, test } from '@jest/globals';

// ---- Fake AsyncStorage: a simple in-memory key-value store ----
const store = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => void store.set(k, v),
    removeItem: async (k: string) => void store.delete(k),
    getAllKeys: async () => [...store.keys()],
  },
}));

// ---- Fake expo-notifications: only the parts our code uses ----
jest.mock('expo-notifications', () => ({
  setNotificationHandler: () => {},
  SchedulableTriggerInputTypes: { DATE: 'date', TIME_INTERVAL: 'timeInterval' },
}));

import { deleteAllData, loadLogByKey, loadSettings, saveLogByKey, saveSettings } from '../src/services/storage';
import { ACTION_MISSED, ACTION_PRAYED, parseCheckInResponse } from '../src/services/notifications';
import { DEFAULT_SETTINGS } from '../src/logic/validation';

beforeEach(() => store.clear());

describe('storage (data service)', () => {
  test('settings save and load back the same', async () => {
    await saveSettings({ ...DEFAULT_SETTINGS, dailyGoal: 3, onboarded: true });
    const loaded = await loadSettings();
    expect(loaded.dailyGoal).toBe(3);
    expect(loaded.onboarded).toBe(true);
  });

  test('corrupted settings do not crash the app and fall back to defaults', async () => {
    store.set('settings', '{not valid json');
    expect(await loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  test('tampered settings are cleaned before use', async () => {
    store.set('settings', JSON.stringify({ dailyGoal: 1000, calcMethod: 'DROP TABLE', onboarded: true }));
    const s = await loadSettings();
    expect(s.dailyGoal).toBe(5);
    expect(s.calcMethod).toBe('ISNA');
  });

  test('logs can only be saved under real log keys', async () => {
    await expect(saveLogByKey('settings', { fajr: 'prayed' })).rejects.toThrow();
    await saveLogByKey('log-2026-12-6', { fajr: 'prayed' });
    expect(await loadLogByKey('log-2026-12-6')).toEqual({ fajr: 'prayed' });
  });

  test('FR-11: delete all data removes settings and every log, but nothing else', async () => {
    await saveSettings({ ...DEFAULT_SETTINGS, onboarded: true });
    await saveLogByKey('log-2026-12-5', { fajr: 'prayed' });
    await saveLogByKey('log-2026-12-6', { asr: 'missed' });
    store.set('some-other-app-key', 'keep me');

    await deleteAllData();

    expect([...store.keys()]).toEqual(['some-other-app-key']);
    expect((await loadSettings()).onboarded).toBe(false); // back to onboarding
  });
});

describe('check-in notification buttons', () => {
  const response = (actionIdentifier: string, data: unknown) =>
    ({ actionIdentifier, notification: { request: { content: { data } } } }) as any;

  test('tapping "Prayed" on a check-in becomes a log', () => {
    expect(parseCheckInResponse(response(ACTION_PRAYED, { dayKey: 'log-2026-12-6', prayer: 'asr' }))).toEqual({
      dayKey: 'log-2026-12-6',
      prayer: 'asr',
      status: 'prayed',
    });
    expect(parseCheckInResponse(response(ACTION_MISSED, { dayKey: 'log-2026-12-6', prayer: 'isha' }))?.status).toBe('missed');
  });

  test('a plain tap on the notification does not log anything', () => {
    expect(parseCheckInResponse(response('expo.modules.notifications.actions.DEFAULT', { dayKey: 'log-2026-12-6', prayer: 'asr' }))).toBeNull();
  });

  test('bad notification data is rejected', () => {
    expect(parseCheckInResponse(response(ACTION_PRAYED, { dayKey: 'settings', prayer: 'asr' }))).toBeNull();
    expect(parseCheckInResponse(response(ACTION_PRAYED, { dayKey: 'log-2026-12-6', prayer: 'brunch' }))).toBeNull();
    expect(parseCheckInResponse(response(ACTION_PRAYED, undefined))).toBeNull();
  });
});

/**
 * App.tsx — the app's entry point and layout.
 *
 * This file only handles what's on screen: which tab is open, the tab bar, and
 * showing onboarding the first time. All data and logic come from the useSalahNow
 * hook (src/hooks/useSalahNow.ts), so this file stays small.
 */
import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import ErrorBanner from './src/components/ErrorBanner';
import ErrorBoundary from './src/components/ErrorBoundary';
import { colors } from './src/components/theme';
import { useSalahNow } from './src/hooks/useSalahNow';
import HistoryScreen from './src/screens/HistoryScreen';
import HomeScreen from './src/screens/HomeScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import { lookupCity } from './src/services/location';

type Tab = 'home' | 'history' | 'settings';
const TABS: { key: Tab; label: string }[] = [
  { key: 'home', label: 'Home' },
  { key: 'history', label: 'History' },
  { key: 'settings', label: 'Settings' },
];

function Main() {
  const app = useSalahNow();
  const [tab, setTab] = useState<Tab>('home');

  // Wait until saved settings load, so onboarding doesn't flash for returning users
  if (!app.loaded) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  // First-time setup (also shown again after "Delete all my data")
  if (!app.settings.onboarded) {
    return (
      <SafeAreaView style={styles.container}>
        <ErrorBanner message={app.error} onClose={app.clearError} />
        <View style={styles.content}>
          <OnboardingScreen
            onLookupCity={lookupCity}
            onFinish={async (choices) => {
              await app.finishOnboarding(choices);
              setTab('home');
            }}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ErrorBanner message={app.error} onClose={app.clearError} />
      <View style={styles.content}>
        {tab === 'home' && (
          <HomeScreen
            locationLabel={app.location.label}
            now={app.now}
            times={app.times}
            next={app.next}
            todayLog={app.todayLog}
            dailyGoal={app.settings.dailyGoal}
            streak={app.streak}
            showWelcomeBack={app.showWelcomeBack}
            onLog={app.logPrayer}
            onDismissWelcome={app.dismissWelcome}
            onStartSmaller={app.startSmaller}
          />
        )}
        {tab === 'history' && (
          <HistoryScreen today={app.now} logs={app.logs} dailyGoal={app.settings.dailyGoal} streak={app.streak} />
        )}
        {tab === 'settings' && (
          <SettingsScreen
            settings={app.settings}
            locationLabel={app.location.label}
            notificationsAllowed={app.notificationsAllowed}
            scheduledCount={app.scheduledCount}
            onChange={app.updateSettings}
            onUseGps={app.switchToGps}
            onSetCity={app.setCity}
            onTestNotification={app.sendTestNotification}
            onDeleteAll={app.deleteEverything}
          />
        )}
      </View>

      {/* Simple custom tab bar. A navigation library felt like overkill for three tabs. */}
      <SafeAreaView edges={['bottom']} style={styles.tabBar}>
        {TABS.map((t) => (
          <TouchableOpacity
            key={t.key}
            style={styles.tab}
            onPress={() => setTab(t.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t.key }}
          >
            <Text style={[styles.tabText, tab === t.key && styles.tabActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </SafeAreaView>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <ErrorBoundary>
        <Main />
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.white },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  content: { flex: 1, paddingHorizontal: 20, paddingTop: 12 },
  tabBar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.white },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 14 },
  tabText: { fontSize: 16, color: colors.muted },
  tabActive: { color: colors.primary, fontWeight: '700' },
});

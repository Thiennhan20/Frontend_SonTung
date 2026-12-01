import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as NavigationThemeProvider,
  Slot,
  useRootNavigationState,
  useRouter,
  useSegments,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AnimatedSplashOverlay } from '@/components/animated-splash';
import { ChangePasswordModal } from '@/components/security-modals';
import { ToastBanner } from '@/components/toast-banner';
import { AppStoreProvider, useAppStore } from '@/core/stores/app-store';
import { ToastProvider } from '@/core/stores/toast-context';
import { AppThemeProvider, useAppTheme } from '@/theme/theme-context';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootShell() {
  const { state, isBootstrapping } = useAppStore();
  const { isDark, colors } = useAppTheme();
  const segments = useSegments();
  const router = useRouter();
  const navState = useRootNavigationState();

  useEffect(() => {
    if (!navState?.key || isBootstrapping) return;
    const topSegment = segments[0];
    const inAuthGroup = topSegment === '(auth)';
    const inTabsGroup = topSegment === '(tabs)';

    if (!state.session && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (state.session && !inTabsGroup) {
      router.replace('/(tabs)');
    }
  }, [state.session, isBootstrapping, segments, navState?.key, router]);

  const navTheme = isDark
    ? {
        ...DarkTheme,
        colors: {
          ...DarkTheme.colors,
          background: colors.background,
          card: colors.surface,
          text: colors.text,
          border: colors.surfaceBorder,
          primary: colors.navy,
        },
      }
    : {
        ...DefaultTheme,
        colors: {
          ...DefaultTheme.colors,
          background: colors.background,
          card: colors.surface,
          text: colors.text,
          border: colors.surfaceBorder,
          primary: colors.navy,
        },
      };

  return (
    <NavigationThemeProvider value={navTheme}>
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <Slot />
        <ChangePasswordModal
          visible={Boolean(state.session && state.mustChangePassword)}
          forced
        />
        <ToastBanner />
        <AnimatedSplashOverlay />
      </View>
    </NavigationThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ToastProvider>
          <AppStoreProvider>
            <AppThemeProvider>
              <RootShell />
            </AppThemeProvider>
          </AppStoreProvider>
        </ToastProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

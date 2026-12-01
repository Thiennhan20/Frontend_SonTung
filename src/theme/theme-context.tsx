import * as SystemUI from 'expo-system-ui';
import React, { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';
import { useAppStore } from '@/core/stores/app-store';
import { ThemePreference } from '@/core/types';
import { PALETTES, ThemePalette } from '@/theme/tokens';

interface ThemeContextValue {
  preference: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  isDark: boolean;
  colors: ThemePalette;
  setPreference: (pref: ThemePreference) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const { state, setThemePreference, toggleThemeQuick } = useAppStore();
  const preference = state.themePreference;
  const didOverrideAppearanceRef = useRef(false);

  const resolvedTheme: 'light' | 'dark' =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;

  useEffect(() => {
    if (Platform.OS === 'web') return;
    try {
      if (preference === 'system') {
        if (didOverrideAppearanceRef.current) {
          didOverrideAppearanceRef.current = false;
          Appearance.setColorScheme('unspecified');
        }
      } else {
        didOverrideAppearanceRef.current = true;
        Appearance.setColorScheme(preference);
      }
    } catch {
      // Ignore if host environment disallows programmatic scheme override
    }
  }, [preference]);

  useEffect(() => {
    const bg = PALETTES[resolvedTheme].background;
    if (Platform.OS === 'web') {
      if (typeof document !== 'undefined') {
        document.documentElement.style.backgroundColor = bg;
      }
      return;
    }
    SystemUI.setBackgroundColorAsync(bg).catch(() => {});
  }, [resolvedTheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      resolvedTheme,
      isDark: resolvedTheme === 'dark',
      colors: PALETTES[resolvedTheme],
      setPreference: setThemePreference,
      toggleTheme: () => toggleThemeQuick(resolvedTheme === 'dark'),
    }),
    [preference, resolvedTheme, setThemePreference, toggleThemeQuick]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme must be used within AppThemeProvider');
  }
  return ctx;
}

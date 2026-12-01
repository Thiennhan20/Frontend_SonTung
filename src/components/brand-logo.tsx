import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/theme/theme-context';

const LOGO_LIGHT_FG = require('@/assets/images/sontung-logo-light-fg.png');
const LOGO_SLATE = require('@/assets/images/sontung-logo-slate.png');

interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
  /** Force white logo when rendered over a dark Navy surface even in light mode */
  forceLightForeground?: boolean;
  /** Force dark slate logo when rendered over a bright Sky Blue surface in dark mode */
  forceDarkForeground?: boolean;
  compact?: boolean;
}

export function BrandLogo({
  size = 44,
  showWordmark = false,
  subtitle,
  forceLightForeground = false,
  forceDarkForeground = false,
  compact = false,
}: BrandLogoProps) {
  const { isDark, colors } = useAppTheme();
  const useWhiteLogo = forceDarkForeground ? false : forceLightForeground || isDark;

  const containerPadding = Math.max(4, Math.round(size * 0.08));
  const titleColor = forceDarkForeground
    ? '#0E2238'
    : forceLightForeground
      ? '#FFFFFF'
      : colors.text;
  const subColor = forceDarkForeground
    ? 'rgba(14, 34, 56, 0.78)'
    : forceLightForeground
      ? 'rgba(255,255,255,0.78)'
      : colors.textSecondary;

  return (
    <View style={[styles.row, compact && styles.rowCompact]}>
      <View
        style={[
          styles.logoFrame,
          {
            padding: containerPadding,
            borderRadius: 12,
            borderCurve: 'continuous',
          },
        ]}>
        <Image
          source={useWhiteLogo ? LOGO_LIGHT_FG : LOGO_SLATE}
          style={{ width: size, height: Math.round(size * (182 / 184)) }}
          contentFit="contain"
          cachePolicy="memory"
          accessibilityLabel="Logo Công ty TNHH Sơn Tùng"
        />
      </View>

      {showWordmark && (
        <View style={styles.wordmark}>
          <Text
            style={[
              styles.companyTitle,
              compact && styles.companyTitleCompact,
              { color: titleColor },
            ]}
            numberOfLines={1}>
            CÔNG TY TNHH SƠN TÙNG
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: subColor }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowCompact: {
    gap: 8,
  },
  logoFrame: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordmark: {
    flexShrink: 1,
    gap: 2,
  },
  companyTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  companyTitleCompact: {
    fontSize: 13,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
  },
});

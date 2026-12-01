import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToastState } from '@/core/stores/toast-context';
import { useAppTheme } from '@/theme/theme-context';

export function ToastBanner() {
  const { toast, dismissToast } = useToastState();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();

  if (!toast) return null;

  const palette = {
    success: { bg: colors.successSoft, accent: colors.successText, Icon: CheckCircle2 },
    warning: { bg: colors.warningSoft, accent: colors.warning, Icon: AlertTriangle },
    error: { bg: colors.dangerSoft, accent: colors.dangerText, Icon: XCircle },
    info: { bg: colors.infoSoft, accent: colors.info, Icon: Info },
  }[toast.tone];

  const IconComponent = palette.Icon;

  return (
    <Animated.View
      entering={FadeInUp.duration(180)}
      exiting={FadeOutUp.duration(140)}
      pointerEvents="box-none"
      style={[styles.wrapper, { top: insets.top + 8 }]}>
      <Pressable
        onPress={dismissToast}
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: palette.accent,
            boxShadow: `0 8px 20px ${colors.shadowColor}`,
          },
        ]}>
        <View style={[styles.iconBox, { backgroundColor: palette.bg }]}>
          <IconComponent size={18} color={palette.accent} strokeWidth={2.2} />
        </View>

        <View style={styles.textCol}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
            {toast.title}
          </Text>
          {toast.subtitle ? (
            <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={2}>
              {toast.subtitle}
            </Text>
          ) : null}
        </View>

        <X size={16} color={colors.textMuted} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 9000,
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
  },
});

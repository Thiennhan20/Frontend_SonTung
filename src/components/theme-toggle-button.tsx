import { Moon, Sun } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { AnimatedPressable } from '@/components/animated-pressable';
import { useAppTheme } from '@/theme/theme-context';

interface ThemeToggleButtonProps {
  compact?: boolean;
}

export function ThemeToggleButton({ compact = false }: ThemeToggleButtonProps) {
  const { isDark, colors, toggleTheme } = useAppTheme();
  const reducedMotion = useReducedMotion();
  const rotation = useSharedValue(isDark ? 180 : 0);

  useEffect(() => {
    const target = isDark ? 180 : 0;
    if (reducedMotion) {
      rotation.set(target);
      return;
    }
    rotation.set(
      withTiming(target, {
        duration: 180,
        easing: Easing.out(Easing.cubic),
      })
    );
  }, [isDark, rotation, reducedMotion]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  return (
    <AnimatedPressable
      onPress={toggleTheme}
      accessibilityRole="button"
      accessibilityLabel={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
      style={[
        styles.button,
        compact && styles.buttonCompact,
        {
          backgroundColor: colors.surface,
          borderColor: colors.surfaceBorder,
          boxShadow: `0 2px 8px ${colors.shadowColor}`,
        },
      ]}>
      <Animated.View style={iconStyle}>
        {isDark ? (
          <Moon size={18} color={colors.accent} strokeWidth={2.2} />
        ) : (
          <Sun size={18} color={colors.accent} strokeWidth={2.2} />
        )}
      </Animated.View>
      {!compact && (
        <Text style={[styles.label, { color: colors.text }]}>{isDark ? 'Tối' : 'Sáng'}</Text>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  buttonCompact: {
    paddingHorizontal: 0,
    width: 44,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
});


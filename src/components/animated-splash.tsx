import * as SplashScreen from 'expo-splash-screen';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { BrandLogo } from '@/components/brand-logo';
import { SHOW_MEAL_QR_UI } from '@/core/config/features';
import { useAppStore } from '@/core/stores/app-store';
import { useAppTheme } from '@/theme/theme-context';

const PROGRESS_WIDTH = 180;

function SplashStage({ onDone }: { onDone: () => void }) {
  const { colors, isDark } = useAppTheme();
  const reducedMotion = useReducedMotion();
  const layoutDoneRef = useRef(false);

  const logoScale = useSharedValue(reducedMotion ? 1 : 0.86);
  const logoOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const ringScale = useSharedValue(0.92);
  const ringOpacity = useSharedValue(0.32);
  const progress = useSharedValue(0);
  const overlayOpacity = useSharedValue(1);
  const overlayScale = useSharedValue(1);

  useEffect(() => {
    if (!reducedMotion) {
      logoOpacity.set(withTiming(1, { duration: 340, easing: Easing.out(Easing.cubic) }));
      logoScale.set(withSpring(1, { damping: 15, stiffness: 170 }));
      ringScale.set(
        withRepeat(
          withSequence(
            withTiming(1.12, { duration: 750, easing: Easing.inOut(Easing.ease) }),
            withTiming(0.95, { duration: 750, easing: Easing.inOut(Easing.ease) })
          ),
          -1,
          true
        )
      );
      ringOpacity.set(
        withRepeat(
          withSequence(withTiming(0.14, { duration: 750 }), withTiming(0.35, { duration: 750 })),
          -1,
          true
        )
      );
    }

    progress.set(
      withTiming(1, {
        duration: reducedMotion ? 320 : 1000,
        easing: Easing.inOut(Easing.quad),
      })
    );

    const exitDelay = reducedMotion ? 420 : 1120;
    if (!reducedMotion) {
      overlayScale.set(
        withDelay(exitDelay, withTiming(1.03, { duration: 300, easing: Easing.out(Easing.cubic) }))
      );
    }

    overlayOpacity.set(
      withDelay(
        exitDelay,
        withTiming(0, { duration: 300, easing: Easing.out(Easing.cubic) }, (finished) => {
          'worklet';
          if (finished) {
            scheduleOnRN(onDone);
          }
        })
      )
    );
  }, [
    reducedMotion,
    logoOpacity,
    logoScale,
    ringScale,
    ringOpacity,
    progress,
    overlayOpacity,
    overlayScale,
    onDone,
  ]);

  const logoAnimStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: logoScale.value }],
  }));

  const ringAnimStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    transform: [{ scale: ringScale.value }],
  }));

  const progressBarStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (progress.value - 1) * PROGRESS_WIDTH }],
  }));

  const containerStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
    transform: [{ scale: overlayScale.value }],
  }));

  return (
    <Animated.View
      onLayout={() => {
        if (!layoutDoneRef.current) {
          layoutDoneRef.current = true;
          SplashScreen.hideAsync().catch(() => {});
        }
      }}
      style={[
        styles.overlay,
        { backgroundColor: colors.background },
        containerStyle,
      ]}>
      <View style={styles.center}>
        <View style={styles.emblemStage}>
          <Animated.View
            style={[
              styles.pulseRing,
              {
                borderColor: colors.navy,
                backgroundColor: isDark ? 'rgba(59,130,246,0.12)' : 'rgba(15,61,110,0.06)',
              },
              ringAnimStyle,
            ]}
          />
          <Animated.View
            style={[
              styles.logoBadge,
              {
                backgroundColor: colors.surface,
                borderColor: colors.surfaceBorder,
                boxShadow: `0 12px 28px ${colors.shadowColor}`,
              },
              logoAnimStyle,
            ]}>
            <BrandLogo size={84} />
          </Animated.View>
        </View>

        <Animated.View
          entering={reducedMotion ? undefined : FadeInDown.delay(120).duration(340)}
          style={styles.textBlock}>
          <Text style={[styles.brandName, { color: colors.text }]}>CÔNG TY TNHH SƠN TÙNG</Text>
          <Text style={[styles.brandTagline, { color: colors.textSecondary }]}>
            {SHOW_MEAL_QR_UI
              ? 'Suất ăn QR & Đăng ký Tăng ca OT'
              : 'Nhân sự · Sản xuất May/Wash · Tăng ca OT'}
          </Text>
        </Animated.View>

        <View style={[styles.progressTrack, { backgroundColor: colors.surfaceBorder }]}>
          <Animated.View
            style={[
              styles.progressFill,
              { backgroundColor: colors.navy },
              progressBarStyle,
            ]}
          />
        </View>
      </View>

      <Text style={[styles.footerText, { color: colors.textMuted }]}>
        Cổng thông tin nội bộ · Sơn Tùng
      </Text>
    </Animated.View>
  );
}

export function AnimatedSplashOverlay() {
  const { splashKey } = useAppStore();
  const [dismissedKey, setDismissedKey] = useState<number | null>(null);

  const handleDone = useCallback(() => {
    setDismissedKey(splashKey);
  }, [splashKey]);

  if (dismissedKey === splashKey) return null;

  return <SplashStage key={splashKey} onDone={handleDone} />;
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 9999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  center: {
    alignItems: 'center',
    width: '100%',
    maxWidth: 320,
    gap: 24,
  },
  emblemStage: {
    width: 152,
    height: 152,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 146,
    height: 146,
    borderRadius: 73,
    borderWidth: 1.5,
  },
  logoBadge: {
    width: 120,
    height: 120,
    borderRadius: 28,
    borderCurve: 'continuous',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textBlock: {
    alignItems: 'center',
    gap: 6,
  },
  brandName: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  brandTagline: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
  progressTrack: {
    width: PROGRESS_WIDTH,
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    width: PROGRESS_WIDTH,
    height: '100%',
    borderRadius: 2,
  },
  footerText: {
    position: 'absolute',
    bottom: 36,
    fontSize: 12,
    fontWeight: '500',
  },
});

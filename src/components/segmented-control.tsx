import React, { useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  const { colors } = useAppTheme();
  const reducedMotion = useReducedMotion();
  const [containerWidth, setContainerWidth] = useState(0);
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const translateX = useSharedValue(0);
  const hasPositionedRef = useRef(false);

  const padding = 4;
  const itemWidth = containerWidth > 0 ? (containerWidth - padding * 2) / options.length : 0;

  useEffect(() => {
    if (itemWidth <= 0) return;
    const target = selectedIndex * itemWidth;
    if (!hasPositionedRef.current || reducedMotion) {
      hasPositionedRef.current = true;
      translateX.set(target);
      return;
    }
    translateX.set(
      withTiming(target, {
        duration: 160,
        easing: Easing.out(Easing.cubic),
      })
    );
  }, [selectedIndex, itemWidth, reducedMotion, translateX]);

  const indicatorStyle = useAnimatedStyle(() => ({
    width: itemWidth,
    transform: [{ translateX: translateX.value }],
  }));

  const handleLayout = (e: LayoutChangeEvent) => {
    setContainerWidth(e.nativeEvent.layout.width);
  };

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.container,
        {
          backgroundColor: colors.surfaceElevated,
          borderColor: colors.surfaceBorder,
          padding,
        },
      ]}>
      {itemWidth > 0 && (
        <Animated.View
          style={[
            styles.indicator,
            {
              backgroundColor: colors.navy,
            },
            indicatorStyle,
          ]}
        />
      )}

      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!active) {
                haptics.light();
                onChange(opt.value);
              }
            }}
            style={styles.tab}>
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                {
                  color: active ? colors.onNavy : colors.textSecondary,
                  fontWeight: active ? '700' : '600',
                },
              ]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 1,
    position: 'relative',
    minHeight: 48,
    alignItems: 'center',
  },
  indicator: {
    position: 'absolute',
    left: 4,
    top: 4,
    bottom: 4,
    borderRadius: 10,
    borderCurve: 'continuous',
  },
  tab: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    zIndex: 1,
  },
  label: {
    fontSize: 12.5,
    textAlign: 'center',
  },
});


import React from 'react';
import { Pressable, PressableProps, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { haptics } from '@/utils/haptics';

interface AnimatedPressableProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  enableHaptic?: boolean;
  /** Only enable Reanimated spring worklet on primary hero/CTA controls to save worklets on weak devices */
  animated?: boolean;
  children: React.ReactNode;
}

const ReanimatedPressable = Animated.createAnimatedComponent(Pressable);

function SpringAnimatedPressable({
  style,
  scaleTo = 0.97,
  enableHaptic = true,
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  children,
  ...rest
}: AnimatedPressableProps) {
  const scale = useSharedValue(1);
  const reducedMotion = useReducedMotion();

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <ReanimatedPressable
      disabled={disabled}
      onPressIn={(e) => {
        if (!reducedMotion && !disabled) {
          scale.set(withSpring(scaleTo, { damping: 18, stiffness: 320 }));
        }
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (!reducedMotion) {
          scale.set(withSpring(1, { damping: 16, stiffness: 280 }));
        }
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (enableHaptic && !disabled) {
          haptics.light();
        }
        onPress?.(e);
      }}
      style={[style, animStyle]}
      {...rest}>
      {children}
    </ReanimatedPressable>
  );
}

export function AnimatedPressable({
  style,
  enableHaptic = true,
  animated = false,
  onPress,
  disabled,
  children,
  ...rest
}: AnimatedPressableProps) {
  if (animated) {
    return (
      <SpringAnimatedPressable
        style={style}
        enableHaptic={enableHaptic}
        onPress={onPress}
        disabled={disabled}
        {...rest}>
        {children}
      </SpringAnimatedPressable>
    );
  }

  return (
    <Pressable
      disabled={disabled}
      android_ripple={{ color: 'rgba(15, 61, 110, 0.12)', borderless: false }}
      onPress={(e) => {
        if (enableHaptic && !disabled) {
          haptics.light();
        }
        onPress?.(e);
      }}
      style={({ pressed }) => [style, pressed && !disabled && styles.nativePressed]}
      {...rest}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  nativePressed: {
    opacity: 0.82,
    transform: [{ scale: 0.985 }],
  },
});

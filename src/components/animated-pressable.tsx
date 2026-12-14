import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  ViewStyle,
} from 'react-native';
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
  loading?: boolean;
  loadingColor?: string;
  loadingLabel?: string;
  loadingTextStyle?: StyleProp<TextStyle>;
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
  loading = false,
  loadingColor,
  loadingLabel,
  loadingTextStyle,
  children,
  ...rest
}: AnimatedPressableProps) {
  const scale = useSharedValue(1);
  const reducedMotion = useReducedMotion();
  const isDisabled = Boolean(disabled || loading);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const content = loading ? (
    <>
      <ActivityIndicator size="small" color={loadingColor ?? '#FFFFFF'} />
      {loadingLabel ? <Text style={loadingTextStyle}>{loadingLabel}</Text> : null}
    </>
  ) : (
    children
  );

  return (
    <ReanimatedPressable
      disabled={isDisabled}
      onPressIn={(e) => {
        if (!reducedMotion && !isDisabled) {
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
        if (enableHaptic && !isDisabled) {
          haptics.light();
        }
        onPress?.(e);
      }}
      style={[style, isDisabled && styles.disabled, animStyle]}
      {...rest}>
      {content}
    </ReanimatedPressable>
  );
}

export function AnimatedPressable({
  style,
  enableHaptic = true,
  animated = false,
  onPress,
  disabled,
  loading = false,
  loadingColor,
  loadingLabel,
  loadingTextStyle,
  children,
  ...rest
}: AnimatedPressableProps) {
  const isDisabled = Boolean(disabled || loading);
  const content = loading ? (
    <>
      <ActivityIndicator size="small" color={loadingColor ?? '#FFFFFF'} />
      {loadingLabel ? <Text style={loadingTextStyle}>{loadingLabel}</Text> : null}
    </>
  ) : (
    children
  );

  if (animated) {
    return (
      <SpringAnimatedPressable
        style={style}
        enableHaptic={enableHaptic}
        onPress={onPress}
        disabled={isDisabled}
        loading={loading}
        loadingColor={loadingColor}
        loadingLabel={loadingLabel}
        loadingTextStyle={loadingTextStyle}
        {...rest}>
        {children}
      </SpringAnimatedPressable>
    );
  }

  return (
    <Pressable
      disabled={isDisabled}
      android_ripple={{ color: 'rgba(15, 61, 110, 0.12)', borderless: false }}
      onPress={(e) => {
        if (enableHaptic && !isDisabled) {
          haptics.light();
        }
        onPress?.(e);
      }}
      style={({ pressed }) => [
        style,
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.nativePressed,
      ]}
      {...rest}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  disabled: {
    opacity: 0.68,
  },
  nativePressed: {
    opacity: 0.82,
    transform: [{ scale: 0.985 }],
  },
});

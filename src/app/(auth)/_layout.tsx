import { Stack } from 'expo-router';
import React from 'react';

import { useAppTheme } from '@/theme/theme-context';

export default function AuthLayout() {
  const { colors } = useAppTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}


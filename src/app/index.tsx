import React from 'react';
import { View } from 'react-native';

import { useAppTheme } from '@/theme/theme-context';

export default function IndexGate() {
  const { colors } = useAppTheme();
  return <View style={{ flex: 1, backgroundColor: colors.background }} />;
}

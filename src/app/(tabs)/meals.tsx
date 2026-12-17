import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppBrandHeader } from '@/components/app-brand-header';
import { MealOrderView } from '@/components/meals/meal-order-view';
import { MealQrCardView } from '@/components/meals/meal-qr-card-view';
import { MealReportView } from '@/components/meals/meal-report-view';
import { MealScannerView } from '@/components/meals/meal-scanner-view';
import { SegmentedControl, SegmentOption } from '@/components/segmented-control';
import { MealSubTab, useAppStore } from '@/core/stores/app-store';
import { MealShiftId } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';

export default function MealsScreen() {
  const { colors } = useAppTheme();
  const { activeMealTab, setActiveMealTab, scanMealQr, hasPermission } = useAppStore();

  const canScan = hasPermission('meal:scan');
  const canReport = hasPermission('meal:report');

  const visibleTabs = useMemo<SegmentOption<MealSubTab>[]>(() => {
    const base: SegmentOption<MealSubTab>[] = [
      { value: 'order', label: 'Đặt món' },
      { value: 'qr', label: 'Thẻ QR' },
    ];
    if (canScan) base.push({ value: 'scanner', label: 'Quầy quét' });
    if (canReport) base.push({ value: 'report', label: 'Báo cơm' });
    return base;
  }, [canScan, canReport]);

  const safeTab: MealSubTab = visibleTabs.some((t) => t.value === activeMealTab)
    ? activeMealTab
    : 'order';

  const handleJumpToScan = (payload: string, shiftId: MealShiftId) => {
    if (!canScan) return;
    scanMealQr(payload, shiftId, 'QR');
    setActiveMealTab('scanner');
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppBrandHeader>
        <SegmentedControl options={visibleTabs} value={safeTab} onChange={setActiveMealTab} />
      </AppBrandHeader>

      <ScrollView contentContainerStyle={[styles.scrollBody, { paddingBottom: 28 }]}>
        {safeTab === 'order' && <MealOrderView />}
        {safeTab === 'qr' && <MealQrCardView onJumpToScan={handleJumpToScan} />}
        {safeTab === 'scanner' && canScan && <MealScannerView />}
        {safeTab === 'report' && canReport && <MealReportView />}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollBody: {
    paddingHorizontal: 16,
    paddingTop: 14,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
});

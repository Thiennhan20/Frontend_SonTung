import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandLogo } from '@/components/brand-logo';
import { MealOrderView } from '@/components/meals/meal-order-view';
import { MealQrCardView } from '@/components/meals/meal-qr-card-view';
import { MealReportView } from '@/components/meals/meal-report-view';
import { MealScannerView } from '@/components/meals/meal-scanner-view';
import { SegmentedControl, SegmentOption } from '@/components/segmented-control';
import { ThemeToggleButton } from '@/components/theme-toggle-button';
import { MealSubTab, useAppStore } from '@/core/stores/app-store';
import { MealShiftId } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';

export default function MealsScreen() {
  const { colors } = useAppTheme();
  const { activeMealTab, setActiveMealTab, scanMealQr, hasPermission } = useAppStore();
  const insets = useSafeAreaInsets();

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
      <View
        style={[
          styles.stickyHeader,
          {
            paddingTop: insets.top + 10,
            backgroundColor: colors.background,
            borderBottomColor: colors.surfaceBorder,
          },
        ]}>
        <View style={styles.topRow}>
          <View style={styles.titleBlock}>
            <BrandLogo size={30} />
            <View>
              <Text style={[styles.pageTitle, { color: colors.text }]}>
                {canScan || canReport ? 'Quản lý Suất ăn & QR' : 'Suất ăn & Thẻ QR Cá nhân'}
              </Text>
              <Text style={[styles.pageSub, { color: colors.textSecondary }]}>
                {canScan || canReport
                  ? 'Báo cơm · Đặt món 48h · Quầy phát · Đối soát'
                  : 'Đặt món trước 48h · Thẻ QR nhận cơm'}
              </Text>
            </View>
          </View>
          <ThemeToggleButton compact />
        </View>

        <SegmentedControl options={visibleTabs} value={safeTab} onChange={setActiveMealTab} />
      </View>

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
  stickyHeader: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  pageTitle: {
    fontSize: 16.5,
    fontWeight: '800',
  },
  pageSub: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  scrollBody: {
    paddingHorizontal: 16,
    paddingTop: 14,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
});

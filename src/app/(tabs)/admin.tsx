import { Redirect } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AnimatedPressable } from '@/components/animated-pressable';
import { AppBrandHeader } from '@/components/app-brand-header';
import { AdminEmployeesView } from '@/components/admin/admin-employees-view';
import {
  AdminNotificationsView,
  AdminPayrollView,
} from '@/components/admin/admin-notify-payroll-view';
import { AdminPositionsView } from '@/components/admin/admin-positions-view';
import { AdminTitlesView } from '@/components/admin/admin-titles-view';
import { AdminTransfersView } from '@/components/admin/admin-transfers-view';
import { useAppStore } from '@/core/stores/app-store';
import { useAppTheme } from '@/theme/theme-context';

type AdminSubTab = 'employees' | 'transfers' | 'notify' | 'payroll' | 'positions' | 'titles';

export default function AdminScreen() {
  const { colors } = useAppTheme();
  const { isAdmin, hasPermission } = useAppStore();

  const canNotify = isAdmin || hasPermission('notify:send');
  const canPayroll = isAdmin || hasPermission('payroll:manage');

  const tabs = useMemo<{ value: AdminSubTab; label: string }[]>(() => {
    const list: { value: AdminSubTab; label: string }[] = [];
    if (isAdmin) {
      list.push({ value: 'employees', label: 'Nhân sự' });
      list.push({ value: 'transfers', label: 'Luân chuyển' });
    }
    if (canNotify) list.push({ value: 'notify', label: 'Thông báo' });
    if (canPayroll) list.push({ value: 'payroll', label: 'Phiếu lương' });
    if (isAdmin) {
      list.push({ value: 'positions', label: 'Vị trí' });
      list.push({ value: 'titles', label: 'Chức vụ' });
    }
    return list;
  }, [isAdmin, canNotify, canPayroll]);

  const [activeTab, setActiveTab] = useState<AdminSubTab>('employees');
  const safeTab: AdminSubTab = tabs.some((t) => t.value === activeTab)
    ? activeTab
    : tabs[0]?.value ?? 'employees';

  if (tabs.length === 0) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppBrandHeader>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabStrip}>
          {tabs.map((tab) => {
            const active = safeTab === tab.value;
            return (
              <AnimatedPressable
                key={tab.value}
                onPress={() => setActiveTab(tab.value)}
                style={[
                  styles.tabPill,
                  {
                    backgroundColor: active ? colors.navy : colors.surface,
                    borderColor: active ? colors.navy : colors.surfaceBorder,
                  },
                ]}>
                <Text
                  style={[
                    styles.tabPillText,
                    { color: active ? colors.onNavy : colors.textSecondary },
                  ]}>
                  {tab.label}
                </Text>
              </AnimatedPressable>
            );
          })}
        </ScrollView>
      </AppBrandHeader>

      <View style={styles.tabStage}>
        {safeTab === 'employees' && isAdmin && <AdminEmployeesView />}
        {safeTab === 'transfers' && isAdmin && <AdminTransfersView />}
        {safeTab === 'notify' && canNotify && <AdminNotificationsView />}
        {safeTab === 'payroll' && canPayroll && <AdminPayrollView />}
        {safeTab === 'positions' && isAdmin && <AdminPositionsView />}
        {safeTab === 'titles' && isAdmin && <AdminTitlesView />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  tabStrip: { gap: 7, paddingVertical: 2 },
  tabPill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  tabPillText: { fontSize: 12.5, fontWeight: '800' },
  tabStage: { flex: 1, maxWidth: 680, width: '100%', alignSelf: 'center' },
});

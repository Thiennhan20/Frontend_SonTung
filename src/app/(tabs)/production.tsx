import { Redirect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandLogo } from '@/components/brand-logo';
import {
  ApproveProductionLogsView,
  OperationsCatalogView,
  ProductionOrdersManageView,
  WorkerLogProductionView,
} from '@/components/production/production-screen-views';
import { SegmentedControl, SegmentOption } from '@/components/segmented-control';
import { ThemeToggleButton } from '@/components/theme-toggle-button';
import { portalApi } from '@/core/api/endpoints';
import { useAppStore } from '@/core/stores/app-store';
import { ProductionLog, ProductionOperation, ProductionOrder } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';

type ProdSubTab = 'log' | 'approve' | 'orders' | 'catalog';

export default function ProductionScreen() {
  const { colors } = useAppTheme();
  const { state, hasPermission, isAdmin } = useAppStore();
  const insets = useSafeAreaInsets();

  const canLog = hasPermission('prod:log');
  const canApprove = hasPermission('prod:approve') || isAdmin;
  const canManage = hasPermission('prod:manage') || isAdmin;

  const visibleTabs = useMemo<SegmentOption<ProdSubTab>[]>(() => {
    const tabs: SegmentOption<ProdSubTab>[] = [];
    if (canLog) tabs.push({ value: 'log', label: 'Báo SL' });
    if (canApprove) tabs.push({ value: 'approve', label: 'Duyệt SL' });
    if (canManage) {
      tabs.push({ value: 'orders', label: 'Đơn hàng' });
      tabs.push({ value: 'catalog', label: 'Công đoạn' });
    }
    return tabs;
  }, [canLog, canApprove, canManage]);

  const [activeTab, setActiveTab] = useState<ProdSubTab>('log');
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [operations, setOperations] = useState<ProductionOperation[]>([]);
  const [logs, setLogs] = useState<ProductionLog[]>([]);
  const [loading, setLoading] = useState(false);

  const safeTab: ProdSubTab = visibleTabs.some((t) => t.value === activeTab)
    ? activeTab
    : visibleTabs[0]?.value ?? 'log';

  const loadData = useCallback(async () => {
    if (!state.session) return;
    setLoading(true);
    try {
      const [ordRes, opRes, logRes] = await Promise.all([
        portalApi.getProductionOrders(),
        portalApi.getProductionOperations(),
        portalApi.getProductionLogs({ limit: 150 }),
      ]);
      setOrders(ordRes.orders);
      setOperations(opRes.operations);
      setLogs(logRes.logs);
    } catch {
      // Mạng/token lỗi sẽ được toast/auth interceptor xử lý
    } finally {
      setLoading(false);
    }
  }, [state.session]);

  useEffect(() => {
    if (!state.session) return;
    let active = true;
    Promise.all([
      portalApi.getProductionOrders(),
      portalApi.getProductionOperations(),
      portalApi.getProductionLogs({ limit: 150 }),
    ])
      .then(([ordRes, opRes, logRes]) => {
        if (!active) return;
        setOrders(ordRes.orders);
        setOperations(opRes.operations);
        setLogs(logRes.logs);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [state.session]);

  const empCode = state.currentEmployee?.code ?? '';
  const myLogs = useMemo(() => logs.filter((l) => l.employeeCode === empCode), [logs, empCode]);

  if (!canLog && !canApprove && !canManage) {
    return <Redirect href="/(tabs)" />;
  }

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
                Sản xuất May / Wash
              </Text>
              <Text style={[styles.pageSub, { color: colors.textSecondary }]}>
                {orders.length} đơn hàng · {operations.length} công đoạn
              </Text>
            </View>
          </View>
          <ThemeToggleButton compact />
        </View>

        {visibleTabs.length > 1 && (
          <SegmentedControl options={visibleTabs} value={safeTab} onChange={setActiveTab} />
        )}
      </View>

      <View style={styles.tabStage}>
        {safeTab === 'log' && (
          <WorkerLogProductionView orders={orders} myLogs={myLogs} loading={loading} onReload={loadData} />
        )}
        {safeTab === 'approve' && (
          <ApproveProductionLogsView logs={logs} loading={loading} onReload={loadData} />
        )}
        {safeTab === 'orders' && (
          <ProductionOrdersManageView orders={orders} operations={operations} onReload={loadData} />
        )}
        {safeTab === 'catalog' && (
          <OperationsCatalogView operations={operations} onReload={loadData} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  stickyHeader: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  titleBlock: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  pageTitle: { fontSize: 16.5, fontWeight: '800' },
  pageSub: { fontSize: 11.5, fontWeight: '500' },
  tabStage: { flex: 1, maxWidth: 680, width: '100%', alignSelf: 'center' },
});

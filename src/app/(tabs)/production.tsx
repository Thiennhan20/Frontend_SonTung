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
  const [loadedCode, setLoadedCode] = useState<string | null>(null);

  const sessionCode = state.session?.employeeCode ?? null;
  const isLoadedForSession = Boolean(sessionCode && loadedCode === sessionCode);
  const initialLoading = Boolean(sessionCode && !isLoadedForSession);
  const activeOrders = useMemo(() => (isLoadedForSession ? orders : []), [isLoadedForSession, orders]);
  const activeOperations = useMemo(
    () => (isLoadedForSession ? operations : []),
    [isLoadedForSession, operations]
  );
  const activeLogs = useMemo(() => (isLoadedForSession ? logs : []), [isLoadedForSession, logs]);

  const safeTab: ProdSubTab = visibleTabs.some((t) => t.value === activeTab)
    ? activeTab
    : visibleTabs[0]?.value ?? 'log';

  const loadData = useCallback(async () => {
    if (!sessionCode) return;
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
      setLoadedCode(sessionCode);
    } catch {
      // Mạng/token lỗi sẽ được toast/auth interceptor xử lý
    } finally {
      setLoading(false);
    }
  }, [sessionCode]);

  useEffect(() => {
    if (!sessionCode) return;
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
        setLoadedCode(sessionCode);
      })
      .catch(() => {
        if (active) setLoadedCode(sessionCode);
      });
    return () => {
      active = false;
    };
  }, [sessionCode]);

  const handleLogCreated = useCallback((log: ProductionLog) => {
    setLogs((prev) => [log, ...prev.filter((l) => l.id !== log.id)]);
  }, []);

  const handleLogDeleted = useCallback((logId: string) => {
    setLogs((prev) => prev.filter((l) => l.id !== logId));
  }, []);

  const refreshOrdersOnly = useCallback(() => {
    portalApi
      .getProductionOrders()
      .then((res) => setOrders(res.orders))
      .catch(() => {});
  }, []);

  const handleLogUpdated = useCallback(
    (log: ProductionLog) => {
      setLogs((prev) => prev.map((l) => (l.id === log.id ? log : l)));
      refreshOrdersOnly();
    },
    [refreshOrdersOnly]
  );

  const handleLogsBatchUpdated = useCallback(
    (updatedLogs: ProductionLog[]) => {
      const byId = new Map(updatedLogs.map((l) => [l.id, l]));
      setLogs((prev) => prev.map((l) => byId.get(l.id) ?? l));
      refreshOrdersOnly();
    },
    [refreshOrdersOnly]
  );

  const handleOrderSaved = useCallback((order: ProductionOrder) => {
    setOrders((prev) => {
      const exists = prev.some((o) => o.id === order.id);
      return exists ? prev.map((o) => (o.id === order.id ? order : o)) : [order, ...prev];
    });
  }, []);

  const handleOrderDeleted = useCallback((orderId: string) => {
    setOrders((prev) => prev.filter((o) => o.id !== orderId));
  }, []);

  const handleOperationSaved = useCallback((op: ProductionOperation) => {
    setOperations((prev) => {
      const exists = prev.some((x) => x.id === op.id);
      const next = exists ? prev.map((x) => (x.id === op.id ? op : x)) : [...prev, op];
      return next.sort(
        (a, b) => a.category.localeCompare(b.category) || a.stt - b.stt || a.code.localeCompare(b.code)
      );
    });
  }, []);

  const handleOperationDeleted = useCallback((opId: string) => {
    setOperations((prev) => prev.filter((x) => x.id !== opId));
  }, []);

  const handleReloadOperations = useCallback(async () => {
    try {
      const opRes = await portalApi.getProductionOperations();
      setOperations(opRes.operations);
    } catch {
      // ignore
    }
  }, []);

  const empCode = state.currentEmployee?.code ?? '';
  const myLogs = useMemo(() => activeLogs.filter((l) => l.employeeCode === empCode), [activeLogs, empCode]);
  const effectiveLoading = loading || initialLoading;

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
                {initialLoading
                  ? 'Đang tải dữ liệu sản xuất...'
                  : `${activeOrders.length} đơn hàng · ${activeOperations.length} công đoạn`}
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
          <WorkerLogProductionView
            orders={activeOrders}
            myLogs={myLogs}
            loading={effectiveLoading}
            onReload={loadData}
            onLogCreated={handleLogCreated}
            onLogDeleted={handleLogDeleted}
          />
        )}
        {safeTab === 'approve' && (
          <ApproveProductionLogsView
            logs={activeLogs}
            loading={effectiveLoading}
            onReload={loadData}
            onLogUpdated={handleLogUpdated}
            onLogsBatchUpdated={handleLogsBatchUpdated}
          />
        )}
        {safeTab === 'orders' && (
          <ProductionOrdersManageView
            orders={activeOrders}
            operations={activeOperations}
            loading={effectiveLoading}
            onOrderSaved={handleOrderSaved}
            onOrderDeleted={handleOrderDeleted}
          />
        )}
        {safeTab === 'catalog' && (
          <OperationsCatalogView
            operations={activeOperations}
            loading={effectiveLoading}
            onOperationSaved={handleOperationSaved}
            onOperationDeleted={handleOperationDeleted}
            onReloadOperations={handleReloadOperations}
          />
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

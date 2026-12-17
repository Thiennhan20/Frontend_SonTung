import { Redirect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppBrandHeader } from '@/components/app-brand-header';
import {
  ApproveProductionLogsView,
  OperationsCatalogView,
  ProductionOrdersManageView,
  WorkerHistoryView,
  WorkerLogProductionView,
  WorkerProductionStatsView,
} from '@/components/production/production-screen-views';
import { SegmentedControl, SegmentOption } from '@/components/segmented-control';
import { portalApi } from '@/core/api/endpoints';
import { useAppStore } from '@/core/stores/app-store';
import {
  ExternalOrderSyncStatus,
  OrdersPaginationMeta,
  ProductionLog,
  ProductionOperation,
  ProductionOrder,
} from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';

type ProdSubTab = 'log' | 'history' | 'stats' | 'approve' | 'orders' | 'catalog';
type WorkerSubTab = 'log' | 'history' | 'stats';

const LOGS_FETCH_LIMIT = 150;

export default function ProductionScreen() {
  const { colors } = useAppTheme();
  const { state, hasPermission, isAdmin } = useAppStore();

  const canLog = hasPermission('prod:log');
  const canApprove = hasPermission('prod:approve') || isAdmin;
  const canManage = hasPermission('prod:manage') || isAdmin;
  const hasManagerTabs = canApprove || canManage;

  const [activeTab, setActiveTab] = useState<ProdSubTab>('log');
  const [workerSubTab, setWorkerSubTab] = useState<WorkerSubTab>('log');
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [ordersPagination, setOrdersPagination] = useState<OrdersPaginationMeta | null>(null);
  const [syncStatus, setSyncStatus] = useState<ExternalOrderSyncStatus | null>(null);
  const [operations, setOperations] = useState<ProductionOperation[]>([]);
  const [logs, setLogs] = useState<ProductionLog[]>([]);

  const [loadingLogs, setLoadingLogs] = useState(false);
  const [loadingOrdersTab, setLoadingOrdersTab] = useState(false);
  const [logsLoadedCode, setLogsLoadedCode] = useState<string | null>(null);
  const [ordersLoadedCode, setOrdersLoadedCode] = useState<string | null>(null);
  const [opsLoadedCode, setOpsLoadedCode] = useState<string | null>(null);
  const [statsRefreshToken, setStatsRefreshToken] = useState(0);

  const today = state.serverToday || '';
  const [statsScope, setStatsScope] = useState<'mine' | 'all'>('mine');
  const [statsFromDate, setStatsFromDate] = useState<string>(() => (today ? `${today.slice(0, 7)}-01` : ''));
  const [statsToDate, setStatsToDate] = useState<string>(() => today);

  const sessionCode = state.session?.employeeCode ?? null;
  const isLogsLoaded = Boolean(sessionCode && logsLoadedCode === sessionCode);
  const isOrdersLoaded = Boolean(sessionCode && ordersLoadedCode === sessionCode);
  const isOpsLoaded = Boolean(sessionCode && opsLoadedCode === sessionCode);

  const activeLogs = useMemo(() => (isLogsLoaded ? logs : []), [isLogsLoaded, logs]);
  const logsComplete = isLogsLoaded && logs.length < LOGS_FETCH_LIMIT;
  const activeOrders = useMemo(() => (isOrdersLoaded ? orders : []), [isOrdersLoaded, orders]);
  const activeOperations = useMemo(() => (isOpsLoaded ? operations : []), [isOpsLoaded, operations]);

  const empCode = state.currentEmployee?.code ?? '';
  const myLogs = useMemo(() => activeLogs.filter((l) => l.employeeCode === empCode), [activeLogs, empCode]);

  const workerSubTabs = useMemo<SegmentOption<WorkerSubTab>[]>(
    () => [
      { value: 'log', label: 'Tự ghi nhận' },
      { value: 'history', label: `Lịch sử (${myLogs.length})` },
      { value: 'stats', label: 'Thống kê' },
    ],
    [myLogs.length]
  );

  const visibleTabs = useMemo<SegmentOption<ProdSubTab>[]>(() => {
    if (!hasManagerTabs) {
      return canLog
        ? [
            { value: 'log', label: 'Tự ghi nhận' },
            { value: 'history', label: `Lịch sử (${myLogs.length})` },
            { value: 'stats', label: 'Thống kê' },
          ]
        : [];
    }
    const tabs: SegmentOption<ProdSubTab>[] = [];
    if (canLog) tabs.push({ value: 'log', label: 'Báo SL' });
    if (canApprove) tabs.push({ value: 'approve', label: 'Duyệt SL' });
    if (canManage) {
      tabs.push({ value: 'orders', label: 'Đơn hàng' });
      tabs.push({ value: 'catalog', label: 'Công đoạn' });
    }
    return tabs;
  }, [canApprove, canLog, canManage, hasManagerTabs, myLogs.length]);

  const safeTab: ProdSubTab = visibleTabs.some((t) => t.value === activeTab)
    ? activeTab
    : visibleTabs[0]?.value ?? 'log';

  const reloadLogs = useCallback(async () => {
    if (!sessionCode) return;
    setLoadingLogs(true);
    try {
      const logRes = await portalApi.getProductionLogs({ limit: LOGS_FETCH_LIMIT });
      setLogs(logRes.logs);
      setLogsLoadedCode(sessionCode);
    } catch {
      // Mạng/token lỗi sẽ được toast/auth interceptor xử lý
    } finally {
      setLoadingLogs(false);
    }
  }, [sessionCode]);

  const reloadOrdersTab = useCallback(async () => {
    if (!sessionCode) return;
    setLoadingOrdersTab(true);
    try {
      const ordRes = await portalApi.getProductionOrders({
        page: 1,
        pageSize: 20,
        includeExternal: false,
        refresh: true,
      });
      setOrders(ordRes.orders);
      setOrdersPagination(ordRes.pagination ?? null);
      setSyncStatus(ordRes.sync ?? null);
      setOrdersLoadedCode(sessionCode);
    } catch {
      // Mạng/token lỗi sẽ được toast/auth interceptor xử lý
    } finally {
      setLoadingOrdersTab(false);
    }
  }, [sessionCode]);

  // Chỉ tải nhật ký sản lượng khi mở tab Sản xuất (không preload đơn hàng hay danh mục công đoạn)
  useEffect(() => {
    if (!sessionCode) return;
    let active = true;
    portalApi
      .getProductionLogs({ limit: LOGS_FETCH_LIMIT })
      .then((logRes) => {
        if (!active) return;
        setLogs(logRes.logs);
        setLogsLoadedCode(sessionCode);
      })
      .catch(() => {
        if (active) setLogsLoadedCode(sessionCode);
      });
    return () => {
      active = false;
    };
  }, [sessionCode]);

  // Lazy-load danh sách đơn hàng chỉ khi quản lý mở tab Đơn hàng
  useEffect(() => {
    if (!sessionCode || !canManage || safeTab !== 'orders' || ordersLoadedCode === sessionCode) return;
    let active = true;
    portalApi
      .getProductionOrders({ page: 1, pageSize: 20, includeExternal: false })
      .then((ordRes) => {
        if (!active) return;
        setOrders(ordRes.orders);
        setOrdersPagination(ordRes.pagination ?? null);
        setSyncStatus(ordRes.sync ?? null);
        setOrdersLoadedCode(sessionCode);
      })
      .catch(() => {
        if (active) setOrdersLoadedCode(sessionCode);
      });
    return () => {
      active = false;
    };
  }, [canManage, ordersLoadedCode, safeTab, sessionCode]);

  // Lazy-load danh mục công đoạn chỉ khi quản lý mở tab Công đoạn
  useEffect(() => {
    if (!sessionCode || !canManage || safeTab !== 'catalog' || opsLoadedCode === sessionCode) return;
    let active = true;
    portalApi
      .getProductionOperations()
      .then((opRes) => {
        if (!active) return;
        setOperations(opRes.operations);
        setOpsLoadedCode(sessionCode);
      })
      .catch(() => {
        if (active) setOpsLoadedCode(sessionCode);
      });
    return () => {
      active = false;
    };
  }, [canManage, opsLoadedCode, safeTab, sessionCode]);

  const handleLogCreated = useCallback((log: ProductionLog) => {
    setLogs((prev) => [log, ...prev.filter((l) => l.id !== log.id)]);
    setStatsRefreshToken((t) => t + 1);
  }, []);

  const handleLogDeleted = useCallback((logId: string) => {
    setLogs((prev) => prev.filter((l) => l.id !== logId));
    setStatsRefreshToken((t) => t + 1);
  }, []);

  const refreshOrdersOnly = useCallback(() => {
    if (!isOrdersLoaded) return;
    portalApi
      .getProductionOrders({ page: 1, pageSize: 20, includeExternal: false })
      .then((res) => {
        setOrders(res.orders);
        setOrdersPagination(res.pagination ?? null);
        setSyncStatus(res.sync ?? null);
      })
      .catch(() => {});
  }, [isOrdersLoaded]);

  const handleLogUpdated = useCallback(
    (log: ProductionLog) => {
      setLogs((prev) => prev.map((l) => (l.id === log.id ? log : l)));
      setStatsRefreshToken((t) => t + 1);
      refreshOrdersOnly();
    },
    [refreshOrdersOnly]
  );

  const handleLogsBatchUpdated = useCallback(
    (updatedLogs: ProductionLog[]) => {
      const byId = new Map(updatedLogs.map((l) => [l.id, l]));
      setLogs((prev) => prev.map((l) => byId.get(l.id) ?? l));
      setStatsRefreshToken((t) => t + 1);
      refreshOrdersOnly();
    },
    [refreshOrdersOnly]
  );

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
      if (sessionCode) setOpsLoadedCode(sessionCode);
    } catch {
      // ignore
    }
  }, [sessionCode]);

  const logsInitialLoading = Boolean(sessionCode && !isLogsLoaded);
  const ordersInitialLoading = Boolean(sessionCode && safeTab === 'orders' && !isOrdersLoaded);
  const opsInitialLoading = Boolean(sessionCode && safeTab === 'catalog' && !isOpsLoaded);

  const effectiveLogsLoading = loadingLogs || logsInitialLoading;
  const effectiveOrdersLoading = loadingOrdersTab || ordersInitialLoading;

  if (!canLog && !canApprove && !canManage) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppBrandHeader>
        {visibleTabs.length > 1 && (
          <SegmentedControl options={visibleTabs} value={safeTab} onChange={setActiveTab} />
        )}
      </AppBrandHeader>

      <View style={styles.tabStage}>
        {safeTab === 'log' && (
          <>
            {hasManagerTabs && (
              <View style={styles.workerSubTabWrap}>
                <SegmentedControl options={workerSubTabs} value={workerSubTab} onChange={setWorkerSubTab} />
              </View>
            )}
            {!hasManagerTabs || workerSubTab === 'log' ? (
              <WorkerLogProductionView onLogCreated={handleLogCreated} />
            ) : workerSubTab === 'history' ? (
              <WorkerHistoryView
                myLogs={myLogs}
                loading={effectiveLogsLoading}
                onReload={reloadLogs}
                onLogDeleted={handleLogDeleted}
              />
            ) : (
              <WorkerProductionStatsView
                canSeeAll={hasManagerTabs}
                refreshToken={statsRefreshToken}
                logs={activeLogs}
                logsLoaded={isLogsLoaded}
                logsComplete={logsComplete}
                currentEmployeeCode={empCode}
                loadingLogs={effectiveLogsLoading}
                onReloadLogs={reloadLogs}
                scope={statsScope}
                onScopeChange={setStatsScope}
                fromDate={statsFromDate}
                onFromDateChange={setStatsFromDate}
                toDate={statsToDate}
                onToDateChange={setStatsToDate}
              />
            )}
          </>
        )}
        {safeTab === 'history' && (
          <WorkerHistoryView
            myLogs={myLogs}
            loading={effectiveLogsLoading}
            onReload={reloadLogs}
            onLogDeleted={handleLogDeleted}
          />
        )}
        {safeTab === 'stats' && (
          <WorkerProductionStatsView
            canSeeAll={hasManagerTabs}
            refreshToken={statsRefreshToken}
            logs={activeLogs}
            logsLoaded={isLogsLoaded}
            logsComplete={logsComplete}
            currentEmployeeCode={empCode}
            loadingLogs={effectiveLogsLoading}
            onReloadLogs={reloadLogs}
            scope={statsScope}
            onScopeChange={setStatsScope}
            fromDate={statsFromDate}
            onFromDateChange={setStatsFromDate}
            toDate={statsToDate}
            onToDateChange={setStatsToDate}
          />
        )}
        {safeTab === 'approve' && (
          <ApproveProductionLogsView
            logs={activeLogs}
            loading={effectiveLogsLoading}
            onReload={reloadLogs}
            onLogUpdated={handleLogUpdated}
            onLogsBatchUpdated={handleLogsBatchUpdated}
          />
        )}
        {safeTab === 'orders' && (
          <ProductionOrdersManageView
            orders={activeOrders}
            ordersPagination={isOrdersLoaded ? ordersPagination : null}
            syncStatus={syncStatus}
            loading={effectiveOrdersLoading}
            onReload={reloadOrdersTab}
            onSyncStatusChange={setSyncStatus}
          />
        )}
        {safeTab === 'catalog' && (
          <OperationsCatalogView
            operations={activeOperations}
            loading={opsInitialLoading}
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
  tabStage: { flex: 1, maxWidth: 680, width: '100%', alignSelf: 'center' },
  workerSubTabWrap: { paddingHorizontal: 16, paddingTop: 12 },
});

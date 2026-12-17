import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react-native';
import * as DocumentPicker from 'expo-document-picker';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedPressable } from '@/components/animated-pressable';
import { BrandLogo } from '@/components/brand-logo';
import { ComboSelect } from '@/components/production/combo-select';
import { DatePickerField } from '@/components/production/date-picker-field';
import { QrBadge } from '@/components/qr-badge';
import { ApiError } from '@/core/api/client';
import { portalApi } from '@/core/api/endpoints';
import { getOperationGroups, type OperationGroup } from '@/core/data/operation-groups';
import { useAppStore } from '@/core/stores/app-store';
import {
  EnrichedAssignment,
  ExternalOrderSyncStatus,
  OrdersPaginationMeta,
  ProductionCategory,
  ProductionLog,
  ProductionOperation,
  ProductionOrder,
  ProductionOrderStatus,
  ProductionSummaryResponse,
  ProductionWorkMode,
} from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';
import { buildExcelUploadFormData, saveAndShareBinaryFile } from '@/utils/share-binary';

function fmtVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`;
}

function orderStatusMeta(
  status: ProductionOrderStatus,
  colors: ReturnType<typeof useAppTheme>['colors']
) {
  if (status === 'in_progress') {
    return { label: 'Đang sản xuất', bg: colors.successSoft, text: colors.onSoftSuccess };
  }
  if (status === 'completed') {
    return { label: 'Hoàn thành', bg: colors.navySoft, text: colors.onSoftNavy };
  }
  if (status === 'closed') {
    return { label: 'Đã đóng', bg: colors.dangerSoft, text: colors.onSoftDanger };
  }
  return { label: 'Nháp', bg: colors.surfaceElevated, text: colors.textMuted };
}

function logStatusMeta(
  status: ProductionLog['status'],
  colors: ReturnType<typeof useAppTheme>['colors']
) {
  if (status === 'approved') {
    return { label: 'Đã duyệt', bg: colors.successSoft, text: colors.onSoftSuccess };
  }
  if (status === 'rejected') {
    return { label: 'Từ chối', bg: colors.dangerSoft, text: colors.onSoftDanger };
  }
  return { label: 'Chờ duyệt', bg: colors.warningSoft, text: colors.onSoftWarning };
}

function workModeMeta(
  workMode: ProductionLog['workMode'],
  colors: ReturnType<typeof useAppTheme>['colors']
) {
  if (workMode === 'rework') {
    return { label: 'Tái chế', bg: colors.warningSoft, text: colors.onSoftWarning };
  }
  return { label: 'Sản xuất', bg: colors.navySoft, text: colors.onSoftNavy };
}



const ORDERS_PAGE_SIZE = 20;

function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function inferWorkerCategory(
  assignment: EnrichedAssignment | null,
  emp: { team?: string; department?: string } | null
): ProductionCategory | null {
  const factoryNorm = normalizeText(assignment?.position.factoryName ?? '');
  if (factoryNorm) {
    if (/\b(wash|giat)\b/.test(factoryNorm)) return 'wash';
    if (/\bmay\b/.test(factoryNorm)) return 'may';
  }
  const combined = normalizeText(
    [
      assignment?.position.code ?? '',
      assignment?.position.name ?? '',
      assignment?.position.department ?? '',
      emp?.department ?? '',
      emp?.team ?? '',
    ].join(' ')
  );
  if (!combined) return null;
  if (/\b(wash|giat|3d|pp|laser)\b|rau meo|cha nham|\bxen\b|\bmai\b/.test(combined)) return 'wash';
  if (/\b(may|chuyen|cat|gerber)\b|lap rap|hoan thanh|than truoc|than sau|lay dau/.test(combined)) return 'may';
  return null;
}

function getOrderPs(o: ProductionOrder): string {
  const fromField = typeof o.psCode === 'string' ? o.psCode.trim() : '';
  if (fromField) return fromField;
  const fromSku = typeof o.external?.sku === 'string' ? o.external.sku.trim() : '';
  if (fromSku) return fromSku;
  const fromSkuName = typeof o.external?.skuName === 'string' ? o.external.skuName.trim() : '';
  return fromSkuName;
}

function formatOrderPsLabel(o: ProductionOrder): string {
  const ps = getOrderPs(o);
  return ps ? `PS ${ps}` : o.orderCode;
}

function formatLogOrderLabel(item: { psCode?: string; orderCode: string }): string {
  const ps = typeof item.psCode === 'string' ? item.psCode.trim() : '';
  return ps ? `PS ${ps}` : item.orderCode;
}

function orderMatchesQuery(o: ProductionOrder, q: string): boolean {
  if (!q) return true;
  const normalized = q.replace(/^ps[\s\-_:]*/i, '').trim() || q;
  const extPo = typeof o.po === 'string' && o.po ? o.po : typeof o.external?.po === 'string' ? o.external.po : '';
  const ps = getOrderPs(o);
  return (
    ps.toLowerCase().includes(normalized) ||
    [o.orderCode, o.styleCode, o.customerName, o.colorSpec, o.note, extPo].some((v) =>
      (v ?? '').toLowerCase().includes(q)
    )
  );
}

function useServerPaginatedOrders({
  seedOrders,
  seedPagination,
  status,
  query,
  debounceMs,
  onSyncStatus,
}: {
  seedOrders: ProductionOrder[];
  seedPagination: OrdersPaginationMeta | null;
  status?: ProductionOrderStatus;
  query: string;
  debounceMs: number;
  onSyncStatus?: (sync: ExternalOrderSyncStatus | null) => void;
}) {
  const trimmedQuery = query.trim();
  const filterKey = `${status ?? 'all'}|${trimmedQuery.toLowerCase()}`;
  const usesParentSeed = !status && !trimmedQuery;

  const [remoteState, setRemoteState] = useState<{
    key: string;
    orders: ProductionOrder[];
    pagination: OrdersPaginationMeta | null;
  } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const reqIdRef = useRef(0);

  useEffect(() => {
    if (usesParentSeed) return;
    let active = true;
    const delay = !trimmedQuery ? 0 : debounceMs;
    const timer = setTimeout(() => {
      const reqId = ++reqIdRef.current;
      setBusyKey(filterKey);
      portalApi
        .getProductionOrders({
          status,
          q: trimmedQuery || undefined,
          page: 1,
          pageSize: ORDERS_PAGE_SIZE,
          includeExternal: false,
        })
        .then((res) => {
          if (!active || reqIdRef.current !== reqId) return;
          setRemoteState({
            key: filterKey,
            orders: res.orders,
            pagination: res.pagination ?? null,
          });
          if (onSyncStatus) onSyncStatus(res.sync ?? null);
        })
        .catch(() => {
          // Mạng/token lỗi sẽ được client/toast xử lý
        })
        .finally(() => {
          if (active && reqIdRef.current === reqId) {
            setBusyKey((cur) => (cur === filterKey ? null : cur));
          }
        });
    }, delay);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [debounceMs, filterKey, onSyncStatus, status, trimmedQuery, usesParentSeed]);

  const hasRemoteForKey = remoteState?.key === filterKey;
  const fallbackOrders = useMemo(() => {
    if (usesParentSeed) return seedOrders;
    const qLower = trimmedQuery.toLowerCase();
    return seedOrders.filter((o) => {
      if (status && o.status !== status) return false;
      return orderMatchesQuery(o, qLower);
    });
  }, [seedOrders, status, trimmedQuery, usesParentSeed]);

  const orders = hasRemoteForKey ? remoteState.orders : fallbackOrders;
  const pagination = hasRemoteForKey ? remoteState.pagination : usesParentSeed ? seedPagination : null;
  const loadingList = busyKey === filterKey;
  const hasMore = Boolean(pagination?.hasMore);
  const total = pagination?.total ?? orders.length;
  const currentPage = pagination?.page ?? 1;

  const loadMore = useCallback(async () => {
    if (loadingMore || loadingList || !hasMore) return;
    const nextPage = currentPage + 1;
    const reqId = ++reqIdRef.current;
    setLoadingMore(true);
    try {
      const res = await portalApi.getProductionOrders({
        status,
        q: trimmedQuery || undefined,
        page: nextPage,
        pageSize: ORDERS_PAGE_SIZE,
        includeExternal: false,
      });
      if (reqIdRef.current !== reqId) return;
      setRemoteState((prev) => {
        const base = prev?.key === filterKey ? prev.orders : orders;
        const seen = new Set(base.map((o) => o.id));
        const merged = [...base, ...res.orders.filter((o) => !seen.has(o.id))];
        return {
          key: filterKey,
          orders: merged,
          pagination: res.pagination ?? null,
        };
      });
      if (onSyncStatus && res.sync) onSyncStatus(res.sync);
    } catch {
      // Mạng/token lỗi sẽ được client/toast xử lý
    } finally {
      if (reqIdRef.current === reqId) setLoadingMore(false);
    }
  }, [currentPage, filterKey, hasMore, loadingList, loadingMore, onSyncStatus, orders, status, trimmedQuery]);

  const refresh = useCallback(async () => {
    const reqId = ++reqIdRef.current;
    setBusyKey(filterKey);
    try {
      const res = await portalApi.getProductionOrders({
        status,
        q: trimmedQuery || undefined,
        page: 1,
        pageSize: ORDERS_PAGE_SIZE,
        includeExternal: false,
        refresh: true,
      });
      if (reqIdRef.current !== reqId) return;
      setRemoteState({
        key: filterKey,
        orders: res.orders,
        pagination: res.pagination ?? null,
      });
      if (onSyncStatus) onSyncStatus(res.sync ?? null);
    } catch {
      // ignore
    } finally {
      if (reqIdRef.current === reqId) {
        setBusyKey((cur) => (cur === filterKey ? null : cur));
      }
    }
  }, [filterKey, onSyncStatus, status, trimmedQuery]);

  return {
    orders,
    total,
    hasMore,
    loadingList,
    loadingMore,
    loadMore,
    refresh,
  };
}

// =========================================================================
// 1. CÔNG NHÂN TỰ GHI NHẬN SẢN LƯỢNG (TÌM PS -> NHÓM -> CÔNG ĐOẠN -> SỐ LƯỢNG)
// =========================================================================
const WORKER_ORDER_SEARCH_LIMIT = 10;

export function WorkerLogProductionView({
  onLogCreated,
}: {
  onLogCreated: (log: ProductionLog) => void;
}) {
  const { colors } = useAppTheme();
  const { state, activeAssignment, showToast } = useAppStore();

  const [orderQuery, setOrderQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<ProductionOrder | null>(null);
  const [workMode, setWorkMode] = useState<ProductionWorkMode>('production');
  const [groupCode, setGroupCode] = useState('');
  const [operationCode, setOperationCode] = useState('');
  const [qtyText, setQtyText] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [searchResult, setSearchResult] = useState<{
    key: string;
    orders: ProductionOrder[];
    pagination: OrdersPaginationMeta | null;
    failed?: boolean;
  } | null>(null);
  const [searchingKey, setSearchingKey] = useState<string | null>(null);
  const searchReqIdRef = useRef(0);

  const trimmedQuery = orderQuery.trim();
  const searchKey = trimmedQuery.toLowerCase();

  useEffect(() => {
    if (!searchKey) return;
    let cancelled = false;
    const reqId = ++searchReqIdRef.current;
    const timer = setTimeout(() => {
      if (cancelled) return;
      setSearchingKey(searchKey);
      portalApi
        .getProductionOrders({
          status: 'in_progress',
          q: trimmedQuery,
          searchMode: 'ps',
          page: 1,
          pageSize: WORKER_ORDER_SEARCH_LIMIT,
          includeExternal: false,
        })
        .then((res) => {
          if (cancelled || searchReqIdRef.current !== reqId) return;
          setSearchResult({
            key: searchKey,
            orders: res.orders,
            pagination: res.pagination ?? null,
          });
        })
        .catch(() => {
          if (cancelled || searchReqIdRef.current !== reqId) return;
          setSearchResult({
            key: searchKey,
            orders: [],
            pagination: null,
            failed: true,
          });
        })
        .finally(() => {
          if (!cancelled && searchReqIdRef.current === reqId) {
            setSearchingKey((cur) => (cur === searchKey ? null : cur));
          }
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchKey, trimmedQuery]);

  const workerCategory = useMemo(
    () => inferWorkerCategory(activeAssignment, state.currentEmployee),
    [activeAssignment, state.currentEmployee]
  );

  const hasSearchMatch = Boolean(searchKey && searchResult?.key === searchKey);
  const searchingOrders = Boolean(
    searchKey && (searchingKey === searchKey || searchResult?.key !== searchKey)
  );
  const searchFailed = Boolean(hasSearchMatch && searchResult?.failed);
  const ordersPagination = hasSearchMatch ? (searchResult?.pagination ?? null) : null;

  const matchedOrders = useMemo(() => {
    if (!searchKey || searchResult?.key !== searchKey) return [];
    const list = searchResult.orders;
    return workerCategory
      ? list.filter((o) => o.source !== 'manual' || o.orderType === workerCategory)
      : list;
  }, [searchKey, searchResult, workerCategory]);

  const activeOrder = selectedOrder;

  // Bước 2: Nhóm công đoạn (chỉ mở sau khi đã chọn đơn, KHÔNG chọn sẵn nhóm)
  const availableGroups = useMemo<(OperationGroup & { category: ProductionCategory })[]>(() => {
    if (!activeOrder) return [];
    if (activeOrder.source === 'manual') {
      const cat = activeOrder.orderType;
      return getOperationGroups(cat).map((g) => ({ ...g, category: cat }));
    }
    if (workerCategory) {
      return getOperationGroups(workerCategory).map((g) => ({ ...g, category: workerCategory }));
    }
    return [
      ...getOperationGroups('may').map((g) => ({ ...g, category: 'may' as const })),
      ...getOperationGroups('wash').map((g) => ({ ...g, category: 'wash' as const })),
    ];
  }, [activeOrder, workerCategory]);

  const effectiveGroupCode = availableGroups.some((g) => g.code === groupCode) ? groupCode : '';
  const selectedGroup = availableGroups.find((g) => g.code === effectiveGroupCode) ?? null;
  const selectedOperation = selectedGroup?.operations.find((o) => o.code === operationCode) ?? null;

  const showMixedCategoryTag = !workerCategory && activeOrder?.source !== 'manual';
  const groupOptions = useMemo(
    () =>
      availableGroups.map((g) => ({
        value: g.code,
        label: g.name,
        sub: showMixedCategoryTag
          ? `${g.category === 'may' ? 'May' : 'Wash'} · ${g.operations.length} công đoạn`
          : `${g.operations.length} công đoạn`,
      })),
    [availableGroups, showMixedCategoryTag]
  );
  const operationOptions = useMemo(
    () => (selectedGroup?.operations ?? []).map((o) => ({ value: o.code, label: o.name, sub: o.code })),
    [selectedGroup]
  );

  const handleQueryChange = (text: string) => {
    setOrderQuery(text);
    setSelectedOrder(null);
    setWorkMode('production');
    setGroupCode('');
    setOperationCode('');
    setQtyText('');
    setNote('');
  };

  const pickOrder = (ord: ProductionOrder) => {
    haptics.light();
    setSelectedOrder(ord);
    setWorkMode('production');
    setGroupCode('');
    setOperationCode('');
    setQtyText('');
    setNote('');
  };

  const parsedQty = Number(qtyText.replace(/[^\d]/g, '')) || 0;
  const exceedsOrder = activeOrder ? parsedQty > activeOrder.targetQty : false;

  const handleSubmit = async () => {
    if (!activeOrder || submitting) return;
    if (!selectedGroup || !selectedOperation) {
      showToast('Vui lòng chọn Nhóm và Công đoạn', 'warning');
      return;
    }
    if (parsedQty <= 0) {
      showToast('Vui lòng nhập số lượng > 0', 'warning');
      return;
    }
    if (exceedsOrder) {
      haptics.error();
      showToast(
        'Vượt số lượng đơn hàng',
        'error',
        `${formatOrderPsLabel(activeOrder)} chỉ có ${activeOrder.targetQty} sản phẩm.`
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await portalApi.createProductionLogByOperation({
        orderId: activeOrder.id,
        operationType: selectedGroup.category,
        workMode,
        groupCode: selectedGroup.code,
        operationCode: selectedOperation.code,
        workDate: state.serverToday,
        quantity: parsedQty,
        note: note.trim(),
      });
      haptics.success();
      showToast('Đã nhập số lượng thành công', 'success', res.message);
      setOrderQuery('');
      setSelectedOrder(null);
      setWorkMode('production');
      setGroupCode('');
      setOperationCode('');
      setQtyText('');
      setNote('');
      onLogCreated(res.log);
    } catch (err) {
      haptics.error();
      showToast('Ghi nhận thất bại', 'error', err instanceof ApiError ? err.message : 'Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const resolvedCategoryLabel =
    activeOrder?.source === 'manual'
      ? activeOrder.orderType === 'may'
        ? ' May'
        : ' Wash'
      : workerCategory === 'may'
        ? ' May'
        : workerCategory === 'wash'
          ? ' Wash'
          : '';

  const submitInk = submitting || exceedsOrder ? colors.textMuted : colors.onNavy;

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollBody}>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
        ]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>
          Tự ghi nhận sản lượng công đoạn
        </Text>

        <Text style={[styles.label, { color: colors.textSecondary }]}>
          1. Nhập mã PS để tìm và chọn đơn
        </Text>
        <View style={[styles.searchRow, { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder }]}>
          <Search size={15} color={colors.textMuted} />
          <TextInput
            value={orderQuery}
            onChangeText={handleQueryChange}
            placeholder="Nhập mã PS (VD: 002176)..."
            placeholderTextColor={colors.textMuted}
            autoCapitalize="characters"
            autoCorrect={false}
            style={[styles.searchRowInput, { color: colors.text }]}
          />
          {orderQuery ? (
            <Pressable onPress={() => handleQueryChange('')} hitSlop={10} accessibilityLabel="Xóa tìm kiếm">
              <X size={15} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {!searchKey ? (
          <Text style={[styles.emptyHint, { color: colors.textMuted }]}>
            Gõ ít nhất 1 ký tự mã PS để tìm đơn hàng đang sản xuất.
          </Text>
        ) : searchingOrders ? (
          <View style={styles.loadingInlineRow}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={[styles.emptyHint, { color: colors.textMuted }]}>Đang tìm đơn hàng...</Text>
          </View>
        ) : searchFailed ? (
          <Text style={[styles.emptyHint, { color: colors.dangerText }]}>
            Không tải được kết quả tìm kiếm. Vui lòng thử nhập lại.
          </Text>
        ) : matchedOrders.length === 0 ? (
          <Text style={[styles.emptyHint, { color: colors.textMuted }]}>
            {`Không tìm thấy đơn đang sản xuất khớp "${trimmedQuery}".`}
          </Text>
        ) : (
          <>
            <View style={styles.orderListVertical}>
              {matchedOrders.map((ord) => {
                const active = activeOrder?.id === ord.id;
                const orderFields = [
                  { label: 'Tên khách hàng', value: ord.customerName || '' },
                  { label: 'Mã hàng', value: ord.styleCode || '' },
                  { label: 'Tên hàng', value: ord.productName || '' },
                  { label: 'ĐVT', value: ord.unitName || '' },
                  { label: 'Màu', value: ord.colorSpec || '' },
                  { label: 'PO', value: ord.po || '' },
                  { label: 'ART', value: ord.artName || '' },
                ];
                return (
                  <AnimatedPressable
                    key={ord.id}
                    onPress={() => pickOrder(ord)}
                    style={[
                      styles.orderCardVertical,
                      {
                        backgroundColor: active ? colors.navySoft : colors.surfaceElevated,
                        borderColor: active ? colors.accent : colors.surfaceBorder,
                      },
                    ]}>
                    <View style={styles.orderCardHead}>
                      <Text style={[styles.orderPillCode, { color: colors.text }]} numberOfLines={1}>
                        {formatOrderPsLabel(ord)}
                      </Text>
                      {active ? (
                        <View style={[styles.orderPickedDot, { backgroundColor: colors.accent }]}>
                          <Check size={12} color={colors.onNavy} strokeWidth={3} />
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.orderMetaList}>
                      {orderFields.map((field) => (
                        <View key={field.label} style={styles.orderMetaRow}>
                          <Text style={[styles.orderMetaLabel, { color: colors.textMuted }]}>
                            {field.label}:
                          </Text>
                          <Text style={[styles.orderMetaValue, { color: colors.textSecondary }]}>
                            {field.value}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </AnimatedPressable>
                );
              })}
            </View>
            {ordersPagination?.hasMore ? (
              <Text style={[styles.emptyHint, { color: colors.textMuted }]}>
                {`Hiển thị ${matchedOrders.length}/${ordersPagination.total} đơn khớp gần nhất — nhập thêm ký tự mã PS để lọc chính xác hơn.`}
              </Text>
            ) : null}
          </>
        )}

        {activeOrder && (
          <>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              2. Loại thực hiện
            </Text>
            <View style={styles.workModeRow}>
              {(
                [
                  { value: 'production' as const, label: 'Sản xuất' },
                  { value: 'rework' as const, label: 'Tái chế' },
                ] as const
              ).map((opt) => {
                const checked = workMode === opt.value;
                return (
                  <AnimatedPressable
                    key={opt.value}
                    onPress={() => {
                      haptics.light();
                      setWorkMode(opt.value);
                    }}
                    style={[
                      styles.workModeOption,
                      {
                        backgroundColor: checked ? colors.navySoft : colors.surfaceElevated,
                        borderColor: checked ? colors.accent : colors.surfaceBorder,
                      },
                    ]}>
                    <View
                      style={[
                        styles.checkBox,
                        {
                          backgroundColor: checked ? colors.navy : colors.surface,
                          borderColor: checked ? colors.navy : colors.surfaceBorder,
                        },
                      ]}>
                      {checked ? <Check size={14} color={colors.onNavy} strokeWidth={3} /> : null}
                    </View>
                    <Text style={[styles.workModeLabel, { color: colors.text }]}>{opt.label}</Text>
                  </AnimatedPressable>
                );
              })}
            </View>

            <Text style={[styles.label, { color: colors.textSecondary }]}>
              3. Nhóm công đoạn{resolvedCategoryLabel} ({availableGroups.length})
            </Text>
            <ComboSelect
              label={`Chọn nhóm công đoạn${resolvedCategoryLabel}`}
              placeholder="-- Chọn nhóm --"
              options={groupOptions}
              value={effectiveGroupCode}
              onChange={(v) => {
                setGroupCode(v);
                setOperationCode('');
                setQtyText('');
              }}
              searchPlaceholder="Tìm nhóm..."
            />
          </>
        )}

        {activeOrder && selectedGroup && (
          <>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              4. Công đoạn ({selectedGroup.operations.length})
            </Text>
            <ComboSelect
              label={selectedGroup.name}
              placeholder="-- Chọn công đoạn --"
              options={operationOptions}
              value={operationCode}
              onChange={setOperationCode}
            />
          </>
        )}

        {activeOrder && selectedOperation && (
          <>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              5. Số lượng làm được * (đơn {activeOrder.targetQty})
            </Text>
            <TextInput
              value={qtyText}
              onChangeText={setQtyText}
              keyboardType="number-pad"
              placeholder="VD: 50"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: exceedsOrder ? colors.danger : colors.surfaceBorder,
                  color: colors.text,
                },
              ]}
            />
            {exceedsOrder ? (
              <Text style={[styles.fieldErrorText, { color: colors.dangerText }]}>
                {`Vượt số lượng đơn hàng (${activeOrder.targetQty} sp)!`}
              </Text>
            ) : null}

            <Text style={[styles.label, { color: colors.textSecondary }]}>Ghi chú ca / lô</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="VD: Ca sáng / Lô 2..."
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.surfaceBorder,
                  color: colors.text,
                },
              ]}
            />

            <AnimatedPressable
              loading={submitting}
              disabled={exceedsOrder}
              loadingColor={submitInk}
              loadingLabel="Đang gửi..."
              loadingTextStyle={[styles.primaryBtnText, { color: submitInk }]}
              onPress={handleSubmit}
              style={[
                styles.primaryBtn,
                { backgroundColor: submitting || exceedsOrder ? colors.surfaceBorder : colors.navy },
              ]}>
              <Plus size={17} color={submitInk} />
              <Text style={[styles.primaryBtnText, { color: submitInk }]}>
                Gửi số lượng (Chờ duyệt)
              </Text>
            </AnimatedPressable>
          </>
        )}
      </View>
    </ScrollView>
  );
}

// =========================================================================
// 1B. LỊCH SỬ SẢN LƯỢNG CỦA CÔNG NHÂN
// =========================================================================
export function WorkerHistoryView({
  myLogs,
  loading,
  onReload,
  onLogDeleted,
}: {
  myLogs: ProductionLog[];
  loading: boolean;
  onReload: () => Promise<void>;
  onLogDeleted: (logId: string) => void;
}) {
  const { colors } = useAppTheme();
  const { showToast } = useAppStore();
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);

  const handleDeletePending = useCallback(
    async (log: ProductionLog) => {
      if (deletingLogId) return;
      setDeletingLogId(log.id);
      try {
        const res = await portalApi.deleteProductionLog(log.id);
        haptics.warning();
        showToast(res.message, 'info');
        onLogDeleted(log.id);
      } catch (err) {
        showToast('Không xóa được', 'error', err instanceof ApiError ? err.message : 'Lỗi.');
      } finally {
        setDeletingLogId(null);
      }
    },
    [deletingLogId, onLogDeleted, showToast]
  );

  const keyExtractor = useCallback((l: ProductionLog) => l.id, []);

  const renderWorkerLogItem = useCallback(
    ({ item: l }: { item: ProductionLog }) => {
      const meta = logStatusMeta(l.status, colors);
      const modeMeta = workModeMeta(l.workMode, colors);
      return (
        <View
          style={[
            styles.logCard,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}>
          <View style={styles.logTop}>
            <View style={styles.logLeft}>
              <Text style={[styles.logTitle, { color: colors.text }]}>
                {formatLogOrderLabel(l)} ({l.orderType.toUpperCase()}) · {l.operationName}
              </Text>
              {l.operationGroupName ? (
                <Text style={[styles.logNote, { color: colors.textMuted }]}>
                  {l.operationGroupName} · {l.operationCode}
                </Text>
              ) : null}
              <Text style={[styles.logSub, { color: colors.textSecondary }]}>
                Ngày {l.workDate} · SL: <Text style={{ fontWeight: '800' }}>{l.quantity}</Text> ×{' '}
                {fmtVnd(l.unitPrice)} ={' '}
                <Text style={{ fontWeight: '800', color: colors.accent }}>
                  {fmtVnd(l.totalAmount)}
                </Text>
              </Text>
              {l.note ? (
                <Text style={[styles.logNote, { color: colors.textMuted }]}>Ghi chú: {l.note}</Text>
              ) : null}
              {l.reviewNote ? (
                <Text style={[styles.logNote, { color: colors.dangerText }]}>
                  Phản hồi duyệt: {l.reviewNote}
                </Text>
              ) : null}
            </View>
            <View style={styles.logRight}>
              <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
                <Text style={[styles.statusBadgeText, { color: meta.text }]}>{meta.label}</Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: modeMeta.bg }]}>
                <Text style={[styles.statusBadgeText, { color: modeMeta.text }]}>{modeMeta.label}</Text>
              </View>
              {l.status === 'pending' && (
                <AnimatedPressable
                  loading={deletingLogId === l.id}
                  disabled={Boolean(deletingLogId)}
                  loadingColor={colors.dangerText}
                  onPress={() => void handleDeletePending(l)}
                  style={[styles.miniIconBtn, { backgroundColor: colors.dangerSoft }]}>
                  <Trash2 size={14} color={colors.dangerText} />
                </AnimatedPressable>
              )}
            </View>
          </View>
        </View>
      );
    },
    [colors, deletingLogId, handleDeletePending]
  );

  const historyHeaderElement = (
    <View style={styles.cardTitleRow}>
      <Text style={[styles.sectionHeading, { color: colors.text }]}>
        Lịch sử sản lượng của bạn ({myLogs.length})
      </Text>
      <AnimatedPressable onPress={() => void onReload()} style={styles.refreshMini}>
        {loading ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : (
          <RefreshCw size={15} color={colors.accent} />
        )}
      </AnimatedPressable>
    </View>
  );

  return (
    <FlatList
      data={myLogs}
      keyExtractor={keyExtractor}
      renderItem={renderWorkerLogItem}
      ListHeaderComponent={historyHeaderElement}
      ListEmptyComponent={
        loading ? (
          <View style={styles.loadingStateRow}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={[styles.emptyHint, { color: colors.textMuted }]}>Đang tải lịch sử...</Text>
          </View>
        ) : (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
            ]}>
            <Text style={[styles.emptyHint, { color: colors.textMuted }]}>
              Bạn chưa có bản ghi sản lượng nào.
            </Text>
          </View>
        )
      }
      keyboardShouldPersistTaps="handled"
      removeClippedSubviews={false}
      initialNumToRender={12}
      maxToRenderPerBatch={12}
      windowSize={7}
      contentContainerStyle={styles.scrollBody}
    />
  );
}

// =========================================================================
// 1C. THỐNG KÊ SẢN LƯỢNG THEO ĐƠN HÀNG → CÔNG ĐOẠN
// =========================================================================
const FILTER_FEEDBACK_MS = 700;

function buildProductionSummaryFromLogs(
  logs: ProductionLog[],
  opts: {
    scope: 'mine' | 'all';
    employeeCode: string;
    from: string;
    to: string;
  }
): ProductionSummaryResponse {
  type SummaryOpAcc = ProductionSummaryResponse['orders'][number]['operations'][number];
  type SummaryOrderAcc = ProductionSummaryResponse['orders'][number] & { opMap: Map<string, SummaryOpAcc> };

  const orderMap = new Map<string, SummaryOrderAcc>();
  let grandTotalQty = 0;
  let operationLineCount = 0;

  for (const l of logs) {
    if (l.status === 'rejected') continue;
    if (opts.scope === 'mine' && l.employeeCode !== opts.employeeCode) continue;
    if (opts.from && l.workDate < opts.from) continue;
    if (opts.to && l.workDate > opts.to) continue;

    const qty = Number(l.quantity ?? 0);
    const workMode: ProductionWorkMode = l.workMode === 'rework' ? 'rework' : 'production';
    grandTotalQty += qty;

    let ord = orderMap.get(l.orderId);
    if (!ord) {
      ord = {
        orderId: l.orderId,
        orderCode: l.orderCode,
        psCode: l.psCode ?? '',
        styleCode: l.styleCode ?? '',
        customerName: l.customerName ?? '',
        productName: '',
        unitName: l.unitName ?? '',
        colorSpec: l.colorSpec ?? '',
        po: l.po ?? '',
        artName: '',
        totalQty: 0,
        latestWorkDate: l.workDate,
        operations: [],
        opMap: new Map<string, SummaryOpAcc>(),
      };
      orderMap.set(l.orderId, ord);
    }

    ord.totalQty += qty;
    if (l.workDate > ord.latestWorkDate) {
      ord.latestWorkDate = l.workDate;
    }

    const opKey = `${l.orderType}|${l.operationCode}|${workMode}`;
    let op = ord.opMap.get(opKey);
    if (!op) {
      op = {
        orderType: l.orderType,
        operationCode: l.operationCode,
        operationName: l.operationName,
        operationGroupCode: l.operationGroupCode ?? '',
        operationGroupName: l.operationGroupName ?? '',
        workMode,
        quantity: 0,
        logCount: 0,
        latestWorkDate: l.workDate,
      };
      ord.opMap.set(opKey, op);
      operationLineCount += 1;
    }
    op.quantity += qty;
    op.logCount += 1;
    if (l.workDate > op.latestWorkDate) {
      op.latestWorkDate = l.workDate;
    }
  }

  const orders = [...orderMap.values()]
    .map(({ opMap, ...ord }) => ({
      ...ord,
      operations: [...opMap.values()].sort(
        (a, b) =>
          a.operationName.localeCompare(b.operationName, 'vi') ||
          a.operationCode.localeCompare(b.operationCode) ||
          a.workMode.localeCompare(b.workMode)
      ),
    }))
    .sort(
      (a, b) =>
        b.latestWorkDate.localeCompare(a.latestWorkDate) ||
        a.styleCode.localeCompare(b.styleCode, 'vi') ||
        a.psCode.localeCompare(b.psCode) ||
        a.orderCode.localeCompare(b.orderCode)
    );

  return {
    ok: true,
    scope: opts.scope,
    status: 'valid',
    from: opts.from || null,
    to: opts.to || null,
    grandTotalQty,
    orderCount: orders.length,
    operationLineCount,
    orders,
  };
}

export function WorkerProductionStatsView({
  canSeeAll,
  refreshToken,
  logs,
  logsLoaded,
  logsComplete,
  currentEmployeeCode,
  loadingLogs,
  onReloadLogs,
  scope,
  onScopeChange,
  fromDate,
  onFromDateChange,
  toDate,
  onToDateChange,
}: {
  canSeeAll: boolean;
  refreshToken: number;
  logs: ProductionLog[];
  logsLoaded: boolean;
  logsComplete: boolean;
  currentEmployeeCode: string;
  loadingLogs: boolean;
  onReloadLogs: () => Promise<void>;
  scope: 'mine' | 'all';
  onScopeChange: (next: 'mine' | 'all') => void;
  fromDate: string;
  onFromDateChange: (next: string) => void;
  toDate: string;
  onToDateChange: (next: string) => void;
}) {
  const { colors } = useAppTheme();
  const { state } = useAppStore();

  const today = state.serverToday || '';
  const [reloadTick, setReloadTick] = useState(0);

  const [remoteCache, setRemoteCache] = useState<
    Record<string, { reqKey: string; data: ProductionSummaryResponse }>
  >({});
  const [lastRemoteSummary, setLastRemoteSummary] = useState<ProductionSummaryResponse | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [isFiltering, setIsFiltering] = useState(false);
  const [frozenSummary, setFrozenSummary] = useState<ProductionSummaryResponse | null>(null);
  const reqIdRef = useRef(0);
  const filterTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const filterSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (filterTimerRef.current) {
        clearTimeout(filterTimerRef.current);
        filterTimerRef.current = null;
      }
    };
  }, []);

  const effectiveScope: 'mine' | 'all' = canSeeAll ? scope : 'mine';
  const cacheLookupKey = `${effectiveScope}|${fromDate}|${toDate}|${refreshToken}`;
  const requestKey = `${cacheLookupKey}|${reloadTick}`;

  const needsRemoteSummary = logsLoaded && !logsComplete;
  const cachedEntry = remoteCache[cacheLookupKey];
  const hasFreshCache = Boolean(cachedEntry && cachedEntry.reqKey === requestKey);

  useEffect(() => {
    if (!needsRemoteSummary || hasFreshCache) return;
    let cancelled = false;
    const reqId = ++reqIdRef.current;
    const timer = setTimeout(() => {
      if (cancelled) return;
      setBusyKey(requestKey);
      portalApi
        .getProductionSummary({
          scope: effectiveScope,
          status: 'valid',
          from: fromDate || undefined,
          to: toDate || undefined,
        })
        .then((res) => {
          if (cancelled || reqIdRef.current !== reqId) return;
          setFailedKey(null);
          setLastRemoteSummary(res);
          setRemoteCache((prev) => ({
            ...prev,
            [cacheLookupKey]: { reqKey: requestKey, data: res },
          }));
        })
        .catch(() => {
          if (cancelled || reqIdRef.current !== reqId) return;
          setFailedKey(requestKey);
        })
        .finally(() => {
          if (!cancelled && reqIdRef.current === reqId) {
            setBusyKey((cur) => (cur === requestKey ? null : cur));
          }
        });
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    cacheLookupKey,
    effectiveScope,
    fromDate,
    hasFreshCache,
    needsRemoteSummary,
    requestKey,
    toDate,
  ]);

  const localSummary = useMemo(
    () =>
      logsComplete
        ? buildProductionSummaryFromLogs(logs, {
            scope: effectiveScope,
            employeeCode: currentEmployeeCode,
            from: fromDate,
            to: toDate,
          })
        : null,
    [currentEmployeeCode, effectiveScope, fromDate, logs, logsComplete, toDate]
  );

  const summary = logsComplete
    ? localSummary
    : (cachedEntry?.data ?? lastRemoteSummary);

  const triggerFilterFeedback = useCallback(
    (waitPromise?: Promise<unknown>) => {
      const seq = ++filterSeqRef.current;
      if (filterTimerRef.current) {
        clearTimeout(filterTimerRef.current);
        filterTimerRef.current = null;
      }
      const startedAt = Date.now();
      setFrozenSummary((cur) => cur ?? summary ?? null);
      setIsFiltering(true);

      const finishAfterMinDelay = () => {
        if (filterSeqRef.current !== seq) return;
        const remaining = Math.max(0, FILTER_FEEDBACK_MS - (Date.now() - startedAt));
        if (remaining === 0) {
          setIsFiltering(false);
          setFrozenSummary(null);
          return;
        }
        filterTimerRef.current = setTimeout(() => {
          filterTimerRef.current = null;
          if (filterSeqRef.current !== seq) return;
          setIsFiltering(false);
          setFrozenSummary(null);
        }, remaining);
      };

      if (waitPromise) {
        void waitPromise.finally(finishAfterMinDelay);
      } else {
        filterTimerRef.current = setTimeout(() => {
          filterTimerRef.current = null;
          if (filterSeqRef.current !== seq) return;
          setIsFiltering(false);
          setFrozenSummary(null);
        }, FILTER_FEEDBACK_MS);
      }
    },
    [summary]
  );

  const handleFromChange = (next: string) => {
    triggerFilterFeedback();
    onFromDateChange(next);
    if (next && toDate && next > toDate) {
      onToDateChange(next);
    }
  };

  const handleToChange = (next: string) => {
    triggerFilterFeedback();
    onToDateChange(next);
    if (next && fromDate && next < fromDate) {
      onFromDateChange(next);
    }
  };

  const isLoading = !logsLoaded
    ? true
    : logsComplete
      ? loadingLogs
      : busyKey === requestKey || (!hasFreshCache && failedKey !== requestKey);
  const showFilteringUi = isLoading || isFiltering;
  const displayedSummary = isFiltering && frozenSummary ? frozenSummary : summary;
  const hasFailed = Boolean(needsRemoteSummary && failedKey === requestKey && !displayedSummary);

  return (
    <View style={styles.flexOne}>
      <ScrollView
        style={styles.flexOne}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollBody}>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
        ]}>
        <View style={styles.cardTitleRow}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            Thống kê sản lượng theo đơn
          </Text>
          <AnimatedPressable
            onPress={() => {
              haptics.light();
              if (logsComplete) {
                triggerFilterFeedback(onReloadLogs());
              } else {
                triggerFilterFeedback();
                setReloadTick((t) => t + 1);
              }
            }}
            style={styles.refreshMini}>
            {showFilteringUi ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <RefreshCw size={15} color={colors.accent} />
            )}
          </AnimatedPressable>
        </View>

        {canSeeAll ? (
          <View style={styles.chipRow}>
            {(
              [
                { value: 'mine' as const, label: 'Của tôi' },
                { value: 'all' as const, label: 'Toàn xưởng' },
              ] as const
            ).map((opt) => {
              const active = scope === opt.value;
              return (
                <AnimatedPressable
                  key={opt.value}
                  onPress={() => {
                    haptics.light();
                    if (opt.value !== scope) {
                      triggerFilterFeedback();
                      onScopeChange(opt.value);
                    }
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.navy : colors.surfaceElevated,
                      borderColor: active ? colors.navy : colors.surfaceBorder,
                    },
                  ]}>
                  <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>
                    {opt.label}
                  </Text>
                </AnimatedPressable>
              );
            })}
          </View>
        ) : null}

        <View style={styles.twoCol}>
          <DatePickerField
            label="Từ ngày"
            value={fromDate}
            onChange={handleFromChange}
            serverToday={today}
          />
          <DatePickerField
            label="Đến ngày"
            value={toDate}
            onChange={handleToChange}
            serverToday={today}
          />
        </View>

        {showFilteringUi && Boolean(displayedSummary) ? (
          <View style={styles.statsFilteringRow}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={[styles.statsFilteringText, { color: colors.textMuted }]}>
              Đang lọc dữ liệu...
            </Text>
          </View>
        ) : null}
      </View>

      {isLoading && !displayedSummary ? (
        <View style={styles.loadingStateRow}>
          <ActivityIndicator size="small" color={colors.accent} />
          <Text style={[styles.emptyHint, { color: colors.textMuted }]}>Đang tổng hợp sản lượng...</Text>
        </View>
      ) : hasFailed ? (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}>
          <Text style={[styles.emptyHint, { color: colors.dangerText }]}>
            Không tải được dữ liệu thống kê. Vui lòng thử làm mới lại.
          </Text>
        </View>
      ) : !displayedSummary || displayedSummary.orders.length === 0 ? (
        <View
          style={[
            styles.card,
            showFilteringUi ? styles.statsDimmed : null,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}>
          <Text style={[styles.emptyHint, { color: colors.textMuted }]}>
            Chưa có dữ liệu sản lượng phù hợp bộ lọc đã chọn.
          </Text>
        </View>
      ) : (
        <View style={[styles.statsListWrap, showFilteringUi ? styles.statsDimmed : null]}>
          {displayedSummary.orders.map((ord) => {
            const psDisplay = ord.psCode ? `PS ${ord.psCode}` : ord.orderCode;
            const showPsBadge = Boolean(ord.styleCode && ord.styleCode !== psDisplay);
            const subInfo = [ord.customerName, ord.colorSpec, ord.po ? `PO ${ord.po}` : '']
              .filter(Boolean)
              .join(' · ');
            const totalTargetName = ord.styleCode || psDisplay;

            return (
              <View
                key={ord.orderId}
                style={[
                  styles.statsOrderCard,
                  { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
                ]}>
                <View style={styles.statsOrderHead}>
                  <View style={styles.statsOrderTitleRow}>
                    <Text style={[styles.statsOrderTitle, { color: colors.text }]} numberOfLines={1}>
                      {ord.styleCode || psDisplay}
                    </Text>
                    {showPsBadge ? (
                      <View
                        style={[
                          styles.statsPsBadge,
                          { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder },
                        ]}>
                        <Text style={[styles.statsPsBadgeText, { color: colors.accent }]}>
                          {psDisplay}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  {subInfo ? (
                    <Text style={[styles.statsOrderSub, { color: colors.textMuted }]}>
                      {subInfo}
                    </Text>
                  ) : null}
                </View>

                <View style={[styles.statsColHeader, { borderBottomColor: colors.surfaceBorder }]}>
                  <Text style={[styles.statsColHeaderText, { color: colors.textMuted }]}>
                    Công đoạn
                  </Text>
                  <Text style={[styles.statsColHeaderText, { color: colors.textMuted }]}>
                    Số lượng
                  </Text>
                </View>

                {ord.operations.map((op) => {
                  const modeMeta = workModeMeta(op.workMode, colors);
                  return (
                    <View
                      key={`${op.orderType}-${op.operationCode}-${op.workMode}`}
                      style={[styles.statsOpRow, { borderBottomColor: colors.surfaceBorder }]}>
                      <View style={styles.statsOpLeft}>
                        <Text style={[styles.statsOpName, { color: colors.text }]}>
                          {op.operationName}
                        </Text>
                        <View style={styles.statsOpMetaRow}>
                          <View style={[styles.statsModeBadge, { backgroundColor: modeMeta.bg }]}>
                            <Text style={[styles.statsModeText, { color: modeMeta.text }]}>
                              {modeMeta.label}
                            </Text>
                          </View>
                          <Text style={[styles.statsOpSub, { color: colors.textMuted }]} numberOfLines={1}>
                            {`${op.operationGroupName || op.orderType.toUpperCase()} · ${op.operationCode}${op.logCount > 1 ? ` · ${op.logCount} phiếu` : ''}`}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.statsOpQty, { color: colors.text }]}>
                        {op.quantity.toLocaleString('vi-VN')}
                      </Text>
                    </View>
                  );
                })}

                <View style={[styles.statsOrderTotalRow, { backgroundColor: colors.navySoft }]}>
                  <Text style={[styles.statsOrderTotalLabel, { color: colors.onSoftNavy }]} numberOfLines={1}>
                    {`Tổng ${totalTargetName}`}
                  </Text>
                  <Text style={[styles.statsOrderTotalQty, { color: colors.onSoftNavy }]}>
                    {ord.totalQty.toLocaleString('vi-VN')}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      )}
      </ScrollView>

      <View
        style={[
          styles.statsStickyFooter,
          { backgroundColor: colors.background, borderTopColor: colors.surfaceBorder },
        ]}>
        <View
          style={[
            styles.statsGrandTotalCard,
            showFilteringUi && displayedSummary ? styles.statsDimmed : null,
            { backgroundColor: colors.navySoft, borderColor: colors.accent },
          ]}>
          <View style={styles.statsGrandTotalLeft}>
            <Text style={[styles.statsGrandTotalTitle, { color: colors.onSoftNavy }]}>
              TỔNG SẢN LƯỢNG TẤT CẢ
            </Text>
            <Text style={[styles.statsGrandTotalSub, { color: colors.textMuted }]}>
              {`${displayedSummary?.orderCount ?? 0} đơn hàng · ${displayedSummary?.operationLineCount ?? 0} dòng công đoạn`}
            </Text>
          </View>
          <Text style={[styles.statsGrandTotalQty, { color: colors.accent }]}>
            {(displayedSummary?.grandTotalQty ?? 0).toLocaleString('vi-VN')}
          </Text>
        </View>
      </View>
    </View>
  );
}

// =========================================================================
// 2. TỔ TRƯỞNG / QUẢN LÝ DUYỆT SẢN LƯỢNG CÔNG NHÂN
// =========================================================================
export function ApproveProductionLogsView({
  logs,
  loading,
  onReload,
  onLogUpdated,
  onLogsBatchUpdated,
}: {
  logs: ProductionLog[];
  loading: boolean;
  onReload: () => Promise<void>;
  onLogUpdated: (log: ProductionLog) => void;
  onLogsBatchUpdated: (logs: ProductionLog[]) => void;
}) {
  const { colors } = useAppTheme();
  const { showToast } = useAppStore();
  const [statusFilter, setStatusFilter] = useState<'pending' | 'all'>('pending');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const visibleLogs = useMemo(
    () => (statusFilter === 'pending' ? logs.filter((l) => l.status === 'pending') : logs),
    [logs, statusFilter]
  );

  const pendingIds = useMemo(
    () => logs.filter((l) => l.status === 'pending').map((l) => l.id),
    [logs]
  );

  const handleBatchApprove = async () => {
    if (busyKey || pendingIds.length === 0) return;
    setBusyKey('batch');
    try {
      const res = await portalApi.batchApproveProductionLogs(pendingIds);
      haptics.success();
      showToast('Duyệt hàng loạt thành công', 'success', res.message);
      onLogsBatchUpdated(res.logs);
    } catch (err) {
      haptics.error();
      showToast('Lỗi duyệt hàng loạt', 'error', err instanceof ApiError ? err.message : 'Lỗi.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleReviewOne = useCallback(
    async (logId: string, action: 'approve' | 'reject') => {
      if (busyKey) return;
      setBusyKey(`${action}:${logId}`);
      try {
        const res = await portalApi.reviewProductionLog(logId, {
          action,
          reviewNote: action === 'reject' ? 'Cần kiểm tra lại số lượng' : '',
        });
        haptics.success();
        showToast(res.message, action === 'approve' ? 'success' : 'warning');
        onLogUpdated(res.log);
      } catch (err) {
        haptics.error();
        showToast('Thao tác thất bại', 'error', err instanceof ApiError ? err.message : 'Lỗi.');
      } finally {
        setBusyKey(null);
      }
    },
    [busyKey, onLogUpdated, showToast]
  );

  const approveHeaderElement = (
    <View style={styles.listHeaderBlock}>
      <View style={styles.toolbarRow}>
        <View style={styles.chipRow}>
          <AnimatedPressable
            onPress={() => setStatusFilter('pending')}
            style={[
              styles.chip,
              {
                backgroundColor: statusFilter === 'pending' ? colors.navy : colors.surface,
                borderColor: statusFilter === 'pending' ? colors.navy : colors.surfaceBorder,
              },
            ]}>
            <Text style={[styles.chipText, { color: statusFilter === 'pending' ? colors.onNavy : colors.text }]}>
              Chờ duyệt ({pendingIds.length})
            </Text>
          </AnimatedPressable>
          <AnimatedPressable
            onPress={() => setStatusFilter('all')}
            style={[
              styles.chip,
              {
                backgroundColor: statusFilter === 'all' ? colors.navy : colors.surface,
                borderColor: statusFilter === 'all' ? colors.navy : colors.surfaceBorder,
              },
            ]}>
            <Text style={[styles.chipText, { color: statusFilter === 'all' ? colors.onNavy : colors.text }]}>
              Tất cả ({logs.length})
            </Text>
          </AnimatedPressable>
        </View>

        <AnimatedPressable onPress={() => void onReload()} style={styles.refreshMini}>
          {loading ? <ActivityIndicator size="small" color={colors.accent} /> : <RefreshCw size={16} color={colors.accent} />}
        </AnimatedPressable>
      </View>

      {pendingIds.length > 0 && (
        <AnimatedPressable
          loading={busyKey === 'batch'}
          disabled={busyKey !== null}
          loadingColor="#FFFFFF"
          loadingLabel="Đang duyệt..."
          loadingTextStyle={styles.primaryBtnText}
          onPress={handleBatchApprove}
          style={[styles.primaryBtn, { backgroundColor: colors.success }]}>
          <ClipboardCheck size={17} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>
            Duyệt nhanh toàn bộ {pendingIds.length} phiếu đang chờ
          </Text>
        </AnimatedPressable>
      )}
    </View>
  );

  const keyExtractor = useCallback((l: ProductionLog) => l.id, []);

  const renderApproveItem = useCallback(
    ({ item: l }: { item: ProductionLog }) => {
      const meta = logStatusMeta(l.status, colors);
      const modeMeta = workModeMeta(l.workMode, colors);
      return (
        <View
          style={[
            styles.logCard,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}>
          <View style={styles.logTop}>
            <View style={styles.logLeft}>
              <Text style={[styles.logTitle, { color: colors.text }]}>
                {l.employeeCode} · {l.employeeName}
              </Text>
              <Text style={[styles.logSub, { color: colors.textSecondary }]}>
                {formatLogOrderLabel(l)} ({l.orderType.toUpperCase()}) · {l.operationName}
              </Text>
              <Text style={[styles.logSub, { color: colors.textSecondary }]}>
                Ngày {l.workDate} · SL: <Text style={{ fontWeight: '800' }}>{l.quantity}</Text> ×{' '}
                {fmtVnd(l.unitPrice)} = <Text style={{ fontWeight: '800', color: colors.accent }}>{fmtVnd(l.totalAmount)}</Text>
              </Text>
            </View>
            <View style={styles.logRight}>
              <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
                <Text style={[styles.statusBadgeText, { color: meta.text }]}>{meta.label}</Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: modeMeta.bg }]}>
                <Text style={[styles.statusBadgeText, { color: modeMeta.text }]}>{modeMeta.label}</Text>
              </View>
            </View>
          </View>

          {l.status === 'pending' && (
            <View style={styles.reviewActionRow}>
              <AnimatedPressable
                loading={busyKey === `reject:${l.id}`}
                disabled={busyKey !== null}
                loadingColor={colors.dangerText}
                loadingLabel="Đang xử lý..."
                loadingTextStyle={[styles.reviewBtnText, { color: colors.onSoftDanger }]}
                onPress={() => void handleReviewOne(l.id, 'reject')}
                style={[styles.reviewBtn, { backgroundColor: colors.dangerSoft }]}>
                <XCircle size={15} color={colors.dangerText} />
                <Text style={[styles.reviewBtnText, { color: colors.onSoftDanger }]}>Từ chối</Text>
              </AnimatedPressable>
              <AnimatedPressable
                loading={busyKey === `approve:${l.id}`}
                disabled={busyKey !== null}
                loadingColor={colors.successText}
                loadingLabel="Đang duyệt..."
                loadingTextStyle={[styles.reviewBtnText, { color: colors.onSoftSuccess }]}
                onPress={() => void handleReviewOne(l.id, 'approve')}
                style={[styles.reviewBtn, { backgroundColor: colors.successSoft }]}>
                <CheckCircle2 size={15} color={colors.successText} />
                <Text style={[styles.reviewBtnText, { color: colors.onSoftSuccess }]}>Duyệt phiếu</Text>
              </AnimatedPressable>
            </View>
          )}
        </View>
      );
    },
    [busyKey, colors, handleReviewOne]
  );

  return (
    <FlatList
      data={visibleLogs}
      keyExtractor={keyExtractor}
      renderItem={renderApproveItem}
      ListHeaderComponent={approveHeaderElement}
      ListEmptyComponent={
        loading ? (
          <View style={styles.loadingStateRow}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={[styles.emptyHint, { color: colors.textMuted }]}>Đang tải phiếu sản lượng...</Text>
          </View>
        ) : (
          <Text style={[styles.emptyHint, { color: colors.textMuted }]}>
            Không có phiếu sản lượng nào cần duyệt.
          </Text>
        )
      }
      initialNumToRender={12}
      maxToRenderPerBatch={12}
      windowSize={7}
      removeClippedSubviews={Platform.OS === 'android'}
      contentContainerStyle={styles.scrollBody}
    />
  );
}

// =========================================================================
// 3. DANH SÁCH ĐƠN HÀNG ĐỒNG BỘ TỪ API NGOÀI (DÙNG CHUNG MAY / WASH)
// =========================================================================
export function ProductionOrdersManageView({
  orders: seedOrders,
  ordersPagination,
  syncStatus,
  loading,
  onReload,
  onSyncStatusChange,
}: {
  orders: ProductionOrder[];
  ordersPagination: OrdersPaginationMeta | null;
  syncStatus: ExternalOrderSyncStatus | null;
  loading: boolean;
  onReload: () => Promise<void>;
  onSyncStatusChange: (sync: ExternalOrderSyncStatus | null) => void;
}) {
  const { colors } = useAppTheme();
  const [filterStatus, setFilterStatus] = useState<'all' | ProductionOrderStatus>('all');
  const [orderQuery, setOrderQuery] = useState('');
  const [qrOrder, setQrOrder] = useState<ProductionOrder | null>(null);

  const {
    orders: visible,
    total: totalOrders,
    hasMore,
    loadingList,
    loadingMore,
    loadMore,
    refresh,
  } = useServerPaginatedOrders({
    seedOrders,
    seedPagination: ordersPagination,
    status: filterStatus === 'all' ? undefined : filterStatus,
    query: orderQuery,
    debounceMs: 300,
    onSyncStatus: onSyncStatusChange,
  });

  const handleSyncPress = useCallback(async () => {
    if (!orderQuery.trim() && filterStatus === 'all') {
      await onReload();
    } else {
      await refresh();
    }
  }, [filterStatus, onReload, orderQuery, refresh]);

  const isStale = Boolean(syncStatus?.stale);
  const fetchedAt = syncStatus?.fetchedAt;
  const syncTimeLabel = useMemo(() => {
    if (!fetchedAt) return null;
    try {
      return new Date(fetchedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return null;
    }
  }, [fetchedAt]);

  const totalBadgeCount = filterStatus === 'all' && !orderQuery.trim() ? totalOrders : (ordersPagination?.total ?? visible.length);
  const isFetchingAny = loading || loadingList;

  const ordersHeaderElement = (
    <View style={styles.listHeaderBlock}>
      <View
        style={[
          styles.syncBanner,
          {
            backgroundColor: isStale ? colors.warningSoft : colors.navySoft,
            borderColor: isStale ? colors.warning : colors.accent,
          },
        ]}>
        <View style={styles.syncBannerText}>
          <Text style={[styles.syncBannerTitle, { color: isStale ? colors.onSoftWarning : colors.onSoftNavy }]}>
            {isStale
              ? 'Đang dùng dữ liệu đơn hàng đã lưu (API tạm gián đoạn)'
              : 'Đơn hàng đồng bộ tự động từ API · Dùng chung May & Wash'}
          </Text>
          <Text style={[styles.syncBannerSub, { color: isStale ? colors.onSoftWarning : colors.onSoftNavy }]}>
            {isStale && syncStatus?.error
              ? syncStatus.error
              : `Đang hiện ${visible.length}/${totalOrders} đơn${syncTimeLabel ? ` · Cập nhật lúc ${syncTimeLabel}` : ''}`}
          </Text>
        </View>
        <AnimatedPressable
          loading={isFetchingAny}
          loadingColor={colors.onNavy}
          onPress={() => void handleSyncPress()}
          style={[styles.syncBtn, { backgroundColor: colors.navy }]}>
          <RefreshCw size={14} color={colors.onNavy} />
          <Text style={[styles.syncBtnText, { color: colors.onNavy }]}>Đồng bộ</Text>
        </AnimatedPressable>
      </View>

      <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
        <Search size={16} color={colors.textMuted} />
        <TextInput
          value={orderQuery}
          onChangeText={setOrderQuery}
          placeholder="Tìm mã PS (VD: 002176), PO, khách hàng, mã hàng..."
          placeholderTextColor={colors.textMuted}
          style={[styles.searchInput, { color: colors.text }]}
        />
        {orderQuery ? (
          <Pressable onPress={() => setOrderQuery('')} hitSlop={10} accessibilityLabel="Xóa tìm kiếm">
            <X size={15} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.chipRow}>
        {[
          { k: 'all' as const, l: `Tất cả (${totalBadgeCount})` },
          { k: 'in_progress' as const, l: 'Đang SX' },
          { k: 'draft' as const, l: 'Nháp' },
          { k: 'completed' as const, l: 'Hoàn thành' },
        ].map((x) => {
          const active = filterStatus === x.k;
          return (
            <AnimatedPressable
              key={x.k}
              onPress={() => setFilterStatus(x.k)}
              style={[
                styles.chip,
                { backgroundColor: active ? colors.navy : colors.surface, borderColor: active ? colors.navy : colors.surfaceBorder },
              ]}>
              <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>{x.l}</Text>
            </AnimatedPressable>
          );
        })}
      </View>
    </View>
  );

  const keyExtractor = useCallback((ord: ProductionOrder) => ord.id, []);

  const renderOrderItem = useCallback(
    ({ item: ord }: { item: ProductionOrder }) => {
      const meta = orderStatusMeta(ord.status, colors);
      const isExternal = ord.source !== 'manual';
      const poText = typeof ord.po === 'string' && ord.po ? ord.po : typeof ord.external?.po === 'string' && ord.external.po ? ord.external.po : ord.note;
      return (
        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
          <View style={styles.orderHead}>
            <View style={styles.orderHeadLeft}>
              <View style={styles.orderPillTop}>
                <View
                  style={[
                    styles.typeTag,
                    { backgroundColor: isExternal ? '#4F46E5' : ord.orderType === 'may' ? colors.navy : '#0D9488' },
                  ]}>
                  <Text
                    style={[
                      styles.typeTagText,
                      !isExternal && ord.orderType === 'may' ? { color: colors.onNavy } : null,
                    ]}>
                    {isExternal ? 'MAY·WASH' : ord.orderType === 'may' ? 'MAY' : 'WASH'}
                  </Text>
                </View>
                <Text style={[styles.cardTitle, { color: colors.text }]}>{formatOrderPsLabel(ord)}</Text>
                <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
                  <Text style={[styles.statusBadgeText, { color: meta.text }]}>{meta.label}</Text>
                </View>
              </View>
              <Text style={[styles.logSub, { color: colors.textSecondary }]}>
                Khách: {ord.customerName || '—'} · Mã hàng: {ord.styleCode || '—'} · SL đơn:{' '}
                <Text style={{ fontWeight: '800' }}>{ord.targetQty}</Text>
              </Text>
              <Text style={[styles.logNote, { color: colors.textMuted }]}>
                {[
                  isExternal ? `Số phiếu: ${ord.orderCode}` : '',
                  ord.colorSpec ? `Màu: ${ord.colorSpec}` : '',
                  poText ? (poText.startsWith('PO') ? poText : `PO ${poText}`) : '',
                  ord.dueDate ? `Giao: ${ord.dueDate}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            <View style={styles.empActions}>
              <AnimatedPressable
                onPress={() => setQrOrder(ord)}
                style={[styles.miniIconBtn, { backgroundColor: colors.surfaceElevated }]}>
                <QrCode size={15} color={colors.accent} />
              </AnimatedPressable>
            </View>
          </View>

          {ord.operations.length > 0 && (
            <>
              <View style={[styles.progressTrack, { backgroundColor: colors.surfaceBorder }]}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${ord.progressPct}%`, backgroundColor: colors.accent },
                  ]}
                />
              </View>
              <Text style={[styles.logNote, { color: colors.textMuted }]}>
                Tiến độ duyệt: {ord.progressPct}% · Tổng giá trị đã duyệt: {fmtVnd(ord.totalApprovedAmount)}
              </Text>
            </>
          )}
        </View>
      );
    },
    [colors]
  );

  return (
    <View style={styles.flexOne}>
      <FlatList
        data={visible}
        keyExtractor={keyExtractor}
        renderItem={renderOrderItem}
        ListHeaderComponent={ordersHeaderElement}
        ListEmptyComponent={
          isFetchingAny ? (
            <View style={styles.loadingStateRow}>
              <ActivityIndicator size="small" color={colors.accent} />
              <Text style={[styles.emptyHint, { color: colors.textMuted }]}>Đang đồng bộ danh sách đơn hàng...</Text>
            </View>
          ) : (
            <Text style={[styles.emptyHint, { color: colors.textMuted }]}>
              Không có đơn hàng phù hợp.
            </Text>
          )
        }
        ListFooterComponent={
          visible.length > 0 ? (
            hasMore ? (
              <AnimatedPressable
                loading={loadingMore}
                loadingColor={colors.accent}
                loadingLabel="Đang tải thêm..."
                loadingTextStyle={[styles.loadMoreBtnText, { color: colors.accent }]}
                onPress={() => void loadMore()}
                style={[
                  styles.loadMoreBtn,
                  { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
                ]}>
                <Text style={[styles.loadMoreBtnText, { color: colors.accent }]}>
                  Tải thêm đơn hàng (đang xem {visible.length}/{totalOrders})
                </Text>
              </AnimatedPressable>
            ) : (
              <Text style={[styles.footerDoneText, { color: colors.textMuted }]}>
                Đã hiển thị toàn bộ {totalOrders} đơn hàng
              </Text>
            )
          ) : undefined
        }
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={0.35}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        contentContainerStyle={styles.scrollBody}
      />

      <Modal visible={Boolean(qrOrder)} transparent animationType="fade" onRequestClose={() => setQrOrder(null)}>
        <Pressable style={styles.qrBackdrop} onPress={() => setQrOrder(null)}>
          <View style={[styles.qrCard, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Mã QR Đơn {qrOrder ? formatOrderPsLabel(qrOrder) : ''}
            </Text>
            <QrBadge value={`ST_PROD|${qrOrder?.orderCode ?? ''}`} size={180} />
            <Text style={[styles.logSub, { color: colors.textSecondary, textAlign: 'center' }]}>
              {[qrOrder?.orderCode, qrOrder?.styleCode, qrOrder?.customerName, qrOrder ? `SL ${qrOrder.targetQty}` : '']
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

// =========================================================================
// 4. BỘ DANH MỤC CÔNG ĐOẠN SẢN XUẤT (MAY / WASH)
// =========================================================================
export function OperationsCatalogView({
  operations,
  loading,
  onOperationSaved,
  onOperationDeleted,
  onReloadOperations,
}: {
  operations: ProductionOperation[];
  loading: boolean;
  onOperationSaved: (op: ProductionOperation) => void;
  onOperationDeleted: (opId: string) => void;
  onReloadOperations: () => Promise<void>;
}) {
  const { colors } = useAppTheme();
  const { showToast } = useAppStore();
  const insets = useSafeAreaInsets();
  const [catFilter, setCatFilter] = useState<'all' | ProductionCategory>('all');
  const [q, setQ] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOp, setEditingOp] = useState<ProductionOperation | null>(null);

  const [stt, setStt] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProductionCategory>('may');
  const [unitPrice, setUnitPrice] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [excelBusy, setExcelBusy] = useState<'template' | 'export' | 'import' | null>(null);

  const openModal = useCallback(
    (op: ProductionOperation | null) => {
      setEditingOp(op);
      setStt(op ? String(op.stt) : '');
      setCode(op?.code ?? '');
      setName(op?.name ?? '');
      setCategory(op?.category ?? (catFilter === 'wash' ? 'wash' : 'may'));
      setUnitPrice(op ? String(op.unitPrice) : '');
      setNote(op?.note ?? '');
      setModalOpen(true);
    },
    [catFilter]
  );

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return operations.filter((op) => {
      if (catFilter !== 'all' && op.category !== catFilter) return false;
      if (!kw) return true;
      return op.code.toLowerCase().includes(kw) || op.name.toLowerCase().includes(kw);
    });
  }, [operations, catFilter, q]);

  const handleSave = async () => {
    if (submitting) return;
    if (!code.trim() || !name.trim()) {
      showToast('Nhập Mã và Tên công đoạn', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        stt: Number(stt) || operations.length + 1,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        category,
        unitPrice: Number(unitPrice) || 0,
        note: note.trim(),
      };
      const res = editingOp
        ? await portalApi.updateProductionOperation(editingOp.id, payload)
        : await portalApi.createProductionOperation(payload);
      haptics.success();
      showToast(res.message, 'success');
      setModalOpen(false);
      onOperationSaved(res.operation);
    } catch (err) {
      haptics.error();
      showToast('Lưu thất bại', 'error', err instanceof ApiError ? err.message : 'Lỗi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = useCallback(
    async (op: ProductionOperation) => {
      if (deletingId) return;
      const run = async () => {
        setDeletingId(op.id);
        try {
          const res = await portalApi.deleteProductionOperation(op.id);
          haptics.warning();
          showToast(res.message, 'info');
          onOperationDeleted(op.id);
        } catch (err) {
          showToast('Xóa thất bại', 'error', err instanceof ApiError ? err.message : 'Lỗi.');
        } finally {
          setDeletingId(null);
        }
      };
      if (Platform.OS === 'web') {
        void run();
        return;
      }
      Alert.alert('Xóa công đoạn', `Xóa ${op.code} — ${op.name}?`, [
        { text: 'Hủy', style: 'cancel' },
        { text: 'Xóa', style: 'destructive', onPress: () => void run() },
      ]);
    },
    [deletingId, onOperationDeleted, showToast]
  );

  const handleExportTemplate = async (template: boolean) => {
    if (excelBusy) return;
    setExcelBusy(template ? 'template' : 'export');
    try {
      const res = await portalApi.exportProductionOperationsXlsx({
        template,
        category: catFilter === 'all' ? undefined : catFilter,
      });
      const filename = await saveAndShareBinaryFile(
        res,
        template ? 'File mẫu công đoạn May/Wash' : 'Danh mục công đoạn sản xuất'
      );
      haptics.success();
      showToast('Đã xuất Excel công đoạn', 'success', filename);
    } catch (err) {
      showToast('Xuất Excel thất bại', 'error', err instanceof ApiError ? err.message : 'Lỗi.');
    } finally {
      setExcelBusy(null);
    }
  };

  const handleImportExcel = async () => {
    if (excelBusy) return;
    setExcelBusy('import');
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: [
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'text/csv',
          '*/*',
        ],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets[0]) return;
      const fd = await buildExcelUploadFormData(picked.assets[0]);
      const res = await portalApi.importProductionOperationsExcel(fd, {
        dryRun: false,
        defaultCategory: catFilter === 'wash' ? 'wash' : 'may',
      });
      haptics.success();
      showToast(res.message, res.errorCount > 0 ? 'warning' : 'success');
      await onReloadOperations();
    } catch (err) {
      showToast('Nhập Excel thất bại', 'error', err instanceof ApiError ? err.message : 'Lỗi.');
    } finally {
      setExcelBusy(null);
    }
  };

  const catalogHeaderElement = (
    <View style={styles.listHeaderBlock}>
      <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
        <Search size={16} color={colors.textMuted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Tìm mã hoặc tên công đoạn..."
          placeholderTextColor={colors.textMuted}
          style={[styles.searchInput, { color: colors.text }]}
        />
      </View>

      <View style={styles.toolbarRow}>
        <View style={styles.chipRow}>
          {[
            { k: 'all' as const, l: `Tất cả (${operations.length})` },
            { k: 'may' as const, l: 'May' },
            { k: 'wash' as const, l: 'Wash' },
          ].map((x) => {
            const active = catFilter === x.k;
            return (
              <AnimatedPressable
                key={x.k}
                onPress={() => setCatFilter(x.k)}
                style={[
                  styles.chip,
                  { backgroundColor: active ? colors.navy : colors.surface, borderColor: active ? colors.navy : colors.surfaceBorder },
                ]}>
                <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>{x.l}</Text>
              </AnimatedPressable>
            );
          })}
        </View>

        <AnimatedPressable onPress={() => openModal(null)} style={[styles.addBtn, { backgroundColor: colors.navy }]}>
          <Plus size={16} color={colors.onNavy} />
          <Text style={[styles.addBtnText, { color: colors.onNavy }]}>Thêm CĐ</Text>
        </AnimatedPressable>
      </View>

      <View style={styles.excelMiniRow}>
        <AnimatedPressable
          loading={excelBusy === 'template'}
          disabled={excelBusy !== null}
          loadingColor={colors.accent}
          loadingLabel="Đang tải..."
          loadingTextStyle={[styles.excelMiniText, { color: colors.text }]}
          onPress={() => void handleExportTemplate(true)}
          style={[styles.excelMiniBtn, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
          <FileSpreadsheet size={14} color={colors.accent} />
          <Text style={[styles.excelMiniText, { color: colors.text }]}>File mẫu</Text>
        </AnimatedPressable>
        <AnimatedPressable
          loading={excelBusy === 'export'}
          disabled={excelBusy !== null}
          loadingColor={colors.accent}
          loadingLabel="Đang xuất..."
          loadingTextStyle={[styles.excelMiniText, { color: colors.text }]}
          onPress={() => void handleExportTemplate(false)}
          style={[styles.excelMiniBtn, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
          <Download size={14} color={colors.accent} />
          <Text style={[styles.excelMiniText, { color: colors.text }]}>Xuất Excel</Text>
        </AnimatedPressable>
        <AnimatedPressable
          loading={excelBusy === 'import'}
          disabled={excelBusy !== null}
          loadingColor={colors.accent}
          loadingLabel="Đang nhập..."
          loadingTextStyle={[styles.excelMiniText, { color: colors.onSoftNavy }]}
          onPress={() => void handleImportExcel()}
          style={[styles.excelMiniBtn, { backgroundColor: colors.navySoft, borderColor: colors.accent }]}>
          <Upload size={14} color={colors.accent} />
          <Text style={[styles.excelMiniText, { color: colors.onSoftNavy }]}>Nhập Excel</Text>
        </AnimatedPressable>
      </View>
    </View>
  );

  const keyExtractor = useCallback((op: ProductionOperation) => op.id, []);

  const renderOperationItem = useCallback(
    ({ item: op }: { item: ProductionOperation }) => (
      <View
        style={[styles.logCard, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
        <View style={styles.logTop}>
          <View style={styles.logLeft}>
            <View style={styles.orderPillTop}>
              <View style={[styles.typeTag, { backgroundColor: op.category === 'may' ? colors.navy : '#0D9488' }]}>
                <Text
                  style={[
                    styles.typeTagText,
                    op.category === 'may' ? { color: colors.onNavy } : null,
                  ]}>
                  {op.category === 'may' ? 'MAY' : 'WASH'}
                </Text>
              </View>
              <Text style={[styles.logTitle, { color: colors.text }]}>
                STT {op.stt} · {op.code} — {op.name}
              </Text>
            </View>
            <Text style={[styles.logSub, { color: colors.accent, fontWeight: '800' }]}>
              Đơn giá: {fmtVnd(op.unitPrice)}
            </Text>
            {op.note ? <Text style={[styles.logNote, { color: colors.textMuted }]}>Ghi chú: {op.note}</Text> : null}
          </View>
          <View style={styles.empActions}>
            <AnimatedPressable onPress={() => openModal(op)} style={[styles.miniIconBtn, { backgroundColor: colors.surfaceElevated }]}>
              <Pencil size={14} color={colors.accent} />
            </AnimatedPressable>
            <AnimatedPressable
              loading={deletingId === op.id}
              disabled={Boolean(deletingId)}
              loadingColor={colors.dangerText}
              onPress={() => void handleDelete(op)}
              style={[styles.miniIconBtn, { backgroundColor: colors.dangerSoft }]}>
              <Trash2 size={14} color={colors.dangerText} />
            </AnimatedPressable>
          </View>
        </View>
      </View>
    ),
    [colors, deletingId, handleDelete, openModal]
  );

  return (
    <View style={styles.flexOne}>
      <FlatList
        data={filtered}
        keyExtractor={keyExtractor}
        renderItem={renderOperationItem}
        ListHeaderComponent={catalogHeaderElement}
        ListEmptyComponent={
          loading ? (
            <View style={styles.loadingStateRow}>
              <ActivityIndicator size="small" color={colors.accent} />
              <Text style={[styles.emptyHint, { color: colors.textMuted }]}>Đang tải danh mục công đoạn...</Text>
            </View>
          ) : (
            <Text style={[styles.emptyHint, { color: colors.textMuted }]}>
              Chưa có công đoạn phù hợp.
            </Text>
          )
        }
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews={false}
        initialNumToRender={14}
        maxToRenderPerBatch={14}
        windowSize={7}
        contentContainerStyle={styles.scrollBody}
      />

      <Modal visible={modalOpen} animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.modalScreen, { backgroundColor: colors.background }]}>
          <View
            style={[
              styles.modalHeader,
              { paddingTop: insets.top + 10, backgroundColor: colors.surface, borderBottomColor: colors.surfaceBorder },
            ]}>
            <View style={styles.modalBrand}>
              <BrandLogo size={26} />
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {editingOp ? `Sửa Công đoạn ${editingOp.code}` : 'Thêm Công đoạn Sản xuất'}
              </Text>
            </View>
            <Pressable onPress={() => setModalOpen(false)} hitSlop={10}>
              <X size={20} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            <Text style={[styles.label, { color: colors.text }]}>Nhóm công đoạn *</Text>
            <View style={styles.chipRow}>
              {(['may', 'wash'] as const).map((t) => {
                const active = category === t;
                return (
                  <AnimatedPressable
                    key={t}
                    onPress={() => setCategory(t)}
                    style={[
                      styles.chip,
                      { backgroundColor: active ? colors.navy : colors.surface, borderColor: active ? colors.navy : colors.surfaceBorder },
                    ]}>
                    {t === 'may' ? (
                      <Scissors size={14} color={active ? colors.onNavy : colors.text} />
                    ) : (
                      <Sparkles size={14} color={active ? colors.onNavy : colors.text} />
                    )}
                    <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>
                      {t === 'may' ? 'May' : 'Wash'}
                    </Text>
                  </AnimatedPressable>
                );
              })}
            </View>

            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Text style={[styles.label, { color: colors.text }]}>STT</Text>
                <TextInput
                  value={stt}
                  onChangeText={setStt}
                  keyboardType="number-pad"
                  placeholder={editingOp ? '' : String(operations.length + 1)}
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text }]}
                />
              </View>
              <View style={styles.col}>
                <Text style={[styles.label, { color: colors.text }]}>Mã công đoạn *</Text>
                <TextInput
                  value={code}
                  onChangeText={setCode}
                  autoCapitalize="characters"
                  placeholder="VD: MAY-05"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text }]}
                />
              </View>
            </View>

            <Text style={[styles.label, { color: colors.text }]}>Tên công đoạn *</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="VD: Đánh bọ miệng túi trước..."
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text }]}
            />

            <Text style={[styles.label, { color: colors.text }]}>Đơn giá (VNĐ) *</Text>
            <TextInput
              value={unitPrice}
              onChangeText={setUnitPrice}
              keyboardType="numeric"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text }]}
            />

            <Text style={[styles.label, { color: colors.text }]}>Ghi chú</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Yêu cầu kỹ thuật hoặc ghi chú..."
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text }]}
            />
          </ScrollView>

          <View
            style={[
              styles.modalFooter,
              { paddingBottom: Math.max(14, insets.bottom), backgroundColor: colors.surface, borderTopColor: colors.surfaceBorder },
            ]}>
            <AnimatedPressable
              disabled={submitting}
              onPress={() => setModalOpen(false)}
              style={[styles.footerBtn, { backgroundColor: colors.danger }]}>
              <Text style={styles.primaryBtnText}>Hủy</Text>
            </AnimatedPressable>
            <AnimatedPressable
              loading={submitting}
              loadingColor={colors.onNavy}
              loadingLabel="Đang lưu..."
              loadingTextStyle={[styles.primaryBtnText, { color: colors.onNavy }]}
              onPress={handleSave}
              style={[styles.footerBtn, { backgroundColor: colors.navy }]}>
              <Text style={[styles.primaryBtnText, { color: colors.onNavy }]}>Lưu công đoạn</Text>
            </AnimatedPressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  searchRowInput: { flex: 1, paddingVertical: 10, fontSize: 14, fontWeight: '600' },
  scrollBody: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 32, gap: 12 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  refreshMini: { padding: 6 },
  label: { fontSize: 12.5, fontWeight: '700', marginTop: 2 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  chipText: { fontSize: 12.5, fontWeight: '700' },
  orderListVertical: { gap: 8 },
  orderCardVertical: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 6 },
  orderCardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  orderPickedDot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  orderMetaList: { gap: 3 },
  orderMetaRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  orderMetaLabel: { fontSize: 12, fontWeight: '600', width: 105 },
  orderMetaValue: { flex: 1, fontSize: 12, fontWeight: '700' },
  workModeRow: { flexDirection: 'row', gap: 10 },
  workModeOption: {
    flex: 1,
    minHeight: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  workModeLabel: { fontSize: 13.5, fontWeight: '700' },
  orderPillTop: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  typeTag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  typeTagText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900' },
  orderPillCode: { fontSize: 13.5, fontWeight: '800' },
  opListWrap: { gap: 6 },
  opPickRow: { borderRadius: 11, borderWidth: 1, padding: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  opPickLeft: { flex: 1, gap: 2 },
  opPickName: { fontSize: 13, fontWeight: '700' },
  opPickMeta: { fontSize: 11.5, fontWeight: '500' },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 4 },
  input: { minHeight: 42, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, fontSize: 14, fontWeight: '600' },
  fieldErrorText: { fontSize: 12, fontWeight: '700', marginTop: -4 },
  primaryBtn: { minHeight: 46, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  sectionHeading: { fontSize: 14, fontWeight: '800', marginTop: 4 },
  logCard: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 8 },
  logTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  logLeft: { flex: 1, gap: 3 },
  logRight: { alignItems: 'flex-end', gap: 6 },
  logTitle: { fontSize: 13.5, fontWeight: '800' },
  logSub: { fontSize: 12, fontWeight: '600' },
  logNote: { fontSize: 11.5, fontWeight: '500' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusBadgeText: { fontSize: 11, fontWeight: '800' },
  miniIconBtn: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  emptyHint: { fontSize: 12.5, fontWeight: '600', paddingVertical: 8 },
  toolbarRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  reviewActionRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  reviewBtn: { flex: 1, minHeight: 38, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  reviewBtnText: { fontSize: 12.5, fontWeight: '800' },
  addBtn: { minHeight: 38, paddingHorizontal: 12, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 5 },
  addBtnText: { fontSize: 12.5, fontWeight: '800' },
  orderHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  orderHeadLeft: { flex: 1, gap: 4 },
  empActions: { flexDirection: 'row', gap: 6 },
  progressTrack: { height: 7, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  opSummaryLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, gap: 8 },
  opSummaryName: { flex: 1, fontSize: 12, fontWeight: '600' },
  opSummaryQty: { fontSize: 11.5, fontWeight: '800' },
  syncBanner: { borderRadius: 14, borderWidth: 1, padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  syncBannerText: { flex: 1, gap: 2 },
  syncBannerTitle: { fontSize: 12.5, fontWeight: '800' },
  syncBannerSub: { fontSize: 11.5, fontWeight: '600' },
  syncBtn: { minHeight: 34, paddingHorizontal: 10, borderRadius: 9, flexDirection: 'row', alignItems: 'center', gap: 5 },
  syncBtnText: { fontSize: 12, fontWeight: '800' },
  qrBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  qrCard: { borderRadius: 18, borderWidth: 1, padding: 20, alignItems: 'center', gap: 14, width: '100%', maxWidth: 320 },
  searchBox: { minHeight: 42, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, fontSize: 13.5, fontWeight: '600' },
  excelMiniRow: { flexDirection: 'row', gap: 8 },
  excelMiniBtn: { flex: 1, minHeight: 38, borderRadius: 10, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  excelMiniText: { fontSize: 12, fontWeight: '700' },
  pickerList: { borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  checkBox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  modalScreen: { flex: 1 },
  modalHeader: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalBrand: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  modalTitle: { fontSize: 15.5, fontWeight: '800', flex: 1 },
  modalBody: { padding: 16, gap: 10 },
  modalFooter: { padding: 14, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 10 },
  footerBtn: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  flexOne: { flex: 1 },
  listHeaderBlock: { gap: 12 },
  loadingStateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 18 },
  loadingInlineRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  loadMoreBtn: { minHeight: 42, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  loadMoreBtnText: { fontSize: 13, fontWeight: '800' },
  footerDoneText: { fontSize: 12, fontWeight: '600', textAlign: 'center', paddingVertical: 8 },
  statsOrderCard: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  statsOrderHead: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 8, gap: 4 },
  statsOrderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statsOrderTitle: { flex: 1, fontSize: 14.5, fontWeight: '800' },
  statsPsBadge: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statsPsBadgeText: { fontSize: 11.5, fontWeight: '800' },
  statsOrderSub: { fontSize: 11.5, fontWeight: '600' },
  statsColHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  statsColHeaderText: { fontSize: 11.5, fontWeight: '700' },
  statsOpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  statsOpLeft: { flex: 1, gap: 4 },
  statsOpName: { fontSize: 13, fontWeight: '700' },
  statsOpMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statsModeBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  statsModeText: { fontSize: 10.5, fontWeight: '800' },
  statsOpSub: { flex: 1, fontSize: 11, fontWeight: '500' },
  statsOpQty: { fontSize: 13.5, fontWeight: '800' },
  statsOrderTotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  statsOrderTotalLabel: { flex: 1, fontSize: 13, fontWeight: '800' },
  statsOrderTotalQty: { fontSize: 14, fontWeight: '900' },
  statsGrandTotalCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  statsGrandTotalLeft: { flex: 1, gap: 2 },
  statsGrandTotalTitle: { fontSize: 13.5, fontWeight: '900' },
  statsGrandTotalSub: { fontSize: 11.5, fontWeight: '600' },
  statsGrandTotalQty: { fontSize: 16, fontWeight: '900' },
  statsStickyFooter: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  statsFilteringRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 2,
  },
  statsFilteringText: { fontSize: 12, fontWeight: '600' },
  statsListWrap: { gap: 12 },
  statsDimmed: { opacity: 0.45 },
});

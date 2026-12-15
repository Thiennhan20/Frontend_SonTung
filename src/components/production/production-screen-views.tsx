import {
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
import React, { useCallback, useMemo, useState } from 'react';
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
import { QrBadge } from '@/components/qr-badge';
import { ApiError } from '@/core/api/client';
import { portalApi } from '@/core/api/endpoints';
import { getOperationGroups } from '@/core/data/operation-groups';
import { useAppStore } from '@/core/stores/app-store';
import {
  ExternalOrderSyncStatus,
  ProductionCategory,
  ProductionLog,
  ProductionOperation,
  ProductionOrder,
  ProductionOrderStatus,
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



function inferDefaultCategory(emp: { team?: string; department?: string } | null): ProductionCategory {
  const raw = `${emp?.team ?? ''} ${emp?.department ?? ''}`.toLowerCase();
  if (raw.includes('wash') || raw.includes('3d')) return 'wash';
  return 'may';
}

function orderMatchesQuery(o: ProductionOrder, q: string): boolean {
  if (!q) return true;
  const extPo = typeof o.external?.po === 'string' ? o.external.po : '';
  const extSku = typeof o.external?.sku === 'string' ? o.external.sku : '';
  return [o.orderCode, o.styleCode, o.customerName, o.colorSpec, o.note, extPo, extSku].some((v) =>
    (v ?? '').toLowerCase().includes(q)
  );
}

// =========================================================================
// 1. CÔNG NHÂN TỰ GHI NHẬN SẢN LƯỢNG (MAY / WASH)
// =========================================================================
export function WorkerLogProductionView({
  orders,
  myLogs,
  loading,
  onReload,
  onLogCreated,
  onLogDeleted,
}: {
  orders: ProductionOrder[];
  myLogs: ProductionLog[];
  loading: boolean;
  onReload: () => Promise<void>;
  onLogCreated: (log: ProductionLog) => void;
  onLogDeleted: (logId: string) => void;
}) {
  const { colors, isDark } = useAppTheme();
  const { state, showToast } = useAppStore();

  const [workCategory, setWorkCategory] = useState<ProductionCategory>(() =>
    inferDefaultCategory(state.currentEmployee)
  );
  const [orderQuery, setOrderQuery] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [groupCode, setGroupCode] = useState('');
  const [operationCode, setOperationCode] = useState('');
  const [qtyText, setQtyText] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);

  // Đơn đang sản xuất (đơn từ API dùng chung cho cả May & Wash; đơn thủ công lọc đúng loại)
  const activeOrders = useMemo(() => {
    const q = orderQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (o.status !== 'in_progress') return false;
      if (o.source === 'manual' && o.orderType !== workCategory) return false;
      return orderMatchesQuery(o, q);
    });
  }, [orders, workCategory, orderQuery]);

  const activeOrder = useMemo(
    () => activeOrders.find((o) => o.id === selectedOrderId) ?? activeOrders[0] ?? null,
    [activeOrders, selectedOrderId]
  );

  const effectiveCategory: ProductionCategory =
    activeOrder?.source === 'manual' ? activeOrder.orderType : workCategory;

  // Combobox 1 = NHÓM công đoạn (theo bộ phận May / Wash đã chọn), combobox 2 = công đoạn của nhóm đó
  const groups = useMemo(
    () => (activeOrder ? getOperationGroups(effectiveCategory) : []),
    [activeOrder, effectiveCategory]
  );
  const selectedGroup = groups.find((g) => g.code === groupCode) ?? null;
  const selectedOperation = selectedGroup?.operations.find((o) => o.code === operationCode) ?? null;

  const groupOptions = useMemo(
    () => groups.map((g) => ({ value: g.code, label: g.name, sub: `${g.operations.length} công đoạn` })),
    [groups]
  );
  const operationOptions = useMemo(
    () => (selectedGroup?.operations ?? []).map((o) => ({ value: o.code, label: o.name, sub: o.code })),
    [selectedGroup]
  );

  const pickCategory = (cat: ProductionCategory) => {
    haptics.light();
    setWorkCategory(cat);
    setGroupCode('');
    setOperationCode('');
  };

  const pickOrder = (id: string) => {
    haptics.light();
    setSelectedOrderId(id);
    setGroupCode('');
    setOperationCode('');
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
      showToast('Vượt số lượng đơn hàng', 'error', `Đơn ${activeOrder.orderCode} chỉ có ${activeOrder.targetQty} sản phẩm.`);
      return;
    }
    setSubmitting(true);
    try {
      const res = await portalApi.createProductionLogByOperation({
        orderId: activeOrder.id,
        operationType: effectiveCategory,
        groupCode: selectedGroup.code,
        operationCode: selectedOperation.code,
        workDate: state.serverToday,
        quantity: parsedQty,
        note: note.trim(),
      });
      haptics.success();
      showToast('Đã nhập số lượng thành công', 'success', res.message);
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

  const todayStats = useMemo(() => {
    let pendingQty = 0;
    let approvedQty = 0;
    let approvedMoney = 0;
    for (const l of myLogs) {
      if (l.status === 'pending') pendingQty += l.quantity;
      if (l.status === 'approved') {
        approvedQty += l.quantity;
        approvedMoney += l.totalAmount;
      }
    }
    return { pendingQty, approvedQty, approvedMoney };
  }, [myLogs]);

  const workerHeaderElement = (
    <>
      {/* Summary Strip */}
      <View style={styles.statStrip}>
        <View style={[styles.statMini, { backgroundColor: colors.successSoft }]}>
          <Text style={[styles.statMiniVal, { color: colors.onSoftSuccess }]}>
            {todayStats.approvedQty} sp
          </Text>
          <Text style={[styles.statMiniLbl, { color: colors.onSoftSuccess }]}>
            Đã duyệt ({fmtVnd(todayStats.approvedMoney)})
          </Text>
        </View>
        <View style={[styles.statMini, { backgroundColor: colors.warningSoft }]}>
          <Text style={[styles.statMiniVal, { color: colors.onSoftWarning }]}>
            {todayStats.pendingQty} sp
          </Text>
          <Text style={[styles.statMiniLbl, { color: colors.onSoftWarning }]}>Chờ tổ trưởng duyệt</Text>
        </View>
      </View>

      {/* Recorder Form Card */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
        ]}>
        <View style={styles.cardTitleRow}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            Tự ghi nhận sản lượng công đoạn
          </Text>
          <AnimatedPressable onPress={() => void onReload()} style={styles.refreshMini}>
            {loading ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <RefreshCw size={15} color={colors.accent} />
            )}
          </AnimatedPressable>
        </View>

        {/* Chọn bộ phận May / Wash */}
        <Text style={[styles.label, { color: colors.textSecondary }]}>1. Công đoạn thực hiện (May / Wash)</Text>
        <View style={styles.chipRow}>
          {[
            { key: 'may' as const, label: 'Công đoạn May' },
            { key: 'wash' as const, label: 'Công đoạn Wash' },
          ].map((opt) => {
            const active = workCategory === opt.key;
            return (
              <AnimatedPressable
                key={opt.key}
                onPress={() => pickCategory(opt.key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.navy : colors.surfaceElevated,
                    borderColor: active ? colors.navy : colors.surfaceBorder,
                  },
                ]}>
                {opt.key === 'may' ? (
                  <Scissors size={14} color={active ? colors.onNavy : colors.text} />
                ) : (
                  <Sparkles size={14} color={active ? colors.onNavy : colors.text} />
                )}
                <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>
                  {opt.label}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: colors.textSecondary }]}>2. Tìm PS / mã đơn / PO rồi chọn đơn</Text>
        <View style={[styles.searchRow, { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder }]}>
          <Search size={15} color={colors.textMuted} />
          <TextInput
            value={orderQuery}
            onChangeText={setOrderQuery}
            placeholder="Nhập PS, PO, mã hàng, khách..."
            placeholderTextColor={colors.textMuted}
            autoCapitalize="characters"
            autoCorrect={false}
            style={[styles.searchRowInput, { color: colors.text }]}
          />
          {orderQuery ? (
            <Pressable onPress={() => setOrderQuery('')} hitSlop={10} accessibilityLabel="Xóa tìm kiếm">
              <X size={15} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
        {activeOrders.length === 0 ? (
          <Text style={[styles.emptyHint, { color: colors.textMuted }]}>
            {orderQuery.trim()
              ? `Không tìm thấy đơn đang sản xuất khớp "${orderQuery.trim()}".`
              : 'Hiện chưa có đơn hàng nào đang ở trạng thái Đang sản xuất.'}
          </Text>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hScroll}>
            {activeOrders.map((ord) => {
              const active = activeOrder?.id === ord.id;
              const isExternal = ord.source !== 'manual';
              return (
                <AnimatedPressable
                  key={ord.id}
                  onPress={() => pickOrder(ord.id)}
                  style={[
                    styles.orderPillCard,
                    {
                      backgroundColor: active ? colors.navySoft : colors.surfaceElevated,
                      borderColor: active ? colors.accent : colors.surfaceBorder,
                    },
                  ]}>
                  <View style={styles.orderPillTop}>
                    <View
                      style={[
                        styles.typeTag,
                        { backgroundColor: isExternal ? '#4F46E5' : ord.orderType === 'may' ? colors.navy : '#0D9488' },
                      ]}>
                      <Text style={styles.typeTagText}>
                        {isExternal ? 'MAY·WASH' : ord.orderType === 'may' ? 'MAY' : 'WASH'}
                      </Text>
                    </View>
                    <Text style={[styles.orderPillCode, { color: colors.text }]}>{ord.orderCode}</Text>
                  </View>
                  <Text style={[styles.orderPillSub, { color: colors.textSecondary }]} numberOfLines={1}>
                    {ord.styleCode || ord.customerName || 'Đơn sản xuất'} · SL {ord.targetQty}
                  </Text>
                </AnimatedPressable>
              );
            })}
          </ScrollView>
        )}

        {activeOrder && (
          <>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              3. Nhóm công đoạn {effectiveCategory === 'may' ? 'May' : 'Wash'} ({groups.length})
            </Text>
            <ComboSelect
              label={`Chọn nhóm công đoạn ${effectiveCategory === 'may' ? 'May' : 'Wash'}`}
              placeholder="-- Chọn nhóm --"
              options={groupOptions}
              value={groupCode}
              onChange={(v) => {
                setGroupCode(v);
                setOperationCode('');
              }}
              searchPlaceholder="Tìm nhóm..."
            />
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              4. Công đoạn{selectedGroup ? ` (${selectedGroup.operations.length})` : ''}
            </Text>
            <ComboSelect
              label={selectedGroup ? selectedGroup.name : 'Chọn công đoạn'}
              placeholder={selectedGroup ? '-- Chọn công đoạn --' : 'Chọn nhóm trước'}
              options={operationOptions}
              value={operationCode}
              onChange={setOperationCode}
              disabled={!selectedGroup}
            />
          </>
        )}

        {activeOrder && selectedOperation && (
          <>
            <View style={styles.twoCol}>
              <View style={styles.col}>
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
              </View>
              <View style={styles.col}>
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
              </View>
            </View>

            <View
              style={[
                styles.previewMoneyBox,
                {
                  backgroundColor: exceedsOrder ? colors.dangerSoft : colors.navySoft,
                  borderWidth: isDark ? 1 : 0,
                  borderColor: exceedsOrder ? colors.danger : colors.accent,
                },
              ]}>
              <Text
                style={[
                  styles.previewMoneyText,
                  { color: exceedsOrder ? colors.onSoftDanger : colors.onSoftNavy },
                ]}>
                {exceedsOrder
                  ? `Vượt số lượng đơn hàng (${activeOrder.targetQty} sp)!`
                  : `${activeOrder.orderCode} · ${selectedOperation.code} — ${selectedOperation.name}: ${parsedQty} sp`}
              </Text>
            </View>

            <AnimatedPressable
              loading={submitting}
              disabled={exceedsOrder}
              loadingColor="#FFFFFF"
              loadingLabel="Đang gửi..."
              loadingTextStyle={styles.primaryBtnText}
              onPress={handleSubmit}
              style={[
                styles.primaryBtn,
                { backgroundColor: submitting || exceedsOrder ? colors.surfaceBorder : colors.navy },
              ]}>
              <Plus size={17} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Gửi số lượng (Chờ duyệt)</Text>
            </AnimatedPressable>
          </>
        )}
      </View>

      {/* Worker History */}
      <Text style={[styles.sectionHeading, { color: colors.text }]}>
        Lịch sử sản lượng của bạn ({myLogs.length})
      </Text>
    </>
  );

  const keyExtractor = useCallback((l: ProductionLog) => l.id, []);

  const renderWorkerLogItem = useCallback(
    ({ item: l }: { item: ProductionLog }) => {
      const meta = logStatusMeta(l.status, colors);
      return (
        <View
          style={[
            styles.logCard,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}>
          <View style={styles.logTop}>
            <View style={styles.logLeft}>
              <Text style={[styles.logTitle, { color: colors.text }]}>
                {l.orderCode} ({l.orderType.toUpperCase()}) · {l.operationName}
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

  return (
    <FlatList
      data={myLogs}
      keyExtractor={keyExtractor}
      renderItem={renderWorkerLogItem}
      ListHeaderComponent={workerHeaderElement}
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
          style={[styles.primaryBtn, { backgroundColor: colors.successText }]}>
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
                {l.orderCode} ({l.orderType.toUpperCase()}) · {l.operationName}
              </Text>
              <Text style={[styles.logSub, { color: colors.textSecondary }]}>
                Ngày {l.workDate} · SL: <Text style={{ fontWeight: '800' }}>{l.quantity}</Text> ×{' '}
                {fmtVnd(l.unitPrice)} = <Text style={{ fontWeight: '800', color: colors.accent }}>{fmtVnd(l.totalAmount)}</Text>
              </Text>
            </View>
            <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
              <Text style={[styles.statusBadgeText, { color: meta.text }]}>{meta.label}</Text>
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
  orders,
  syncStatus,
  loading,
  onReload,
}: {
  orders: ProductionOrder[];
  syncStatus: ExternalOrderSyncStatus | null;
  loading: boolean;
  onReload: () => Promise<void>;
}) {
  const { colors } = useAppTheme();
  const [filterStatus, setFilterStatus] = useState<'all' | ProductionOrderStatus>('all');
  const [orderQuery, setOrderQuery] = useState('');
  const [qrOrder, setQrOrder] = useState<ProductionOrder | null>(null);

  const visible = useMemo(() => {
    const q = orderQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (filterStatus !== 'all' && o.status !== filterStatus) return false;
      return orderMatchesQuery(o, q);
    });
  }, [orders, filterStatus, orderQuery]);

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
              : `${orders.length} đơn hàng${syncTimeLabel ? ` · Cập nhật lúc ${syncTimeLabel}` : ''}`}
          </Text>
        </View>
        <AnimatedPressable
          loading={loading}
          loadingColor={colors.onNavy}
          onPress={() => void onReload()}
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
          placeholder="Tìm PS, PO, khách hàng, mã hàng..."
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
          { k: 'all' as const, l: `Tất cả (${orders.length})` },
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
      const poText = typeof ord.external?.po === 'string' && ord.external.po ? ord.external.po : ord.note;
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
                  <Text style={styles.typeTagText}>
                    {isExternal ? 'MAY·WASH' : ord.orderType === 'may' ? 'MAY' : 'WASH'}
                  </Text>
                </View>
                <Text style={[styles.cardTitle, { color: colors.text }]}>{ord.orderCode}</Text>
                <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
                  <Text style={[styles.statusBadgeText, { color: meta.text }]}>{meta.label}</Text>
                </View>
              </View>
              <Text style={[styles.logSub, { color: colors.textSecondary }]}>
                Mã hàng: {ord.styleCode || '—'} · Khách: {ord.customerName || '—'} · SL đơn:{' '}
                <Text style={{ fontWeight: '800' }}>{ord.targetQty}</Text>
              </Text>
              {(ord.colorSpec || poText || ord.dueDate) ? (
                <Text style={[styles.logNote, { color: colors.textMuted }]}>
                  {[
                    ord.colorSpec ? `Màu: ${ord.colorSpec}` : '',
                    poText ? (poText.startsWith('PO') ? poText : `PO ${poText}`) : '',
                    ord.dueDate ? `Giao: ${ord.dueDate}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              ) : null}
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
          loading ? (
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
              Mã QR Đơn hàng: {qrOrder?.orderCode}
            </Text>
            <QrBadge value={`ST_PROD|${qrOrder?.orderCode ?? ''}`} size={180} />
            <Text style={[styles.logSub, { color: colors.textSecondary, textAlign: 'center' }]}>
              {[qrOrder?.styleCode, qrOrder?.customerName, qrOrder ? `SL ${qrOrder.targetQty}` : '']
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
                <Text style={styles.typeTagText}>{op.category === 'may' ? 'MAY' : 'WASH'}</Text>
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
  statStrip: { flexDirection: 'row', gap: 10 },
  statMini: { flex: 1, borderRadius: 14, padding: 12, gap: 3 },
  statMiniVal: { fontSize: 18, fontWeight: '900' },
  statMiniLbl: { fontSize: 11.5, fontWeight: '700' },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  refreshMini: { padding: 6 },
  label: { fontSize: 12.5, fontWeight: '700', marginTop: 2 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  chipText: { fontSize: 12.5, fontWeight: '700' },
  hScroll: { gap: 8, paddingVertical: 2 },
  orderPillCard: { borderRadius: 12, borderWidth: 1, padding: 10, width: 205, gap: 4 },
  orderPillTop: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  typeTag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  typeTagText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900' },
  orderPillCode: { fontSize: 13.5, fontWeight: '800' },
  orderPillSub: { fontSize: 11.5, fontWeight: '600' },
  opListWrap: { gap: 6 },
  opPickRow: { borderRadius: 11, borderWidth: 1, padding: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  opPickLeft: { flex: 1, gap: 2 },
  opPickName: { fontSize: 13, fontWeight: '700' },
  opPickMeta: { fontSize: 11.5, fontWeight: '500' },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 4 },
  input: { minHeight: 42, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, fontSize: 14, fontWeight: '600' },
  previewMoneyBox: { borderRadius: 10, padding: 10 },
  previewMoneyText: { fontSize: 12.5, fontWeight: '800' },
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
});

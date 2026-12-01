import { Plus, Search, X } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedPressable } from '@/components/animated-pressable';
import { BrandLogo } from '@/components/brand-logo';
import { OtConfirmPinModal } from '@/components/overtime/ot-confirm-pin-modal';
import { OtFormModal } from '@/components/overtime/ot-form-modal';
import { SegmentedControl, SegmentOption } from '@/components/segmented-control';
import { SwipeableOtCard } from '@/components/swipeable-ot-card';
import { ThemeToggleButton } from '@/components/theme-toggle-button';
import { summarizeOtOrders } from '@/core/rules/ot-rules';
import { useAppStore } from '@/core/stores/app-store';
import { OtOrder, OtWorkerConfirm } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';

type OtFilter = 'all' | 'unapproved' | 'approved';

const FILTER_OPTIONS: SegmentOption<OtFilter>[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'unapproved', label: 'Chưa duyệt' },
  { value: 'approved', label: 'Đã duyệt' },
];

export default function OvertimeScreen() {
  const { colors, isDark } = useAppTheme();
  const {
    state,
    currentEmployee,
    currentPermissions,
    effectiveRole,
    isAdmin,
    hasPermission,
    otComposerOpen,
    setOtComposerOpen,
    createOtOrder,
    updateOtOrder,
    deleteOtOrder,
    confirmOtWorker,
    approveOtLevel,
  } = useAppStore();
  const insets = useSafeAreaInsets();

  const [filter, setFilter] = useState<OtFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingOrder, setEditingOrder] = useState<OtOrder | null>(null);
  const [pinTarget, setPinTarget] = useState<{
    order: OtOrder;
    worker: OtWorkerConfirm;
  } | null>(null);

  const currentCode = currentEmployee?.code ?? '';
  const canCreate = hasPermission('ot:create');
  const canApprove = hasPermission('ot:approve');

  const scopedOrders = useMemo(() => {
    if (isAdmin || canCreate || canApprove) {
      return state.otOrders;
    }
    return state.otOrders.filter((o) =>
      o.workers.some((w) => w.employeeCode === currentCode)
    );
  }, [state.otOrders, isAdmin, canCreate, canApprove, currentCode]);

  const summary = useMemo(
    () => summarizeOtOrders(scopedOrders, currentCode, effectiveRole, currentPermissions),
    [scopedOrders, currentCode, effectiveRole, currentPermissions]
  );

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedOrders.filter((order) => {
      if (filter !== 'all' && order.status !== filter) return false;
      if (!q) return true;
      return (
        String(order.numericId).includes(q) ||
        order.otShift.toLowerCase().includes(q) ||
        order.group.toLowerCase().includes(q) ||
        order.inputByName.toLowerCase().includes(q) ||
        order.workers.some(
          (w) =>
            w.employeeName.toLowerCase().includes(q) ||
            w.employeeCode.toLowerCase().includes(q)
        )
      );
    });
  }, [scopedOrders, filter, searchQuery]);

  const handleEditOrder = useCallback(
    (ord: OtOrder) => {
      setEditingOrder(ord);
      setOtComposerOpen(true);
    },
    [setOtComposerOpen]
  );

  const handleRequestConfirmWorker = useCallback((ord: OtOrder, worker: OtWorkerConfirm) => {
    setPinTarget({ order: ord, worker });
  }, []);

  const renderOtItem = useCallback(
    ({ item, index }: { item: OtOrder; index: number }) => (
      <SwipeableOtCard
        order={item}
        index={index}
        currentCode={currentCode}
        currentRole={effectiveRole}
        currentPermissions={currentPermissions}
        onEdit={handleEditOrder}
        onDelete={deleteOtOrder}
        onRequestConfirmWorker={handleRequestConfirmWorker}
        onApproveLevel={approveOtLevel}
      />
    ),
    [
      approveOtLevel,
      currentCode,
      currentPermissions,
      deleteOtOrder,
      effectiveRole,
      handleEditOrder,
      handleRequestConfirmWorker,
    ]
  );

  const keyExtractor = useCallback((item: OtOrder) => item.id, []);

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
              <Text style={[styles.pageTitle, { color: colors.text }]}>OT Application · Tăng ca</Text>
              <Text style={[styles.pageSub, { color: colors.textSecondary }]}>
                {canCreate
                  ? 'Vuốt phải để Xóa · Bấm Confirm nhập PIN'
                  : 'Đơn tăng ca của bạn · Bấm Confirm nhập PIN để ký'}
              </Text>
            </View>
          </View>
          <ThemeToggleButton compact />
        </View>

        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: colors.surface,
              borderColor: colors.surfaceBorder,
            },
          ]}>
          <Search size={17} color={colors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Tìm ID đơn, ca OT, nhóm CUT, tên nhân viên..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {searchQuery ? (
            <AnimatedPressable onPress={() => setSearchQuery('')} style={styles.clearBtn}>
              <X size={15} color={colors.textMuted} />
            </AnimatedPressable>
          ) : null}
        </View>

        <SegmentedControl options={FILTER_OPTIONS} value={filter} onChange={setFilter} />
      </View>

      <FlatList
        data={filteredOrders}
        keyExtractor={keyExtractor}
        renderItem={renderOtItem}
        contentContainerStyle={[styles.listContent, { paddingBottom: 92 }]}
        initialNumToRender={5}
        maxToRenderPerBatch={5}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.surfaceBorder,
              },
            ]}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              Không có đơn OT phù hợp
            </Text>
            <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
              {canCreate
                ? 'Bấm nút + màu xanh ở góc dưới để tạo đơn đăng ký tăng ca mới.'
                : 'Hiện chưa có đơn tăng ca nào gán tên bạn.'}
            </Text>
          </View>
        }
      />

      <View style={[styles.bottomOverlay, { bottom: 12 }]}>
        <View
          style={[
            styles.summaryBar,
            {
              backgroundColor: isDark ? colors.surfaceElevated : colors.warningSoft,
              borderColor: colors.warning,
              boxShadow: `0 6px 18px ${colors.shadowColor}`,
            },
          ]}>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { color: isDark ? colors.successText : colors.text }]}>
              Approved
            </Text>
            <Text style={[styles.summaryNum, { color: isDark ? '#FFFFFF' : colors.successText }]}>
              {summary.approved}
            </Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { color: isDark ? colors.dangerText : colors.text }]}>
              Unapprove
            </Text>
            <Text style={[styles.summaryNum, { color: isDark ? '#FFFFFF' : colors.dangerText }]}>
              {summary.unapproved}
            </Text>
          </View>
          {canApprove && (
            <View style={styles.summaryItem}>
              <Text style={[styles.summaryLabel, { color: isDark ? colors.accent : colors.text }]}>
                Can Approve
              </Text>
              <Text style={[styles.summaryNum, { color: isDark ? '#FFFFFF' : colors.accent }]}>
                {summary.canApprove}
              </Text>
            </View>
          )}
        </View>

        {canCreate && (
          <AnimatedPressable
            animated
            onPress={() => {
              setEditingOrder(null);
              setOtComposerOpen(true);
            }}
            accessibilityLabel="Tạo đơn tăng ca mới"
            style={[
              styles.fab,
              {
                backgroundColor: colors.navy,
                boxShadow: `0 8px 20px ${colors.shadowColor}`,
              },
            ]}>
            <Plus size={26} color={colors.onNavy} strokeWidth={2.5} />
          </AnimatedPressable>
        )}
      </View>

      <OtConfirmPinModal
        visible={Boolean(pinTarget)}
        order={pinTarget?.order ?? null}
        worker={pinTarget?.worker ?? null}
        onClose={() => setPinTarget(null)}
        onSubmit={confirmOtWorker}
      />

      {canCreate && (
        <OtFormModal
          visible={otComposerOpen}
          editingOrder={editingOrder}
          bypassTimeLock={state.bypassTimeLock}
          onClose={() => {
            setOtComposerOpen(false);
            setEditingOrder(null);
          }}
          onSave={(payload) => {
            if (editingOrder) {
              return updateOtOrder(editingOrder.id, payload);
            }
            return createOtOrder(payload);
          }}
        />
      )}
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
    gap: 10,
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
  searchBox: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
    paddingVertical: 8,
  },
  clearBtn: {
    padding: 4,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 12,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 12.5,
    textAlign: 'center',
  },
  bottomOverlay: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    maxWidth: 648,
    alignSelf: 'center',
  },
  summaryBar: {
    flex: 1,
    minHeight: 54,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 10,
  },
  summaryItem: {
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  summaryNum: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

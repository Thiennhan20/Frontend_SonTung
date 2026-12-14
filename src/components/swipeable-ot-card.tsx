import { Check, ChevronDown, ChevronRight, Pencil, Trash2, Users } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { AnimatedPressable } from '@/components/animated-pressable';
import { canUserApproveLevel, getOtWorkerStats } from '@/core/rules/ot-rules';
import { OtOrder, OtWorkerConfirm, PermissionKey } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

interface SwipeableOtCardProps {
  order: OtOrder;
  currentCode: string;
  currentRole: string;
  currentPermissions?: PermissionKey[];
  index: number;
  onEdit: (order: OtOrder) => void;
  onDelete: (orderId: string) => Promise<unknown> | void;
  onRequestConfirmWorker: (order: OtOrder, worker: OtWorkerConfirm) => void;
  onApproveLevel: (orderId: string, level: 1 | 2 | 3) => Promise<unknown> | void;
}

const SWIPE_THRESHOLD = 92;

export function SwipeableOtCard({
  order,
  currentCode,
  currentRole,
  currentPermissions = [],
  index,
  onEdit,
  onDelete,
  onRequestConfirmWorker,
  onApproveLevel,
}: SwipeableOtCardProps) {
  const { colors, isDark } = useAppTheme();
  const reducedMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(index === 0);
  const [deleting, setDeleting] = useState(false);
  const [approvingLevel, setApprovingLevel] = useState<1 | 2 | 3 | null>(null);
  const translateX = useSharedValue(0);

  const stats = getOtWorkerStats(order);
  const isApproved = order.status === 'approved';
  const canCreateOrEdit =
    currentPermissions.includes('ot:create') || currentPermissions.includes('admin:hr');
  const canApprove =
    currentPermissions.includes('ot:approve') || currentPermissions.includes('admin:hr');
  const userCanApprove = canUserApproveLevel(
    order,
    currentCode,
    currentRole,
    currentPermissions
  );

  const runDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await onDelete(order.id);
    } finally {
      setDeleting(false);
    }
  };

  const handleApproveTap = async (level: 1 | 2 | 3) => {
    if (approvingLevel !== null) return;
    haptics.success();
    setApprovingLevel(level);
    try {
      await onApproveLevel(order.id, level);
    } finally {
      setApprovingLevel(null);
    }
  };

  const confirmDelete = () => {
    if (deleting) return;
    haptics.warning();
    if (Platform.OS === 'web') {
      void runDelete();
      return;
    }
    Alert.alert(
      'Xác nhận xóa đơn OT',
      `Bạn có chắc muốn xóa đơn #${order.numericId} (${order.displayDate})?`,
      [
        { text: 'Hủy', style: 'cancel' },
        { text: 'OK · Xóa', style: 'destructive', onPress: () => void runDelete() },
      ]
    );
  };

  // DOCX instructs: swipe card from middle to the right to reveal Delete (leaders/admins only)
  const panGesture = Gesture.Pan()
    .enabled(canCreateOrEdit)
    .activeOffsetX([14, 999])
    .failOffsetY([-12, 12])
    .onUpdate((e) => {
      if (e.translationX > 0) {
        translateX.value = Math.min(130, e.translationX);
      } else {
        translateX.value = 0;
      }
    })
    .onEnd((e) => {
      if (e.translationX >= SWIPE_THRESHOLD) {
        translateX.value = withSpring(0, { damping: 28, stiffness: 260 });
        scheduleOnRN(confirmDelete);
      } else {
        translateX.value = withSpring(0, { damping: 28, stiffness: 260 });
      }
    });

  const cardAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const deleteBackdropStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, translateX.value / 70),
  }));

  return (
    <View style={styles.outerWrap}>
      {canCreateOrEdit && (
        <Animated.View
          style={[
            styles.deleteBackdrop,
            { backgroundColor: colors.danger },
            deleteBackdropStyle,
          ]}>
          <Trash2 size={20} color="#FFFFFF" />
          <Text style={styles.deleteBackdropText}>Kéo để xóa đơn</Text>
        </Animated.View>
      )}

      <GestureDetector gesture={panGesture}>
        <Animated.View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.surfaceBorder,
            },
            cardAnimatedStyle,
          ]}>
          <View style={[styles.headerBar, { backgroundColor: colors.navy }]}>
            <Text style={[styles.dateText, { color: colors.onNavy }]}>{order.displayDate}</Text>

            <View style={styles.headerActions}>
              {!isApproved && canCreateOrEdit && (
                <Pressable
                  onPress={() => {
                    haptics.light();
                    onEdit(order);
                  }}
                  hitSlop={8}
                  style={[styles.editBtn, { backgroundColor: colors.onNavyOverlay }]}>
                  <Pencil size={13} color={colors.onNavy} />
                  <Text style={[styles.editBtnText, { color: colors.onNavy }]}>Edit</Text>
                </Pressable>
              )}

              {canCreateOrEdit && (
                <Pressable
                  disabled={deleting}
                  onPress={confirmDelete}
                  hitSlop={8}
                  accessibilityLabel={`Xóa đơn OT ${order.numericId}`}
                  style={styles.trashMiniBtn}>
                  {deleting ? (
                    <ActivityIndicator size="small" color={colors.onNavy} />
                  ) : (
                    <Trash2 size={14} color={colors.onNavyMuted} />
                  )}
                </Pressable>
              )}

              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: isApproved ? colors.success : colors.danger },
                ]}>
                <Text style={styles.statusText}>
                  {isApproved ? 'Approved' : 'Unapprove'}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.body}>
            <View style={styles.metaTopRow}>
              <View style={styles.metaLeft}>
                <Text style={[styles.metaLine, { color: colors.textSecondary }]}>
                  OT Shift:{' '}
                  <Text style={[styles.metaBold, { color: colors.text }]}>{order.otShift}</Text>
                </Text>
                <Text style={[styles.metaLine, { color: colors.textSecondary }]}>
                  OT Time:{' '}
                  <Text style={[styles.metaBold, { color: colors.accent }]}>{order.otTimeText}</Text>
                </Text>
              </View>
              <View style={[styles.idPill, { backgroundColor: colors.slateSoft }]}>
                <Text style={[styles.idText, { color: colors.textSecondary }]}>
                  ID: {order.numericId}
                </Text>
              </View>
            </View>

            <Text style={[styles.inputBy, { color: colors.textMuted }]} numberOfLines={1}>
              Input By: {order.inputByCode} {order.inputByName} · {order.createdAt}
            </Text>

            {order.remark ? (
              <Text style={[styles.remark, { color: colors.textSecondary }]} numberOfLines={2}>
                {order.group} — {order.remark}
              </Text>
            ) : null}

            <View style={styles.approvalRow}>
              {order.approvals.map((step) => {
                const canTap =
                  !step.approved &&
                  canApprove &&
                  (step.approverCode === currentCode ||
                    currentPermissions.includes('admin:hr') ||
                    currentPermissions.includes('ot:approve'));
                return (
                  <AnimatedPressable
                    key={step.level}
                    loading={approvingLevel === step.level}
                    disabled={!canTap || approvingLevel !== null}
                    loadingColor={colors.accent}
                    onPress={() => void handleApproveTap(step.level)}
                    style={[
                      styles.approvalBox,
                      {
                        backgroundColor: step.approved
                          ? colors.successSoft
                          : canTap
                            ? colors.navySoft
                            : colors.surfaceElevated,
                        borderColor: step.approved
                          ? colors.success
                          : canTap
                            ? colors.accent
                            : colors.surfaceBorder,
                      },
                    ]}>
                    <View
                      style={[
                        styles.levelCircle,
                        {
                          backgroundColor: step.approved
                            ? colors.success
                            : canTap
                              ? colors.navy
                              : colors.slate,
                        },
                      ]}>
                      <Text style={styles.levelNum}>{step.level}</Text>
                    </View>
                    <Text
                      style={[
                        styles.approverCode,
                        {
                          color: step.approved
                            ? isDark
                              ? colors.textSecondary
                              : colors.successText
                            : colors.textSecondary,
                        },
                      ]}
                      numberOfLines={1}>
                      {step.approverCode}
                    </Text>
                    <Text
                      style={[
                        styles.approverName,
                        { color: step.approved ? colors.onSoftSuccess : colors.text },
                      ]}
                      numberOfLines={1}>
                      {step.approverName}
                    </Text>
                    {canTap && (
                      <Text style={[styles.tapApproveHint, { color: colors.onSoftNavy }]}>
                        Bấm duyệt
                      </Text>
                    )}
                  </AnimatedPressable>
                );
              })}
            </View>

            <Pressable
              onPress={() => {
                haptics.light();
                setExpanded((prev) => !prev);
              }}
              style={styles.empSummaryRow}>
              <View style={styles.empStatsLeft}>
                <Users size={15} color={stats.unsigned === 0 ? colors.successText : colors.dangerText} />
                <Text
                  style={[
                    styles.empStatsText,
                    { color: stats.unsigned === 0 ? colors.successText : colors.dangerText },
                  ]}>
                  Emp: Count:{stats.total}, Signed:{stats.signed}, Unsigned:{stats.unsigned}
                </Text>
              </View>

              <View style={[styles.expandBtn, { backgroundColor: colors.navy }]}>
                {expanded ? (
                  <ChevronDown size={16} color={colors.onNavy} />
                ) : (
                  <ChevronRight size={16} color={colors.onNavy} />
                )}
              </View>
            </Pressable>

            {expanded && (
              <Animated.View
                entering={reducedMotion ? undefined : FadeIn.duration(150)}
                style={[
                  styles.workerList,
                  {
                    backgroundColor: colors.surfaceElevated,
                    borderColor: colors.surfaceBorder,
                  },
                ]}>
                {order.workers.map((worker) => {
                  const canConfirmThisWorker =
                    !worker.signed && (canCreateOrEdit || worker.employeeCode === currentCode);
                  return (
                    <View
                      key={worker.employeeCode}
                      style={[styles.workerRow, { borderBottomColor: colors.surfaceBorder }]}>
                      <View style={styles.workerInfo}>
                        <Text style={[styles.workerText, { color: colors.text }]} selectable>
                          {worker.department}/{worker.employeeCode} {worker.employeeName}
                        </Text>
                        {worker.signed && worker.signedAt ? (
                          <Text style={[styles.signedTime, { color: colors.successText }]}>
                            Đã xác nhận lúc {worker.signedAt}
                          </Text>
                        ) : null}
                      </View>

                      {worker.signed ? (
                        <View style={[styles.signedBadge, { backgroundColor: colors.successSoft }]}>
                          <Check size={15} color={colors.successText} strokeWidth={2.8} />
                        </View>
                      ) : canConfirmThisWorker ? (
                        <AnimatedPressable
                          onPress={() => onRequestConfirmWorker(order, worker)}
                          style={[styles.confirmBtn, { backgroundColor: colors.navy }]}>
                          <Text style={[styles.confirmBtnText, { color: colors.onNavy }]}>
                            Confirm
                          </Text>
                        </AnimatedPressable>
                      ) : (
                        <Text style={[styles.pendingSignText, { color: colors.textMuted }]}>
                          Chờ ký
                        </Text>
                      )}
                    </View>
                  );
                })}
              </Animated.View>
            )}

            {userCanApprove ? (
              <Text style={[styles.roleHint, { color: colors.accent }]}>
                Vai trò hiện tại có thể bấm vào ô cấp duyệt phía trên để phê duyệt đơn này.
              </Text>
            ) : null}
          </View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    position: 'relative',
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  deleteBackdrop: {
    ...StyleSheet.absoluteFill,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 20,
    gap: 8,
  },
  deleteBackdropText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  card: {
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    overflow: 'hidden',
  },
  headerBar: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dateText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  editBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  trashMiniBtn: {
    padding: 4,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  body: {
    padding: 14,
    gap: 10,
  },
  metaTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  metaLeft: {
    flex: 1,
    gap: 3,
  },
  metaLine: {
    fontSize: 12.5,
  },
  metaBold: {
    fontWeight: '700',
  },
  idPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  idText: {
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  inputBy: {
    fontSize: 11.5,
  },
  remark: {
    fontSize: 12,
    fontWeight: '500',
  },
  approvalRow: {
    flexDirection: 'row',
    gap: 8,
  },
  approvalBox: {
    flex: 1,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 2,
  },
  levelCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  levelNum: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  approverCode: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  approverName: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  tapApproveHint: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  empSummaryRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  empStatsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  empStatsText: {
    fontSize: 12.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  expandBtn: {
    width: 34,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  workerList: {
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1,
    overflow: 'hidden',
  },
  workerRow: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  workerInfo: {
    flex: 1,
    gap: 2,
  },
  workerText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  signedTime: {
    fontSize: 11,
    fontWeight: '600',
  },
  signedBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtn: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  pendingSignText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  roleHint: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});

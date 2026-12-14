import { useRouter } from 'expo-router';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  BarChart3,
  Bell,
  Briefcase,
  ChevronRight,
  Clock3,
  Layers,
  MapPin,
  QrCode,
  ScanLine,
  UsersRound,
  Utensils,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedPressable } from '@/components/animated-pressable';
import { BrandLogo } from '@/components/brand-logo';
import { NotificationsModal } from '@/components/notifications/notifications-modal';
import { MyPayslipsModal } from '@/components/payroll/my-payslips-modal';
import { PositionDetailModal } from '@/components/position-detail-modal';
import { ThemeToggleButton } from '@/components/theme-toggle-button';
import { SHOW_MEAL_QR_UI } from '@/core/config/features';
import { formatIsoDate } from '@/core/data/seed';
import { getCategoryLabel, resolveEmployeeMeal } from '@/core/rules/meal-rules';
import { summarizeOtOrders } from '@/core/rules/ot-rules';
import { useAppStore, useUnreadNotificationCount } from '@/core/stores/app-store';
import { EnrichedAssignment } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';

export default function HomeScreen() {
  const { colors, isDark } = useAppTheme();
  const {
    state,
    currentEmployee,
    currentAssignments,
    activeAssignment,
    currentPermissions,
    effectiveRole,
    isAdmin,
    hasPermission,
    setActiveMealTab,
    setOtComposerOpen,
  } = useAppStore();
  const { unreadNotificationCount } = useUnreadNotificationCount();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [detailTarget, setDetailTarget] = useState<EnrichedAssignment | null>(null);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [payslipOpen, setPayslipOpen] = useState(false);

  const canAccessProd =
    hasPermission('prod:log') || hasPermission('prod:approve') || hasPermission('prod:manage') || isAdmin;
  const canViewOt = hasPermission('ot:view') || hasPermission('ot:create') || hasPermission('ot:approve');

  const todayIso = state.serverToday || formatIsoDate(new Date());
  const empCode = currentEmployee?.code ?? '';
  const todayMeal = resolveEmployeeMeal(
    empCode,
    todayIso,
    'noon',
    state.menus,
    state.mealSelections
  );

  const visibleOrders = isAdmin || hasPermission('ot:create') || hasPermission('ot:approve')
    ? state.otOrders
    : state.otOrders.filter((o) => o.workers.some((w) => w.employeeCode === empCode));

  const otStats = summarizeOtOrders(
    visibleOrders,
    empCode,
    effectiveRole,
    currentPermissions
  );
  const latestPendingOt = visibleOrders.find((o) => o.status === 'unapproved');

  const canScanMeal = hasPermission('meal:scan');
  const canViewMealReport = hasPermission('meal:report');
  const canCreateOt = hasPermission('ot:create');

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + 12,
            paddingBottom: 28,
          },
        ]}>
        {/* Brand Header */}
        <View style={styles.headerRow}>
          <BrandLogo
            size={40}
            showWordmark
            subtitle={`${currentEmployee?.name ?? 'Nhân viên'} (${empCode})`}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <AnimatedPressable
              onPress={() => setNotifyOpen(true)}
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.surfaceBorder,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Bell size={18} color={colors.accent} />
              {unreadNotificationCount > 0 && (
                <View
                  style={{
                    position: 'absolute',
                    top: -4,
                    right: -4,
                    minWidth: 18,
                    height: 18,
                    borderRadius: 9,
                    backgroundColor: colors.danger,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: 4,
                  }}>
                  <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '900' }}>
                    {unreadNotificationCount}
                  </Text>
                </View>
              )}
            </AnimatedPressable>
            <ThemeToggleButton compact />
          </View>
        </View>

        {state.permissionsRevoked && (
          <View
            style={{
              backgroundColor: colors.dangerSoft,
              borderColor: colors.dangerText,
              borderWidth: 1,
              borderRadius: 14,
              padding: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            }}>
            <AlertTriangle size={18} color={colors.dangerText} />
            <Text style={{ flex: 1, fontSize: 12.5, fontWeight: '700', color: colors.onSoftDanger }}>
              Tài khoản đang được Nhân sự thu hồi quyền thao tác. Hồ sơ, lịch sử, Thông báo và Phiếu lương cá nhân vẫn được giữ nguyên.
            </Text>
          </View>
        )}

        {/* Employee Position & Job Titles Card */}
        <View
          style={[
            styles.positionCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.surfaceBorder,
            },
          ]}>
          <View style={styles.posHeaderRow}>
            <View style={styles.posHeaderLeft}>
              <Briefcase size={16} color={colors.accent} />
              <Text style={[styles.posCardTitle, { color: colors.text }]}>
                Vị trí & Chức vụ của bạn ({currentAssignments.length})
              </Text>
            </View>
            {isAdmin && (
              <AnimatedPressable
                onPress={() => router.push('/(tabs)/admin')}
                style={[
                  styles.adminShortcutPill,
                  {
                    backgroundColor: colors.navySoft,
                    borderWidth: isDark ? 1 : 0,
                    borderColor: colors.accent,
                  },
                ]}>
                <Text style={[styles.adminShortcutText, { color: colors.onSoftNavy }]}>
                  Quản trị NS
                </Text>
              </AnimatedPressable>
            )}
          </View>

          {/* Thông tin đầy đủ của nhân viên đang đăng nhập */}
          <View style={[styles.empInfoGrid, { borderColor: colors.surfaceBorder }]}>
            {[
              { k: 'Họ tên', v: currentEmployee?.name },
              { k: 'Mã NV', v: empCode },
              { k: 'Bộ phận', v: activeAssignment?.position.department || currentEmployee?.department },
              { k: 'Chức vụ', v: activeAssignment?.title.name || currentEmployee?.title },
              { k: 'Vị trí', v: activeAssignment?.position.name },
              { k: 'Nhà máy', v: activeAssignment?.position.factoryName },
            ]
              .filter((row) => row.v)
              .map((row) => (
                <View key={row.k} style={styles.empInfoRow}>
                  <Text style={[styles.empInfoKey, { color: colors.textMuted }]}>{row.k}</Text>
                  <Text style={[styles.empInfoVal, { color: colors.text }]} numberOfLines={2}>
                    {row.v}
                  </Text>
                </View>
              ))}
          </View>

          {activeAssignment ? (
            <AnimatedPressable
              onPress={() => setDetailTarget(activeAssignment)}
              style={[
                styles.activePosBox,
                {
                  backgroundColor: colors.navySoft,
                  borderColor: colors.accent,
                },
              ]}>
              <View style={styles.activePosLeft}>
                <Text style={[styles.activePosLabel, { color: colors.onSoftNavy }]}>
                  {activeAssignment.assignment.isPrimary ? 'VỊ TRÍ CHÍNH' : 'ĐANG LÀM VIỆC TẠI'}
                </Text>
                <Text style={[styles.activePosName, { color: colors.text }]}>
                  {activeAssignment.position.name}
                </Text>
                <Text style={[styles.activePosMeta, { color: colors.textSecondary }]}>
                  Chức vụ: {activeAssignment.title.name} · {activeAssignment.position.department}
                </Text>
                <View style={styles.locRow}>
                  <MapPin size={12} color={colors.textMuted} />
                  <Text style={[styles.locText, { color: colors.textMuted }]}>
                    {activeAssignment.position.location}
                  </Text>
                </View>
              </View>
              <ChevronRight size={18} color={colors.accent} />
            </AnimatedPressable>
          ) : null}

          {currentAssignments.length > 1 && (
            <View style={styles.multiPosWrap}>
              <Text style={[styles.multiPosHint, { color: colors.textSecondary }]}>
                Tất cả vị trí đang đảm nhiệm (chạm để xem chi tiết / chuyển vị trí):
              </Text>
              <View style={styles.posChipsWrap}>
                {currentAssignments.map((item) => {
                  const isActive = activeAssignment?.assignment.id === item.assignment.id;
                  return (
                    <AnimatedPressable
                      key={item.assignment.id}
                      onPress={() => setDetailTarget(item)}
                      style={[
                        styles.posChip,
                        {
                          backgroundColor: isActive ? colors.navy : colors.surfaceElevated,
                          borderColor: isActive ? colors.navy : colors.surfaceBorder,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.posChipTitle,
                          { color: isActive ? colors.onNavy : colors.text },
                        ]}
                        numberOfLines={1}>
                        {item.position.name}
                      </Text>
                      <Text
                        style={[
                          styles.posChipSub,
                          { color: isActive ? colors.onNavyMuted : colors.textMuted },
                        ]}
                        numberOfLines={1}>
                        {item.title.name} {item.assignment.isPrimary ? '· Chính' : '· Kiêm'}
                      </Text>
                    </AnimatedPressable>
                  );
                })}
              </View>
            </View>
          )}
        </View>

        {SHOW_MEAL_QR_UI ? (
          /* Today's Meal Highlight Card */
          <View
            style={[
              styles.heroCard,
              {
                backgroundColor: colors.navy,
              },
            ]}>
            <View style={styles.heroHeader}>
              <View style={styles.heroBadge}>
                <Utensils size={14} color={colors.onNavy} />
                <Text style={[styles.heroBadgeText, { color: colors.onNavyMuted }]}>
                  SUẤT ĂN HÔM NAY · CA TRƯA
                </Text>
              </View>
              <View style={[styles.counterPill, { backgroundColor: colors.onNavyOverlay }]}>
                <Text style={[styles.counterPillText, { color: colors.onNavy }]}>
                  Quầy {todayMeal.counter}
                </Text>
              </View>
            </View>

            <Text style={[styles.heroDish, { color: colors.onNavy }]} selectable>
              {todayMeal.dishName}
            </Text>
            <Text style={[styles.heroSub, { color: colors.onNavyMuted }]}>
              {getCategoryLabel(todayMeal.category)} ·{' '}
              {todayMeal.isAutoDefault ? 'Gán tự động (không ĐK riêng)' : 'Đã đăng ký trước 48h'}
            </Text>

            <View style={styles.heroActions}>
              <AnimatedPressable
                animated
                onPress={() => {
                  setActiveMealTab('qr');
                  router.push('/(tabs)/meals');
                }}
                style={styles.heroPrimaryBtn}>
                <QrCode size={16} color="#0F3D6E" />
                <Text style={styles.heroPrimaryText}>Mở Thẻ QR</Text>
              </AnimatedPressable>

              <AnimatedPressable
                animated
                onPress={() => {
                  setActiveMealTab('order');
                  router.push('/(tabs)/meals');
                }}
                style={[styles.heroSecondaryBtn, { backgroundColor: colors.onNavyOverlay }]}>
                <Text style={[styles.heroSecondaryText, { color: colors.onNavy }]}>Đặt món tuần</Text>
                <ArrowRight size={15} color={colors.onNavy} />
              </AnimatedPressable>
            </View>
          </View>
        ) : (
          /* Production & Payslip Hero Card */
          <View style={[styles.heroCard, { backgroundColor: colors.navy }]}>
            <View style={styles.heroHeader}>
              <View style={styles.heroBadge}>
                <Layers size={14} color={colors.onNavy} />
                <Text style={[styles.heroBadgeText, { color: colors.onNavyMuted }]}>
                  SẢN XUẤT · LƯƠNG · THÔNG BÁO
                </Text>
              </View>
              <View style={[styles.counterPill, { backgroundColor: colors.onNavyOverlay }]}>
                <Text style={[styles.counterPillText, { color: colors.onNavy }]}>
                  {unreadNotificationCount} tin mới
                </Text>
              </View>
            </View>

            <Text style={[styles.heroDish, { color: colors.onNavy }]}>
              {canAccessProd ? 'Ghi nhận Sản lượng May / Wash' : 'Thông báo & Phiếu lương cá nhân'}
            </Text>
            <Text style={[styles.heroSub, { color: colors.onNavyMuted }]}>
              {state.myPayslipsCount > 0
                ? `Bạn có ${state.myPayslipsCount} kỳ phiếu lương đã phát hành (mở khóa bằng PIN)`
                : 'Chọn đơn hàng May/Wash để tự báo sản lượng hoặc mở hộp thư thông báo'}
            </Text>

            <View style={styles.heroActions}>
              {canAccessProd && (
                <AnimatedPressable
                  animated
                  onPress={() => router.push('/(tabs)/production')}
                  style={styles.heroPrimaryBtn}>
                  <Layers size={16} color="#0F3D6E" />
                  <Text style={styles.heroPrimaryText}>Báo sản lượng</Text>
                </AnimatedPressable>
              )}
              <AnimatedPressable
                animated
                onPress={() => setPayslipOpen(true)}
                style={[styles.heroSecondaryBtn, { backgroundColor: colors.onNavyOverlay }]}>
                <Banknote size={15} color={colors.onNavy} />
                <Text style={[styles.heroSecondaryText, { color: colors.onNavy }]}>Phiếu lương PIN</Text>
              </AnimatedPressable>
            </View>
          </View>
        )}

        {/* Overtime Snapshot Card */}
        {canViewOt && (
        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.surfaceBorder,
            },
          ]}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleWrap}>
              <Clock3 size={18} color={colors.accent} />
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Tình trạng Tăng ca (OT)
              </Text>
            </View>
            <AnimatedPressable
              onPress={() => router.push('/(tabs)/overtime')}
              style={[
                styles.linkPill,
                {
                  backgroundColor: colors.navySoft,
                  borderWidth: isDark ? 1 : 0,
                  borderColor: colors.accent,
                },
              ]}>
              <Text style={[styles.linkPillText, { color: colors.onSoftNavy }]}>Mở OT</Text>
            </AnimatedPressable>
          </View>

          <View style={styles.statGrid}>
            <View
              style={[
                styles.statBox,
                {
                  backgroundColor: colors.dangerSoft,
                  borderWidth: isDark ? 1 : 0,
                  borderColor: colors.dangerText,
                },
              ]}>
              <Text style={[styles.statNum, { color: colors.onSoftDanger }]}>
                {otStats.unapproved}
              </Text>
              <Text style={[styles.statLabel, { color: colors.onSoftDanger }]}>Chưa duyệt</Text>
            </View>
            {hasPermission('ot:approve') && (
              <View
                style={[
                  styles.statBox,
                  {
                    backgroundColor: colors.warningSoft,
                    borderWidth: isDark ? 1 : 0,
                    borderColor: colors.warning,
                  },
                ]}>
                <Text style={[styles.statNum, { color: colors.onSoftWarning }]}>
                  {otStats.canApprove}
                </Text>
                <Text style={[styles.statLabel, { color: colors.onSoftWarning }]}>Chờ bạn duyệt</Text>
              </View>
            )}
            <View
              style={[
                styles.statBox,
                {
                  backgroundColor: colors.successSoft,
                  borderWidth: isDark ? 1 : 0,
                  borderColor: colors.successText,
                },
              ]}>
              <Text style={[styles.statNum, { color: colors.onSoftSuccess }]}>
                {otStats.approved}
              </Text>
              <Text style={[styles.statLabel, { color: colors.onSoftSuccess }]}>Đã duyệt</Text>
            </View>
          </View>

          {latestPendingOt ? (
            <AnimatedPressable
              onPress={() => router.push('/(tabs)/overtime')}
              style={[
                styles.latestOtRow,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.surfaceBorder,
                },
              ]}>
              <View style={styles.latestOtTextCol}>
                <Text style={[styles.latestOtTitle, { color: colors.text }]} numberOfLines={1}>
                  Đơn #{latestPendingOt.numericId} · {latestPendingOt.otShift}
                </Text>
                <Text style={[styles.latestOtSub, { color: colors.textSecondary }]} numberOfLines={1}>
                  {latestPendingOt.group} · {latestPendingOt.otTimeText}
                </Text>
              </View>
              <ArrowRight size={16} color={colors.accent} />
            </AnimatedPressable>
          ) : null}
        </View>
        )}

        {/* Role-Filtered Quick Actions */}
        <View style={styles.quickSection}>
          <Text style={[styles.quickHeading, { color: colors.text }]}>
            {isAdmin ? 'Công cụ Quản trị & Nghiệp vụ' : 'Chức năng của bạn'}
          </Text>
          <View style={styles.quickGrid}>
            <AnimatedPressable
              onPress={() => setNotifyOpen(true)}
              style={[
                styles.quickTile,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.surfaceBorder,
                },
              ]}>
              <View style={[styles.tileIcon, { backgroundColor: colors.navySoft }]}>
                <Bell size={20} color={colors.accent} />
              </View>
              <Text style={[styles.tileTitle, { color: colors.text }]}>Thông báo nội bộ</Text>
              <Text style={[styles.tileDesc, { color: colors.textSecondary }]}>
                {unreadNotificationCount > 0
                  ? `${unreadNotificationCount} tin chưa đọc`
                  : 'Hộp thư công ty'}
              </Text>
            </AnimatedPressable>

            <AnimatedPressable
              onPress={() => setPayslipOpen(true)}
              style={[
                styles.quickTile,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.surfaceBorder,
                },
              ]}>
              <View style={[styles.tileIcon, { backgroundColor: colors.successSoft }]}>
                <Banknote size={20} color={colors.successText} />
              </View>
              <Text style={[styles.tileTitle, { color: colors.text }]}>Phiếu lương (PIN)</Text>
              <Text style={[styles.tileDesc, { color: colors.textSecondary }]}>
                {state.myPayslipsCount} kỳ đã phát hành
              </Text>
            </AnimatedPressable>

            {canAccessProd && (
              <AnimatedPressable
                onPress={() => router.push('/(tabs)/production')}
                style={[
                  styles.quickTile,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.surfaceBorder,
                  },
                ]}>
                <View style={[styles.tileIcon, { backgroundColor: colors.navySoft }]}>
                  <Layers size={20} color={colors.accent} />
                </View>
                <Text style={[styles.tileTitle, { color: colors.text }]}>Sản xuất May / Wash</Text>
                <Text style={[styles.tileDesc, { color: colors.textSecondary }]}>
                  Đơn hàng & Báo sản lượng
                </Text>
              </AnimatedPressable>
            )}

            {SHOW_MEAL_QR_UI && (
              <>
                <AnimatedPressable
                  onPress={() => {
                    setActiveMealTab('qr');
                    router.push('/(tabs)/meals');
                  }}
                  style={[
                    styles.quickTile,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.surfaceBorder,
                    },
                  ]}>
                  <View style={[styles.tileIcon, { backgroundColor: colors.navySoft }]}>
                    <QrCode size={20} color={colors.accent} />
                  </View>
                  <Text style={[styles.tileTitle, { color: colors.text }]}>Thẻ QR Cá nhân</Text>
                  <Text style={[styles.tileDesc, { color: colors.textSecondary }]}>
                    Quét nhận cơm tại quầy
                  </Text>
                </AnimatedPressable>

                <AnimatedPressable
                  onPress={() => {
                    setActiveMealTab('order');
                    router.push('/(tabs)/meals');
                  }}
                  style={[
                    styles.quickTile,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.surfaceBorder,
                    },
                  ]}>
                  <View style={[styles.tileIcon, { backgroundColor: colors.successSoft }]}>
                    <Utensils size={20} color={colors.successText} />
                  </View>
                  <Text style={[styles.tileTitle, { color: colors.text }]}>Đặt món tuần</Text>
                  <Text style={[styles.tileDesc, { color: colors.textSecondary }]}>
                    Đăng ký Chay / Bún &gt;48h
                  </Text>
                </AnimatedPressable>
              </>
            )}

            {canCreateOt && (
              <AnimatedPressable
                onPress={() => {
                  setOtComposerOpen(true);
                  router.push('/(tabs)/overtime');
                }}
                style={[
                  styles.quickTile,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.surfaceBorder,
                  },
                ]}>
                <View style={[styles.tileIcon, { backgroundColor: colors.warningSoft }]}>
                  <Clock3 size={20} color={colors.warning} />
                </View>
                <Text style={[styles.tileTitle, { color: colors.text }]}>Tạo đơn Tăng ca</Text>
                <Text style={[styles.tileDesc, { color: colors.textSecondary }]}>
                  Lập OT tổ · Ký xác nhận PIN
                </Text>
              </AnimatedPressable>
            )}

            {SHOW_MEAL_QR_UI && canScanMeal && (
              <AnimatedPressable
                onPress={() => {
                  setActiveMealTab('scanner');
                  router.push('/(tabs)/meals');
                }}
                style={[
                  styles.quickTile,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.surfaceBorder,
                  },
                ]}>
                <View style={[styles.tileIcon, { backgroundColor: colors.navySoft }]}>
                  <ScanLine size={20} color={colors.accent} />
                </View>
                <Text style={[styles.tileTitle, { color: colors.text }]}>Quầy quét QR</Text>
                <Text style={[styles.tileDesc, { color: colors.textSecondary }]}>
                  Phát món & chặn quét trùng
                </Text>
              </AnimatedPressable>
            )}

            {SHOW_MEAL_QR_UI && canViewMealReport && (
              <AnimatedPressable
                onPress={() => {
                  setActiveMealTab('report');
                  router.push('/(tabs)/meals');
                }}
                style={[
                  styles.quickTile,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.surfaceBorder,
                  },
                ]}>
                <View style={[styles.tileIcon, { backgroundColor: colors.successSoft }]}>
                  <BarChart3 size={20} color={colors.successText} />
                </View>
                <Text style={[styles.tileTitle, { color: colors.text }]}>Báo cơm & Báo cáo</Text>
                <Text style={[styles.tileDesc, { color: colors.textSecondary }]}>
                  Thống kê suất ăn bộ phận
                </Text>
              </AnimatedPressable>
            )}

            {isAdmin && (
              <AnimatedPressable
                onPress={() => router.push('/(tabs)/admin')}
                style={[
                  styles.quickTile,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.surfaceBorder,
                  },
                ]}>
                <View style={[styles.tileIcon, { backgroundColor: colors.slateSoft }]}>
                  <UsersRound size={20} color={colors.accent} />
                </View>
                <Text style={[styles.tileTitle, { color: colors.text }]}>Quản lý Nhân sự</Text>
                <Text style={[styles.tileDesc, { color: colors.textSecondary }]}>
                  {state.employees.length} NV · {state.positions.length} vị trí
                </Text>
              </AnimatedPressable>
            )}
          </View>
        </View>
      </ScrollView>

      <PositionDetailModal
        visible={Boolean(detailTarget)}
        item={detailTarget}
        onClose={() => setDetailTarget(null)}
      />
      <NotificationsModal visible={notifyOpen} onClose={() => setNotifyOpen(false)} />
      <MyPayslipsModal visible={payslipOpen} onClose={() => setPayslipOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    gap: 14,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  positionCard: {
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  empInfoGrid: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
    gap: 4,
  },
  empInfoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  empInfoKey: { width: 72, fontSize: 12, fontWeight: '700' },
  empInfoVal: { flex: 1, fontSize: 13, fontWeight: '700' },
  posHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  posHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  posCardTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  adminShortcutPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  adminShortcutText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  activePosBox: {
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  activePosLeft: {
    flex: 1,
    gap: 3,
  },
  activePosLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  activePosName: {
    fontSize: 15,
    fontWeight: '800',
  },
  activePosMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  locRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  locText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  multiPosWrap: {
    gap: 7,
  },
  multiPosHint: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  posChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  posChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    gap: 1,
    maxWidth: '100%',
  },
  posChipTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  posChipSub: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  heroCard: {
    borderRadius: 20,
    borderCurve: 'continuous',
    padding: 18,
    gap: 10,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroBadgeText: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  counterPill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  counterPillText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  heroDish: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  heroSub: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 12.5,
    fontWeight: '500',
  },
  heroActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  heroPrimaryBtn: {
    flex: 1,
    minHeight: 44,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  heroPrimaryText: {
    color: '#0F3D6E',
    fontSize: 13,
    fontWeight: '800',
  },
  heroSecondaryBtn: {
    flex: 1,
    minHeight: 44,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 12,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  heroSecondaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  sectionCard: {
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  linkPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  linkPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  statGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  statBox: {
    flex: 1,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 2,
  },
  statNum: {
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  latestOtRow: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  latestOtTextCol: {
    flex: 1,
    gap: 2,
  },
  latestOtTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  latestOtSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  quickSection: {
    gap: 10,
  },
  quickHeading: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickTile: {
    width: '48.2%',
    flexGrow: 1,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 14,
    gap: 6,
    minHeight: 108,
  },
  tileIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  tileTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  tileDesc: {
    fontSize: 11.5,
    fontWeight: '500',
  },
});

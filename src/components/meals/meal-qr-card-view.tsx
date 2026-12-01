import { CreditCard, ScanLine, Utensils } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AnimatedPressable } from '@/components/animated-pressable';
import { BrandLogo } from '@/components/brand-logo';
import { QrBadge } from '@/components/qr-badge';
import { portalApi } from '@/core/api/endpoints';
import { formatIsoDate, MEAL_SHIFTS } from '@/core/data/seed';
import { buildQrPayload, getCategoryLabel, resolveEmployeeMeal } from '@/core/rules/meal-rules';
import { useAppStore } from '@/core/stores/app-store';
import { MealShiftId, ResolvedMealInfo } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';

interface MealQrCardViewProps {
  onJumpToScan: (payload: string, shiftId: MealShiftId) => void;
}

export function MealQrCardView({ onJumpToScan }: MealQrCardViewProps) {
  const { colors, isDark } = useAppTheme();
  const { state, currentEmployee, activeAssignment, hasPermission } = useAppStore();
  const [shiftId, setShiftId] = useState<MealShiftId>(currentEmployee?.defaultShift ?? 'noon');
  const [remoteResolved, setRemoteResolved] = useState<ResolvedMealInfo | null>(null);

  const emp = currentEmployee;
  const canScan = hasPermission('meal:scan');
  const todayIso = state.serverToday || formatIsoDate(new Date());

  useEffect(() => {
    if (!emp) return;
    let active = true;
    portalApi
      .getResolvedMeal(todayIso, shiftId)
      .then((res) => {
        if (active) setRemoteResolved(res);
      })
      .catch(() => {
        if (active) setRemoteResolved(null);
      });
    return () => {
      active = false;
    };
  }, [emp, todayIso, shiftId, state.mealSelections]);

  if (!emp) return null;

  const fallbackResolved = resolveEmployeeMeal(
    emp.code,
    todayIso,
    shiftId,
    state.menus,
    state.mealSelections
  );
  const resolved = remoteResolved ?? fallbackResolved;
  const qrPayload = remoteResolved?.qrPayload ?? buildQrPayload(emp, todayIso, shiftId);

  return (
    <View style={styles.container}>
      {/* Shift Selector */}
      <View style={styles.shiftRow}>
        {MEAL_SHIFTS.map((s) => {
          const active = s.id === shiftId;
          return (
            <AnimatedPressable
              key={s.id}
              onPress={() => setShiftId(s.id)}
              style={[
                styles.shiftBtn,
                {
                  backgroundColor: active ? colors.navy : colors.surface,
                  borderColor: active ? colors.navy : colors.surfaceBorder,
                },
              ]}>
              <Text style={[styles.shiftText, { color: active ? colors.onNavy : colors.text }]}>
                {s.shortLabel}
              </Text>
            </AnimatedPressable>
          );
        })}
      </View>

      {/* Navy Digital QR Card (uses Sky Blue + dark logo in dark mode, Navy + white logo in light mode) */}
      <View
        style={[
          styles.navyCard,
          {
            backgroundColor: isDark ? colors.navy : '#0F3D6E',
          },
        ]}>
        <View style={styles.cardHeader}>
          <BrandLogo
            size={36}
            showWordmark
            forceLightForeground={!isDark}
            forceDarkForeground={isDark}
            compact
            subtitle="Thẻ nhận suất ăn điện tử"
          />
          <View style={[styles.rfidChip, { backgroundColor: colors.onNavyOverlay }]}>
            <CreditCard size={13} color={colors.onNavy} />
            <Text style={[styles.rfidChipText, { color: colors.onNavy }]}>QR / RFID</Text>
          </View>
        </View>

        <View style={styles.qrStage}>
          <QrBadge value={qrPayload} size={172} fgColor="#0A2B4F" bgColor="#FFFFFF" />
          <Text style={[styles.qrCaption, { color: colors.onNavy }]} selectable>
            MÃ QUÉT: {emp.code} · THẺ TỪ: {emp.cardUid}
          </Text>
        </View>

        <View style={[styles.empMetaGrid, { borderTopColor: colors.onNavyOverlay }]}>
          <View style={styles.empMetaItem}>
            <Text style={[styles.empMetaLabel, { color: colors.onNavyMuted }]}>Họ và tên</Text>
            <Text style={[styles.empMetaVal, { color: colors.onNavy }]}>{emp.name}</Text>
          </View>
          <View style={styles.empMetaItem}>
            <Text style={[styles.empMetaLabel, { color: colors.onNavyMuted }]}>Vị trí công việc</Text>
            <Text style={[styles.empMetaVal, { color: colors.onNavy }]}>
              {activeAssignment?.position.name ?? emp.department}
            </Text>
          </View>
        </View>
      </View>

      {/* Today's Assigned Meal & Counter */}
      <View
        style={[
          styles.mealBox,
          {
            backgroundColor: colors.surface,
            borderColor: colors.surfaceBorder,
          },
        ]}>
        <View style={styles.mealBoxHeader}>
          <View style={styles.mealTitleWrap}>
            <Utensils size={16} color={colors.accent} />
            <Text style={[styles.mealTitle, { color: colors.text }]}>
              Suất ăn của bạn ({MEAL_SHIFTS.find((m) => m.id === shiftId)?.shortLabel})
            </Text>
          </View>
          <View
            style={[
              styles.counterBadge,
              {
                backgroundColor: colors.successSoft,
                borderWidth: isDark ? 1 : 0,
                borderColor: colors.successText,
              },
            ]}>
            <Text style={[styles.counterBadgeText, { color: colors.onSoftSuccess }]}>
              Quầy số {resolved.counter}
            </Text>
          </View>
        </View>

        <Text style={[styles.dishBig, { color: colors.accent }]}>{resolved.dishName}</Text>
        <Text style={[styles.dishNote, { color: colors.textSecondary }]}>
          {getCategoryLabel(resolved.category)} ·{' '}
          {resolved.isAutoDefault ? 'Gán tự động (không cần ĐK trước)' : 'Đã đăng ký trước ≥48h'}
        </Text>

        {canScan && (
          <AnimatedPressable
            onPress={() => onJumpToScan(qrPayload, shiftId)}
            style={[styles.testScanBtn, { backgroundColor: colors.navy }]}>
            <ScanLine size={18} color={colors.onNavy} />
            <Text style={[styles.testScanText, { color: colors.onNavy }]}>
              Test quét mã QR này tại Quầy ngay
            </Text>
          </AnimatedPressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  shiftRow: {
    flexDirection: 'row',
    gap: 8,
  },
  shiftBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shiftText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  navyCard: {
    borderRadius: 22,
    borderCurve: 'continuous',
    padding: 18,
    gap: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rfidChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  rfidChipText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  qrStage: {
    alignItems: 'center',
    gap: 10,
  },
  qrCaption: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  empMetaGrid: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.22)',
    paddingTop: 12,
    flexDirection: 'row',
    gap: 12,
  },
  empMetaItem: {
    flex: 1,
    gap: 2,
  },
  empMetaLabel: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 11,
    fontWeight: '600',
  },
  empMetaVal: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  mealBox: {
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 16,
    gap: 8,
  },
  mealBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mealTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mealTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  counterBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  counterBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  dishBig: {
    fontSize: 18,
    fontWeight: '800',
  },
  dishNote: {
    fontSize: 12,
    fontWeight: '500',
  },
  testScanBtn: {
    minHeight: 48,
    borderRadius: 12,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  testScanText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
});

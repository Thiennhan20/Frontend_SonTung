import { FileSpreadsheet, Minus, Plus, Share2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { Platform, Share, StyleSheet, Text, View } from 'react-native';

import { AnimatedPressable } from '@/components/animated-pressable';
import { portalApi } from '@/core/api/endpoints';
import { formatIsoDate } from '@/core/data/seed';
import { useAppStore } from '@/core/stores/app-store';
import { MealShiftId } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

export function MealReportView() {
  const { colors, isDark } = useAppTheme();
  const { state, updateShiftPlanCount, showToast } = useAppStore();

  const todayIso = state.serverToday || formatIsoDate(new Date());
  const todayPlan = state.shiftPlans.find((p) => p.date === todayIso) ?? state.shiftPlans[0];
  const totalDay = todayPlan ? todayPlan.noon + todayPlan.afternoon + todayPlan.night : 0;
  const [busyStepKey, setBusyStepKey] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const totals = state.departmentStats.reduce(
    (acc, d) => ({
      planned: acc.planned + d.plannedCount,
      savory: acc.savory + d.savoryCount,
      noodle: acc.noodle + d.noodleCount,
      veg: acc.veg + d.vegCount,
      scanned: acc.scanned + d.scannedCount,
    }),
    { planned: 0, savory: 0, noodle: 0, veg: 0, scanned: 0 }
  );

  const adjustShift = async (shiftId: MealShiftId, delta: number) => {
    if (!todayPlan || busyStepKey) return;
    haptics.light();
    const key = `${shiftId}:${delta < 0 ? 'dec' : 'inc'}`;
    setBusyStepKey(key);
    try {
      await updateShiftPlanCount(todayPlan.date, shiftId, todayPlan[shiftId] + delta);
    } finally {
      setBusyStepKey(null);
    }
  };

  const handleExportReport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const csv = await portalApi.exportMealReportCsv();
      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof Blob !== 'undefined') {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `bao-cao-doi-soat-${todayIso}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        showToast('Đã tải báo cáo CSV từ máy chủ', 'success');
        return;
      }
      await Share.share({
        title: `bao-cao-doi-soat-${todayIso}.csv`,
        message: csv,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không tải được báo cáo CSV.';
      showToast('Xuất báo cáo thất bại', 'error', message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Step 1B: Daily Planned Counts */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.surfaceBorder,
          },
        ]}>
        <View style={styles.cardHeader}>
          <View>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Điền SL Báo cơm hôm nay
            </Text>
            <Text style={[styles.cardSub, { color: colors.textSecondary }]}>
              Nhân sự Sơn Tùng điều chỉnh dự kiến theo từng ca
            </Text>
          </View>
          <View
            style={[
              styles.totalBadge,
              {
                backgroundColor: colors.navySoft,
                borderWidth: isDark ? 1 : 0,
                borderColor: colors.accent,
              },
            ]}>
            <Text style={[styles.totalBadgeText, { color: colors.onSoftNavy }]}>
              {totalDay} suất
            </Text>
          </View>
        </View>

        {todayPlan &&
          ([
            { id: 'noon', label: 'Ca 1 (Trưa 11:30)', value: todayPlan.noon },
            { id: 'afternoon', label: 'Ca 2 (Chiều 16:30)', value: todayPlan.afternoon },
            { id: 'night', label: 'Ca 3 (Đêm 21:30)', value: todayPlan.night },
          ] as { id: MealShiftId; label: string; value: number }[]).map((row) => (
            <View
              key={row.id}
              style={[styles.planRow, { borderTopColor: colors.surfaceBorder }]}>
              <Text style={[styles.planLabel, { color: colors.text }]}>{row.label}</Text>
              <View style={styles.stepper}>
                <AnimatedPressable
                  loading={busyStepKey === `${row.id}:dec`}
                  disabled={busyStepKey !== null}
                  loadingColor={colors.accent}
                  onPress={() => void adjustShift(row.id, -10)}
                  style={[styles.stepBtn, { backgroundColor: colors.surfaceElevated }]}>
                  <Minus size={15} color={colors.text} />
                </AnimatedPressable>
                <Text style={[styles.stepVal, { color: colors.accent }]}>{row.value}</Text>
                <AnimatedPressable
                  loading={busyStepKey === `${row.id}:inc`}
                  disabled={busyStepKey !== null}
                  loadingColor={colors.accent}
                  onPress={() => void adjustShift(row.id, 10)}
                  style={[styles.stepBtn, { backgroundColor: colors.navySoft }]}>
                  <Plus size={15} color={colors.accent} />
                </AnimatedPressable>
              </View>
            </View>
          ))}
      </View>

      {/* Step 4: Department Cross-tab Matrix */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.surfaceBorder,
          },
        ]}>
        <View style={styles.cardHeader}>
          <View style={styles.flexCol}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Đối soát theo Bộ phận / Xưởng
            </Text>
            <Text style={[styles.cardSub, { color: colors.textSecondary }]}>
              Tổng: {totals.planned} báo cơm · Đã quét {totals.scanned} (
              {((totals.scanned / Math.max(1, totals.planned)) * 100).toFixed(1)}%)
            </Text>
          </View>

          <AnimatedPressable
            loading={exporting}
            loadingColor="#FFFFFF"
            loadingLabel="Đang xuất..."
            loadingTextStyle={styles.exportBtnText}
            onPress={() => void handleExportReport()}
            style={[styles.exportBtn, { backgroundColor: colors.success }]}>
            <FileSpreadsheet size={15} color="#FFFFFF" />
            <Text style={styles.exportBtnText}>Xuất</Text>
            <Share2 size={13} color="#FFFFFF" />
          </AnimatedPressable>
        </View>

        {state.departmentStats.map((dept) => {
          const pct = ((dept.scannedCount / Math.max(1, dept.plannedCount)) * 100).toFixed(1);
          return (
            <View
              key={dept.department}
              style={[styles.deptRow, { borderTopColor: colors.surfaceBorder }]}>
              <View style={styles.deptTop}>
                <Text style={[styles.deptName, { color: colors.text }]} numberOfLines={1}>
                  {dept.department}
                </Text>
                <Text style={[styles.deptPct, { color: colors.successText }]}>{pct}%</Text>
              </View>
              <Text style={[styles.deptBreakdown, { color: colors.textSecondary }]}>
                Báo: {dept.plannedCount} · Mặn: {dept.savoryCount} · Bún: {dept.noodleCount} · Chay:{' '}
                {dept.vegCount} · Quét: {dept.scannedCount}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  card: {
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  flexCol: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  cardSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  totalBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  totalBadgeText: {
    fontSize: 12.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  planRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  planLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: {
    minWidth: 42,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  exportBtn: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  exportBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  deptRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    gap: 3,
  },
  deptTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  deptName: {
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  deptPct: {
    fontSize: 12.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  deptBreakdown: {
    fontSize: 11.5,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
});


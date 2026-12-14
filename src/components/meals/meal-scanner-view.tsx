import { CameraView, useCameraPermissions } from 'expo-camera';
import { useIsFocused } from 'expo-router';
import {
  AlertOctagon,
  Camera,
  CheckCircle2,
  CreditCard,
  QrCode,
  X,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { AnimatedPressable } from '@/components/animated-pressable';
import { BrandLogo } from '@/components/brand-logo';
import { portalApi } from '@/core/api/endpoints';
import { formatIsoDate, MEAL_SHIFTS } from '@/core/data/seed';
import { useAppStore } from '@/core/stores/app-store';
import { CounterNumber, MealScanSummary, MealShiftId } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

const COUNTER_FILTERS: { value: CounterNumber | null; label: string }[] = [
  { value: null, label: 'Tất cả quầy' },
  { value: 1, label: 'Quầy 1 · Mặn' },
  { value: 2, label: 'Quầy 2 · Bún' },
  { value: 3, label: 'Quầy 3 · Chay' },
];

export function MealScannerView() {
  const { colors, isDark } = useAppTheme();
  const { state, lastScanResult, scanMealQr } = useAppStore();
  const reducedMotion = useReducedMotion();
  const isFocused = useIsFocused();

  const [shiftId, setShiftId] = useState<MealShiftId>(lastScanResult?.shiftId ?? 'noon');
  const [selectedCounter, setSelectedCounter] = useState<CounterNumber | null>(null);
  const [scanSummary, setScanSummary] = useState<MealScanSummary | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraLocked, setCameraLocked] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();

  const laserY = useSharedValue(0);
  const resultShake = useSharedValue(0);
  const resultScale = useSharedValue(1);

  const todayIso = state.serverToday || formatIsoDate(new Date());

  useEffect(() => {
    let active = true;
    portalApi
      .getScanSummary(shiftId, todayIso)
      .then((res) => {
        if (active) setScanSummary(res);
      })
      .catch(() => {
        // Keep fallback values on error
      });
    return () => {
      active = false;
    };
  }, [shiftId, todayIso, lastScanResult]);

  useEffect(() => {
    if (reducedMotion || !isFocused) {
      cancelAnimation(laserY);
      laserY.set(0);
      return;
    }
    laserY.set(
      withRepeat(
        withSequence(
          withTiming(76, { duration: 1200, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 1200, easing: Easing.inOut(Easing.quad) })
        ),
        -1,
        false
      )
    );
    return () => {
      cancelAnimation(laserY);
    };
  }, [isFocused, laserY, reducedMotion]);

  const executeScan = async (raw: string, targetShift: MealShiftId, source: 'QR' | 'RFID') => {
    if (scanning) return;
    setScanning(true);
    try {
      const res = await scanMealQr(raw, targetShift, source, selectedCounter ?? undefined);

      if (res.status === 'valid') {
        haptics.success();
        if (!reducedMotion) {
          resultScale.set(
            withSequence(
              withTiming(0.98, { duration: 60 }),
              withTiming(1, { duration: 140, easing: Easing.out(Easing.cubic) })
            )
          );
        }
      } else {
        haptics.error();
        if (!reducedMotion) {
          resultShake.set(
            withSequence(
              withTiming(-5, { duration: 45 }),
              withTiming(5, { duration: 45 }),
              withTiming(-3, { duration: 45 }),
              withTiming(0, { duration: 45 })
            )
          );
        }
      }
    } finally {
      setScanning(false);
    }
  };

  const laserStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: laserY.value }],
  }));

  const feedbackAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: resultShake.value }, { scale: resultScale.value }],
  }));

  const todayPlan = state.shiftPlans.find((p) => p.date === todayIso) ?? state.shiftPlans[0];
  const totalPlanned = scanSummary?.planned ?? (todayPlan ? todayPlan[shiftId] : 0);
  const scannedCount =
    scanSummary?.scanned.total ??
    state.scanLogs.filter((l) => l.status === 'valid' && l.shiftId === shiftId).length;
  const remaining = scanSummary?.remaining.total ?? Math.max(0, totalPlanned - scannedCount);
  const progressPct = Math.min(100, Math.round((scannedCount / Math.max(1, totalPlanned)) * 100));
  const activeShiftLabel = (
    MEAL_SHIFTS.find((m) => m.id === shiftId)?.shortLabel ?? 'Ca Trưa'
  ).toUpperCase();

  const openCameraScanner = async () => {
    if (Platform.OS === 'web') {
      if (manualInput.trim()) executeScan(manualInput.trim(), shiftId, 'QR');
      return;
    }
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) return;
    }
    setCameraLocked(false);
    setCameraOpen(true);
  };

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
                styles.shiftChip,
                {
                  backgroundColor: active ? colors.navy : colors.surface,
                  borderColor: active ? colors.navy : colors.surfaceBorder,
                },
              ]}>
              <Text style={[styles.shiftChipText, { color: active ? colors.onNavy : colors.text }]}>
                {s.shortLabel}
              </Text>
            </AnimatedPressable>
          );
        })}
      </View>

      {/* Counter Filter Selector (wrong_counter check) */}
      <View style={styles.simChipsWrap}>
        {COUNTER_FILTERS.map((c) => {
          const active = c.value === selectedCounter;
          return (
            <AnimatedPressable
              key={String(c.value ?? 'all')}
              onPress={() => setSelectedCounter(c.value)}
              style={[
                styles.simChip,
                {
                  backgroundColor: active ? colors.navySoft : colors.surface,
                  borderColor: active ? colors.accent : colors.surfaceBorder,
                },
              ]}>
              <Text
                style={[
                  styles.simChipText,
                  { color: active ? colors.onSoftNavy : colors.textSecondary },
                ]}>
                {c.label}
              </Text>
            </AnimatedPressable>
          );
        })}
      </View>

      {/* Live Counter KPI Row */}
      <View
        style={[
          styles.kpiCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.surfaceBorder,
          },
        ]}>
        <View style={styles.kpiRow}>
          <View style={styles.kpiCol}>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>
              ĐÃ NHẬN ({activeShiftLabel})
            </Text>
            <Text style={[styles.kpiValue, { color: colors.accent }]}>
              {scannedCount} / {totalPlanned} suất
            </Text>
          </View>
          <View
            style={[
              styles.remainPill,
              {
                backgroundColor: colors.warningSoft,
                borderWidth: isDark ? 1 : 0,
                borderColor: colors.warning,
              },
            ]}>
            <Text style={[styles.remainText, { color: colors.onSoftWarning }]}>
              Còn lại: {remaining}
            </Text>
          </View>
        </View>

        <View style={[styles.progressTrack, { backgroundColor: colors.surfaceElevated }]}>
          <View
            style={[
              styles.progressFill,
              { width: `${progressPct}%`, backgroundColor: colors.navy },
            ]}
          />
        </View>
      </View>

      {/* Scanner Simulation Console */}
      <View
        style={[
          styles.scannerCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.surfaceBorder,
          },
        ]}>
        <View style={styles.scannerHeader}>
          <View style={styles.scannerStage}>
            <QrCode size={42} color={colors.accent} />
            <Animated.View
              style={[styles.laserLine, { backgroundColor: colors.successText }, laserStyle]}
            />
          </View>

          <View style={styles.scannerInfo}>
            <Text style={[styles.scannerTitle, { color: colors.text }]}>
              Đầu đọc thẻ QR / RFID Quầy phát
            </Text>
            <Text style={[styles.scannerSub, { color: colors.textSecondary }]}>
              Tốc độ phản hồi &lt; 0.5s · Tự động khóa quét trùng 2 lần/ca
            </Text>
          </View>
        </View>

        <View style={styles.inputRow}>
          <TextInput
            value={manualInput}
            onChangeText={setManualInput}
            placeholder="Nhập mã NV hoặc UID thẻ..."
            placeholderTextColor={colors.textMuted}
            autoCapitalize="characters"
            style={[
              styles.codeInput,
              {
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.surfaceBorder,
                color: colors.text,
              },
            ]}
          />
          <AnimatedPressable
            loading={scanning}
            loadingColor={colors.onNavy}
            loadingLabel="Đang quét..."
            loadingTextStyle={[styles.scanNowText, { color: colors.onNavy }]}
            onPress={() => void executeScan(manualInput, shiftId, 'RFID')}
            style={[styles.scanNowBtn, { backgroundColor: colors.navy }]}>
            <CreditCard size={16} color={colors.onNavy} />
            <Text style={[styles.scanNowText, { color: colors.onNavy }]}>Quét thẻ</Text>
          </AnimatedPressable>
        </View>

        {Platform.OS !== 'web' && (
          <AnimatedPressable
            onPress={openCameraScanner}
            style={[
              styles.cameraBtn,
              {
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.accent,
              },
            ]}>
            <Camera size={16} color={colors.accent} />
            <Text style={[styles.cameraBtnText, { color: colors.accent }]}>
              Mở Camera quét mã QR thật (trên điện thoại)
            </Text>
          </AnimatedPressable>
        )}
      </View>

      {/* Scan Result Display */}
      {lastScanResult && (
        <Animated.View
          key={lastScanResult.nonce ?? lastScanResult.timeText}
          entering={reducedMotion ? undefined : FadeIn.duration(180)}
          style={[
            styles.resultCard,
            {
              backgroundColor:
                lastScanResult.status === 'valid'
                  ? colors.successSoft
                  : lastScanResult.status === 'wrong_counter'
                    ? colors.warningSoft
                    : colors.dangerSoft,
              borderColor:
                lastScanResult.status === 'valid'
                  ? colors.successText
                  : lastScanResult.status === 'wrong_counter'
                    ? colors.warning
                    : colors.dangerText,
            },
            feedbackAnimStyle,
          ]}>
          <View style={styles.resultTop}>
            {lastScanResult.status === 'valid' ? (
              <CheckCircle2 size={22} color={colors.successText} />
            ) : (
              <AlertOctagon
                size={22}
                color={
                  lastScanResult.status === 'wrong_counter' ? colors.warning : colors.dangerText
                }
              />
            )}
            <Text
              style={[
                styles.resultBannerText,
                {
                  color:
                    lastScanResult.status === 'valid'
                      ? colors.onSoftSuccess
                      : lastScanResult.status === 'wrong_counter'
                        ? colors.onSoftWarning
                        : colors.onSoftDanger,
                },
              ]}>
              {lastScanResult.message}
            </Text>
          </View>

          {lastScanResult.dishName ? (
            <Text style={[styles.dishHero, { color: colors.text }]} selectable>
              {lastScanResult.dishName.toUpperCase()}
            </Text>
          ) : null}

          {lastScanResult.employee ? (
            <View style={styles.resultMetaRow}>
              <Text style={[styles.resultMeta, { color: colors.textSecondary }]}>
                {lastScanResult.employee.name} ({lastScanResult.employee.code}) ·{' '}
                {lastScanResult.employee.department}
              </Text>
              <Text style={[styles.resultCounter, { color: colors.accent }]}>
                Quầy {lastScanResult.counter} · {lastScanResult.timeText}
              </Text>
            </View>
          ) : null}
        </Animated.View>
      )}

      {/* Real-time Stream History */}
      <View
        style={[
          styles.historyCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.surfaceBorder,
          },
        ]}>
        <Text style={[styles.historyTitle, { color: colors.text }]}>
          Lịch sử quét thẻ gần nhất ({state.scanLogs.length})
        </Text>
        {state.scanLogs.slice(0, 6).map((log) => (
          <View
            key={log.id}
            style={[styles.historyRow, { borderTopColor: colors.surfaceBorder }]}>
            <View style={styles.historyLeft}>
              <Text style={[styles.historyEmp, { color: colors.text }]}>
                {log.timeText} · {log.employeeCode} {log.employeeName}
              </Text>
              <Text style={[styles.historyDish, { color: colors.textSecondary }]}>
                {log.dishName} · Quầy {log.counter} ({log.source})
              </Text>
            </View>
            <View
              style={[
                styles.historyBadge,
                {
                  backgroundColor:
                    log.status === 'valid' ? colors.successSoft : colors.dangerSoft,
                  borderWidth: isDark ? 1 : 0,
                  borderColor: log.status === 'valid' ? colors.successText : colors.dangerText,
                },
              ]}>
              <Text
                style={[
                  styles.historyBadgeText,
                  { color: log.status === 'valid' ? colors.onSoftSuccess : colors.onSoftDanger },
                ]}>
                {log.status === 'valid' ? 'Đã phát' : 'Bị chặn'}
              </Text>
            </View>
          </View>
        ))}
      </View>

      {/* Camera Modal */}
      <Modal visible={cameraOpen} animationType="slide" onRequestClose={() => setCameraOpen(false)}>
        <View style={styles.cameraModal}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => {
              if (cameraLocked) return;
              setCameraLocked(true);
              setCameraOpen(false);
              executeScan(data, shiftId, 'QR');
            }}
          />
          <View style={styles.cameraOverlay}>
            <View style={styles.cameraTopBar}>
              <BrandLogo
                size={28}
                showWordmark
                forceLightForeground
                compact
                subtitle="Quét mã QR suất ăn"
              />
              <Pressable onPress={() => setCameraOpen(false)} style={styles.closeCamBtn}>
                <X size={20} color="#FFFFFF" />
                <Text style={styles.closeCamText}>Đóng</Text>
              </Pressable>
            </View>
            <View style={styles.camFrame} />
            <Text style={styles.camHint}>Đưa mã QR trên Thẻ nhân viên vào khung hình</Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  shiftRow: {
    flexDirection: 'row',
    gap: 8,
  },
  shiftChip: {
    flex: 1,
    minHeight: 42,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shiftChipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  kpiCard: {
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  kpiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kpiCol: {
    gap: 2,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  kpiValue: {
    fontSize: 19,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  remainPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  remainText: {
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  scannerCard: {
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  scannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  scannerStage: {
    width: 78,
    height: 78,
    borderRadius: 16,
    backgroundColor: 'rgba(15,61,110,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  laserLine: {
    position: 'absolute',
    top: 2,
    left: 8,
    right: 8,
    height: 2.5,
    borderRadius: 2,
  },
  scannerInfo: {
    flex: 1,
    gap: 3,
  },
  scannerTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  scannerSub: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  codeInput: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: '700',
  },
  scanNowBtn: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scanNowText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  simChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  simChip: {
    minHeight: 38,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
  },
  simChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  cameraBtn: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  cameraBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  resultCard: {
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    padding: 16,
    gap: 8,
  },
  resultTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resultBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
  },
  dishHero: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  resultMetaRow: {
    gap: 2,
  },
  resultMeta: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  resultCounter: {
    fontSize: 12,
    fontWeight: '700',
  },
  historyCard: {
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  historyTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  historyRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  historyLeft: {
    flex: 1,
    gap: 2,
  },
  historyEmp: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  historyDish: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  historyBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  historyBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cameraModal: {
    flex: 1,
    backgroundColor: '#000000',
  },
  cameraOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 20,
  },
  cameraTopBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: 'rgba(11,20,34,0.72)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
  },
  closeCamBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  closeCamText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  camFrame: {
    width: 220,
    height: 220,
    borderRadius: 22,
    borderWidth: 3,
    borderColor: '#22C55E',
  },
  camHint: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '600',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
});

import { Banknote, CheckCircle2, Lock, MessageSquareWarning, RefreshCw, Unlock, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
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
import { ApiError } from '@/core/api/client';
import { portalApi } from '@/core/api/endpoints';
import { useAppStore } from '@/core/stores/app-store';
import { Payslip } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

function fmtVnd(amount = 0): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`;
}

export function MyPayslipsModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {visible ? <MyPayslipsModalInner onClose={onClose} /> : null}
    </Modal>
  );
}

function MyPayslipsModalInner({ onClose }: { onClose: () => void }) {
  const { colors } = useAppTheme();
  const { showToast } = useAppStore();
  const insets = useSafeAreaInsets();

  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [loading, setLoading] = useState(true);
  const [pinTarget, setPinTarget] = useState<Payslip | null>(null);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [unlockedMap, setUnlockedMap] = useState<Record<string, Payslip>>({});
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});
  const [unlocking, setUnlocking] = useState(false);
  const [confirmingKey, setConfirmingKey] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await portalApi.getMyPayslips();
      setPayslips(res.payslips);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    portalApi
      .getMyPayslips()
      .then((res) => {
        if (active) setPayslips(res.payslips);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleUnlock = async () => {
    if (!pinTarget || unlocking) return;
    setPinError('');
    setUnlocking(true);
    try {
      const res = await portalApi.unlockMyPayslip(pinTarget.id, pin);
      haptics.success();
      setUnlockedMap((prev) => ({ ...prev, [res.payslip.id]: res.payslip }));
      setPinTarget(null);
      setPin('');
    } catch (err) {
      haptics.error();
      setPinError(err instanceof ApiError ? err.message : 'Mã PIN không đúng.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleConfirm = async (p: Payslip, withFeedback = false) => {
    if (confirmingKey) return;
    const key = `${p.id}:${withFeedback ? 'feedback' : 'confirm'}`;
    setConfirmingKey(key);
    try {
      const feedback = withFeedback ? (feedbackMap[p.id] ?? '').trim() : '';
      const res = await portalApi.confirmMyPayslip(p.id, {
        confirmed: !withFeedback,
        feedback,
      });
      haptics.success();
      setUnlockedMap((prev) => ({ ...prev, [res.payslip.id]: res.payslip }));
      setPayslips((prev) => prev.map((x) => (x.id === res.payslip.id ? res.payslip : x)));
      showToast(res.message, 'success');
    } catch (err) {
      showToast('Gửi phản hồi thất bại', 'error', err instanceof ApiError ? err.message : 'Lỗi.');
    } finally {
      setConfirmingKey(null);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <View
          style={[
            styles.header,
            {
              paddingTop: insets.top + 10,
              backgroundColor: colors.surface,
              borderBottomColor: colors.surfaceBorder,
            },
          ]}>
          <View style={styles.brand}>
            <BrandLogo size={26} />
            <Text style={[styles.title, { color: colors.text }]}>Phiếu lương của bạn</Text>
          </View>
          <View style={styles.headerRight}>
            <AnimatedPressable onPress={() => void loadList()}>
              {loading ? <ActivityIndicator size="small" color={colors.accent} /> : <RefreshCw size={16} color={colors.accent} />}
            </AnimatedPressable>
            <Pressable onPress={onClose} hitSlop={10}>
              <X size={20} color={colors.text} />
            </Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
          {loading && payslips.length === 0 ? (
            <View style={[styles.emptyBox, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
              <ActivityIndicator size="small" color={colors.accent} />
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                Đang tải phiếu lương của bạn...
              </Text>
            </View>
          ) : payslips.length === 0 ? (
            <View style={[styles.emptyBox, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
              <Banknote size={28} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                Chưa có kỳ phiếu lương nào được phát hành.
              </Text>
            </View>
          ) : (
            payslips.map((summary) => {
              const full = unlockedMap[summary.id];
              const p = full ?? summary;
              const isUnlocked = Boolean(full && !full.locked);

              return (
                <View
                  key={p.id}
                  style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
                  <View style={styles.cardTop}>
                    <View>
                      <Text style={[styles.monthTitle, { color: colors.text }]}>
                        Phiếu lương tháng {p.periodMonth}
                      </Text>
                      <Text style={[styles.metaSub, { color: colors.textSecondary }]}>
                        Sản lượng: {p.productionQty} sp · Tăng ca: {p.otHours}h ({p.otCount} phiếu)
                      </Text>
                    </View>
                    {p.workerConfirmed ? (
                      <View style={[styles.badge, { backgroundColor: colors.successSoft }]}>
                        <Text style={[styles.badgeText, { color: colors.onSoftSuccess }]}>Đã xác nhận</Text>
                      </View>
                    ) : (
                      <View style={[styles.badge, { backgroundColor: colors.warningSoft }]}>
                        <Text style={[styles.badgeText, { color: colors.onSoftWarning }]}>Chờ xác nhận</Text>
                      </View>
                    )}
                  </View>

                  {!isUnlocked ? (
                    <AnimatedPressable
                      onPress={() => {
                        setPinTarget(p);
                        setPin('');
                        setPinError('');
                      }}
                      style={[styles.unlockBtn, { backgroundColor: colors.navy }]}>
                      <Lock size={15} color="#FFFFFF" />
                      <Text style={styles.unlockBtnText}>Nhập mã PIN để xem chi tiết lương</Text>
                    </AnimatedPressable>
                  ) : (
                    <View style={styles.detailWrap}>
                      <View style={[styles.netBox, { backgroundColor: colors.navySoft, borderColor: colors.accent }]}>
                        <View style={styles.netHeader}>
                          <Unlock size={15} color={colors.accent} />
                          <Text style={[styles.netLabel, { color: colors.onSoftNavy }]}>Thực lãnh tạm tính</Text>
                        </View>
                        <Text style={[styles.netValue, { color: colors.accent }]}>{fmtVnd(p.netSalary)}</Text>
                      </View>

                      <View style={[styles.rowsBox, { backgroundColor: colors.surfaceElevated }]}>
                        <View style={styles.kvRow}>
                          <Text style={[styles.kText, { color: colors.textSecondary }]}>Lương cơ bản</Text>
                          <Text style={[styles.vText, { color: colors.text }]}>{fmtVnd(p.baseSalary)}</Text>
                        </View>
                        <View style={styles.kvRow}>
                          <Text style={[styles.kText, { color: colors.textSecondary }]}>Phụ cấp</Text>
                          <Text style={[styles.vText, { color: colors.text }]}>{fmtVnd(p.allowance)}</Text>
                        </View>
                        <View style={styles.kvRow}>
                          <Text style={[styles.kText, { color: colors.textSecondary }]}>
                            Tiền sản phẩm ({p.productionQty} sp)
                          </Text>
                          <Text style={[styles.vText, { color: colors.successText }]}>
                            +{fmtVnd(p.productionAmount)}
                          </Text>
                        </View>
                        <View style={styles.kvRow}>
                          <Text style={[styles.kText, { color: colors.textSecondary }]}>
                            Tiền tăng ca ({p.otHours}h)
                          </Text>
                          <Text style={[styles.vText, { color: colors.successText }]}>+{fmtVnd(p.otAmount)}</Text>
                        </View>
                        {(p.bonus ?? 0) > 0 && (
                          <View style={styles.kvRow}>
                            <Text style={[styles.kText, { color: colors.textSecondary }]}>Thưởng</Text>
                            <Text style={[styles.vText, { color: colors.successText }]}>+{fmtVnd(p.bonus)}</Text>
                          </View>
                        )}
                        {(p.deduction ?? 0) > 0 && (
                          <View style={styles.kvRow}>
                            <Text style={[styles.kText, { color: colors.textSecondary }]}>Khấu trừ</Text>
                            <Text style={[styles.vText, { color: colors.dangerText }]}>-{fmtVnd(p.deduction)}</Text>
                          </View>
                        )}
                      </View>

                      {(p.breakdown?.length ?? 0) > 0 && (
                        <View style={styles.breakdownSection}>
                          <Text style={[styles.subTitle, { color: colors.text }]}>
                            Bảng kê sản lượng công đoạn ({p.breakdown?.length})
                          </Text>
                          {p.breakdown?.map((b, idx) => (
                            <View
                              key={`${b.orderCode}-${b.operationCode}-${idx}`}
                              style={[styles.breakdownRow, { borderBottomColor: colors.surfaceBorder }]}>
                              <Text style={[styles.bLeft, { color: colors.text }]} numberOfLines={1}>
                                {b.psCode ? `PS ${b.psCode}` : b.orderCode} · {b.operationName}
                              </Text>
                              <Text style={[styles.bRight, { color: colors.textSecondary }]}>
                                {b.quantity} × {fmtVnd(b.unitPrice)} ={' '}
                                <Text style={{ fontWeight: '800', color: colors.accent }}>
                                  {fmtVnd(b.amount)}
                                </Text>
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}

                      {!p.workerConfirmed && (
                        <View style={styles.feedbackWrap}>
                          <TextInput
                            value={feedbackMap[p.id] ?? ''}
                            onChangeText={(txt) => setFeedbackMap((prev) => ({ ...prev, [p.id]: txt }))}
                            placeholder="Nếu thấy thiếu sản lượng / sai số, nhập ghi chú gửi Nhân sự..."
                            placeholderTextColor={colors.textMuted}
                            style={[
                              styles.input,
                              { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder, color: colors.text },
                            ]}
                          />
                          <View style={styles.actionRow}>
                            <AnimatedPressable
                              loading={confirmingKey === `${p.id}:feedback`}
                              disabled={confirmingKey !== null}
                              loadingColor={colors.warning}
                              loadingLabel="Đang gửi..."
                              loadingTextStyle={[styles.halfText, { color: colors.onSoftWarning }]}
                              onPress={() => void handleConfirm(p, true)}
                              style={[styles.halfBtn, { backgroundColor: colors.warningSoft }]}>
                              <MessageSquareWarning size={15} color={colors.warning} />
                              <Text style={[styles.halfText, { color: colors.onSoftWarning }]}>Báo sai sót</Text>
                            </AnimatedPressable>
                            <AnimatedPressable
                              loading={confirmingKey === `${p.id}:confirm`}
                              disabled={confirmingKey !== null}
                              loadingColor={colors.successText}
                              loadingLabel="Đang xác nhận..."
                              loadingTextStyle={[styles.halfText, { color: colors.onSoftSuccess }]}
                              onPress={() => void handleConfirm(p, false)}
                              style={[styles.halfBtn, { backgroundColor: colors.successSoft }]}>
                              <CheckCircle2 size={15} color={colors.successText} />
                              <Text style={[styles.halfText, { color: colors.onSoftSuccess }]}>Xác nhận đúng</Text>
                            </AnimatedPressable>
                          </View>
                        </View>
                      )}
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>

        <Modal visible={Boolean(pinTarget)} transparent animationType="fade" onRequestClose={() => setPinTarget(null)}>
          <View style={styles.pinBackdrop}>
            <View style={[styles.pinCard, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
              <Text style={[styles.monthTitle, { color: colors.text }]}>
                Mở khóa phiếu lương {pinTarget?.periodMonth}
              </Text>
              <Text style={[styles.metaSub, { color: colors.textSecondary }]}>
                Nhập mã PIN cá nhân để bảo mật thông tin lương
              </Text>
              <TextInput
                value={pin}
                onChangeText={setPin}
                secureTextEntry
                keyboardType="number-pad"
                placeholder="Nhập mã PIN..."
                placeholderTextColor={colors.textMuted}
                autoFocus
                style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder, color: colors.text }]}
              />
              {pinError ? <Text style={[styles.errText, { color: colors.dangerText }]}>{pinError}</Text> : null}
              <View style={styles.actionRow}>
                <AnimatedPressable
                  disabled={unlocking}
                  onPress={() => setPinTarget(null)}
                  style={[styles.halfBtn, { backgroundColor: colors.danger }]}>
                  <Text style={styles.unlockBtnText}>Hủy</Text>
                </AnimatedPressable>
                <AnimatedPressable
                  loading={unlocking}
                  loadingColor="#FFFFFF"
                  loadingLabel="Đang mở..."
                  loadingTextStyle={styles.unlockBtnText}
                  onPress={() => void handleUnlock()}
                  style={[styles.halfBtn, { backgroundColor: colors.navy }]}>
                  <Text style={styles.unlockBtnText}>Mở xem</Text>
                </AnimatedPressable>
              </View>
            </View>
          </View>
        </Modal>
      </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  title: { fontSize: 16, fontWeight: '800' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  body: { padding: 16, gap: 12, maxWidth: 680, width: '100%', alignSelf: 'center' },
  emptyBox: { borderRadius: 16, borderWidth: 1, padding: 28, alignItems: 'center', gap: 10 },
  emptyText: { fontSize: 13.5, fontWeight: '600' },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  monthTitle: { fontSize: 15.5, fontWeight: '800' },
  metaSub: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  unlockBtn: { minHeight: 42, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  unlockBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  detailWrap: { gap: 10 },
  netBox: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 3 },
  netHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  netLabel: { fontSize: 12, fontWeight: '700' },
  netValue: { fontSize: 22, fontWeight: '900' },
  rowsBox: { borderRadius: 12, padding: 12, gap: 7 },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kText: { fontSize: 12.5, fontWeight: '600' },
  vText: { fontSize: 13, fontWeight: '800' },
  breakdownSection: { gap: 6 },
  subTitle: { fontSize: 13, fontWeight: '800' },
  breakdownRow: { paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, gap: 2 },
  bLeft: { fontSize: 12.5, fontWeight: '700' },
  bRight: { fontSize: 12, fontWeight: '600' },
  feedbackWrap: { gap: 8, marginTop: 4 },
  input: { minHeight: 42, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, fontSize: 13.5, fontWeight: '600' },
  actionRow: { flexDirection: 'row', gap: 8 },
  halfBtn: { flex: 1, minHeight: 40, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  halfText: { fontSize: 12.5, fontWeight: '800' },
  pinBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 20 },
  pinCard: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 10, maxWidth: 420, width: '100%', alignSelf: 'center' },
  errText: { fontSize: 12, fontWeight: '700' },
});


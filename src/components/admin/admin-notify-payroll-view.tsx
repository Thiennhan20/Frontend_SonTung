import {
  Banknote,
  Bell,
  Calculator,
  Check,
  Download,
  Pencil,
  Send,
  Trash2,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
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
import {
  AnnouncementCategory,
  NotificationTargetType,
  Payslip,
  SentAnnouncement,
} from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';
import { saveAndShareBinaryFile } from '@/utils/share-binary';

function fmtVnd(amount = 0): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`;
}

const sentAnnouncementsCache = new Map<string, SentAnnouncement[]>();
const payrollMonthCache = new Map<string, { payslips: Payslip[]; totalNet: number }>();
const VALID_MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

// =========================================================================
// 1. GỬI & QUẢN LÝ THÔNG BÁO NỘI BỘ (IN-APP + PUSH)
// =========================================================================
export function AdminNotificationsView() {
  const { colors } = useAppTheme();
  const { state, showToast } = useAppStore();
  const sessionCode = state.session?.employeeCode ?? '';

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('general');
  const [targetType, setTargetType] = useState<NotificationTargetType>('all');
  const [targetDept, setTargetDept] = useState('');
  const [targetFactoryId, setTargetFactoryId] = useState('');
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [isPinned, setIsPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [sentList, setSentList] = useState<SentAnnouncement[]>(
    () => (sessionCode ? sentAnnouncementsCache.get(sessionCode) ?? [] : [])
  );
  const [loadedCode, setLoadedCode] = useState<string>(() =>
    sessionCode && sentAnnouncementsCache.has(sessionCode) ? sessionCode : ''
  );

  const cachedSent = sessionCode ? sentAnnouncementsCache.get(sessionCode) : undefined;
  const displaySentList = useMemo(
    () => (loadedCode === sessionCode ? sentList : cachedSent ?? []),
    [loadedCode, sessionCode, sentList, cachedSent]
  );
  const loadingSent = Boolean(sessionCode) && loadedCode !== sessionCode && !cachedSent;

  const loadSent = useCallback(async () => {
    if (!sessionCode) return;
    try {
      const res = await portalApi.getSentAnnouncements(50);
      sentAnnouncementsCache.set(sessionCode, res.announcements);
      setSentList(res.announcements);
      setLoadedCode(sessionCode);
    } catch {
      // ignore
    }
  }, [sessionCode]);

  useEffect(() => {
    if (!sessionCode) return;
    let active = true;
    portalApi
      .getSentAnnouncements(50)
      .then((res) => {
        if (!active) return;
        sentAnnouncementsCache.set(sessionCode, res.announcements);
        setSentList(res.announcements);
        setLoadedCode(sessionCode);
      })
      .catch(() => {
        if (active) setLoadedCode(sessionCode);
      });
    return () => {
      active = false;
    };
  }, [sessionCode]);

  const handleSend = async () => {
    if (submitting) return;
    if (!title.trim() || !body.trim()) {
      showToast('Nhập Tiêu đề và Nội dung thông báo', 'warning');
      return;
    }
    if (targetType === 'department' && !targetDept) {
      showToast('Vui lòng chọn Bộ phận nhận thông báo', 'warning');
      return;
    }
    if (targetType === 'factory' && !targetFactoryId) {
      showToast('Vui lòng chọn Nhà máy nhận thông báo', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const res = await portalApi.sendAnnouncement({
        title: title.trim(),
        body: body.trim(),
        category,
        targetType,
        ...(targetType === 'department' ? { targetValue: targetDept } : {}),
        ...(targetType === 'factory' ? { targetValue: targetFactoryId } : {}),
        ...(targetType === 'employees' ? { targetEmployeeCodes: selectedCodes } : {}),
        isPinned,
        sendPush: true,
      });
      haptics.success();
      showToast('Đã gửi thông báo', 'success', res.message);
      setTitle('');
      setBody('');
      setIsPinned(false);
      await loadSent();
    } catch (err) {
      haptics.error();
      showToast('Gửi thông báo thất bại', 'error', err instanceof ApiError ? err.message : 'Lỗi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = useCallback(
    async (id: string) => {
      if (deletingId) return;
      setDeletingId(id);
      try {
        const res = await portalApi.deleteAnnouncement(id);
        showToast(res.message, 'info');
        setSentList((prev) => {
          const base = loadedCode === sessionCode ? prev : cachedSent ?? [];
          const next = base.filter((x) => x.id !== id);
          if (sessionCode) sentAnnouncementsCache.set(sessionCode, next);
          return next;
        });
        setLoadedCode(sessionCode);
      } catch {
        // ignore
      } finally {
        setDeletingId(null);
      }
    },
    [cachedSent, deletingId, loadedCode, sessionCode, showToast]
  );

  const notifyHeaderElement = (
    <View style={styles.headerBlock}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
        <View style={styles.titleRow}>
          <Bell size={17} color={colors.accent} />
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            Gửi Thông báo (In-app + Push Notification)
          </Text>
        </View>

        <Text style={[styles.label, { color: colors.textSecondary }]}>Đối tượng nhận</Text>
        <View style={styles.chipRow}>
          {[
            { k: 'all' as const, l: 'Toàn bộ nhân viên (mọi vị trí)' },
            { k: 'workers' as const, l: 'Chỉ Công nhân' },
            ...(state.factories.length ? [{ k: 'factory' as const, l: 'Theo Nhà máy' }] : []),
            { k: 'department' as const, l: 'Theo Bộ phận' },
            { k: 'employees' as const, l: 'Chọn cá nhân' },
          ].map((opt) => {
            const active = targetType === opt.k;
            return (
              <AnimatedPressable
                key={opt.k}
                onPress={() => setTargetType(opt.k)}
                style={[
                  styles.chip,
                  { backgroundColor: active ? colors.navy : colors.surfaceElevated, borderColor: active ? colors.navy : colors.surfaceBorder },
                ]}>
                <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>{opt.l}</Text>
              </AnimatedPressable>
            );
          })}
        </View>

        {targetType === 'factory' && (
          <View style={styles.chipRow}>
            {state.factories
              .filter((fac) => fac.isActive)
              .map((fac) => {
                const active = targetFactoryId === fac.id;
                return (
                  <AnimatedPressable
                    key={fac.id}
                    onPress={() => setTargetFactoryId(fac.id)}
                    style={[
                      styles.chip,
                      { backgroundColor: active ? colors.navySoft : colors.surfaceElevated, borderColor: active ? colors.accent : colors.surfaceBorder },
                    ]}>
                    <Text style={[styles.chipText, { color: active ? colors.onSoftNavy : colors.text }]}>{fac.name}</Text>
                  </AnimatedPressable>
                );
              })}
          </View>
        )}

        {targetType === 'department' && (
          <View style={styles.chipRow}>
            {state.departments.map((d) => {
              const active = targetDept === d;
              return (
                <AnimatedPressable
                  key={d}
                  onPress={() => setTargetDept(d)}
                  style={[
                    styles.chip,
                    { backgroundColor: active ? colors.navySoft : colors.surfaceElevated, borderColor: active ? colors.accent : colors.surfaceBorder },
                  ]}>
                  <Text style={[styles.chipText, { color: active ? colors.onSoftNavy : colors.text }]}>{d}</Text>
                </AnimatedPressable>
              );
            })}
          </View>
        )}

        {targetType === 'employees' && (
          <View style={styles.chipRow}>
            {state.employees
              .filter((e) => e.status !== 'resigned')
              .slice(0, 24)
              .map((e) => {
                const active = selectedCodes.includes(e.code);
                return (
                  <AnimatedPressable
                    key={e.code}
                    onPress={() =>
                      setSelectedCodes((prev) =>
                        prev.includes(e.code) ? prev.filter((x) => x !== e.code) : [...prev, e.code]
                      )
                    }
                    style={[
                      styles.chip,
                      { backgroundColor: active ? colors.navy : colors.surfaceElevated, borderColor: active ? colors.navy : colors.surfaceBorder },
                    ]}>
                    <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>
                      {e.code} · {e.name}
                    </Text>
                  </AnimatedPressable>
                );
              })}
          </View>
        )}

        <Text style={[styles.label, { color: colors.textSecondary }]}>Phân loại</Text>
        <View style={styles.chipRow}>
          {[
            { k: 'general' as const, l: 'Chung' },
            { k: 'urgent' as const, l: 'Khẩn' },
            { k: 'production' as const, l: 'Sản xuất' },
            { k: 'payslip' as const, l: 'Phiếu lương' },
          ].map((c) => {
            const active = category === c.k;
            return (
              <AnimatedPressable
                key={c.k}
                onPress={() => setCategory(c.k)}
                style={[
                  styles.chip,
                  { backgroundColor: active ? colors.navy : colors.surfaceElevated, borderColor: active ? colors.navy : colors.surfaceBorder },
                ]}>
                <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>{c.l}</Text>
              </AnimatedPressable>
            );
          })}
        </View>

        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Tiêu đề thông báo..."
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder, color: colors.text }]}
        />
        <TextInput
          value={body}
          onChangeText={setBody}
          placeholder="Nội dung chi tiết gửi tới nhân sự..."
          placeholderTextColor={colors.textMuted}
          multiline
          style={[styles.input, { minHeight: 84, paddingTop: 10, backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder, color: colors.text }]}
        />

        <Pressable onPress={() => setIsPinned((p) => !p)} style={styles.pinRow}>
          <View
            style={[
              styles.checkBox,
              { backgroundColor: isPinned ? colors.navy : 'transparent', borderColor: isPinned ? colors.navy : colors.surfaceBorder },
            ]}>
            {isPinned && <Check size={13} color={colors.onNavy} strokeWidth={3} />}
          </View>
          <Text style={[styles.chipText, { color: colors.text }]}>Ghim thông báo lên đầu hộp thư</Text>
        </Pressable>

        <AnimatedPressable
          loading={submitting}
          loadingColor="#FFFFFF"
          loadingLabel="Đang gửi..."
          loadingTextStyle={styles.primaryBtnText}
          onPress={handleSend}
          style={[styles.primaryBtn, { backgroundColor: colors.navy }]}>
          <Send size={16} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>Gửi Thông báo (In-app + Push)</Text>
        </AnimatedPressable>
      </View>

      <View style={styles.titleRow}>
        <Text style={[styles.sectionTitle, { color: colors.text, flex: 1 }]}>
          Thông báo đã phát hành ({displaySentList.length})
        </Text>
        {loadingSent ? <ActivityIndicator size="small" color={colors.accent} /> : null}
      </View>
    </View>
  );

  const keyExtractor = useCallback((a: SentAnnouncement) => a.id, []);

  const renderSentItem = useCallback(
    ({ item: a }: { item: SentAnnouncement }) => (
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
        <View style={styles.cardTop}>
          <Text style={[styles.cardTitle, { color: colors.text, flex: 1 }]}>{a.title}</Text>
          <AnimatedPressable
            loading={deletingId === a.id}
            disabled={Boolean(deletingId)}
            loadingColor={colors.dangerText}
            onPress={() => void handleDelete(a.id)}
            style={[styles.miniBtn, { backgroundColor: colors.dangerSoft }]}>
            <Trash2 size={14} color={colors.dangerText} />
          </AnimatedPressable>
        </View>
        <Text style={[styles.bodyText, { color: colors.textSecondary }]}>{a.body}</Text>
        <Text style={[styles.metaText, { color: colors.accent }]}>
          Nhóm: {a.targetValue || a.targetType} · Đã xem: {a.readCount}/{a.recipientCount} · {a.createdAt.slice(0, 16).replace('T', ' ')}
        </Text>
      </View>
    ),
    [colors, deletingId, handleDelete]
  );

  return (
    <FlatList
      data={displaySentList}
      keyExtractor={keyExtractor}
      renderItem={renderSentItem}
      ListHeaderComponent={notifyHeaderElement}
      keyboardShouldPersistTaps="handled"
      removeClippedSubviews={false}
      initialNumToRender={10}
      maxToRenderPerBatch={10}
      windowSize={7}
      contentContainerStyle={styles.scrollBody}
    />
  );
}

// =========================================================================
// 2. PHIẾU LƯƠNG TỰ TẠM TÍNH & PHÁT HÀNH
// =========================================================================
export function AdminPayrollView() {
  const { colors } = useAppTheme();
  const { state, showToast } = useAppStore();
  const insets = useSafeAreaInsets();
  const sessionCode = state.session?.employeeCode ?? '';

  const [month, setMonth] = useState(state.serverToday.slice(0, 7));
  const [otRateDefault, setOtRateDefault] = useState('');
  const trimmedMonth = month.trim();
  const cacheKey = sessionCode && VALID_MONTH_RE.test(trimmedMonth) ? `${sessionCode}:${trimmedMonth}` : '';
  const [payslips, setPayslips] = useState<Payslip[]>(() => {
    const initialKey = `${sessionCode}:${state.serverToday.slice(0, 7)}`;
    return payrollMonthCache.get(initialKey)?.payslips ?? [];
  });
  const [totalNet, setTotalNet] = useState(() => {
    const initialKey = `${sessionCode}:${state.serverToday.slice(0, 7)}`;
    return payrollMonthCache.get(initialKey)?.totalNet ?? 0;
  });
  const [loadedKey, setLoadedKey] = useState<string>(() => {
    const initialKey = `${sessionCode}:${state.serverToday.slice(0, 7)}`;
    return sessionCode && payrollMonthCache.has(initialKey) ? initialKey : '';
  });
  const [fetchingKey, setFetchingKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const cachedEntry = cacheKey ? payrollMonthCache.get(cacheKey) : undefined;
  const displayPayslips = useMemo(
    () => (cacheKey && loadedKey === cacheKey ? payslips : cachedEntry?.payslips ?? []),
    [cacheKey, loadedKey, payslips, cachedEntry]
  );
  const displayTotalNet = cacheKey && loadedKey === cacheKey ? totalNet : cachedEntry?.totalNet ?? 0;
  const isLoading = loading || (Boolean(cacheKey) && (fetchingKey === cacheKey || (loadedKey !== cacheKey && !cachedEntry)));
  const [busyAction, setBusyAction] = useState<'calc' | 'publish' | 'export' | 'saveEdit' | null>(null);
  const [editing, setEditing] = useState<Payslip | null>(null);
  const [editBase, setEditBase] = useState('0');
  const [editAllowance, setEditAllowance] = useState('0');
  const [editBonus, setEditBonus] = useState('0');
  const [editDeduction, setEditDeduction] = useState('0');
  const [editNote, setEditNote] = useState('');

  const loadMonth = useCallback(async () => {
    if (!cacheKey) return;
    setLoading(true);
    try {
      const res = await portalApi.getPayrollList({ month: trimmedMonth });
      payrollMonthCache.set(cacheKey, {
        payslips: res.payslips,
        totalNet: res.totalNetSalary,
      });
      setPayslips(res.payslips);
      setTotalNet(res.totalNetSalary);
      setLoadedKey(cacheKey);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [cacheKey, trimmedMonth]);

  useEffect(() => {
    if (!cacheKey) return;
    let active = true;
    const timer = setTimeout(() => {
      setFetchingKey(cacheKey);
      portalApi
        .getPayrollList({ month: trimmedMonth })
        .then((res) => {
          if (!active) return;
          payrollMonthCache.set(cacheKey, {
            payslips: res.payslips,
            totalNet: res.totalNetSalary,
          });
          setPayslips(res.payslips);
          setTotalNet(res.totalNetSalary);
          setLoadedKey(cacheKey);
        })
        .catch(() => {
          if (active) setLoadedKey(cacheKey);
        })
        .finally(() => {
          if (active) setFetchingKey((prev) => (prev === cacheKey ? null : prev));
        });
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [cacheKey, trimmedMonth]);

  const handleCalculate = async () => {
    if (busyAction) return;
    setBusyAction('calc');
    setLoading(true);
    try {
      const res = await portalApi.calculatePayroll({
        month,
        defaultOtHourlyRate: Number(otRateDefault) || 0,
        overwriteDrafts: true,
      });
      haptics.success();
      showToast('Đã tự tạm tính bảng lương', 'success', res.message);
      await loadMonth();
    } catch (err) {
      haptics.error();
      showToast('Tạm tính thất bại', 'error', err instanceof ApiError ? err.message : 'Lỗi.');
    } finally {
      setLoading(false);
      setBusyAction(null);
    }
  };

  const handlePublish = async () => {
    if (busyAction) return;
    setBusyAction('publish');
    setLoading(true);
    try {
      const res = await portalApi.publishPayroll({ month, sendNotification: true });
      haptics.success();
      showToast('Đã phát hành & gửi phiếu lương', 'success', res.message);
      await loadMonth();
    } catch (err) {
      haptics.error();
      showToast('Phát hành thất bại', 'error', err instanceof ApiError ? err.message : 'Lỗi.');
    } finally {
      setLoading(false);
      setBusyAction(null);
    }
  };

  const handleExport = async () => {
    if (busyAction) return;
    setBusyAction('export');
    try {
      const res = await portalApi.exportPayrollXlsx(month);
      const filename = await saveAndShareBinaryFile(res, `Bảng lương ${month}`);
      showToast('Đã xuất Excel bảng lương', 'success', filename);
    } catch (err) {
      showToast('Xuất Excel thất bại', 'error', err instanceof ApiError ? err.message : 'Lỗi.');
    } finally {
      setBusyAction(null);
    }
  };

  const openEdit = useCallback((p: Payslip) => {
    setEditing(p);
    setEditBase(String(p.baseSalary ?? 0));
    setEditAllowance(String(p.allowance ?? 0));
    setEditBonus(String(p.bonus ?? 0));
    setEditDeduction(String(p.deduction ?? 0));
    setEditNote(p.note ?? '');
  }, []);

  const saveEdit = async () => {
    if (!editing || busyAction) return;
    setBusyAction('saveEdit');
    try {
      const res = await portalApi.updatePayslip(editing.id, {
        baseSalary: Number(editBase) || 0,
        allowance: Number(editAllowance) || 0,
        bonus: Number(editBonus) || 0,
        deduction: Number(editDeduction) || 0,
        note: editNote,
      });
      haptics.success();
      showToast(res.message, 'success');
      setEditing(null);
      setPayslips((prev) => {
        const base = cacheKey && loadedKey === cacheKey ? prev : cachedEntry?.payslips ?? [];
        const next = base.map((x) => (x.id === res.payslip.id ? res.payslip : x));
        const nextTotalNet = Math.round(next.reduce((s, p) => s + (p.netSalary ?? 0), 0) * 100) / 100;
        setTotalNet(nextTotalNet);
        if (cacheKey) {
          payrollMonthCache.set(cacheKey, { payslips: next, totalNet: nextTotalNet });
        }
        return next;
      });
      if (cacheKey) setLoadedKey(cacheKey);
    } catch (err) {
      showToast('Cập nhật thất bại', 'error', err instanceof ApiError ? err.message : 'Lỗi.');
    } finally {
      setBusyAction(null);
    }
  };

  const totalProdAmt = useMemo(
    () => displayPayslips.reduce((s, p) => s + (p.productionAmount ?? 0), 0),
    [displayPayslips]
  );

  const payrollHeaderElement = (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
      <View style={styles.titleRow}>
        <Banknote size={17} color={colors.accent} />
        <Text style={[styles.cardTitle, { color: colors.text }]}>
          Kỳ lương tự tạm tính ({month})
        </Text>
        {isLoading && <ActivityIndicator size="small" color={colors.accent} />}
      </View>

      <View style={styles.twoCol}>
        <View style={styles.col}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Tháng (YYYY-MM)</Text>
          <TextInput
            value={month}
            onChangeText={setMonth}
            placeholder="2026-11"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder, color: colors.text }]}
          />
        </View>
        <View style={styles.col}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Đơn giá OT mặc định/giờ</Text>
          <TextInput
            value={otRateDefault}
            onChangeText={setOtRateDefault}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder, color: colors.text }]}
          />
        </View>
      </View>

      <View style={styles.btnGrid}>
        <AnimatedPressable
          loading={busyAction === 'calc'}
          disabled={busyAction !== null}
          loadingColor="#FFFFFF"
          loadingLabel="Đang tính..."
          loadingTextStyle={styles.primaryBtnText}
          onPress={() => void handleCalculate()}
          style={[styles.halfBtn, { backgroundColor: colors.navy }]}>
          <Calculator size={15} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>Tự tạm tính (SP + OT)</Text>
        </AnimatedPressable>
        <AnimatedPressable
          loading={busyAction === 'publish'}
          disabled={busyAction !== null}
          loadingColor="#FFFFFF"
          loadingLabel="Đang phát hành..."
          loadingTextStyle={styles.primaryBtnText}
          onPress={() => void handlePublish()}
          style={[styles.halfBtn, { backgroundColor: colors.successText }]}>
          <Send size={15} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>Phát hành & Gửi TB</Text>
        </AnimatedPressable>
      </View>

      <AnimatedPressable
        loading={busyAction === 'export'}
        disabled={busyAction !== null}
        loadingColor={colors.accent}
        loadingLabel="Đang xuất..."
        loadingTextStyle={[styles.chipText, { color: colors.text }]}
        onPress={() => void handleExport()}
        style={[styles.secondaryBtn, { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder }]}>
        <Download size={15} color={colors.accent} />
        <Text style={[styles.chipText, { color: colors.text }]}>
          Xuất Excel bảng lương tháng {month}
        </Text>
      </AnimatedPressable>

      <View style={[styles.summaryBox, { backgroundColor: colors.navySoft }]}>
        <Text style={[styles.metaText, { color: colors.onSoftNavy }]}>
          {displayPayslips.length} phiếu · Tiền công đoạn: {fmtVnd(totalProdAmt)} · Tổng thực lãnh:{' '}
          <Text style={{ fontWeight: '900' }}>{fmtVnd(displayTotalNet)}</Text>
        </Text>
      </View>
    </View>
  );

  const keyExtractor = useCallback((p: Payslip) => p.id, []);

  const renderPayslipItem = useCallback(
    ({ item: p }: { item: Payslip }) => (
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
        <View style={styles.cardTop}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              {p.employeeCode} · {p.employeeName}
            </Text>
            <Text style={[styles.metaText, { color: colors.textSecondary }]}>
              {p.department} · {p.positionName}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View
              style={[
                styles.badge,
                { backgroundColor: p.status === 'published' ? colors.successSoft : colors.warningSoft },
              ]}>
              <Text
                style={[
                  styles.badgeText,
                  { color: p.status === 'published' ? colors.onSoftSuccess : colors.onSoftWarning },
                ]}>
                {p.status === 'published' ? 'Đã phát hành' : 'Tạm tính'}
              </Text>
            </View>
            <AnimatedPressable onPress={() => openEdit(p)} style={[styles.miniBtn, { backgroundColor: colors.surfaceElevated }]}>
              <Pencil size={14} color={colors.accent} />
            </AnimatedPressable>
          </View>
        </View>

        <Text style={[styles.bodyText, { color: colors.textSecondary }]}>
          CB: {fmtVnd(p.baseSalary)} + PC: {fmtVnd(p.allowance)} + Sản lượng ({p.productionQty} sp):{' '}
          <Text style={{ fontWeight: '800', color: colors.successText }}>{fmtVnd(p.productionAmount)}</Text> + OT ({p.otHours}h):{' '}
          {fmtVnd(p.otAmount)}
        </Text>
        <Text style={[styles.netLine, { color: colors.accent }]}>
          Thực lãnh: {fmtVnd(p.netSalary)}
          {p.workerConfirmed ? '  ·  ✓ NV đã xác nhận' : ''}
        </Text>
        {p.workerFeedback ? (
          <Text style={[styles.metaText, { color: colors.dangerText }]}>
            Phản hồi NV: {p.workerFeedback}
          </Text>
        ) : null}
      </View>
    ),
    [colors, openEdit]
  );

  return (
    <View style={styles.flexOne}>
      <FlatList
        data={displayPayslips}
        keyExtractor={keyExtractor}
        renderItem={renderPayslipItem}
        ListHeaderComponent={payrollHeaderElement}
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews={false}
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        contentContainerStyle={styles.scrollBody}
      />

      <Modal visible={Boolean(editing)} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, paddingBottom: Math.max(16, insets.bottom) }]}>
            <View style={styles.cardTop}>
              <BrandLogo size={24} />
              <Text style={[styles.cardTitle, { color: colors.text, flex: 1 }]}>
                Sửa lương · {editing?.employeeCode}
              </Text>
              <Pressable onPress={() => setEditing(null)}>
                <X size={20} color={colors.text} />
              </Pressable>
            </View>
            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Lương cơ bản</Text>
                <TextInput value={editBase} onChangeText={setEditBase} keyboardType="numeric" style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder, color: colors.text }]} />
              </View>
              <View style={styles.col}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Phụ cấp</Text>
                <TextInput value={editAllowance} onChangeText={setEditAllowance} keyboardType="numeric" style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder, color: colors.text }]} />
              </View>
            </View>
            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Thưởng thêm</Text>
                <TextInput value={editBonus} onChangeText={setEditBonus} keyboardType="numeric" style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder, color: colors.text }]} />
              </View>
              <View style={styles.col}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Khấu trừ / Tạm ứng</Text>
                <TextInput value={editDeduction} onChangeText={setEditDeduction} keyboardType="numeric" style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder, color: colors.text }]} />
              </View>
            </View>
            <TextInput
              value={editNote}
              onChangeText={setEditNote}
              placeholder="Ghi chú phiếu lương..."
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder, color: colors.text }]}
            />
            <AnimatedPressable
              loading={busyAction === 'saveEdit'}
              disabled={busyAction !== null}
              loadingColor="#FFFFFF"
              loadingLabel="Đang lưu..."
              loadingTextStyle={styles.primaryBtnText}
              onPress={() => void saveEdit()}
              style={[styles.primaryBtn, { backgroundColor: colors.navy }]}>
              <Text style={styles.primaryBtnText}>Lưu điều chỉnh</Text>
            </AnimatedPressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  scrollBody: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 32, gap: 12 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 9 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 14.5, fontWeight: '800', flex: 1 },
  sectionTitle: { fontSize: 14, fontWeight: '800' },
  label: { fontSize: 12, fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
  chipText: { fontSize: 12, fontWeight: '700' },
  input: { minHeight: 42, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, fontSize: 13.5, fontWeight: '600' },
  pinRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  checkBox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  primaryBtn: { minHeight: 44, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  secondaryBtn: { minHeight: 40, borderRadius: 10, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  bodyText: { fontSize: 12.5, fontWeight: '500', lineHeight: 18 },
  metaText: { fontSize: 11.5, fontWeight: '600' },
  miniBtn: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 4 },
  btnGrid: { flexDirection: 'row', gap: 8 },
  halfBtn: { flex: 1, minHeight: 42, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  summaryBox: { borderRadius: 10, padding: 10 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  netLine: { fontSize: 14, fontWeight: '900' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 18 },
  modalCard: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 10, maxWidth: 440, width: '100%', alignSelf: 'center' },
  flexOne: { flex: 1 },
  headerBlock: { gap: 12 },
});

import { ArrowRightLeft, Check, History, Plus, Search, Users, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { portalApi } from '@/core/api/endpoints';
import { useAppStore } from '@/core/stores/app-store';
import { Employee, EmployeeTransfer, TransferType } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

export function EmployeeTransferModal({
  visible,
  initialEmployee,
  onClose,
  onCompleted,
}: {
  visible: boolean;
  initialEmployee: Employee | null;
  onClose: () => void;
  onCompleted?: () => Promise<void>;
}) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {visible ? (
        <EmployeeTransferModalInner
          key={initialEmployee?.code ?? 'batch-transfer'}
          initialEmployee={initialEmployee}
          onClose={onClose}
          onCompleted={onCompleted}
        />
      ) : null}
    </Modal>
  );
}

function EmployeeTransferModalInner({
  initialEmployee,
  onClose,
  onCompleted,
}: {
  initialEmployee: Employee | null;
  onClose: () => void;
  onCompleted?: () => Promise<void>;
}) {
  const { colors } = useAppTheme();
  const { state, transferEmployees } = useAppStore();
  const insets = useSafeAreaInsets();

  /** '' = không giới hạn nhà máy */
  const [selectedFactoryId, setSelectedFactoryId] = useState('');
  const activeFactories = useMemo(() => state.factories.filter((f) => f.isActive), [state.factories]);
  const factoryPositions = useMemo(
    () => (selectedFactoryId ? state.positions.filter((p) => p.factoryId === selectedFactoryId) : state.positions),
    [state.positions, selectedFactoryId]
  );

  const departments = useMemo(() => {
    const set = new Set<string>(selectedFactoryId ? [] : state.departments);
    factoryPositions.forEach((p) => {
      if (p.department) set.add(p.department);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [state.departments, factoryPositions, selectedFactoryId]);

  const [selectedCodes, setSelectedCodes] = useState<string[]>(() =>
    initialEmployee ? [initialEmployee.code] : []
  );
  const [empSearch, setEmpSearch] = useState('');
  const [transferType, setTransferType] = useState<TransferType>('transfer');
  const [selectedDept, setSelectedDept] = useState('');
  const [customDept, setCustomDept] = useState('');
  const [selectedPosId, setSelectedPosId] = useState('');
  const [selectedTitleId, setSelectedTitleId] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(state.serverToday);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const activeDept = customDept.trim() || selectedDept;

  const deptPositions = useMemo(() => {
    if (!activeDept) return factoryPositions;
    return factoryPositions.filter(
      (p) => p.department.trim().toLowerCase() === activeDept.trim().toLowerCase()
    );
  }, [factoryPositions, activeDept]);

  const activeEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return state.employees.filter((e) => {
      if (e.status === 'resigned') return false;
      if (!q) return true;
      return (
        e.code.toLowerCase().includes(q) ||
        e.name.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q)
      );
    });
  }, [state.employees, empSearch]);

  const toggleCode = (code: string) => {
    haptics.light();
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setError('');
    if (selectedCodes.length === 0) {
      setError('Vui lòng chọn ít nhất 1 nhân sự để luân chuyển.');
      return;
    }
    if (!activeDept) {
      setError('Vui lòng chọn hoặc nhập Bộ phận đích.');
      return;
    }
    setSubmitting(true);
    const chosenPos =
      deptPositions.find((p) => p.id === selectedPosId) ??
      (deptPositions.length === 1 ? deptPositions[0] : undefined);

    const res = await transferEmployees({
      employeeCodes: selectedCodes,
      transferType,
      ...(chosenPos ? { toPositionId: chosenPos.id } : { toDepartment: activeDept }),
      ...(selectedFactoryId ? { toFactoryId: selectedFactoryId } : {}),
      ...(selectedTitleId ? { toTitleId: selectedTitleId } : {}),
      makePrimary: true,
      effectiveDate: effectiveDate.trim() || state.serverToday,
      reason: reason.trim(),
      notifyEmployees: true,
    });
    setSubmitting(false);
    if (!res.ok) {
      haptics.error();
      setError(res.message);
      return;
    }
    haptics.success();
    if (onCompleted) await onCompleted();
    onClose();
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.modalScreen, { backgroundColor: colors.background }]}>
        <View
          style={[
            styles.modalHeader,
            {
              paddingTop: insets.top + 10,
              backgroundColor: colors.surface,
              borderBottomColor: colors.surfaceBorder,
            },
          ]}>
          <View style={styles.modalBrand}>
            <BrandLogo size={26} />
            <Text style={[styles.modalTitle, { color: colors.text }]} numberOfLines={1}>
              {initialEmployee
                ? `Luân chuyển · ${initialEmployee.code} (${initialEmployee.name})`
                : 'Luân chuyển nhân sự theo Bộ phận'}
            </Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10}>
            <X size={20} color={colors.text} />
          </Pressable>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.modalBody, { paddingBottom: insets.bottom + 24 }]}>
          <Text style={[styles.label, { color: colors.text }]}>1. Hình thức điều động</Text>
          <View style={styles.chipRow}>
            {[
              { k: 'transfer' as const, label: 'Luân chuyển chính thức (Đổi bộ phận chính)' },
              { k: 'secondment' as const, label: 'Tăng cường / Kiêm nhiệm (Giữ bộ phận cũ)' },
            ].map((opt) => {
              const active = transferType === opt.k;
              return (
                <AnimatedPressable
                  key={opt.k}
                  onPress={() => setTransferType(opt.k)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.navy : colors.surface,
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

          {!initialEmployee && (
            <>
              <Text style={[styles.label, { color: colors.text }]}>
                2. Chọn nhân sự ({selectedCodes.length} đã chọn) *
              </Text>
              <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
                <Search size={15} color={colors.textMuted} />
                <TextInput
                  value={empSearch}
                  onChangeText={setEmpSearch}
                  placeholder="Tìm mã NV, tên, bộ phận hiện tại..."
                  placeholderTextColor={colors.textMuted}
                  style={[styles.searchInput, { color: colors.text }]}
                />
              </View>
              <ScrollView
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
                style={[styles.pickerList, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
                {activeEmployees.slice(0, 40).map((emp) => {
                  const checked = selectedCodes.includes(emp.code);
                  return (
                    <Pressable
                      key={emp.code}
                      onPress={() => toggleCode(emp.code)}
                      style={[styles.pickerRow, { borderBottomColor: colors.surfaceBorder }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.pickerTitle, { color: colors.text }]}>
                          {emp.code} · {emp.name}
                        </Text>
                        <Text style={[styles.pickerSub, { color: colors.textSecondary }]}>
                          {emp.department} · {emp.team}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.checkBox,
                          {
                            backgroundColor: checked ? colors.navy : 'transparent',
                            borderColor: checked ? colors.navy : colors.surfaceBorder,
                          },
                        ]}>
                        {checked && <Check size={13} color={colors.onNavy} strokeWidth={3} />}
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          )}

          {activeFactories.length > 0 && (
            <>
              <Text style={[styles.label, { color: colors.text }]}>3. Chọn Nhà máy đích</Text>
              <View style={styles.chipRow}>
                {[{ id: '', name: 'Không chọn nhà máy' }, ...activeFactories].map((fac) => {
                  const active = selectedFactoryId === fac.id;
                  return (
                    <AnimatedPressable
                      key={fac.id || 'none'}
                      onPress={() => {
                        setSelectedFactoryId(fac.id);
                        setSelectedDept('');
                        setSelectedPosId('');
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.navy : colors.surface,
                          borderColor: active ? colors.navy : colors.surfaceBorder,
                        },
                      ]}>
                      <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>
                        {fac.name}
                      </Text>
                    </AnimatedPressable>
                  );
                })}
              </View>
            </>
          )}

          <Text style={[styles.label, { color: colors.text }]}>
            {activeFactories.length > 0 ? '4' : '3'}. Chọn Bộ phận đích *
          </Text>
          <View style={styles.chipRow}>
            {departments.map((dept) => {
              const active = !customDept.trim() && selectedDept === dept;
              return (
                <AnimatedPressable
                  key={dept}
                  onPress={() => {
                    setCustomDept('');
                    setSelectedDept(dept);
                    setSelectedPosId('');
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.navy : colors.surface,
                      borderColor: active ? colors.navy : colors.surfaceBorder,
                    },
                  ]}>
                  <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>
                    {dept}
                  </Text>
                </AnimatedPressable>
              );
            })}
          </View>
          <TextInput
            value={customDept}
            onChangeText={setCustomDept}
            placeholder="Hoặc gõ tên Bộ phận mới (VD: Xưởng Wash 02)..."
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text }]}
          />

          {deptPositions.length > 0 && (
            <>
              <Text style={[styles.label, { color: colors.text }]}>
                Vị trí cụ thể trong {activeDept} (không chọn = tự gán vị trí đầu tiên)
              </Text>
              <View style={styles.chipRow}>
                {deptPositions.map((p) => {
                  const active = selectedPosId === p.id;
                  return (
                    <AnimatedPressable
                      key={p.id}
                      onPress={() => setSelectedPosId(active ? '' : p.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.navy : colors.surface,
                          borderColor: active ? colors.navy : colors.surfaceBorder,
                        },
                      ]}>
                      <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>
                        {p.name}
                      </Text>
                    </AnimatedPressable>
                  );
                })}
              </View>
            </>
          )}

          <Text style={[styles.label, { color: colors.text }]}>Chức vụ tại bộ phận mới</Text>
          <View style={styles.chipRow}>
            <AnimatedPressable
              onPress={() => setSelectedTitleId('')}
              style={[
                styles.chip,
                {
                  backgroundColor: selectedTitleId === '' ? colors.navy : colors.surface,
                  borderColor: selectedTitleId === '' ? colors.navy : colors.surfaceBorder,
                },
              ]}>
              <Text style={[styles.chipText, { color: selectedTitleId === '' ? colors.onNavy : colors.text }]}>
                Giữ chức vụ hiện tại
              </Text>
            </AnimatedPressable>
            {state.jobTitles.map((t) => {
              const active = selectedTitleId === t.id;
              return (
                <AnimatedPressable
                  key={t.id}
                  onPress={() => setSelectedTitleId(t.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.navy : colors.surface,
                      borderColor: active ? colors.navy : colors.surfaceBorder,
                    },
                  ]}>
                  <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>
                    {t.name}
                  </Text>
                </AnimatedPressable>
              );
            })}
          </View>

          <View style={styles.twoCol}>
            <View style={styles.col}>
              <Text style={[styles.label, { color: colors.text }]}>Ngày hiệu lực</Text>
              <TextInput
                value={effectiveDate}
                onChangeText={setEffectiveDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text }]}
              />
            </View>
            <View style={styles.col}>
              <Text style={[styles.label, { color: colors.text }]}>Lý do / Ghi chú</Text>
              <TextInput
                value={reason}
                onChangeText={setReason}
                placeholder="VD: Bù chuyền 05..."
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text }]}
              />
            </View>
          </View>

          {error ? <Text style={[styles.errText, { color: colors.dangerText }]}>{error}</Text> : null}
        </ScrollView>

        <View
          style={[
            styles.modalFooter,
            {
              paddingBottom: Math.max(14, insets.bottom),
              backgroundColor: colors.surface,
              borderTopColor: colors.surfaceBorder,
            },
          ]}>
          <AnimatedPressable
            disabled={submitting}
            onPress={onClose}
            style={[styles.footerBtn, { backgroundColor: colors.danger }]}>
            <Text style={styles.footerBtnText}>Hủy</Text>
          </AnimatedPressable>
          <AnimatedPressable
            loading={submitting}
            loadingColor={colors.onNavy}
            loadingLabel="Đang chuyển..."
            loadingTextStyle={[styles.footerBtnText, { color: colors.onNavy }]}
            onPress={handleSubmit}
            style={[styles.footerBtn, { backgroundColor: colors.navy }]}>
            <Text style={[styles.footerBtnText, { color: colors.onNavy }]}>
              {`Xác nhận luân chuyển (${selectedCodes.length})`}
            </Text>
          </AnimatedPressable>
        </View>
      </KeyboardAvoidingView>
  );
}

const transfersCache = new Map<string, EmployeeTransfer[]>();

export function AdminTransfersView() {
  const { colors } = useAppTheme();
  const { state } = useAppStore();
  const sessionCode = state.session?.employeeCode ?? '';
  const [transfers, setTransfers] = useState<EmployeeTransfer[]>(
    () => (sessionCode ? transfersCache.get(sessionCode) ?? [] : [])
  );
  const [loadedCode, setLoadedCode] = useState<string>(() =>
    sessionCode && transfersCache.has(sessionCode) ? sessionCode : ''
  );
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const cachedTransfers = sessionCode ? transfersCache.get(sessionCode) : undefined;
  const displayTransfers = useMemo(
    () => (loadedCode === sessionCode ? transfers : cachedTransfers ?? []),
    [loadedCode, sessionCode, transfers, cachedTransfers]
  );
  const loading = refreshing || (Boolean(sessionCode) && loadedCode !== sessionCode && !cachedTransfers);

  const loadTransfers = useCallback(async () => {
    if (!sessionCode) return;
    setRefreshing(true);
    try {
      const res = await portalApi.getTransfers({ limit: 150 });
      transfersCache.set(sessionCode, res.transfers);
      setTransfers(res.transfers);
      setLoadedCode(sessionCode);
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
    }
  }, [sessionCode]);

  useEffect(() => {
    if (!sessionCode) return;
    let active = true;
    portalApi
      .getTransfers({ limit: 150 })
      .then((res) => {
        if (!active) return;
        transfersCache.set(sessionCode, res.transfers);
        setTransfers(res.transfers);
        setLoadedCode(sessionCode);
      })
      .catch(() => {
        if (active) setLoadedCode(sessionCode);
      });
    return () => {
      active = false;
    };
  }, [sessionCode]);

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    if (!kw) return displayTransfers;
    return displayTransfers.filter(
      (t) =>
        t.employeeCode.toLowerCase().includes(kw) ||
        t.employeeName.toLowerCase().includes(kw) ||
        t.fromDepartment.toLowerCase().includes(kw) ||
        t.toDepartment.toLowerCase().includes(kw) ||
        (t.fromFactory ?? '').toLowerCase().includes(kw) ||
        (t.toFactory ?? '').toLowerCase().includes(kw)
    );
  }, [displayTransfers, q]);

  const headerElement = (
    <View style={styles.headerBlock}>
      <View style={styles.topRow}>
        <View style={[styles.searchBox, { flex: 1, backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
          <Search size={16} color={colors.textMuted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Tìm mã NV hoặc bộ phận..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
          />
        </View>
        <AnimatedPressable onPress={() => setModalOpen(true)} style={[styles.addBtn, { backgroundColor: colors.navy }]}>
          <Plus size={16} color={colors.onNavy} />
          <Text style={[styles.addBtnText, { color: colors.onNavy }]}>Luân chuyển</Text>
        </AnimatedPressable>
      </View>

      <View style={styles.hintRow}>
        <History size={14} color={colors.accent} />
        <Text style={[styles.hintText, { color: colors.textSecondary }]}>
          Lịch sử điều chuyển giữa các bộ phận ({filtered.length})
        </Text>
        {loading && <ActivityIndicator size="small" color={colors.accent} />}
      </View>
    </View>
  );

  const keyExtractor = useCallback((t: EmployeeTransfer) => t.id, []);

  const renderTransferItem = useCallback(
    ({ item: t }: { item: EmployeeTransfer }) => (
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
        <View style={styles.cardTop}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            {t.employeeCode} · {t.employeeName}
          </Text>
          <View
            style={[
              styles.badge,
              { backgroundColor: t.transferType === 'transfer' ? colors.navySoft : colors.warningSoft },
            ]}>
            <Text
              style={[
                styles.badgeText,
                { color: t.transferType === 'transfer' ? colors.onSoftNavy : colors.onSoftWarning },
              ]}>
              {t.transferType === 'transfer' ? 'Chuyển hẳn' : 'Tăng cường'}
            </Text>
          </View>
        </View>
        <View style={styles.moveRow}>
          <ArrowRightLeft size={14} color={colors.accent} />
          <Text style={[styles.moveText, { color: colors.textSecondary }]}>
            <Text style={{ fontWeight: '700' }}>
              {t.fromFactory ? `${t.fromFactory} · ` : ''}
              {t.fromDepartment || 'Chưa rõ'}
            </Text>{' '}
            →{' '}
            <Text style={{ fontWeight: '800', color: colors.accent }}>
              {t.toFactory ? `${t.toFactory} · ` : ''}
              {t.toDepartment}
            </Text>{' '}
            ({t.toPositionName})
          </Text>
        </View>
        <Text style={[styles.metaText, { color: colors.textMuted }]}>
          Hiệu lực: {t.effectiveDate} · Chức vụ: {t.toTitleName} · Người lập: {t.createdByName}
        </Text>
        {t.reason ? <Text style={[styles.reasonText, { color: colors.text }]}>Lý do: {t.reason}</Text> : null}
      </View>
    ),
    [colors]
  );

  return (
    <View style={styles.flexOne}>
      <FlatList
        data={filtered}
        keyExtractor={keyExtractor}
        renderItem={renderTransferItem}
        ListHeaderComponent={headerElement}
        ListEmptyComponent={
          loading ? (
            <View style={[styles.emptyBox, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
              <ActivityIndicator size="small" color={colors.accent} />
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                Đang tải lịch sử luân chuyển...
              </Text>
            </View>
          ) : (
            <View style={[styles.emptyBox, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
              <Users size={26} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                Chưa có lịch sử luân chuyển nào. Bấm &ldquo;Luân chuyển&rdquo; để điều động nhân sự theo bộ phận.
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

      <EmployeeTransferModal
        visible={modalOpen}
        initialEmployee={null}
        onClose={() => setModalOpen(false)}
        onCompleted={loadTransfers}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scrollBody: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 32, gap: 10 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchBox: { minHeight: 42, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, fontSize: 13.5, fontWeight: '600' },
  addBtn: { minHeight: 42, paddingHorizontal: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 5 },
  addBtnText: { fontSize: 12.5, fontWeight: '800' },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hintText: { fontSize: 12.5, fontWeight: '700', flex: 1 },
  emptyBox: { borderRadius: 14, borderWidth: 1, padding: 24, alignItems: 'center', gap: 8 },
  emptyText: { fontSize: 12.5, fontWeight: '600', textAlign: 'center' },
  card: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 6 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: '800', flex: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  moveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  moveText: { fontSize: 12.5, flex: 1 },
  metaText: { fontSize: 11.5, fontWeight: '500' },
  reasonText: { fontSize: 12, fontWeight: '600' },
  modalScreen: { flex: 1 },
  modalHeader: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalBrand: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  modalTitle: { fontSize: 15, fontWeight: '800', flex: 1 },
  modalBody: { padding: 16, gap: 10 },
  modalFooter: { padding: 14, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 10 },
  footerBtn: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  footerBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
  label: { fontSize: 12.5, fontWeight: '700', marginTop: 2 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  chipText: { fontSize: 12, fontWeight: '700' },
  input: { minHeight: 42, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, fontSize: 13.5, fontWeight: '600' },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 4 },
  pickerList: { borderRadius: 12, borderWidth: 1, maxHeight: 220, overflow: 'hidden' },
  pickerRow: { padding: 10, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 8 },
  pickerTitle: { fontSize: 13, fontWeight: '700' },
  pickerSub: { fontSize: 11.5, fontWeight: '500' },
  checkBox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  errText: { fontSize: 12.5, fontWeight: '700' },
  flexOne: { flex: 1 },
  headerBlock: { gap: 10 },
});


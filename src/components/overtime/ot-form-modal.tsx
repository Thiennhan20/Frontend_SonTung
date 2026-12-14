import { AlertTriangle, Check, CheckSquare, Search, Square, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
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
import {
  addDays,
  CUT_GROUPS,
  formatIsoDate,
} from '@/core/data/seed';
import { isPastOtDeadline } from '@/core/rules/ot-rules';
import { useAppStore } from '@/core/stores/app-store';
import { CutGroup, OtOrder, WorkPosition } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

interface OtFormModalProps {
  visible: boolean;
  editingOrder: OtOrder | null;
  bypassTimeLock: boolean;
  onClose: () => void;
  onSave: (payload: {
    date: string;
    otShift: string;
    otTimeText: string;
    remark: string;
    group: CutGroup;
    workerCodes: string[];
  }) => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
}

function OtFormInner({
  editingOrder,
  bypassTimeLock,
  onClose,
  onSave,
}: Omit<OtFormModalProps, 'visible'>) {
  const { colors, isDark } = useAppTheme();
  const { state } = useAppStore();
  const insets = useSafeAreaInsets();

  const presets = state.otPresets;

  const dateChoices = useMemo(() => {
    const baseIso = state.serverToday || formatIsoDate(new Date());
    const [y, m, d] = baseIso.split('-').map(Number);
    const base = new Date(y, m - 1, d);
    return [
      { label: 'Hôm qua', iso: formatIsoDate(addDays(base, -1)) },
      { label: 'Hôm nay', iso: formatIsoDate(base) },
      { label: 'Ngày mai', iso: formatIsoDate(addDays(base, 1)) },
    ];
  }, [state.serverToday]);

  const [date, setDate] = useState(editingOrder?.date ?? dateChoices[1].iso);
  const [group, setGroup] = useState<CutGroup | ''>(editingOrder?.group ?? '');
  const [otShift, setOtShift] = useState(editingOrder?.otShift ?? '');
  const [otTimeText, setOtTimeText] = useState(editingOrder?.otTimeText ?? '');
  const [remark, setRemark] = useState(editingOrder?.remark ?? '');
  const [selectedCodes, setSelectedCodes] = useState<string[]>(
    editingOrder?.workers.map((w) => w.employeeCode) ?? []
  );
  const [error, setError] = useState('');
  const [workerSearch, setWorkerSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectableEmployees = useMemo(
    () => state.employees.filter((e) => e.status !== 'resigned'),
    [state.employees]
  );

  const primaryPosByEmpCode = useMemo(() => {
    const posMap = new Map(state.positions.map((p) => [p.id, p]));
    const result = new Map<string, WorkPosition>();
    for (const a of state.assignments) {
      const pos = posMap.get(a.positionId);
      if (!pos) continue;
      if (a.isPrimary || !result.has(a.employeeCode)) {
        result.set(a.employeeCode, pos);
      }
    }
    return result;
  }, [state.assignments, state.positions]);

  const filteredWorkers = useMemo(() => {
    const q = workerSearch.trim().toLowerCase();
    if (!q) return selectableEmployees;
    return selectableEmployees.filter((emp) => {
      const pos = primaryPosByEmpCode.get(emp.code);
      return (
        emp.code.toLowerCase().includes(q) ||
        emp.name.toLowerCase().includes(q) ||
        (pos?.name ?? emp.team).toLowerCase().includes(q) ||
        (pos?.department ?? emp.department).toLowerCase().includes(q)
      );
    });
  }, [workerSearch, selectableEmployees, primaryPosByEmpCode]);

  const selectedSet = useMemo(() => new Set(selectedCodes), [selectedCodes]);
  const renderedWorkers = useMemo(() => filteredWorkers.slice(0, 100), [filteredWorkers]);

  const allSelected =
    filteredWorkers.length > 0 && filteredWorkers.every((e) => selectedSet.has(e.code));
  const deadlineInfo = isPastOtDeadline(date, bypassTimeLock);

  const toggleAllWorkers = () => {
    haptics.light();
    const visibleCodes = filteredWorkers.map((e) => e.code);
    if (allSelected) {
      const drop = new Set(visibleCodes);
      setSelectedCodes((prev) => prev.filter((c) => !drop.has(c)));
    } else {
      const merged = new Set([...selectedCodes, ...visibleCodes]);
      setSelectedCodes(Array.from(merged));
    }
  };

  const toggleWorker = (code: string) => {
    haptics.light();
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleSave = async () => {
    if (submitting) return;
    if (!group) {
      haptics.error();
      setError('Vui lòng chọn Nhóm bộ phận.');
      return;
    }
    if (!otShift.trim() || !otTimeText.trim()) {
      haptics.error();
      setError('Vui lòng chọn Ca tăng ca và nhập Giờ làm thực tế.');
      return;
    }
    if (selectedCodes.length === 0) {
      haptics.error();
      setError('Vui lòng chọn ít nhất 1 nhân viên.');
      return;
    }
    setError('');
    setSubmitting(true);
    const res = await onSave({
      date,
      otShift,
      otTimeText,
      remark,
      group,
      workerCodes: selectedCodes,
    });
    setSubmitting(false);
    if (!res.ok) {
      haptics.error();
      setError(res.message);
    } else {
      haptics.success();
      onClose();
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.screen, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 10,
            backgroundColor: colors.surface,
            borderBottomColor: colors.surfaceBorder,
          },
        ]}>
        <View style={styles.headerBrandWrap}>
          <BrandLogo size={28} />
          <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
            {editingOrder ? `Chỉnh sửa OT #${editingOrder.numericId}` : 'OT Input · Tạo đơn Tăng ca'}
          </Text>
        </View>
        <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
          <X size={20} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={[styles.label, { color: colors.text }]}>1. Ngày tăng ca (Date) *</Text>
        <View style={styles.chipRow}>
          {dateChoices.map((choice) => {
            const active = choice.iso === date;
            return (
              <AnimatedPressable
                key={choice.iso}
                onPress={() => setDate(choice.iso)}
                style={[
                  styles.choiceChip,
                  {
                    backgroundColor: active ? colors.navy : colors.surface,
                    borderColor: active ? colors.navy : colors.surfaceBorder,
                  },
                ]}>
                <Text style={[styles.choiceTitle, { color: active ? colors.onNavy : colors.text }]}>
                  {choice.label}
                </Text>
                <Text
                  style={[
                    styles.choiceSub,
                    { color: active ? colors.onNavyMuted : colors.textMuted },
                  ]}>
                  {choice.iso}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>

        {deadlineInfo.blocked && (
          <View
            style={[
              styles.warnBox,
              {
                backgroundColor: colors.warningSoft,
                borderWidth: isDark ? 1 : 0,
                borderColor: colors.warning,
              },
            ]}>
            <AlertTriangle size={16} color={colors.warning} />
            <Text style={[styles.warnText, { color: colors.onSoftWarning }]}>
              {deadlineInfo.reason}
            </Text>
          </View>
        )}

        <Text style={[styles.label, { color: colors.text }]}>2. Nhóm bộ phận (CUT / Team)</Text>
        <View style={styles.wrapChips}>
          {CUT_GROUPS.map((g) => {
            const active = g === group;
            return (
              <AnimatedPressable
                key={g}
                onPress={() => setGroup(g)}
                style={[
                  styles.miniChip,
                  {
                    backgroundColor: active ? colors.navySoft : colors.surface,
                    borderColor: active ? colors.accent : colors.surfaceBorder,
                  },
                ]}>
                <Text
                  style={[
                    styles.miniChipText,
                    { color: active ? colors.onSoftNavy : colors.textSecondary },
                  ]}>
                  {g}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: colors.text }]}>
          3. Ca tăng ca (OT Shift · Giờ kết thúc ≥ giờ thực tế) *
        </Text>
        <View style={styles.wrapChips}>
          {presets.map((preset) => {
            const active = preset.name === otShift;
            return (
              <AnimatedPressable
                key={preset.id}
                onPress={() => {
                  setOtShift(preset.name);
                  setOtTimeText(preset.defaultTimeText);
                }}
                style={[
                  styles.miniChip,
                  {
                    backgroundColor: active ? colors.navy : colors.surface,
                    borderColor: active ? colors.navy : colors.surfaceBorder,
                  },
                ]}>
                <Text style={[styles.miniChipText, { color: active ? colors.onNavy : colors.text }]}>
                  {preset.name}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: colors.text }]}>
          4. Giờ làm thực tế (OT Time · Hỗ trợ 2 khung giờ) *
        </Text>
        <TextInput
          value={otTimeText}
          onChangeText={setOtTimeText}
          placeholder="VD: 17:00 - 19:15 hoặc 06:30 - 07:30  17:00 - 19:00"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.textInput,
            {
              backgroundColor: colors.surface,
              borderColor: colors.surfaceBorder,
              color: colors.text,
            },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>5. Ghi chú (Remark)</Text>
        <TextInput
          value={remark}
          onChangeText={setRemark}
          placeholder="Lý do hoặc ghi chú tăng ca..."
          placeholderTextColor={colors.textMuted}
          style={[
            styles.textInput,
            {
              backgroundColor: colors.surface,
              borderColor: colors.surfaceBorder,
              color: colors.text,
            },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>6. Chọn danh sách nhân viên *</Text>
        <View
          style={[
            styles.workerSearchBox,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}>
          <Search size={15} color={colors.textMuted} />
          <TextInput
            value={workerSearch}
            onChangeText={setWorkerSearch}
            placeholder="Tìm mã NV, họ tên, bộ phận, vị trí..."
            placeholderTextColor={colors.textMuted}
            style={[styles.workerSearchInput, { color: colors.text }]}
          />
        </View>
        <View
          style={[
            styles.workerPickerCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.surfaceBorder,
            },
          ]}>
          <Pressable
            onPress={toggleAllWorkers}
            style={[styles.selectAllBar, { backgroundColor: colors.warningSoft }]}>
            {allSelected ? (
              <CheckSquare size={18} color={colors.warning} />
            ) : (
              <Square size={18} color={colors.warning} />
            )}
            <Text style={[styles.selectAllText, { color: colors.text }]}>
              {workerSearch.trim()
                ? `Lọc: ${filteredWorkers.length}/${selectableEmployees.length} · Chọn (${selectedCodes.length})`
                : `Tổng: ${selectableEmployees.length} NV · Đã chọn: ${selectedCodes.length} (Bấm chọn tất cả)`}
            </Text>
          </Pressable>

          {renderedWorkers.map((emp) => {
            const checked = selectedSet.has(emp.code);
            const primaryPos = primaryPosByEmpCode.get(emp.code);
            return (
              <Pressable
                key={emp.code}
                onPress={() => toggleWorker(emp.code)}
                style={[
                  styles.workerOption,
                  {
                    backgroundColor: checked ? colors.navySoft : 'transparent',
                    borderTopColor: colors.surfaceBorder,
                  },
                ]}>
                <View style={styles.workerOptLeft}>
                  <Text style={[styles.workerOptName, { color: colors.text }]}>
                    {primaryPos?.name ?? emp.team} · {emp.name}
                  </Text>
                  <Text style={[styles.workerOptCode, { color: colors.textSecondary }]}>
                    {emp.code} · {primaryPos?.department ?? emp.department}
                  </Text>
                </View>
                <View
                  style={[
                    styles.workerCheck,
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
          {filteredWorkers.length > renderedWorkers.length ? (
            <View style={[styles.workerLimitBar, { borderTopColor: colors.surfaceBorder }]}>
              <Text style={[styles.workerOptCode, { color: colors.textMuted }]}>
                Hiển thị {renderedWorkers.length}/{filteredWorkers.length} người. Gõ tìm kiếm ở trên
                để lọc chính xác hơn.
              </Text>
            </View>
          ) : null}
          {filteredWorkers.length === 0 ? (
            <View style={[styles.workerLimitBar, { borderTopColor: colors.surfaceBorder }]}>
              <Text style={[styles.workerOptCode, { color: colors.textMuted }]}>
                Không tìm thấy nhân viên phù hợp.
              </Text>
            </View>
          ) : null}
        </View>

        {error ? <Text style={[styles.errText, { color: colors.dangerText }]}>{error}</Text> : null}
      </ScrollView>

      <View
        style={[
          styles.footer,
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
          <Text style={styles.footerBtnText}>Cancel</Text>
        </AnimatedPressable>
        <AnimatedPressable
          loading={submitting}
          loadingColor={colors.onNavy}
          loadingLabel="Đang lưu..."
          loadingTextStyle={[styles.footerBtnText, { color: colors.onNavy }]}
          onPress={handleSave}
          style={[styles.footerBtn, { backgroundColor: colors.navy }]}>
          <Text style={[styles.footerBtnText, { color: colors.onNavy }]}>Save</Text>
        </AnimatedPressable>
      </View>
    </KeyboardAvoidingView>
  );
}

export function OtFormModal({
  visible,
  editingOrder,
  bypassTimeLock,
  onClose,
  onSave,
}: OtFormModalProps) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {visible ? (
        <OtFormInner
          key={editingOrder?.id ?? 'new-ot'}
          editingOrder={editingOrder}
          bypassTimeLock={bypassTimeLock}
          onClose={onClose}
          onSave={onSave}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  headerBrandWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  closeBtn: {
    padding: 6,
  },
  body: {
    padding: 16,
    gap: 10,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  choiceChip: {
    flex: 1,
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  choiceTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  choiceSub: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  warnBox: {
    borderRadius: 10,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  warnText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  miniChip: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  textInput: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13.5,
    fontWeight: '600',
  },
  workerSearchBox: {
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  workerSearchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    paddingVertical: 8,
  },
  workerLimitBar: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  workerPickerCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  selectAllBar: {
    minHeight: 46,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  selectAllText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  workerOption: {
    minHeight: 50,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  workerOptLeft: {
    flex: 1,
    gap: 2,
  },
  workerOptName: {
    fontSize: 13,
    fontWeight: '700',
  },
  workerOptCode: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  workerCheck: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: 10,
  },
  footerBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
});

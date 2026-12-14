import {
  ArrowLeftRight,
  Briefcase,
  Check,
  KeyRound,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldOff,
  Star,
  Trash2,
  Download,
  FileSpreadsheet,
  UserPlus,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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

import {
  EMPLOYEE_STATUS_OPTIONS,
  EmployeeExcelImportModal,
  GENDER_OPTIONS,
  downloadAndShareEmployeesXlsx,
  getEmployeeStatusMeta,
} from '@/components/admin/employee-excel-modal';
import { EmployeeTransferModal } from '@/components/admin/admin-transfers-view';
import { AnimatedPressable } from '@/components/animated-pressable';
import { BrandLogo } from '@/components/brand-logo';
import { ApiError } from '@/core/api/client';
import { portalApi } from '@/core/api/endpoints';
import { SHOW_MEAL_QR_UI } from '@/core/config/features';
import { MEAL_SHIFTS } from '@/core/data/seed';
import { PERMISSION_LABELS, VISIBLE_PERMISSIONS } from '@/core/rules/org-rules';
import { useAppStore } from '@/core/stores/app-store';
import {
  Employee,
  EmployeeStatus,
  EnrichedAssignment,
  MealShiftId,
  PermissionKey,
} from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

function EmployeeFormModalInner({
  editingEmp,
  onClose,
}: {
  editingEmp: Employee | null;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const { state, createEmployee, updateEmployee } = useAppStore();
  const insets = useSafeAreaInsets();

  const [code, setCode] = useState(editingEmp?.code ?? '');
  const [name, setName] = useState(editingEmp?.name ?? '');
  const [gender, setGender] = useState(editingEmp?.gender ?? '');
  const [status, setStatus] = useState<EmployeeStatus>(editingEmp?.status ?? 'active');
  const [phone, setPhone] = useState(editingEmp?.phone ?? '');
  const [email, setEmail] = useState(editingEmp?.email ?? '');
  const [dateOfBirth, setDateOfBirth] = useState(editingEmp?.dateOfBirth ?? '');
  const [joinDate, setJoinDate] = useState(editingEmp?.joinDate ?? '');
  const [cardUid, setCardUid] = useState(editingEmp?.cardUid ?? '');
  const [pin, setPin] = useState('');
  const [defaultShift, setDefaultShift] = useState<MealShiftId>(
    editingEmp?.defaultShift ?? 'noon'
  );
  const [baseSalary, setBaseSalary] = useState(
    editingEmp?.baseSalary ? String(editingEmp.baseSalary) : ''
  );
  const [allowance, setAllowance] = useState(
    editingEmp?.allowance ? String(editingEmp.allowance) : ''
  );
  const [otHourlyRate, setOtHourlyRate] = useState(
    editingEmp?.otHourlyRate ? String(editingEmp.otHourlyRate) : ''
  );
  const [selectedPositionIds, setSelectedPositionIds] = useState<string[]>([]);
  const [selectedTitleId, setSelectedTitleId] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const togglePos = (posId: string) => {
    haptics.light();
    setSelectedPositionIds((prev) =>
      prev.includes(posId) ? prev.filter((id) => id !== posId) : [...prev, posId]
    );
  };

  const handleSave = async () => {
    if (submitting) return;
    setError('');
    setSubmitting(true);
    if (editingEmp) {
      const res = await updateEmployee(editingEmp.code, {
        name,
        gender,
        status,
        phone,
        email,
        dateOfBirth,
        joinDate,
        cardUid,
        pin,
        defaultShift,
        baseSalary: Number(baseSalary) || 0,
        allowance: Number(allowance) || 0,
        otHourlyRate: Number(otHourlyRate) || 0,
      });
      setSubmitting(false);
      if (!res.ok) {
        haptics.error();
        setError(res.message);
        return;
      }
      haptics.success();
      onClose();
      return;
    }

    if (!selectedTitleId || selectedPositionIds.length === 0) {
      haptics.error();
      setSubmitting(false);
      setError('Vui lòng chọn Chức vụ ban đầu và ít nhất 1 Vị trí công việc.');
      return;
    }

    const res = await createEmployee({
      code,
      name,
      gender,
      status,
      phone,
      email,
      dateOfBirth,
      joinDate,
      cardUid,
      pin,
      defaultShift,
      baseSalary: Number(baseSalary) || 0,
      allowance: Number(allowance) || 0,
      otHourlyRate: Number(otHourlyRate) || 0,
      initialAssignments: selectedPositionIds.map((pid) => ({
        positionId: pid,
        titleId: selectedTitleId,
      })),
    });
    setSubmitting(false);
    if (!res.ok) {
      haptics.error();
      setError(res.message);
      return;
    }
    haptics.success();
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
          <Text style={[styles.modalTitle, { color: colors.text }]}>
            {editingEmp ? `Sửa nhân sự · ${editingEmp.code}` : 'Thêm Nhân sự mới'}
          </Text>
        </View>
        <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
          <X size={20} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.modalBody, { paddingBottom: insets.bottom + 24 }]}>
        {!editingEmp && (
          <>
            <Text style={[styles.label, { color: colors.text }]}>Mã nhân viên *</Text>
            <TextInput
              value={code}
              onChangeText={setCode}
              autoCapitalize="characters"
              placeholder="Nhập mã nhân viên"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
              ]}
            />
          </>
        )}

        <Text style={[styles.label, { color: colors.text }]}>Họ và tên *</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Nhập họ tên nhân viên..."
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>Số điện thoại (SĐT)</Text>
        <TextInput
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="Nhập số điện thoại"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>Email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          placeholder="Nhập email"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
          ]}
        />

        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Text style={[styles.label, { color: colors.text }]}>Ngày sinh</Text>
            <TextInput
              value={dateOfBirth}
              onChangeText={setDateOfBirth}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
              ]}
            />
          </View>
          <View style={styles.col}>
            <Text style={[styles.label, { color: colors.text }]}>Ngày vào cty</Text>
            <TextInput
              value={joinDate}
              onChangeText={setJoinDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
              ]}
            />
          </View>
        </View>

        <Text style={[styles.label, { color: colors.text }]}>Giới tính</Text>
        <View style={styles.chipWrap}>
          {GENDER_OPTIONS.map((g) => {
            const active = gender === g;
            return (
              <AnimatedPressable
                key={g}
                onPress={() => setGender(active ? '' : g)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.navy : colors.surface,
                    borderColor: active ? colors.navy : colors.surfaceBorder,
                  },
                ]}>
                <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>
                  {g}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: colors.text }]}>Tình trạng nhân sự</Text>
        <View style={styles.chipWrap}>
          {EMPLOYEE_STATUS_OPTIONS.map((opt) => {
            const active = status === opt.key;
            return (
              <AnimatedPressable
                key={opt.key}
                onPress={() => setStatus(opt.key)}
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

        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Text style={[styles.label, { color: colors.text }]}>Mã thẻ RFID</Text>
            <TextInput
              value={cardUid}
              onChangeText={setCardUid}
              keyboardType="number-pad"
              placeholder="Tự sinh nếu trống"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
              ]}
            />
          </View>
          <View style={styles.col}>
            <Text style={[styles.label, { color: colors.text }]}>PIN ký OT</Text>
            <TextInput
              value={pin}
              onChangeText={setPin}
              keyboardType="number-pad"
              placeholder={editingEmp ? 'Trống = giữ nguyên' : 'Để trống = mặc định'}
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
              ]}
            />
          </View>
        </View>

        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Text style={[styles.label, { color: colors.text }]}>Lương cơ bản (VNĐ)</Text>
            <TextInput
              value={baseSalary}
              onChangeText={setBaseSalary}
              keyboardType="numeric"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
              ]}
            />
          </View>
          <View style={styles.col}>
            <Text style={[styles.label, { color: colors.text }]}>Phụ cấp (VNĐ)</Text>
            <TextInput
              value={allowance}
              onChangeText={setAllowance}
              keyboardType="numeric"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
              ]}
            />
          </View>
        </View>

        <Text style={[styles.label, { color: colors.text }]}>Đơn giá tăng ca OT / giờ (VNĐ)</Text>
        <TextInput
          value={otHourlyRate}
          onChangeText={setOtHourlyRate}
          keyboardType="numeric"
          placeholder="0"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
          ]}
        />

        {SHOW_MEAL_QR_UI && (
          <>
            <Text style={[styles.label, { color: colors.text }]}>Ca ăn mặc định</Text>
            <View style={styles.chipWrap}>
              {MEAL_SHIFTS.map((s) => {
                const active = s.id === defaultShift;
                return (
                  <AnimatedPressable
                    key={s.id}
                    onPress={() => setDefaultShift(s.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.navy : colors.surface,
                        borderColor: active ? colors.navy : colors.surfaceBorder,
                      },
                    ]}>
                    <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>
                      {s.shortLabel}
                    </Text>
                  </AnimatedPressable>
                );
              })}
            </View>
          </>
        )}

        {!editingEmp && (
          <>
            <Text style={[styles.label, { color: colors.text }]}>
              Chức vụ ban đầu *
            </Text>
            <View style={styles.chipWrap}>
              {state.jobTitles.map((t) => {
                const active = t.id === selectedTitleId;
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

            <Text style={[styles.label, { color: colors.text }]}>
              Gán Vị trí công việc (có thể chọn nhiều vị trí) *
            </Text>
            <View
              style={[
                styles.pickerList,
                { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
              ]}>
              {state.positions.map((pos, idx) => {
                const checked = selectedPositionIds.includes(pos.id);
                return (
                  <Pressable
                    key={pos.id}
                    onPress={() => togglePos(pos.id)}
                    style={[
                      styles.pickerRow,
                      idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.surfaceBorder },
                      checked && { backgroundColor: colors.navySoft },
                    ]}>
                    <View style={styles.pickerTextCol}>
                      <Text style={[styles.pickerName, { color: colors.text }]}>{pos.name}</Text>
                      <Text style={[styles.pickerSub, { color: colors.textSecondary }]}>
                        {pos.code} · {pos.department}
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
            </View>
          </>
        )}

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
          loadingLabel="Đang lưu..."
          loadingTextStyle={[styles.footerBtnText, { color: colors.onNavy }]}
          onPress={handleSave}
          style={[styles.footerBtn, { backgroundColor: colors.navy }]}>
          <Text style={[styles.footerBtnText, { color: colors.onNavy }]}>Lưu nhân sự</Text>
        </AnimatedPressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function AssignPositionModalInner({
  employee,
  onClose,
}: {
  employee: Employee;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const { state, addEmployeeAssignment } = useAppStore();
  const insets = useSafeAreaInsets();

  const [positionId, setPositionId] = useState(state.positions[0]?.id ?? '');
  const [titleId, setTitleId] = useState(state.jobTitles[0]?.id ?? 'title-worker');
  const [makePrimary, setMakePrimary] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    if (submitting) return;
    setError('');
    setSubmitting(true);
    const res = await addEmployeeAssignment(employee.code, positionId, titleId, makePrimary);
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
    <View style={[styles.modalScreen, { backgroundColor: colors.background }]}>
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
            Gán vị trí · {employee.name}
          </Text>
        </View>
        <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
          <X size={20} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.modalBody, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={[styles.label, { color: colors.text }]}>1. Chọn Vị trí công việc *</Text>
        <View
          style={[
            styles.pickerList,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}>
          {state.positions.map((pos, idx) => {
            const active = pos.id === positionId;
            return (
              <Pressable
                key={pos.id}
                onPress={() => {
                  haptics.light();
                  setPositionId(pos.id);
                }}
                style={[
                  styles.pickerRow,
                  idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.surfaceBorder },
                  active && { backgroundColor: colors.navySoft },
                ]}>
                <View style={styles.pickerTextCol}>
                  <Text style={[styles.pickerName, { color: colors.text }]}>{pos.name}</Text>
                  <Text style={[styles.pickerSub, { color: colors.textSecondary }]}>
                    {pos.code} · {pos.department}
                  </Text>
                </View>
                {active && <Check size={17} color={colors.accent} strokeWidth={2.8} />}
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: colors.text }]}>2. Chọn Chức vụ tại vị trí này *</Text>
        <View style={styles.chipWrap}>
          {state.jobTitles.map((t) => {
            const active = t.id === titleId;
            return (
              <AnimatedPressable
                key={t.id}
                onPress={() => setTitleId(t.id)}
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

        <Pressable
          onPress={() => {
            haptics.light();
            setMakePrimary((p) => !p);
          }}
          style={[
            styles.primaryToggle,
            {
              backgroundColor: makePrimary ? colors.navySoft : colors.surface,
              borderColor: makePrimary ? colors.navy : colors.surfaceBorder,
            },
          ]}>
          <Star size={16} color={makePrimary ? colors.navy : colors.textMuted} />
          <Text style={[styles.primaryToggleText, { color: colors.text }]}>
            Đặt làm Vị trí công việc chính (Primary)
          </Text>
        </Pressable>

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
          loadingLabel="Đang gán..."
          loadingTextStyle={[styles.footerBtnText, { color: colors.onNavy }]}
          onPress={handleConfirm}
          style={[styles.footerBtn, { backgroundColor: colors.navy }]}>
          <Text style={[styles.footerBtnText, { color: colors.onNavy }]}>Gán vào nhân sự</Text>
        </AnimatedPressable>
      </View>
    </View>
  );
}

function UserPermissionsModalInner({
  employee,
  onClose,
}: {
  employee: Employee;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const {
    currentEmployee,
    revokeEmployeePermissions,
    restoreEmployeePermissions,
    setEmployeePermissions,
  } = useAppStore();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [revoked, setRevoked] = useState(Boolean(employee.permissionsRevoked));
  const [basePerms, setBasePerms] = useState<PermissionKey[]>([]);
  const [selectedPerms, setSelectedPerms] = useState<PermissionKey[]>([]);
  const [busyAction, setBusyAction] = useState<'save' | 'revoke' | 'restore' | null>(null);

  const isSelf = currentEmployee?.code === employee.code;

  useEffect(() => {
    let active = true;
    portalApi
      .getEmployeeProfile(employee.code)
      .then((res) => {
        if (!active) return;
        const base = new Set<PermissionKey>();
        for (const a of res.assignments) {
          for (const p of a.title.permissions ?? []) base.add(p);
        }
        setBasePerms(Array.from(base));
        setSelectedPerms(res.permissions);
        setRevoked(Boolean(res.permissionsRevoked));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [employee.code]);

  const togglePerm = (k: PermissionKey) => {
    haptics.light();
    if (revoked) setRevoked(false);
    setSelectedPerms((prev) =>
      prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]
    );
  };

  const handleSaveCustom = async () => {
    if (busyAction) return;
    setBusyAction('save');
    try {
      const baseSet = new Set(basePerms);
      const selSet = new Set(selectedPerms);
      const grants = selectedPerms.filter((p) => !baseSet.has(p));
      const revokes = basePerms.filter((p) => !selSet.has(p));
      const res = await setEmployeePermissions(employee.code, grants, revokes, revoked);
      if (res.ok) onClose();
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevokeAll = async () => {
    if (busyAction) return;
    setBusyAction('revoke');
    try {
      const res = await revokeEmployeePermissions(employee.code);
      if (res.ok) onClose();
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestore = async () => {
    if (busyAction) return;
    setBusyAction('restore');
    try {
      const res = await restoreEmployeePermissions(employee.code);
      if (res.ok) onClose();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <View style={[styles.modalScreen, { backgroundColor: colors.background }]}>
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
            Phân quyền riêng · {employee.code} ({employee.name})
          </Text>
        </View>
        <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
          <X size={20} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.modalBody, { paddingBottom: insets.bottom + 24 }]}>
        {loading ? (
          <ActivityIndicator size="large" color={colors.accent} style={{ marginTop: 24 }} />
        ) : (
          <>
            <View
              style={[
                styles.primaryToggle,
                {
                  backgroundColor: revoked ? colors.dangerSoft : colors.navySoft,
                  borderColor: revoked ? colors.danger : colors.accent,
                },
              ]}>
              <Shield size={17} color={revoked ? colors.dangerText : colors.accent} />
              <Text style={[styles.primaryToggleText, { color: colors.text }]}>
                {revoked
                  ? 'Tài khoản này đang bị THU HỒI TOÀN BỘ QUYỀN thao tác (vẫn giữ tài khoản & lịch sử).'
                  : `Đang bật ${selectedPerms.length} quyền hiệu lực cho ${employee.code}.`}
              </Text>
            </View>

            {!isSelf && (
              revoked ? (
                <AnimatedPressable
                  loading={busyAction === 'restore'}
                  disabled={busyAction !== null}
                  loadingColor="#FFFFFF"
                  loadingLabel="Đang khôi phục..."
                  loadingTextStyle={styles.footerBtnText}
                  onPress={() => void handleRestore()}
                  style={[styles.footerBtn, { backgroundColor: colors.successText }]}>
                  <Text style={styles.footerBtnText}>Khôi phục quyền theo Chức vụ</Text>
                </AnimatedPressable>
              ) : (
                <AnimatedPressable
                  loading={busyAction === 'revoke'}
                  disabled={busyAction !== null}
                  loadingColor="#FFFFFF"
                  loadingLabel="Đang thu hồi..."
                  loadingTextStyle={styles.footerBtnText}
                  onPress={() => void handleRevokeAll()}
                  style={[styles.footerBtn, { backgroundColor: colors.danger }]}>
                  <Text style={styles.footerBtnText}>
                    Thu hồi toàn bộ quyền user này (giữ tài khoản)
                  </Text>
                </AnimatedPressable>
              )
            )}

            <Text style={[styles.label, { color: colors.text, marginTop: 8 }]}>
              Hoặc bật / tắt từng quyền riêng cho user này:
            </Text>
            <View style={styles.chipWrap}>
              {VISIBLE_PERMISSIONS.map((perm) => {
                const active = !revoked && selectedPerms.includes(perm);
                return (
                  <AnimatedPressable
                    key={perm}
                    onPress={() => togglePerm(perm)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.navy : colors.surface,
                        borderColor: active ? colors.navy : colors.surfaceBorder,
                      },
                    ]}>
                    <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>
                      {PERMISSION_LABELS[perm]}
                    </Text>
                  </AnimatedPressable>
                );
              })}
            </View>
          </>
        )}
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
          disabled={busyAction !== null}
          onPress={onClose}
          style={[styles.footerBtn, { backgroundColor: colors.surfaceElevated }]}>
          <Text style={[styles.footerBtnText, { color: colors.text }]}>Đóng</Text>
        </AnimatedPressable>
        <AnimatedPressable
          loading={busyAction === 'save'}
          disabled={busyAction !== null}
          loadingColor={colors.onNavy}
          loadingLabel="Đang lưu..."
          loadingTextStyle={[styles.footerBtnText, { color: colors.onNavy }]}
          onPress={() => void handleSaveCustom()}
          style={[styles.footerBtn, { backgroundColor: colors.navy }]}>
          <Text style={[styles.footerBtnText, { color: colors.onNavy }]}>Lưu quyền riêng</Text>
        </AnimatedPressable>
      </View>
    </View>
  );
}

export function AdminEmployeesView() {
  const { colors, isDark } = useAppTheme();
  const {
    state,
    currentEmployee,
    showToast,
    setPrimaryAssignment,
    removeEmployeeAssignment,
    resetEmployeePassword,
    deleteEmployee,
  } = useAppStore();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EmployeeStatus>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [assignTarget, setAssignTarget] = useState<Employee | null>(null);
  const [permTarget, setPermTarget] = useState<Employee | null>(null);
  const [transferTarget, setTransferTarget] = useState<Employee | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const runBusy = useCallback(
    async (key: string, fn: () => Promise<unknown>) => {
      if (busyKey) return;
      setBusyKey(key);
      try {
        await fn();
      } finally {
        setBusyKey(null);
      }
    },
    [busyKey]
  );

  const assignmentsByEmpCode = useMemo(() => {
    const posMap = new Map(state.positions.map((p) => [p.id, p]));
    const titleMap = new Map(state.jobTitles.map((t) => [t.id, t]));
    const map: Record<string, EnrichedAssignment[]> = {};
    for (const a of state.assignments) {
      const position = posMap.get(a.positionId);
      const title = titleMap.get(a.titleId);
      if (!position || !title) continue;
      if (!map[a.employeeCode]) {
        map[a.employeeCode] = [];
      }
      map[a.employeeCode].push({ assignment: a, position, title });
    }
    for (const list of Object.values(map)) {
      if (list.length > 1) {
        list.sort((a, b) => Number(b.assignment.isPrimary) - Number(a.assignment.isPrimary));
      }
    }
    return map;
  }, [state.assignments, state.positions, state.jobTitles]);

  const statusCounts = useMemo(() => {
    const counts: Record<'all' | EmployeeStatus, number> = {
      all: state.employees.length,
      active: 0,
      probation: 0,
      on_leave: 0,
      resigned: 0,
    };
    for (const emp of state.employees) {
      counts[emp.status ?? 'active'] += 1;
    }
    return counts;
  }, [state.employees]);

  const filteredEmployees = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.employees.filter((emp) => {
      if (statusFilter !== 'all' && emp.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const assigns = assignmentsByEmpCode[emp.code] ?? [];
      return (
        emp.code.toLowerCase().includes(q) ||
        emp.name.toLowerCase().includes(q) ||
        emp.cardUid.toLowerCase().includes(q) ||
        emp.phone.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        emp.department.toLowerCase().includes(q) ||
        assigns.some(
          (a) =>
            a.position.name.toLowerCase().includes(q) ||
            a.title.name.toLowerCase().includes(q)
        )
      );
    });
  }, [query, statusFilter, state.employees, assignmentsByEmpCode]);

  const handleQuickExport = useCallback(async () => {
    if (exportingExcel) return;
    setExportingExcel(true);
    try {
      const filename = await downloadAndShareEmployeesXlsx({
        q: query.trim() || undefined,
        status: statusFilter === 'all' ? undefined : statusFilter,
      });
      haptics.success();
      showToast('Đã xuất danh sách Excel', 'success', filename);
    } catch (err: unknown) {
      haptics.error();
      showToast(
        'Xuất Excel thất bại',
        'error',
        err instanceof ApiError ? err.message : 'Vui lòng thử lại.'
      );
    } finally {
      setExportingExcel(false);
    }
  }, [exportingExcel, query, showToast, statusFilter]);

  const handleDeleteEmployee = useCallback(
    (emp: Employee) => {
      if (busyKey) return;
      haptics.warning();
      if (Platform.OS === 'web') {
        void runBusy(`del:${emp.code}`, () => deleteEmployee(emp.code));
        return;
      }
      Alert.alert('Xóa nhân sự', `Xóa nhân viên ${emp.name} (${emp.code}) khỏi hệ thống?`, [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: () => {
            void runBusy(`del:${emp.code}`, () => deleteEmployee(emp.code));
          },
        },
      ]);
    },
    [busyKey, deleteEmployee, runBusy]
  );

  const handleResetPassword = useCallback(
    (emp: Employee) => {
      if (busyKey) return;
      haptics.light();
      if (Platform.OS === 'web') {
        void runBusy(`reset:${emp.code}`, () => resetEmployeePassword(emp.code));
        return;
      }
      Alert.alert(
        'Đặt lại mật khẩu',
        `Đặt lại mật khẩu của ${emp.name} (${emp.code}) về mặc định 123456?`,
        [
          { text: 'Hủy', style: 'cancel' },
          {
            text: 'Đặt lại 123456',
            onPress: () => {
              void runBusy(`reset:${emp.code}`, () => resetEmployeePassword(emp.code));
            },
          },
        ]
      );
    },
    [busyKey, resetEmployeePassword, runBusy]
  );

  const keyExtractor = useCallback((emp: Employee) => emp.id, []);

  const renderEmployeeItem = useCallback(
    ({ item: emp }: { item: Employee }) => {
      const assigns = assignmentsByEmpCode[emp.code] ?? [];
      const isSelf = currentEmployee?.code === emp.code;
      const statusMeta = getEmployeeStatusMeta(emp.status, colors);
      const subParts = [
        emp.gender || null,
        emp.phone ? `SĐT: ${emp.phone}` : null,
        emp.email ? emp.email : null,
        emp.dateOfBirth ? `SN: ${emp.dateOfBirth}` : null,
        emp.joinDate ? `Vào cty: ${emp.joinDate}` : null,
        `Thẻ: ${emp.cardUid}`,
        `${assigns.length} vị trí`,
      ].filter(Boolean);

      return (
        <View
          style={[
            styles.empCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.surfaceBorder,
            },
          ]}>
          <View style={styles.empHeader}>
            <View style={styles.empIdentity}>
              <View style={styles.empNameRow}>
                <View
                  style={[
                    styles.codeBadge,
                    {
                      backgroundColor: colors.navySoft,
                      borderWidth: isDark ? 1 : 0,
                      borderColor: colors.accent,
                    },
                  ]}>
                  <Text style={[styles.codeBadgeText, { color: colors.onSoftNavy }]}>{emp.code}</Text>
                </View>
                <Text style={[styles.empName, { color: colors.text }]}>{emp.name}</Text>
                <View style={[styles.statusBadge, { backgroundColor: statusMeta.bg }]}>
                  <Text style={[styles.statusBadgeText, { color: statusMeta.text }]}>
                    {statusMeta.label}
                  </Text>
                </View>
                {emp.permissionsRevoked && (
                  <View style={[styles.statusBadge, { backgroundColor: colors.dangerSoft }]}>
                    <Text style={[styles.statusBadgeText, { color: colors.onSoftDanger }]}>
                      Đã thu hồi quyền
                    </Text>
                  </View>
                )}
              </View>
              <Text style={[styles.empSub, { color: colors.textMuted }]}>
                {subParts.join(' · ')}
              </Text>
            </View>

            <View style={styles.empActions}>
              <AnimatedPressable
                onPress={() => setTransferTarget(emp)}
                style={[styles.iconBtn, { backgroundColor: colors.surfaceElevated }]}>
                <ArrowLeftRight size={14} color={colors.accent} />
              </AnimatedPressable>
              <AnimatedPressable
                onPress={() => setPermTarget(emp)}
                style={[
                  styles.iconBtn,
                  { backgroundColor: emp.permissionsRevoked ? colors.dangerSoft : colors.surfaceElevated },
                ]}>
                {emp.permissionsRevoked ? (
                  <ShieldOff size={14} color={colors.dangerText} />
                ) : (
                  <Shield size={14} color={colors.accent} />
                )}
              </AnimatedPressable>
              <AnimatedPressable
                loading={busyKey === `reset:${emp.code}`}
                disabled={busyKey !== null}
                loadingColor={colors.warning}
                onPress={() => handleResetPassword(emp)}
                style={[styles.iconBtn, { backgroundColor: colors.surfaceElevated }]}>
                <KeyRound size={14} color={colors.warning} />
              </AnimatedPressable>
              <AnimatedPressable
                onPress={() => {
                  setEditingEmp(emp);
                  setFormOpen(true);
                }}
                style={[styles.iconBtn, { backgroundColor: colors.surfaceElevated }]}>
                <Pencil size={14} color={colors.accent} />
              </AnimatedPressable>
              {!isSelf && (
                <AnimatedPressable
                  loading={busyKey === `del:${emp.code}`}
                  disabled={busyKey !== null}
                  loadingColor={colors.dangerText}
                  onPress={() => handleDeleteEmployee(emp)}
                  style={[styles.iconBtn, { backgroundColor: colors.dangerSoft }]}>
                  <Trash2 size={14} color={colors.dangerText} />
                </AnimatedPressable>
              )}
            </View>
          </View>

          {/* Assigned Positions & Titles */}
          <View style={styles.assignList}>
            {assigns.map(({ assignment, position, title }) => (
              <View
                key={assignment.id}
                style={[
                  styles.assignRow,
                  {
                    backgroundColor: assignment.isPrimary
                      ? colors.navySoft
                      : colors.surfaceElevated,
                    borderColor: assignment.isPrimary ? colors.accent : colors.surfaceBorder,
                  },
                ]}>
                <View style={styles.assignLeft}>
                  <View style={styles.assignTitleLine}>
                    <Briefcase
                      size={13}
                      color={assignment.isPrimary ? colors.accent : colors.textSecondary}
                    />
                    <Text style={[styles.assignPosName, { color: colors.text }]} numberOfLines={1}>
                      {position.name}
                    </Text>
                  </View>
                  <Text style={[styles.assignJobTitle, { color: colors.textSecondary }]}>
                    {title.name} · {assignment.isPrimary ? 'Chính' : 'Kiêm nhiệm'}
                  </Text>
                </View>

                <View style={styles.assignBtns}>
                  {!assignment.isPrimary && (
                    <AnimatedPressable
                      loading={busyKey === `primary:${assignment.id}`}
                      disabled={busyKey !== null}
                      loadingColor={colors.accent}
                      onPress={() =>
                        void runBusy(`primary:${assignment.id}`, () =>
                          setPrimaryAssignment(emp.code, assignment.id)
                        )
                      }
                      style={[styles.miniAction, { backgroundColor: colors.surface }]}>
                      <Text style={[styles.miniActionText, { color: colors.accent }]}>Đặt chính</Text>
                    </AnimatedPressable>
                  )}
                  {assigns.length > 1 && (
                    <AnimatedPressable
                      loading={busyKey === `rm:${assignment.id}`}
                      disabled={busyKey !== null}
                      loadingColor={colors.dangerText}
                      onPress={() => {
                        void runBusy(`rm:${assignment.id}`, () =>
                          removeEmployeeAssignment(assignment.id)
                        );
                      }}
                      style={[
                        styles.miniAction,
                        {
                          backgroundColor: colors.dangerSoft,
                          borderWidth: isDark ? 1 : 0,
                          borderColor: colors.dangerText,
                        },
                      ]}>
                      <Text style={[styles.miniActionText, { color: colors.onSoftDanger }]}>Gỡ</Text>
                    </AnimatedPressable>
                  )}
                </View>
              </View>
            ))}
          </View>

          <AnimatedPressable
            onPress={() => setAssignTarget(emp)}
            style={[
              styles.assignAddBtn,
              { borderColor: colors.accent, backgroundColor: colors.surfaceElevated },
            ]}>
            <Plus size={15} color={colors.accent} />
            <Text style={[styles.assignAddText, { color: colors.onSoftNavy }]}>
              Gán thêm Vị trí & Chức vụ
            </Text>
          </AnimatedPressable>
        </View>
      );
    },
    [
      assignmentsByEmpCode,
      busyKey,
      colors,
      currentEmployee?.code,
      handleDeleteEmployee,
      handleResetPassword,
      isDark,
      removeEmployeeAssignment,
      runBusy,
      setPrimaryAssignment,
    ]
  );

  return (
    <View style={styles.container}>
      <View style={styles.stickyControls}>
        <View style={styles.topActions}>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
            ]}>
            <Search size={16} color={colors.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Tìm mã NV, tên, SĐT, vị trí, chức vụ..."
              placeholderTextColor={colors.textMuted}
              style={[styles.searchInput, { color: colors.text }]}
            />
          </View>
          <AnimatedPressable
            onPress={() => {
              setEditingEmp(null);
              setFormOpen(true);
            }}
            style={[styles.addBtn, { backgroundColor: colors.navy }]}>
            <UserPlus size={16} color={colors.onNavy} />
            <Text style={[styles.addBtnText, { color: colors.onNavy }]}>Thêm</Text>
          </AnimatedPressable>
        </View>

        <View style={styles.excelBar}>
          <AnimatedPressable
            loading={exportingExcel}
            loadingColor={colors.accent}
            loadingLabel="Đang xuất..."
            loadingTextStyle={[styles.excelBtnText, { color: colors.text }]}
            onPress={handleQuickExport}
            style={[
              styles.excelBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.surfaceBorder,
              },
            ]}>
            <Download size={15} color={colors.accent} />
            <Text style={[styles.excelBtnText, { color: colors.text }]}>Xuất Excel</Text>
          </AnimatedPressable>
          <AnimatedPressable
            onPress={() => setExcelModalOpen(true)}
            style={[
              styles.excelBtn,
              {
                backgroundColor: colors.navySoft,
                borderColor: colors.accent,
              },
            ]}>
            <FileSpreadsheet size={15} color={colors.onSoftNavy} />
            <Text style={[styles.excelBtnText, { color: colors.onSoftNavy }]}>
              Nhập / File mẫu (1.000+ NV)
            </Text>
          </AnimatedPressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statusFilterRow}>
          {[
            { key: 'all' as const, label: 'Tất cả' },
            ...EMPLOYEE_STATUS_OPTIONS,
          ].map((item) => {
            const active = statusFilter === item.key;
            return (
              <AnimatedPressable
                key={item.key}
                onPress={() => setStatusFilter(item.key)}
                style={[
                  styles.statusFilterPill,
                  {
                    backgroundColor: active ? colors.navy : colors.surface,
                    borderColor: active ? colors.navy : colors.surfaceBorder,
                  },
                ]}>
                <Text
                  style={[
                    styles.statusFilterText,
                    { color: active ? colors.onNavy : colors.textSecondary },
                  ]}>
                  {item.label} ({statusCounts[item.key]})
                </Text>
              </AnimatedPressable>
            );
          })}
        </ScrollView>

        <Text style={[styles.countHint, { color: colors.textSecondary }]}>
          Hiển thị {filteredEmployees.length} / {state.employees.length} nhân sự
        </Text>
      </View>

      <FlatList
        data={filteredEmployees}
        keyExtractor={keyExtractor}
        renderItem={renderEmployeeItem}
        contentContainerStyle={styles.listContent}
        initialNumToRender={5}
        maxToRenderPerBatch={5}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        keyboardShouldPersistTaps="handled"
      />

      <Modal visible={formOpen} animationType="slide" onRequestClose={() => setFormOpen(false)}>
        {formOpen ? (
          <EmployeeFormModalInner
            key={editingEmp?.code ?? 'new-emp'}
            editingEmp={editingEmp}
            onClose={() => setFormOpen(false)}
          />
        ) : null}
      </Modal>

      <Modal
        visible={Boolean(assignTarget)}
        animationType="slide"
        onRequestClose={() => setAssignTarget(null)}>
        {assignTarget ? (
          <AssignPositionModalInner
            key={assignTarget.code}
            employee={assignTarget}
            onClose={() => setAssignTarget(null)}
          />
        ) : null}
      </Modal>

      <EmployeeExcelImportModal
        visible={excelModalOpen}
        onClose={() => setExcelModalOpen(false)}
        currentQuery={query.trim()}
        currentStatus={statusFilter === 'all' ? undefined : statusFilter}
      />

      <Modal
        visible={Boolean(permTarget)}
        animationType="slide"
        onRequestClose={() => setPermTarget(null)}>
        {permTarget ? (
          <UserPermissionsModalInner
            key={permTarget.code}
            employee={permTarget}
            onClose={() => setPermTarget(null)}
          />
        ) : null}
      </Modal>

      <EmployeeTransferModal
        visible={Boolean(transferTarget)}
        initialEmployee={transferTarget}
        onClose={() => setTransferTarget(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  stickyControls: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 10,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 28,
    gap: 12,
  },
  topActions: {
    flexDirection: 'row',
    gap: 8,
  },
  searchBox: {
    flex: 1,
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
  },
  addBtn: {
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  countHint: {
    fontSize: 12,
    fontWeight: '600',
  },
  empCard: {
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  empHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  empIdentity: {
    flex: 1,
    gap: 4,
  },
  empNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  codeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  codeBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  empName: {
    fontSize: 15,
    fontWeight: '800',
  },
  empSub: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  empActions: {
    flexDirection: 'row',
    gap: 6,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  assignList: {
    gap: 6,
  },
  assignRow: {
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  assignLeft: {
    flex: 1,
    gap: 2,
  },
  assignTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  assignPosName: {
    fontSize: 12.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  assignJobTitle: {
    fontSize: 11,
    fontWeight: '600',
  },
  assignBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  miniAction: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  miniActionText: {
    fontSize: 11,
    fontWeight: '700',
  },
  assignAddBtn: {
    minHeight: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  assignAddText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  modalScreen: {
    flex: 1,
  },
  modalHeader: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    flexShrink: 1,
  },
  closeBtn: {
    padding: 6,
  },
  modalBody: {
    padding: 16,
    gap: 10,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },
  input: {
    minHeight: 46,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13.5,
    fontWeight: '600',
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  col: {
    flex: 1,
    gap: 6,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  pickerList: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  pickerRow: {
    minHeight: 50,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pickerTextCol: {
    flex: 1,
    gap: 2,
  },
  pickerName: {
    fontSize: 13,
    fontWeight: '700',
  },
  pickerSub: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryToggle: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  primaryToggleText: {
    fontSize: 13,
    fontWeight: '700',
  },
  errText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  modalFooter: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: 10,
  },
  footerBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  excelBar: {
    flexDirection: 'row',
    gap: 8,
  },
  excelBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  excelBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  statusFilterRow: {
    gap: 6,
    paddingVertical: 2,
  },
  statusFilterPill: {
    minHeight: 34,
    paddingHorizontal: 11,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusFilterText: {
    fontSize: 12,
    fontWeight: '700',
  },
  statusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  statusBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
});


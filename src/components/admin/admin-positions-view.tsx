import {
  Building2,
  Check,
  Factory as FactoryIcon,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import {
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
import { getPositionMembers } from '@/core/rules/org-rules';
import { useAppStore } from '@/core/stores/app-store';
import { Factory, WorkPosition } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

function PositionFormModalInner({
  editingPos,
  onClose,
}: {
  editingPos: WorkPosition | null;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const { state, createPosition, updatePosition } = useAppStore();
  const insets = useSafeAreaInsets();

  const [code, setCode] = useState(editingPos?.code ?? '');
  const [name, setName] = useState(editingPos?.name ?? '');
  const [department, setDepartment] = useState(editingPos?.department ?? '');
  const [location, setLocation] = useState(editingPos?.location ?? '');
  const [description, setDescription] = useState(editingPos?.description ?? '');
  const [factoryId, setFactoryId] = useState<string | null>(editingPos?.factoryId ?? null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSave = async () => {
    if (submitting) return;
    setError('');
    setSubmitting(true);
    const res = editingPos
      ? await updatePosition(editingPos.id, { code, name, department, location, description, factoryId })
      : await createPosition({ code, name, department, location, description, factoryId });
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
            {editingPos ? `Sửa Vị trí · ${editingPos.code}` : 'Tạo Vị trí công việc mới'}
          </Text>
        </View>
        <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
          <X size={20} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.modalBody, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={[styles.label, { color: colors.text }]}>Mã vị trí *</Text>
        <TextInput
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          placeholder="VD: SX1-QA02"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>Tên vị trí công việc *</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="VD: Kiểm tra chất lượng đầu chuyền"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>Thuộc Nhà máy</Text>
        <View style={styles.chipWrap}>
          {[{ id: null as string | null, name: 'Chưa gắn nhà máy', isActive: true }, ...state.factories]
            .filter((fac) => fac.isActive || fac.id === factoryId)
            .map((fac) => {
              const active = fac.id === factoryId;
              return (
                <AnimatedPressable
                  key={fac.id ?? 'none'}
                  onPress={() => setFactoryId(fac.id)}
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

        <Text style={[styles.label, { color: colors.text }]}>Thuộc Xưởng / Khối bộ phận *</Text>
        <TextInput
          value={department}
          onChangeText={setDepartment}
          placeholder="VD: Xưởng Sản Xuất 1"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>Khu vực làm việc</Text>
        <TextInput
          value={location}
          onChangeText={setLocation}
          placeholder="VD: Xưởng 1 · Tầng 1"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>Mô tả công việc</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          multiline
          placeholder="Mô tả nhiệm vụ chính của vị trí này..."
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            styles.multiline,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
          ]}
        />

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
          <Text style={[styles.footerBtnText, { color: colors.onNavy }]}>Lưu vị trí</Text>
        </AnimatedPressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function BatchAssignMembersModalInner({
  position,
  onClose,
}: {
  position: WorkPosition;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const { state, assignEmployeesToPosition } = useAppStore();
  const insets = useSafeAreaInsets();

  const initialCodes = useMemo(
    () =>
      state.assignments
        .filter((a) => a.positionId === position.id)
        .map((a) => a.employeeCode),
    [state.assignments, position.id]
  );

  const [selectedCodes, setSelectedCodes] = useState<string[]>(initialCodes);
  const [titleIdForNew, setTitleIdForNew] = useState<string>(
    state.jobTitles[0]?.id ?? 'title-worker'
  );
  const [memberQuery, setMemberQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedSet = useMemo(() => new Set(selectedCodes), [selectedCodes]);

  const filteredEmployees = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    const list = state.employees.filter((e) => e.status !== 'resigned');
    if (!q) return list;
    return list.filter(
      (e) =>
        e.code.toLowerCase().includes(q) ||
        e.name.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q)
    );
  }, [memberQuery, state.employees]);

  const visibleEmployees = useMemo(() => filteredEmployees.slice(0, 100), [filteredEmployees]);

  const toggleCode = (code: string) => {
    haptics.light();
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleSave = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await assignEmployeesToPosition(position.id, selectedCodes, titleIdForNew);
      if (res.ok) {
        haptics.success();
        onClose();
      } else {
        haptics.error();
      }
    } finally {
      setSubmitting(false);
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
            Nhân sự tại · {position.name}
          </Text>
        </View>
        <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
          <X size={20} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.modalBody, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={[styles.label, { color: colors.text }]}>
          Chức vụ áp dụng cho nhân sự mới thêm vào vị trí này:
        </Text>
        <View style={styles.chipWrap}>
          {state.jobTitles.map((t) => {
            const active = t.id === titleIdForNew;
            return (
              <AnimatedPressable
                key={t.id}
                onPress={() => setTitleIdForNew(t.id)}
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
          Tick chọn danh sách nhân viên thuộc vị trí này ({selectedCodes.length}/{state.employees.length}):
        </Text>
        <View
          style={[
            styles.memberSearchBox,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}>
          <Search size={15} color={colors.textMuted} />
          <TextInput
            value={memberQuery}
            onChangeText={setMemberQuery}
            placeholder="Tìm mã NV, họ tên, bộ phận..."
            placeholderTextColor={colors.textMuted}
            style={[styles.memberSearchInput, { color: colors.text }]}
          />
        </View>
        <View
          style={[
            styles.pickerList,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}>
          {visibleEmployees.map((emp, idx) => {
            const checked = selectedSet.has(emp.code);
            return (
              <Pressable
                key={emp.code}
                onPress={() => toggleCode(emp.code)}
                style={[
                  styles.pickerRow,
                  idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.surfaceBorder },
                  checked && { backgroundColor: colors.navySoft },
                ]}>
                <View style={styles.pickerTextCol}>
                  <Text style={[styles.pickerName, { color: colors.text }]}>
                    {emp.code} · {emp.name}
                  </Text>
                  <Text style={[styles.pickerSub, { color: colors.textSecondary }]}>
                    {emp.department}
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
          {filteredEmployees.length > visibleEmployees.length ? (
            <View
              style={[
                styles.pickerLimitRow,
                { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.surfaceBorder },
              ]}>
              <Text style={[styles.pickerSub, { color: colors.textMuted }]}>
                Hiển thị {visibleEmployees.length}/{filteredEmployees.length} nhân sự. Nhập tên hoặc
                mã NV ở trên để lọc.
              </Text>
            </View>
          ) : null}
        </View>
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
          <Text style={styles.footerBtnText}>Đóng</Text>
        </AnimatedPressable>
        <AnimatedPressable
          loading={submitting}
          loadingColor={colors.onNavy}
          loadingLabel="Đang cập nhật..."
          loadingTextStyle={[styles.footerBtnText, { color: colors.onNavy }]}
          onPress={handleSave}
          style={[styles.footerBtn, { backgroundColor: colors.navy }]}>
          <Text style={[styles.footerBtnText, { color: colors.onNavy }]}>Cập nhật phân bổ</Text>
        </AnimatedPressable>
      </View>
    </View>
  );
}

function FactoryManagerModalInner({ onClose }: { onClose: () => void }) {
  const { colors } = useAppTheme();
  const { state, createFactory, updateFactory, deleteFactory } = useAppStore();
  const positions = state.positions;
  const insets = useSafeAreaInsets();

  const [editing, setEditing] = useState<Factory | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [unitName, setUnitName] = useState('');
  const [address, setAddress] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fillForm = (fac: Factory | null) => {
    setEditing(fac);
    setCode(fac?.code ?? '');
    setName(fac?.name ?? '');
    setUnitName(fac?.unitName ?? '');
    setAddress(fac?.address ?? '');
    setIsActive(fac?.isActive ?? true);
    setError('');
  };

  const positionCount = (factoryId: string) => positions.filter((p) => p.factoryId === factoryId).length;

  const handleSave = async () => {
    if (submitting || deletingId) return;
    setSubmitting(true);
    setError('');
    try {
      const input = { code, name, unitName, address, isActive };
      const res = editing ? await updateFactory(editing.id, input) : await createFactory(input);
      if (!res.ok) {
        haptics.error();
        setError(res.message);
        return;
      }
      haptics.success();
      fillForm(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (fac: Factory) => {
    if (submitting || deletingId) return;
    setDeletingId(fac.id);
    try {
      const res = await deleteFactory(fac.id);
      if (res.ok) {
        haptics.success();
        if (editing?.id === fac.id) fillForm(null);
      } else {
        haptics.error();
      }
    } finally {
      setDeletingId(null);
    }
  };

  const inputStyle = [
    styles.input,
    { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
  ];

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.modalScreen, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.modalHeader,
          { paddingTop: insets.top + 10, backgroundColor: colors.surface, borderBottomColor: colors.surfaceBorder },
        ]}>
        <View style={styles.modalBrand}>
          <BrandLogo size={26} />
          <Text style={[styles.modalTitle, { color: colors.text }]}>Nhà máy / Đơn vị</Text>
        </View>
        <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
          <X size={20} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.modalBody, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={[styles.pickerSub, { color: colors.textSecondary }]}>
          Cấp tổ chức: Đơn vị → Nhà máy → Bộ phận / Xưởng → Chuyền / Vị trí. Gắn vị trí vào nhà máy ở
          màn hình Sửa vị trí.
        </Text>

        {state.factories.length === 0 ? (
          <Text style={[styles.noMembers, { color: colors.textMuted }]}>Chưa có nhà máy nào.</Text>
        ) : (
          <View style={[styles.pickerList, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
            {state.factories.map((fac, idx) => (
              <View
                key={fac.id}
                style={[
                  styles.pickerRow,
                  idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.surfaceBorder },
                  editing?.id === fac.id && { backgroundColor: colors.navySoft },
                ]}>
                <View style={styles.pickerTextCol}>
                  <Text style={[styles.pickerName, { color: colors.text }]}>
                    {fac.code} · {fac.name}
                    {fac.isActive ? '' : ' (Tạm ngưng)'}
                  </Text>
                  <Text style={[styles.pickerSub, { color: colors.textSecondary }]}>
                    {[fac.unitName, fac.address].filter(Boolean).join(' · ') || 'Chưa ghi đơn vị'} ·{' '}
                    {positionCount(fac.id)} vị trí
                  </Text>
                </View>
                <AnimatedPressable
                  onPress={() => fillForm(fac)}
                  style={[styles.editBtn, { backgroundColor: colors.surfaceElevated }]}>
                  <Pencil size={14} color={colors.accent} />
                </AnimatedPressable>
                <AnimatedPressable
                  loading={deletingId === fac.id}
                  disabled={submitting || Boolean(deletingId)}
                  loadingColor={colors.dangerText}
                  onPress={() => handleDelete(fac)}
                  style={[styles.editBtn, { backgroundColor: colors.surfaceElevated }]}>
                  <Trash2 size={14} color={colors.dangerText} />
                </AnimatedPressable>
              </View>
            ))}
          </View>
        )}

        <Text style={[styles.label, { color: colors.text, marginTop: 12 }]}>
          {editing ? `Sửa nhà máy · ${editing.code}` : 'Thêm nhà máy mới'}
        </Text>
        <TextInput
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          placeholder="Mã nhà máy * (VD: NM1)"
          placeholderTextColor={colors.textMuted}
          style={inputStyle}
        />
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Tên nhà máy * (VD: Nhà máy May Sơn Tùng 1)"
          placeholderTextColor={colors.textMuted}
          style={inputStyle}
        />
        <TextInput
          value={unitName}
          onChangeText={setUnitName}
          placeholder="Thuộc đơn vị / công ty"
          placeholderTextColor={colors.textMuted}
          style={inputStyle}
        />
        <TextInput
          value={address}
          onChangeText={setAddress}
          placeholder="Địa chỉ"
          placeholderTextColor={colors.textMuted}
          style={inputStyle}
        />
        {editing ? (
          <View style={styles.chipWrap}>
            {[
              { v: true, l: 'Đang hoạt động' },
              { v: false, l: 'Tạm ngưng' },
            ].map((opt) => {
              const active = isActive === opt.v;
              return (
                <AnimatedPressable
                  key={opt.l}
                  onPress={() => setIsActive(opt.v)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.navy : colors.surface,
                      borderColor: active ? colors.navy : colors.surfaceBorder,
                    },
                  ]}>
                  <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>{opt.l}</Text>
                </AnimatedPressable>
              );
            })}
          </View>
        ) : null}
        {error ? <Text style={[styles.errText, { color: colors.dangerText }]}>{error}</Text> : null}
      </ScrollView>

      <View
        style={[
          styles.modalFooter,
          { paddingBottom: Math.max(14, insets.bottom), backgroundColor: colors.surface, borderTopColor: colors.surfaceBorder },
        ]}>
        <AnimatedPressable
          disabled={submitting}
          onPress={() => (editing ? fillForm(null) : onClose())}
          style={[styles.footerBtn, { backgroundColor: colors.danger }]}>
          <Text style={styles.footerBtnText}>{editing ? 'Bỏ sửa' : 'Đóng'}</Text>
        </AnimatedPressable>
        <AnimatedPressable
          loading={submitting}
          disabled={Boolean(deletingId)}
          loadingColor={colors.onNavy}
          loadingLabel="Đang lưu..."
          loadingTextStyle={[styles.footerBtnText, { color: colors.onNavy }]}
          onPress={handleSave}
          style={[styles.footerBtn, { backgroundColor: colors.navy }]}>
          <Text style={[styles.footerBtnText, { color: colors.onNavy }]}>
            {editing ? 'Lưu nhà máy' : 'Thêm nhà máy'}
          </Text>
        </AnimatedPressable>
      </View>
    </KeyboardAvoidingView>
  );
}

export function AdminPositionsView() {
  const { colors, isDark } = useAppTheme();
  const { state } = useAppStore();

  const [formOpen, setFormOpen] = useState(false);
  const [editingPos, setEditingPos] = useState<WorkPosition | null>(null);
  const [assignPosTarget, setAssignPosTarget] = useState<WorkPosition | null>(null);
  const [factoryManagerOpen, setFactoryManagerOpen] = useState(false);
  /** 'all' = tất cả, 'none' = chưa gắn nhà máy, còn lại = id nhà máy */
  const [factoryFilter, setFactoryFilter] = useState<string>('all');

  const visiblePositions = useMemo(() => {
    if (factoryFilter === 'all') return state.positions;
    if (factoryFilter === 'none') return state.positions.filter((p) => !p.factoryId);
    return state.positions.filter((p) => p.factoryId === factoryFilter);
  }, [state.positions, factoryFilter]);

  const membersByPosId = useMemo(() => {
    const map: Record<string, ReturnType<typeof getPositionMembers>> = {};
    for (const pos of state.positions) {
      map[pos.id] = getPositionMembers(
        pos.id,
        state.employees,
        state.assignments,
        state.jobTitles
      );
    }
    return map;
  }, [state.positions, state.employees, state.assignments, state.jobTitles]);

  const keyExtractor = useCallback((pos: WorkPosition) => pos.id, []);

  const renderPositionItem = useCallback(
    ({ item: pos }: { item: WorkPosition }) => {
      const members = membersByPosId[pos.id] ?? [];
      return (
        <View
          style={[
            styles.posCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.surfaceBorder,
            },
          ]}>
          <View style={styles.posHeader}>
            <View style={styles.posInfo}>
              <View style={styles.posTitleRow}>
                <View
                  style={[
                    styles.codePill,
                    {
                      backgroundColor: colors.navySoft,
                      borderWidth: isDark ? 1 : 0,
                      borderColor: colors.accent,
                    },
                  ]}>
                  <Text style={[styles.codePillText, { color: colors.onSoftNavy }]}>{pos.code}</Text>
                </View>
                <Text style={[styles.posName, { color: colors.text }]}>{pos.name}</Text>
              </View>

              {pos.factoryName ? (
                <View style={styles.metaRow}>
                  <FactoryIcon size={13} color={colors.textMuted} />
                  <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                    {pos.factoryName}
                    {pos.unitName ? ` · ${pos.unitName}` : ''}
                  </Text>
                </View>
              ) : null}
              <View style={styles.metaRow}>
                <Building2 size={13} color={colors.textMuted} />
                <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                  {pos.department}
                </Text>
              </View>
              <View style={styles.metaRow}>
                <MapPin size={13} color={colors.textMuted} />
                <Text style={[styles.metaText, { color: colors.textMuted }]}>
                  {pos.location}
                </Text>
              </View>
            </View>

            <AnimatedPressable
              onPress={() => {
                setEditingPos(pos);
                setFormOpen(true);
              }}
              style={[styles.editBtn, { backgroundColor: colors.surfaceElevated }]}>
              <Pencil size={14} color={colors.accent} />
            </AnimatedPressable>
          </View>

          {/* Member chips preview */}
          {members.length > 0 ? (
            <View style={styles.memberChips}>
              {members.map((m) => (
                <View
                  key={m.assignment.id}
                  style={[styles.memberChip, { backgroundColor: colors.surfaceElevated }]}>
                  <Text style={[styles.memberChipText, { color: colors.text }]}>
                    {m.employee.code} · {m.employee.name} ({m.title.code})
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={[styles.noMembers, { color: colors.textMuted }]}>
              Chưa có nhân viên nào được gán vào vị trí này.
            </Text>
          )}

          <AnimatedPressable
            onPress={() => setAssignPosTarget(pos)}
            style={[
              styles.manageMembersBtn,
              {
                backgroundColor: colors.navySoft,
                borderWidth: isDark ? 1 : 0,
                borderColor: colors.accent,
              },
            ]}>
            <Users size={15} color={colors.accent} />
            <Text style={[styles.manageMembersText, { color: colors.onSoftNavy }]}>
              Quản lý & Gán nhiều nhân sự ({members.length})
            </Text>
          </AnimatedPressable>
        </View>
      );
    },
    [
      colors.accent,
      colors.navySoft,
      colors.onSoftNavy,
      colors.surface,
      colors.surfaceBorder,
      colors.surfaceElevated,
      colors.text,
      colors.textMuted,
      colors.textSecondary,
      isDark,
      membersByPosId,
    ]
  );

  return (
    <View style={styles.container}>
      <View style={styles.stickyControls}>
        <View style={styles.topRow}>
          <Text style={[styles.countHint, { color: colors.textSecondary }]}>
            {visiblePositions.length} Vị trí công việc · Bấm vào vị trí để gán nhiều nhân viên
          </Text>
          <AnimatedPressable
            onPress={() => {
              setEditingPos(null);
              setFormOpen(true);
            }}
            style={[styles.addBtn, { backgroundColor: colors.navy }]}>
            <Plus size={16} color={colors.onNavy} />
            <Text style={[styles.addBtnText, { color: colors.onNavy }]}>Tạo vị trí</Text>
          </AnimatedPressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          <AnimatedPressable
            onPress={() => setFactoryManagerOpen(true)}
            style={[styles.chip, styles.factoryBtn, { backgroundColor: colors.navySoft, borderColor: colors.accent }]}>
            <FactoryIcon size={14} color={colors.accent} />
            <Text style={[styles.chipText, { color: colors.onSoftNavy }]}>
              Nhà máy ({state.factories.length})
            </Text>
          </AnimatedPressable>
          {[
            { id: 'all', name: 'Tất cả' },
            ...state.factories.map((fac) => ({ id: fac.id, name: fac.name })),
            ...(state.factories.length ? [{ id: 'none', name: 'Chưa gắn nhà máy' }] : []),
          ].map((opt) => {
            const active = factoryFilter === opt.id;
            return (
              <AnimatedPressable
                key={opt.id}
                onPress={() => setFactoryFilter(opt.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.navy : colors.surface,
                    borderColor: active ? colors.navy : colors.surfaceBorder,
                  },
                ]}>
                <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>{opt.name}</Text>
              </AnimatedPressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={visiblePositions}
        keyExtractor={keyExtractor}
        renderItem={renderPositionItem}
        contentContainerStyle={styles.listContent}
        initialNumToRender={5}
        maxToRenderPerBatch={5}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
      />

      <Modal visible={formOpen} animationType="slide" onRequestClose={() => setFormOpen(false)}>
        {formOpen ? (
          <PositionFormModalInner
            key={editingPos?.id ?? 'new-pos'}
            editingPos={editingPos}
            onClose={() => setFormOpen(false)}
          />
        ) : null}
      </Modal>

      <Modal
        visible={factoryManagerOpen}
        animationType="slide"
        onRequestClose={() => setFactoryManagerOpen(false)}>
        {factoryManagerOpen ? <FactoryManagerModalInner onClose={() => setFactoryManagerOpen(false)} /> : null}
      </Modal>

      <Modal
        visible={Boolean(assignPosTarget)}
        animationType="slide"
        onRequestClose={() => setAssignPosTarget(null)}>
        {assignPosTarget ? (
          <BatchAssignMembersModalInner
            key={assignPosTarget.id}
            position={assignPosTarget}
            onClose={() => setAssignPosTarget(null)}
          />
        ) : null}
      </Modal>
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
  filterRow: {
    gap: 8,
    paddingRight: 8,
  },
  factoryBtn: {
    flexDirection: 'row',
    gap: 6,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 28,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  countHint: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  addBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  posCard: {
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  posHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  posInfo: {
    flex: 1,
    gap: 4,
  },
  posTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  codePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  codePillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  posName: {
    fontSize: 14.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 12,
    fontWeight: '500',
  },
  editBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  memberChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  memberChipText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  noMembers: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  manageMembersBtn: {
    minHeight: 42,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  manageMembersText: {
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
  multiline: {
    minHeight: 76,
    paddingTop: 10,
    textAlignVertical: 'top',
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
  memberSearchBox: {
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  memberSearchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    paddingVertical: 8,
  },
  pickerLimitRow: {
    paddingHorizontal: 12,
    paddingVertical: 10,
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
});


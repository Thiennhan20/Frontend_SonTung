import { Check, Plus, ShieldCheck, X } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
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
import { PERMISSION_LABELS, VISIBLE_PERMISSIONS } from '@/core/rules/org-rules';
import { useAppStore } from '@/core/stores/app-store';
import { PermissionKey, UserRole } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

function CreateTitleModalInner({ onClose }: { onClose: () => void }) {
  const { colors } = useAppTheme();
  const { createJobTitle } = useAppStore();
  const insets = useSafeAreaInsets();

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [permissions, setPermissions] = useState<PermissionKey[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const togglePerm = (perm: PermissionKey) => {
    haptics.light();
    setPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleSave = async () => {
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const baseRole: UserRole = permissions.includes('admin:hr')
        ? 'admin'
        : permissions.includes('ot:approve')
          ? 'approver'
          : permissions.includes('ot:create')
            ? 'cut_leader'
            : 'worker';

      const res = await createJobTitle({
        code,
        name,
        baseRole,
        permissions,
        description,
      });
      if (!res.ok) {
        haptics.error();
        setError(res.message);
        return;
      }
      haptics.success();
      onClose();
    } finally {
      setSubmitting(false);
    }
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
          <Text style={[styles.modalTitle, { color: colors.text }]}>Thêm Chức vụ mới</Text>
        </View>
        <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
          <X size={20} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.modalBody, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={[styles.label, { color: colors.text }]}>Mã chức vụ *</Text>
        <TextInput
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          placeholder="VD: PHO_XUONG"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>Tên chức vụ *</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="VD: Phó Quản lý Xưởng"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>Mô tả</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="Vai trò và trách nhiệm..."
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, color: colors.text },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>
          Quyền hệ thống đi kèm chức vụ này:
        </Text>
        <View style={styles.permGrid}>
          {VISIBLE_PERMISSIONS.map((perm) => {
            const active = permissions.includes(perm);
            return (
              <AnimatedPressable
                key={perm}
                onPress={() => togglePerm(perm)}
                style={[
                  styles.permChip,
                  {
                    backgroundColor: active ? colors.navy : colors.surface,
                    borderColor: active ? colors.navy : colors.surfaceBorder,
                  },
                ]}>
                {active && <Check size={13} color={colors.onNavy} strokeWidth={2.8} />}
                <Text style={[styles.permChipText, { color: active ? colors.onNavy : colors.text }]}>
                  {PERMISSION_LABELS[perm]}
                </Text>
              </AnimatedPressable>
            );
          })}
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
          loadingLabel="Đang lưu..."
          loadingTextStyle={[styles.footerBtnText, { color: colors.onNavy }]}
          onPress={handleSave}
          style={[styles.footerBtn, { backgroundColor: colors.navy }]}>
          <Text style={[styles.footerBtnText, { color: colors.onNavy }]}>Lưu chức vụ</Text>
        </AnimatedPressable>
      </View>
    </KeyboardAvoidingView>
  );
}

export function AdminTitlesView() {
  const { colors, isDark } = useAppTheme();
  const { state, toggleTitlePermission } = useAppStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);

  const handleTogglePerm = async (titleId: string, perm: PermissionKey) => {
    if (togglingKey) return;
    const key = `${titleId}:${perm}`;
    setTogglingKey(key);
    try {
      await toggleTitlePermission(titleId, perm);
    } finally {
      setTogglingKey(null);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={[styles.container, { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 28 }]}>
      <View style={styles.topRow}>
        <Text style={[styles.countHint, { color: colors.textSecondary }]}>
          Chạm vào từng quyền để bật/tắt phân quyền theo Chức vụ
        </Text>
        <AnimatedPressable
          onPress={() => setModalOpen(true)}
          style={[styles.addBtn, { backgroundColor: colors.navy }]}>
          <Plus size={16} color={colors.onNavy} />
          <Text style={[styles.addBtnText, { color: colors.onNavy }]}>Thêm chức vụ</Text>
        </AnimatedPressable>
      </View>

      {state.jobTitles.map((title) => {
        const holderCount = new Set(
          state.assignments.filter((a) => a.titleId === title.id).map((a) => a.employeeCode)
        ).size;

        return (
          <View
            key={title.id}
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.surfaceBorder,
              },
            ]}>
            <View style={styles.cardHeader}>
              <View style={styles.cardTitleWrap}>
                <ShieldCheck size={17} color={colors.accent} />
                <Text style={[styles.titleName, { color: colors.text }]}>{title.name}</Text>
              </View>
              <View
                style={[
                  styles.countBadge,
                  {
                    backgroundColor: colors.navySoft,
                    borderWidth: isDark ? 1 : 0,
                    borderColor: colors.accent,
                  },
                ]}>
                <Text style={[styles.countBadgeText, { color: colors.onSoftNavy }]}>
                  {holderCount} người
                </Text>
              </View>
            </View>

            <Text style={[styles.titleDesc, { color: colors.textSecondary }]}>
              {title.description}
            </Text>

            <View style={styles.permGrid}>
              {VISIBLE_PERMISSIONS.map((perm) => {
                const enabled = title.permissions.includes(perm);
                const chipKey = `${title.id}:${perm}`;
                const isToggling = togglingKey === chipKey;
                return (
                  <AnimatedPressable
                    key={perm}
                    disabled={togglingKey !== null}
                    onPress={() => void handleTogglePerm(title.id, perm)}
                    style={[
                      styles.permChip,
                      {
                        backgroundColor: enabled ? colors.navySoft : colors.surfaceElevated,
                        borderColor: enabled ? colors.accent : colors.surfaceBorder,
                      },
                    ]}>
                    {isToggling ? (
                      <ActivityIndicator size="small" color={enabled ? colors.accent : colors.textMuted} />
                    ) : (
                      enabled && <Check size={12} color={colors.accent} strokeWidth={2.8} />
                    )}
                    <Text
                      style={[
                        styles.permChipText,
                        { color: enabled ? colors.onSoftNavy : colors.textMuted },
                      ]}>
                      {PERMISSION_LABELS[perm]}
                    </Text>
                  </AnimatedPressable>
                );
              })}
            </View>
          </View>
        );
      })}

      <Modal visible={modalOpen} animationType="slide" onRequestClose={() => setModalOpen(false)}>
        {modalOpen ? <CreateTitleModalInner onClose={() => setModalOpen(false)} /> : null}
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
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
    paddingHorizontal: 12,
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
  card: {
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  titleName: {
    fontSize: 14.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  countBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  countBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  titleDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  permGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 2,
  },
  permChip: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  permChipText: {
    fontSize: 11.5,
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


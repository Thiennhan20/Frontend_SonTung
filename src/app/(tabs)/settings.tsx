import {
  Briefcase,
  ChevronRight,
  KeyRound,
  Lock,
  LogOut,
  MonitorSmartphone,
  Moon,
  RotateCcw,
  Sun,
  UserCircle2,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AnimatedPressable } from '@/components/animated-pressable';
import { AppBrandHeader } from '@/components/app-brand-header';
import { PositionDetailModal } from '@/components/position-detail-modal';
import { ChangePasswordModal, ChangePinModal } from '@/components/security-modals';
import { PERMISSION_LABELS } from '@/core/rules/org-rules';
import { useAppStore, useSyncStatus } from '@/core/stores/app-store';
import { EnrichedAssignment, ThemePreference } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';

const THEME_MODES: { value: ThemePreference; label: string; Icon: typeof Sun }[] = [
  { value: 'system', label: 'Hệ thống', Icon: MonitorSmartphone },
  { value: 'light', label: 'Sáng (Light)', Icon: Sun },
  { value: 'dark', label: 'Tối (Dark)', Icon: Moon },
];

export default function SettingsScreen() {
  const { colors, isDark, preference, setPreference } = useAppTheme();
  const {
    apiBaseUrl,
    currentEmployee,
    currentAssignments,
    activeAssignment,
    currentPermissions,
    logout,
    replaySplash,
    refreshBootstrap,
  } = useAppStore();
  const isSyncing = useSyncStatus();
  const [detailTarget, setDetailTarget] = useState<EnrichedAssignment | null>(null);
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppBrandHeader />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: 14, paddingBottom: 32 },
        ]}>
        {/* Profile + Assigned Positions */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.surfaceBorder,
            },
          ]}>
          <View style={styles.subHeader}>
            <UserCircle2 size={18} color={colors.accent} />
            <Text style={[styles.profileHeading, { color: colors.text }]}>
              Hồ sơ & Vị trí công tác
            </Text>
          </View>

          <View style={[styles.profileMeta, { backgroundColor: colors.surfaceElevated }]}>
            <View style={styles.profileRow}>
              <Text style={[styles.metaKey, { color: colors.textMuted }]}>Vị trí đang chọn:</Text>
              <Text style={[styles.metaVal, { color: colors.accent }]}>
                {activeAssignment?.position.name ?? currentEmployee?.team}
              </Text>
            </View>
            <View style={styles.profileRow}>
              <Text style={[styles.metaKey, { color: colors.textMuted }]}>Bộ phận:</Text>
              <Text style={[styles.metaVal, { color: colors.text }]}>
                {activeAssignment?.position.department ?? currentEmployee?.department}
              </Text>
            </View>
            <View style={styles.profileRow}>
              <Text style={[styles.metaKey, { color: colors.textMuted }]}>Mã thẻ RFID:</Text>
              <Text style={[styles.metaVal, { color: colors.text }]} selectable>
                {currentEmployee?.cardUid}
              </Text>
            </View>
            <View style={styles.profileRow}>
              <Text style={[styles.metaKey, { color: colors.textMuted }]}>API Server:</Text>
              <Text style={[styles.metaVal, { color: colors.textSecondary }]} selectable numberOfLines={1}>
                {apiBaseUrl}
              </Text>
            </View>
          </View>

          {/* All Positions & Job Titles held by this employee */}
          <View style={styles.subSection}>
            <View style={styles.subHeader}>
              <Briefcase size={15} color={colors.accent} />
              <Text style={[styles.subTitle, { color: colors.text }]}>
                Danh sách Vị trí & Chức vụ của bạn ({currentAssignments.length})
              </Text>
            </View>

            {currentAssignments.map((item) => {
              const isActive = activeAssignment?.assignment.id === item.assignment.id;
              return (
                <AnimatedPressable
                  key={item.assignment.id}
                  onPress={() => setDetailTarget(item)}
                  style={[
                    styles.assignRow,
                    {
                      backgroundColor: isActive ? colors.navySoft : colors.surfaceElevated,
                      borderColor: isActive ? colors.accent : colors.surfaceBorder,
                    },
                  ]}>
                  <View style={styles.assignInfo}>
                    <Text style={[styles.assignPos, { color: colors.text }]}>
                      {item.position.name}
                    </Text>
                    <Text style={[styles.assignMeta, { color: colors.textSecondary }]}>
                      {item.title.name} · {item.assignment.isPrimary ? 'Vị trí chính' : 'Kiêm nhiệm'}
                    </Text>
                  </View>
                  <ChevronRight size={16} color={colors.textSecondary} />
                </AnimatedPressable>
              );
            })}
          </View>

          {/* Active Permissions Summary */}
          <View style={styles.subSection}>
            <Text style={[styles.permHeading, { color: colors.textMuted }]}>
              Quyền hạn hiệu lực từ các chức vụ hiện có:
            </Text>
            <View style={styles.permChips}>
              {currentPermissions.map((p) => (
                <View key={p} style={[styles.permChip, { backgroundColor: colors.slateSoft }]}>
                  <Text style={[styles.permChipText, { color: colors.textSecondary }]}>
                    {PERMISSION_LABELS[p]}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.actionRow}>
            <AnimatedPressable
              onPress={() => setPwModalOpen(true)}
              style={[
                styles.halfBtn,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderWidth: 1,
                  borderColor: colors.surfaceBorder,
                },
              ]}>
              <Lock size={15} color={colors.accent} />
              <Text style={[styles.halfBtnText, { color: colors.text }]}>Đổi mật khẩu</Text>
            </AnimatedPressable>

            <AnimatedPressable
              onPress={() => setPinModalOpen(true)}
              style={[
                styles.halfBtn,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderWidth: 1,
                  borderColor: colors.surfaceBorder,
                },
              ]}>
              <KeyRound size={15} color={colors.accent} />
              <Text style={[styles.halfBtnText, { color: colors.text }]}>Đổi mã PIN OT</Text>
            </AnimatedPressable>
          </View>

          <View style={styles.actionRow}>
            <AnimatedPressable
              loading={isSyncing}
              loadingColor={colors.accent}
              loadingLabel="Đang đồng bộ..."
              loadingTextStyle={[styles.halfBtnText, { color: colors.onSoftNavy }]}
              onPress={() => {
                replaySplash();
                void refreshBootstrap();
              }}
              style={[
                styles.halfBtn,
                {
                  backgroundColor: colors.navySoft,
                  borderWidth: isDark ? 1 : 0,
                  borderColor: colors.accent,
                },
              ]}>
              <RotateCcw size={16} color={colors.accent} />
              <Text style={[styles.halfBtnText, { color: colors.onSoftNavy }]}>
                Đồng bộ & Splash
              </Text>
            </AnimatedPressable>

            <AnimatedPressable
              loading={loggingOut}
              loadingColor={colors.dangerText}
              loadingLabel="Đang đăng xuất..."
              loadingTextStyle={[styles.halfBtnText, { color: colors.onSoftDanger }]}
              onPress={() => void handleLogout()}
              style={[
                styles.halfBtn,
                {
                  backgroundColor: colors.dangerSoft,
                  borderWidth: isDark ? 1 : 0,
                  borderColor: colors.dangerText,
                },
              ]}>
              <LogOut size={16} color={colors.dangerText} />
              <Text style={[styles.halfBtnText, { color: colors.onSoftDanger }]}>Đăng xuất</Text>
            </AnimatedPressable>
          </View>
        </View>

        {/* Dark / Light Mode */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.surfaceBorder,
            },
          ]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Giao diện Sáng / Tối
          </Text>

          <View style={styles.themeRow}>
            {THEME_MODES.map(({ value, label, Icon }) => {
              const active = preference === value;
              return (
                <AnimatedPressable
                  key={value}
                  onPress={() => setPreference(value)}
                  style={[
                    styles.themeBtn,
                    {
                      backgroundColor: active ? colors.navy : colors.surfaceElevated,
                      borderColor: active ? colors.navy : colors.surfaceBorder,
                    },
                  ]}>
                  <Icon size={16} color={active ? colors.onNavy : colors.textSecondary} />
                  <Text
                    style={[
                      styles.themeBtnText,
                      { color: active ? colors.onNavy : colors.text },
                    ]}>
                    {label}
                  </Text>
                </AnimatedPressable>
              );
            })}
          </View>
        </View>
      </ScrollView>

      <PositionDetailModal
        visible={Boolean(detailTarget)}
        item={detailTarget}
        onClose={() => setDetailTarget(null)}
      />
      <ChangePasswordModal visible={pwModalOpen} onClose={() => setPwModalOpen(false)} />
      <ChangePinModal visible={pinModalOpen} onClose={() => setPinModalOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    gap: 14,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  profileMeta: {
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  profileRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  metaKey: {
    fontSize: 12,
    fontWeight: '600',
  },
  metaVal: {
    fontSize: 12.5,
    fontWeight: '700',
    flexShrink: 1,
    textAlign: 'right',
  },
  subSection: {
    gap: 7,
  },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  profileHeading: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  subTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  assignRow: {
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  assignInfo: {
    flex: 1,
    gap: 2,
  },
  assignPos: {
    fontSize: 13,
    fontWeight: '700',
  },
  assignMeta: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  permHeading: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  permChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  permChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  permChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  halfBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  halfBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  themeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  themeBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  themeBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});

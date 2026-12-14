import { Building2, CheckCircle2, MapPin, Users, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedPressable } from '@/components/animated-pressable';
import { BrandLogo } from '@/components/brand-logo';
import { portalApi } from '@/core/api/endpoints';
import { getPositionMembers } from '@/core/rules/org-rules';
import { useAppStore } from '@/core/stores/app-store';
import { EnrichedAssignment, PositionMemberView } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';

interface PositionDetailModalProps {
  visible: boolean;
  item: EnrichedAssignment | null;
  onClose: () => void;
}

export function PositionDetailModal({ visible, item, onClose }: PositionDetailModalProps) {
  const { colors } = useAppTheme();
  const { state, activeAssignment, switchActivePosition } = useAppStore();
  const insets = useSafeAreaInsets();
  const [remoteState, setRemoteState] = useState<{
    positionId: string;
    members: PositionMemberView[] | null;
  } | null>(null);
  const [switching, setSwitching] = useState(false);

  const positionId = item?.position.id;

  useEffect(() => {
    if (!visible || !positionId) {
      return;
    }
    let active = true;
    portalApi
      .getPositionMembers(positionId)
      .then((res) => {
        if (active) setRemoteState({ positionId, members: res.members });
      })
      .catch(() => {
        if (active) setRemoteState({ positionId, members: null });
      });
    return () => {
      active = false;
    };
  }, [visible, positionId]);

  if (!item) return null;

  const { position, title, assignment } = item;
  const isCurrentLoaded = remoteState?.positionId === position.id;
  const loadingMembers = visible && !isCurrentLoaded;
  const members: PositionMemberView[] =
    (isCurrentLoaded ? remoteState.members : null) ??
    getPositionMembers(position.id, state.employees, state.assignments, state.jobTitles);
  const isActiveContext = activeAssignment?.position.id === position.id;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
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
          <View style={styles.headerBrand}>
            <BrandLogo size={26} />
            <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
              Chi tiết Vị trí công việc
            </Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
            <X size={20} color={colors.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
          {/* Position Hero */}
          <View
            style={[
              styles.heroCard,
              {
                backgroundColor: colors.navy,
                boxShadow: `0 8px 22px ${colors.shadowColor}`,
              },
            ]}>
            <View style={styles.heroTopRow}>
              <View style={[styles.codePill, { backgroundColor: colors.onNavyOverlay }]}>
                <Text style={[styles.codeText, { color: colors.onNavy }]}>{position.code}</Text>
              </View>
              <View style={[styles.rolePill, { backgroundColor: colors.onNavyOverlay }]}>
                <Text style={[styles.rolePillText, { color: colors.onNavy }]}>
                  {assignment.isPrimary ? 'Vị trí chính' : 'Kiêm nhiệm'}
                </Text>
              </View>
            </View>

            <Text style={[styles.posName, { color: colors.onNavy }]}>{position.name}</Text>
            <Text style={[styles.titleLine, { color: colors.onNavyMuted }]}>
              Chức vụ của bạn: {title.name}
            </Text>

            <View style={styles.metaRow}>
              <Building2 size={14} color={colors.onNavyMuted} />
              <Text style={[styles.metaText, { color: colors.onNavyMuted }]}>
                {position.department}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <MapPin size={14} color={colors.onNavyMuted} />
              <Text style={[styles.metaText, { color: colors.onNavyMuted }]}>
                {position.location}
              </Text>
            </View>

            {position.description ? (
              <Text style={[styles.descText, { color: colors.onNavyMuted }]}>
                {position.description}
              </Text>
            ) : null}

            {!isActiveContext ? (
              <AnimatedPressable
                loading={switching}
                loadingColor="#0F3D6E"
                loadingLabel="Đang chuyển..."
                loadingTextStyle={styles.switchBtnText}
                onPress={async () => {
                  if (switching) return;
                  setSwitching(true);
                  try {
                    const res = await switchActivePosition(position.id);
                    if (res.ok) onClose();
                  } finally {
                    setSwitching(false);
                  }
                }}
                style={styles.switchBtn}>
                <CheckCircle2 size={16} color="#0F3D6E" />
                <Text style={styles.switchBtnText}>Chọn làm vị trí đang thao tác</Text>
              </AnimatedPressable>
            ) : (
              <View style={[styles.activeBanner, { backgroundColor: colors.success }]}>
                <CheckCircle2 size={15} color="#FFFFFF" />
                <Text style={styles.activeBannerText}>Đang chọn làm vị trí thao tác hiện tại</Text>
              </View>
            )}
          </View>

          {/* Colleagues at this position */}
          <View
            style={[
              styles.membersCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.surfaceBorder,
              },
            ]}>
            <View style={styles.membersHeader}>
              <Users size={17} color={colors.accent} />
              <Text style={[styles.membersTitle, { color: colors.text }]}>
                Nhân sự cùng vị trí này ({members.length})
              </Text>
              {loadingMembers ? <ActivityIndicator size="small" color={colors.accent} /> : null}
            </View>

            {members.map((m) => (
              <View
                key={m.assignment.id}
                style={[styles.memberRow, { borderTopColor: colors.surfaceBorder }]}>
                <View style={styles.memberInfo}>
                  <Text style={[styles.memberName, { color: colors.text }]}>
                    {m.employee.name} ({m.employee.code})
                  </Text>
                  <Text style={[styles.memberTitle, { color: colors.textSecondary }]}>
                    {m.title.name}
                  </Text>
                </View>
                <View
                  style={[
                    styles.memberBadge,
                    {
                      backgroundColor: m.assignment.isPrimary
                        ? colors.navySoft
                        : colors.slateSoft,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.memberBadgeText,
                      {
                        color: m.assignment.isPrimary ? colors.onSoftNavy : colors.textSecondary,
                      },
                    ]}>
                    {m.assignment.isPrimary ? 'Chính' : 'Kiêm nhiệm'}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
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
    gap: 10,
  },
  headerBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: '800',
  },
  closeBtn: {
    padding: 6,
  },
  body: {
    padding: 16,
    gap: 14,
  },
  heroCard: {
    borderRadius: 20,
    borderCurve: 'continuous',
    padding: 18,
    gap: 8,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  codePill: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  codeText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  rolePill: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  rolePillText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  posName: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    marginTop: 4,
  },
  titleLine: {
    color: '#E2E8F0',
    fontSize: 13.5,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12.5,
    fontWeight: '500',
  },
  descText: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
  },
  switchBtn: {
    marginTop: 8,
    minHeight: 44,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  switchBtnText: {
    color: '#0F3D6E',
    fontSize: 13,
    fontWeight: '800',
  },
  activeBanner: {
    marginTop: 8,
    minHeight: 40,
    backgroundColor: 'rgba(34,197,94,0.28)',
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  activeBannerText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  membersCard: {
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  membersHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  membersTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  memberRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  memberInfo: {
    flex: 1,
    gap: 2,
  },
  memberName: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  memberTitle: {
    fontSize: 12,
    fontWeight: '500',
  },
  memberBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  memberBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
});


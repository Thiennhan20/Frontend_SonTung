import { Bell } from 'lucide-react-native';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedPressable } from '@/components/animated-pressable';
import { BrandLogo } from '@/components/brand-logo';
import { NotificationsModal } from '@/components/notifications/notifications-modal';
import { ThemeToggleButton } from '@/components/theme-toggle-button';
import { useAppStore, useUnreadNotificationCount } from '@/core/stores/app-store';
import { useAppTheme } from '@/theme/theme-context';

interface AppBrandHeaderProps {
  children?: React.ReactNode;
  onOpenNotifications?: () => void;
}

export function AppBrandHeader({ children, onOpenNotifications }: AppBrandHeaderProps) {
  const { colors } = useAppTheme();
  const { currentEmployee } = useAppStore();
  const { unreadNotificationCount } = useUnreadNotificationCount();
  const insets = useSafeAreaInsets();
  const [notifyOpen, setNotifyOpen] = useState(false);

  const empName = currentEmployee?.name ?? 'Nhân viên';
  const empCode = currentEmployee?.code ?? '';
  const subtitle = empCode ? `${empName} (${empCode})` : empName;

  const handleBellPress = () => {
    if (onOpenNotifications) {
      onOpenNotifications();
    } else {
      setNotifyOpen(true);
    }
  };

  return (
    <>
      <View
        style={[
          styles.stickyHeader,
          {
            paddingTop: insets.top + 10,
            backgroundColor: colors.background,
            borderBottomColor: colors.surfaceBorder,
          },
        ]}>
        <View style={styles.topRow}>
          <View style={styles.brandWrap}>
            <BrandLogo size={38} showWordmark subtitle={subtitle} />
          </View>
          <View style={styles.actions}>
            <AnimatedPressable
              onPress={handleBellPress}
              accessibilityLabel="Hộp thư thông báo"
              style={[
                styles.bellBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.surfaceBorder,
                },
              ]}>
              <Bell size={18} color={colors.accent} />
              {unreadNotificationCount > 0 && (
                <View style={[styles.badge, { backgroundColor: colors.danger }]}>
                  <Text style={styles.badgeText}>{unreadNotificationCount}</Text>
                </View>
              )}
            </AnimatedPressable>
            <ThemeToggleButton compact />
          </View>
        </View>

        {children}
      </View>

      {!onOpenNotifications && notifyOpen ? (
        <NotificationsModal visible={notifyOpen} onClose={() => setNotifyOpen(false)} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  stickyHeader: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  brandWrap: {
    flex: 1,
    minWidth: 0,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
});


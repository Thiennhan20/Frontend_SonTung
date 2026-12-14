import { Tabs } from 'expo-router';
import {
  Clock3,
  Layers,
  LayoutDashboard,
  Settings2,
  UsersRound,
  UtensilsCrossed,
} from 'lucide-react-native';
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SHOW_MEAL_QR_UI } from '@/core/config/features';
import { summarizeOtOrders } from '@/core/rules/ot-rules';
import { useAppStore, useUnreadNotificationCount } from '@/core/stores/app-store';
import { useAppTheme } from '@/theme/theme-context';

export default function TabsLayout() {
  const { colors } = useAppTheme();
  const {
    state,
    currentEmployee,
    currentPermissions,
    effectiveRole,
    isAdmin,
    hasPermission,
  } = useAppStore();
  const { unreadNotificationCount } = useUnreadNotificationCount();
  const insets = useSafeAreaInsets();

  const otStats = summarizeOtOrders(
    state.otOrders,
    currentEmployee?.code ?? '',
    effectiveRole,
    currentPermissions
  );
  const canAccessProd =
    hasPermission('prod:log') || hasPermission('prod:approve') || hasPermission('prod:manage') || isAdmin;
  const canAccessOt = hasPermission('ot:view') || hasPermission('ot:create') || hasPermission('ot:approve');
  const canAccessAdminTab = isAdmin || hasPermission('notify:send') || hasPermission('payroll:manage');

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        freezeOnBlur: true,
        lazy: true,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.tabBarBg,
          borderTopColor: colors.tabBarBorder,
          borderTopWidth: 1,
          height: 60 + insets.bottom,
          paddingBottom: Math.max(8, insets.bottom),
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Tổng quan',
          tabBarBadge: unreadNotificationCount > 0 ? unreadNotificationCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.accent,
            color: '#FFFFFF',
            fontSize: 10.5,
            fontWeight: '700',
          },
          tabBarIcon: ({ color, size }) => (
            <LayoutDashboard size={size - 1} color={color} strokeWidth={2.1} />
          ),
        }}
      />
      <Tabs.Screen
        name="meals"
        options={{
          title: 'Suất ăn QR',
          href: SHOW_MEAL_QR_UI ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <UtensilsCrossed size={size - 1} color={color} strokeWidth={2.1} />
          ),
        }}
      />
      <Tabs.Screen
        name="production"
        options={{
          title: 'Sản xuất',
          href: canAccessProd ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <Layers size={size - 1} color={color} strokeWidth={2.1} />
          ),
        }}
      />
      <Tabs.Screen
        name="overtime"
        options={{
          title: 'Tăng ca OT',
          href: canAccessOt ? undefined : null,
          tabBarBadge: canAccessOt && otStats.unapproved > 0 ? otStats.unapproved : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.danger,
            color: '#FFFFFF',
            fontSize: 10.5,
            fontWeight: '700',
          },
          tabBarIcon: ({ color, size }) => (
            <Clock3 size={size - 1} color={color} strokeWidth={2.1} />
          ),
        }}
      />
      <Tabs.Screen
        name="admin"
        options={{
          title: isAdmin ? 'Nhân sự' : 'Quản lý',
          href: canAccessAdminTab ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <UsersRound size={size - 1} color={color} strokeWidth={2.1} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Cài đặt',
          tabBarIcon: ({ color, size }) => (
            <Settings2 size={size - 1} color={color} strokeWidth={2.1} />
          ),
        }}
      />
    </Tabs>
  );
}

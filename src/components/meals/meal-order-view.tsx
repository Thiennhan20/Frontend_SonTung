import { Check, Lock, Sparkles, Unlock } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { AnimatedPressable } from '@/components/animated-pressable';
import { MEAL_SHIFTS } from '@/core/data/seed';
import {
  getCategoryLabel,
  isMealDateLocked,
  resolveEmployeeMeal,
} from '@/core/rules/meal-rules';
import { useAppStore } from '@/core/stores/app-store';
import { MealCategory, MealShiftId } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

const CATEGORIES: { key: MealCategory; badge: string }[] = [
  { key: 'savory1', badge: 'Mặc định · Quầy 1' },
  { key: 'savory2', badge: 'Tự chọn · Quầy 1' },
  { key: 'noodle', badge: 'Bún/Nước · Quầy 2' },
  { key: 'veg', badge: 'Món Chay · Quầy 3' },
];

export function MealOrderView() {
  const { colors, isDark } = useAppTheme();
  const { state, currentEmployee, selectMeal } = useAppStore();
  const [selectedShift, setSelectedShift] = useState<MealShiftId>('noon');
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const empCode = currentEmployee?.code ?? '';
  const customCount = state.menus.filter((m) => {
    const resolved = resolveEmployeeMeal(
      empCode,
      m.date,
      selectedShift,
      state.menus,
      state.mealSelections
    );
    return !resolved.isAutoDefault && resolved.category !== 'savory1';
  }).length;

  return (
    <View style={styles.container}>
      {/* Shift Selector */}
      <View style={styles.shiftRow}>
        {MEAL_SHIFTS.map((shift) => {
          const active = shift.id === selectedShift;
          return (
            <AnimatedPressable
              key={shift.id}
              onPress={() => setSelectedShift(shift.id)}
              style={[
                styles.shiftPill,
                {
                  backgroundColor: active ? colors.navy : colors.surface,
                  borderColor: active ? colors.navy : colors.surfaceBorder,
                },
              ]}>
              <Text
                style={[
                  styles.shiftTitle,
                  { color: active ? colors.onNavy : colors.text },
                ]}>
                {shift.shortLabel}
              </Text>
              <Text
                style={[
                  styles.shiftTime,
                  { color: active ? colors.onNavyMuted : colors.textMuted },
                ]}>
                {shift.timeRange}
              </Text>
            </AnimatedPressable>
          );
        })}
      </View>

      {/* Rule Banner */}
      <View
        style={[
          styles.ruleBanner,
          {
            backgroundColor: state.bypassTimeLock ? colors.warningSoft : colors.navySoft,
            borderColor: state.bypassTimeLock
              ? colors.warning
              : isDark
                ? colors.accent
                : colors.surfaceBorder,
          },
        ]}>
        <Sparkles size={16} color={state.bypassTimeLock ? colors.warning : colors.accent} />
        <Text
          style={[
            styles.ruleText,
            { color: state.bypassTimeLock ? colors.onSoftWarning : colors.onSoftNavy },
          ]}>
          {state.bypassTimeLock
            ? 'Đang bật Test Mode: Đã mở khóa tất cả các ngày (<48h vẫn chọn được).'
            : `Quy tắc 48h: Không đăng ký sẽ tự động nhận Món Mặn 1. Đã chọn riêng ${customCount}/${state.menus.length} ngày.`}
        </Text>
      </View>

      {/* Weekly Day Cards */}
      {state.menus.map((menu) => {
        const locked =
          menu.lockedByShift?.[selectedShift] ??
          isMealDateLocked(menu.date, selectedShift, state.bypassTimeLock);
        const resolved = resolveEmployeeMeal(
          empCode,
          menu.date,
          selectedShift,
          state.menus,
          state.mealSelections
        );

        return (
          <View
            key={menu.date}
            style={[
              styles.dayCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.surfaceBorder,
              },
            ]}>
            <View style={[styles.dayHeader, { borderBottomColor: colors.surfaceBorder }]}>
              <View>
                <Text style={[styles.dayTitle, { color: colors.text }]}>{menu.weekdayLabel}</Text>
                <Text style={[styles.daySub, { color: colors.textMuted }]}>{menu.date}</Text>
              </View>

              <View
                style={[
                  styles.lockBadge,
                  {
                    backgroundColor: locked ? colors.slateSoft : colors.successSoft,
                    borderWidth: isDark && !locked ? 1 : 0,
                    borderColor: colors.successText,
                  },
                ]}>
                {locked ? (
                  <Lock size={12} color={colors.textSecondary} />
                ) : (
                  <Unlock size={12} color={colors.onSoftSuccess} />
                )}
                <Text
                  style={[
                    styles.lockText,
                    { color: locked ? colors.textSecondary : colors.onSoftSuccess },
                  ]}>
                  {locked ? 'Đã khóa (<48h)' : 'Còn hạn ĐK (>48h)'}
                </Text>
              </View>
            </View>

            <View style={styles.optionsGrid}>
              {CATEGORIES.map((cat) => {
                const isSelected = resolved.category === cat.key;
                const dishName = menu[cat.key];
                const cardKey = `${menu.date}:${selectedShift}:${cat.key}`;
                const isSaving = savingKey === cardKey;
                return (
                  <AnimatedPressable
                    key={cat.key}
                    disabled={savingKey !== null}
                    onPress={async () => {
                      if (savingKey) return;
                      setSavingKey(cardKey);
                      try {
                        const result = await selectMeal(menu.date, selectedShift, cat.key);
                        if (result.ok) haptics.success();
                        else haptics.warning();
                      } finally {
                        setSavingKey(null);
                      }
                    }}
                    style={[
                      styles.optionCard,
                      {
                        backgroundColor: isSelected ? colors.navySoft : colors.surfaceElevated,
                        borderColor: isSelected ? colors.accent : colors.surfaceBorder,
                        opacity: locked && !isSelected ? 0.62 : 1,
                      },
                    ]}>
                    <View style={styles.optionTopRow}>
                      <Text
                        style={[
                          styles.catPill,
                          { color: isSelected ? colors.onSoftNavy : colors.textSecondary },
                        ]}
                        numberOfLines={1}>
                        {cat.badge}
                      </Text>
                      {isSaving ? (
                        <ActivityIndicator size="small" color={colors.accent} />
                      ) : (
                        isSelected && (
                          <View style={[styles.checkCircle, { backgroundColor: colors.navy }]}>
                            <Check size={11} color={colors.onNavy} strokeWidth={3} />
                          </View>
                        )
                      )}
                    </View>

                    <Text
                      style={[
                        styles.dishName,
                        { color: isSelected ? colors.onSoftNavy : colors.text },
                      ]}
                      numberOfLines={2}>
                      {dishName}
                    </Text>

                    <Text
                      style={[
                        styles.optionFoot,
                        { color: isSelected ? colors.textSecondary : colors.textMuted },
                      ]}>
                      {isSelected
                        ? resolved.isAutoDefault
                          ? 'Tự động gán (Mặc định)'
                          : 'ĐÃ ĐĂNG KÝ CHỌN'
                        : locked
                          ? 'Khóa sổ trước 48h'
                          : getCategoryLabel(cat.key)}
                    </Text>
                  </AnimatedPressable>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  shiftRow: {
    flexDirection: 'row',
    gap: 8,
  },
  shiftPill: {
    flex: 1,
    minHeight: 52,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 6,
    gap: 2,
  },
  shiftTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  shiftTime: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  ruleBanner: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ruleText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  dayCard: {
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    overflow: 'hidden',
  },
  dayHeader: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  daySub: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  lockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  lockText: {
    fontSize: 11,
    fontWeight: '700',
  },
  optionsGrid: {
    padding: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionCard: {
    width: '48.6%',
    flexGrow: 1,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1.2,
    padding: 10,
    gap: 5,
    minHeight: 88,
  },
  optionTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  catPill: {
    fontSize: 10.5,
    fontWeight: '700',
    flex: 1,
  },
  checkCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dishName: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 17,
  },
  optionFoot: {
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 'auto',
  },
});


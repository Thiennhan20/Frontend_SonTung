import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { AnimatedPressable } from '@/components/animated-pressable';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseIsoDate(iso?: string): { year: number; month: number; day: number } | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function parseMonthOrFallback(iso?: string): { year: number; month: number } {
  const parsed = parseIsoDate(iso);
  if (parsed) return { year: parsed.year, month: parsed.month };
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

function formatDisplayDate(iso?: string): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return '';
  return `${pad2(parsed.day)}/${pad2(parsed.month)}/${parsed.year}`;
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function DatePickerField({
  label,
  value,
  onChange,
  serverToday,
}: {
  label: string;
  value: string;
  onChange: (nextIso: string) => void;
  serverToday?: string;
}) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() =>
    parseMonthOrFallback(value || serverToday)
  );

  const openPicker = () => {
    haptics.light();
    setViewMonth(parseMonthOrFallback(value || serverToday));
    setOpen(true);
  };

  const shiftMonth = (delta: number) => {
    haptics.light();
    setViewMonth((cur) => {
      let month = cur.month + delta;
      let year = cur.year;
      if (month < 1) {
        month = 12;
        year -= 1;
      } else if (month > 12) {
        month = 1;
        year += 1;
      }
      return { year, month };
    });
  };

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewMonth.year, viewMonth.month - 1, 1).getDay();
    const leadingEmpty = (firstWeekday + 6) % 7; // Thứ 2 = 0 ... CN = 6
    const daysInMonth = new Date(viewMonth.year, viewMonth.month, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < leadingEmpty; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewMonth.month, viewMonth.year]);

  const displayText = formatDisplayDate(value);

  return (
    <View style={styles.fieldWrap}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <Pressable
        onPress={openPicker}
        style={[
          styles.trigger,
          { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder },
        ]}>
        <Calendar size={14} color={colors.accent} />
        <Text
          style={[
            styles.triggerText,
            { color: displayText ? colors.text : colors.textMuted },
          ]}
          numberOfLines={1}>
          {displayText || 'dd/mm/yyyy'}
        </Text>
        {value ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              haptics.light();
              onChange('');
            }}
            hitSlop={8}
            accessibilityLabel={`Xóa ${label}`}>
            <X size={14} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </Pressable>

      <Modal visible={open} transparent animationType="none" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable
            onPress={() => undefined}
            style={[
              styles.dialog,
              { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
            ]}>
            <View style={styles.monthBar}>
              <AnimatedPressable
                onPress={() => shiftMonth(-1)}
                style={[
                  styles.navBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder },
                ]}>
                <ChevronLeft size={16} color={colors.text} />
              </AnimatedPressable>
              <Text style={[styles.monthTitle, { color: colors.text }]}>
                {`Tháng ${pad2(viewMonth.month)} / ${viewMonth.year}`}
              </Text>
              <AnimatedPressable
                onPress={() => shiftMonth(1)}
                style={[
                  styles.navBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder },
                ]}>
                <ChevronRight size={16} color={colors.text} />
              </AnimatedPressable>
            </View>

            <View style={styles.weekRow}>
              {WEEKDAY_LABELS.map((w) => (
                <Text key={w} style={[styles.weekCell, { color: colors.textMuted }]}>
                  {w}
                </Text>
              ))}
            </View>

            <View style={styles.daysGrid}>
              {calendarCells.map((day, idx) => {
                if (day === null) {
                  return <View key={`empty-${idx}`} style={styles.dayCell} />;
                }
                const iso = toIsoDate(viewMonth.year, viewMonth.month, day);
                const selected = value === iso;
                const isToday = Boolean(serverToday && serverToday === iso);
                return (
                  <Pressable
                    key={iso}
                    onPress={() => {
                      haptics.light();
                      onChange(iso);
                      setOpen(false);
                    }}
                    style={[
                      styles.dayCell,
                      selected
                        ? { backgroundColor: colors.navy }
                        : isToday
                          ? { backgroundColor: colors.navySoft, borderWidth: 1, borderColor: colors.accent }
                          : null,
                    ]}>
                    <Text
                      style={[
                        styles.dayText,
                        {
                          color: selected
                            ? colors.onNavy
                            : isToday
                              ? colors.onSoftNavy
                              : colors.text,
                        },
                      ]}>
                      {day}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.footerRow}>
              {serverToday ? (
                <AnimatedPressable
                  onPress={() => {
                    haptics.light();
                    onChange(serverToday);
                    setOpen(false);
                  }}
                  style={[styles.footerBtn, { backgroundColor: colors.navySoft }]}>
                  <Text style={[styles.footerBtnText, { color: colors.onSoftNavy }]}>Hôm nay</Text>
                </AnimatedPressable>
              ) : null}
              <AnimatedPressable
                onPress={() => {
                  haptics.light();
                  onChange('');
                  setOpen(false);
                }}
                style={[
                  styles.footerBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder, borderWidth: 1 },
                ]}>
                <Text style={[styles.footerBtnText, { color: colors.textSecondary }]}>Bỏ chọn</Text>
              </AnimatedPressable>
              <AnimatedPressable
                onPress={() => setOpen(false)}
                style={[
                  styles.footerBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder, borderWidth: 1 },
                ]}>
                <Text style={[styles.footerBtnText, { color: colors.text }]}>Đóng</Text>
              </AnimatedPressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  fieldWrap: { flex: 1, gap: 4 },
  label: { fontSize: 12, fontWeight: '700' },
  trigger: {
    minHeight: 40,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  triggerText: { flex: 1, fontSize: 13, fontWeight: '700' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialog: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: { fontSize: 14.5, fontWeight: '800' },
  weekRow: { flexDirection: 'row' },
  weekCell: { flex: 1, textAlign: 'center', fontSize: 11.5, fontWeight: '800', paddingVertical: 4 },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  dayText: { fontSize: 13, fontWeight: '700' },
  footerRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  footerBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  footerBtnText: { fontSize: 12.5, fontWeight: '800' },
});


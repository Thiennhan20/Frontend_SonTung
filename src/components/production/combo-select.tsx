import { Check, ChevronDown, Search, X } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

export interface ComboOption {
  value: string;
  label: string;
  sub?: string;
}

const ComboOptionRow = React.memo(function ComboOptionRow({
  item,
  active,
  onSelect,
  accentColor,
  textColor,
  subColor,
  activeBg,
  borderColor,
}: {
  item: ComboOption;
  active: boolean;
  onSelect: (value: string) => void;
  accentColor: string;
  textColor: string;
  subColor: string;
  activeBg: string;
  borderColor: string;
}) {
  return (
    <Pressable
      onPress={() => onSelect(item.value)}
      style={[
        styles.row,
        {
          backgroundColor: active ? activeBg : 'transparent',
          borderBottomColor: borderColor,
        },
      ]}>
      <View style={styles.rowTextWrap}>
        <Text style={[styles.rowLabel, { color: textColor }]}>{item.label}</Text>
        {item.sub ? (
          <Text style={[styles.rowSub, { color: subColor }]}>{item.sub}</Text>
        ) : null}
      </View>
      {active && <Check size={17} color={accentColor} strokeWidth={2.8} />}
    </Pressable>
  );
});

/** Ô chọn dạng combobox: chạm để mở danh sách (có ô tìm nhanh) rồi chọn 1 dòng. */
export function ComboSelect({
  label,
  placeholder,
  options,
  value,
  onChange,
  disabled,
  searchPlaceholder = 'Tìm theo mã hoặc tên...',
}: {
  label: string;
  placeholder: string;
  options: ComboOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  searchPlaceholder?: string;
}) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selected = useMemo(() => options.find((o) => o.value === value) ?? null, [options, value]);

  const indexedOptions = useMemo(
    () =>
      options.map((o) => ({
        option: o,
        searchKey: `${o.label} ${o.sub ?? ''} ${o.value}`.toLowerCase(),
      })),
    [options]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return indexedOptions.filter((entry) => entry.searchKey.includes(q)).map((entry) => entry.option);
  }, [options, indexedOptions, query]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
  }, []);

  const handleSelect = useCallback(
    (val: string) => {
      haptics.light();
      onChange(val);
      close();
    },
    [onChange, close]
  );

  const keyExtractor = useCallback((o: ComboOption) => o.value, []);
  const renderItem = useCallback(
    ({ item }: { item: ComboOption }) => (
      <ComboOptionRow
        item={item}
        active={item.value === value}
        onSelect={handleSelect}
        accentColor={colors.accent}
        textColor={colors.text}
        subColor={colors.textSecondary}
        activeBg={colors.navySoft}
        borderColor={colors.surfaceBorder}
      />
    ),
    [value, handleSelect, colors.accent, colors.text, colors.textSecondary, colors.navySoft, colors.surfaceBorder]
  );

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled}
        onPress={() => {
          haptics.light();
          setOpen(true);
        }}
        style={[
          styles.field,
          {
            backgroundColor: colors.surfaceElevated,
            borderColor: selected ? colors.accent : colors.surfaceBorder,
            opacity: disabled ? 0.5 : 1,
          },
        ]}>
        <View style={styles.fieldTextWrap}>
          <Text style={[styles.fieldText, { color: selected ? colors.text : colors.textMuted }]} numberOfLines={2}>
            {selected ? selected.label : placeholder}
          </Text>
          {selected?.sub ? (
            <Text style={[styles.fieldSub, { color: colors.textSecondary }]} numberOfLines={1}>
              {selected.sub}
            </Text>
          ) : null}
        </View>
        <ChevronDown size={18} color={colors.textSecondary} />
      </Pressable>

      <Modal visible={open} animationType="slide" transparent onRequestClose={close}>
        {open ? (
          <View style={styles.backdrop}>
            <View
              style={[
                styles.sheet,
                { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom, 12) },
              ]}>
              <View style={styles.sheetHeader}>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>{label}</Text>
                <Pressable onPress={close} hitSlop={10} accessibilityLabel="Đóng">
                  <X size={20} color={colors.textSecondary} />
                </Pressable>
              </View>
              <View style={[styles.searchBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder }]}>
                <Search size={15} color={colors.textMuted} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder={searchPlaceholder}
                  placeholderTextColor={colors.textMuted}
                  style={[styles.searchInput, { color: colors.text }]}
                  autoCorrect={false}
                />
              </View>
              <FlatList
                data={filtered}
                keyExtractor={keyExtractor}
                renderItem={renderItem}
                keyboardShouldPersistTaps="handled"
                initialNumToRender={16}
                maxToRenderPerBatch={16}
                windowSize={7}
                removeClippedSubviews={Platform.OS === 'android'}
                style={styles.list}
                ListEmptyComponent={
                  <Text style={[styles.empty, { color: colors.textMuted }]}>Không có kết quả phù hợp.</Text>
                }
              />
            </View>
          </View>
        ) : null}
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  field: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  fieldTextWrap: { flex: 1 },
  fieldText: { fontSize: 14, fontWeight: '700' },
  fieldSub: { fontSize: 11.5, marginTop: 2 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '82%', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 16, paddingTop: 14 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sheetTitle: { fontSize: 16, fontWeight: '800' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    marginBottom: 8,
  },
  searchInput: { flex: 1, paddingVertical: 9, fontSize: 14 },
  list: { flexGrow: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowTextWrap: { flex: 1 },
  rowLabel: { fontSize: 14, fontWeight: '600' },
  rowSub: { fontSize: 11.5, marginTop: 2 },
  empty: { textAlign: 'center', paddingVertical: 24, fontSize: 13 },
});

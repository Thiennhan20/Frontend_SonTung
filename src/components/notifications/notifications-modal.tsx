import { Bell, CheckCheck, Pin, RefreshCw, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedPressable } from '@/components/animated-pressable';
import { BrandLogo } from '@/components/brand-logo';
import { portalApi } from '@/core/api/endpoints';
import { useAppStore, useUnreadNotificationCount } from '@/core/stores/app-store';
import { AnnouncementCategory, UserNotification } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

function categoryLabel(cat: AnnouncementCategory, colors: ReturnType<typeof useAppTheme>['colors']) {
  if (cat === 'urgent') return { label: 'Khẩn', bg: colors.dangerSoft, text: colors.onSoftDanger };
  if (cat === 'payslip') return { label: 'Phiếu lương', bg: colors.successSoft, text: colors.onSoftSuccess };
  if (cat === 'production') return { label: 'Sản xuất', bg: colors.warningSoft, text: colors.onSoftWarning };
  if (cat === 'ot') return { label: 'Tăng ca OT', bg: colors.navySoft, text: colors.onSoftNavy };
  return { label: 'Thông báo', bg: colors.surfaceElevated, text: colors.textSecondary };
}

export function NotificationsModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {visible ? <NotificationsModalInner onClose={onClose} /> : null}
    </Modal>
  );
}

function NotificationsModalInner({ onClose }: { onClose: () => void }) {
  const { colors } = useAppTheme();
  const { showToast } = useAppStore();
  const { setUnreadNotificationCount } = useUnreadNotificationCount();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<UserNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [readingAll, setReadingAll] = useState(false);
  const [readingId, setReadingId] = useState<string | null>(null);

  const loadInbox = useCallback(async () => {
    setLoading(true);
    try {
      const res = await portalApi.getMyNotifications(false);
      setItems(res.notifications);
      setUnreadNotificationCount(res.unreadCount);
    } catch {
      // Bỏ qua lỗi mạng tạm thời
    } finally {
      setLoading(false);
    }
  }, [setUnreadNotificationCount]);

  useEffect(() => {
    let active = true;
    portalApi
      .getMyNotifications(false)
      .then((res) => {
        if (!active) return;
        setItems(res.notifications);
        setUnreadNotificationCount(res.unreadCount);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [setUnreadNotificationCount]);

  const handleMarkRead = useCallback(
    async (n: UserNotification) => {
      if (n.isRead || readingId) return;
      setReadingId(n.id);
      try {
        const res = await portalApi.markNotificationRead(n.id);
        setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
        setUnreadNotificationCount(res.unreadCount);
      } catch {
        // ignore
      } finally {
        setReadingId(null);
      }
    },
    [readingId, setUnreadNotificationCount]
  );

  const handleReadAll = async () => {
    if (readingAll) return;
    setReadingAll(true);
    try {
      const res = await portalApi.markAllNotificationsRead();
      haptics.success();
      setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
      setUnreadNotificationCount(0);
      showToast(res.message, 'info');
    } catch {
      // ignore
    } finally {
      setReadingAll(false);
    }
  };

  const keyExtractor = useCallback((n: UserNotification) => n.id, []);

  const renderItem = useCallback(
    ({ item: n }: { item: UserNotification }) => {
      const cat = categoryLabel(n.category, colors);
      return (
        <AnimatedPressable
          disabled={readingId === n.id}
          onPress={() => void handleMarkRead(n)}
          style={[
            styles.card,
            {
              backgroundColor: n.isRead ? colors.surface : colors.navySoft,
              borderColor: n.isRead ? colors.surfaceBorder : colors.accent,
            },
          ]}>
          <View style={styles.cardTop}>
            <View style={styles.tagRow}>
              {!n.isRead && <View style={[styles.unreadDot, { backgroundColor: colors.danger }]} />}
              <View style={[styles.catBadge, { backgroundColor: cat.bg }]}>
                <Text style={[styles.catText, { color: cat.text }]}>{cat.label}</Text>
              </View>
              {n.isPinned && <Pin size={13} color={colors.warning} />}
            </View>
            <View style={styles.tagRow}>
              {readingId === n.id ? <ActivityIndicator size="small" color={colors.accent} /> : null}
              <Text style={[styles.dateText, { color: colors.textMuted }]}>
                {n.createdAt.slice(0, 16).replace('T', ' ')}
              </Text>
            </View>
          </View>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{n.title}</Text>
          <Text style={[styles.cardBody, { color: colors.textSecondary }]}>{n.body}</Text>
          <Text style={[styles.senderText, { color: colors.textMuted }]}>
            Gửi bởi: {n.senderName} ({n.targetValue || 'Nội bộ'})
          </Text>
        </AnimatedPressable>
      );
    },
    [colors, handleMarkRead, readingId]
  );

  const headerElement = (
    <View style={styles.topMeta}>
      <Text style={[styles.hint, { color: colors.textSecondary }]}>
        Chạm vào thông báo để đánh dấu đã đọc
      </Text>
      <AnimatedPressable onPress={() => void loadInbox()}>
        {loading ? <ActivityIndicator size="small" color={colors.accent} /> : <RefreshCw size={15} color={colors.accent} />}
      </AnimatedPressable>
    </View>
  );

  return (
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
          <View style={styles.brand}>
            <BrandLogo size={26} />
            <Text style={[styles.title, { color: colors.text }]}>Hộp thư Thông báo</Text>
          </View>
          <View style={styles.headerRight}>
            <AnimatedPressable
              loading={readingAll}
              loadingColor={colors.accent}
              loadingLabel="Đang xử lý..."
              loadingTextStyle={[styles.pillText, { color: colors.onSoftNavy }]}
              onPress={() => void handleReadAll()}
              style={[styles.pillBtn, { backgroundColor: colors.navySoft }]}>
              <CheckCheck size={14} color={colors.accent} />
              <Text style={[styles.pillText, { color: colors.onSoftNavy }]}>Đọc hết</Text>
            </AnimatedPressable>
            <Pressable onPress={onClose} hitSlop={10}>
              <X size={20} color={colors.text} />
            </Pressable>
          </View>
        </View>

        <FlatList
          data={items}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          ListHeaderComponent={headerElement}
          ListEmptyComponent={
            loading ? (
              <View style={[styles.emptyBox, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
                <ActivityIndicator size="small" color={colors.accent} />
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  Đang tải hộp thư thông báo...
                </Text>
              </View>
            ) : (
              <View style={[styles.emptyBox, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}>
                <Bell size={28} color={colors.textMuted} />
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  Chưa có thông báo nào gửi tới bạn.
                </Text>
              </View>
            )
          }
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
          contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}
        />
      </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  title: { fontSize: 16, fontWeight: '800' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pillBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  pillText: { fontSize: 11.5, fontWeight: '800' },
  body: { padding: 16, gap: 10, maxWidth: 680, width: '100%', alignSelf: 'center' },
  topMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hint: { fontSize: 12, fontWeight: '600' },
  emptyBox: { borderRadius: 16, borderWidth: 1, padding: 28, alignItems: 'center', gap: 10 },
  emptyText: { fontSize: 13.5, fontWeight: '600' },
  card: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 6 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  unreadDot: { width: 8, height: 8, borderRadius: 4 },
  catBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  catText: { fontSize: 10.5, fontWeight: '800' },
  dateText: { fontSize: 11, fontWeight: '500' },
  cardTitle: { fontSize: 14.5, fontWeight: '800' },
  cardBody: { fontSize: 13, lineHeight: 19, fontWeight: '500' },
  senderText: { fontSize: 11, fontWeight: '600', marginTop: 2 },
});


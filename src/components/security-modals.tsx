import { Eye, EyeOff, KeyRound, Lock, LogOut, ShieldAlert, X } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AnimatedPressable } from '@/components/animated-pressable';
import { BrandLogo } from '@/components/brand-logo';
import { useAppStore } from '@/core/stores/app-store';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

interface ChangePasswordModalProps {
  visible: boolean;
  forced?: boolean;
  onClose?: () => void;
}

function ChangePasswordInner({
  forced,
  onClose,
}: {
  forced?: boolean;
  onClose?: () => void;
}) {
  const { colors, isDark } = useAppTheme();
  const { currentEmployee, changePassword, logout } = useAppStore();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setError('');
    if (!currentPassword.trim()) {
      setError('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (newPassword.length < 6) {
      setError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Xác nhận mật khẩu mới không khớp.');
      return;
    }

    setSubmitting(true);
    const res = await changePassword(currentPassword, newPassword);
    setSubmitting(false);
    if (!res.ok) {
      haptics.error();
      setError(res.message);
      return;
    }
    haptics.success();
    onClose?.();
  };

  return (
    <View
      style={[
        styles.dialog,
        {
          backgroundColor: colors.surface,
          borderColor: colors.surfaceBorder,
          boxShadow: `0 16px 36px ${colors.shadowColor}`,
        },
      ]}>
      <View style={[styles.headerBar, { borderBottomColor: colors.surfaceBorder }]}>
        <BrandLogo
          size={24}
          showWordmark
          compact
          subtitle={forced ? 'Bắt buộc đổi mật khẩu lần đầu' : 'Đổi mật khẩu đăng nhập'}
        />
        {!forced && onClose ? (
          <Pressable onPress={onClose} hitSlop={10}>
            <X size={20} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      {forced && (
        <View
          style={[
            styles.noticeBox,
            {
              backgroundColor: colors.warningSoft,
              borderWidth: isDark ? 1 : 0,
              borderColor: colors.warning,
            },
          ]}>
          <ShieldAlert size={16} color={colors.warning} />
          <Text style={[styles.noticeText, { color: colors.onSoftWarning }]}>
            Tài khoản {currentEmployee?.code} vừa được tạo hoặc đặt lại mật khẩu. Hãy đặt mật khẩu
            mới (≥ 6 ký tự) để tiếp tục sử dụng.
          </Text>
        </View>
      )}

      <View style={styles.field}>
        <Text style={[styles.label, { color: colors.text }]}>Mật khẩu hiện tại</Text>
        <View
          style={[
            styles.inputRow,
            { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder },
          ]}>
          <Lock size={16} color={colors.textSecondary} />
          <TextInput
            value={currentPassword}
            onChangeText={(t) => {
              setCurrentPassword(t);
              setError('');
            }}
            placeholder="Nhập mật khẩu hiện tại"
            placeholderTextColor={colors.textMuted}
            secureTextEntry={!showPw}
            style={[styles.input, { color: colors.text }]}
          />
          <Pressable onPress={() => setShowPw((p) => !p)} hitSlop={8}>
            {showPw ? (
              <EyeOff size={16} color={colors.textSecondary} />
            ) : (
              <Eye size={16} color={colors.textSecondary} />
            )}
          </Pressable>
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: colors.text }]}>Mật khẩu mới (≥ 6 ký tự)</Text>
        <View
          style={[
            styles.inputRow,
            { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder },
          ]}>
          <Lock size={16} color={colors.textSecondary} />
          <TextInput
            value={newPassword}
            onChangeText={(t) => {
              setNewPassword(t);
              setError('');
            }}
            placeholder="Nhập mật khẩu mới"
            placeholderTextColor={colors.textMuted}
            secureTextEntry={!showPw}
            style={[styles.input, { color: colors.text }]}
          />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: colors.text }]}>Nhập lại mật khẩu mới</Text>
        <View
          style={[
            styles.inputRow,
            { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder },
          ]}>
          <Lock size={16} color={colors.textSecondary} />
          <TextInput
            value={confirmPassword}
            onChangeText={(t) => {
              setConfirmPassword(t);
              setError('');
            }}
            placeholder="Nhập lại mật khẩu mới"
            placeholderTextColor={colors.textMuted}
            secureTextEntry={!showPw}
            style={[styles.input, { color: colors.text }]}
          />
        </View>
      </View>

      {error ? <Text style={[styles.errorText, { color: colors.dangerText }]}>{error}</Text> : null}

      <View style={styles.btnRow}>
        {forced ? (
          <AnimatedPressable
            onPress={() => void logout()}
            style={[styles.btn, { backgroundColor: colors.danger }]}>
            <LogOut size={15} color="#FFFFFF" />
            <Text style={styles.btnText}>Đăng xuất</Text>
          </AnimatedPressable>
        ) : (
          <AnimatedPressable
            onPress={onClose}
            style={[styles.btn, { backgroundColor: colors.slate }]}>
            <Text style={styles.btnText}>Hủy</Text>
          </AnimatedPressable>
        )}

        <AnimatedPressable
          disabled={submitting}
          onPress={() => void handleSubmit()}
          style={[styles.btn, { backgroundColor: colors.navy }]}>
          {submitting ? (
            <ActivityIndicator size="small" color={colors.onNavy} />
          ) : (
            <Text style={[styles.btnText, { color: colors.onNavy }]}>Lưu mật khẩu</Text>
          )}
        </AnimatedPressable>
      </View>
    </View>
  );
}

export function ChangePasswordModal({ visible, forced, onClose }: ChangePasswordModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!forced) onClose?.();
      }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdrop}>
        {!forced && onClose ? <Pressable style={StyleSheet.absoluteFill} onPress={onClose} /> : null}
        {visible ? <ChangePasswordInner forced={forced} onClose={onClose} /> : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

interface ChangePinModalProps {
  visible: boolean;
  onClose: () => void;
}

function ChangePinInner({ onClose }: { onClose: () => void }) {
  const { colors } = useAppTheme();
  const { changePin } = useAppStore();

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setError('');
    if (!currentPin.trim()) {
      setError('Vui lòng nhập mã PIN hiện tại.');
      return;
    }
    if (!/^\d{4,6}$/.test(newPin.trim())) {
      setError('Mã PIN mới phải gồm 4 đến 6 chữ số.');
      return;
    }
    if (newPin.trim() !== confirmPin.trim()) {
      setError('Xác nhận mã PIN mới không khớp.');
      return;
    }

    setSubmitting(true);
    const res = await changePin(currentPin.trim(), newPin.trim());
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
    <View
      style={[
        styles.dialog,
        {
          backgroundColor: colors.surface,
          borderColor: colors.surfaceBorder,
          boxShadow: `0 16px 36px ${colors.shadowColor}`,
        },
      ]}>
      <View style={[styles.headerBar, { borderBottomColor: colors.surfaceBorder }]}>
        <BrandLogo size={24} showWordmark compact subtitle="Đổi mã PIN ký xác nhận OT" />
        <Pressable onPress={onClose} hitSlop={10}>
          <X size={20} color={colors.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: colors.text }]}>Mã PIN hiện tại</Text>
        <View
          style={[
            styles.inputRow,
            { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder },
          ]}>
          <KeyRound size={16} color={colors.textSecondary} />
          <TextInput
            value={currentPin}
            onChangeText={(t) => {
              setCurrentPin(t);
              setError('');
            }}
            placeholder="Nhập mã PIN hiện tại"
            placeholderTextColor={colors.textMuted}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            style={[styles.input, { color: colors.text }]}
          />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: colors.text }]}>Mã PIN mới (4–6 chữ số)</Text>
        <View
          style={[
            styles.inputRow,
            { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder },
          ]}>
          <KeyRound size={16} color={colors.textSecondary} />
          <TextInput
            value={newPin}
            onChangeText={(t) => {
              setNewPin(t);
              setError('');
            }}
            placeholder="VD: 5678"
            placeholderTextColor={colors.textMuted}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            style={[styles.input, { color: colors.text }]}
          />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: colors.text }]}>Nhập lại mã PIN mới</Text>
        <View
          style={[
            styles.inputRow,
            { backgroundColor: colors.surfaceElevated, borderColor: colors.surfaceBorder },
          ]}>
          <KeyRound size={16} color={colors.textSecondary} />
          <TextInput
            value={confirmPin}
            onChangeText={(t) => {
              setConfirmPin(t);
              setError('');
            }}
            placeholder="Nhập lại mã PIN mới"
            placeholderTextColor={colors.textMuted}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            style={[styles.input, { color: colors.text }]}
          />
        </View>
      </View>

      {error ? <Text style={[styles.errorText, { color: colors.dangerText }]}>{error}</Text> : null}

      <View style={styles.btnRow}>
        <AnimatedPressable onPress={onClose} style={[styles.btn, { backgroundColor: colors.slate }]}>
          <Text style={styles.btnText}>Hủy</Text>
        </AnimatedPressable>
        <AnimatedPressable
          disabled={submitting}
          onPress={() => void handleSubmit()}
          style={[styles.btn, { backgroundColor: colors.navy }]}>
          {submitting ? (
            <ActivityIndicator size="small" color={colors.onNavy} />
          ) : (
            <Text style={[styles.btnText, { color: colors.onNavy }]}>Lưu mã PIN</Text>
          )}
        </AnimatedPressable>
      </View>
    </View>
  );
}

export function ChangePinModal({ visible, onClose }: ChangePinModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        {visible ? <ChangePinInner onClose={onClose} /> : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 15, 29, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  dialog: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 12,
    padding: 10,
  },
  noticeText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
  },
  field: {
    gap: 5,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  inputRow: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    paddingVertical: 8,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  btn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  btnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});


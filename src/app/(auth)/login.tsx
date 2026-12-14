import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  HelpCircle,
  Lock,
  RotateCcw,
  Send,
  Server,
  User,
  X,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedPressable } from '@/components/animated-pressable';
import { BrandLogo } from '@/components/brand-logo';
import { ThemeToggleButton } from '@/components/theme-toggle-button';
import { ApiError } from '@/core/api/client';
import { portalApi } from '@/core/api/endpoints';
import { SHOW_MEAL_QR_UI } from '@/core/config/features';
import { useAppStore } from '@/core/stores/app-store';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

export default function LoginScreen() {
  const { colors, isDark } = useAppTheme();
  const {
    apiBaseUrl,
    customApiUrl,
    updateApiBaseUrl,
    checkServerHealth,
    login,
    replaySplash,
  } = useAppStore();
  const insets = useSafeAreaInsets();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [apiUrlDraft, setApiUrlDraft] = useState(customApiUrl);
  const [healthHint, setHealthHint] = useState('');
  const [errorText, setErrorText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [applyingUrl, setApplyingUrl] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotNote, setForgotNote] = useState('');
  const [forgotSubmitting, setForgotSubmitting] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');

  const openForgotModal = () => {
    haptics.light();
    setForgotIdentifier(identifier.trim());
    setForgotNote('');
    setForgotError('');
    setForgotSuccess('');
    setForgotOpen(true);
  };

  const handleForgotSubmit = async () => {
    if (forgotSubmitting) return;
    const trimmed = forgotIdentifier.trim();
    if (!trimmed) {
      haptics.error();
      setForgotError('Vui lòng nhập mã nhân viên.');
      return;
    }
    setForgotError('');
    setForgotSuccess('');
    setForgotSubmitting(true);
    try {
      const res = await portalApi.forgotPassword({
        identifier: trimmed,
        ...(forgotNote.trim() ? { note: forgotNote.trim() } : {}),
      });
      haptics.success();
      setForgotSuccess(res.message);
    } catch (err) {
      haptics.error();
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Không gửi được yêu cầu. Vui lòng thử lại.';
      setForgotError(msg);
    } finally {
      setForgotSubmitting(false);
    }
  };

  const handleLogin = async () => {
    setErrorText('');
    setSubmitting(true);
    const res = await login({
      identifier,
      password,
      rememberMe,
    });
    setSubmitting(false);
    if (!res.ok) {
      haptics.error();
      setErrorText(res.error ?? 'Đăng nhập thất bại.');
    } else {
      haptics.success();
    }
  };

  const handleApplyApiUrl = async () => {
    if (applyingUrl) return;
    setApplyingUrl(true);
    try {
      updateApiBaseUrl(apiUrlDraft);
      setHealthHint('Đang kiểm tra kết nối...');
      const res = await checkServerHealth();
      setHealthHint(res.message);
    } finally {
      setApplyingUrl(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + 14,
            paddingBottom: insets.bottom + 28,
          },
        ]}>
        {/* Top Utility Controls: Replay Splash + Theme Toggle */}
        <View style={styles.topBar}>
          <AnimatedPressable
            onPress={replaySplash}
            style={[
              styles.splashBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.surfaceBorder,
              },
            ]}>
            <RotateCcw size={15} color={colors.accent} />
            <Text style={[styles.splashBtnText, { color: colors.text }]}>Xem lại Splash</Text>
          </AnimatedPressable>

          <ThemeToggleButton />
        </View>

        {/* Brand Identity Header */}
        <View style={styles.brandSection}>
          <View
            style={[
              styles.logoCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.surfaceBorder,
              },
            ]}>
            <BrandLogo size={68} />
          </View>
          <Text style={[styles.companyName, { color: colors.text }]}>CÔNG TY TNHH SƠN TÙNG</Text>
          <Text style={[styles.portalDesc, { color: colors.textSecondary }]}>
            {SHOW_MEAL_QR_UI
              ? 'Hệ thống Đăng ký Suất ăn QR & Tăng ca OT'
              : 'Hệ thống Quản trị Nhân sự, Sản xuất & Tăng ca OT'}
          </Text>
        </View>

        {/* Main Login Form Card */}
        <View
          style={[
            styles.formCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.surfaceBorder,
            },
          ]}>
          <Text style={[styles.formHeading, { color: colors.text }]}>Đăng nhập hệ thống</Text>
          <Text style={[styles.formSub, { color: colors.textSecondary }]}>
            Nhập mã nhân viên và mật khẩu để vào cổng nội bộ
          </Text>

          {/* Employee Code Input */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.text }]}>
              Mã nhân viên *
            </Text>
            <View
              style={[
                styles.inputBox,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: identifier.trim().length > 0 ? colors.navy : colors.surfaceBorder,
                },
              ]}>
              <User size={18} color={colors.textSecondary} />
              <TextInput
                value={identifier}
                onChangeText={(t) => {
                  setIdentifier(t);
                  setErrorText('');
                }}
                placeholder="Chỉ cần số phía sau mã NV (VD: 0108)"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="characters"
                autoCorrect={false}
                style={[styles.input, { color: colors.text }]}
              />
            </View>
          </View>

          {/* Password Input */}
          <View style={styles.fieldGroup}>
            <View style={styles.fieldLabelRow}>
              <Text style={[styles.fieldLabel, { color: colors.text }]}>Mật khẩu *</Text>
              <Pressable
                onPress={openForgotModal}
                hitSlop={10}
                style={styles.forgotLinkBtn}
                accessibilityRole="button"
                accessibilityLabel="Quên mật khẩu">
                <HelpCircle size={13} color={colors.accent} />
                <Text style={[styles.forgotLinkText, { color: colors.accent }]}>Quên mật khẩu?</Text>
              </Pressable>
            </View>
            <View
              style={[
                styles.inputBox,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.surfaceBorder,
                },
              ]}>
              <Lock size={18} color={colors.textSecondary} />
              <TextInput
                value={password}
                onChangeText={(t) => {
                  setPassword(t);
                  setErrorText('');
                }}
                placeholder="Nhập mật khẩu"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showPassword}
                style={[styles.input, { color: colors.text }]}
              />
              <Pressable
                onPress={() => setShowPassword((prev) => !prev)}
                hitSlop={10}
                accessibilityLabel="Ẩn hoặc hiện mật khẩu">
                {showPassword ? (
                  <EyeOff size={18} color={colors.textSecondary} />
                ) : (
                  <Eye size={18} color={colors.textSecondary} />
                )}
              </Pressable>
            </View>
          </View>

          {/* Remember Toggle */}
          <View style={styles.rememberRow}>
            <Text style={[styles.rememberLabel, { color: colors.textSecondary }]}>
              Ghi nhớ đăng nhập trên thiết bị này
            </Text>
            <Switch
              value={rememberMe}
              onValueChange={setRememberMe}
              trackColor={{ false: colors.surfaceBorder, true: colors.navy }}
              thumbColor="#FFFFFF"
            />
          </View>

          {/* Collapsible Backend URL Option */}
          <Pressable
            onPress={() => {
              haptics.light();
              setShowServerConfig((prev) => !prev);
            }}
            style={[styles.deviceToggle, { borderColor: colors.surfaceBorder }]}>
            <View style={styles.deviceToggleLeft}>
              <Server size={16} color={colors.accent} />
              <Text style={[styles.deviceToggleText, { color: colors.textSecondary }]}>
                Cấu hình máy chủ API (Tùy chọn)
              </Text>
            </View>
            {showServerConfig ? (
              <ChevronUp size={16} color={colors.textSecondary} />
            ) : (
              <ChevronDown size={16} color={colors.textSecondary} />
            )}
          </Pressable>

          {showServerConfig && (
            <View
              style={[
                styles.deviceBox,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.surfaceBorder,
                },
              ]}>
              <View style={{ gap: 2 }}>
                <Text style={[styles.miniLabel, { color: colors.textMuted }]}>API đang dùng</Text>
                <Text style={[styles.deviceIdText, { color: colors.textSecondary }]} selectable numberOfLines={2}>
                  {apiBaseUrl}
                </Text>
              </View>
              <View style={{ gap: 6 }}>
                <Text style={[styles.miniLabel, { color: colors.textMuted }]}>
                  Đổi URL Backend (để trống = tự động qua Tunnel / Metro)
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <TextInput
                    value={apiUrlDraft}
                    onChangeText={setApiUrlDraft}
                    placeholder="https://... hoặc để trống"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[
                      styles.miniInput,
                      { flex: 1, color: colors.text, borderColor: colors.surfaceBorder },
                    ]}
                  />
                  <AnimatedPressable
                    loading={applyingUrl}
                    loadingColor={colors.onNavy}
                    onPress={() => void handleApplyApiUrl()}
                    style={{
                      minHeight: 36,
                      minWidth: 68,
                      paddingHorizontal: 10,
                      borderRadius: 8,
                      backgroundColor: colors.navy,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Text style={{ color: colors.onNavy, fontSize: 12, fontWeight: '700' }}>
                      Áp dụng
                    </Text>
                  </AnimatedPressable>
                </View>
                {healthHint ? (
                  <Text style={[styles.miniLabel, { color: colors.accent }]}>{healthHint}</Text>
                ) : null}
              </View>
            </View>
          )}

          {errorText ? (
            <View
              style={[
                styles.errorBanner,
                {
                  backgroundColor: colors.dangerSoft,
                  borderWidth: isDark ? 1 : 0,
                  borderColor: colors.dangerText,
                },
              ]}>
              <Text style={[styles.errorText, { color: colors.onSoftDanger }]}>{errorText}</Text>
            </View>
          ) : null}

          {/* Primary Submit CTA */}
          <AnimatedPressable
            animated
            onPress={handleLogin}
            disabled={submitting}
            style={[
              styles.submitBtn,
              {
                backgroundColor: colors.navy,
              },
            ]}>
            {submitting ? (
              <ActivityIndicator color={colors.onNavy} />
            ) : (
              <>
                <Text style={[styles.submitText, { color: colors.onNavy }]}>
                  ĐĂNG NHẬP HỆ THỐNG
                </Text>
                <ArrowRight size={18} color={colors.onNavy} />
              </>
            )}
          </AnimatedPressable>
        </View>
      </ScrollView>

      <Modal
        visible={forgotOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!forgotSubmitting) setForgotOpen(false);
        }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (!forgotSubmitting) setForgotOpen(false);
            }}
          />
          <View
            style={[
              styles.modalDialog,
              {
                backgroundColor: colors.surface,
                borderColor: colors.surfaceBorder,
                boxShadow: `0 16px 36px ${colors.shadowColor}`,
              },
            ]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.surfaceBorder }]}>
              <BrandLogo
                size={24}
                showWordmark
                compact
                subtitle="Gửi yêu cầu đặt lại mật khẩu"
              />
              <Pressable
                onPress={() => {
                  if (!forgotSubmitting) setForgotOpen(false);
                }}
                hitSlop={10}
                accessibilityLabel="Đóng">
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <Text style={[styles.modalDesc, { color: colors.textSecondary }]}>
              Nhập mã nhân viên của bạn để gửi thông báo khẩn tới bộ phận Quản trị / Nhân sự hỗ trợ
              đặt lại mật khẩu về mặc định.
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.text }]}>Mã nhân viên *</Text>
              <View
                style={[
                  styles.modalInputBox,
                  {
                    backgroundColor: colors.surfaceElevated,
                    borderColor: forgotIdentifier.trim() ? colors.navy : colors.surfaceBorder,
                  },
                ]}>
                <User size={16} color={colors.textSecondary} />
                <TextInput
                  value={forgotIdentifier}
                  onChangeText={(t) => {
                    setForgotIdentifier(t);
                    setForgotError('');
                  }}
                  placeholder="Mã NV hoặc phần số (VD: 0108)"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  editable={!forgotSuccess && !forgotSubmitting}
                  style={[styles.modalInput, { color: colors.text }]}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.text }]}>
                Ghi chú / SĐT liên hệ (tùy chọn)
              </Text>
              <View
                style={[
                  styles.modalInputBox,
                  {
                    backgroundColor: colors.surfaceElevated,
                    borderColor: colors.surfaceBorder,
                    alignItems: 'flex-start',
                    paddingVertical: 8,
                  },
                ]}>
                <TextInput
                  value={forgotNote}
                  onChangeText={setForgotNote}
                  placeholder="VD: Chuyền May 01, nhờ HR đặt lại giúp..."
                  placeholderTextColor={colors.textMuted}
                  multiline
                  maxLength={250}
                  editable={!forgotSuccess && !forgotSubmitting}
                  style={[styles.modalInput, { color: colors.text, minHeight: 54, paddingVertical: 2 }]}
                />
              </View>
            </View>

            {forgotError ? (
              <View
                style={[
                  styles.errorBanner,
                  {
                    backgroundColor: colors.dangerSoft,
                    borderWidth: isDark ? 1 : 0,
                    borderColor: colors.dangerText,
                  },
                ]}>
                <Text style={[styles.errorText, { color: colors.onSoftDanger }]}>{forgotError}</Text>
              </View>
            ) : null}

            {forgotSuccess ? (
              <View
                style={[
                  styles.successBanner,
                  {
                    backgroundColor: colors.successSoft,
                    borderWidth: isDark ? 1 : 0,
                    borderColor: colors.successText,
                  },
                ]}>
                <CheckCircle2 size={17} color={colors.successText} />
                <Text style={[styles.successText, { color: colors.onSoftSuccess }]}>
                  {forgotSuccess}
                </Text>
              </View>
            ) : null}

            <View style={styles.modalBtnRow}>
              {forgotSuccess ? (
                <AnimatedPressable
                  onPress={() => setForgotOpen(false)}
                  style={[styles.modalBtn, { backgroundColor: colors.navy }]}>
                  <Text style={[styles.modalBtnText, { color: colors.onNavy }]}>
                    Quay lại đăng nhập
                  </Text>
                </AnimatedPressable>
              ) : (
                <>
                  <AnimatedPressable
                    disabled={forgotSubmitting}
                    onPress={() => setForgotOpen(false)}
                    style={[
                      styles.modalBtn,
                      {
                        backgroundColor: colors.surfaceElevated,
                        borderWidth: 1,
                        borderColor: colors.surfaceBorder,
                      },
                    ]}>
                    <Text style={[styles.modalBtnText, { color: colors.text }]}>Hủy</Text>
                  </AnimatedPressable>
                  <AnimatedPressable
                    disabled={forgotSubmitting}
                    onPress={() => void handleForgotSubmit()}
                    style={[styles.modalBtn, { backgroundColor: colors.navy }]}>
                    {forgotSubmitting ? (
                      <ActivityIndicator size="small" color={colors.onNavy} />
                    ) : (
                      <>
                        <Send size={15} color={colors.onNavy} />
                        <Text style={[styles.modalBtnText, { color: colors.onNavy }]}>
                          Gửi yêu cầu
                        </Text>
                      </>
                    )}
                  </AnimatedPressable>
                </>
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    gap: 18,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  splashBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  splashBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  brandSection: {
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  logoCard: {
    width: 96,
    height: 96,
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  companyName: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  portalDesc: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
  formCard: {
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  formHeading: {
    fontSize: 18,
    fontWeight: '700',
  },
  formSub: {
    fontSize: 12.5,
    marginTop: -8,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  forgotLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  forgotLinkText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  inputBox: {
    minHeight: 50,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
    paddingVertical: 10,
  },
  validPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  validText: {
    fontSize: 11,
    fontWeight: '700',
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rememberLabel: {
    fontSize: 12.5,
    fontWeight: '500',
    flex: 1,
  },
  deviceToggle: {
    minHeight: 44,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  deviceToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deviceToggleText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  deviceBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  miniLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  miniInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 12.5,
    fontWeight: '600',
  },
  deviceIdText: {
    fontSize: 12.5,
    fontWeight: '600',
    paddingVertical: 7,
  },
  errorBanner: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  submitBtn: {
    minHeight: 52,
    borderRadius: 14,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
  },
  submitText: {
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 15, 29, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalDialog: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalDesc: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '500',
  },
  modalInputBox: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    paddingVertical: 8,
  },
  successBanner: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  successText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  modalBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modalBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});


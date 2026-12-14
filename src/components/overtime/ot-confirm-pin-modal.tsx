import { KeyRound } from 'lucide-react-native';
import React, { useState } from 'react';
import {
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
import { OtOrder, OtWorkerConfirm } from '@/core/types';
import { useAppTheme } from '@/theme/theme-context';

interface OtConfirmPinModalProps {
  visible: boolean;
  order: OtOrder | null;
  worker: OtWorkerConfirm | null;
  onClose: () => void;
  onSubmit: (
    orderId: string,
    workerCode: string,
    pin: string
  ) => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
}

function PinDialogInner({
  order,
  worker,
  onClose,
  onSubmit,
}: {
  order: OtOrder;
  worker: OtWorkerConfirm;
  onClose: () => void;
  onSubmit: (
    orderId: string,
    workerCode: string,
    pin: string
  ) => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
}) {
  const { colors } = useAppTheme();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    if (submitting) return;
    setError('');
    setSubmitting(true);
    const res = await onSubmit(order.id, worker.employeeCode, pin);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.message);
    } else {
      onClose();
    }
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
      <View style={[styles.dialogBrandBar, { borderBottomColor: colors.surfaceBorder }]}>
        <BrandLogo size={24} showWordmark compact subtitle="Xác nhận tăng ca OT" />
      </View>

      <View style={styles.titleRow}>
        <View style={[styles.iconWrap, { backgroundColor: colors.navySoft }]}>
          <KeyRound size={18} color={colors.accent} />
        </View>
        <Text style={[styles.title, { color: colors.accent }]} numberOfLines={2}>
          {worker.department}/{worker.employeeCode} {worker.employeeName} Password:
        </Text>
      </View>

      <TextInput
        value={pin}
        onChangeText={(t) => {
          setPin(t);
          setError('');
        }}
        placeholder="Nhập mã PIN xác nhận"
        placeholderTextColor={colors.textMuted}
        secureTextEntry
        keyboardType="number-pad"
        autoFocus
        style={[
          styles.pinInput,
          {
            color: colors.text,
            borderBottomColor: colors.accent,
          },
        ]}
      />

      {error ? <Text style={[styles.errorText, { color: colors.dangerText }]}>{error}</Text> : null}

      <View style={styles.btnRow}>
        <AnimatedPressable
          disabled={submitting}
          onPress={onClose}
          style={[styles.btn, { backgroundColor: colors.danger }]}>
          <Text style={styles.btnText}>Cancel</Text>
        </AnimatedPressable>
        <AnimatedPressable
          loading={submitting}
          loadingColor="#FFFFFF"
          loadingLabel="Đang ký..."
          loadingTextStyle={styles.btnText}
          onPress={handleConfirm}
          style={[styles.btn, { backgroundColor: colors.success }]}>
          <Text style={styles.btnText}>OK</Text>
        </AnimatedPressable>
      </View>
    </View>
  );
}

export function OtConfirmPinModal({
  visible,
  order,
  worker,
  onClose,
  onSubmit,
}: OtConfirmPinModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        {visible && order && worker ? (
          <PinDialogInner
            key={`${order.id}-${worker.employeeCode}`}
            order={order}
            worker={worker}
            onClose={onClose}
            onSubmit={onSubmit}
          />
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 15, 29, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  dialog: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  dialogBrandBar: {
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
  },
  pinInput: {
    borderBottomWidth: 2,
    paddingVertical: 10,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 4,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  btn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});

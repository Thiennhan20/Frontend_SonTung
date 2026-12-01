import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedPressable } from '@/components/animated-pressable';
import { BrandLogo } from '@/components/brand-logo';
import { ApiError } from '@/core/api/client';
import { portalApi } from '@/core/api/endpoints';
import { useAppStore } from '@/core/stores/app-store';
import { EmployeeStatus, ExcelImportResult } from '@/core/types';
import { ThemePalette } from '@/theme/tokens';
import { useAppTheme } from '@/theme/theme-context';
import { haptics } from '@/utils/haptics';

export const EMPLOYEE_STATUS_OPTIONS: { key: EmployeeStatus; label: string }[] = [
  { key: 'active', label: 'Đang làm việc' },
  { key: 'probation', label: 'Thử việc' },
  { key: 'on_leave', label: 'Tạm nghỉ' },
  { key: 'resigned', label: 'Đã nghỉ việc' },
];

export const GENDER_OPTIONS = ['Nam', 'Nữ', 'Khác'] as const;

export function getEmployeeStatusMeta(
  status: EmployeeStatus,
  colors: ThemePalette
): { label: string; bg: string; text: string } {
  switch (status) {
    case 'probation':
      return { label: 'Thử việc', bg: colors.warningSoft, text: colors.onSoftWarning };
    case 'on_leave':
      return { label: 'Tạm nghỉ', bg: colors.navySoft, text: colors.onSoftNavy };
    case 'resigned':
      return { label: 'Đã nghỉ việc', bg: colors.dangerSoft, text: colors.onSoftDanger };
    default:
      return { label: 'Đang làm việc', bg: colors.successSoft, text: colors.onSoftSuccess };
  }
}

export async function downloadAndShareEmployeesXlsx(params: {
  template?: boolean;
  q?: string;
  status?: EmployeeStatus;
  department?: string;
}): Promise<string> {
  const res = await portalApi.exportEmployeesXlsx(params);
  if (Platform.OS === 'web') {
    const blob = new Blob([res.buffer], { type: res.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = res.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return res.filename;
  }

  const targetFile = new File(Paths.cache, res.filename);
  targetFile.create({ overwrite: true });
  await targetFile.write(new Uint8Array(res.buffer));
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(targetFile.uri, {
      mimeType: res.mimeType,
      dialogTitle: params.template ? 'File mẫu Excel nhân sự' : 'Danh sách nhân sự Excel',
      UTI: 'org.openxmlformats.spreadsheetml.sheet',
    });
  }
  return res.filename;
}

async function buildUploadFormData(asset: DocumentPicker.DocumentPickerAsset): Promise<FormData> {
  const formData = new FormData();
  const fileName = asset.name || 'import.xlsx';
  const defaultMime = fileName.toLowerCase().endsWith('.csv')
    ? 'text/csv'
    : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (Platform.OS === 'web') {
    if (asset.file) {
      formData.append('file', asset.file, fileName);
    } else {
      const blob = await (await fetch(asset.uri)).blob();
      formData.append('file', blob, fileName);
    }
  } else {
    formData.append('file', {
      uri: asset.uri,
      name: fileName,
      type: asset.mimeType || defaultMime,
    } as unknown as Blob);
  }
  return formData;
}

function EmployeeExcelModalInner({
  currentQuery,
  currentStatus,
  onClose,
}: {
  currentQuery: string;
  currentStatus?: EmployeeStatus;
  onClose: () => void;
}) {
  const { colors, isDark } = useAppTheme();
  const { refreshBootstrap, showToast } = useAppStore();
  const insets = useSafeAreaInsets();

  const [mode, setMode] = useState<'skip_existing' | 'upsert'>('skip_existing');
  const [autoCreatePositions, setAutoCreatePositions] = useState(true);
  const [pickedAsset, setPickedAsset] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [preview, setPreview] = useState<ExcelImportResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [importing, setImporting] = useState(false);
  const [downloadingKind, setDownloadingKind] = useState<'template' | 'export' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const runDryRunCheck = async (
    asset: DocumentPicker.DocumentPickerAsset,
    nextMode: 'skip_existing' | 'upsert',
    nextAutoCreate: boolean
  ) => {
    setErrorMsg('');
    setChecking(true);
    try {
      const formData = await buildUploadFormData(asset);
      const res = await portalApi.importEmployeesExcel(formData, {
        dryRun: true,
        mode: nextMode,
        autoCreatePositions: nextAutoCreate,
      });
      setPreview(res);
    } catch (err: unknown) {
      setPreview(null);
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không đọc được file Excel. Vui lòng kiểm tra định dạng .xlsx hoặc .csv.'
      );
    } finally {
      setChecking(false);
    }
  };

  const handleDownload = async (template: boolean) => {
    if (downloadingKind) return;
    setDownloadingKind(template ? 'template' : 'export');
    try {
      const filename = await downloadAndShareEmployeesXlsx(
        template
          ? { template: true }
          : { q: currentQuery || undefined, status: currentStatus }
      );
      haptics.success();
      showToast(
        template ? 'Đã tải file mẫu Excel' : 'Đã xuất danh sách Excel',
        'success',
        filename
      );
    } catch (err: unknown) {
      haptics.error();
      showToast(
        'Xuất Excel thất bại',
        'error',
        err instanceof ApiError ? err.message : 'Vui lòng thử lại.'
      );
    } finally {
      setDownloadingKind(null);
    }
  };

  const handlePickFile = async () => {
    if (checking || importing) return;
    setErrorMsg('');
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-excel',
          'text/csv',
          'text/comma-separated-values',
          '*/*',
        ],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled || !res.assets?.length) return;
      const asset = res.assets[0];
      const lowerName = (asset.name || '').toLowerCase();
      if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.csv')) {
        setPickedAsset(null);
        setPreview(null);
        setErrorMsg('Vui lòng chọn file Excel (.xlsx) hoặc CSV (.csv).');
        return;
      }
      setPickedAsset(asset);
      await runDryRunCheck(asset, mode, autoCreatePositions);
    } catch {
      setErrorMsg('Không thể mở trình chọn tệp.');
    }
  };

  const handleModeChange = (nextMode: 'skip_existing' | 'upsert') => {
    haptics.light();
    setMode(nextMode);
    if (pickedAsset) {
      void runDryRunCheck(pickedAsset, nextMode, autoCreatePositions);
    }
  };

  const handleToggleAutoPos = () => {
    haptics.light();
    const nextVal = !autoCreatePositions;
    setAutoCreatePositions(nextVal);
    if (pickedAsset) {
      void runDryRunCheck(pickedAsset, mode, nextVal);
    }
  };

  const handleConfirmImport = async () => {
    if (!pickedAsset || checking || importing) return;
    setErrorMsg('');
    setImporting(true);
    try {
      const formData = await buildUploadFormData(pickedAsset);
      const res = await portalApi.importEmployeesExcel(formData, {
        dryRun: false,
        mode,
        autoCreatePositions,
      });
      await refreshBootstrap(true);
      haptics.success();
      showToast('Nhập Excel nhân sự thành công', 'success', res.message);
      onClose();
    } catch (err: unknown) {
      haptics.error();
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Nhập dữ liệu thất bại. Vui lòng thử lại.'
      );
    } finally {
      setImporting(false);
    }
  };

  const confirmCount = preview ? preview.toAddCount + preview.toUpdateCount : 0;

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
        <View style={styles.brandRow}>
          <BrandLogo size={26} />
          <View style={styles.titleCol}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>
              Xuất / Nhập Excel Nhân sự
            </Text>
            <Text style={[styles.headerSub, { color: colors.textMuted }]}>
              Hỗ trợ nhập hàng loạt 1.000+ nhân sự (.xlsx / .csv)
            </Text>
          </View>
        </View>
        <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
          <X size={20} color={colors.textSecondary} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {/* Bước 1: Xuất file mẫu hoặc xuất danh sách hiện tại */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            1. Xuất file Excel chuẩn 7 cột
          </Text>
          <Text style={[styles.sectionDesc, { color: colors.textSecondary }]}>
            Hỗ trợ các cột: Mã nhân viên · Họ và tên · Giới tính · Bộ phận · Vị trí công việc ·
            Tình trạng · SĐT · Email · Ngày sinh · Ngày vào làm.
          </Text>
          <View style={styles.btnRow}>
            <AnimatedPressable
              disabled={downloadingKind !== null}
              onPress={() => handleDownload(true)}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: colors.navySoft,
                  borderWidth: 1,
                  borderColor: colors.accent,
                },
              ]}>
              {downloadingKind === 'template' ? (
                <ActivityIndicator size="small" color={colors.onSoftNavy} />
              ) : (
                <FileSpreadsheet size={16} color={colors.onSoftNavy} />
              )}
              <Text style={[styles.actionBtnText, { color: colors.onSoftNavy }]}>
                Tải file mẫu
              </Text>
            </AnimatedPressable>

            <AnimatedPressable
              disabled={downloadingKind !== null}
              onPress={() => handleDownload(false)}
              style={[styles.actionBtn, { backgroundColor: colors.navy }]}>
              {downloadingKind === 'export' ? (
                <ActivityIndicator size="small" color={colors.onNavy} />
              ) : (
                <Download size={16} color={colors.onNavy} />
              )}
              <Text style={[styles.actionBtnText, { color: colors.onNavy }]}>
                Xuất danh sách
              </Text>
            </AnimatedPressable>
          </View>
        </View>

        {/* Bước 2: Tùy chọn nhập liệu */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            2. Tuỳ chọn xử lý khi nhập file
          </Text>

          <Text style={[styles.subLabel, { color: colors.textSecondary }]}>
            Nếu trùng Mã nhân viên đã có:
          </Text>
          <View style={styles.modeCol}>
            {[
              {
                key: 'skip_existing' as const,
                title: 'Chỉ thêm mới (Bỏ qua mã đã có)',
                desc: 'An toàn nhất khi thêm 1.000 nhân sự mới từ file nhân sự.',
              },
              {
                key: 'upsert' as const,
                title: 'Thêm mới & Cập nhật ghi đè',
                desc: 'Cập nhật họ tên, giới tính, SĐT, tình trạng & bộ phận cho mã đã có.',
              },
            ].map((item) => {
              const active = mode === item.key;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => handleModeChange(item.key)}
                  style={[
                    styles.modeOption,
                    {
                      borderColor: active ? colors.navy : colors.surfaceBorder,
                      backgroundColor: active ? colors.navySoft : colors.surfaceElevated,
                    },
                  ]}>
                  <View style={styles.modeTextCol}>
                    <Text style={[styles.modeTitle, { color: colors.text }]}>{item.title}</Text>
                    <Text style={[styles.modeDesc, { color: colors.textSecondary }]}>
                      {item.desc}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.checkBox,
                      {
                        backgroundColor: active ? colors.navy : 'transparent',
                        borderColor: active ? colors.navy : colors.surfaceBorder,
                      },
                    ]}>
                    {active && <Check size={13} color={colors.onNavy} strokeWidth={3} />}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={handleToggleAutoPos}
            style={[
              styles.toggleRow,
              {
                borderColor: colors.surfaceBorder,
                backgroundColor: colors.surfaceElevated,
              },
            ]}>
            <View style={styles.modeTextCol}>
              <Text style={[styles.modeTitle, { color: colors.text }]}>
                Tự tạo Bộ phận / Vị trí công việc mới
              </Text>
              <Text style={[styles.modeDesc, { color: colors.textSecondary }]}>
                Nếu tên bộ phận + vị trí trong Excel chưa tồn tại, hệ thống tự khởi tạo.
              </Text>
            </View>
            <View
              style={[
                styles.checkBox,
                {
                  backgroundColor: autoCreatePositions ? colors.navy : 'transparent',
                  borderColor: autoCreatePositions ? colors.navy : colors.surfaceBorder,
                },
              ]}>
              {autoCreatePositions && <Check size={13} color={colors.onNavy} strokeWidth={3} />}
            </View>
          </Pressable>
        </View>

        {/* Bước 3: Chọn tệp và kiểm tra trước */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
          ]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            3. Chọn file Excel (.xlsx / .csv) để kiểm tra trước
          </Text>
          <AnimatedPressable
            disabled={checking || importing}
            onPress={handlePickFile}
            style={[
              styles.pickBtn,
              {
                borderColor: colors.accent,
                backgroundColor: isDark ? colors.surfaceElevated : colors.navySoft,
              },
            ]}>
            {checking ? (
              <ActivityIndicator size="small" color={colors.onSoftNavy} />
            ) : (
              <Upload size={18} color={colors.onSoftNavy} />
            )}
            <Text style={[styles.pickBtnText, { color: colors.onSoftNavy }]}>
              {checking
                ? 'Đang đọc và kiểm tra dữ liệu...'
                : pickedAsset
                  ? `Đổi file khác (${pickedAsset.name})`
                  : 'Chọn file .xlsx hoặc .csv từ máy'}
            </Text>
          </AnimatedPressable>

          {pickedAsset ? (
            <Text style={[styles.fileMeta, { color: colors.textMuted }]}>
              Đã chọn: {pickedAsset.name}
              {pickedAsset.size ? ` (${Math.max(1, Math.round(pickedAsset.size / 1024))} KB)` : ''}
            </Text>
          ) : null}

          {errorMsg ? (
            <View style={[styles.errBanner, { backgroundColor: colors.dangerSoft }]}>
              <AlertTriangle size={16} color={colors.dangerText} />
              <Text style={[styles.errBannerText, { color: colors.dangerText }]}>{errorMsg}</Text>
            </View>
          ) : null}
        </View>

        {/* Bước 4: Kết quả kiểm tra Dry-Run */}
        {preview ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
            ]}>
            <View style={styles.previewHead}>
              <CheckCircle2 size={18} color={colors.successText} />
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Kết quả kiểm tra ({preview.totalRows} dòng · {preview.durationMs}ms)
              </Text>
            </View>

            <View style={styles.statsGrid}>
              <View style={[styles.statBox, { backgroundColor: colors.successSoft }]}>
                <Text style={[styles.statVal, { color: colors.successText }]}>
                  +{preview.toAddCount}
                </Text>
                <Text style={[styles.statLbl, { color: colors.successText }]}>Thêm mới</Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: colors.navySoft }]}>
                <Text style={[styles.statVal, { color: colors.onSoftNavy }]}>
                  {preview.toUpdateCount}
                </Text>
                <Text style={[styles.statLbl, { color: colors.onSoftNavy }]}>Cập nhật</Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: colors.surfaceElevated }]}>
                <Text style={[styles.statVal, { color: colors.textSecondary }]}>
                  {preview.skippedCount}
                </Text>
                <Text style={[styles.statLbl, { color: colors.textSecondary }]}>Bỏ qua</Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: colors.dangerSoft }]}>
                <Text style={[styles.statVal, { color: colors.dangerText }]}>
                  {preview.errorCount}
                </Text>
                <Text style={[styles.statLbl, { color: colors.dangerText }]}>Dòng lỗi</Text>
              </View>
            </View>

            {preview.newPositions.length > 0 ? (
              <View style={[styles.infoBox, { backgroundColor: colors.warningSoft }]}>
                <Text style={[styles.infoTitle, { color: colors.onSoftWarning }]}>
                  Sẽ tự tạo {preview.newPositions.length} Bộ phận / Vị trí mới:
                </Text>
                {preview.newPositions.slice(0, 8).map((p) => (
                  <Text key={p.code} style={[styles.infoItem, { color: colors.onSoftWarning }]}>
                    • {p.department} → {p.name} ({p.code})
                  </Text>
                ))}
                {preview.newPositions.length > 8 ? (
                  <Text style={[styles.infoItem, { color: colors.onSoftWarning }]}>
                    ... và {preview.newPositions.length - 8} vị trí khác.
                  </Text>
                ) : null}
              </View>
            ) : null}

            {preview.errors.length > 0 ? (
              <View style={[styles.infoBox, { backgroundColor: colors.dangerSoft }]}>
                <Text style={[styles.infoTitle, { color: colors.dangerText }]}>
                  Chi tiết lỗi ({preview.errors.length}):
                </Text>
                {preview.errors.slice(0, 15).map((e, i) => (
                  <Text
                    key={`${e.row}-${i}`}
                    style={[styles.infoItem, { color: colors.dangerText }]}>
                    • Dòng {e.row}
                    {e.code ? ` (${e.code})` : ''}: {e.message}
                  </Text>
                ))}
                {preview.errors.length > 15 ? (
                  <Text style={[styles.infoItem, { color: colors.dangerText }]}>
                    ... còn {preview.errors.length - 15} lỗi khác.
                  </Text>
                ) : null}
              </View>
            ) : null}

            {preview.preview.length > 0 ? (
              <View style={styles.previewListWrap}>
                <Text style={[styles.subLabel, { color: colors.textSecondary }]}>
                  Xem trước {Math.min(20, preview.preview.length)} / {preview.totalRows} dòng đầu:
                </Text>
                {preview.preview.slice(0, 20).map((item) => (
                  <View
                    key={`${item.row}-${item.code}`}
                    style={[styles.previewRow, { borderTopColor: colors.surfaceBorder }]}>
                    <View style={styles.previewMainCol}>
                      <Text style={[styles.previewName, { color: colors.text }]}>
                        #{item.row} · {item.code || '—'} · {item.name || '—'}
                      </Text>
                      <Text style={[styles.previewMeta, { color: colors.textSecondary }]}>
                        {[
                          item.gender,
                          item.department,
                          item.position,
                          item.phone,
                          item.email,
                          item.dateOfBirth ? `SN ${item.dateOfBirth}` : '',
                          item.joinDate ? `Vào ${item.joinDate}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Chưa có thông tin bổ sung'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.badge,
                        {
                          backgroundColor:
                            item.action === 'add'
                              ? colors.successSoft
                              : item.action === 'update'
                                ? colors.navySoft
                                : item.action === 'error'
                                  ? colors.dangerSoft
                                  : colors.surfaceElevated,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.badgeText,
                          {
                            color:
                              item.action === 'add'
                                ? colors.successText
                                : item.action === 'update'
                                  ? colors.onSoftNavy
                                  : item.action === 'error'
                                    ? colors.dangerText
                                    : colors.textSecondary,
                          },
                        ]}>
                        {item.action === 'add'
                          ? 'Thêm mới'
                          : item.action === 'update'
                            ? 'Cập nhật'
                            : item.action === 'error'
                              ? 'Lỗi'
                              : 'Bỏ qua'}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            paddingBottom: Math.max(14, insets.bottom),
            backgroundColor: colors.surface,
            borderTopColor: colors.surfaceBorder,
          },
        ]}>
        <AnimatedPressable
          onPress={onClose}
          style={[styles.footerBtn, { backgroundColor: colors.surfaceElevated }]}>
          <Text style={[styles.footerBtnText, { color: colors.text }]}>Đóng</Text>
        </AnimatedPressable>
        <AnimatedPressable
          disabled={checking || importing || confirmCount === 0}
          onPress={handleConfirmImport}
          style={[
            styles.footerBtn,
            styles.footerConfirmBtn,
            {
              backgroundColor:
                checking || importing || confirmCount === 0 ? colors.surfaceBorder : colors.navy,
            },
          ]}>
          {importing ? (
            <ActivityIndicator size="small" color={colors.onNavy} />
          ) : (
            <Text style={[styles.footerBtnText, { color: colors.onNavy }]}>
              {confirmCount > 0 ? `Xác nhận nhập (${confirmCount})` : 'Chọn file để nhập'}
            </Text>
          )}
        </AnimatedPressable>
      </View>
    </View>
  );
}

export function EmployeeExcelImportModal({
  visible,
  onClose,
  currentQuery,
  currentStatus,
}: {
  visible: boolean;
  onClose: () => void;
  currentQuery: string;
  currentStatus?: EmployeeStatus;
}) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {visible ? (
        <EmployeeExcelModalInner
          currentQuery={currentQuery}
          currentStatus={currentStatus}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  titleCol: { flex: 1 },
  headerTitle: { fontSize: 16, fontWeight: '800' },
  headerSub: { fontSize: 11.5, marginTop: 1 },
  closeBtn: { padding: 6 },
  body: { padding: 16, gap: 12, paddingBottom: 32 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  sectionTitle: { fontSize: 14.5, fontWeight: '800' },
  sectionDesc: { fontSize: 12.5, lineHeight: 18 },
  subLabel: { fontSize: 12.5, fontWeight: '700' },
  btnRow: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 10,
  },
  actionBtnText: { fontSize: 13, fontWeight: '800' },
  modeCol: { gap: 8 },
  modeOption: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  toggleRow: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modeTextCol: { flex: 1, gap: 2 },
  modeTitle: { fontSize: 13, fontWeight: '700' },
  modeDesc: { fontSize: 11.5, lineHeight: 16 },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickBtn: {
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  pickBtnText: { fontSize: 13.5, fontWeight: '800' },
  fileMeta: { fontSize: 12, fontWeight: '600' },
  errBanner: {
    borderRadius: 10,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errBannerText: { flex: 1, fontSize: 12.5, fontWeight: '700' },
  previewHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statsGrid: { flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  statVal: { fontSize: 16, fontWeight: '800' },
  statLbl: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  infoBox: { borderRadius: 10, padding: 10, gap: 4 },
  infoTitle: { fontSize: 12.5, fontWeight: '800' },
  infoItem: { fontSize: 11.5, lineHeight: 16 },
  previewListWrap: { gap: 4, marginTop: 2 },
  previewRow: {
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  previewMainCol: { flex: 1, gap: 2 },
  previewName: { fontSize: 12.5, fontWeight: '700' },
  previewMeta: { fontSize: 11.5 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: 10,
  },
  footerBtn: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerConfirmBtn: { flex: 1 },
  footerBtnText: { fontSize: 14, fontWeight: '800' },
});

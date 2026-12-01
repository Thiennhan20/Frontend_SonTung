import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { DownloadedBinary } from '@/core/api/client';

/** Lưu và chia sẻ file nhị phân tải về từ API (.xlsx, .pdf...) trên cả Web và iOS/Android. */
export async function saveAndShareBinaryFile(
  res: DownloadedBinary,
  dialogTitle = res.filename
): Promise<string> {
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
      dialogTitle,
      UTI: 'org.openxmlformats.spreadsheetml.sheet',
    });
  }
  return res.filename;
}

/** Tạo FormData upload file Excel/CSV tương thích Web & Native (XMLHttpRequest). */
export async function buildExcelUploadFormData(
  asset: DocumentPicker.DocumentPickerAsset
): Promise<FormData> {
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


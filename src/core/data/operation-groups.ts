/**
 * Danh mục Nhóm công đoạn → Công đoạn (bản demo) cho 2 combobox ở màn hình báo sản lượng.
 * Lấy 2 cột Mã + Tên từ file quy trình chuẩn May và file mã hóa công đoạn Wash.
 * Backend dùng cùng nội dung (Backend_SonTung/src/data/operation-groups.json) để kiểm tra khi lưu.
 */
import type { ProductionCategory } from '@/core/types';

import data from './operation-groups.json';

export interface OperationItem {
  code: string;
  name: string;
}

export interface OperationGroup {
  code: string;
  name: string;
  operations: OperationItem[];
}

const catalog = data as unknown as Record<ProductionCategory, OperationGroup[]>;

export function getOperationGroups(type: ProductionCategory): OperationGroup[] {
  return catalog[type] ?? [];
}

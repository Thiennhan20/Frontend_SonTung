import { CutGroup, MealShiftMeta } from '@/core/types';

const WEEKDAYS_VI = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(base: Date, days: number): Date {
  const copy = new Date(base);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function formatDisplayDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y} ${WEEKDAYS_EN[dt.getDay()]}`;
}

export function formatShortViDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${WEEKDAYS_VI[dt.getDay()]} · ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}

/** Khung giờ 3 ca ăn tiêu chuẩn */
export const MEAL_SHIFTS: MealShiftMeta[] = [
  { id: 'noon', label: 'Ca 1 · Ca Trưa', shortLabel: 'Ca Trưa', timeRange: '11:30 – 12:30' },
  { id: 'afternoon', label: 'Ca 2 · Ca Chiều', shortLabel: 'Ca Chiều', timeRange: '16:30 – 17:30' },
  { id: 'night', label: 'Ca 3 · Ca Đêm', shortLabel: 'Ca Đêm', timeRange: '21:30 – 22:30' },
];

/** Nhóm / Chuyền cắt */
export const CUT_GROUPS: CutGroup[] = [
  'Gerber ngày',
  'Gerber đêm',
  'Cắt viền',
  'Cắt ren',
  'Ép mold',
  'Ép nhiệt',
  'Trải vải',
  'ITD',
];

import {
  CounterNumber,
  DailyMenu,
  Employee,
  MealCategory,
  MealSelection,
  MealShiftId,
  ScanLogEntry,
} from '@/core/types';

export function getCounterForCategory(category: MealCategory): CounterNumber {
  if (category === 'noodle') return 2;
  if (category === 'veg') return 3;
  return 1;
}

export function getCategoryLabel(category: MealCategory): string {
  switch (category) {
    case 'savory1':
      return 'Món mặn 1 (Mặc định)';
    case 'savory2':
      return 'Món mặn 2 (Tự chọn)';
    case 'noodle':
      return 'Món bún / nước';
    case 'veg':
      return 'Món chay';
  }
}

export function getDishNameFromMenu(menu: DailyMenu, category: MealCategory): string {
  return menu[category];
}

/**
 * PDF Rule: Meal selection must be made >= 48 hours before service.
 * In demo mode, `bypassTimeLock` allows testing locked days freely.
 */
export function isMealDateLocked(
  dateIso: string,
  shiftId: MealShiftId,
  bypassTimeLock: boolean,
  now: Date = new Date()
): boolean {
  if (bypassTimeLock) return false;
  const [y, m, d] = dateIso.split('-').map(Number);
  const serviceHour = shiftId === 'noon' ? 11 : shiftId === 'afternoon' ? 16 : 21;
  const serviceTime = new Date(y, m - 1, d, serviceHour, 30, 0);
  const diffHours = (serviceTime.getTime() - now.getTime()) / (1000 * 60 * 60);
  return diffHours < 48;
}

/**
 * PDF Rule: If employee did NOT register, system automatically assigns Savory 1 (Món mặn mặc định).
 */
export function resolveEmployeeMeal(
  employeeCode: string,
  dateIso: string,
  shiftId: MealShiftId,
  menus: DailyMenu[],
  selections: MealSelection[]
): {
  category: MealCategory;
  dishName: string;
  counter: CounterNumber;
  isAutoDefault: boolean;
} {
  const menu = menus.find((m) => m.date === dateIso) ?? menus[0];
  const explicit = selections.find(
    (s) => s.employeeCode === employeeCode && s.date === dateIso && s.shiftId === shiftId
  );

  if (explicit) {
    return {
      category: explicit.category,
      dishName: explicit.dishName,
      counter: explicit.counter,
      isAutoDefault: false,
    };
  }

  return {
    category: 'savory1',
    dishName: menu ? menu.savory1 : 'Món mặn mặc định',
    counter: 1,
    isAutoDefault: true,
  };
}

/**
 * PDF Rule: Block duplicate scans for the same employee + shift + date.
 */
export function hasValidScanInShift(
  employeeCode: string,
  dateIso: string,
  shiftId: MealShiftId,
  logs: ScanLogEntry[]
): boolean {
  return logs.some(
    (log) =>
      log.employeeCode === employeeCode &&
      log.shiftId === shiftId &&
      log.status === 'valid' &&
      log.timestamp.slice(0, 10) === dateIso
  );
}

export function buildQrPayload(employee: Employee, dateIso: string, shiftId: MealShiftId): string {
  return `ST_MEAL|${employee.code}|${employee.cardUid}|${dateIso}|${shiftId}`;
}

export function parseQrPayload(raw: string): { employeeCode?: string; shiftId?: MealShiftId } {
  const trimmed = raw.trim();
  if (trimmed.startsWith('ST_MEAL|')) {
    const parts = trimmed.split('|');
    return {
      employeeCode: parts[1],
      shiftId: (parts[4] as MealShiftId) || 'noon',
    };
  }
  return { employeeCode: trimmed };
}


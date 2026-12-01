import {
  Employee,
  EmployeeAssignment,
  EnrichedAssignment,
  JobTitle,
  PermissionKey,
  UserRole,
  WorkPosition,
} from '@/core/types';

import { SHOW_MEAL_QR_UI } from '@/core/config/features';

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  'meal:order': 'Đặt cơm & Thẻ QR',
  'meal:scan': 'Quầy quét QR',
  'meal:report': 'Báo cơm & Báo cáo',
  'ot:view': 'Xem tăng ca OT',
  'ot:create': 'Lập / Sửa / Xóa OT',
  'ot:approve': 'Duyệt đơn OT',
  'prod:log': 'Tự báo sản lượng',
  'prod:approve': 'Duyệt sản lượng',
  'prod:manage': 'Quản lý công đoạn & đơn',
  'notify:send': 'Gửi thông báo',
  'payroll:manage': 'Quản lý phiếu lương',
  'admin:hr': 'Quản trị Nhân sự',
};

export const ALL_PERMISSIONS: PermissionKey[] = [
  'meal:order',
  'meal:scan',
  'meal:report',
  'ot:view',
  'ot:create',
  'ot:approve',
  'prod:log',
  'prod:approve',
  'prod:manage',
  'notify:send',
  'payroll:manage',
  'admin:hr',
];

export const VISIBLE_PERMISSIONS: PermissionKey[] = SHOW_MEAL_QR_UI
  ? ALL_PERMISSIONS
  : ALL_PERMISSIONS.filter((p) => !p.startsWith('meal:'));

export function getEmployeeAssignments(
  employeeCode: string,
  assignments: EmployeeAssignment[],
  positions: WorkPosition[],
  jobTitles: JobTitle[]
): EnrichedAssignment[] {
  const list: EnrichedAssignment[] = [];
  for (const a of assignments) {
    if (a.employeeCode !== employeeCode) continue;
    const position = positions.find((p) => p.id === a.positionId);
    const title = jobTitles.find((t) => t.id === a.titleId);
    if (position && title) {
      list.push({ assignment: a, position, title });
    }
  }
  return list.sort((x, y) => Number(y.assignment.isPrimary) - Number(x.assignment.isPrimary));
}

export function getPrimaryAssignment(
  employeeCode: string,
  assignments: EmployeeAssignment[],
  positions: WorkPosition[],
  jobTitles: JobTitle[]
): EnrichedAssignment | null {
  const list = getEmployeeAssignments(employeeCode, assignments, positions, jobTitles);
  return list[0] ?? null;
}

export function getEmployeePermissions(
  employeeCode: string,
  assignments: EmployeeAssignment[],
  jobTitles: JobTitle[],
  fallbackRole: UserRole = 'worker'
): PermissionKey[] {
  const set = new Set<PermissionKey>();
  const empAssigns = assignments.filter((a) => a.employeeCode === employeeCode);

  for (const a of empAssigns) {
    const title = jobTitles.find((t) => t.id === a.titleId);
    if (title) {
      title.permissions.forEach((p) => set.add(p));
    }
  }

  if (set.size === 0) {
    set.add('meal:order');
    set.add('ot:view');
    set.add('prod:log');
    if (fallbackRole === 'cut_leader') {
      set.add('ot:create');
      set.add('prod:approve');
    }
    if (fallbackRole === 'approver') {
      set.add('ot:approve');
      set.add('prod:approve');
    }
    if (fallbackRole === 'admin') {
      ALL_PERMISSIONS.forEach((p) => set.add(p));
    }
  }

  return Array.from(set);
}

export function getEffectiveRole(permissions: PermissionKey[]): UserRole {
  if (permissions.includes('admin:hr')) return 'admin';
  if (permissions.includes('ot:approve')) return 'approver';
  if (permissions.includes('ot:create')) return 'cut_leader';
  return 'worker';
}

export function getPositionMembers(
  positionId: string,
  employees: Employee[],
  assignments: EmployeeAssignment[],
  jobTitles: JobTitle[]
): { employee: Employee; assignment: EmployeeAssignment; title: JobTitle }[] {
  const results: { employee: Employee; assignment: EmployeeAssignment; title: JobTitle }[] = [];
  for (const a of assignments) {
    if (a.positionId !== positionId) continue;
    const employee = employees.find((e) => e.code === a.employeeCode);
    const title = jobTitles.find((t) => t.id === a.titleId);
    if (employee && title) {
      results.push({ employee, assignment: a, title });
    }
  }
  return results.sort((x, y) => Number(y.assignment.isPrimary) - Number(x.assignment.isPrimary));
}

export function getUniquePositionsForEmployee(enriched: EnrichedAssignment[]): WorkPosition[] {
  const seen = new Set<string>();
  const out: WorkPosition[] = [];
  for (const item of enriched) {
    if (!seen.has(item.position.id)) {
      seen.add(item.position.id);
      out.push(item.position);
    }
  }
  return out;
}


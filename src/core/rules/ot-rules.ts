import { OtOrder, PermissionKey, UserRole } from '@/core/types';

/**
 * DOCX Rule: All OT applications for the previous day must be submitted before 08:15 AM today.
 */
export function isPastOtDeadline(
  targetDateIso: string,
  bypassTimeLock: boolean,
  now: Date = new Date()
): { blocked: boolean; reason?: string } {
  if (bypassTimeLock) return { blocked: false };

  const [y, m, d] = targetDateIso.split('-').map(Number);
  const targetDayStart = new Date(y, m - 1, d, 0, 0, 0);
  const deadline = new Date(targetDayStart);
  deadline.setDate(deadline.getDate() + 1);
  deadline.setHours(8, 15, 0, 0);

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (targetDayStart.getTime() < todayStart.getTime() && now.getTime() > deadline.getTime()) {
    return {
      blocked: true,
      reason:
        'Đã quá hạn nộp bù đơn OT ngày hôm trước (08:15 sáng hôm sau). Bật "Bỏ qua khóa giờ" trong Cài đặt để test.',
    };
  }

  return { blocked: false };
}

export function getOtWorkerStats(order: OtOrder): {
  total: number;
  signed: number;
  unsigned: number;
} {
  const total = order.workers.length;
  const signed = order.workers.filter((w) => w.signed).length;
  return {
    total,
    signed,
    unsigned: total - signed,
  };
}

export function canUserApproveLevel(
  order: OtOrder,
  employeeCode: string,
  role: UserRole | string,
  permissions?: PermissionKey[]
): boolean {
  if (order.status === 'approved') return false;
  const hasApprovePerm = permissions?.includes('ot:approve') ?? false;
  const isAdmin = permissions?.includes('admin:hr') || role === 'admin';
  if (isAdmin || role === 'approver' || hasApprovePerm) {
    return order.approvals.some(
      (a) =>
        !a.approved &&
        (a.approverCode === employeeCode || isAdmin || hasApprovePerm)
    );
  }
  return false;
}

export function summarizeOtOrders(
  orders: OtOrder[],
  currentCode: string,
  role: UserRole | string,
  permissions?: PermissionKey[]
) {
  const approved = orders.filter((o) => o.status === 'approved').length;
  const unapproved = orders.filter((o) => o.status === 'unapproved').length;
  const canApprove = orders.filter((o) =>
    canUserApproveLevel(o, currentCode, role, permissions)
  ).length;
  return { approved, unapproved, canApprove };
}

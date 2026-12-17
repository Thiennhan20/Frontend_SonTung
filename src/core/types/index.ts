export type ThemePreference = 'system' | 'light' | 'dark';

export type UserRole = 'worker' | 'cut_leader' | 'approver' | 'admin';

export type PermissionKey =
  | 'meal:order'
  | 'meal:scan'
  | 'meal:report'
  | 'ot:view'
  | 'ot:create'
  | 'ot:approve'
  | 'prod:log'
  | 'prod:approve'
  | 'prod:manage'
  | 'notify:send'
  | 'payroll:manage'
  | 'admin:hr';

export interface WorkPosition {
  id: string;
  code: string;
  name: string;
  department: string;
  location: string;
  description: string;
  isActive: boolean;
  /** Nhà máy chứa vị trí (null = chưa gắn) */
  factoryId?: string | null;
  factoryName?: string;
  unitName?: string;
}

/** Nhà máy, thuộc một Đơn vị (unitName). Cấp tổ chức: Đơn vị → Nhà máy → Bộ phận → Chuyền / Vị trí */
export interface Factory {
  id: string;
  code: string;
  name: string;
  unitName: string;
  address: string;
  description: string;
  isActive: boolean;
}

export interface JobTitle {
  id: string;
  code: string;
  name: string;
  baseRole: UserRole;
  permissions: PermissionKey[];
  description: string;
  isSystem?: boolean;
  memberCount?: number;
}

export interface EmployeeAssignment {
  id: string;
  employeeCode: string;
  positionId: string;
  titleId: string;
  isPrimary: boolean;
  assignedAt: string;
}

export interface EnrichedAssignment {
  assignment: EmployeeAssignment;
  position: WorkPosition;
  title: JobTitle;
}

export interface PositionMemberView {
  employee: {
    code: string;
    name: string;
    cardUid?: string;
    department?: string;
    defaultShift?: MealShiftId;
  };
  assignment: EmployeeAssignment;
  title: JobTitle;
}

export type EmployeeStatus = 'active' | 'probation' | 'on_leave' | 'resigned';

export interface Employee {
  id: string;
  code: string;
  cardUid: string;
  name: string;
  gender: string;
  status: EmployeeStatus;
  phone: string;
  email: string;
  dateOfBirth: string;
  joinDate: string;
  department: string;
  team: string;
  role: UserRole;
  title: string;
  pin?: string;
  defaultShift: MealShiftId;
  permissionsRevoked?: boolean;
  baseSalary?: number;
  allowance?: number;
  otHourlyRate?: number;
}

export interface ExcelImportRowError {
  row: number;
  code: string;
  message: string;
}

export interface ExcelImportPreviewItem {
  row: number;
  code: string;
  name: string;
  gender: string;
  department: string;
  position: string;
  status: EmployeeStatus;
  statusLabel: string;
  phone: string;
  email: string;
  dateOfBirth: string;
  joinDate: string;
  action: 'add' | 'update' | 'skip' | 'error';
  note?: string;
}

export interface ExcelImportResult {
  ok: true;
  dryRun: boolean;
  mode: 'skip_existing' | 'upsert';
  fileName: string;
  totalRows: number;
  validCount: number;
  toAddCount: number;
  toUpdateCount: number;
  skippedCount: number;
  errorCount: number;
  newPositionsCount: number;
  newPositions: { department: string; name: string; code: string }[];
  errors: ExcelImportRowError[];
  preview: ExcelImportPreviewItem[];
  durationMs: number;
  message: string;
}

// ---------- MEAL & QR MODULE (PDF) ----------
export type MealShiftId = 'noon' | 'afternoon' | 'night';

export type MealCategory = 'savory1' | 'savory2' | 'noodle' | 'veg';

export type CounterNumber = 1 | 2 | 3;

export interface MealShiftMeta {
  id: MealShiftId;
  label: string;
  shortLabel: string;
  timeRange: string;
}

export interface DailyMenu {
  date: string; // YYYY-MM-DD
  weekdayLabel: string;
  savory1: string;
  savory2: string;
  noodle: string;
  veg: string;
  lockedByShift?: Record<MealShiftId, boolean>;
  lockDeadlineByShift?: Record<MealShiftId, string>;
}

export interface MealSelection {
  id: string;
  employeeCode: string;
  date: string;
  shiftId: MealShiftId;
  category: MealCategory;
  dishName: string;
  counter: CounterNumber;
  isAutoDefault: boolean;
  updatedAt: string;
}

export interface ResolvedMealInfo {
  employeeCode: string;
  date: string;
  shiftId: MealShiftId;
  category: MealCategory;
  categoryLabel: string;
  dishName: string;
  counter: CounterNumber;
  isAutoDefault: boolean;
  source: 'selected' | 'default';
  qrPayload: string;
}

export interface MealScanSummary {
  date: string;
  shiftId: MealShiftId;
  shiftLabel: string;
  planned: number;
  registered: { savory: number; savory2: number; noodle: number; veg: number };
  scanned: { total: number; savory: number; noodle: number; veg: number };
  remaining: { total: number; savory: number; noodle: number; veg: number };
  percentScanned: number;
}

export interface ShiftMealPlan {
  date: string;
  weekdayLabel?: string;
  noon: number;
  afternoon: number;
  night: number;
  total?: number;
}

export interface DepartmentMealStats {
  department: string;
  departmentName?: string;
  plannedCount: number;
  savoryCount: number;
  noodleCount: number;
  vegCount: number;
  scannedCount: number;
  scanRate?: number;
}

export interface ScanLogEntry {
  id: string;
  timestamp: string;
  timeText: string;
  date?: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  shiftId: MealShiftId;
  dishName: string;
  category: MealCategory;
  counter: CounterNumber;
  source: 'QR' | 'RFID';
  status: 'valid' | 'duplicate';
}

// ---------- OVERTIME MODULE (DOCX) ----------
export type CutGroup =
  | 'Gerber ngày'
  | 'Gerber đêm'
  | 'Cắt viền'
  | 'Cắt ren'
  | 'Ép mold'
  | 'Ép nhiệt'
  | 'Trải vải'
  | 'ITD';

export interface OtShiftPreset {
  id: string;
  name: string;
  defaultTimeText: string;
  endHourMinutes: string; // HH:mm max end bound of the shift
  groupHints: CutGroup[];
}

export interface OtApprovalStep {
  level: 1 | 2 | 3;
  approverCode: string;
  approverName: string;
  approved: boolean;
  approvedAt?: string;
  approvedByCode?: string;
}

export interface OtWorkerConfirm {
  employeeCode: string;
  employeeName: string;
  department: string;
  signed: boolean;
  signedAt?: string;
  signedByCode?: string;
}

export type OtStatus = 'unapproved' | 'approved';

export interface OtOrder {
  id: string;
  numericId: number;
  date: string; // YYYY-MM-DD
  displayDate: string; // DD/MM/YYYY ddd
  otShift: string;
  otTimeText: string;
  remark: string;
  inputByCode: string;
  inputByName: string;
  createdAt: string;
  group: CutGroup;
  status: OtStatus;
  approvals: OtApprovalStep[];
  workers: OtWorkerConfirm[];
  progress?: {
    approvedLevels: number;
    totalLevels: number;
    signedCount: number;
    workerCount: number;
  };
}

export interface AuthSession {
  employeeCode: string;
  authCode: string;
  gesAccount: string;
  rememberMe: boolean;
  loggedInAt: string;
  activePositionId?: string | null;
}

export interface PortalState {
  session: AuthSession | null;
  currentEmployee: Employee | null;
  myAssignments: EnrichedAssignment[];
  myPermissions: PermissionKey[];
  permissionsRevoked: boolean;
  myEffectiveRole: UserRole;
  myRoleLabel: string;
  mustChangePassword: boolean;
  testModeAvailable: boolean;
  otApprovalMode: 'flexible' | 'strict';
  serverToday: string;
  themePreference: ThemePreference;
  bypassTimeLock: boolean;
  employees: Employee[];
  positions: WorkPosition[];
  factories: Factory[];
  departments: string[];
  jobTitles: JobTitle[];
  assignments: EmployeeAssignment[];
  menus: DailyMenu[];
  mealSelections: MealSelection[];
  shiftPlans: ShiftMealPlan[];
  departmentStats: DepartmentMealStats[];
  scanLogs: ScanLogEntry[];
  otOrders: OtOrder[];
  otPresets: OtShiftPreset[];
  unreadNotificationCount: number;
  myPayslipsCount: number;
}

// ---------- TRANSFERS, NOTIFICATIONS, PRODUCTION & PAYROLL ----------
export type TransferType = 'transfer' | 'secondment';

export interface EmployeeTransfer {
  id: string;
  employeeCode: string;
  employeeName: string;
  transferType: TransferType;
  fromFactory?: string;
  toFactory?: string;
  fromDepartment: string;
  fromPositionId?: string | null;
  fromPositionName: string;
  fromTitleId?: string | null;
  fromTitleName: string;
  toDepartment: string;
  toPositionId: string;
  toPositionName: string;
  toTitleId: string;
  toTitleName: string;
  effectiveDate: string;
  reason: string;
  createdByCode: string;
  createdByName: string;
  createdAt: string;
}

export type AnnouncementCategory = 'general' | 'urgent' | 'payslip' | 'production' | 'ot';
export type NotificationTargetType = 'all' | 'workers' | 'department' | 'factory' | 'employees';

export interface UserNotification {
  id: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  targetType: NotificationTargetType;
  targetValue: string;
  isPinned: boolean;
  senderCode: string;
  senderName: string;
  createdAt: string;
  isRead: boolean;
  readAt: string | null;
}

export interface SentAnnouncement {
  id: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  targetType: NotificationTargetType;
  targetValue: string;
  isPinned: boolean;
  senderCode: string;
  senderName: string;
  createdAt: string;
  recipientCount: number;
  readCount: number;
}

export type ProductionCategory = 'may' | 'wash';
export type ProductionWorkMode = 'production' | 'rework';
export type ProductionSummaryStatus = 'valid' | 'approved' | 'pending';
export type ProductionOrderStatus = 'draft' | 'in_progress' | 'completed' | 'closed';

export interface ProductionSummaryOperation {
  orderType: ProductionCategory;
  operationCode: string;
  operationName: string;
  operationGroupCode: string;
  operationGroupName: string;
  workMode: ProductionWorkMode;
  quantity: number;
  logCount: number;
  latestWorkDate: string;
}

export interface ProductionSummaryOrder {
  orderId: string;
  orderCode: string;
  psCode: string;
  styleCode: string;
  customerName: string;
  productName: string;
  unitName: string;
  colorSpec: string;
  po: string;
  artName: string;
  totalQty: number;
  latestWorkDate: string;
  operations: ProductionSummaryOperation[];
}

export interface ProductionSummaryResponse {
  ok: true;
  scope: 'mine' | 'all';
  status: ProductionSummaryStatus;
  from: string | null;
  to: string | null;
  grandTotalQty: number;
  orderCount: number;
  operationLineCount: number;
  orders: ProductionSummaryOrder[];
}

export interface OrdersPaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface ExternalOrderSyncStatus {
  ok: boolean;
  fetchedAt: string | null;
  count: number;
  invalid: number;
  stale: boolean;
  error?: string;
}

export interface ProductionOperation {
  id: string;
  stt: number;
  code: string;
  name: string;
  category: ProductionCategory;
  unitPrice: number;
  note: string;
  isActive: boolean;
}

export interface ProductionOrderOp {
  id: string;
  orderId: string;
  operationId: string | null;
  stt: number;
  operationCode: string;
  operationName: string;
  category: ProductionCategory;
  unitPrice: number;
  targetQty: number;
  approvedQty: number;
  pendingQty: number;
  remainingQty: number;
  approvedAmount: number;
  note: string;
}

export interface ProductionOrder {
  id: string;
  orderCode: string;
  orderType: ProductionCategory;
  styleCode: string;
  customerName: string;
  colorSpec: string;
  department: string;
  targetQty: number;
  startDate: string;
  dueDate: string;
  status: ProductionOrderStatus;
  note: string;
  psCode?: string;
  po?: string;
  productName?: string;
  unitName?: string;
  artName?: string;
  source?: 'manual' | 'external';
  external?: Record<string, unknown> | null;
  syncedAt?: string | null;
  createdByCode: string;
  createdByName: string;
  createdAt: string;
  progressPct: number;
  totalApprovedUnits: number;
  totalPendingUnits: number;
  totalApprovedAmount: number;
  operations: ProductionOrderOp[];
}

export interface ProductionLog {
  id: string;
  orderId: string;
  /** null khi phiếu được ghi theo Nhóm → Công đoạn (bản demo) */
  orderOpId: string | null;
  orderCode: string;
  psCode?: string;
  styleCode?: string;
  customerName?: string;
  colorSpec?: string;
  po?: string;
  unitName?: string;
  orderType: ProductionCategory;
  workMode?: ProductionWorkMode;
  operationCode: string;
  operationName: string;
  operationGroupCode?: string;
  operationGroupName?: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  workDate: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedByCode: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string;
  createdAt: string;
}

export interface PayslipBreakdownItem {
  orderCode: string;
  psCode?: string;
  styleCode?: string;
  customerName?: string;
  colorSpec?: string;
  po?: string;
  unitName?: string;
  orderType: ProductionCategory;
  workMode?: ProductionWorkMode;
  operationCode: string;
  operationName: string;
  unitPrice: number;
  quantity: number;
  amount: number;
}

export interface Payslip {
  id: string;
  periodMonth: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  positionName: string;
  productionQty: number;
  otCount: number;
  otHours: number;
  status: 'draft' | 'published';
  workerConfirmed: boolean;
  confirmedAt: string | null;
  workerFeedback: string;
  publishedAt: string | null;
  updatedAt: string;
  locked: boolean;
  baseSalary?: number;
  allowance?: number;
  productionAmount?: number;
  otAmount?: number;
  bonus?: number;
  deduction?: number;
  netSalary?: number;
  note?: string;
  breakdown?: PayslipBreakdownItem[];
}

import {
  apiDownloadBytes,
  apiDownloadText,
  apiRequest,
  apiUploadMultipart,
} from '@/core/api/client';
import {
  AnnouncementCategory,
  CounterNumber,
  CutGroup,
  DailyMenu,
  DepartmentMealStats,
  Employee,
  EmployeeAssignment,
  EmployeeStatus,
  EmployeeTransfer,
  EnrichedAssignment,
  ExcelImportResult,
  ExternalOrderSyncStatus,
  JobTitle,
  MealCategory,
  MealScanSummary,
  MealSelection,
  MealShiftId,
  NotificationTargetType,
  OrdersPaginationMeta,
  OtOrder,
  OtShiftPreset,
  Payslip,
  PermissionKey,
  PositionMemberView,
  ProductionCategory,
  ProductionLog,
  ProductionOperation,
  ProductionOrder,
  ProductionOrderStatus,
  ProductionSummaryResponse,
  ProductionSummaryStatus,
  ProductionWorkMode,
  ResolvedMealInfo,
  ScanLogEntry,
  SentAnnouncement,
  ShiftMealPlan,
  ThemePreference,
  TransferType,
  UserNotification,
  UserRole,
  WorkPosition,
  Factory,
} from '@/core/types';

// ---------- Backend DTO shapes & normalizers ----------

export interface ApiAssignmentDto {
  id: string;
  employeeCode: string;
  positionId: string;
  titleId: string;
  isPrimary: boolean;
  assignedAt: string;
  position: {
    id: string;
    code: string;
    name: string;
    department: string;
    location: string;
    description?: string;
    isActive: boolean;
    factoryId?: string | null;
    factoryName?: string;
    unitName?: string;
  };
  title: {
    id: string;
    code: string;
    name: string;
    baseRole: UserRole;
    permissions: PermissionKey[];
    description?: string;
  };
}

export interface ApiEmployeeLite {
  id?: string;
  code: string;
  cardUid?: string;
  name: string;
  gender?: string;
  status?: EmployeeStatus;
  phone?: string;
  email?: string;
  dateOfBirth?: string;
  joinDate?: string;
  department: string;
  team: string;
  role?: UserRole;
  title?: string;
  defaultShift?: MealShiftId;
  permissionsRevoked?: boolean;
  baseSalary?: number;
  allowance?: number;
  otHourlyRate?: number;
}

interface ApiOtPresetDto {
  id: string;
  label: string;
  timeText: string;
  endTime: string;
  suggestedGroups: CutGroup[];
}

export function mapApiEmployee(raw: ApiEmployeeLite): Employee {
  return {
    id: raw.id ?? `emp-${raw.code.toLowerCase()}`,
    code: raw.code,
    cardUid: raw.cardUid ?? '',
    name: raw.name,
    gender: raw.gender ?? '',
    status: raw.status ?? 'active',
    phone: raw.phone ?? '',
    email: raw.email ?? '',
    dateOfBirth: raw.dateOfBirth ?? '',
    joinDate: raw.joinDate ?? '',
    department: raw.department ?? '',
    team: raw.team ?? '',
    role: raw.role ?? 'worker',
    title: raw.title ?? '',
    defaultShift: raw.defaultShift ?? 'noon',
    permissionsRevoked: Boolean(raw.permissionsRevoked),
    baseSalary: Number(raw.baseSalary ?? 0),
    allowance: Number(raw.allowance ?? 0),
    otHourlyRate: Number(raw.otHourlyRate ?? 0),
  };
}

export function mapApiAssignment(
  raw: ApiAssignmentDto,
  positionsById?: Map<string, WorkPosition>,
  titlesById?: Map<string, JobTitle>
): EnrichedAssignment {
  const fullPos = positionsById?.get(raw.positionId);
  const fullTitle = titlesById?.get(raw.titleId);
  return {
    assignment: {
      id: raw.id,
      employeeCode: raw.employeeCode,
      positionId: raw.positionId,
      titleId: raw.titleId,
      isPrimary: raw.isPrimary,
      assignedAt: raw.assignedAt,
    },
    position: {
      id: raw.position.id,
      code: raw.position.code,
      name: raw.position.name,
      department: raw.position.department,
      location: raw.position.location,
      description: raw.position.description ?? fullPos?.description ?? '',
      isActive: raw.position.isActive,
      factoryId: raw.position.factoryId ?? fullPos?.factoryId ?? null,
      factoryName: raw.position.factoryName ?? fullPos?.factoryName ?? '',
      unitName: raw.position.unitName ?? fullPos?.unitName ?? '',
    },
    title: {
      id: raw.title.id,
      code: raw.title.code,
      name: raw.title.name,
      baseRole: raw.title.baseRole,
      permissions: raw.title.permissions,
      description: raw.title.description ?? fullTitle?.description ?? '',
    },
  };
}

export function mapApiPreset(raw: ApiOtPresetDto): OtShiftPreset {
  return {
    id: raw.id,
    name: raw.label,
    defaultTimeText: raw.timeText,
    endHourMinutes: raw.endTime,
    groupHints: raw.suggestedGroups ?? [],
  };
}

// ---------- API Response Types ----------

export interface HealthResponse {
  status: 'ok' | 'degraded';
  db: string;
  timestamp: string;
  vnDate: string;
  testMode: boolean;
  otApprovalMode: 'flexible' | 'strict';
}

export interface LoginResponse {
  ok: true;
  token: string;
  mustChangePassword: boolean;
  session: {
    employeeCode: string;
    authCode: string;
    gesAccount: string;
    deviceId: string;
    rememberMe: boolean;
    loggedInAt: string;
    activePositionId: string | null;
    themePreference: ThemePreference;
    bypassTimeLock: boolean;
  };
  employee: ApiEmployeeLite;
  assignments: ApiAssignmentDto[];
  permissionsRevoked?: boolean;
  permissions: PermissionKey[];
  effectiveRole: UserRole;
  roleLabel: string;
  bootstrap?: BootstrapResponse;
}

export interface MeResponse {
  ok: true;
  employee: ApiEmployeeLite;
  assignments: ApiAssignmentDto[];
  activePositionId: string | null;
  permissionsRevoked?: boolean;
  permissions: PermissionKey[];
  effectiveRole: UserRole;
  roleLabel: string;
  settings: {
    themePreference: ThemePreference;
    bypassTimeLock: boolean;
  };
  mustChangePassword: boolean;
}

export interface BootstrapResponse {
  ok: true;
  serverTime: string;
  today: string;
  session: {
    employeeCode: string;
    activePositionId: string | null;
    themePreference: ThemePreference;
    bypassTimeLock: boolean;
  };
  employee: ApiEmployeeLite;
  myAssignments: ApiAssignmentDto[];
  permissionsRevoked?: boolean;
  permissions: PermissionKey[];
  effectiveRole: UserRole;
  roleLabel: string;
  employees: ApiEmployeeLite[];
  positions: WorkPosition[];
  factories?: Factory[];
  departments?: string[];
  jobTitles: JobTitle[];
  assignments: ApiAssignmentDto[];
  unreadNotificationCount?: number;
  myPayslipsCount?: number;
  menus: DailyMenu[];
  mealSelections: MealSelection[];
  shiftPlans: ShiftMealPlan[];
  departmentStats: DepartmentMealStats[];
  scanLogs: ScanLogEntry[];
  otOrders: OtOrder[];
  otPresets: ApiOtPresetDto[];
  settings: {
    themePreference: ThemePreference;
    bypassTimeLock: boolean;
    testModeAvailable: boolean;
    otApprovalMode: 'flexible' | 'strict';
  };
}

export interface MealScanApiResponse {
  ok: true;
  status: 'valid' | 'duplicate' | 'not_found' | 'wrong_counter';
  employee?: {
    code: string;
    name: string;
    cardUid: string;
    department: string;
  };
  dishName?: string;
  category?: MealCategory;
  categoryLabel?: string;
  counter?: CounterNumber;
  counterLabel?: string;
  shiftId: MealShiftId;
  shiftLabel?: string;
  source?: 'QR' | 'RFID';
  timeText: string;
  firstScanAt?: string | null;
  message: string;
}

export interface PositionMembersResponse {
  ok: true;
  position: WorkPosition;
  members: PositionMemberView[];
}

export interface MealReportResponse {
  ok: true;
  date: string;
  shiftPlans: ShiftMealPlan[];
  departmentStats: DepartmentMealStats[];
  totals: {
    plannedCount: number;
    savoryCount: number;
    noodleCount: number;
    vegCount: number;
    scannedCount: number;
    scanRate: number;
  };
  liveByShift: MealScanSummary[];
  scanLogs: ScanLogEntry[];
}

// ---------- Endpoints ----------

export interface FactoryInput {
  code: string;
  name: string;
  unitName?: string;
  address?: string;
  description?: string;
  isActive?: boolean;
}

export const portalApi = {
  // System
  health: (baseUrlOverride?: string) =>
    apiRequest<HealthResponse>('GET', '/health', undefined, {
      auth: false,
      timeoutMs: 6_000,
      baseUrlOverride,
    }),

  bootstrap: (opts?: { includeMeals?: boolean }) =>
    apiRequest<BootstrapResponse>(
      'GET',
      `/bootstrap${opts?.includeMeals === false ? '?includeMeals=false' : ''}`
    ),

  // Auth & Settings
  login: (payload: {
    identifier: string;
    password: string;
    authCode?: string;
    authPassword?: string;
    gesAccount?: string;
    deviceId?: string;
    rememberMe?: boolean;
    includeBootstrap?: boolean;
    includeMeals?: boolean;
  }) => apiRequest<LoginResponse>('POST', '/auth/login', payload, { auth: false }),

  forgotPassword: (payload: { identifier: string; note?: string }) =>
    apiRequest<{ ok: true; employeeCode: string; notifiedAdmins: number; message: string }>(
      'POST',
      '/auth/forgot-password',
      payload,
      { auth: false }
    ),

  logout: () => apiRequest<{ ok: true; message: string }>('POST', '/auth/logout'),

  me: () => apiRequest<MeResponse>('GET', '/auth/me'),

  switchActivePosition: (positionId: string) =>
    apiRequest<{ ok: true; activePositionId: string }>('PATCH', '/auth/active-position', {
      positionId,
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    apiRequest<{ ok: true; message: string }>('PATCH', '/auth/change-password', {
      currentPassword,
      newPassword,
    }),

  changePin: (currentPin: string, newPin: string) =>
    apiRequest<{ ok: true; message: string }>('PATCH', '/auth/change-pin', {
      currentPin,
      newPin,
    }),

  getPositionMembers: (positionId: string) =>
    apiRequest<PositionMembersResponse>('GET', `/positions/${encodeURIComponent(positionId)}/members`),

  setTheme: (themePreference: ThemePreference) =>
    apiRequest<{ ok: true; themePreference: ThemePreference }>('PATCH', '/settings/theme', {
      themePreference,
    }),

  // Meals
  getMenus: (from?: string, to?: string) => {
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{
      ok: true;
      today: string;
      bypassTimeLock: boolean;
      menus: DailyMenu[];
    }>('GET', `/meals/menus${suffix}`);
  },

  getResolvedMeal: (date: string | undefined, shiftId: MealShiftId) => {
    const qs = new URLSearchParams({ shiftId });
    if (date) qs.set('date', date);
    return apiRequest<{ ok: true } & ResolvedMealInfo>('GET', `/meals/resolved?${qs.toString()}`);
  },

  selectMeal: (date: string, shiftId: MealShiftId, category: MealCategory) =>
    apiRequest<{ ok: true; selection: MealSelection; message: string }>('PUT', '/meals/selections', {
      date,
      shiftId,
      category,
    }),

  scanMeal: (payload: {
    rawInput: string;
    shiftId: MealShiftId;
    source: 'QR' | 'RFID';
    counter?: CounterNumber;
  }) => apiRequest<MealScanApiResponse>('POST', '/meals/scan', payload),

  getScanLogs: (params: { limit?: number; shiftId?: MealShiftId; date?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.shiftId) qs.set('shiftId', params.shiftId);
    if (params.date) qs.set('date', params.date);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ ok: true; logs: ScanLogEntry[] }>('GET', `/meals/scan-logs${suffix}`);
  },

  getScanSummary: (shiftId: MealShiftId, date?: string) => {
    const qs = new URLSearchParams({ shiftId });
    if (date) qs.set('date', date);
    return apiRequest<{ ok: true } & MealScanSummary>('GET', `/meals/scan-summary?${qs.toString()}`);
  },

  getMealReport: (date?: string, shiftId?: MealShiftId) => {
    const qs = new URLSearchParams();
    if (date) qs.set('date', date);
    if (shiftId) qs.set('shiftId', shiftId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<MealReportResponse>('GET', `/meals/report${suffix}`);
  },

  updateShiftPlan: (date: string, shiftId: MealShiftId, count: number) =>
    apiRequest<{ ok: true; clamped: boolean; plan: ShiftMealPlan }>(
      'PATCH',
      `/meals/shift-plans/${encodeURIComponent(date)}`,
      { shiftId, count }
    ),

  exportMealReportCsv: () => apiDownloadText('/meals/report/export.csv'),

  // Overtime
  createOtOrder: (payload: {
    date: string;
    otShift: string;
    otTimeText: string;
    remark?: string;
    group: CutGroup;
    workerCodes: string[];
  }) => apiRequest<{ ok: true; order: OtOrder; message: string }>('POST', '/ot/orders', payload),

  updateOtOrder: (
    orderId: string,
    payload: {
      date: string;
      otShift: string;
      otTimeText: string;
      remark?: string;
      group: CutGroup;
      workerCodes: string[];
    }
  ) =>
    apiRequest<{ ok: true; order: OtOrder; message: string }>(
      'PUT',
      `/ot/orders/${encodeURIComponent(orderId)}`,
      payload
    ),

  deleteOtOrder: (orderId: string) =>
    apiRequest<{ ok: true; message: string }>('DELETE', `/ot/orders/${encodeURIComponent(orderId)}`),

  confirmOtWorker: (orderId: string, workerCode: string, pin: string) =>
    apiRequest<{ ok: true; alreadySigned: boolean; order: OtOrder; message: string }>(
      'POST',
      `/ot/orders/${encodeURIComponent(orderId)}/workers/${encodeURIComponent(workerCode)}/confirm`,
      { pin }
    ),

  approveOtLevel: (orderId: string, level: 1 | 2 | 3) =>
    apiRequest<{ ok: true; order: OtOrder; message: string }>(
      'POST',
      `/ot/orders/${encodeURIComponent(orderId)}/approvals/${level}`,
      {}
    ),

  // Admin HR
  createEmployee: (payload: {
    code: string;
    name: string;
    gender?: string;
    status?: EmployeeStatus;
    phone?: string;
    email?: string;
    dateOfBirth?: string;
    joinDate?: string;
    cardUid?: string;
    pin?: string;
    password?: string;
    defaultShift: MealShiftId;
    baseSalary?: number;
    allowance?: number;
    otHourlyRate?: number;
    initialAssignments: { positionId: string; titleId: string }[];
  }) =>
    apiRequest<{
      ok: true;
      employee: ApiEmployeeLite;
      assignments: ApiAssignmentDto[];
      message: string;
    }>('POST', '/admin/employees', payload),

  updateEmployee: (
    employeeCode: string,
    payload: {
      name: string;
      gender?: string;
      status?: EmployeeStatus;
      phone?: string;
      email?: string;
      dateOfBirth?: string;
      joinDate?: string;
      cardUid?: string;
      pin?: string;
      defaultShift?: MealShiftId;
      baseSalary?: number;
      allowance?: number;
      otHourlyRate?: number;
    }
  ) =>
    apiRequest<{
      ok: true;
      employee: ApiEmployeeLite;
      assignments: ApiAssignmentDto[];
      message: string;
    }>('PUT', `/admin/employees/${encodeURIComponent(employeeCode)}`, payload),

  getEmployeeProfile: (employeeCode: string) =>
    apiRequest<{
      ok: true;
      employee: ApiEmployeeLite;
      assignments: ApiAssignmentDto[];
      permissionsRevoked: boolean;
      permissions: PermissionKey[];
      permissionOverrides: { grants: PermissionKey[]; revokes: PermissionKey[] };
    }>('GET', `/admin/employees/${encodeURIComponent(employeeCode)}`),

  revokeEmployeePermissions: (employeeCode: string) =>
    apiRequest<{
      ok: true;
      employee: ApiEmployeeLite;
      permissionsRevoked: boolean;
      permissions: PermissionKey[];
      message: string;
    }>('POST', `/admin/employees/${encodeURIComponent(employeeCode)}/revoke-permissions`, {}),

  restoreEmployeePermissions: (employeeCode: string, clearOverrides = true) =>
    apiRequest<{
      ok: true;
      employee: ApiEmployeeLite;
      permissionsRevoked: boolean;
      permissions: PermissionKey[];
      message: string;
    }>(
      'POST',
      `/admin/employees/${encodeURIComponent(employeeCode)}/restore-permissions?clearOverrides=${clearOverrides ? 'true' : 'false'}`,
      {}
    ),

  setEmployeePermissions: (
    employeeCode: string,
    payload: { grants: PermissionKey[]; revokes: PermissionKey[]; permissionsRevoked?: boolean }
  ) =>
    apiRequest<{
      ok: true;
      employee: ApiEmployeeLite;
      permissionsRevoked: boolean;
      permissions: PermissionKey[];
      permissionOverrides: { grants: PermissionKey[]; revokes: PermissionKey[] };
      message: string;
    }>('PUT', `/admin/employees/${encodeURIComponent(employeeCode)}/permissions`, payload),

  // Transfers
  getTransfers: (params: { employeeCode?: string; department?: string; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.employeeCode) qs.set('employeeCode', params.employeeCode);
    if (params.department) qs.set('department', params.department);
    if (params.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ ok: true; transfers: EmployeeTransfer[] }>('GET', `/admin/transfers${suffix}`);
  },

  createTransfer: (payload: {
    employeeCodes: string[];
    transferType?: TransferType;
    toPositionId?: string;
    toFactoryId?: string;
    toDepartment?: string;
    toPositionName?: string;
    toTitleId?: string;
    makePrimary?: boolean;
    effectiveDate?: string;
    reason?: string;
    notifyEmployees?: boolean;
  }) =>
    apiRequest<{
      ok: true;
      transferredCount: number;
      transfers: EmployeeTransfer[];
      message: string;
    }>('POST', '/admin/transfers', payload),

  exportEmployeesXlsx: (
    params: {
      template?: boolean;
      q?: string;
      status?: EmployeeStatus;
      department?: string;
    } = {}
  ) => {
    const qs = new URLSearchParams();
    if (params.template) qs.set('template', 'true');
    if (params.q?.trim()) qs.set('q', params.q.trim());
    if (params.status) qs.set('status', params.status);
    if (params.department?.trim()) qs.set('department', params.department.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiDownloadBytes(`/admin/employees/export.xlsx${suffix}`, {
      fallbackFilename: params.template ? 'mau-nhap-nhan-su.xlsx' : 'danh-sach-nhan-su.xlsx',
    });
  },

  importEmployeesExcel: (
    formData: FormData,
    opts: {
      dryRun?: boolean;
      mode?: 'skip_existing' | 'upsert';
      autoCreatePositions?: boolean;
    } = {}
  ) => {
    const qs = new URLSearchParams({
      dryRun: opts.dryRun ? 'true' : 'false',
      mode: opts.mode ?? 'skip_existing',
      autoCreatePositions: opts.autoCreatePositions === false ? 'false' : 'true',
    });
    return apiUploadMultipart<ExcelImportResult>(
      `/admin/employees/import?${qs.toString()}`,
      formData
    );
  },

  resetEmployeePassword: (employeeCode: string) =>
    apiRequest<{ ok: true; message: string }>(
      'POST',
      `/admin/employees/${encodeURIComponent(employeeCode)}/reset-password`,
      {}
    ),

  deleteEmployee: (employeeCode: string) =>
    apiRequest<{ ok: true; message: string }>(
      'DELETE',
      `/admin/employees/${encodeURIComponent(employeeCode)}`
    ),

  addAssignment: (payload: {
    employeeCode: string;
    positionId: string;
    titleId: string;
    makePrimary?: boolean;
  }) =>
    apiRequest<{
      ok: true;
      assignmentId: string;
      employee: ApiEmployeeLite;
      assignments: ApiAssignmentDto[];
      message: string;
    }>('POST', '/admin/assignments', payload),

  setPrimaryAssignment: (employeeCode: string, assignmentId: string) =>
    apiRequest<{
      ok: true;
      employee: ApiEmployeeLite;
      assignments: ApiAssignmentDto[];
      message: string;
    }>(
      'PATCH',
      `/admin/employees/${encodeURIComponent(employeeCode)}/primary-assignment/${encodeURIComponent(assignmentId)}`
    ),

  removeAssignment: (assignmentId: string) =>
    apiRequest<{
      ok: true;
      employee: ApiEmployeeLite;
      assignments: ApiAssignmentDto[];
      message: string;
    }>('DELETE', `/admin/assignments/${encodeURIComponent(assignmentId)}`),

  // Nhà máy / Đơn vị
  getFactories: () =>
    apiRequest<{ ok: true; factories: (Factory & { positionCount: number; memberCount: number })[] }>(
      'GET',
      '/admin/factories'
    ),
  createFactory: (payload: FactoryInput) =>
    apiRequest<{ ok: true; factory: Factory; message: string }>('POST', '/admin/factories', payload),
  updateFactory: (factoryId: string, payload: FactoryInput) =>
    apiRequest<{ ok: true; factory: Factory; message: string }>(
      'PUT',
      `/admin/factories/${encodeURIComponent(factoryId)}`,
      payload
    ),
  deleteFactory: (factoryId: string) =>
    apiRequest<{ ok: true; message: string }>(
      'DELETE',
      `/admin/factories/${encodeURIComponent(factoryId)}`
    ),

  createPosition: (payload: {
    code: string;
    name: string;
    department: string;
    location: string;
    description: string;
    isActive?: boolean;
    factoryId?: string | null;
  }) =>
    apiRequest<{ ok: true; position: WorkPosition; message: string }>(
      'POST',
      '/admin/positions',
      payload
    ),

  updatePosition: (
    positionId: string,
    payload: {
      code: string;
      name: string;
      department: string;
      location: string;
      description: string;
      isActive?: boolean;
      factoryId?: string | null;
    }
  ) =>
    apiRequest<{ ok: true; position: WorkPosition; message: string }>(
      'PUT',
      `/admin/positions/${encodeURIComponent(positionId)}`,
      payload
    ),

  deletePosition: (positionId: string) =>
    apiRequest<{ ok: true; message: string }>(
      'DELETE',
      `/admin/positions/${encodeURIComponent(positionId)}`
    ),

  assignPositionMembers: (
    positionId: string,
    payload: {
      selectedCodes: string[];
      titleIdForNew: string;
      updateExistingTitle?: boolean;
    }
  ) =>
    apiRequest<{
      ok: true;
      added: string[];
      removed: string[];
      kept: { code: string; reason: string }[];
      members: ApiAssignmentDto[];
      message: string;
    }>('PUT', `/admin/positions/${encodeURIComponent(positionId)}/members`, payload),

  createJobTitle: (payload: {
    code: string;
    name: string;
    baseRole: UserRole;
    permissions: PermissionKey[];
    description: string;
  }) =>
    apiRequest<{ ok: true; jobTitle: JobTitle; message: string }>(
      'POST',
      '/admin/job-titles',
      payload
    ),

  deleteJobTitle: (titleId: string) =>
    apiRequest<{ ok: true; message: string }>(
      'DELETE',
      `/admin/job-titles/${encodeURIComponent(titleId)}`
    ),

  toggleTitlePermission: (titleId: string, permission: PermissionKey, enabled?: boolean) =>
    apiRequest<{
      ok: true;
      jobTitle: JobTitle;
      permission: PermissionKey;
      enabled: boolean;
      message: string;
    }>('PATCH', `/admin/job-titles/${encodeURIComponent(titleId)}/permissions`, {
      permission,
      ...(enabled !== undefined ? { enabled } : {}),
    }),

  // Notifications
  getUnreadNotificationCount: () =>
    apiRequest<{ ok: true; unreadCount: number }>('GET', '/notifications/unread-count'),

  getMyNotifications: (unreadOnly = false) =>
    apiRequest<{ ok: true; unreadCount: number; notifications: UserNotification[] }>(
      'GET',
      `/notifications/my${unreadOnly ? '?unreadOnly=true' : ''}`
    ),

  markNotificationRead: (id: string) =>
    apiRequest<{ ok: true; unreadCount: number }>(
      'POST',
      `/notifications/my/${encodeURIComponent(id)}/read`,
      {}
    ),

  markAllNotificationsRead: () =>
    apiRequest<{ ok: true; unreadCount: number; message: string }>(
      'POST',
      '/notifications/my/read-all',
      {}
    ),

  registerPushToken: (payload: { token: string; platform?: string; deviceName?: string }) =>
    apiRequest<{ ok: true; message: string }>('POST', '/notifications/push-token', payload),

  unregisterPushToken: (token?: string) =>
    apiRequest<{ ok: true }>(
      'DELETE',
      `/notifications/push-token${token ? `?token=${encodeURIComponent(token)}` : ''}`
    ),

  getSentAnnouncements: (limit = 50) =>
    apiRequest<{ ok: true; announcements: SentAnnouncement[] }>(
      'GET',
      `/notifications/sent?limit=${limit}`
    ),

  sendAnnouncement: (payload: {
    title: string;
    body: string;
    category?: AnnouncementCategory;
    targetType: NotificationTargetType;
    targetValue?: string;
    targetEmployeeCodes?: string[];
    isPinned?: boolean;
    sendPush?: boolean;
  }) =>
    apiRequest<{
      ok: true;
      announcementId: string;
      recipientCount: number;
      pushTokenCount: number;
      message: string;
    }>('POST', '/notifications/send', payload),

  deleteAnnouncement: (id: string) =>
    apiRequest<{ ok: true; message: string }>(
      'DELETE',
      `/notifications/${encodeURIComponent(id)}`
    ),

  // Production Catalog & Orders & Logs
  getProductionOperations: (params: { category?: ProductionCategory; q?: string; includeInactive?: boolean } = {}) => {
    const qs = new URLSearchParams();
    if (params.category) qs.set('category', params.category);
    if (params.q?.trim()) qs.set('q', params.q.trim());
    if (params.includeInactive) qs.set('includeInactive', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ ok: true; operations: ProductionOperation[] }>('GET', `/production/operations${suffix}`);
  },

  createProductionOperation: (payload: {
    stt: number;
    code: string;
    name: string;
    category: ProductionCategory;
    unitPrice: number;
    note?: string;
    isActive?: boolean;
  }) =>
    apiRequest<{ ok: true; operation: ProductionOperation; message: string }>(
      'POST',
      '/production/operations',
      payload
    ),

  updateProductionOperation: (
    id: string,
    payload: {
      stt: number;
      code: string;
      name: string;
      category: ProductionCategory;
      unitPrice: number;
      note?: string;
      isActive?: boolean;
    }
  ) =>
    apiRequest<{ ok: true; operation: ProductionOperation; message: string }>(
      'PUT',
      `/production/operations/${encodeURIComponent(id)}`,
      payload
    ),

  deleteProductionOperation: (id: string) =>
    apiRequest<{ ok: true; message: string }>(
      'DELETE',
      `/production/operations/${encodeURIComponent(id)}`
    ),

  exportProductionOperationsXlsx: (params: { template?: boolean; category?: ProductionCategory } = {}) => {
    const qs = new URLSearchParams();
    if (params.template) qs.set('template', 'true');
    if (params.category) qs.set('category', params.category);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiDownloadBytes(`/production/operations/export.xlsx${suffix}`, {
      fallbackFilename: params.template ? 'mau-cong-doan-may-wash.xlsx' : 'danh-muc-cong-doan.xlsx',
    });
  },

  importProductionOperationsExcel: (
    formData: FormData,
    opts: { dryRun?: boolean; defaultCategory?: ProductionCategory } = {}
  ) => {
    const qs = new URLSearchParams({
      dryRun: opts.dryRun ? 'true' : 'false',
      defaultCategory: opts.defaultCategory ?? 'may',
    });
    return apiUploadMultipart<{
      ok: true;
      dryRun: boolean;
      totalRows: number;
      validCount: number;
      errorCount: number;
      errors: { row: number; message: string }[];
      message: string;
    }>(`/production/operations/import?${qs.toString()}`, formData);
  },

  getProductionOrders: (
    params: {
      orderType?: ProductionCategory;
      status?: ProductionOrderStatus;
      source?: 'external' | 'manual' | 'all';
      refresh?: boolean;
      q?: string;
      searchMode?: 'all' | 'ps';
      page?: number;
      pageSize?: number;
      includeExternal?: boolean;
    } = {}
  ) => {
    const qs = new URLSearchParams();
    if (params.orderType) qs.set('orderType', params.orderType);
    if (params.status) qs.set('status', params.status);
    if (params.source) qs.set('source', params.source);
    if (params.refresh) qs.set('refresh', 'true');
    if (params.q?.trim()) qs.set('q', params.q.trim());
    if (params.searchMode) qs.set('searchMode', params.searchMode);
    if (params.page !== undefined) qs.set('page', String(params.page));
    if (params.pageSize !== undefined) qs.set('pageSize', String(params.pageSize));
    if (params.includeExternal !== undefined) {
      qs.set('includeExternal', params.includeExternal ? 'true' : 'false');
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{
      ok: true;
      sync?: ExternalOrderSyncStatus;
      pagination?: OrdersPaginationMeta;
      orders: ProductionOrder[];
    }>('GET', `/production/orders${suffix}`);
  },

  createProductionOrder: (payload: {
    orderCode: string;
    orderType: ProductionCategory;
    styleCode?: string;
    customerName?: string;
    colorSpec?: string;
    department?: string;
    targetQty: number;
    startDate?: string;
    dueDate?: string;
    status?: ProductionOrderStatus;
    note?: string;
    operations: {
      operationId?: string;
      stt?: number;
      operationCode: string;
      operationName: string;
      unitPrice: number;
      targetQty?: number;
      note?: string;
    }[];
  }) =>
    apiRequest<{ ok: true; order: ProductionOrder; message: string }>(
      'POST',
      '/production/orders',
      payload
    ),

  updateProductionOrder: (
    id: string,
    payload: {
      orderCode: string;
      orderType: ProductionCategory;
      styleCode?: string;
      customerName?: string;
      colorSpec?: string;
      department?: string;
      targetQty: number;
      startDate?: string;
      dueDate?: string;
      status?: ProductionOrderStatus;
      note?: string;
      operations: {
        operationId?: string;
        stt?: number;
        operationCode: string;
        operationName: string;
        unitPrice: number;
        targetQty?: number;
        note?: string;
      }[];
    }
  ) =>
    apiRequest<{ ok: true; order: ProductionOrder; message: string }>(
      'PUT',
      `/production/orders/${encodeURIComponent(id)}`,
      payload
    ),

  deleteProductionOrder: (id: string) =>
    apiRequest<{ ok: true; message: string }>('DELETE', `/production/orders/${encodeURIComponent(id)}`),

  getProductionLogs: (
    params: {
      scope?: 'mine' | 'all';
      orderId?: string;
      orderType?: ProductionCategory;
      status?: 'pending' | 'approved' | 'rejected';
      limit?: number;
    } = {}
  ) => {
    const qs = new URLSearchParams();
    if (params.scope) qs.set('scope', params.scope);
    if (params.orderId) qs.set('orderId', params.orderId);
    if (params.orderType) qs.set('orderType', params.orderType);
    if (params.status) qs.set('status', params.status);
    if (params.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ ok: true; logs: ProductionLog[] }>('GET', `/production/logs${suffix}`);
  },

  /** Chọn đơn → Bộ phận (May/Wash) → Nhóm công đoạn → Công đoạn rồi nhập số lượng */
  createProductionLogByOperation: (payload: {
    orderId: string;
    operationType?: ProductionCategory;
    workMode?: ProductionWorkMode;
    groupCode: string;
    operationCode: string;
    workDate?: string;
    quantity: number;
    note?: string;
  }) =>
    apiRequest<{ ok: true; log: ProductionLog; message: string }>('POST', '/production/logs/by-operation', payload),

  createProductionLog: (payload: {
    orderId: string;
    orderOpId: string;
    workDate?: string;
    quantity: number;
    note?: string;
  }) =>
    apiRequest<{ ok: true; log: ProductionLog; message: string }>('POST', '/production/logs', payload),

  deleteProductionLog: (id: string) =>
    apiRequest<{ ok: true; message: string }>('DELETE', `/production/logs/${encodeURIComponent(id)}`),

  getProductionSummary: (
    params: {
      scope?: 'mine' | 'all';
      status?: ProductionSummaryStatus;
      from?: string;
      to?: string;
    } = {}
  ) => {
    const qs = new URLSearchParams();
    if (params.scope) qs.set('scope', params.scope);
    if (params.status) qs.set('status', params.status);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<ProductionSummaryResponse>('GET', `/production/summary${suffix}`);
  },

  reviewProductionLog: (
    id: string,
    payload: { action: 'approve' | 'reject'; adjustedQuantity?: number; reviewNote?: string }
  ) =>
    apiRequest<{ ok: true; log: ProductionLog; message: string }>(
      'POST',
      `/production/logs/${encodeURIComponent(id)}/review`,
      payload
    ),

  batchApproveProductionLogs: (logIds: string[], reviewNote = '') =>
    apiRequest<{ ok: true; approvedCount: number; logs: ProductionLog[]; message: string }>(
      'POST',
      '/production/logs/batch-approve',
      { logIds, reviewNote }
    ),

  // Payroll
  getPayrollList: (params: { month?: string; status?: 'draft' | 'published'; q?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.month) qs.set('month', params.month);
    if (params.status) qs.set('status', params.status);
    if (params.q?.trim()) qs.set('q', params.q.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{
      ok: true;
      month: string;
      totalCount: number;
      totalNetSalary: number;
      totalProductionAmount: number;
      payslips: Payslip[];
    }>('GET', `/payroll${suffix}`);
  },

  calculatePayroll: (payload: {
    month: string;
    department?: string;
    defaultOtHourlyRate?: number;
    overwriteDrafts?: boolean;
  }) =>
    apiRequest<{
      ok: true;
      month: string;
      createdOrUpdated: number;
      skippedPublished: number;
      payslips: Payslip[];
      message: string;
    }>('POST', '/payroll/calculate', payload),

  updatePayslip: (
    id: string,
    payload: {
      baseSalary?: number;
      allowance?: number;
      otAmount?: number;
      bonus?: number;
      deduction?: number;
      note?: string;
    }
  ) =>
    apiRequest<{ ok: true; payslip: Payslip; message: string }>(
      'PUT',
      `/payroll/${encodeURIComponent(id)}`,
      payload
    ),

  publishPayroll: (payload: { month: string; payslipIds?: string[]; sendNotification?: boolean }) =>
    apiRequest<{ ok: true; month: string; publishedCount: number; message: string }>(
      'POST',
      '/payroll/publish',
      payload
    ),

  exportPayrollXlsx: (month: string) =>
    apiDownloadBytes(`/payroll/export.xlsx?month=${encodeURIComponent(month)}`, {
      fallbackFilename: `phieu-luong-${month}.xlsx`,
    }),

  getMyPayslips: () => apiRequest<{ ok: true; payslips: Payslip[] }>('GET', '/payroll/my'),

  unlockMyPayslip: (id: string, pin: string) =>
    apiRequest<{ ok: true; payslip: Payslip }>(
      'POST',
      `/payroll/my/${encodeURIComponent(id)}/unlock`,
      { pin }
    ),

  confirmMyPayslip: (id: string, payload: { confirmed?: boolean; feedback?: string }) =>
    apiRequest<{ ok: true; payslip: Payslip; message: string }>(
      'POST',
      `/payroll/my/${encodeURIComponent(id)}/confirm`,
      payload
    ),
};

export function flattenAssignments(dtos: ApiAssignmentDto[]): EmployeeAssignment[] {
  return dtos.map((a) => ({
    id: a.id,
    employeeCode: a.employeeCode,
    positionId: a.positionId,
    titleId: a.titleId,
    isPrimary: a.isPrimary,
    assignedAt: a.assignedAt,
  }));
}


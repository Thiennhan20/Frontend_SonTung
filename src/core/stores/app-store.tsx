import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { AppState, Platform } from 'react-native';

import { ApiError, registerApiAuthHooks } from '@/core/api/client';
import { SHOW_MEAL_QR_UI } from '@/core/config/features';
import {
  getCustomApiBaseUrl,
  resolveApiBaseUrl,
  setCustomApiBaseUrl,
} from '@/core/api/config';
import {
  type ApiAssignmentDto,
  type ApiEmployeeLite,
  BootstrapResponse,
  type FactoryInput,
  flattenAssignments,
  mapApiAssignment,
  mapApiEmployee,
  mapApiPreset,
  portalApi,
} from '@/core/api/endpoints';
import { clearAuthToken, getAuthToken, setAuthToken } from '@/core/api/token-storage';
import { formatIsoDate } from '@/core/data/seed';
import {
  registerForPushTokenSafe,
  subscribeToIncomingNotifications,
} from '@/core/notifications/push';
import { storage } from '@/core/storage';
import { ToastTone, useToastActions } from '@/core/stores/toast-context';
import {
  CounterNumber,
  CutGroup,
  Employee,
  EmployeeStatus,
  EnrichedAssignment,
  Factory,
  JobTitle,
  MealCategory,
  MealShiftId,
  PermissionKey,
  PortalState,
  ThemePreference,
  TransferType,
  UserRole,
  WorkPosition,
} from '@/core/types';

const THEME_STORAGE_KEY = 'sontung_theme_pref_v1';
/** Chu kỳ tự kiểm tra thông báo chưa đọc khi app đang mở. */
const NOTIFICATION_POLL_MS = 60_000;

export type { ToastMessage, ToastTone } from '@/core/stores/toast-context';
export type MealSubTab = 'order' | 'qr' | 'scanner' | 'report';

export interface ScanFeedbackResult {
  status: 'valid' | 'duplicate' | 'not_found' | 'wrong_counter';
  employee?: {
    code: string;
    name: string;
    cardUid?: string;
    department: string;
  };
  dishName?: string;
  category?: MealCategory;
  counter?: CounterNumber;
  shiftId: MealShiftId;
  timeText: string;
  firstScanAt?: string | null;
  message: string;
  nonce?: number;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  code?: string;
  details?: unknown;
}

function createEmptyState(themePreference: ThemePreference = 'system'): PortalState {
  return {
    session: null,
    currentEmployee: null,
    myAssignments: [],
    myPermissions: [],
    permissionsRevoked: false,
    myEffectiveRole: 'worker',
    myRoleLabel: 'Công nhân / Nhân viên',
    mustChangePassword: false,
    testModeAvailable: false,
    otApprovalMode: 'flexible',
    serverToday: formatIsoDate(new Date()),
    themePreference,
    bypassTimeLock: false,
    employees: [],
    positions: [],
    factories: [],
    departments: [],
    jobTitles: [],
    assignments: [],
    menus: [],
    mealSelections: [],
    shiftPlans: [],
    departmentStats: [],
    scanLogs: [],
    otOrders: [],
    otPresets: [],
    unreadNotificationCount: 0,
    myPayslipsCount: 0,
  };
}

function computeDepartments(positions: WorkPosition[]): string[] {
  return Array.from(new Set(positions.map((p) => p.department).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b, 'vi')
  );
}

function patchEmployeeAndAssignmentsInState(
  prev: PortalState,
  empDto: ApiEmployeeLite,
  asgDtos?: ApiAssignmentDto[],
  extra?: { permissionsRevoked?: boolean; permissions?: PermissionKey[] }
): PortalState {
  const emp = mapApiEmployee(empDto);
  const exists = prev.employees.some((e) => e.code === emp.code);
  const employees = exists
    ? prev.employees.map((e) => (e.code === emp.code ? emp : e))
    : [...prev.employees, emp].sort((a, b) => a.code.localeCompare(b.code));

  const flatNext = asgDtos ? flattenAssignments(asgDtos) : null;
  const assignments = flatNext
    ? [...prev.assignments.filter((a) => a.employeeCode !== emp.code), ...flatNext]
    : prev.assignments;

  const isCurrent = prev.currentEmployee?.code === emp.code;
  const posMap = new Map(prev.positions.map((p) => [p.id, p]));
  const titleMap = new Map(prev.jobTitles.map((t) => [t.id, t]));
  const myAssignments =
    isCurrent && asgDtos
      ? asgDtos.map((a) => mapApiAssignment(a, posMap, titleMap))
      : prev.myAssignments;

  return {
    ...prev,
    employees,
    assignments,
    ...(isCurrent
      ? {
          currentEmployee: emp,
          myAssignments,
          ...(extra?.permissionsRevoked !== undefined
            ? { permissionsRevoked: extra.permissionsRevoked }
            : {}),
          ...(extra?.permissions ? { myPermissions: extra.permissions } : {}),
        }
      : {}),
  };
}

function mapBootstrapToState(
  boot: BootstrapResponse,
  prev: PortalState,
  sessionMeta?: { authCode?: string; gesAccount?: string; rememberMe?: boolean; loggedInAt?: string }
): PortalState {
  const posMap = new Map(boot.positions.map((p) => [p.id, p]));
  const titleMap = new Map(boot.jobTitles.map((t) => [t.id, t]));
  const currentEmp = mapApiEmployee(boot.employee);
  const myAssignments = boot.myAssignments.map((a) => mapApiAssignment(a, posMap, titleMap));
  const flatAssignments = flattenAssignments(boot.assignments);
  const employees = boot.employees.map(mapApiEmployee);
  const otPresets = boot.otPresets?.map(mapApiPreset) ?? [];
  // Giữ nguyên theme người dùng đang dùng trên thiết bị để không bị nhảy Sáng/Tối khi đăng nhập/đồng bộ
  const themePref = prev.themePreference;
  storage.set(THEME_STORAGE_KEY, themePref);
  const departments =
    boot.departments?.length ? boot.departments : computeDepartments(boot.positions);

  return {
    session: {
      employeeCode: boot.session.employeeCode,
      authCode: sessionMeta?.authCode ?? prev.session?.authCode ?? '',
      gesAccount: sessionMeta?.gesAccount ?? prev.session?.gesAccount ?? '',
      rememberMe: sessionMeta?.rememberMe ?? prev.session?.rememberMe ?? true,
      loggedInAt: sessionMeta?.loggedInAt ?? prev.session?.loggedInAt ?? boot.serverTime,
      activePositionId: boot.session.activePositionId,
    },
    currentEmployee: currentEmp,
    myAssignments,
    myPermissions: boot.permissions,
    permissionsRevoked: Boolean(boot.permissionsRevoked ?? currentEmp.permissionsRevoked),
    myEffectiveRole: boot.effectiveRole,
    myRoleLabel: boot.roleLabel,
    mustChangePassword: false,
    testModeAvailable: boot.settings?.testModeAvailable ?? false,
    otApprovalMode: boot.settings?.otApprovalMode ?? 'flexible',
    serverToday: boot.today,
    themePreference: themePref,
    bypassTimeLock: boot.settings?.bypassTimeLock ?? false,
    employees,
    positions: boot.positions,
    factories: boot.factories ?? [],
    departments,
    jobTitles: boot.jobTitles,
    assignments: flatAssignments,
    menus: boot.menus,
    mealSelections: boot.mealSelections,
    shiftPlans: boot.shiftPlans,
    departmentStats: boot.departmentStats,
    scanLogs: boot.scanLogs,
    otOrders: boot.otOrders,
    otPresets,
    // Trạng thái unreadNotificationCount được tách sang UnreadCountContext để polling 60s không gây re-render toàn app
    unreadNotificationCount: 0,
    myPayslipsCount: Number(boot.myPayslipsCount ?? prev.myPayslipsCount ?? 0),
  };
}

async function performLoginHydration(
  res: Awaited<ReturnType<typeof portalApi.login>>,
  extra?: { authCode?: string; gesAccount?: string; rememberMe?: boolean; currentTheme?: ThemePreference }
): Promise<{
  apply: (prev: PortalState) => PortalState;
  unreadCount: number;
  resetMealTab: boolean;
  toastTitle: string;
  toastTone: ToastTone;
  toastSub?: string;
}> {
  await setAuthToken(res.token);
  const emp = mapApiEmployee(res.employee);
  const myAssigns = res.assignments.map((a) => mapApiAssignment(a));
  const primaryPos =
    myAssigns.find((a) => a.assignment.isPrimary)?.position ?? myAssigns[0]?.position;

  if (res.mustChangePassword) {
    return {
      apply: (prev) => ({
        ...createEmptyState(prev.themePreference),
        session: {
          employeeCode: emp.code,
          authCode: extra?.authCode ?? res.session.authCode ?? '',
          gesAccount: extra?.gesAccount ?? res.session.gesAccount ?? '',
          rememberMe: extra?.rememberMe ?? res.session.rememberMe ?? true,
          loggedInAt: res.session.loggedInAt,
          activePositionId: res.session.activePositionId,
        },
        currentEmployee: emp,
        myAssignments: myAssigns,
        myPermissions: res.permissions,
        permissionsRevoked: Boolean(res.permissionsRevoked ?? emp.permissionsRevoked),
        myEffectiveRole: res.effectiveRole,
        myRoleLabel: res.roleLabel,
        mustChangePassword: true,
        bypassTimeLock: res.session.bypassTimeLock,
      }),
      unreadCount: 0,
      resetMealTab: false,
      toastTitle: 'Vui lòng đổi mật khẩu lần đầu',
      toastTone: 'warning',
      toastSub: `${emp.name} (${emp.code})`,
    };
  }

  const boot = res.bootstrap ?? (await portalApi.bootstrap({ includeMeals: SHOW_MEAL_QR_UI }));
  if (extra?.currentTheme && extra.currentTheme !== boot.settings?.themePreference) {
    portalApi.setTheme(extra.currentTheme).catch(() => {});
  }
  const loginMeta = {
    authCode: extra?.authCode ?? res.session.authCode,
    gesAccount: extra?.gesAccount ?? res.session.gesAccount,
    rememberMe: extra?.rememberMe ?? res.session.rememberMe,
    loggedInAt: res.session.loggedInAt,
  };
  return {
    apply: (prev) => mapBootstrapToState(boot, prev, loginMeta),
    unreadCount: Math.max(0, Number(boot.unreadNotificationCount ?? 0)),
    resetMealTab: true,
    toastTitle: `Chào ${emp.name} (${emp.code})`,
    toastTone: 'success',
    toastSub: primaryPos ? `Vị trí chính: ${primaryPos.name}` : emp.title,
  };
}

function errMsg(err: unknown, fallback = 'Có lỗi xảy ra. Vui lòng thử lại.'): ActionResult {
  if (err instanceof ApiError) {
    return { ok: false, message: err.message, code: err.code, details: err.details };
  }
  if (err instanceof Error && err.message) {
    return { ok: false, message: err.message };
  }
  return { ok: false, message: fallback };
}

interface AppStoreContextValue {
  state: PortalState;
  isBootstrapping: boolean;
  isSyncing: boolean;
  apiBaseUrl: string;
  customApiUrl: string;
  currentEmployee: Employee | null;
  currentAssignments: EnrichedAssignment[];
  currentPrimaryAssignment: EnrichedAssignment | null;
  activeAssignment: EnrichedAssignment | null;
  currentPermissions: PermissionKey[];
  effectiveRole: UserRole;
  isAdmin: boolean;
  hasPermission: (key: PermissionKey) => boolean;
  splashKey: number;
  activeMealTab: MealSubTab;
  lastScanResult: ScanFeedbackResult | null;
  otComposerOpen: boolean;
  setActiveMealTab: (tab: MealSubTab) => void;
  setOtComposerOpen: (open: boolean) => void;
  dismissToast: () => void;
  showToast: (title: string, tone?: ToastTone, subtitle?: string) => void;
  replaySplash: () => void;
  updateApiBaseUrl: (url: string) => void;
  checkServerHealth: (urlOverride?: string) => Promise<ActionResult>;
  refreshBootstrap: (silent?: boolean) => Promise<boolean>;
  setThemePreference: (pref: ThemePreference) => void;
  toggleThemeQuick: (currentResolvedDark: boolean) => void;
  switchActivePosition: (positionId: string) => Promise<ActionResult>;
  login: (params: {
    identifier: string;
    password: string;
    authCode?: string;
    authPassword?: string;
    gesAccount?: string;
    rememberMe?: boolean;
  }) => Promise<{ ok: boolean; error?: string; code?: string; mustChangePassword?: boolean }>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<ActionResult>;
  changePin: (currentPin: string, newPin: string) => Promise<ActionResult>;
  selectMeal: (
    dateIso: string,
    shiftId: MealShiftId,
    category: MealCategory
  ) => Promise<ActionResult>;
  updateShiftPlanCount: (
    dateIso: string,
    shiftId: MealShiftId,
    count: number
  ) => Promise<ActionResult>;
  scanMealQr: (
    rawInput: string,
    shiftId: MealShiftId,
    source: 'QR' | 'RFID',
    counter?: CounterNumber
  ) => Promise<ScanFeedbackResult>;
  createOtOrder: (input: {
    date: string;
    otShift: string;
    otTimeText: string;
    remark: string;
    group: CutGroup;
    workerCodes: string[];
  }) => Promise<ActionResult>;
  updateOtOrder: (
    orderId: string,
    input: {
      date: string;
      otShift: string;
      otTimeText: string;
      remark: string;
      group: CutGroup;
      workerCodes: string[];
    }
  ) => Promise<ActionResult>;
  deleteOtOrder: (orderId: string) => Promise<ActionResult>;
  confirmOtWorker: (orderId: string, workerCode: string, pin: string) => Promise<ActionResult>;
  approveOtLevel: (orderId: string, level: 1 | 2 | 3) => Promise<ActionResult>;
  // Admin HR Actions
  createEmployee: (input: {
    code: string;
    name: string;
    gender?: string;
    status?: EmployeeStatus;
    phone?: string;
    email?: string;
    dateOfBirth?: string;
    joinDate?: string;
    cardUid: string;
    pin: string;
    defaultShift: MealShiftId;
    baseSalary?: number;
    allowance?: number;
    otHourlyRate?: number;
    initialAssignments: { positionId: string; titleId: string }[];
  }) => Promise<ActionResult>;
  updateEmployee: (
    employeeCode: string,
    input: {
      name: string;
      gender?: string;
      status?: EmployeeStatus;
      phone?: string;
      email?: string;
      dateOfBirth?: string;
      joinDate?: string;
      cardUid: string;
      pin: string;
      defaultShift: MealShiftId;
      baseSalary?: number;
      allowance?: number;
      otHourlyRate?: number;
    }
  ) => Promise<ActionResult>;
  resetEmployeePassword: (employeeCode: string) => Promise<ActionResult>;
  deleteEmployee: (employeeCode: string) => Promise<ActionResult>;
  revokeEmployeePermissions: (employeeCode: string) => Promise<ActionResult>;
  restoreEmployeePermissions: (employeeCode: string) => Promise<ActionResult>;
  setEmployeePermissions: (
    employeeCode: string,
    grants: PermissionKey[],
    revokes: PermissionKey[],
    permissionsRevoked?: boolean
  ) => Promise<ActionResult>;
  transferEmployees: (payload: {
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
  }) => Promise<ActionResult>;
  setUnreadNotificationCount: (count: number) => void;
  addEmployeeAssignment: (
    employeeCode: string,
    positionId: string,
    titleId: string,
    makePrimary?: boolean
  ) => Promise<ActionResult>;
  setPrimaryAssignment: (employeeCode: string, assignmentId: string) => Promise<ActionResult>;
  removeEmployeeAssignment: (assignmentId: string) => Promise<ActionResult>;
  createPosition: (input: {
    code: string;
    name: string;
    department: string;
    location: string;
    description: string;
    factoryId?: string | null;
  }) => Promise<ActionResult>;
  updatePosition: (
    positionId: string,
    input: {
      code: string;
      name: string;
      department: string;
      location: string;
      description: string;
      factoryId?: string | null;
    }
  ) => Promise<ActionResult>;
  deletePosition: (positionId: string) => Promise<ActionResult>;
  createFactory: (input: FactoryInput) => Promise<ActionResult>;
  updateFactory: (factoryId: string, input: FactoryInput) => Promise<ActionResult>;
  deleteFactory: (factoryId: string) => Promise<ActionResult>;
  assignEmployeesToPosition: (
    positionId: string,
    selectedCodes: string[],
    titleIdForNew: string
  ) => Promise<ActionResult>;
  createJobTitle: (input: {
    code: string;
    name: string;
    baseRole: UserRole;
    permissions: PermissionKey[];
    description: string;
  }) => Promise<ActionResult>;
  deleteJobTitle: (titleId: string) => Promise<ActionResult>;
  toggleTitlePermission: (titleId: string, permission: PermissionKey) => Promise<ActionResult>;
}

const AppStoreContext = createContext<AppStoreContextValue | null>(null);
const UnreadCountContext = createContext<{
  unreadNotificationCount: number;
  setUnreadNotificationCount: (count: number) => void;
} | null>(null);
const SyncStatusContext = createContext<boolean>(false);

export function AppStoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PortalState>(() => {
    const savedTheme = storage.get<ThemePreference>(THEME_STORAGE_KEY, 'system');
    return createEmptyState(savedTheme);
  });
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [customApiUrl, setCustomApiUrl] = useState(() => getCustomApiBaseUrl());
  const [apiBaseUrl, setApiBaseUrl] = useState(() => resolveApiBaseUrl());
  const [splashKey, setSplashKey] = useState(0);
  const [activeMealTab, setActiveMealTab] = useState<MealSubTab>('order');
  const [lastScanResult, setLastScanResult] = useState<ScanFeedbackResult | null>(null);
  const [otComposerOpen, setOtComposerOpen] = useState(false);

  const { showToast, dismissToast } = useToastActions();
  const stateRef = useRef(state);
  const pushTokenRef = useRef<string | null>(null);
  const registeredPushEmpRef = useRef<string | null>(null);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const empCode = state.session?.employeeCode;
    if (!empCode || state.mustChangePassword) return;
    if (registeredPushEmpRef.current === empCode) return;
    registeredPushEmpRef.current = empCode;
    let active = true;
    registerForPushTokenSafe().then((token) => {
      if (!active || !token) return;
      pushTokenRef.current = token;
      portalApi
        .registerPushToken({ token, platform: Platform.OS, deviceName: Platform.OS })
        .catch(() => {});
    });
    return () => {
      active = false;
    };
  }, [state.session?.employeeCode, state.mustChangePassword]);

  // Tự cập nhật số thông báo chưa đọc khi app đang mở: lúc quay lại app,
  // khi có thông báo đẩy về máy, và định kỳ mỗi 60 giây (chỉ khi app ở tiền cảnh).
  useEffect(() => {
    const empCode = state.session?.employeeCode;
    if (!empCode || state.mustChangePassword) return;
    let active = true;
    let inFlight = false;
    const refreshUnread = () => {
      if (!active || inFlight) return;
      inFlight = true;
      portalApi
        .getUnreadNotificationCount()
        .then((res) => {
          if (!active) return;
          const count = Math.max(0, Number(res.unreadCount ?? 0));
          setUnreadCount((prev) => (prev === count ? prev : count));
        })
        .catch(() => {})
        .finally(() => {
          inFlight = false;
        });
    };

    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refreshUnread();
    }, NOTIFICATION_POLL_MS);
    const appStateSub = AppState.addEventListener('change', (next) => {
      if (next === 'active') refreshUnread();
    });
    const unsubscribePush = subscribeToIncomingNotifications(refreshUnread);

    return () => {
      active = false;
      clearInterval(timer);
      appStateSub.remove();
      unsubscribePush();
    };
  }, [state.session?.employeeCode, state.mustChangePassword]);

  const refreshBootstrap = useCallback(
    async (silent = false): Promise<boolean> => {
      if (!silent) setIsSyncing(true);
      try {
        const boot = await portalApi.bootstrap({ includeMeals: SHOW_MEAL_QR_UI });
        setUnreadCount(Math.max(0, Number(boot.unreadNotificationCount ?? 0)));
        setState((prev) => mapBootstrapToState(boot, prev));
        return true;
      } catch (err) {
        if (err instanceof ApiError && err.code === 'PASSWORD_CHANGE_REQUIRED') {
          try {
            const me = await portalApi.me();
            const currentEmp = mapApiEmployee(me.employee);
            const myAssigns = me.assignments.map((a) => mapApiAssignment(a));
            setState((prev) => ({
              ...prev,
              session: prev.session ?? {
                employeeCode: currentEmp.code,
                authCode: '',
                gesAccount: '',
                rememberMe: true,
                loggedInAt: new Date().toISOString(),
                activePositionId: me.activePositionId,
              },
              currentEmployee: currentEmp,
              myAssignments: myAssigns,
              myPermissions: me.permissions,
              myEffectiveRole: me.effectiveRole,
              myRoleLabel: me.roleLabel,
              mustChangePassword: true,
              bypassTimeLock: me.settings.bypassTimeLock,
            }));
          } catch {
            // Fall through to unauthorized handler if token expired.
          }
          return false;
        }
        if (!silent) {
          const r = errMsg(err, 'Không tải được dữ liệu từ máy chủ.');
          showToast('Lỗi đồng bộ dữ liệu', 'error', r.message);
        }
        return false;
      } finally {
        if (!silent) setIsSyncing(false);
      }
    },
    [showToast]
  );

  // Register global 401 / 403 PASSWORD_CHANGE_REQUIRED handlers
  useEffect(() => {
    registerApiAuthHooks({
      onUnauthorized: () => {
        setState((prev) => ({
          ...createEmptyState(prev.themePreference),
          testModeAvailable: prev.testModeAvailable,
        }));
        setUnreadCount(0);
        setLastScanResult(null);
      },
      onPasswordChangeRequired: () => {
        setState((prev) => ({ ...prev, mustChangePassword: true }));
      },
    });
  }, []);

  // Hydrate existing session on app startup
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = await getAuthToken();
        if (!token) {
          try {
            const health = await portalApi.health();
            if (active) {
              setState((prev) => ({
                ...prev,
                testModeAvailable: health.testMode,
                otApprovalMode: health.otApprovalMode,
                serverToday: health.vnDate,
              }));
            }
          } catch {
            // Offline at login screen — user will see connection details on submit or health test
          }
          return;
        }
        await refreshBootstrap(true);
      } finally {
        if (active) setIsBootstrapping(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshBootstrap]);

  const replaySplash = useCallback(() => {
    setSplashKey((prev) => prev + 1);
  }, []);

  const updateApiBaseUrl = useCallback(
    (url: string) => {
      setCustomApiBaseUrl(url);
      setCustomApiUrl(getCustomApiBaseUrl());
      const resolved = resolveApiBaseUrl();
      setApiBaseUrl(resolved);
      showToast('Đã cập nhật địa chỉ API', 'info', resolved);
    },
    [showToast]
  );

  const checkServerHealth = useCallback(
    async (urlOverride?: string): Promise<ActionResult> => {
      try {
        const h = await portalApi.health(urlOverride);
        setState((prev) => ({
          ...prev,
          testModeAvailable: h.testMode,
          otApprovalMode: h.otApprovalMode,
          serverToday: h.vnDate,
        }));
        return {
          ok: h.status === 'ok',
          message:
            h.status === 'ok'
              ? `Kết nối OK · DB ${h.db} · Ngày VN ${h.vnDate}`
              : `Server degraded (DB: ${h.db})`,
        };
      } catch (err) {
        return errMsg(err, 'Không kết nối được máy chủ API.');
      }
    },
    []
  );

  const currentEmployee = state.currentEmployee;
  const currentAssignments = state.myAssignments;

  const currentPrimaryAssignment = useMemo(
    () => currentAssignments.find((a) => a.assignment.isPrimary) ?? currentAssignments[0] ?? null,
    [currentAssignments]
  );

  const activeAssignment = useMemo(() => {
    if (currentAssignments.length === 0) return null;
    const chosenId = state.session?.activePositionId;
    if (chosenId) {
      const found = currentAssignments.find((a) => a.position.id === chosenId);
      if (found) return found;
    }
    return currentPrimaryAssignment;
  }, [currentAssignments, currentPrimaryAssignment, state.session?.activePositionId]);

  const currentPermissions = state.myPermissions;
  const effectiveRole = state.myEffectiveRole;
  const isAdmin = currentPermissions.includes('admin:hr');

  const hasPermission = useCallback(
    (key: PermissionKey) => currentPermissions.includes(key),
    [currentPermissions]
  );

  const setThemePreference = useCallback((pref: ThemePreference) => {
    storage.set(THEME_STORAGE_KEY, pref);
    setState((prev) => ({ ...prev, themePreference: pref }));
    if (stateRef.current.session && !stateRef.current.mustChangePassword) {
      portalApi.setTheme(pref).catch(() => {});
    }
  }, []);

  const toggleThemeQuick = useCallback(
    (currentResolvedDark: boolean) => {
      const next: ThemePreference = currentResolvedDark ? 'light' : 'dark';
      setThemePreference(next);
    },
    [setThemePreference]
  );

  const switchActivePosition = useCallback(
    async (positionId: string): Promise<ActionResult> => {
      try {
        await portalApi.switchActivePosition(positionId);
        const pos =
          stateRef.current.myAssignments.find((a) => a.position.id === positionId)?.position ??
          stateRef.current.positions.find((p) => p.id === positionId);
        setState((prev) =>
          prev.session
            ? { ...prev, session: { ...prev.session, activePositionId: positionId } }
            : prev
        );
        if (pos) {
          showToast('Đã chuyển ngữ cảnh làm việc', 'info', pos.name);
        }
        return { ok: true, message: 'Đã đổi vị trí làm việc.' };
      } catch (err) {
        const res = errMsg(err, 'Không đổi được vị trí làm việc.');
        showToast('Lỗi chuyển vị trí', 'error', res.message);
        return res;
      }
    },
    [showToast]
  );

  const login = useCallback(
    async ({
      identifier,
      password,
      authCode,
      authPassword,
      gesAccount,
      rememberMe = true,
    }: {
      identifier: string;
      password: string;
      authCode?: string;
      authPassword?: string;
      gesAccount?: string;
      rememberMe?: boolean;
    }) => {
      const normalized = identifier.trim();
      if (!normalized) {
        return { ok: false, error: 'Vui lòng nhập Mã nhân viên.' };
      }
      if (!password.trim()) {
        return { ok: false, error: 'Vui lòng nhập mật khẩu.' };
      }
      try {
        const res = await portalApi.login({
          identifier: normalized,
          password,
          ...(authCode ? { authCode } : {}),
          ...(authPassword ? { authPassword } : {}),
          ...(gesAccount ? { gesAccount } : {}),
          rememberMe,
          includeBootstrap: true,
          includeMeals: SHOW_MEAL_QR_UI,
        });
        const out = await performLoginHydration(res, {
          authCode,
          gesAccount,
          rememberMe,
          currentTheme: stateRef.current.themePreference,
        });
        setUnreadCount(out.unreadCount);
        setState(out.apply);
        if (out.resetMealTab) setActiveMealTab('order');
        showToast(out.toastTitle, out.toastTone, out.toastSub);
        return { ok: true, mustChangePassword: res.mustChangePassword };
      } catch (err) {
        const r = errMsg(err, 'Đăng nhập thất bại.');
        return { ok: false, error: r.message, code: r.code };
      }
    },
    [showToast]
  );

  const logout = useCallback(async () => {
    try {
      if (pushTokenRef.current) {
        await portalApi.unregisterPushToken(pushTokenRef.current).catch(() => {});
      }
      await portalApi.logout();
    } catch {
      // Ignore network/401 errors during logout
    }
    registeredPushEmpRef.current = null;
    pushTokenRef.current = null;
    await clearAuthToken();
    setUnreadCount(0);
    setState((prev) => ({
      ...createEmptyState(prev.themePreference),
      testModeAvailable: prev.testModeAvailable,
      otApprovalMode: prev.otApprovalMode,
    }));
    setLastScanResult(null);
    setActiveMealTab('order');
    showToast('Đã đăng xuất phiên làm việc', 'info');
  }, [showToast]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<ActionResult> => {
      const wasForced = stateRef.current.mustChangePassword;
      try {
        const res = await portalApi.changePassword(currentPassword, newPassword);
        await portalApi.setTheme(stateRef.current.themePreference).catch(() => {});
        setState((prev) => ({ ...prev, mustChangePassword: false }));
        if (wasForced) {
          await refreshBootstrap(true);
        }
        showToast('Đã đổi mật khẩu thành công', 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        return errMsg(err, 'Đổi mật khẩu thất bại.');
      }
    },
    [refreshBootstrap, showToast]
  );

  const changePin = useCallback(
    async (currentPin: string, newPin: string): Promise<ActionResult> => {
      try {
        const res = await portalApi.changePin(currentPin, newPin);
        showToast('Đã đổi mã PIN ký OT', 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        return errMsg(err, 'Đổi mã PIN thất bại.');
      }
    },
    [showToast]
  );

  const selectMeal = useCallback(
    async (dateIso: string, shiftId: MealShiftId, category: MealCategory): Promise<ActionResult> => {
      try {
        const res = await portalApi.selectMeal(dateIso, shiftId, category);
        const sel = res.selection;
        setState((prev) => {
          const filtered = prev.mealSelections.filter(
            (s) => !(s.employeeCode === sel.employeeCode && s.date === sel.date && s.shiftId === sel.shiftId)
          );
          return {
            ...prev,
            mealSelections: [sel, ...filtered],
          };
        });
        showToast(`Đã chọn: ${sel.dishName}`, 'success', `Quầy số ${sel.counter} · ${sel.date}`);
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể đăng ký suất ăn.');
        showToast('Không thể đổi món', 'warning', r.message);
        return r;
      }
    },
    [showToast]
  );

  const updateShiftPlanCount = useCallback(
    async (dateIso: string, shiftId: MealShiftId, count: number): Promise<ActionResult> => {
      const safe = Math.max(0, Math.min(2000, Math.round(count)));
      // Optimistic update for responsive +/- buttons
      setState((prev) => ({
        ...prev,
        shiftPlans: prev.shiftPlans.map((p) => (p.date === dateIso ? { ...p, [shiftId]: safe } : p)),
      }));
      try {
        const res = await portalApi.updateShiftPlan(dateIso, shiftId, safe);
        setState((prev) => ({
          ...prev,
          shiftPlans: prev.shiftPlans.map((p) =>
            p.date === dateIso ? { ...p, ...res.plan } : p
          ),
        }));
        return { ok: true, message: 'Đã lưu số lượng báo cơm.' };
      } catch (err) {
        const r = errMsg(err, 'Không cập nhật được số lượng báo cơm.');
        showToast('Lỗi cập nhật báo cơm', 'error', r.message);
        await refreshBootstrap(true);
        return r;
      }
    },
    [refreshBootstrap, showToast]
  );

  const scanMealQr = useCallback(
    async (
      rawInput: string,
      shiftId: MealShiftId,
      source: 'QR' | 'RFID',
      counter?: CounterNumber
    ): Promise<ScanFeedbackResult> => {
      try {
        const res = await portalApi.scanMeal({ rawInput, shiftId, source, counter });
        const feedback: ScanFeedbackResult = {
          status: res.status,
          employee: res.employee,
          dishName: res.dishName,
          category: res.category,
          counter: res.counter,
          shiftId: res.shiftId,
          timeText: res.timeText,
          firstScanAt: res.firstScanAt,
          message: res.message,
          nonce: Date.now(),
        };
        setLastScanResult(feedback);

        if (res.status === 'valid') {
          showToast(
            `Hợp lệ (1/1) · ${res.employee?.name ?? ''}`,
            'success',
            `${res.dishName ?? ''} (Quầy ${res.counter ?? 1})`
          );
        } else if (res.status === 'duplicate') {
          showToast(`Chặn quét trùng: ${res.employee?.code ?? rawInput}`, 'error', res.message);
        } else if (res.status === 'wrong_counter') {
          showToast(`Sai quầy · ${res.employee?.name ?? ''}`, 'warning', res.message);
        } else {
          showToast('Không nhận diện được thẻ / QR', 'error', res.message);
        }

        // Refresh logs & report counts in background when a scan is recorded
        if (res.status === 'valid' || res.status === 'duplicate') {
          portalApi
            .getScanLogs({ limit: 50 })
            .then((logRes) => {
              setState((prev) => ({ ...prev, scanLogs: logRes.logs }));
            })
            .catch(() => {});
          if (stateRef.current.myPermissions.includes('meal:report')) {
            portalApi
              .getMealReport()
              .then((rep) => {
                setState((prev) => ({
                  ...prev,
                  departmentStats: rep.departmentStats,
                  shiftPlans: rep.shiftPlans,
                }));
              })
              .catch(() => {});
          }
        }

        return feedback;
      } catch (err) {
        const r = errMsg(err, 'Lỗi kết nối quầy quét.');
        showToast('Lỗi quét thẻ', 'error', r.message);
        const failRes: ScanFeedbackResult = {
          status: 'not_found',
          shiftId,
          timeText: new Date().toTimeString().slice(0, 8),
          message: r.message,
          nonce: Date.now(),
        };
        setLastScanResult(failRes);
        return failRes;
      }
    },
    [showToast]
  );

  const createOtOrder = useCallback(
    async (input: {
      date: string;
      otShift: string;
      otTimeText: string;
      remark: string;
      group: CutGroup;
      workerCodes: string[];
    }): Promise<ActionResult> => {
      try {
        const res = await portalApi.createOtOrder(input);
        setState((prev) => ({
          ...prev,
          otOrders: [res.order, ...prev.otOrders.filter((o) => o.id !== res.order.id)],
        }));
        showToast(
          `Đã tạo đơn OT #${res.order.numericId}`,
          'success',
          `${res.order.workers.length} nhân viên · ${res.order.otShift}`
        );
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể tạo đơn tăng ca.');
        showToast('Tạo đơn OT thất bại', 'warning', r.message);
        return r;
      }
    },
    [showToast]
  );

  const updateOtOrder = useCallback(
    async (
      orderId: string,
      input: {
        date: string;
        otShift: string;
        otTimeText: string;
        remark: string;
        group: CutGroup;
        workerCodes: string[];
      }
    ): Promise<ActionResult> => {
      try {
        const res = await portalApi.updateOtOrder(orderId, input);
        setState((prev) => ({
          ...prev,
          otOrders: prev.otOrders.map((o) => (o.id === orderId ? res.order : o)),
        }));
        showToast(`Đã cập nhật đơn OT #${res.order.numericId}`, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể cập nhật đơn tăng ca.');
        showToast('Cập nhật OT thất bại', 'warning', r.message);
        return r;
      }
    },
    [showToast]
  );

  const deleteOtOrder = useCallback(
    async (orderId: string): Promise<ActionResult> => {
      try {
        const res = await portalApi.deleteOtOrder(orderId);
        setState((prev) => ({
          ...prev,
          otOrders: prev.otOrders.filter((o) => o.id !== orderId),
        }));
        showToast(res.message, 'warning');
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể xóa đơn tăng ca.');
        showToast('Xóa đơn OT thất bại', 'error', r.message);
        return r;
      }
    },
    [showToast]
  );

  const confirmOtWorker = useCallback(
    async (orderId: string, workerCode: string, pin: string): Promise<ActionResult> => {
      try {
        const res = await portalApi.confirmOtWorker(orderId, workerCode, pin);
        setState((prev) => ({
          ...prev,
          otOrders: prev.otOrders.map((o) => (o.id === orderId ? res.order : o)),
        }));
        showToast(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        return errMsg(err, 'Ký xác nhận thất bại.');
      }
    },
    [showToast]
  );

  const approveOtLevel = useCallback(
    async (orderId: string, level: 1 | 2 | 3): Promise<ActionResult> => {
      try {
        const res = await portalApi.approveOtLevel(orderId, level);
        setState((prev) => ({
          ...prev,
          otOrders: prev.otOrders.map((o) => (o.id === orderId ? res.order : o)),
        }));
        showToast(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể duyệt cấp này.');
        showToast('Duyệt đơn thất bại', 'warning', r.message);
        return r;
      }
    },
    [showToast]
  );

  // ---------- ADMIN HR ACTIONS ----------

  const createEmployee = useCallback(
    async (input: {
      code: string;
      name: string;
      gender?: string;
      status?: EmployeeStatus;
      phone?: string;
      email?: string;
      dateOfBirth?: string;
      joinDate?: string;
      cardUid: string;
      pin: string;
      defaultShift: MealShiftId;
      baseSalary?: number;
      allowance?: number;
      otHourlyRate?: number;
      initialAssignments: { positionId: string; titleId: string }[];
    }): Promise<ActionResult> => {
      try {
        const res = await portalApi.createEmployee({
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          ...(input.gender?.trim() ? { gender: input.gender.trim() } : {}),
          ...(input.status ? { status: input.status } : {}),
          ...(input.phone?.trim() ? { phone: input.phone.trim() } : {}),
          ...(input.email?.trim() ? { email: input.email.trim() } : {}),
          ...(input.dateOfBirth?.trim() ? { dateOfBirth: input.dateOfBirth.trim() } : {}),
          ...(input.joinDate?.trim() ? { joinDate: input.joinDate.trim() } : {}),
          ...(input.cardUid.trim() ? { cardUid: input.cardUid.trim() } : {}),
          ...(input.pin.trim() ? { pin: input.pin.trim() } : {}),
          defaultShift: input.defaultShift,
          ...(input.baseSalary !== undefined ? { baseSalary: input.baseSalary } : {}),
          ...(input.allowance !== undefined ? { allowance: input.allowance } : {}),
          ...(input.otHourlyRate !== undefined ? { otHourlyRate: input.otHourlyRate } : {}),
          initialAssignments: input.initialAssignments,
        });
        setState((prev) => patchEmployeeAndAssignmentsInState(prev, res.employee, res.assignments));
        showToast(res.message, 'success', 'Mật khẩu mặc định: 123456 (tự đổi trong Cài đặt khi cần)');
        return { ok: true, message: res.message };
      } catch (err) {
        return errMsg(err, 'Không thể thêm nhân sự.');
      }
    },
    [showToast]
  );

  const updateEmployee = useCallback(
    async (
      employeeCode: string,
      input: {
        name: string;
        gender?: string;
        status?: EmployeeStatus;
        phone?: string;
        email?: string;
        dateOfBirth?: string;
        joinDate?: string;
        cardUid: string;
        pin: string;
        defaultShift: MealShiftId;
        baseSalary?: number;
        allowance?: number;
        otHourlyRate?: number;
      }
    ): Promise<ActionResult> => {
      try {
        const res = await portalApi.updateEmployee(employeeCode, {
          name: input.name.trim(),
          gender: input.gender?.trim() ?? '',
          ...(input.status ? { status: input.status } : {}),
          phone: input.phone?.trim() ?? '',
          email: input.email?.trim() ?? '',
          dateOfBirth: input.dateOfBirth?.trim() ?? '',
          joinDate: input.joinDate?.trim() ?? '',
          ...(input.cardUid.trim() ? { cardUid: input.cardUid.trim() } : {}),
          ...(input.pin.trim() ? { pin: input.pin.trim() } : {}),
          defaultShift: input.defaultShift,
          ...(input.baseSalary !== undefined ? { baseSalary: input.baseSalary } : {}),
          ...(input.allowance !== undefined ? { allowance: input.allowance } : {}),
          ...(input.otHourlyRate !== undefined ? { otHourlyRate: input.otHourlyRate } : {}),
        });
        setState((prev) => patchEmployeeAndAssignmentsInState(prev, res.employee, res.assignments));
        showToast(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        return errMsg(err, 'Không thể cập nhật nhân sự.');
      }
    },
    [showToast]
  );

  const resetEmployeePassword = useCallback(
    async (employeeCode: string): Promise<ActionResult> => {
      try {
        const res = await portalApi.resetEmployeePassword(employeeCode);
        showToast(`Đã đặt lại mật khẩu ${employeeCode}`, 'info', res.message);
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không đặt lại được mật khẩu.');
        showToast('Đặt lại mật khẩu thất bại', 'error', r.message);
        return r;
      }
    },
    [showToast]
  );

  const deleteEmployee = useCallback(
    async (employeeCode: string): Promise<ActionResult> => {
      try {
        const res = await portalApi.deleteEmployee(employeeCode);
        setState((prev) => ({
          ...prev,
          employees: prev.employees.filter((e) => e.code !== employeeCode),
          assignments: prev.assignments.filter((a) => a.employeeCode !== employeeCode),
        }));
        showToast(res.message, 'warning');
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể xóa nhân sự.');
        showToast('Xóa nhân sự thất bại', 'error', r.message);
        return r;
      }
    },
    [showToast]
  );

  const revokeEmployeePermissions = useCallback(
    async (employeeCode: string): Promise<ActionResult> => {
      try {
        const res = await portalApi.revokeEmployeePermissions(employeeCode);
        setState((prev) =>
          patchEmployeeAndAssignmentsInState(prev, res.employee, undefined, {
            permissionsRevoked: res.permissionsRevoked,
            permissions: res.permissions,
          })
        );
        showToast(res.message, 'warning');
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể thu hồi quyền user.');
        showToast('Thu hồi quyền thất bại', 'error', r.message);
        return r;
      }
    },
    [showToast]
  );

  const restoreEmployeePermissions = useCallback(
    async (employeeCode: string): Promise<ActionResult> => {
      try {
        const res = await portalApi.restoreEmployeePermissions(employeeCode, true);
        setState((prev) =>
          patchEmployeeAndAssignmentsInState(prev, res.employee, undefined, {
            permissionsRevoked: res.permissionsRevoked,
            permissions: res.permissions,
          })
        );
        showToast(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể khôi phục quyền user.');
        showToast('Khôi phục quyền thất bại', 'error', r.message);
        return r;
      }
    },
    [showToast]
  );

  const setEmployeePermissions = useCallback(
    async (
      employeeCode: string,
      grants: PermissionKey[],
      revokes: PermissionKey[],
      permissionsRevoked?: boolean
    ): Promise<ActionResult> => {
      try {
        const res = await portalApi.setEmployeePermissions(employeeCode, {
          grants,
          revokes,
          ...(permissionsRevoked !== undefined ? { permissionsRevoked } : {}),
        });
        setState((prev) =>
          patchEmployeeAndAssignmentsInState(prev, res.employee, undefined, {
            permissionsRevoked: res.permissionsRevoked,
            permissions: res.permissions,
          })
        );
        showToast(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể cập nhật phân quyền user.');
        showToast('Lưu quyền thất bại', 'error', r.message);
        return r;
      }
    },
    [showToast]
  );

  const transferEmployees = useCallback(
    async (payload: {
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
    }): Promise<ActionResult> => {
      try {
        const res = await portalApi.createTransfer(payload);
        await refreshBootstrap(true);
        showToast(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể luân chuyển nhân sự.');
        showToast('Luân chuyển thất bại', 'error', r.message);
        return r;
      }
    },
    [refreshBootstrap, showToast]
  );

  const setUnreadNotificationCount = useCallback((count: number) => {
    setUnreadCount(Math.max(0, count));
  }, []);

  const addEmployeeAssignment = useCallback(
    async (
      employeeCode: string,
      positionId: string,
      titleId: string,
      makePrimary = false
    ): Promise<ActionResult> => {
      try {
        const res = await portalApi.addAssignment({
          employeeCode,
          positionId,
          titleId,
          makePrimary,
        });
        setState((prev) => patchEmployeeAndAssignmentsInState(prev, res.employee, res.assignments));
        showToast(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể gán vị trí.');
        showToast('Gán vị trí thất bại', 'warning', r.message);
        return r;
      }
    },
    [showToast]
  );

  const setPrimaryAssignment = useCallback(
    async (employeeCode: string, assignmentId: string): Promise<ActionResult> => {
      try {
        const res = await portalApi.setPrimaryAssignment(employeeCode, assignmentId);
        setState((prev) => patchEmployeeAndAssignmentsInState(prev, res.employee, res.assignments));
        showToast(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể đặt vị trí chính.');
        showToast('Lỗi đặt vị trí chính', 'error', r.message);
        return r;
      }
    },
    [showToast]
  );

  const removeEmployeeAssignment = useCallback(
    async (assignmentId: string): Promise<ActionResult> => {
      try {
        const res = await portalApi.removeAssignment(assignmentId);
        setState((prev) => patchEmployeeAndAssignmentsInState(prev, res.employee, res.assignments));
        showToast(res.message, 'info');
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể gỡ phân công.');
        showToast('Gỡ phân công thất bại', 'warning', r.message);
        return r;
      }
    },
    [showToast]
  );

  const createPosition = useCallback(
    async (input: {
      code: string;
      name: string;
      department: string;
      location: string;
      description: string;
      factoryId?: string | null;
    }): Promise<ActionResult> => {
      try {
        const res = await portalApi.createPosition(input);
        setState((prev) => {
          const nextPositions = [...prev.positions, res.position].sort(
            (a, b) => a.department.localeCompare(b.department, 'vi') || a.code.localeCompare(b.code)
          );
          return {
            ...prev,
            positions: nextPositions,
            departments: computeDepartments(nextPositions),
          };
        });
        showToast(res.message, 'success', res.position.name);
        return { ok: true, message: res.message };
      } catch (err) {
        return errMsg(err, 'Không thể tạo vị trí.');
      }
    },
    [showToast]
  );

  const updatePosition = useCallback(
    async (
      positionId: string,
      input: {
        code: string;
        name: string;
        department: string;
        location: string;
        description: string;
        factoryId?: string | null;
      }
    ): Promise<ActionResult> => {
      try {
        const res = await portalApi.updatePosition(positionId, input);
        setState((prev) => {
          const nextPositions = prev.positions
            .map((p) => (p.id === positionId ? res.position : p))
            .sort((a, b) => a.department.localeCompare(b.department, 'vi') || a.code.localeCompare(b.code));
          const primaryHolderCodes = new Set(
            prev.assignments.filter((a) => a.positionId === positionId && a.isPrimary).map((a) => a.employeeCode)
          );
          const nextEmployees = prev.employees.map((e) =>
            primaryHolderCodes.has(e.code)
              ? { ...e, department: res.position.department, team: res.position.name }
              : e
          );
          const nextCurrentEmp =
            prev.currentEmployee && primaryHolderCodes.has(prev.currentEmployee.code)
              ? { ...prev.currentEmployee, department: res.position.department, team: res.position.name }
              : prev.currentEmployee;
          const nextMyAssignments = prev.myAssignments.map((a) =>
            a.position.id === positionId ? { ...a, position: res.position } : a
          );
          return {
            ...prev,
            positions: nextPositions,
            departments: computeDepartments(nextPositions),
            employees: nextEmployees,
            currentEmployee: nextCurrentEmp,
            myAssignments: nextMyAssignments,
          };
        });
        showToast(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        return errMsg(err, 'Không thể cập nhật vị trí.');
      }
    },
    [showToast]
  );

  const deletePosition = useCallback(
    async (positionId: string): Promise<ActionResult> => {
      try {
        const res = await portalApi.deletePosition(positionId);
        setState((prev) => {
          const nextPositions = prev.positions.filter((p) => p.id !== positionId);
          return {
            ...prev,
            positions: nextPositions,
            departments: computeDepartments(nextPositions),
          };
        });
        showToast(res.message, 'warning');
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể xóa vị trí.');
        showToast('Xóa vị trí thất bại', 'warning', r.message);
        return r;
      }
    },
    [showToast]
  );

  const createFactory = useCallback(
    async (input: FactoryInput): Promise<ActionResult> => {
      try {
        const res = await portalApi.createFactory(input);
        setState((prev) => ({
          ...prev,
          factories: [...prev.factories, res.factory].sort(
            (a, b) => (a.unitName || '').localeCompare(b.unitName || '', 'vi') || a.code.localeCompare(b.code)
          ),
        }));
        showToast(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        return errMsg(err, 'Không thể thêm nhà máy.');
      }
    },
    [showToast]
  );

  const updateFactory = useCallback(
    async (factoryId: string, input: FactoryInput): Promise<ActionResult> => {
      try {
        const res = await portalApi.updateFactory(factoryId, input);
        const fac = res.factory as Factory;
        setState((prev) => ({
          ...prev,
          factories: prev.factories
            .map((f) => (f.id === factoryId ? fac : f))
            .sort((a, b) => (a.unitName || '').localeCompare(b.unitName || '', 'vi') || a.code.localeCompare(b.code)),
          positions: prev.positions.map((p) =>
            p.factoryId === factoryId ? { ...p, factoryName: fac.name, unitName: fac.unitName } : p
          ),
          myAssignments: prev.myAssignments.map((a) =>
            a.position.factoryId === factoryId
              ? { ...a, position: { ...a.position, factoryName: fac.name, unitName: fac.unitName } }
              : a
          ),
        }));
        showToast(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        return errMsg(err, 'Không thể cập nhật nhà máy.');
      }
    },
    [showToast]
  );

  const deleteFactory = useCallback(
    async (factoryId: string): Promise<ActionResult> => {
      try {
        const res = await portalApi.deleteFactory(factoryId);
        setState((prev) => ({
          ...prev,
          factories: prev.factories.filter((f) => f.id !== factoryId),
        }));
        showToast(res.message, 'warning');
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể xóa nhà máy.');
        showToast('Xóa nhà máy thất bại', 'warning', r.message);
        return r;
      }
    },
    [showToast]
  );

  const assignEmployeesToPosition = useCallback(
    async (
      positionId: string,
      selectedCodes: string[],
      titleIdForNew: string
    ): Promise<ActionResult> => {
      try {
        const res = await portalApi.assignPositionMembers(positionId, {
          selectedCodes,
          titleIdForNew,
        });
        await refreshBootstrap(true);
        showToast('Đã cập nhật nhân sự vị trí', 'success', res.message);
        return { ok: true, message: res.message };
      } catch (err) {
        return errMsg(err, 'Không thể cập nhật danh sách nhân sự.');
      }
    },
    [refreshBootstrap, showToast]
  );

  const createJobTitle = useCallback(
    async (input: {
      code: string;
      name: string;
      baseRole: UserRole;
      permissions: PermissionKey[];
      description: string;
    }): Promise<ActionResult> => {
      try {
        const res = await portalApi.createJobTitle(input);
        const created: JobTitle = {
          id: res.jobTitle.id,
          code: res.jobTitle.code,
          name: res.jobTitle.name,
          baseRole: res.jobTitle.baseRole,
          permissions: res.jobTitle.permissions,
          description: res.jobTitle.description,
          isSystem: res.jobTitle.isSystem,
        };
        setState((prev) => ({
          ...prev,
          jobTitles: [...prev.jobTitles, created].sort((a, b) => a.code.localeCompare(b.code)),
        }));
        showToast(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        return errMsg(err, 'Không thể tạo chức vụ.');
      }
    },
    [showToast]
  );

  const deleteJobTitle = useCallback(
    async (titleId: string): Promise<ActionResult> => {
      try {
        const res = await portalApi.deleteJobTitle(titleId);
        setState((prev) => ({
          ...prev,
          jobTitles: prev.jobTitles.filter((t) => t.id !== titleId),
        }));
        showToast(res.message, 'warning');
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể xóa chức vụ.');
        showToast('Xóa chức vụ thất bại', 'warning', r.message);
        return r;
      }
    },
    [showToast]
  );

  const toggleTitlePermission = useCallback(
    async (titleId: string, permission: PermissionKey): Promise<ActionResult> => {
      try {
        const res = await portalApi.toggleTitlePermission(titleId, permission);
        const updatedTitle: JobTitle = {
          id: res.jobTitle.id,
          code: res.jobTitle.code,
          name: res.jobTitle.name,
          baseRole: res.jobTitle.baseRole,
          permissions: res.jobTitle.permissions,
          description: res.jobTitle.description,
          isSystem: res.jobTitle.isSystem,
        };
        const affectsMe = stateRef.current.myAssignments.some((a) => a.title.id === titleId);
        setState((prev) => ({
          ...prev,
          jobTitles: prev.jobTitles.map((t) => (t.id === titleId ? updatedTitle : t)),
          myAssignments: prev.myAssignments.map((a) =>
            a.title.id === titleId ? { ...a, title: updatedTitle } : a
          ),
        }));
        if (affectsMe) {
          portalApi
            .me()
            .then((me) => {
              setState((prev) => ({
                ...prev,
                myPermissions: me.permissions,
                permissionsRevoked: Boolean(me.permissionsRevoked),
                myEffectiveRole: me.effectiveRole,
                myRoleLabel: me.roleLabel,
              }));
            })
            .catch(() => {});
        }
        showToast(res.message, 'info');
        return { ok: true, message: res.message };
      } catch (err) {
        const r = errMsg(err, 'Không thể đổi quyền.');
        showToast('Không thể thay đổi quyền', 'warning', r.message);
        return r;
      }
    },
    [showToast]
  );

  const unreadCtxValue = useMemo(
    () => ({ unreadNotificationCount: unreadCount, setUnreadNotificationCount }),
    [unreadCount, setUnreadNotificationCount]
  );

  const value = useMemo<AppStoreContextValue>(
    () => ({
      state,
      isBootstrapping,
      isSyncing: false,
      apiBaseUrl,
      customApiUrl,
      currentEmployee,
      currentAssignments,
      currentPrimaryAssignment,
      activeAssignment,
      currentPermissions,
      effectiveRole,
      isAdmin,
      hasPermission,
      splashKey,
      activeMealTab,
      lastScanResult,
      otComposerOpen,
      setActiveMealTab,
      setOtComposerOpen,
      dismissToast,
      showToast,
      replaySplash,
      updateApiBaseUrl,
      checkServerHealth,
      refreshBootstrap,
      setThemePreference,
      toggleThemeQuick,
      switchActivePosition,
      login,
      logout,
      changePassword,
      changePin,
      selectMeal,
      updateShiftPlanCount,
      scanMealQr,
      createOtOrder,
      updateOtOrder,
      deleteOtOrder,
      confirmOtWorker,
      approveOtLevel,
      createEmployee,
      updateEmployee,
      resetEmployeePassword,
      deleteEmployee,
      revokeEmployeePermissions,
      restoreEmployeePermissions,
      setEmployeePermissions,
      transferEmployees,
      setUnreadNotificationCount,
      addEmployeeAssignment,
      setPrimaryAssignment,
      removeEmployeeAssignment,
      createPosition,
      updatePosition,
      deletePosition,
      createFactory,
      updateFactory,
      deleteFactory,
      assignEmployeesToPosition,
      createJobTitle,
      deleteJobTitle,
      toggleTitlePermission,
    }),
    [
      state,
      isBootstrapping,
      apiBaseUrl,
      customApiUrl,
      currentEmployee,
      currentAssignments,
      currentPrimaryAssignment,
      activeAssignment,
      currentPermissions,
      effectiveRole,
      isAdmin,
      hasPermission,
      splashKey,
      activeMealTab,
      lastScanResult,
      otComposerOpen,
      dismissToast,
      showToast,
      replaySplash,
      updateApiBaseUrl,
      checkServerHealth,
      refreshBootstrap,
      setThemePreference,
      toggleThemeQuick,
      switchActivePosition,
      login,
      logout,
      changePassword,
      changePin,
      selectMeal,
      updateShiftPlanCount,
      scanMealQr,
      createOtOrder,
      updateOtOrder,
      deleteOtOrder,
      confirmOtWorker,
      approveOtLevel,
      createEmployee,
      updateEmployee,
      resetEmployeePassword,
      deleteEmployee,
      revokeEmployeePermissions,
      restoreEmployeePermissions,
      setEmployeePermissions,
      transferEmployees,
      setUnreadNotificationCount,
      addEmployeeAssignment,
      setPrimaryAssignment,
      removeEmployeeAssignment,
      createPosition,
      updatePosition,
      deletePosition,
      createFactory,
      updateFactory,
      deleteFactory,
      assignEmployeesToPosition,
      createJobTitle,
      deleteJobTitle,
      toggleTitlePermission,
    ]
  );

  return (
    <SyncStatusContext.Provider value={isSyncing}>
      <UnreadCountContext.Provider value={unreadCtxValue}>
        <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>
      </UnreadCountContext.Provider>
    </SyncStatusContext.Provider>
  );
}

export function useAppStore(): AppStoreContextValue {
  const ctx = useContext(AppStoreContext);
  if (!ctx) {
    throw new Error('useAppStore must be used within AppStoreProvider');
  }
  return ctx;
}

export function useUnreadNotificationCount() {
  const ctx = useContext(UnreadCountContext);
  if (!ctx) {
    throw new Error('useUnreadNotificationCount must be used within AppStoreProvider');
  }
  return ctx;
}

export function useSyncStatus(): boolean {
  return useContext(SyncStatusContext);
}

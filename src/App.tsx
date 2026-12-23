import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  CheckCircle2,
  CloudOff,
  Download,
  FileSpreadsheet,
  Info,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  MonitorPlay,
  Package,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  resolveBankProfile,
  STANDARD_SILK_PRODUCTS,
} from './data/wangHinSaSeed';
import {
  AuthStatus,
  AuthUser,
  BankProfile,
  GoogleSheetsConnection,
  Member,
  RepaymentMethod,
  SericultureDossier,
  ShowcaseConfig,
  SilkBankData,
  SilkProduct,
  SilkTransaction,
  StockAdjustment,
  StorageLot,
  UserRole,
} from './types/silkBank';
import { computeSystemAlerts } from './utils/analytics';
import {
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './services/firebaseAuth';
import {
  createSilkBankSpreadsheet,
  DriveSpreadsheetFile,
  fetchAllDataFromSheets,
  getSpreadsheetMetadata,
  listAppSpreadsheets,
  syncFullStateToSheets,
} from './services/googleSheetsService';
import {
  checkServerGasConfig,
  disconnectGasServer,
  fetchFromGasBackground,
  fetchServerBankProfile,
  fetchServerMemberPhotos,
  getSavedGasUrl,
  saveGasUrl,
  saveServerBankProfile,
  saveServerMemberPhoto,
  syncToGasBackground,
} from './services/gasService';
import {
  createManagedAccount,
  fetchAuthStatus,
  logoutRoleSession,
  syncUsersWithGas,
  syncUsersWithGoogleSheet,
} from './services/roleAuthService';
import {
  clearPendingGasSync,
  loadPendingGasSync,
  mergeSilkBankStates,
  PendingSyncItem,
  savePendingGasSync,
} from './utils/offlineSyncQueue';
import { DashboardView } from './components/DashboardView';
import { TransactionsView } from './components/TransactionsView';
import { InventoryView } from './components/InventoryView';
import { MembersPassbookView } from './components/MembersPassbookView';
import { TraceabilityReportsView } from './components/TraceabilityReportsView';
import { GoogleDriveSyncModal } from './components/GoogleSignInButton';
import { ConfirmMutationModal } from './components/ConfirmMutationModal';
import { ReceiptPrintModal } from './components/ReceiptPrintModal';
import { LoginScreen } from './components/LoginScreen';
import { UserManagementModal } from './components/UserManagementModal';
import { ExportReportsView } from './components/ExportReportsView';
import { ValuationPriceModal } from './components/ValuationPriceModal';
import { BankSettingsView } from './components/BankSettingsView';
import { SilkWeaveLoader } from './components/SilkWeaveLoader';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { BoothShowcaseView } from './components/BoothShowcaseView';
import {
  DEFAULT_SHOWCASE_CONFIG,
  fetchShowcaseConfig,
  saveShowcaseConfig,
} from './services/showcaseService';
import {
  DEFAULT_SERICULTURE_DOSSIER,
  fetchSericultureDossier,
  loadLocalSericultureDossier,
  saveSericultureDossier,
} from './services/sericultureDossierService';

type ActiveTab =
  | 'dashboard'
  | 'transactions'
  | 'inventory'
  | 'members'
  | 'reports'
  | 'export_reports'
  | 'showcase'
  | 'bank_settings';

interface PendingConfirmation {
  title: string;
  description: string;
  affectedDetails: string[];
  confirmLabel?: string;
  isDanger?: boolean;
  execute: () => Promise<void> | void;
}

const STORAGE_KEY_SHEETS_CONN = 'whs_silkbank_sheets_connection';

const EMPTY_SILK_BANK_DATA: SilkBankData = {
  members: [],
  products: [],
  lots: [],
  transactions: [],
  adjustments: [],
};

function loadSavedSheetsConnection(): GoogleSheetsConnection | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SHEETS_CONN);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GoogleSheetsConnection>;
    if (!parsed || typeof parsed.spreadsheetId !== 'string' || !parsed.spreadsheetId.trim()) {
      return null;
    }
    return {
      spreadsheetId: parsed.spreadsheetId.trim(),
      spreadsheetTitle: parsed.spreadsheetTitle || 'Silk Bank Database',
      spreadsheetUrl:
        parsed.spreadsheetUrl ||
        `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId.trim()}`,
      lastSyncedAt: parsed.lastSyncedAt || null,
      autoSyncEnabled: parsed.autoSyncEnabled !== false,
    };
  } catch {
    return null;
  }
}

function persistSheetsConnection(conn: GoogleSheetsConnection | null): void {
  try {
    if (conn) {
      localStorage.setItem(STORAGE_KEY_SHEETS_CONN, JSON.stringify(conn));
    } else {
      localStorage.removeItem(STORAGE_KEY_SHEETS_CONN);
    }
  } catch {
    // ignore storage errors
  }
}

const ROLE_LABELS: Record<UserRole, { label: string; desc: string }> = {
  COMMITTEE: {
    label: 'กรรมการกลุ่ม / ผู้ดูแลคลัง',
    desc: 'บันทึกสต็อก รับฝาก-ยืม สมาชิก และตั้งค่าฐานข้อมูล',
  },
  MEMBER: {
    label: 'สมาชิกทั่วไป',
    desc: 'ดูสมุดบัญชีรายบุคคลและยอดสต็อกรวม',
  },
  SERICULTURE_OFFICER: {
    label: 'เจ้าหน้าที่กรมหม่อนไหม',
    desc: 'ดูรายงานภาพรวม Traceability และ Export ข้อมูล',
  },
};

export default function App() {
  const initialUrlState = useMemo(() => {
    if (typeof window === 'undefined') {
      return { tab: 'dashboard' as ActiveTab, memberQuery: '' };
    }
    const params = new URLSearchParams(window.location.search);
    const memberParam = (params.get('member') || '').trim();
    const tabParam = params.get('tab');
    const validTabs: ActiveTab[] = [
      'dashboard',
      'transactions',
      'inventory',
      'members',
      'reports',
      'export_reports',
      'showcase',
      'bank_settings',
    ];
    let resolvedTab: ActiveTab = 'dashboard';
    if (memberParam) {
      resolvedTab = 'members';
    } else if (tabParam && validTabs.includes(tabParam as ActiveTab)) {
      resolvedTab = tabParam as ActiveTab;
    }
    return { tab: resolvedTab, memberQuery: memberParam };
  }, []);

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authInitError, setAuthInitError] = useState<string | null>(null);
  const [isUserMgmtOpen, setIsUserMgmtOpen] = useState(false);
  const [isPriceSettingsOpen, setIsPriceSettingsOpen] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [pendingSyncItem, setPendingSyncItem] = useState<PendingSyncItem | null>(() =>
    loadPendingGasSync()
  );
  const [showcaseConfig, setShowcaseConfig] = useState<ShowcaseConfig>(
    DEFAULT_SHOWCASE_CONFIG
  );
  const [sericultureDossier, setSericultureDossier] = useState<SericultureDossier>(
    () => loadLocalSericultureDossier()
  );

  const [data, setData] = useState<SilkBankData>(EMPTY_SILK_BANK_DATA);
  const [isInitialDataReady, setIsInitialDataReady] = useState(false);
  const [initialGasLoadError, setInitialGasLoadError] = useState<string | null>(null);
  const [gasLoadAttempt, setGasLoadAttempt] = useState(0);
  const [activeTab, setActiveTab] = useState<ActiveTab>(initialUrlState.tab);
  const [inventoryInitialSubTab, setInventoryInitialSubTab] = useState<
    'BALANCE' | 'LOTS' | 'ADJUSTMENTS' | 'CATALOG'
  >('BALANCE');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const userRole: UserRole = authUser?.role || 'MEMBER';

  // Background GAS Web App states (runs silently for authenticated community users)
  const [gasUrl, setGasUrl] = useState<string>(() => getSavedGasUrl());
  const [hasServerGasEnv, setHasServerGasEnv] = useState(false);
  const [gasConnected, setGasConnected] = useState(false);
  const [gasLastSyncedAt, setGasLastSyncedAt] = useState<string | null>(null);
  const [hasBankProfileTab, setHasBankProfileTab] = useState<boolean | null>(null);

  // Optional Direct Google Workspace API states (admin only inside settings modal)
  const [user, setUser] = useState<User | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [connection, setConnectionState] = useState<GoogleSheetsConnection | null>(
    () => loadSavedSheetsConnection()
  );
  const updateConnection = useCallback(
    (
      updater:
        | GoogleSheetsConnection
        | null
        | ((prev: GoogleSheetsConnection | null) => GoogleSheetsConnection | null)
    ) => {
      setConnectionState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        persistSheetsConnection(next);
        return next;
      });
    },
    []
  );
  const [driveFiles, setDriveFiles] = useState<DriveSpreadsheetFile[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    id: number;
    type: 'success' | 'warning' | 'error' | 'info';
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const [isNoticePaused, setIsNoticePaused] = useState(false);

  // Modals
  const [isCreateTxOpen, setIsCreateTxOpen] = useState(false);
  const [printingTx, setPrintingTx] = useState<SilkTransaction | null>(null);
  const [pendingConfirm, setPendingConfirm] =
    useState<PendingConfirmation | null>(null);
  const [isConfirmExecuting, setIsConfirmExecuting] = useState(false);

  const alerts = useMemo(() => {
    const computed = computeSystemAlerts({
      ...data,
      transactions: data.transactions.filter((t) => !t.isVoided),
    });
    return userRole === 'MEMBER'
      ? computed.filter(
          (a) => a.category !== 'LOAN_OVERDUE' && a.category !== 'LOAN_DUE'
        )
      : computed;
  }, [data, userRole]);

  const showNotice = useCallback(
    (
      type: 'success' | 'warning' | 'error' | 'info',
      message: string,
      action?: { label: string; onClick: () => void }
    ) => {
      setIsNoticePaused(false);
      setStatusBanner({
        id: Date.now() + Math.random(),
        type,
        message,
        actionLabel: action?.label,
        onAction: action?.onClick,
      });
    },
    []
  );

  useEffect(() => {
    if (!statusBanner || statusBanner.type === 'error' || isNoticePaused) {
      return;
    }
    const durationMs = statusBanner.type === 'warning' ? 6000 : 4000;
    const timer = window.setTimeout(() => {
      setStatusBanner((prev) => (prev?.id === statusBanner.id ? null : prev));
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [statusBanner, isNoticePaused]);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const status = await fetchAuthStatus();
      setAuthStatus(status);
      setAuthInitError(null);
    } catch (err) {
      setAuthInitError(
        err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อระบบล็อกอินได้'
      );
    }
  }, []);

  useEffect(() => {
    refreshAuthStatus();
  }, [refreshAuthStatus]);

  const serverPhotosRef = useRef<Record<string, string>>({});
  const serverBankProfileRef = useRef<BankProfile | undefined>(undefined);
  const mutationSeqRef = useRef(0);
  const isGasSyncInFlightRef = useRef(false);

  const applyServerOverrides = useCallback(
    (
      silkData: SilkBankData,
      photoMap: Record<string, string>,
      fallbackBankProfile?: BankProfile
    ): SilkBankData => {
      let resolvedProfile = silkData.bankProfile;
      if (fallbackBankProfile) {
        if (!resolvedProfile) {
          resolvedProfile = fallbackBankProfile;
        } else {
          const remoteTs = Date.parse(resolvedProfile.updatedAt || '') || 0;
          const serverTs = Date.parse(fallbackBankProfile.updatedAt || '') || 0;
          if (serverTs > remoteTs) {
            resolvedProfile = fallbackBankProfile;
          }
        }
      }
      return {
        ...silkData,
        bankProfile: resolvedProfile || silkData.bankProfile,
        members:
          Object.keys(photoMap).length === 0
            ? silkData.members
            : silkData.members.map((m) => ({
                ...m,
                photoUrl: m.photoUrl || photoMap[m.id],
              })),
      };
    },
    []
  );

  // Silent background GAS, bank profile & member photo initialization after user authenticates (any role)
  useEffect(() => {
    if (!authUser) {
      setIsInitialDataReady(false);
      setInitialGasLoadError(null);
      return;
    }
    let active = true;
    setIsInitialDataReady(false);
    setInitialGasLoadError(null);

    const initGas = async () => {
      const [
        serverEnv,
        serverPhotos,
        serverProfile,
        serverShowcase,
        serverDossier,
      ] = await Promise.all([
        checkServerGasConfig(),
        fetchServerMemberPhotos(),
        fetchServerBankProfile(),
        authUser.role !== 'MEMBER'
          ? fetchShowcaseConfig()
          : Promise.resolve(null),
        authUser.role !== 'MEMBER'
          ? fetchSericultureDossier()
          : Promise.resolve(null),
      ]);
      if (!active) return;
      serverPhotosRef.current = serverPhotos;
      if (serverProfile) {
        serverBankProfileRef.current = serverProfile;
      }
      if (serverShowcase) {
        setShowcaseConfig(serverShowcase);
      }
      if (serverDossier) {
        setSericultureDossier(serverDossier);
      }
      setHasServerGasEnv(serverEnv);

      const savedUrl = authUser.role === 'COMMITTEE' ? getSavedGasUrl() : '';
      if (serverEnv || savedUrl) {
        try {
          const res = await fetchFromGasBackground(savedUrl || undefined);
          if (!active) return;
          setGasConnected(true);
          setHasBankProfileTab(Boolean(res.hasBankProfileTab));
          setGasLastSyncedAt(new Date().toISOString());
          const sourceData = res.data || EMPTY_SILK_BANK_DATA;
          const merged = applyServerOverrides(
            sourceData,
            serverPhotos,
            serverBankProfileRef.current
          );
          if (merged.bankProfile) {
            serverBankProfileRef.current = merged.bankProfile;
          }
          setData(merged);
          setInitialGasLoadError(null);
          setIsInitialDataReady(true);
          return;
        } catch (err) {
          if (!active) return;
          const errMsg =
            err instanceof Error
              ? err.message
              : 'ไม่สามารถดึงข้อมูลจาก Google Apps Script ได้';
          setInitialGasLoadError(errMsg);
          setData((prev) =>
            applyServerOverrides(prev, serverPhotos, serverBankProfileRef.current)
          );
          return;
        }
      }

      setData((prev) =>
        applyServerOverrides(prev, serverPhotos, serverBankProfileRef.current)
      );
      setIsInitialDataReady(true);
    };
    initGas();
    return () => {
      active = false;
    };
  }, [applyServerOverrides, authUser, gasLoadAttempt, showNotice]);

  // Silent 30s background polling when GAS is connected
  useEffect(() => {
    if (!gasConnected) return;
    const timer = setInterval(async () => {
      if (isGasSyncInFlightRef.current || isSyncing) return;
      const seqBeforeFetch = mutationSeqRef.current;
      try {
        const res = await fetchFromGasBackground(gasUrl || undefined);
        if (
          seqBeforeFetch !== mutationSeqRef.current ||
          isGasSyncInFlightRef.current
        ) {
          return;
        }
        setGasLastSyncedAt(new Date().toISOString());
        if (typeof res.hasBankProfileTab === 'boolean') {
          setHasBankProfileTab(res.hasBankProfileTab);
        }
        if (res.data) {
          const merged = applyServerOverrides(
            res.data,
            serverPhotosRef.current,
            serverBankProfileRef.current
          );
          if (merged.bankProfile) {
            serverBankProfileRef.current = merged.bankProfile;
          }
          setData(merged);
        }
      } catch {
        // Silent background refresh
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [applyServerOverrides, gasConnected, gasUrl, isSyncing]);

  // Initialize Firebase Auth listener (used only when admin opens Drive/Sheets tab)
  useEffect(() => {
    const unsubscribe = initAuth(
      (authedUser) => {
        setUser(authedUser);
        setNeedsAuth(false);
      },
      (maybeUser) => {
        setUser(maybeUser);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  const loadDriveFiles = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) return;
    setIsLoadingFiles(true);
    try {
      const files = await listAppSpreadsheets(token);
      setDriveFiles(files);
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : 'ไม่สามารถดึงรายการไฟล์จาก Google Drive ได้'
      );
    } finally {
      setIsLoadingFiles(false);
    }
  }, [showNotice]);

  // GAS handlers
  const handleConnectGas = async (url: string) => {
    const trimmed = url.trim();
    if (!trimmed) return;
    setIsSyncing(true);
    try {
      const res = await fetchFromGasBackground(trimmed);
      saveGasUrl(trimmed);
      setGasUrl(trimmed);
      setGasConnected(true);
      setHasBankProfileTab(Boolean(res.hasBankProfileTab));

      let usersAdded = 0;
      if (userRole === 'COMMITTEE') {
        try {
          const userSync = await syncUsersWithGas(trimmed, 'merge');
          usersAdded = userSync.addedFromSheet;
        } catch {
          // ignore secondary sync warning
        }
      }

      if (res.data) {
        const merged = applyServerOverrides(
          res.data,
          serverPhotosRef.current,
          serverBankProfileRef.current
        );
        if (merged.bankProfile) {
          serverBankProfileRef.current = merged.bankProfile;
        }
        setData(merged);
        showNotice(
          'success',
          usersAdded > 0
            ? `เชื่อมต่อ Google Sheets สำเร็จ โหลดข้อมูลและกู้คืนบัญชีผู้ใช้ ${usersAdded} บัญชีจากแท็บ Users แล้ว`
            : res.hasUsersTab === false || res.hasBankProfileTab === false
            ? 'เชื่อมต่อ Google Sheets และโหลดข้อมูลสำเร็จ (แนะนำให้อัปเดตสคริปต์เวอร์ชัน 8 แท็บและกด Deploy เพื่อซิงค์ข้อมูลธนาคารและบัญชีผู้ใช้ครบถ้วน)'
            : 'เชื่อมต่อและโหลดข้อมูลจาก Google Sheet สำเร็จ'
        );
      } else {
        // Sheet is empty -> seed initial structure automatically
        await syncToGasBackground(data, trimmed);
        showNotice(
          'success',
          'เชื่อมต่อและสร้างโครงสร้างฐานข้อมูลบน Google Sheet เรียบร้อยแล้ว'
        );
      }
      setGasLastSyncedAt(new Date().toISOString());
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'เชื่อมต่อฐานข้อมูล Google Sheets ไม่สำเร็จ'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePullGas = async () => {
    setIsSyncing(true);
    try {
      const res = await fetchFromGasBackground(gasUrl || undefined);
      if (typeof res.hasBankProfileTab === 'boolean') {
        setHasBankProfileTab(res.hasBankProfileTab);
      }
      if (res.data) {
        const merged = applyServerOverrides(
          res.data,
          serverPhotosRef.current,
          serverBankProfileRef.current
        );
        if (merged.bankProfile) {
          serverBankProfileRef.current = merged.bankProfile;
        }
        setData(merged);
      }
      setGasLastSyncedAt(new Date().toISOString());
      showNotice('success', 'ดึงข้อมูลล่าสุดจาก Google Sheet สำเร็จ');
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'ดึงข้อมูลจาก Google Sheet ไม่สำเร็จ'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePushGas = async () => {
    setIsSyncing(true);
    try {
      await syncToGasBackground(data, gasUrl || undefined);
      if (userRole === 'COMMITTEE') {
        await syncUsersWithGas(gasUrl || undefined, 'push');
      }
      setGasLastSyncedAt(new Date().toISOString());
      showNotice('success', 'อัปเดตข้อมูลทั้งหมดลง Google Sheet สำเร็จ');
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'อัปเดตข้อมูลไปยัง Google Sheet ไม่สำเร็จ'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDisconnectGas = () => {
    saveGasUrl('');
    disconnectGasServer();
    setGasUrl('');
    setGasConnected(false);
    setGasLastSyncedAt(null);
    showNotice('info', 'ยกเลิกการเชื่อมต่อฐานข้อมูล Google Sheets แล้ว');
  };

  // Direct Google Workspace handlers
  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    try {
      const res = await googleSignIn();
      if (res) {
        setUser(res.user);
        setNeedsAuth(false);
        showNotice('success', `เชื่อมต่อบัญชี ${res.user.email} สำเร็จ`);
        await loadDriveFiles();
      }
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : 'เข้าสู่ระบบ Google ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setNeedsAuth(true);
    updateConnection(null);
    setDriveFiles([]);
    showNotice('info', 'ออกจากระบบบัญชี Google เรียบร้อยแล้ว');
  };

  const handlePullFromSheets = useCallback(
    async (silent = false) => {
      if (!connection) return;
      if (silent && (isSyncing || isGasSyncInFlightRef.current)) return;
      const token = await getAccessToken();
      if (!token) {
        setNeedsAuth(true);
        if (!silent) {
          showNotice(
            'error',
            'เซสชัน Google หมดอายุ กรุณาเข้าสู่ระบบในหน้าตั้งค่าฐานข้อมูล'
          );
        }
        return;
      }
      const seqBeforePull = mutationSeqRef.current;
      setIsSyncing(true);
      try {
        const fetched = await fetchAllDataFromSheets(
          token,
          connection.spreadsheetId
        );
        if (silent && seqBeforePull !== mutationSeqRef.current) {
          return;
        }
        if (fetched.bankProfile) {
          serverBankProfileRef.current = fetched.bankProfile;
          saveServerBankProfile(fetched.bankProfile, gasUrl || undefined).catch(() => {});
        }
        setData(
          applyServerOverrides(
            fetched,
            serverPhotosRef.current,
            serverBankProfileRef.current
          )
        );
        if (userRole === 'COMMITTEE') {
          try {
            await syncUsersWithGoogleSheet(connection.spreadsheetId, token, 'merge');
          } catch {
            // Do not block domain pull if Users sync fails
          }
        }
        updateConnection((prev) =>
          prev ? { ...prev, lastSyncedAt: new Date().toISOString() } : null
        );
        if (!silent) {
          showNotice(
            'success',
            `ดึงข้อมูลล่าสุดจาก "${connection.spreadsheetTitle}" สำเร็จ`
          );
        }
      } catch (err) {
        showNotice(
          'error',
          err instanceof Error
            ? err.message
            : 'ดึงข้อมูลจาก Google Sheets ไม่สำเร็จ'
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [applyServerOverrides, connection, gasUrl, isSyncing, showNotice, updateConnection, userRole]
  );

  // Real-time auto polling for direct Sheets API when connected & enabled
  useEffect(() => {
    if (!connection?.autoSyncEnabled || needsAuth) return;
    const timer = setInterval(() => {
      handlePullFromSheets(true);
    }, 30000);
    return () => clearInterval(timer);
  }, [connection?.autoSyncEnabled, needsAuth, handlePullFromSheets]);

  const handleConnectSpreadsheet = async (spreadsheetId: string) => {
    const token = await getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setIsSyncing(true);
    try {
      const meta = await getSpreadsheetMetadata(token, spreadsheetId);
      const nextConn: GoogleSheetsConnection = {
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        lastSyncedAt: new Date().toISOString(),
        autoSyncEnabled: true,
      };
      const hasSilkTabs =
        meta.sheetTitles.includes('Members') &&
        meta.sheetTitles.includes('Transactions');

      if (hasSilkTabs) {
        const fetched = await fetchAllDataFromSheets(token, meta.spreadsheetId);
        if (fetched.members.length > 0 || fetched.products.length > 0) {
          let addedUsers = 0;
          if (userRole === 'COMMITTEE') {
            try {
              const uRes = await syncUsersWithGoogleSheet(
                meta.spreadsheetId,
                token,
                'merge'
              );
              addedUsers = uRes.addedFromSheet;
            } catch {
              // ignore
            }
          }
          if (fetched.bankProfile) {
            serverBankProfileRef.current = fetched.bankProfile;
            saveServerBankProfile(fetched.bankProfile).catch(() => {});
          }
          setData(
            applyServerOverrides(
              fetched,
              serverPhotosRef.current,
              serverBankProfileRef.current
            )
          );
          updateConnection(nextConn);
          showNotice(
            'success',
            addedUsers > 0
              ? `เชื่อมต่อ "${meta.title}" และกู้คืนบัญชีผู้ใช้ ${addedUsers} บัญชีจากแท็บ Users สำเร็จ`
              : `เชื่อมต่อและโหลดข้อมูลจาก "${meta.title}" สำเร็จ`
          );
          return;
        }
      }

      setPendingConfirm({
        title: `เขียนโครงสร้างธนาคารไหมลงใน "${meta.title}"?`,
        description:
          'สเปรดชีตที่เลือกยังไม่มีแท็บข้อมูลธนาคารไหม ระบบขออนุญาตสร้างแท็บและบันทึกข้อมูลตั้งต้นลงในสเปรดชีตนี้',
        affectedDetails: [
          `ไฟล์ปลายทาง: ${meta.title} (${meta.spreadsheetId})`,
          'แท็บที่จะสร้าง/อัปเดต: Members, ProductCatalog, StorageLots, Transactions, StockAdjustments, SummaryReport, BankProfile, Users',
        ],
        confirmLabel: 'ยืนยันสร้างโครงสร้างและบันทึกข้อมูล',
        execute: async () => {
          await syncFullStateToSheets(token, meta.spreadsheetId, data);
          if (userRole === 'COMMITTEE') {
            await syncUsersWithGoogleSheet(meta.spreadsheetId, token, 'merge');
          }
          updateConnection(nextConn);
          showNotice(
            'success',
            `สร้างโครงสร้างและอัปเดตข้อมูลลง "${meta.title}" สำเร็จ`
          );
        },
      });
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : 'ไม่สามารถเชื่อมต่อสเปรดชีตนี้ได้ กรุณาตรวจสอบ ID และสิทธิ์เข้าถึง'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRequestCreateSpreadsheet = (title: string) => {
    setPendingConfirm({
      title: 'สร้างฐานข้อมูล Google Sheets ใหม่บน Google Drive?',
      description:
        'ระบบจะสร้างไฟล์สเปรดชีตใหม่ใน Google Drive ของคุณ พร้อมโครงสร้าง 8 แท็บ (รวมแท็บ BankProfile และแท็บ Users) และข้อมูลเริ่มต้น',
      affectedDetails: [
        `ชื่อไฟล์ใหม่: ${title}`,
        `สมาชิก ${data.members.length} ราย · สินค้า ${data.products.length} รายการ · ล็อต ${data.lots.length} ล็อต · ธุรกรรม ${data.transactions.length} รายการ · พร้อมแท็บ BankProfile และ Users`,
      ],
      confirmLabel: 'ยืนยันสร้างไฟล์บน Drive',
      execute: async () => {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        const created = await createSilkBankSpreadsheet(token, title, data);
        if (userRole === 'COMMITTEE') {
          await syncUsersWithGoogleSheet(created.spreadsheetId, token, 'push');
        }
        updateConnection({
          spreadsheetId: created.spreadsheetId,
          spreadsheetTitle: created.spreadsheetTitle,
          spreadsheetUrl: created.spreadsheetUrl,
          lastSyncedAt: new Date().toISOString(),
          autoSyncEnabled: true,
        });
        await loadDriveFiles();
        showNotice(
          'success',
          `สร้างไฟล์ "${created.spreadsheetTitle}" (รวมแท็บ BankProfile และ Users) บน Google Drive สำเร็จ`
        );
      },
    });
  };

  const handleRequestPushToSheets = () => {
    if (!connection) return;
    setPendingConfirm({
      title: `อัปเดตข้อมูลทั้งหมดลง "${connection.spreadsheetTitle}"?`,
      description:
        'การดำเนินการนี้จะอัปเดตข้อมูลหลักทั้ง 7 แท็บ (รวมข้อมูลธนาคาร BankProfile) และซิงค์บัญชีผู้ใช้ลงในแท็บ Users บน Google Drive',
      affectedDetails: [
        `สเปรดชีต: ${connection.spreadsheetTitle}`,
        `อัปเดตสมาชิก (${data.members.length}), สินค้า (${data.products.length}), ล็อต (${data.lots.length}), ธุรกรรม (${data.transactions.length}), ปรับสต็อก (${data.adjustments.length}), BankProfile และ Users`,
      ],
      confirmLabel: 'ยืนยันอัปเดต Google Sheets',
      execute: async () => {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        await syncFullStateToSheets(token, connection.spreadsheetId, data);
        if (userRole === 'COMMITTEE') {
          await syncUsersWithGoogleSheet(connection.spreadsheetId, token, 'merge');
        }
        updateConnection((prev) =>
          prev ? { ...prev, lastSyncedAt: new Date().toISOString() } : null
        );
        showNotice('success', 'อัปเดตข้อมูลทั้งหมดลง Google Sheets สำเร็จ');
      },
    });
  };

  const handleSyncUsersToSheet = useCallback(
    async (mode: 'merge' | 'push') => {
      if (gasConnected || hasServerGasEnv || gasUrl) {
        return syncUsersWithGas(gasUrl || undefined, mode);
      }
      if (connection && !needsAuth) {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          throw new Error('เซสชัน Google หมดอายุ กรุณาเข้าสู่ระบบใหม่');
        }
        return syncUsersWithGoogleSheet(connection.spreadsheetId, token, mode);
      }
      return null;
    },
    [connection, gasConnected, gasUrl, hasServerGasEnv, needsAuth]
  );

  const runGasBackgroundSync = useCallback(
    async (
      targetData: SilkBankData,
      explicitGasUrl?: string,
      options?: {
        baseSnapshot?: SilkBankData;
        deletedMemberIds?: string[];
        deletedProductIds?: string[];
        skipRemoteMerge?: boolean;
        reason?: string;
      }
    ) => {
      const baseSnap = options?.baseSnapshot || data;
      const reason = options?.reason || 'บันทึกรายการรอซิงค์เข้า Google Sheet';

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const queued: PendingSyncItem = {
          queuedAt: new Date().toISOString(),
          reason,
          baseSnapshot: baseSnap,
          pendingData: targetData,
          deletedMemberIds: options?.deletedMemberIds,
          deletedProductIds: options?.deletedProductIds,
          skipRemoteMerge: options?.skipRemoteMerge,
        };
        savePendingGasSync(queued);
        setPendingSyncItem(queued);
        showNotice(
          'warning',
          'ขณะนี้ออฟไลน์: บันทึกข้อมูลไว้ในคิวรอส่งแล้ว และจะซิงค์ขึ้น Google Sheet ทันทีเมื่อกลับมาออนไลน์',
          {
            label: 'ลองซิงค์ทันที',
            onClick: () =>
              runGasBackgroundSync(targetData, explicitGasUrl, options),
          }
        );
        return;
      }

      isGasSyncInFlightRef.current = true;
      showNotice(
        'info',
        'บันทึกข้อมูลเรียบร้อย กำลังซิงค์ลง Google Sheet...'
      );
      try {
        let dataToSync = targetData;
        if (!options?.skipRemoteMerge) {
          try {
            const remoteRes = await fetchFromGasBackground(explicitGasUrl);
            if (remoteRes.data) {
              dataToSync = mergeSilkBankStates(baseSnap, targetData, remoteRes.data, {
                deletedMemberIds: options?.deletedMemberIds,
                deletedProductIds: options?.deletedProductIds,
              });
            }
          } catch {
            // If pre-fetch merge check fails transiently, still attempt push directly
          }
        }

        await syncToGasBackground(dataToSync, explicitGasUrl);
        clearPendingGasSync();
        setPendingSyncItem(null);
        setGasConnected(true);
        setGasLastSyncedAt(new Date().toISOString());
        if (dataToSync !== targetData) {
          setData(
            applyServerOverrides(
              dataToSync,
              serverPhotosRef.current,
              serverBankProfileRef.current
            )
          );
        }
        showNotice(
          'success',
          'บันทึกข้อมูลและผสานข้อมูลล่าสุดลง Google Sheet เรียบร้อยแล้ว'
        );
      } catch (err) {
        const queued: PendingSyncItem = {
          queuedAt: new Date().toISOString(),
          reason,
          baseSnapshot: baseSnap,
          pendingData: targetData,
          deletedMemberIds: options?.deletedMemberIds,
          deletedProductIds: options?.deletedProductIds,
          skipRemoteMerge: options?.skipRemoteMerge,
        };
        savePendingGasSync(queued);
        setPendingSyncItem(queued);
        showNotice(
          'warning',
          err instanceof Error
            ? `บันทึกข้อมูลแล้ว แต่ยังซิงค์ลง Google Sheet ไม่สำเร็จ (${err.message}) — เก็บเข้าคิวรอส่งซ้ำแล้ว`
            : 'บันทึกข้อมูลแล้ว เก็บเข้าคิวรอส่งซ้ำเมื่อเชื่อมต่อสำเร็จ',
          {
            label: 'ลองซิงค์อีกครั้ง',
            onClick: () =>
              runGasBackgroundSync(targetData, explicitGasUrl, options),
          }
        );
      } finally {
        isGasSyncInFlightRef.current = false;
      }
    },
    [applyServerOverrides, data, showNotice]
  );

  // Auto-flush queued offline/failed GAS sync when network reconnects or initial ready completes
  useEffect(() => {
    if (!authUser || !isInitialDataReady || !pendingSyncItem) return;
    const hasGasTarget =
      gasConnected || hasServerGasEnv || Boolean(gasUrl.trim());
    if (!hasGasTarget) return;

    const flushPending = () => {
      if (isGasSyncInFlightRef.current || !navigator.onLine) return;
      const latestQueued = loadPendingGasSync();
      if (!latestQueued) return;
      runGasBackgroundSync(latestQueued.pendingData, gasUrl || undefined, {
        baseSnapshot: latestQueued.baseSnapshot,
        deletedMemberIds: latestQueued.deletedMemberIds,
        deletedProductIds: latestQueued.deletedProductIds,
        skipRemoteMerge: latestQueued.skipRemoteMerge,
        reason: latestQueued.reason,
      });
    };

    window.addEventListener('online', flushPending);
    const startupTimer = setTimeout(() => {
      if (navigator.onLine) {
        flushPending();
      }
    }, 1500);

    return () => {
      window.removeEventListener('online', flushPending);
      clearTimeout(startupTimer);
    };
  }, [
    authUser,
    gasConnected,
    gasUrl,
    hasServerGasEnv,
    isInitialDataReady,
    pendingSyncItem,
    runGasBackgroundSync,
  ]);

  /**
   * Commit data mutation:
   * - If connected via Direct Google Workspace OAuth (without active GAS override when auth needed) -> confirms & syncs directly to user's Google Sheet (re-authenticating inline if token expired).
   * - If GAS Web App is configured (even if initial startup fetch failed transiently) -> updates state immediately and syncs via GAS with clear feedback + retry action on failure.
   * - Otherwise -> updates local state and warns clearly that Google Sheet is not connected yet.
   */
  const commitDataMutation = (
    nextData: SilkBankData,
    confirmInfo: {
      title: string;
      description: string;
      affectedDetails: string[];
      isDanger?: boolean;
      deletedMemberIds?: string[];
      deletedProductIds?: string[];
      skipRemoteMerge?: boolean;
      requireConfirm?: boolean;
      confirmLabel?: string;
    },
    onAfterLocal?: () => void
  ) => {
    const baseSnapshot = data;
    mutationSeqRef.current += 1;
    const hasGasTarget =
      gasConnected || hasServerGasEnv || Boolean(gasUrl.trim());

    if (connection && (!needsAuth || !hasGasTarget)) {
      setPendingConfirm({
        title: confirmInfo.title,
        description: needsAuth
          ? `${confirmInfo.description} (ระบบจะขอเข้าสู่ระบบ Google อีกครั้งเพื่อบันทึกลงสเปรดชีต "${connection.spreadsheetTitle}")`
          : `${confirmInfo.description} และอัปเดตข้อมูลลง Google Sheets "${connection.spreadsheetTitle}"`,
        affectedDetails: confirmInfo.affectedDetails,
        confirmLabel: needsAuth
          ? 'เข้าสู่ระบบ Google และบันทึกลง Sheets'
          : 'ยืนยันและซิงค์ลง Google Sheets',
        isDanger: confirmInfo.isDanger,
        execute: async () => {
          let token = await getAccessToken();
          if (!token) {
            const signedIn = await googleSignIn();
            if (!signedIn?.accessToken) {
              setNeedsAuth(true);
              throw new Error(
                'กรุณาเข้าสู่ระบบ Google ในหน้าตั้งค่าฐานข้อมูลเพื่อบันทึกข้อมูล'
              );
            }
            setUser(signedIn.user);
            setNeedsAuth(false);
            token = signedIn.accessToken;
          }
          await syncFullStateToSheets(token, connection.spreadsheetId, nextData);
          if (hasGasTarget) {
            syncToGasBackground(nextData, gasUrl || undefined).catch(() => {});
          }
          setData(nextData);
          updateConnection((prev) =>
            prev ? { ...prev, lastSyncedAt: new Date().toISOString() } : null
          );
          if (onAfterLocal) onAfterLocal();
          showNotice('success', 'บันทึกข้อมูลและซิงค์ลง Google Sheets เรียบร้อยแล้ว');
        },
      });
      return;
    }

    if (confirmInfo.requireConfirm) {
      setPendingConfirm({
        title: confirmInfo.title,
        description: hasGasTarget
          ? `${confirmInfo.description} และอัปเดตลง Google Sheet ทันที`
          : `${confirmInfo.description} (ยังไม่ได้เชื่อมต่อ Google Sheets — หากเชื่อมต่อภายหลังให้กดส่งข้อมูลเพื่ออัปเดตชีต)`,
        affectedDetails: confirmInfo.affectedDetails,
        confirmLabel: confirmInfo.confirmLabel || 'ยืนยันการดำเนินการ',
        isDanger: confirmInfo.isDanger,
        execute: async () => {
          setData(nextData);
          if (onAfterLocal) onAfterLocal();
          if (hasGasTarget) {
            await runGasBackgroundSync(nextData, gasUrl || undefined, {
              baseSnapshot,
              deletedMemberIds: confirmInfo.deletedMemberIds,
              deletedProductIds: confirmInfo.deletedProductIds,
              skipRemoteMerge: confirmInfo.skipRemoteMerge,
              reason: confirmInfo.title,
            });
          } else {
            showNotice(
              'warning',
              'บันทึกข้อมูลเรียบร้อยแล้ว (ยังไม่ได้เชื่อมต่อ Google Sheets — กรุณาตั้งค่าการเชื่อมต่อคลาวด์เพื่อสำรองข้อมูลออนไลน์)',
              userRole === 'COMMITTEE'
                ? {
                    label: 'เชื่อมต่อ Google Sheets',
                    onClick: () => {
                      setIsSyncModalOpen(true);
                      if (!needsAuth) loadDriveFiles();
                    },
                  }
                : undefined
            );
          }
        },
      });
      return;
    }

    // Immediate local state update + GAS background sync if configured
    setData(nextData);
    if (onAfterLocal) onAfterLocal();

    if (hasGasTarget) {
      runGasBackgroundSync(nextData, gasUrl || undefined, {
        baseSnapshot,
        deletedMemberIds: confirmInfo.deletedMemberIds,
        deletedProductIds: confirmInfo.deletedProductIds,
        skipRemoteMerge: confirmInfo.skipRemoteMerge,
        reason: confirmInfo.title,
      });
    } else {
      showNotice(
        'warning',
        'บันทึกข้อมูลเรียบร้อยแล้ว (ยังไม่ได้เชื่อมต่อ Google Sheets — กรุณาตั้งค่าการเชื่อมต่อคลาวด์เพื่อสำรองข้อมูลออนไลน์)',
        userRole === 'COMMITTEE'
          ? {
              label: 'เชื่อมต่อ Google Sheets',
              onClick: () => {
                setIsSyncModalOpen(true);
                if (!needsAuth) loadDriveFiles();
              },
            }
          : undefined
      );
    }
  };

  // Domain handlers
  const handleCreateTransaction = (
    tx: SilkTransaction,
    newOrUpdatedLot: StorageLot
  ) => {
    const lotExists = data.lots.some((l) => l.id === newOrUpdatedLot.id);
    const nextLots = lotExists
      ? data.lots.map((l) =>
          l.id === newOrUpdatedLot.id ? newOrUpdatedLot : l
        )
      : [newOrUpdatedLot, ...data.lots];

    const nextData: SilkBankData = {
      ...data,
      lots: nextLots,
      transactions: [tx, ...data.transactions],
    };

    commitDataMutation(
      nextData,
      {
        title: `ยืนยันบันทึกรายการ ${tx.receiptNo}?`,
        description: `${tx.subType} น้ำหนัก ${tx.weightKg.toFixed(
          1
        )} กก. มูลค่า ${tx.totalValue.toLocaleString('th-TH')} บาท`,
        affectedDetails: [
          `เพิ่มแถวใหม่ในแท็บ Transactions (${tx.receiptNo})`,
          `อัปเดตน้ำหนักคงเหลือในแท็บ StorageLots (ล็อต ${newOrUpdatedLot.lotNo})`,
        ],
      },
      () => setPrintingTx(tx)
    );
  };

  const handleRecordRepayment = (
    txId: string,
    paidAmount: number,
    paidWeightKg: number,
    markSettled: boolean,
    repaymentInfo?: {
      method: RepaymentMethod;
      fabricDetail?: string;
    }
  ) => {
    const targetTx = data.transactions.find((t) => t.id === txId);
    if (!targetTx || targetTx.isVoided) return;
    const todayStr = new Date().toISOString().slice(0, 10);
    const methodLabel = repaymentInfo?.method || 'เงินสด/โอน';
    const fabricDetail = repaymentInfo?.fabricDetail?.trim() || undefined;

    const nextTransactions = data.transactions.map((t) => {
      if (t.id !== txId) return t;
      return {
        ...t,
        repaidAmount: t.repaidAmount + paidAmount,
        repaidWeightKg: t.repaidWeightKg + paidWeightKg,
        repaymentStatus: markSettled
          ? ('ชำระคืนแล้ว' as const)
          : t.repaymentStatus,
        repaidDate: todayStr,
        repaymentMethod: methodLabel,
        repaidFabricDetail:
          methodLabel === 'ผ้าไหมทอเสร็จ'
            ? fabricDetail || t.repaidFabricDetail
            : t.repaidFabricDetail,
      };
    });

    // When repayment is returned as raw silk ("เส้นไหม"), automatically add returned silk into StorageLots stock
    let nextLots = data.lots;
    let returnedLotNo: string | null = null;
    if (methodLabel === 'เส้นไหม' && paidWeightKg > 0) {
      const beYear2 = String(new Date().getFullYear() + 543).slice(-2);
      const mm = String(new Date().getMonth() + 1).padStart(2, '0');
      const dd = String(new Date().getDate()).padStart(2, '0');
      const prefix = `WHS-RET-${beYear2}${mm}${dd}-`;
      let maxRetSeq = 0;
      for (const lot of data.lots) {
        if (lot.lotNo.startsWith(prefix)) {
          const seq = Number.parseInt(lot.lotNo.slice(prefix.length), 10);
          if (Number.isFinite(seq) && seq > maxRetSeq) maxRetSeq = seq;
        }
      }
      returnedLotNo = `${prefix}${String(maxRetSeq + 1).padStart(3, '0')}`;
      const thaiMonths = [
        'ม.ค.',
        'ก.พ.',
        'มี.ค.',
        'เม.ย.',
        'พ.ค.',
        'มิ.ย.',
        'ก.ค.',
        'ส.ค.',
        'ก.ย.',
        'ต.ค.',
        'พ.ย.',
        'ธ.ค.',
      ];
      const dObj = new Date();
      const prodPeriod = `${thaiMonths[dObj.getMonth()] || 'ม.ค.'} ${dObj.getFullYear() + 543}`;
      const bp = resolveBankProfile(data.bankProfile);
      const returnLot: StorageLot = {
        id: `lot-ret-${Date.now()}`,
        lotNo: returnedLotNo,
        productId: targetTx.productId,
        producerMemberId: targetTx.memberId,
        storageLocation: bp.bankName,
        productionPeriod: prodPeriod,
        receivedDate: todayStr,
        initialWeightKg: Number(paidWeightKg.toFixed(2)),
        remainingWeightKg: Number(paidWeightKg.toFixed(2)),
        status: 'พร้อมจ่าย',
        giCertified: true,
        notes: `รับคืนเส้นไหมจากสัญญา ${targetTx.receiptNo}`,
      };
      nextLots = [returnLot, ...data.lots];
    }

    const methodSummary =
      methodLabel === 'ผ้าไหมทอเสร็จ' && fabricDetail
        ? `รับคืนเป็นผ้าไหมทอเสร็จ (${fabricDetail}) มูลค่าประเมิน ${paidAmount.toLocaleString('th-TH')} บาท`
        : methodLabel === 'เส้นไหม'
        ? `รับคืนเป็นเส้นไหม ${paidWeightKg.toFixed(1)} กก. (มูลค่า ${paidAmount.toLocaleString('th-TH')} บาท)${
            returnedLotNo ? ` → เพิ่มเข้าคลังล็อต ${returnedLotNo}` : ''
          }`
        : `รับชำระคืนจำนวน ${paidAmount.toLocaleString('th-TH')} บาท`;

    const nextData: SilkBankData = {
      ...data,
      lots: nextLots,
      transactions: nextTransactions,
    };
    commitDataMutation(nextData, {
      title: `ยืนยันบันทึกการรับคืนเลขที่ ${targetTx.receiptNo}?`,
      description: methodSummary,
      affectedDetails: [
        `รูปแบบการรับคืน: ${methodLabel}${fabricDetail ? ` · ${fabricDetail}` : ''}`,
        `สถานะหลังบันทึก: ${markSettled ? 'ชำระคืนแล้ว' : targetTx.repaymentStatus}`,
        ...(returnedLotNo
          ? [
              `เพิ่มสต็อกเส้นไหมคืนเข้าคลังอัตโนมัติ: ล็อต ${returnedLotNo} (+${paidWeightKg.toFixed(
                1
              )} กก.)`,
            ]
          : []),
        `อัปเดตสถานะชำระคืนในแท็บ Transactions (${targetTx.receiptNo})`,
      ],
    });
  };

  const handleVoidTransaction = (txId: string, reason: string) => {
    if (userRole !== 'COMMITTEE') return;
    const targetTx = data.transactions.find((t) => t.id === txId);
    if (!targetTx || targetTx.isVoided) return;

    const todayStr = new Date().toISOString().slice(0, 10);
    const prod = data.products.find((p) => p.id === targetTx.productId);
    const minStock = prod?.minStockKg || 5;

    let lotEffectNote = `ไม่พบล็อต ${targetTx.lotNo} ในคลัง (อัปเดตเฉพาะสถานะธุรกรรม)`;
    const nextLots = data.lots.map((lot) => {
      if (lot.id !== targetTx.lotId && lot.lotNo !== targetTx.lotNo) {
        return lot;
      }
      if (targetTx.type === 'INBOUND') {
        const nextRemaining = Math.max(
          0,
          Number((lot.remainingWeightKg - targetTx.weightKg).toFixed(2))
        );
        const nextInitial = Math.max(
          nextRemaining,
          Number((lot.initialWeightKg - targetTx.weightKg).toFixed(2))
        );
        lotEffectNote = `หักสต็อกล็อต ${lot.lotNo} คืน -${targetTx.weightKg.toFixed(
          1
        )} กก. (เหลือ ${nextRemaining.toFixed(1)} กก.)`;
        return {
          ...lot,
          initialWeightKg: nextInitial,
          remainingWeightKg: nextRemaining,
          status:
            nextRemaining <= 0
              ? ('หมดล็อต' as const)
              : nextRemaining < minStock
              ? ('ใกล้หมด' as const)
              : ('พร้อมจ่าย' as const),
        };
      } else {
        const nextRemaining = Number(
          (lot.remainingWeightKg + targetTx.weightKg).toFixed(2)
        );
        lotEffectNote = `คืนสต็อกกลับเข้าล็อต ${lot.lotNo} +${targetTx.weightKg.toFixed(
          1
        )} กก. (คงเหลือ ${nextRemaining.toFixed(1)} กก.)`;
        return {
          ...lot,
          remainingWeightKg: nextRemaining,
          status:
            nextRemaining <= 0
              ? ('หมดล็อต' as const)
              : nextRemaining < minStock
              ? ('ใกล้หมด' as const)
              : ('พร้อมจ่าย' as const),
        };
      }
    });

    const nextTransactions = data.transactions.map((t) =>
      t.id === txId
        ? {
            ...t,
            isVoided: true,
            repaymentStatus: 'ยกเลิกแล้ว' as const,
            voidedAt: todayStr,
            voidedBy: authUser?.displayName || 'กรรมการคลัง',
            voidReason: reason,
          }
        : t
    );

    const nextData: SilkBankData = {
      ...data,
      lots: nextLots,
      transactions: nextTransactions,
    };

    commitDataMutation(nextData, {
      title: `ยืนยันยกเลิกรายการ ${targetTx.receiptNo}?`,
      description: `${targetTx.subType} (${targetTx.weightKg.toFixed(1)} กก.) · เหตุผล: ${reason}`,
      isDanger: true,
      affectedDetails: [
        lotEffectNote,
        `เปลี่ยนสถานะรายการ ${targetTx.receiptNo} เป็น "ยกเลิกแล้ว"`,
      ],
    });
  };

  const handleAdjustStock = (
    adjustment: StockAdjustment,
    updatedLot: StorageLot
  ) => {
    const nextData: SilkBankData = {
      ...data,
      lots: data.lots.map((l) => (l.id === updatedLot.id ? updatedLot : l)),
      adjustments: [adjustment, ...data.adjustments],
    };
    commitDataMutation(nextData, {
      title: `ยืนยันปรับปรุงสต็อกล็อต ${updatedLot.lotNo}?`,
      description: `สาเหตุ: ${adjustment.reason} (${adjustment.deltaWeightKg} กก.)`,
      affectedDetails: [
        `เพิ่มประวัติในแท็บ StockAdjustments`,
        `อัปเดตคงเหลือในแท็บ StorageLots (${updatedLot.remainingWeightKg} กก.)`,
      ],
    });
  };

  const handleUpdateProductPrice = (
    productId: string,
    buyPrice: number,
    sellPrice: number,
    marketRefPrice?: number
  ) => {
    if (userRole !== 'COMMITTEE') return;
    const prod = data.products.find((p) => p.id === productId);
    const nextData: SilkBankData = {
      ...data,
      products: data.products.map((p) =>
        p.id === productId
          ? {
              ...p,
              standardBuyPricePerKg: buyPrice,
              standardSellPricePerKg: sellPrice,
              marketReferencePricePerKg:
                marketRefPrice !== undefined
                  ? marketRefPrice
                  : p.marketReferencePricePerKg,
            }
          : p
      ),
    };
    commitDataMutation(nextData, {
      title: `ยืนยันแก้ไขราคาประเมิน "${prod?.name || productId}"?`,
      description: `ราคารับฝาก/ซื้อ ${buyPrice} บ./กก. · ราคาจำหน่าย/ยืม ${sellPrice} บ./กก.`,
      affectedDetails: [`อัปเดตแถวสินค้าในแท็บ ProductCatalog`],
    });
  };

  const handleSaveAllProductPrices = (
    updates: Array<{
      productId: string;
      buyPrice: number;
      sellPrice: number;
      marketRefPrice: number;
    }>
  ) => {
    if (userRole !== 'COMMITTEE' || updates.length === 0) return;
    const updateMap = new Map(updates.map((u) => [u.productId, u]));
    const nextData: SilkBankData = {
      ...data,
      products: data.products.map((p) => {
        const u = updateMap.get(p.id);
        if (!u) return p;
        return {
          ...p,
          standardBuyPricePerKg: u.buyPrice,
          standardSellPricePerKg: u.sellPrice,
          marketReferencePricePerKg: u.marketRefPrice,
        };
      }),
    };
    commitDataMutation(nextData, {
      title: `ยืนยันปรับปรุงราคาประเมินเส้นไหม ${updates.length} รายการ?`,
      description:
        'ราคาประเมินใหม่จะถูกนำไปคำนวณมูลค่าคลังและรายการรับฝาก/เบิกยืมทันที',
      affectedDetails: updates.map((u) => {
        const prod = data.products.find((p) => p.id === u.productId);
        return `${prod?.name || u.productId}: รับฝาก/ซื้อ ${u.buyPrice} บ. · ขาย/ยืม ${u.sellPrice} บ. · ตลาด ${u.marketRefPrice} บ.`;
      }),
    });
  };

  const handleAddProduct = (product: SilkProduct) => {
    if (userRole !== 'COMMITTEE') return;
    const nextData: SilkBankData = {
      ...data,
      products: [...data.products, product],
    };
    commitDataMutation(nextData, {
      title: `ยืนยันเพิ่มประเภท/เกรดเส้นไหม "${product.name}"?`,
      description: `${product.silkCategory} · ${product.threadType} · ${product.qualityGrade}`,
      affectedDetails: ['เพิ่มรายการใหม่ในแท็บ ProductCatalog'],
    });
  };

  const handleUpdateProduct = (product: SilkProduct) => {
    if (userRole !== 'COMMITTEE') return;
    const nextData: SilkBankData = {
      ...data,
      products: data.products.map((p) => (p.id === product.id ? product : p)),
    };
    commitDataMutation(nextData, {
      title: `ยืนยันแก้ไขข้อมูลเส้นไหม "${product.name}"?`,
      description: `${product.silkCategory} · ${product.qualityGrade}`,
      affectedDetails: ['อัปเดตรายการในแท็บ ProductCatalog'],
    });
  };

  const handleDeleteProduct = (productId: string) => {
    if (userRole !== 'COMMITTEE') return;
    const prod = data.products.find((p) => p.id === productId);
    if (!prod) return;
    const isReferenced =
      data.lots.some((l) => l.productId === productId) ||
      data.transactions.some((t) => t.productId === productId);
    if (isReferenced) {
      showNotice(
        'error',
        `ไม่สามารถลบ "${prod.name}" ได้เนื่องจากมีประวัติล็อตหรือธุรกรรมอ้างอิงอยู่`
      );
      return;
    }
    const nextData: SilkBankData = {
      ...data,
      products: data.products.filter((p) => p.id !== productId),
    };
    commitDataMutation(nextData, {
      title: `ยืนยันลบรายการเส้นไหม "${prod.name}"?`,
      description: `รหัส SKU: ${prod.skuCode}`,
      isDanger: true,
      deletedProductIds: [productId],
      affectedDetails: ['ลบรายการออกจากแท็บ ProductCatalog'],
    });
  };

  const handleSeedStandardProducts = () => {
    if (userRole !== 'COMMITTEE') return;
    const existingIds = new Set(data.products.map((p) => p.id));
    const existingSkus = new Set(data.products.map((p) => p.skuCode));
    const missing = STANDARD_SILK_PRODUCTS.filter(
      (sp) => !existingIds.has(sp.id) && !existingSkus.has(sp.skuCode)
    );
    if (missing.length === 0) {
      showNotice('info', 'มีประเภทและเกรดเส้นไหมมาตรฐานครบทั้ง 6 รายการแล้ว');
      return;
    }
    const nextData: SilkBankData = {
      ...data,
      products: [...data.products, ...missing],
    };
    commitDataMutation(nextData, {
      title: `ยืนยันโหลดมาตรฐานเส้นไหม ${missing.length} เกรด (กรมหม่อนไหม)?`,
      description:
        'ระบบจะเพิ่มประเภท เกรด และราคากลางมาตรฐานให้โดยไม่ทับข้อมูลเดิมที่มีอยู่',
      affectedDetails: missing.map(
        (m) => `${m.name} (${m.qualityGrade})`
      ),
    });
  };

  const handleClearTransactionHistory = () => {
    if (userRole !== 'COMMITTEE') return;
    const nextData: SilkBankData = {
      ...data,
      lots: [],
      transactions: [],
      adjustments: [],
    };
    const clearedDossier: SericultureDossier = {
      ...sericultureDossier,
      cashEntries: [],
      bankEntries: [],
      expectedOutputs: {},
    };
    commitDataMutation(
      nextData,
      {
        title: 'ล้างประวัติการบันทึกรายการและสต็อกทั้งหมด (คงรายชื่อสมาชิก)?',
        description:
          'จะล้างรายการธุรกรรม (Transactions), ล็อตจัดเก็บ (StorageLots), ประวัติปรับปรุงสต็อก (StockAdjustments) และรายการเงินสด/เงินฝาก/ประมาณการในเอกสารทั้งหมด พร้อมอัปเดตลง Google Sheets',
        isDanger: true,
        requireConfirm: true,
        skipRemoteMerge: true,
        confirmLabel: 'ยืนยันล้างประวัติรายการ',
        affectedDetails: [
          `คงรายชื่อสมาชิก (${data.members.length} คน), ประเภท/เกรดเส้นไหม (${data.products.length} รายการ), ข้อมูลธนาคาร และบัญชีผู้ใช้`,
          `ล้างธุรกรรม (${data.transactions.length}), ล็อตจัดเก็บ (${data.lots.length}), ประวัติปรับปรุงสต็อก (${data.adjustments.length})`,
          'ล้างรายการบัญชีเงินสด, บัญชีเงินฝาก และประมาณการยืม-คืนในชุดเอกสารประจำปี',
        ],
      },
      () => {
        setSericultureDossier(clearedDossier);
        saveSericultureDossier(clearedDossier).catch(() => {});
        setIsSyncModalOpen(false);
      }
    );
  };

  const handleResetForRealUse = () => {
    if (userRole !== 'COMMITTEE') return;
    const existingIds = new Set(data.products.map((p) => p.id));
    const existingSkus = new Set(data.products.map((p) => p.skuCode));
    const mergedProducts =
      data.products.length > 0
        ? [
            ...data.products,
            ...STANDARD_SILK_PRODUCTS.filter(
              (sp) => !existingIds.has(sp.id) && !existingSkus.has(sp.skuCode)
            ),
          ]
        : STANDARD_SILK_PRODUCTS;
    const nextData: SilkBankData = {
      bankProfile: resolvedBankProfile,
      members: [],
      products: mergedProducts,
      lots: [],
      transactions: [],
      adjustments: [],
    };
    const clearedDossier: SericultureDossier = {
      ...sericultureDossier,
      cashEntries: [],
      bankEntries: [],
      expectedOutputs: {},
    };
    commitDataMutation(
      nextData,
      {
        title: 'ล้างข้อมูลทั้งหมด (รวมสมาชิก) เพื่อเริ่มรอบใหม่?',
        description:
          'จะล้างรายชื่อสมาชิก ล็อตจัดเก็บ ธุรกรรม ประวัติปรับปรุงสต็อก และรายการเงินสด/เงินฝากในเอกสารทั้งหมด โดยยังคงข้อมูลธนาคาร ประเภท/เกรดเส้นไหมมาตรฐาน และบัญชีผู้ใช้ไว้',
        isDanger: true,
        requireConfirm: true,
        skipRemoteMerge: true,
        confirmLabel: 'ยืนยันล้างข้อมูลทั้งหมด',
        affectedDetails: [
          'คงข้อมูลธนาคาร ประเภท/เกรดเส้นไหมมาตรฐาน และบัญชีผู้ใช้',
          'ล้างข้อมูลสมาชิก ล็อตจัดเก็บ ธุรกรรม และประวัติปรับปรุงสต็อกทั้งหมด',
        ],
      },
      () => {
        setSericultureDossier(clearedDossier);
        saveSericultureDossier(clearedDossier).catch(() => {});
        setIsSyncModalOpen(false);
      }
    );
  };

  const handleAddMember = (
    member: Member,
    autoLogin?: { username: string; password: string }
  ) => {
    if (member.photoUrl) {
      serverPhotosRef.current = {
        ...serverPhotosRef.current,
        [member.id]: member.photoUrl,
      };
      saveServerMemberPhoto(member.id, member.photoUrl).catch(() => {});
    }
    const nextData: SilkBankData = {
      ...data,
      members: [...data.members, member],
    };
    commitDataMutation(
      nextData,
      {
        title: `ยืนยันขึ้นทะเบียนสมาชิกใหม่ "${member.fullName}"?`,
        description: `รหัสสมาชิก ${member.memberCode} · ${member.role}`,
        affectedDetails: [
          `เพิ่มสมาชิกใหม่ในแท็บ Members`,
          ...(autoLogin
            ? [
                `สร้างบัญชีเข้าใช้งานสำหรับสมาชิก: @${autoLogin.username} (ผูก ${member.memberCode})`,
              ]
            : []),
        ],
      },
      async () => {
        if (!autoLogin) return;
        try {
          const res = await createManagedAccount({
            role: 'MEMBER',
            username: autoLogin.username,
            displayName: member.fullName,
            password: autoLogin.password,
            memberCode: member.memberCode,
          });
          showNotice(
            'success',
            res.sheetSynced
              ? `ขึ้นทะเบียนสมาชิกและสร้างบัญชีเข้าใช้งาน @${res.user.username} สำเร็จ`
              : `ขึ้นทะเบียนสมาชิกและสร้างบัญชี @${res.user.username} เรียบร้อยแล้ว`
          );
        } catch (err) {
          showNotice(
            'warning',
            `ขึ้นทะเบียนสมาชิกแล้ว แต่สร้างบัญชีเข้าใช้งานไม่สำเร็จ: ${
              err instanceof Error ? err.message : 'เกิดข้อผิดพลาด'
            }`
          );
        }
      }
    );
  };

  const handleUpdateMember = (updatedMember: Member) => {
    if (userRole !== 'COMMITTEE') return;
    const nextData: SilkBankData = {
      ...data,
      members: data.members.map((m) =>
        m.id === updatedMember.id ? updatedMember : m
      ),
    };
    commitDataMutation(nextData, {
      title: `ยืนยันแก้ไขข้อมูลสมาชิก "${updatedMember.fullName}"?`,
      description: `รหัสสมาชิก ${updatedMember.memberCode} · ${updatedMember.role} (${updatedMember.status})`,
      affectedDetails: [`อัปเดตข้อมูลสมาชิกในแท็บ Members`],
    });
  };

  const handleDeleteMember = (memberId: string) => {
    if (userRole !== 'COMMITTEE') return;
    const target = data.members.find((m) => m.id === memberId);
    if (!target) return;
    const isReferenced =
      data.transactions.some((t) => t.memberId === memberId) ||
      data.lots.some((l) => l.producerMemberId === memberId);
    if (isReferenced) {
      showNotice(
        'error',
        `ไม่สามารถลบ "${target.fullName}" ได้เนื่องจากมีประวัติธุรกรรมหรือล็อตอ้างอิงอยู่`
      );
      return;
    }
    const nextData: SilkBankData = {
      ...data,
      members: data.members.filter((m) => m.id !== memberId),
    };
    commitDataMutation(nextData, {
      title: `ยืนยันลบทะเบียนสมาชิก "${target.fullName}"?`,
      description: `รหัสสมาชิก ${target.memberCode}`,
      isDanger: true,
      deletedMemberIds: [memberId],
      affectedDetails: [`ลบรายชื่อสมาชิกออกจากแท็บ Members`],
    });
  };

  const handleUpdateMemberPhoto = (
    memberId: string,
    photoUrl: string | undefined
  ) => {
    if (userRole !== 'COMMITTEE') return;
    const targetMember = data.members.find((m) => m.id === memberId);
    if (!targetMember) return;

    const nextMap = { ...serverPhotosRef.current };
    if (photoUrl) {
      nextMap[memberId] = photoUrl;
    } else {
      delete nextMap[memberId];
    }
    serverPhotosRef.current = nextMap;
    saveServerMemberPhoto(memberId, photoUrl).catch(() => {});

    const nextData: SilkBankData = {
      ...data,
      members: data.members.map((m) =>
        m.id === memberId ? { ...m, photoUrl } : m
      ),
    };
    commitDataMutation(nextData, {
      title: photoUrl
        ? `ยืนยันบันทึกรูปถ่ายสมาชิก "${targetMember.fullName}"?`
        : `ยืนยันลบรูปถ่ายสมาชิก "${targetMember.fullName}"?`,
      description: `รหัสสมาชิก ${targetMember.memberCode}`,
      affectedDetails: [
        'อัปเดตคอลัมน์ photoUrl ในแท็บ Members เพื่อให้แสดงผลบนทุกอุปกรณ์',
      ],
    });
  };

  const handleSaveBankProfile = async (
    profile: BankProfile
  ): Promise<{ sheetSynced: boolean; sheetSyncError?: string }> => {
    mutationSeqRef.current += 1;
    const res = await saveServerBankProfile(profile, gasUrl || undefined);
    serverBankProfileRef.current = res.bankProfile;
    const nextData: SilkBankData = {
      ...data,
      bankProfile: res.bankProfile,
    };
    setData(nextData);
    refreshAuthStatus().catch(() => {});

    if (res.sheetSynced) {
      setGasConnected(true);
      setHasBankProfileTab(true);
      setGasLastSyncedAt(new Date().toISOString());
    }

    if (connection && !needsAuth) {
      try {
        const token = await getAccessToken();
        if (token) {
          await syncFullStateToSheets(token, connection.spreadsheetId, nextData);
          updateConnection((prev) =>
            prev ? { ...prev, lastSyncedAt: new Date().toISOString() } : null
          );
          return { sheetSynced: true };
        }
      } catch (err) {
        return {
          sheetSynced: res.sheetSynced,
          sheetSyncError:
            err instanceof Error
              ? err.message
              : 'อัปเดตแท็บ BankProfile บน Google Sheets ไม่สำเร็จ',
        };
      }
    }

    return {
      sheetSynced: res.sheetSynced,
      sheetSyncError: res.sheetSyncError,
    };
  };

  const allNavItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    roles: UserRole[];
  }> = [
    {
      id: 'dashboard',
      label: 'ภาพรวม',
      icon: LayoutDashboard,
      roles: ['COMMITTEE', 'SERICULTURE_OFFICER', 'MEMBER'],
    },
    {
      id: 'transactions',
      label: 'ธุรกรรมรายวัน',
      icon: ArrowLeftRight,
      roles: ['COMMITTEE', 'SERICULTURE_OFFICER'],
    },
    {
      id: 'inventory',
      label: 'คลังเส้นไหม & ล็อต',
      icon: Package,
      roles: ['COMMITTEE', 'SERICULTURE_OFFICER', 'MEMBER'],
    },
    {
      id: 'members',
      label:
        userRole === 'MEMBER' && authUser?.memberCode
          ? 'สมุดบัญชี & บัตรของฉัน'
          : 'สมาชิก & สมุดบัญชี',
      icon: BookOpen,
      roles: ['COMMITTEE', 'SERICULTURE_OFFICER', 'MEMBER'],
    },
    {
      id: 'reports',
      label: 'ตรวจย้อนกลับ (GI)',
      icon: FileSpreadsheet,
      roles: ['COMMITTEE', 'SERICULTURE_OFFICER'],
    },
    {
      id: 'export_reports',
      label: 'รายงาน & ส่งออกข้อมูล',
      icon: Download,
      roles: ['COMMITTEE', 'SERICULTURE_OFFICER'],
    },
    {
      id: 'showcase',
      label: 'หน้าจอนำเสนอออกบูธ',
      icon: MonitorPlay,
      roles: ['COMMITTEE', 'SERICULTURE_OFFICER'],
    },
    {
      id: 'bank_settings',
      label: 'ตั้งค่าข้อมูลธนาคาร',
      icon: Landmark,
      roles: ['COMMITTEE'],
    },
  ];

  const navItems = allNavItems.filter((item) => item.roles.includes(userRole));

  const handleAuthenticated = (loggedUser: AuthUser) => {
    setIsInitialDataReady(false);
    setInitialGasLoadError(null);
    setData(EMPTY_SILK_BANK_DATA);
    setGasConnected(false);
    setAuthUser(loggedUser);
    setStatusBanner(null);
    const allowedForUser = allNavItems.some(
      (n) => n.id === activeTab && n.roles.includes(loggedUser.role)
    );
    if (!allowedForUser) {
      setActiveTab(loggedUser.role === 'MEMBER' ? 'members' : 'dashboard');
    } else if (
      loggedUser.role === 'MEMBER' &&
      loggedUser.memberCode &&
      !initialUrlState.memberQuery
    ) {
      setActiveTab('members');
    }
  };

  const handleLogoutSystem = () => {
    logoutRoleSession();
    setAuthUser(null);
    setIsInitialDataReady(false);
    setInitialGasLoadError(null);
    setData(EMPTY_SILK_BANK_DATA);
    setSericultureDossier(DEFAULT_SERICULTURE_DOSSIER);
    setGasConnected(false);
    setMobileMenuOpen(false);
    setIsSyncModalOpen(false);
    setIsUserMgmtOpen(false);
    setIsPriceSettingsOpen(false);
    setIsChangePasswordOpen(false);
    setIsCreateTxOpen(false);
  };

  const handleSelectNav = (tab: ActiveTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const executePendingConfirm = async () => {
    if (!pendingConfirm) return;
    setIsConfirmExecuting(true);
    try {
      await pendingConfirm.execute();
      setPendingConfirm(null);
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการบันทึกข้อมูล'
      );
      setPendingConfirm(null);
    } finally {
      setIsConfirmExecuting(false);
    }
  };

  const isAnyCloudConnected = gasConnected || (Boolean(connection) && !needsAuth);
  const resolvedBankProfile = useMemo(
    () => resolveBankProfile(data.bankProfile),
    [data.bankProfile]
  );

  useEffect(() => {
    const activeBankName =
      resolvedBankProfile.bankName || authStatus?.bankBranding?.bankName;
    if (activeBankName && typeof document !== 'undefined') {
      document.title = `${activeBankName} | Silk Bank Management System`;
    }
  }, [authStatus?.bankBranding?.bankName, resolvedBankProfile.bankName]);

  // Auth gate before entering workspace
  if (!authUser) {
    if (!authStatus) {
      return (
        <div className="min-h-screen bg-[#F9F6F0] flex flex-col">
          <div className="silk-khit-trim" aria-hidden="true" />
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="w-full max-w-md rounded-2xl border border-[#E6DEC8] bg-white p-7 text-center shadow-lg">
              <SilkWeaveLoader isError={Boolean(authInitError)} />
              <p className="mt-4 text-sm font-semibold text-[#1B365D]">
                {authInitError || 'กำลังเตรียมระบบธนาคารไหม...'}
              </p>
              {authInitError && (
                <button
                  type="button"
                  onClick={refreshAuthStatus}
                  className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[#1B365D] px-5 text-xs font-medium text-white hover:bg-[#142947]"
                >
                  ลองเชื่อมต่อใหม่
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <LoginScreen
        authStatus={authStatus}
        onAuthenticated={handleAuthenticated}
        onRefreshStatus={refreshAuthStatus}
      />
    );
  }

  // Wait for initial workspace data before rendering Dashboard/Views
  if (!isInitialDataReady) {
    return (
      <div className="min-h-screen bg-[#F9F6F0] flex flex-col">
        <div className="silk-khit-trim" aria-hidden="true" />
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-[#E6DEC8] bg-white p-7 text-center shadow-lg">
            <SilkWeaveLoader isError={Boolean(initialGasLoadError)} />
            <h2 className="mt-4 font-display text-lg font-bold text-[#1B365D] [text-wrap:balance]">
              {authStatus?.bankBranding?.bankName || resolvedBankProfile.bankName}
            </h2>
            {initialGasLoadError ? (
              <>
                <p className="mt-2 text-sm font-semibold text-red-700">
                  ไม่สามารถเชื่อมต่อฐานข้อมูลระบบได้ในขณะนี้
                </p>
                <p className="mt-1 text-xs text-stone-600 leading-relaxed">
                  {initialGasLoadError}
                </p>
                <div className="mt-5 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setInitialGasLoadError(null);
                      setGasLoadAttempt((n) => n + 1);
                    }}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#1B365D] px-4 text-xs font-semibold text-white hover:bg-[#142947]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    ลองเชื่อมต่อใหม่อีกครั้ง
                  </button>
                  {userRole === 'COMMITTEE' && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsInitialDataReady(true);
                        setIsSyncModalOpen(true);
                      }}
                      className="inline-flex min-h-[40px] w-full items-center justify-center rounded-xl border border-[#D9CEB8] bg-white px-4 text-xs font-medium text-[#1B365D] hover:bg-[#F3ECE0]"
                    >
                      ตรวจสอบการตั้งค่าฐานข้อมูล
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleLogoutSystem}
                    className="mt-1 text-xs font-medium text-stone-500 hover:text-stone-800"
                  >
                    ออกจากระบบ
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-1.5 text-sm font-medium text-stone-700">
                  กำลังจัดเตรียมข้อมูลระบบ...
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  กรุณารอสักครู่ กำลังโหลดทะเบียนสมาชิก คลังเส้นไหม และรายการล่าสุด
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="app-print-background min-h-screen bg-[#F9F6F0] text-stone-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar (264px) with Royal Silk Indigo Header */}
      <aside className="no-print hidden lg:flex lg:w-[264px] lg:shrink-0 lg:flex-col lg:border-r lg:border-[#E6DEC8] lg:bg-white">
        <div className="silk-khit-trim" aria-hidden="true" />
        <div className="silk-hero-surface px-5 py-5 text-white">
          <p className="text-[11px] font-medium text-[#F4D58D] truncate">
            {resolvedBankProfile.shortTagline}
          </p>
          <p className="mt-1 font-display text-lg font-bold tracking-tight text-white leading-snug">
            {resolvedBankProfile.bankName}
          </p>
          <p className="mt-0.5 text-xs text-stone-200/90">
            Silk Bank & Traceability
          </p>
        </div>

        <nav className="flex-1 space-y-1.5 p-3.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`relative flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'text-white'
                    : 'text-stone-700 hover:bg-[#F5EFE2] hover:text-[#1B365D]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="desktop-nav-active"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-xl bg-[#1B365D] shadow-sm"
                  />
                )}
                <Icon
                  className={`relative z-10 h-4 w-4 shrink-0 transition-colors ${
                    isActive ? 'text-[#F4D58D]' : 'text-stone-500'
                  }`}
                />
                <span className="relative z-10 truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Authenticated User & Role Controls */}
        <div className="border-t border-[#E6DEC8] bg-[#FCF9F2] p-4 space-y-2.5">
          <div className="rounded-2xl border border-[#E6DEC8] bg-white p-3.5 shadow-2xs">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#B87A14]">
              <Shield className="h-3.5 w-3.5" />
              <span>{ROLE_LABELS[userRole].label}</span>
            </div>
            <p className="mt-1 truncate text-xs font-bold text-[#1B365D]">
              {authUser.displayName}
            </p>
            <p className="text-[11px] text-stone-500">
              @{authUser.username}
              {authUser.memberCode ? ` · ${authUser.memberCode}` : ''}
            </p>
          </div>

          {userRole === 'COMMITTEE' && (
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => setIsPriceSettingsOpen(true)}
                className="flex w-full min-h-[38px] items-center justify-between gap-2 rounded-xl border border-[#D9CEB8] bg-white px-3 py-1.5 text-xs font-medium text-[#1B365D] hover:bg-[#F3ECE0] active:scale-[0.99] transition-all"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Tag className="h-3.5 w-3.5 text-[#B87A14]" />
                  <span>ตั้งค่าราคาประเมินเส้นไหม</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setIsUserMgmtOpen(true)}
                className="flex w-full min-h-[38px] items-center justify-between gap-2 rounded-xl border border-[#D9CEB8] bg-white px-3 py-1.5 text-xs font-medium text-[#1B365D] hover:bg-[#F3ECE0] active:scale-[0.99] transition-all"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-[#B87A14]" />
                  <span>จัดการบัญชีผู้ใช้งาน</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsSyncModalOpen(true);
                  if (!needsAuth) loadDriveFiles();
                }}
                className="flex w-full min-h-[38px] items-center justify-between gap-2 rounded-xl border border-[#D9CEB8] bg-white px-3 py-1.5 text-xs font-medium text-[#1B365D] hover:bg-[#F3ECE0] active:scale-[0.99] transition-all"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Settings className="h-3.5 w-3.5 text-[#B87A14]" />
                  <span>เชื่อมต่อฐานข้อมูลคลาวด์</span>
                </span>
                <span
                  className={`text-[11px] font-semibold ${
                    isAnyCloudConnected ? 'text-[#166534]' : 'text-stone-400'
                  }`}
                >
                  {isAnyCloudConnected ? 'เชื่อมต่อแล้ว' : 'ตั้งค่า'}
                </span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsChangePasswordOpen(true)}
            className="flex w-full min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-[#D9CEB8] bg-white px-3 py-1.5 text-xs font-medium text-[#1B365D] hover:bg-[#F3ECE0] active:scale-[0.99] transition-all"
          >
            <KeyRound className="h-3.5 w-3.5 text-[#B87A14]" />
            <span>เปลี่ยนรหัสผ่าน</span>
          </button>

          <button
            type="button"
            onClick={handleLogoutSystem}
            className="flex w-full min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-red-50 hover:border-red-200 hover:text-red-700 active:scale-[0.99] transition-all"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>ออกจากระบบ</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Woven Khit top accent bar on mobile */}
        <div className="no-print silk-khit-trim lg:hidden" aria-hidden="true" />

        {/* Top Header Bar */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[#E6DEC8] bg-white/95 backdrop-blur-xs px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-xl p-2 text-[#1B365D] hover:bg-[#F5EFE2] transition-colors"
              aria-label="เปิดเมนูนำทาง"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate text-sm sm:text-base font-semibold text-[#1B365D]">
              {navItems.find((n) => n.id === activeTab)?.label}
            </h1>
            {alerts.length > 0 && (
              <span className="hidden sm:inline text-xs text-stone-400">·</span>
            )}
            {alerts.length > 0 && (
              <span className="hidden sm:inline text-xs font-medium text-[#88294B] whitespace-nowrap">
                แจ้งเตือนคลัง {alerts.length} รายการ
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {pendingSyncItem && (gasConnected || hasServerGasEnv || gasUrl) && (
              <button
                type="button"
                onClick={() =>
                  runGasBackgroundSync(
                    pendingSyncItem.pendingData,
                    gasUrl || undefined,
                    {
                      baseSnapshot: pendingSyncItem.baseSnapshot,
                      deletedMemberIds: pendingSyncItem.deletedMemberIds,
                      deletedProductIds: pendingSyncItem.deletedProductIds,
                      reason: pendingSyncItem.reason,
                    }
                  )
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-all whitespace-nowrap"
                title="มีข้อมูลค้างซิงค์ รอส่งเข้า Google Sheet"
              >
                <CloudOff className="h-3.5 w-3.5 text-amber-700" />
                <span>รอส่งซ้ำ (คลิกเพื่อซิงค์)</span>
              </button>
            )}

            {userRole === 'COMMITTEE' && isAnyCloudConnected && (
              <button
                type="button"
                onClick={() =>
                  gasConnected ? handlePullGas() : handlePullFromSheets(false)
                }
                disabled={isSyncing}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D9CEB8] bg-[#FCF9F2] px-3 py-1.5 text-xs font-medium text-[#1B365D] hover:bg-[#F3ECE0] active:scale-[0.98] transition-all whitespace-nowrap"
                title="อัปเดตข้อมูลล่าสุดจากฐานข้อมูล"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                />
                <span className="hidden sm:inline">รีเฟรชข้อมูล</span>
              </button>
            )}

            {userRole === 'COMMITTEE' && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('transactions');
                  setIsCreateTxOpen(true);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#142947] active:scale-[0.98] shadow-xs transition-all whitespace-nowrap"
              >
                <Plus className="h-4 w-4 text-[#F4D58D]" />
                <span>บันทึกรายการ</span>
              </button>
            )}
          </div>
        </header>

        {/* Mobile Slide-Over Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <div className="no-print fixed inset-0 z-50 flex lg:hidden">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 bg-stone-900/50 backdrop-blur-[2px]"
                onClick={() => setMobileMenuOpen(false)}
              />
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                className="relative z-10 flex w-72 max-w-[85vw] flex-col overflow-hidden rounded-r-3xl bg-white shadow-2xl"
              >
                <div className="silk-khit-trim" aria-hidden="true" />
                <div className="silk-hero-surface flex items-center justify-between px-4 py-4 text-white">
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-display text-sm font-bold text-white">
                      {resolvedBankProfile.bankName}
                    </p>
                    <p className="truncate text-[11px] text-[#F4D58D]">
                      {resolvedBankProfile.shortTagline}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl p-2 text-stone-200 hover:bg-white/10 transition-colors"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <nav className="flex-1 space-y-1.5 p-3">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectNav(item.id)}
                        className={`flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-[#1B365D] text-white shadow-xs'
                            : 'text-stone-700 hover:bg-[#F5EFE2]'
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-[#F4D58D]' : 'text-stone-500'
                          }`}
                        />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </nav>

                <div className="border-t border-[#E6DEC8] bg-[#FCF9F2] p-4 space-y-2.5">
                  <div className="rounded-2xl border border-[#E6DEC8] bg-white p-3">
                    <p className="text-[11px] font-semibold text-[#B87A14]">
                      {ROLE_LABELS[userRole].label}
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-[#1B365D] truncate">
                      {authUser.displayName}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      @{authUser.username}
                      {authUser.memberCode ? ` · ${authUser.memberCode}` : ''}
                    </p>
                  </div>

                  {userRole === 'COMMITTEE' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setIsPriceSettingsOpen(true);
                        }}
                        className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-xl border border-[#D9CEB8] bg-white px-3 text-xs font-medium text-[#1B365D] hover:bg-[#F3ECE0] transition-colors"
                      >
                        <Tag className="h-3.5 w-3.5 text-[#B87A14]" />
                        <span>ตั้งค่าราคาประเมินเส้นไหม</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setIsUserMgmtOpen(true);
                        }}
                        className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-xl border border-[#D9CEB8] bg-white px-3 text-xs font-medium text-[#1B365D] hover:bg-[#F3ECE0] transition-colors"
                      >
                        <Users className="h-3.5 w-3.5 text-[#B87A14]" />
                        <span>จัดการบัญชีผู้ใช้งาน</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setIsSyncModalOpen(true);
                          if (!needsAuth) loadDriveFiles();
                        }}
                        className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-xl border border-[#D9CEB8] bg-white px-3 text-xs font-medium text-[#1B365D] hover:bg-[#F3ECE0] transition-colors"
                      >
                        <Settings className="h-3.5 w-3.5 text-[#B87A14]" />
                        <span>เชื่อมต่อฐานข้อมูลคลาวด์</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setIsChangePasswordOpen(true);
                    }}
                    className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-xl border border-[#D9CEB8] bg-white px-3 text-xs font-medium text-[#1B365D] hover:bg-[#F3ECE0] transition-colors"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-[#B87A14]" />
                    <span>เปลี่ยนรหัสผ่าน</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleLogoutSystem}
                    className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-3 text-xs font-medium text-stone-700 hover:bg-red-50 hover:text-red-700 transition-colors"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>ออกจากระบบ</span>
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-5">
          {/* Mobile Quick Navigation Tabs */}
          <div className="no-print flex lg:hidden items-center gap-2 overflow-x-auto pb-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  className={`relative inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'border-[#1B365D] text-white'
                      : 'border-[#E6DEC8] bg-white text-stone-700 hover:bg-[#F5EFE2]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="mobile-nav-active"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-[11px] bg-[#1B365D]"
                    />
                  )}
                  <Icon
                    className={`relative z-10 h-3.5 w-3.5 ${
                      isActive ? 'text-[#F4D58D]' : 'text-stone-500'
                    }`}
                  />
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Active Page View with Smooth Flow Transition */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'dashboard' && (
                <DashboardView
                  data={data}
                  alerts={alerts}
                  userRole={userRole}
                  onNavigateTab={(t) => handleSelectNav(t)}
                  onQuickNewTransaction={() => {
                    handleSelectNav('transactions');
                    setIsCreateTxOpen(true);
                  }}
                />
              )}

              {activeTab === 'transactions' && userRole !== 'MEMBER' && (
                <TransactionsView
                  data={data}
                  userRole={userRole}
                  isCreateModalOpen={isCreateTxOpen}
                  onOpenCreateModal={() => setIsCreateTxOpen(true)}
                  onCloseCreateModal={() => setIsCreateTxOpen(false)}
                  onCreateTransaction={handleCreateTransaction}
                  onRecordRepayment={handleRecordRepayment}
                  onVoidTransaction={handleVoidTransaction}
                  onPrintReceipt={(tx) => setPrintingTx(tx)}
                  onSeedStandardProducts={handleSeedStandardProducts}
                  onGoToInventoryCatalog={() => {
                    setInventoryInitialSubTab('CATALOG');
                    handleSelectNav('inventory');
                  }}
                  onGoToMembers={() => handleSelectNav('members')}
                />
              )}

              {activeTab === 'inventory' && (
                <InventoryView
                  data={data}
                  userRole={userRole}
                  initialSubTab={inventoryInitialSubTab}
                  onAdjustStock={handleAdjustStock}
                  onUpdateProductPrice={handleUpdateProductPrice}
                  onAddProduct={handleAddProduct}
                  onUpdateProduct={handleUpdateProduct}
                  onDeleteProduct={handleDeleteProduct}
                  onSeedStandardProducts={handleSeedStandardProducts}
                  onGoToTransactions={() => {
                    handleSelectNav('transactions');
                    setIsCreateTxOpen(true);
                  }}
                />
              )}

              {activeTab === 'members' && (
                <MembersPassbookView
                  data={data}
                  userRole={userRole}
                  initialMemberQuery={initialUrlState.memberQuery}
                  boundMemberCode={authUser.memberCode}
                  onAddMember={handleAddMember}
                  onUpdateMember={handleUpdateMember}
                  onDeleteMember={handleDeleteMember}
                  onUpdateMemberPhoto={handleUpdateMemberPhoto}
                />
              )}

              {activeTab === 'reports' && userRole !== 'MEMBER' && (
                <TraceabilityReportsView data={data} />
              )}

              {activeTab === 'export_reports' && userRole !== 'MEMBER' && (
                <ExportReportsView
                  data={data}
                  userRole={userRole}
                  dossier={sericultureDossier}
                  onSaveDossier={async (nextDossier) => {
                    const res = await saveSericultureDossier(nextDossier);
                    setSericultureDossier(res.dossier);
                    return { ok: res.ok, error: res.error };
                  }}
                  onNotify={(type, message) => showNotice(type, message)}
                />
              )}

              {activeTab === 'showcase' && userRole !== 'MEMBER' && (
                <BoothShowcaseView
                  data={data}
                  userRole={userRole}
                  showcaseConfig={showcaseConfig}
                  onUpdateShowcaseConfig={async (nextCfg) => {
                    const res = await saveShowcaseConfig(nextCfg);
                    setShowcaseConfig(res.showcaseConfig);
                    if (res.ok) {
                      showNotice('success', 'บันทึกการตั้งค่าหน้าจอนำเสนอออกบูธเรียบร้อยแล้ว');
                    }
                    return { ok: res.ok, error: res.error };
                  }}
                />
              )}

              {activeTab === 'bank_settings' && userRole === 'COMMITTEE' && (
                <BankSettingsView
                  bankProfile={resolvedBankProfile}
                  isCloudConnected={isAnyCloudConnected}
                  cloudModeLabel={
                    gasConnected
                      ? 'Google Apps Script'
                      : 'Google Sheets API'
                  }
                  hasBankProfileTab={hasBankProfileTab}
                  onSaveBankProfile={handleSaveBankProfile}
                  onOpenDatabaseSettings={() => {
                    setIsSyncModalOpen(true);
                    if (!needsAuth) loadDriveFiles();
                  }}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Background Database (GAS / Google Drive) Settings Modal (Admin Only) */}
      {userRole === 'COMMITTEE' && (
        <GoogleDriveSyncModal
          isOpen={isSyncModalOpen}
          onClose={() => setIsSyncModalOpen(false)}
          gasUrl={gasUrl}
          hasServerGasEnv={hasServerGasEnv}
          gasConnected={gasConnected}
          gasLastSyncedAt={gasLastSyncedAt}
          onConnectGas={handleConnectGas}
          onPullGas={handlePullGas}
          onPushGas={handlePushGas}
          onDisconnectGas={handleDisconnectGas}
          user={user}
          hasToken={!needsAuth}
          isSigningIn={isSigningIn}
          onSignIn={handleGoogleSignIn}
          onSignOut={handleSignOut}
          connection={connection}
          driveFiles={driveFiles}
          isLoadingFiles={isLoadingFiles}
          isSyncing={isSyncing}
          onRefreshDriveFiles={loadDriveFiles}
          onRequestCreateSpreadsheet={handleRequestCreateSpreadsheet}
          onConnectSpreadsheetId={handleConnectSpreadsheet}
          onPullFromSheets={() => handlePullFromSheets(false)}
          onRequestPushToSheets={handleRequestPushToSheets}
          onToggleAutoSync={() =>
            updateConnection((prev) =>
              prev ? { ...prev, autoSyncEnabled: !prev.autoSyncEnabled } : null
            )
          }
          onDisconnectSheet={() => updateConnection(null)}
          onSeedStandardProducts={handleSeedStandardProducts}
          onClearTransactionHistory={handleClearTransactionHistory}
          onResetForRealUse={handleResetForRealUse}
        />
      )}

      {/* Printable Receipt Modal */}
      <ReceiptPrintModal
        transaction={printingTx}
        bankProfile={resolvedBankProfile}
        member={
          printingTx
            ? data.members.find((m) => m.id === printingTx.memberId)
            : undefined
        }
        product={
          printingTx
            ? data.products.find((p) => p.id === printingTx.productId)
            : undefined
        }
        onClose={() => setPrintingTx(null)}
      />

      {/* Committee-Only User Account Manager */}
      {userRole === 'COMMITTEE' && (
        <UserManagementModal
          isOpen={isUserMgmtOpen}
          currentUser={authUser}
          members={data.members}
          isSheetConnected={isAnyCloudConnected}
          onSyncUsersToSheet={handleSyncUsersToSheet}
          onClose={() => setIsUserMgmtOpen(false)}
        />
      )}

      {/* Committee-Only Valuation Price Settings Modal */}
      {userRole === 'COMMITTEE' && (
        <ValuationPriceModal
          isOpen={isPriceSettingsOpen}
          products={data.products}
          onSaveAllPrices={handleSaveAllProductPrices}
          onSeedStandardProducts={handleSeedStandardProducts}
          onOpenInventoryCatalog={() => {
            setInventoryInitialSubTab('CATALOG');
            handleSelectNav('inventory');
          }}
          onClose={() => setIsPriceSettingsOpen(false)}
        />
      )}

      {/* Self-Service Password Change Modal (All Authenticated Users) */}
      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        currentUser={authUser}
        onClose={() => setIsChangePasswordOpen(false)}
        onSuccessNotice={(msg) => showNotice('success', msg)}
      />

      {/* Explicit Confirmation Modal for Direct Workspace Mutations */}
      <ConfirmMutationModal
        isOpen={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description || ''}
        affectedDetails={pendingConfirm?.affectedDetails || []}
        confirmLabel={pendingConfirm?.confirmLabel}
        isDanger={pendingConfirm?.isDanger}
        isLoading={isConfirmExecuting}
        onConfirm={executePendingConfirm}
        onCancel={() => {
          if (!isConfirmExecuting) setPendingConfirm(null);
        }}
      />

      {/* Bottom-Right Floating Toast Notification */}
      <div
        className="no-print pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[calc(100vw-2rem)] max-w-md flex-col items-end gap-2 sm:bottom-6 sm:right-6"
        aria-live={statusBanner?.type === 'error' ? 'assertive' : 'polite'}
      >
        <AnimatePresence mode="wait">
          {statusBanner && (
            <motion.div
              key={statusBanner.id}
              role={statusBanner.type === 'error' ? 'alert' : 'status'}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onMouseEnter={() => setIsNoticePaused(true)}
              onMouseLeave={() => setIsNoticePaused(false)}
              className={`pointer-events-auto flex w-full items-start gap-3 rounded-2xl border px-4 py-3.5 text-xs font-medium shadow-[0_14px_34px_-10px_rgba(27,54,93,0.22)] ${
                statusBanner.type === 'error'
                  ? 'border-red-300 bg-red-50 text-red-900'
                  : statusBanner.type === 'warning'
                  ? 'border-amber-300 bg-amber-50 text-amber-950'
                  : statusBanner.type === 'success'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                  : 'border-[#D9CEB8] bg-white text-stone-800'
              }`}
            >
              <span className="mt-0.5 shrink-0" aria-hidden="true">
                {statusBanner.type === 'error' ? (
                  <AlertCircle className="h-4 w-4 text-red-600" />
                ) : statusBanner.type === 'warning' ? (
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                ) : statusBanner.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Info className="h-4 w-4 text-[#1B365D]" />
                )}
              </span>

              <div className="min-w-0 flex-1 space-y-2">
                <p className="leading-relaxed break-words">{statusBanner.message}</p>
                {statusBanner.actionLabel && statusBanner.onAction && (
                  <button
                    type="button"
                    onClick={statusBanner.onAction}
                    className="inline-flex items-center rounded-lg border border-current/25 bg-white/85 px-3 py-1.5 text-xs font-semibold hover:bg-white transition-colors whitespace-nowrap shrink-0"
                  >
                    {statusBanner.actionLabel}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                className="-mr-1 -mt-1 shrink-0 rounded-lg p-1.5 hover:bg-black/5 transition-colors"
                aria-label="ปิดข้อความแจ้งเตือน"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
    </MotionConfig>
  );
}

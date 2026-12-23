import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  Code2,
  Copy,
  Database,
  ExternalLink,
  FileSpreadsheet,
  FolderPlus,
  LogOut,
  RefreshCw,
  Server,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { GoogleSheetsConnection } from '../types/silkBank';
import { DriveSpreadsheetFile } from '../services/googleSheetsService';
import {
  GAS_CODE_GS_TEMPLATE,
  isValidGasWebAppUrl,
} from '../services/gasService';

interface GoogleSignInButtonProps {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  onClick,
  disabled = false,
  label = 'Sign in with Google',
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="gsi-material-button shrink-0"
    >
      <div className="gsi-material-button-content-wrapper">
        <div className="gsi-material-button-icon">
          <svg
            version="1.1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 48 48"
            style={{ display: 'block' }}
          >
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
            <path fill="none" d="M0 0h48v48H0z" />
          </svg>
        </div>
        <span className="gsi-material-button-contents">{label}</span>
      </div>
    </button>
  );
};

interface GoogleDriveSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  // GAS Background props
  gasUrl: string;
  hasServerGasEnv: boolean;
  gasConnected: boolean;
  gasLastSyncedAt: string | null;
  onConnectGas: (url: string) => Promise<void>;
  onPullGas: () => Promise<void>;
  onPushGas: () => Promise<void>;
  onDisconnectGas: () => void;
  // Direct Google Workspace API props
  user: User | null;
  hasToken: boolean;
  isSigningIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  connection: GoogleSheetsConnection | null;
  driveFiles: DriveSpreadsheetFile[];
  isLoadingFiles: boolean;
  isSyncing: boolean;
  onRefreshDriveFiles: () => void;
  onRequestCreateSpreadsheet: (title: string) => void;
  onConnectSpreadsheetId: (spreadsheetId: string) => void;
  onPullFromSheets: () => void;
  onRequestPushToSheets: () => void;
  onToggleAutoSync: () => void;
  onDisconnectSheet: () => void;
  // Data initialization helpers
  onSeedStandardProducts?: () => void;
  onClearTransactionHistory?: () => void;
  onResetForRealUse?: () => void;
}

export const GoogleDriveSyncModal: React.FC<GoogleDriveSyncModalProps> = ({
  isOpen,
  onClose,
  gasUrl,
  hasServerGasEnv,
  gasConnected,
  gasLastSyncedAt,
  onConnectGas,
  onPullGas,
  onPushGas,
  onDisconnectGas,
  user,
  hasToken,
  isSigningIn,
  onSignIn,
  onSignOut,
  connection,
  driveFiles,
  isLoadingFiles,
  isSyncing,
  onRefreshDriveFiles,
  onRequestCreateSpreadsheet,
  onConnectSpreadsheetId,
  onPullFromSheets,
  onRequestPushToSheets,
  onToggleAutoSync,
  onDisconnectSheet,
  onSeedStandardProducts,
  onClearTransactionHistory,
  onResetForRealUse,
}) => {
  const [modeTab, setModeTab] = useState<'GAS' | 'OAUTH'>('GAS');
  const [gasInput, setGasInput] = useState(gasUrl);
  const [showCodeGs, setShowCodeGs] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [newTitle, setNewTitle] = useState(
    'ธนาคารไหม ชุมชนบ้านวังหินซา (Silk Bank DB)'
  );
  const [manualInput, setManualInput] = useState('');

  useEffect(() => {
    if (isOpen) {
      setGasInput(gasUrl);
    }
  }, [gasUrl, isOpen]);

  if (!isOpen) return null;

  const trimmedGasInput = gasInput.trim();
  const isSpreadsheetLinkInGasBox =
    trimmedGasInput.includes('docs.google.com/spreadsheets');
  const isInvalidGasFormat =
    Boolean(trimmedGasInput) &&
    !isSpreadsheetLinkInGasBox &&
    !isValidGasWebAppUrl(trimmedGasInput);

  const extractSpreadsheetId = (input: string) => {
    const trimmed = input.trim();
    const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    return match ? match[1] : trimmed;
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(GAS_CODE_GS_TEMPLATE);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#E6DEC8] bg-white shadow-xl">
        <div className="silk-khit-trim" aria-hidden="true" />
        <div className="p-6">
          <div className="flex items-start justify-between gap-4 border-b border-[#E6DEC8] pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E6DEC8] bg-[#FCF9F2] text-[#1B365D]">
                <Server className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-[#1B365D]">
                  เชื่อมต่อฐานข้อมูลคลาวด์ (Google Sheets)
                </h3>
                <p className="text-xs text-stone-500">
                  เชื่อมต่อฐานข้อมูลกลางเพื่อให้คณะกรรมการและเจ้าหน้าที่ใช้งานข้อมูลร่วมกันได้ทุกอุปกรณ์
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Mode Tabs: GAS Background vs Direct OAuth */}
          <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-[#F4EFE4] p-1">
            <button
              type="button"
              onClick={() => setModeTab('GAS')}
              className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                modeTab === 'GAS'
                  ? 'bg-white text-[#1B365D] shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              เชื่อมต่อผ่าน Google Apps Script
            </button>
            <button
              type="button"
              onClick={() => setModeTab('OAUTH')}
              className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                modeTab === 'OAUTH'
                  ? 'bg-white text-[#1B365D] shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              เชื่อมต่อผ่าน Google Drive / Sheets API
            </button>
          </div>

          {/* TAB 1: GAS Background Sync */}
          {modeTab === 'GAS' && (
            <div className="mt-5 space-y-4">
              {gasConnected ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#166534]">
                        เชื่อมต่อฐานข้อมูล Google Sheets สำเร็จ
                      </p>
                      <p className="mt-0.5 text-xs text-stone-600">
                        {hasServerGasEnv && !gasUrl
                          ? 'เชื่อมต่อผ่านการตั้งค่าฐานข้อมูลกลางของระบบเรียบร้อยแล้ว'
                          : `URL: ${gasUrl}`}
                      </p>
                      {gasLastSyncedAt && (
                        <p className="mt-1 text-xs text-stone-500">
                          อัปเดตข้อมูลล่าสุด:{' '}
                          {new Date(gasLastSyncedAt).toLocaleString('th-TH')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-emerald-200/70">
                    <button
                      type="button"
                      onClick={onPullGas}
                      disabled={isSyncing}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D9CEB8] bg-white px-3.5 py-2 text-xs font-medium text-[#1B365D] hover:bg-[#FCF9F2] disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          isSyncing ? 'animate-spin' : ''
                        }`}
                      />
                      ดึงข้อมูลล่าสุดจาก Sheets
                    </button>
                    <button
                      type="button"
                      onClick={onPushGas}
                      disabled={isSyncing}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1B365D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#142947] disabled:opacity-50"
                    >
                      <Cloud className="h-3.5 w-3.5" />
                      ส่งข้อมูลทั้งหมดลง Google Sheet
                    </button>
                    {gasUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          onDisconnectGas();
                          setGasInput('');
                        }}
                        className="ml-auto text-xs font-medium text-stone-500 hover:text-red-700 underline"
                      >
                        ยกเลิกการเชื่อมต่อ
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-[#E6DEC8] bg-[#FCF9F2] p-4 space-y-3">
                  <div>
                    <p className="text-sm font-semibold text-[#1B365D]">
                      วาง Web App URL จาก Google Apps Script
                    </p>
                    <p className="mt-0.5 text-xs text-stone-600">
                      เมื่อเชื่อมต่อแล้ว ระบบจะบันทึกและปรับปรุงข้อมูลลง Google Sheets
                      ทุกครั้งที่ทำรายการ ทำให้ทีมงานทุกเครื่องเห็นข้อมูลตรงกันโดยไม่ต้องตั้งค่าซ้ำ
                    </p>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="url"
                      value={gasInput}
                      onChange={(e) => setGasInput(e.target.value)}
                      placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                      className="min-h-[42px] flex-1 rounded-lg border border-[#D9CEB8] bg-white px-3 font-mono text-xs text-stone-900 focus:border-[#1B365D] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => onConnectGas(gasInput)}
                      disabled={
                        !trimmedGasInput ||
                        isSpreadsheetLinkInGasBox ||
                        isInvalidGasFormat ||
                        isSyncing
                      }
                      className="min-h-[42px] rounded-lg bg-[#1B365D] px-4 py-2 text-xs font-medium text-white hover:bg-[#142947] disabled:opacity-50 whitespace-nowrap"
                    >
                      {isSyncing ? 'กำลังเชื่อมต่อ...' : 'เชื่อมต่อและซิงค์ข้อมูล'}
                    </button>
                  </div>

                  {isSpreadsheetLinkInGasBox && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <div>
                        ลิงก์นี้เป็นลิงก์ของหน้า Google Sheet โดยตรง (ไม่ใช่ Web App URL ของ Google Apps Script)
                        หากต้องการเชื่อมด้วยสเปรดชีตโดยตรง ให้เลือกแท็บ{' '}
                        <button
                          type="button"
                          onClick={() => setModeTab('OAUTH')}
                          className="font-semibold underline text-[#1B365D]"
                        >
                          เชื่อมต่อผ่าน Google Drive / Sheets API
                        </button>{' '}
                        หรือคัดลอกลิงก์จาก Deploy &gt; Web app (`/exec`) มาวางที่นี่
                      </div>
                    </div>
                  )}

                  {isInvalidGasFormat && (
                    <p className="text-xs text-red-700">
                      รูปแบบ URL ไม่ถูกต้อง ต้องเป็นลิงก์ Google Apps Script Web App ที่ลงท้ายด้วย{' '}
                      <span className="font-mono">/exec</span> (เช่น{' '}
                      <span className="font-mono">https://script.google.com/macros/s/.../exec</span>)
                    </p>
                  )}
                </div>
              )}

              {/* Ready-to-use Code.gs helper */}
              <div className="rounded-lg border border-[#E6DEC8] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#1B365D]">
                    <Code2 className="h-4 w-4 text-[#B87A14]" />
                    <span>คู่มือเชื่อมต่อสคริปต์ Google Apps Script บน Google Sheet</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-[#D9CEB8] bg-[#FCF9F2] px-2.5 py-1 text-xs font-medium text-[#1B365D] hover:bg-[#F3ECE0]"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#166534]" />
                          คัดลอกแล้ว
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          คัดลอกสคริปต์
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCodeGs((v) => !v)}
                      className="text-xs font-medium text-[#88294B] hover:underline"
                    >
                      {showCodeGs ? 'ซ่อนสคริปต์' : 'ดูสคริปต์'}
                    </button>
                  </div>
                </div>

                <ol className="mt-2.5 list-decimal pl-5 space-y-1 text-xs text-stone-600">
                  <li>
                    เปิด Google Sheet เปล่าบน Google Drive → เมนู{' '}
                    <strong>ส่วนขยาย (Extensions) → Apps Script</strong>
                  </li>
                  <li>
                    ลบโค้ดเดิมออกแล้ววางสคริปต์ที่คัดลอก{' '}
                    (รองรับ 8 แท็บ รวมถึงแท็บ <strong>BankProfile</strong>{' '}
                    สำหรับเก็บข้อมูลธนาคาร/ตราสัญลักษณ์ และแท็บ <strong>Users</strong>{' '}
                    สำหรับเก็บข้อมูลบัญชีผู้ใช้แบบเข้ารหัส)
                  </li>
                  <li>
                    กด <strong>ทำให้ใช้งานได้ (Deploy) → รายการใหม่ (New deployment)</strong>{' '}
                    เลือกประเภท <strong>เว็บแอป (Web app)</strong> ตั้งสิทธิ์เป็น{' '}
                    <strong>ทุกคน (Anyone)</strong> แล้วนำ URL ที่ได้มาวางด้านบน{' '}
                    <span className="text-stone-500">
                      (หากเคยติดตั้งไว้ก่อนหน้า ให้วางโค้ดใหม่แล้วกด Deploy → จัดการการทำให้ใช้งานได้ → แก้ไข → เวอร์ชันใหม่)
                    </span>
                  </li>
                </ol>

                {showCodeGs && (
                  <pre className="mt-3 max-h-56 overflow-auto rounded-lg border border-stone-200 bg-stone-900 p-3 font-mono text-[11px] leading-relaxed text-stone-100">
                    {GAS_CODE_GS_TEMPLATE}
                  </pre>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Direct Google Workspace OAuth */}
          {modeTab === 'OAUTH' && (
            <div className="mt-5 space-y-5">
              {/* Account Section */}
              <div className="rounded-lg border border-[#E6DEC8] bg-[#FCF9F2] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-stone-500">
                      บัญชี Google Workspace (สำหรับผู้ดูแลระบบ)
                    </p>
                    {user && hasToken ? (
                      <p className="mt-0.5 text-sm font-medium text-stone-900">
                        {user.displayName || user.email}{' '}
                        <span className="text-xs font-normal text-stone-500">
                          · {user.email}
                        </span>
                      </p>
                    ) : (
                      <p className="mt-0.5 text-sm text-stone-600">
                        เข้าสู่ระบบเพื่อสร้างหรือเลือกไฟล์สเปรดชีตบน Google Drive
                      </p>
                    )}
                  </div>

                  {user && hasToken ? (
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 whitespace-nowrap"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      ออกจากระบบ Google
                    </button>
                  ) : (
                    <GoogleSignInButton
                      onClick={onSignIn}
                      disabled={isSigningIn}
                      label={
                        isSigningIn
                          ? 'กำลังเข้าสู่ระบบ...'
                          : 'Sign in with Google'
                      }
                    />
                  )}
                </div>
              </div>

              {!hasToken && connection && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 space-y-2">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <div className="text-xs text-amber-950 space-y-1">
                      <p className="font-semibold">
                        พบการเชื่อมต่อสเปรดชีตเดิม: {connection.spreadsheetTitle}
                      </p>
                      <p className="text-amber-900/90">
                        เซสชันบัญชี Google หมดอายุหลังรีเฟรชหน้าเว็บ กรุณากด{' '}
                        <strong>Sign in with Google</strong> ด้านบนอีกครั้งเพื่อให้ระบบบันทึกข้อมูลลง Google Sheets ได้ตามปกติ
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {hasToken && (
                <>
                  {connection ? (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-medium text-[#166534]">
                            สเปรดชีตที่เชื่อมต่ออยู่
                          </p>
                          <h4 className="mt-0.5 text-base font-semibold text-stone-900">
                            {connection.spreadsheetTitle}
                          </h4>
                          <p className="mt-0.5 font-mono text-xs text-stone-500">
                            ID: {connection.spreadsheetId}
                          </p>
                          {connection.lastSyncedAt && (
                            <p className="mt-1 text-xs text-stone-600">
                              ซิงค์ล่าสุด:{' '}
                              {new Date(connection.lastSyncedAt).toLocaleString(
                                'th-TH'
                              )}
                            </p>
                          )}
                        </div>
                        <a
                          href={connection.spreadsheetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50 whitespace-nowrap"
                        >
                          เปิดใน Google Sheets
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-emerald-200/70">
                        <button
                          type="button"
                          onClick={onPullFromSheets}
                          disabled={isSyncing}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-50 whitespace-nowrap"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${
                              isSyncing ? 'animate-spin' : ''
                            }`}
                          />
                          ดึงข้อมูลล่าสุดจาก Sheets
                        </button>
                        <button
                          type="button"
                          onClick={onRequestPushToSheets}
                          disabled={isSyncing}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1B365D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#142947] disabled:opacity-50 whitespace-nowrap"
                        >
                          <Cloud className="h-3.5 w-3.5" />
                          อัปเดตข้อมูลทั้งหมดลง Sheets
                        </button>
                        <button
                          type="button"
                          onClick={onToggleAutoSync}
                          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap ${
                            connection.autoSyncEnabled
                              ? 'border-emerald-300 bg-emerald-100/70 text-emerald-900'
                              : 'border-stone-300 bg-white text-stone-600'
                          }`}
                        >
                          ซิงค์ข้อมูลตามกำหนดเวลา (30 วินาที):{' '}
                          {connection.autoSyncEnabled ? 'เปิดอยู่' : 'ปิด'}
                        </button>
                        <button
                          type="button"
                          onClick={onDisconnectSheet}
                          className="ml-auto text-xs font-medium text-stone-500 hover:text-red-700 underline"
                        >
                          เปลี่ยนไฟล์สเปรดชีต
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="rounded-lg border border-[#E6DEC8] p-4">
                        <div className="flex items-center gap-2 text-sm font-semibold text-[#1B365D]">
                          <FolderPlus className="h-4 w-4 text-[#B87A14]" />
                          สร้างฐานข้อมูลใหม่บน Google Drive
                        </div>
                        <p className="mt-1 text-xs text-stone-500">
                          ระบบจะสร้างไฟล์ Google Sheets พร้อมโครงสร้าง 8 แท็บ
                          (รวมแท็บ BankProfile และแท็บ Users) และข้อมูลชุมชนเริ่มต้น
                        </p>
                        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            value={newTitle}
                            onChange={(e) => setNewTitle(e.target.value)}
                            placeholder="ชื่อไฟล์ Google Sheets"
                            className="min-h-[40px] flex-1 rounded-lg border border-stone-300 px-3 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onRequestCreateSpreadsheet(newTitle)
                            }
                            disabled={isSyncing || !newTitle.trim()}
                            className="min-h-[40px] rounded-lg bg-[#1B365D] px-4 py-2 text-sm font-medium text-white hover:bg-[#142947] disabled:opacity-50 whitespace-nowrap"
                          >
                            สร้างไฟล์บน Drive
                          </button>
                        </div>
                      </div>

                      <div className="rounded-lg border border-[#E6DEC8] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm font-semibold text-[#1B365D]">
                            <FileSpreadsheet className="h-4 w-4 text-[#B87A14]" />
                            เลือกไฟล์ Google Sheets ที่มีอยู่ใน Drive
                          </div>
                          <button
                            type="button"
                            onClick={onRefreshDriveFiles}
                            disabled={isLoadingFiles}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#1B365D] hover:underline"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${
                                isLoadingFiles ? 'animate-spin' : ''
                              }`}
                            />
                            รีเฟรชรายการ
                          </button>
                        </div>

                        {driveFiles.length > 0 ? (
                          <div className="mt-3 max-h-40 divide-y divide-stone-100 overflow-y-auto rounded-lg border border-stone-200">
                            {driveFiles.map((file) => (
                              <div
                                key={file.id}
                                className="flex items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-stone-50"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-stone-900">
                                    {file.name}
                                  </p>
                                  <p className="truncate font-mono text-xs text-stone-400">
                                    {file.id}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onConnectSpreadsheetId(file.id)
                                  }
                                  className="rounded-md border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-stone-800 hover:bg-stone-100 whitespace-nowrap"
                                >
                                  เชื่อมต่อ
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="mt-2 text-xs text-stone-500">
                            {isLoadingFiles
                              ? 'กำลังค้นหาไฟล์จาก Google Drive...'
                              : 'ยังไม่มีไฟล์ที่แอปสร้างไว้ใน Google Drive คุณสามารถสร้างไฟล์ใหม่ด้านบน หรือระบุ Spreadsheet ID ด้านล่าง'}
                          </p>
                        )}

                        <div className="mt-3 border-t border-stone-100 pt-3">
                          <label className="block text-xs font-medium text-stone-600">
                            หรือวางลิงก์ / Spreadsheet ID โดยตรง
                          </label>
                          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                            <input
                              type="text"
                              value={manualInput}
                              onChange={(e) => setManualInput(e.target.value)}
                              placeholder="https://docs.google.com/spreadsheets/d/..."
                              className="min-h-[40px] flex-1 rounded-lg border border-stone-300 px-3 font-mono text-xs text-stone-900 focus:border-[#1B365D] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                onConnectSpreadsheetId(
                                  extractSpreadsheetId(manualInput)
                                )
                              }
                              disabled={!manualInput.trim() || isSyncing}
                              className="min-h-[40px] rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-50 whitespace-nowrap"
                            >
                              เชื่อมต่อด้วย ID
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Catalog & Database Maintenance Utilities */}
          {(onSeedStandardProducts ||
            onClearTransactionHistory ||
            onResetForRealUse) && (
            <div className="mt-5 rounded-xl border border-[#E6DEC8] bg-[#FCF9F2] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1B365D]">
                <Database className="h-4 w-4 text-[#B87A14]" />
                <span>เครื่องมือจัดการมาตรฐานเส้นไหมและฐานข้อมูล</span>
              </div>
              <p className="mt-1 text-xs text-stone-600">
                เติมรายการประเภท/เกรดเส้นไหมมาตรฐานกรมหม่อนไหม 6 เกรด ล้างเฉพาะประวัติรายการโดยคงรายชื่อสมาชิกไว้ หรือล้างข้อมูลทั้งหมดเพื่อเริ่มต้นใหม่ (ซิงค์ลง Google Sheets ที่เชื่อมต่ออยู่ด้วย)
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {onSeedStandardProducts && (
                  <button
                    type="button"
                    onClick={onSeedStandardProducts}
                    disabled={isSyncing}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#1B365D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#142947] disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#F4D58D]" />
                    เติมประเภท/เกรดเส้นไหมมาตรฐาน (6 เกรด)
                  </button>
                )}
                {onClearTransactionHistory && (
                  <button
                    type="button"
                    onClick={onClearTransactionHistory}
                    disabled={isSyncing}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-400 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-950 hover:bg-amber-100 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-amber-700" />
                    ล้างประวัติรายการและสต็อก (คงสมาชิก)
                  </button>
                )}
                {onResetForRealUse && (
                  <button
                    type="button"
                    onClick={onResetForRealUse}
                    disabled={isSyncing}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-50 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    ล้างข้อมูลทั้งหมด (รวมสมาชิก)
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

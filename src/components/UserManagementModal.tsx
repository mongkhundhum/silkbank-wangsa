import React, { useCallback, useEffect, useState } from 'react';
import { Cloud, Plus, RefreshCw, Trash2, Users, X } from 'lucide-react';
import {
  AuthUser,
  ManagedAccount,
  Member,
  UserRole,
} from '../types/silkBank';
import {
  createManagedAccount,
  deleteManagedAccount,
  fetchManagedAccounts,
} from '../services/roleAuthService';
import { formatThaiDate } from '../utils/analytics';

interface UserManagementModalProps {
  isOpen: boolean;
  currentUser: AuthUser;
  members: Member[];
  isSheetConnected?: boolean;
  onSyncUsersToSheet?: (mode: 'merge' | 'push') => Promise<{
    userCount: number;
    addedFromSheet: number;
    hasUsersTab?: boolean;
  } | null>;
  onClose: () => void;
}

const ROLE_THAI: Record<UserRole, string> = {
  COMMITTEE: 'กรรมการกลุ่ม / ผู้ดูแลคลัง',
  SERICULTURE_OFFICER: 'เจ้าหน้าที่กรมหม่อนไหม',
  MEMBER: 'สมาชิกธนาคารไหม',
};

export const UserManagementModal: React.FC<UserManagementModalProps> = ({
  isOpen,
  currentUser,
  members,
  isSheetConnected = false,
  onSyncUsersToSheet,
  onClose,
}) => {
  const [accounts, setAccounts] = useState<ManagedAccount[]>([]);
  const [hasGasConfigured, setHasGasConfigured] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [role, setRole] = useState<UserRole>('MEMBER');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [memberCode, setMemberCode] = useState('');

  const loadAccounts = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchManagedAccounts();
      setAccounts(res.users);
      setHasGasConfigured(res.hasGasConfigured);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'โหลดรายการบัญชีผู้ใช้ไม่สำเร็จ'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadAccounts();
    }
  }, [isOpen, loadAccounts]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isSheetBacked = isSheetConnected || hasGasConfigured;

  const handleSelectMemberBind = (code: string) => {
    setMemberCode(code);
    if (code) {
      const found = members.find((m) => m.memberCode === code);
      if (found) {
        if (!username) setUsername(code.toLowerCase());
        if (!displayName) setDisplayName(found.fullName);
      }
    }
  };

  const handleManualSheetSync = async () => {
    if (!onSyncUsersToSheet) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSyncingSheet(true);
    try {
      const result = await onSyncUsersToSheet('merge');
      await loadAccounts();
      if (result) {
        if (result.hasUsersTab === false) {
          setSuccessMsg(
            `ส่งข้อมูลผู้ใช้ ${result.userCount} บัญชีไปยังแท็บ Users แล้ว (กรุณาอัปเดตโค้ด Code.gs และ Deploy เวอร์ชันใหม่เพื่อให้โหลดบัญชีอัตโนมัติเมื่อรีสตาร์ตระบบ)`
          );
        } else {
          setSuccessMsg(
            result.addedFromSheet > 0
              ? `ซิงค์แท็บ Users สำเร็จ (ดึงเพิ่มจาก Sheet ${result.addedFromSheet} บัญชี · รวม ${result.userCount} บัญชี)`
              : `ซิงค์แท็บ Users ลง Google Sheet เรียบร้อย (${result.userCount} บัญชี)`
          );
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ซิงค์แท็บ Users กับ Google Sheet ไม่สำเร็จ'
      );
    } finally {
      setIsSyncingSheet(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSaving(true);
    try {
      const res = await createManagedAccount({
        role,
        username: username.trim(),
        displayName: displayName.trim() || username.trim(),
        password,
        memberCode: role === 'MEMBER' && memberCode ? memberCode : undefined,
      });
      setAccounts((prev) => [...prev, res.user]);
      setUsername('');
      setDisplayName('');
      setPassword('');
      setMemberCode('');

      let sheetSynced = res.sheetSynced;
      if (!sheetSynced && onSyncUsersToSheet && isSheetConnected) {
        try {
          await onSyncUsersToSheet('push');
          sheetSynced = true;
        } catch {
          // keep local creation message with warning
        }
      }

      setSuccessMsg(
        sheetSynced
          ? `สร้างบัญชี "${res.user.displayName}" และบันทึกลงแท็บ Users ใน Google Sheet แล้ว`
          : res.sheetSyncError
          ? `สร้างบัญชี "${res.user.displayName}" ในระบบแล้ว แต่ซิงค์แท็บ Users ไม่สำเร็จ: ${res.sheetSyncError}`
          : `สร้างบัญชี "${res.user.displayName}" สำเร็จ`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'สร้างบัญชีผู้ใช้ไม่สำเร็จ'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (acc: ManagedAccount) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await deleteManagedAccount(acc.id);
      setAccounts((prev) => prev.filter((a) => a.id !== acc.id));

      let sheetSynced = res.sheetSynced;
      if (!sheetSynced && onSyncUsersToSheet && isSheetConnected) {
        try {
          await onSyncUsersToSheet('push');
          sheetSynced = true;
        } catch {
          // ignore
        }
      }

      setSuccessMsg(
        sheetSynced
          ? `ลบบัญชี "${acc.username}" และอัปเดตแท็บ Users ใน Google Sheet แล้ว`
          : `ลบบัญชี "${acc.username}" เรียบร้อยแล้ว`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ลบบัญชีไม่สำเร็จ');
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[calc(100vh-2rem)] w-full max-w-2xl flex-col rounded-3xl border border-[#E6DEC8] bg-white shadow-xl overflow-hidden">
        <div className="silk-khit-trim shrink-0" aria-hidden="true" />
        <div className="flex shrink-0 items-center justify-between border-b border-[#E6DEC8] bg-white px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-[#1B365D]" />
            <div>
              <h3 className="text-base font-bold text-[#1B365D]">
                จัดการบัญชีผู้ใช้งานแยกตามสิทธิ์ (Login Accounts)
              </h3>
              <p className="text-xs text-stone-500">
                สร้างบัญชีเข้าใช้งานให้กรรมการกลุ่ม เจ้าหน้าที่กรมหม่อนไหม และสมาชิกธนาคารไหม
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-800 transition-colors"
            aria-label="ปิดหน้าต่าง"
            title="ปิดหน้าต่าง (Esc)"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Users Sheet Persistence Status Banner */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs ${
              isSheetBacked
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                : 'border-amber-200 bg-amber-50/80 text-amber-950'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <Cloud
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  isSheetBacked ? 'text-emerald-700' : 'text-amber-700'
                }`}
              />
              <div>
                <p className="font-semibold">
                  {isSheetBacked
                    ? 'สำรองบัญชีลงแท็บ "Users" บน Google Sheet อัตโนมัติ'
                    : 'ยังไม่ได้เชื่อมต่อ Google Sheet — บัญชียังเก็บเฉพาะบนเซิร์ฟเวอร์ชั่วคราว'}
                </p>
                <p className="mt-0.5 text-[11px] opacity-85">
                  {isSheetBacked
                    ? 'รหัสผ่านถูกเข้ารหัสแบบ Hash บนเซิร์ฟเวอร์ก่อนบันทึกลงแท็บ Users (ไม่เก็บรหัสผ่านจริงในชีต)'
                    : 'แนะนำให้เชื่อมต่อ GAS Web App หรือ Google Sheets ในเมนู "ตั้งค่าฐานข้อมูลเบื้องหลัง" เพื่อป้องกันข้อมูลบัญชีหายเมื่อเซิร์ฟเวอร์รีสตาร์ต'}
                </p>
              </div>
            </div>
            {isSheetBacked && onSyncUsersToSheet && (
              <button
                type="button"
                onClick={handleManualSheetSync}
                disabled={isSyncingSheet}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-50 disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`}
                />
                <span>ซิงค์แท็บ Users ทันที</span>
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
              {successMsg}
            </div>
          )}

          {/* Create Account Form */}
          <form
            onSubmit={handleCreate}
            className="rounded-2xl border border-[#E6DEC8] bg-[#FCF9F2] p-4 space-y-3"
          >
            <p className="text-xs font-semibold text-[#1B365D]">
              เพิ่มบัญชีผู้ใช้งานใหม่
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  สิทธิ์การใช้งาน (Role)
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="mt-1 min-h-[38px] w-full rounded-xl border border-[#D9CEB8] bg-white px-2.5 text-xs font-medium"
                >
                  <option value="MEMBER">สมาชิกธนาคารไหม (ดูสมุดบัญชีตนเอง)</option>
                  <option value="SERICULTURE_OFFICER">
                    เจ้าหน้าที่กรมหม่อนไหม (รายงาน & Traceability)
                  </option>
                  <option value="COMMITTEE">
                    กรรมการกลุ่ม / ผู้ดูแลคลัง (สิทธิ์เต็ม)
                  </option>
                </select>
              </div>

              {role === 'MEMBER' ? (
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    ผูกกับรหัสสมาชิก (เพื่อเปิดสมุดบัญชีตนเอง)
                  </label>
                  <select
                    value={memberCode}
                    onChange={(e) => handleSelectMemberBind(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-xl border border-[#D9CEB8] bg-white px-2.5 text-xs"
                  >
                    <option value="">-- ไม่ระบุ / ดูภาพรวมสมาชิก --</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.memberCode}>
                        {m.memberCode} · {m.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    ชื่อที่แสดงในระบบ
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="เช่น นางสมศรี (กรมหม่อนไหม)"
                    className="mt-1 min-h-[38px] w-full rounded-xl border border-[#D9CEB8] bg-white px-3 text-xs"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  ชื่อผู้ใช้ (Username)
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="เช่น whs-001"
                  className="mt-1 min-h-[38px] w-full rounded-xl border border-[#D9CEB8] bg-white px-3 text-xs"
                />
              </div>

              {role === 'MEMBER' && (
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    ชื่อที่แสดง
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="ชื่อสมาชิก"
                    className="mt-1 min-h-[38px] w-full rounded-xl border border-[#D9CEB8] bg-white px-3 text-xs"
                  />
                </div>
              )}

              <div className={role === 'MEMBER' ? '' : 'sm:col-span-2'}>
                <label className="block text-xs font-medium text-stone-700">
                  รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="กำหนดรหัสผ่าน"
                  className="mt-1 min-h-[38px] w-full rounded-xl border border-[#D9CEB8] bg-white px-3 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#142947] disabled:opacity-60 transition-colors"
              >
                <Plus className="h-3.5 w-3.5 text-[#F4D58D]" />
                <span>{isSaving ? 'กำลังสร้าง...' : 'เพิ่มบัญชีผู้ใช้'}</span>
              </button>
            </div>
          </form>

          {/* Existing Accounts Table */}
          <div>
            <p className="text-xs font-semibold text-stone-700 mb-2">
              บัญชีที่ลงทะเบียนในระบบ ({accounts.length} บัญชี)
            </p>
            <div className="max-h-[260px] overflow-y-auto rounded-2xl border border-[#E6DEC8] divide-y divide-stone-100">
              {isLoading ? (
                <p className="py-6 text-center text-xs text-stone-500">
                  กำลังโหลดรายการบัญชี...
                </p>
              ) : accounts.length === 0 ? (
                <p className="py-6 text-center text-xs text-stone-500">
                  ยังไม่มีบัญชีที่บันทึกไว้ (กำลังเข้าใช้งานผ่านรหัสผ่านสภาพแวดล้อม)
                </p>
              ) : (
                accounts.map((acc) => {
                  const isSelf = acc.id === currentUser.id;
                  return (
                    <div
                      key={acc.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-stone-900">
                          {acc.displayName}{' '}
                          <span className="font-mono text-[11px] font-normal text-stone-500">
                            ({acc.username})
                          </span>
                          {isSelf && (
                            <span className="ml-1.5 text-[10px] font-semibold text-emerald-700">
                              · กำลังใช้งาน
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-stone-600">
                          {ROLE_THAI[acc.role]}
                          {acc.memberCode ? ` · รหัสสมาชิก ${acc.memberCode}` : ''} · สร้างเมื่อ{' '}
                          {formatThaiDate(acc.createdAt.slice(0, 10))}
                        </p>
                      </div>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => handleDelete(acc)}
                          className="rounded-xl p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-700 transition-colors"
                          title="ลบบัญชีนี้"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end border-t border-[#E6DEC8] bg-[#FCF9F2] px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-xl border border-[#D9CEB8] bg-white px-4 py-1.5 text-xs font-semibold text-[#1B365D] hover:bg-[#F3ECE0] transition-colors"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
};

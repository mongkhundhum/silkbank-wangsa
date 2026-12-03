import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, X } from 'lucide-react';
import { AuthUser } from '../types/silkBank';
import { changeOwnPassword } from '../services/roleAuthService';

interface ChangePasswordModalProps {
  isOpen: boolean;
  currentUser: AuthUser;
  onClose: () => void;
  onSuccessNotice?: (message: string) => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  isOpen,
  currentUser,
  onClose,
  onSuccessNotice,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowPasswords(false);
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const isEnvQuickAccount = currentUser.id.startsWith('env-');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (isEnvQuickAccount) return;

    if (!currentPassword) {
      setErrorMsg('กรุณากรอกรหัสผ่านเดิม');
      return;
    }
    if (newPassword.length < 6) {
      setErrorMsg('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('ยืนยันรหัสผ่านใหม่ไม่ตรงกัน');
      return;
    }
    if (currentPassword === newPassword) {
      setErrorMsg('รหัสผ่านใหม่ต้องแตกต่างจากรหัสผ่านเดิม');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await changeOwnPassword({ currentPassword, newPassword });
      const msg = res.sheetSynced
        ? 'เปลี่ยนรหัสผ่านสำเร็จ และซิงค์ไปยังฐานข้อมูล Google Sheet แล้ว'
        : 'เปลี่ยนรหัสผ่านในระบบเรียบร้อยแล้ว';
      setSuccessMsg(msg);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      if (onSuccessNotice) {
        onSuccessNotice(msg);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เปลี่ยนรหัสผ่านไม่สำเร็จ');
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-stone-900/50 backdrop-blur-[2px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="my-auto w-full max-w-md overflow-hidden rounded-3xl border border-[#E6DEC8] bg-white shadow-2xl">
        <div className="silk-khit-trim" aria-hidden="true" />
        <div className="p-6">
          <div className="flex items-start justify-between gap-3 border-b border-[#E6DEC8] pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FCF9F2] border border-[#E6DEC8]">
                <KeyRound className="h-4 w-4 text-[#B87A14]" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#1B365D]">
                  เปลี่ยนรหัสผ่านบัญชีของฉัน
                </h3>
                <p className="text-xs text-stone-500">
                  @{currentUser.username} · {currentUser.displayName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {isEnvQuickAccount ? (
            <div className="mt-4 space-y-4">
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 leading-relaxed">
                คุณกำลังเข้าสู่ระบบด้วย <strong>รหัสผ่านด่วนกลางของระบบ</strong>{' '}
                จึงไม่สามารถเปลี่ยนรหัสผ่านจากหน้านี้ได้ กรุณาให้กรรมการสร้างบัญชีส่วนตัวให้ในเมนูจัดการบัญชีผู้ใช้
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] rounded-xl bg-[#1B365D] px-5 text-xs font-medium text-white hover:bg-[#142947]"
                >
                  ปิดหน้าต่าง
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  รหัสผ่านเดิม
                </label>
                <div className="relative mt-1">
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่านปัจจุบัน"
                    className="min-h-[40px] w-full rounded-xl border border-stone-300 px-3 pr-10 text-sm focus:border-[#1B365D] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                    aria-label={showPasswords ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  >
                    {showPasswords ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700">
                  รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="ตั้งรหัสผ่านใหม่"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-stone-300 px-3 text-sm focus:border-[#1B365D] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700">
                  ยืนยันรหัสผ่านใหม่อีกครั้ง
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-stone-300 px-3 text-sm focus:border-[#1B365D] focus:outline-none"
                />
              </div>

              {errorMsg && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {errorMsg}
                </p>
              )}

              {successMsg && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-[#E6DEC8] pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="min-h-[40px] rounded-xl border border-stone-300 bg-white px-4 text-xs font-medium text-stone-700 hover:bg-stone-50"
                >
                  ปิด
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1B365D] px-5 text-xs font-medium text-white shadow-xs hover:bg-[#142947] disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  บันทึกรหัสผ่านใหม่
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

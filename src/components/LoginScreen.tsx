import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  CloudDownload,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { AuthStatus, AuthUser, UserRole } from '../types/silkBank';
import { DEFAULT_BANK_EMBLEM_SRC, DEFAULT_BANK_PROFILE } from '../data/wangHinSaSeed';
import { sanitizeMemberPhotoUrl } from '../utils/imageHelper';
import {
  getSavedGasUrl,
  isValidGasWebAppUrl,
  saveGasUrl,
} from '../services/gasService';
import {
  loginWithRole,
  restoreAdminFromGas,
  setupFirstCommitteeAdmin,
} from '../services/roleAuthService';

interface LoginScreenProps {
  authStatus: AuthStatus;
  onAuthenticated: (user: AuthUser) => void;
  onRefreshStatus: () => Promise<void>;
}

const ROLE_CARDS: Array<{
  role: UserRole;
  title: string;
  shortTitle: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    role: 'COMMITTEE',
    title: 'กรรมการกลุ่ม / ผู้ดูแลคลัง',
    shortTitle: 'กรรมการกลุ่ม',
    desc: 'บันทึกธุรกรรมรับ-จ่าย-ยืม จัดการสต็อก สมาชิก ออกบัตร และตั้งค่าฐานข้อมูล',
    icon: ShieldCheck,
  },
  {
    role: 'SERICULTURE_OFFICER',
    title: 'เจ้าหน้าที่กรมหม่อนไหม',
    shortTitle: 'กรมหม่อนไหม',
    desc: 'ดูภาพรวมเศรษฐกิจ ตรวจสอบย้อนกลับ GI และพิมพ์/ส่งออกรายงานราชการ',
    icon: Award,
  },
  {
    role: 'MEMBER',
    title: 'สมาชิกธนาคารไหม',
    shortTitle: 'สมาชิก',
    desc: 'ดูสมุดบัญชีรายบุคคล พิมพ์บัตรสมาชิก QR Code และตรวจสอบยอดคงเหลือ',
    icon: Users,
  },
];

export const LoginScreen: React.FC<LoginScreenProps> = ({
  authStatus,
  onAuthenticated,
  onRefreshStatus,
}) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>('COMMITTEE');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [memberCodeHint, setMemberCodeHint] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [emblemError, setEmblemError] = useState(false);
  const [showGasRestore, setShowGasRestore] = useState(false);
  const [gasUrlInput, setGasUrlInput] = useState(() => getSavedGasUrl());
  const [isRestoringGas, setIsRestoringGas] = useState(false);
  const [restoreSuccessMsg, setRestoreSuccessMsg] = useState<string | null>(null);

  const activeRoleMeta =
    ROLE_CARDS.find((r) => r.role === selectedRole) || ROLE_CARDS[0];

  const handleRestoreFromGas = async (useConfiguredOnly = false) => {
    setErrorMsg(null);
    setRestoreSuccessMsg(null);
    const trimmed = useConfiguredOnly ? '' : gasUrlInput.trim();
    if (!useConfiguredOnly && !trimmed && !authStatus.hasGasPersistence) {
      setErrorMsg('กรุณาวางลิงก์ GAS Web App URL (ลงท้ายด้วย /exec)');
      return;
    }
    if (trimmed && !isValidGasWebAppUrl(trimmed)) {
      setErrorMsg(
        'รูปแบบลิงก์ GAS Web App URL ไม่ถูกต้อง (ต้องขึ้นต้นด้วย https://script.google.com/macros/s/.../exec)'
      );
      return;
    }

    setIsRestoringGas(true);
    try {
      const result = await restoreAdminFromGas(trimmed || undefined);
      if (trimmed) {
        saveGasUrl(trimmed);
      }
      await onRefreshStatus();
      if (result.restored) {
        setRestoreSuccessMsg(
          'กู้คืนบัญชีแอดมินเดิมจาก Google Sheet สำเร็จแล้ว กรุณากรอกชื่อผู้ใช้และรหัสผ่านเดิมเพื่อเข้าสู่ระบบ'
        );
      } else {
        setRestoreSuccessMsg(
          'เชื่อมต่อ Google Sheet สำเร็จแล้ว แต่ยังไม่พบบัญชีแอดมินในแท็บ Users กรุณาสร้างบัญชีด้านล่าง (ระบบจะบันทึกลง Google Sheet ให้อัตโนมัติทันที)'
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถดึงบัญชีเดิมจาก Google Sheet ได้'
      );
    } finally {
      setIsRestoringGas(false);
    }
  };

  const handleFirstAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (password !== confirmPassword) {
      setErrorMsg('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }
    const validGas = isValidGasWebAppUrl(gasUrlInput.trim())
      ? gasUrlInput.trim()
      : undefined;
    setIsSubmitting(true);
    try {
      const { user } = await setupFirstCommitteeAdmin({
        username: username.trim(),
        displayName: displayName.trim() || username.trim(),
        password,
        gasUrl: validGas,
      });
      if (validGas) {
        saveGasUrl(validGas);
      }
      await onRefreshStatus();
      onAuthenticated(user);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถตั้งค่าบัญชีผู้ดูแลได้'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const { user } = await loginWithRole({
        role: selectedRole,
        username: username.trim(),
        password,
        memberCode:
          selectedRole === 'MEMBER' && memberCodeHint.trim()
            ? memberCodeHint.trim().toUpperCase()
            : undefined,
      });
      onAuthenticated(user);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F9F6F0] flex flex-col">
      <div className="silk-khit-trim" aria-hidden="true" />

      <div className="flex-1 flex items-center justify-center px-4 py-8 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-4xl grid grid-cols-1 overflow-hidden rounded-3xl border border-[#E6DEC8] bg-white shadow-xl lg:grid-cols-12"
        >
          {/* Left Heritage Brand Panel */}
          <div className="silk-hero-surface lg:col-span-5 p-6 sm:p-8 text-white flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center gap-3">
                {!emblemError ? (
                  <img
                    src={
                      sanitizeMemberPhotoUrl(authStatus.bankBranding?.logoUrl) ||
                      DEFAULT_BANK_EMBLEM_SRC
                    }
                    alt={
                      authStatus.bankBranding?.bankName ||
                      DEFAULT_BANK_PROFILE.bankName
                    }
                    referrerPolicy="no-referrer"
                    onError={() => setEmblemError(true)}
                    className="h-12 w-12 rounded-xl border border-[#F4D58D]/60 object-cover shrink-0"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#F4D58D]/60 bg-white/10 text-xs font-bold text-[#F4D58D] shrink-0">
                    ธม
                  </div>
                )}
                <div>
                  <p className="text-[11px] font-medium text-[#F4D58D]">
                    {authStatus.bankBranding?.shortTagline ||
                      DEFAULT_BANK_PROFILE.shortTagline}
                  </p>
                  <h1 className="font-display text-lg font-bold leading-snug text-white">
                    {authStatus.bankBranding?.bankName ||
                      DEFAULT_BANK_PROFILE.bankName}
                  </h1>
                </div>
              </div>

              <p className="mt-5 text-sm leading-relaxed text-stone-200/95">
                ระบบบริหารจัดการคลังเส้นไหม สมุดบัญชีสมาชิก
                และรายงานตรวจสอบย้อนกลับมาตรฐานตรานกยูงพระราชทาน
              </p>

              <div className="mt-6 space-y-2.5 text-xs text-stone-200">
                <div className="flex items-start gap-2.5 rounded-2xl bg-white/10 p-3.5 backdrop-blur-xs">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#F4D58D] mt-0.5" />
                  <div>
                    <p className="font-semibold text-white">กรรมการกลุ่ม / ผู้ดูแลคลัง</p>
                    <p className="text-[11px] text-stone-200/85">
                      บันทึกรับฝาก-เบิกยืม ปรับสต็อก ออกบัตรสมาชิก และจัดการบัญชีผู้ใช้
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-2xl bg-white/10 p-3.5 backdrop-blur-xs">
                  <Award className="h-4 w-4 shrink-0 text-[#F4D58D] mt-0.5" />
                  <div>
                    <p className="font-semibold text-white">เจ้าหน้าที่กรมหม่อนไหม</p>
                    <p className="text-[11px] text-stone-200/85">
                      ติดตามตัวชี้วัด ตรวจย้อนกลับรายล็อต GI และส่งออกรายงาน Excel/PDF
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-2xl bg-white/10 p-3.5 backdrop-blur-xs">
                  <BookOpen className="h-4 w-4 shrink-0 text-[#F4D58D] mt-0.5" />
                  <div>
                    <p className="font-semibold text-white">สมาชิกธนาคารไหม</p>
                    <p className="text-[11px] text-stone-200/85">
                      ตรวจสอบสมุดบัญชีรายบุคคล ยอดฝาก-ยืมค้างชำระ และบัตรสมาชิก QR
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-[#F4D58D]/90 border-t border-white/15 pt-4">
              ระบบตรวจสอบสิทธิ์และรหัสผ่านที่ฝั่งเซิร์ฟเวอร์เพื่อความปลอดภัยของข้อมูลชุมชน
            </p>
          </div>

          {/* Right Authentication Panel */}
          <div className="silk-weave-surface lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
            {authStatus.needsAdminSetup ? (
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#FEF3C7] px-3 py-1 text-xs font-semibold text-[#92400E]">
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>ตั้งค่าผู้ดูแลระบบครั้งแรก</span>
                </div>
                <h2 className="mt-3 font-display text-xl font-bold text-[#1B365D]">
                  สร้างบัญชีกรรมการผู้ดูแลธนาคารไหม
                </h2>
                <p className="mt-1 text-xs text-stone-600">
                  กรุณากำหนดชื่อผู้ใช้และรหัสผ่านสำหรับกรรมการผู้ดูแลระบบหลัก
                  หลังจากสร้างแล้วสามารถเพิ่มบัญชีเจ้าหน้าที่กรมหม่อนไหมและสมาชิกได้จากภายในระบบ
                </p>

                {/* Restore Existing Admin from Google Sheet Card */}
                <div className="mt-3.5 rounded-xl border border-[#E6DEC8] bg-[#FCF9F2] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B365D]">
                      <CloudDownload className="h-3.5 w-3.5 text-[#B87A14]" />
                      เคยตั้งค่าแอดมินไว้แล้วบนเครื่องอื่น / มี Google Sheet เดิม?
                    </span>
                    <div className="flex items-center gap-2">
                      {authStatus.hasGasPersistence && (
                        <button
                          type="button"
                          onClick={() => handleRestoreFromGas(true)}
                          disabled={isRestoringGas}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1B365D] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#142947] disabled:opacity-60"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${isRestoringGas ? 'animate-spin' : ''}`}
                          />
                          ดึงบัญชีเดิมทันที
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowGasRestore((v) => !v)}
                        className="text-[11px] font-semibold text-[#1B365D] underline hover:text-[#142947]"
                      >
                        {showGasRestore ? 'ซ่อนช่องใส่ลิงก์' : 'วางลิงก์ GAS เพื่อดึงบัญชีเดิม'}
                      </button>
                    </div>
                  </div>

                  {showGasRestore && (
                    <div className="mt-2.5 space-y-2 border-t border-[#E6DEC8] pt-2.5">
                      <p className="text-[11px] text-stone-600">
                        วางลิงก์ GAS Web App URL (ลงท้ายด้วย <span className="font-mono">/exec</span>) จาก Google Sheet เดิม เพื่อดึงบัญชีแอดมินและข้อมูลธนาคารกลับมาใช้รหัสผ่านเดิมทันที
                      </p>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="url"
                          value={gasUrlInput}
                          onChange={(e) => setGasUrlInput(e.target.value)}
                          placeholder="https://script.google.com/macros/s/.../exec"
                          className="min-h-[38px] flex-1 rounded-lg border border-[#D9CEB8] bg-white px-3 text-xs font-mono focus:border-[#1B365D] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleRestoreFromGas(false)}
                          disabled={isRestoringGas}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#1B365D] px-3.5 text-xs font-medium text-white hover:bg-[#142947] disabled:opacity-60 whitespace-nowrap"
                        >
                          <CloudDownload className="h-3.5 w-3.5 text-[#F4D58D]" />
                          {isRestoringGas ? 'กำลังดึงข้อมูล...' : 'ดึงบัญชีเดิม'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {restoreSuccessMsg && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
                    <span>{restoreSuccessMsg}</span>
                  </div>
                )}

                {errorMsg && (
                  <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                    {errorMsg}
                  </div>
                )}

                <form onSubmit={handleFirstAdminSetup} className="mt-5 space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      ชื่อผู้ใช้สำหรับเข้าสู่ระบบ (Username)
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={64}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="เช่น admin หรือ committee1"
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-[#D9CEB8] bg-white px-3 text-sm focus:border-[#1B365D] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      ชื่อ-นามสกุลที่แสดงในระบบ
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="เช่น ประธานกลุ่มธนาคารไหมบ้านวังหินซา"
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-[#D9CEB8] bg-white px-3 text-sm focus:border-[#1B365D] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-stone-700">
                        รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)
                      </label>
                      <div className="relative mt-1">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="กำหนดรหัสผ่าน"
                          className="min-h-[42px] w-full rounded-lg border border-[#D9CEB8] bg-white pl-3 pr-9 text-sm focus:border-[#1B365D] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                          aria-label="แสดง/ซ่อนรหัสผ่าน"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700">
                        ยืนยันรหัสผ่าน
                      </label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="กรอกรหัสผ่านอีกครั้ง"
                        className="mt-1 min-h-[42px] w-full rounded-lg border border-[#D9CEB8] bg-white px-3 text-sm focus:border-[#1B365D] focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#1B365D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#142947] disabled:opacity-60 transition-colors"
                  >
                    <UserCheck className="h-4 w-4 text-[#F4D58D]" />
                    <span>
                      {isSubmitting
                        ? 'กำลังบันทึกบัญชีผู้ดูแล...'
                        : 'สร้างบัญชีกรรมการผู้ดูแลและเข้าสู่ระบบ'}
                    </span>
                  </button>
                </form>
              </div>
            ) : (
              <div>
                <h2 className="font-display text-xl font-bold text-[#1B365D]">
                  เข้าสู่ระบบแยกตามสิทธิ์ผู้ใช้งาน
                </h2>
                <p className="mt-1 text-xs text-stone-600">
                  เลือกบทบาทของคุณ แล้วกรอกชื่อผู้ใช้และรหัสผ่านเพื่อเข้าใช้งานระบบ
                </p>

                {/* Role Selector Tabs */}
                <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-2xl bg-[#EFE9DC] p-1.5">
                  {ROLE_CARDS.map((card) => {
                    const Icon = card.icon;
                    const active = selectedRole === card.role;
                    return (
                      <button
                        key={card.role}
                        type="button"
                        onClick={() => {
                          setSelectedRole(card.role);
                          setErrorMsg(null);
                        }}
                        className={`relative flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-center text-xs font-medium transition-colors ${
                          active
                            ? 'text-[#1B365D] font-semibold'
                            : 'text-stone-600 hover:text-[#1B365D]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="login-role-pill"
                            transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                            className="absolute inset-0 rounded-xl bg-white shadow-xs"
                          />
                        )}
                        <Icon
                          className={`relative z-10 h-4 w-4 ${
                            active ? 'text-[#B87A14]' : 'text-stone-500'
                          }`}
                        />
                        <span className="relative z-10 leading-tight">{card.shortTitle}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Role Permission Hint */}
                <div className="mt-3 rounded-xl border border-[#E6DEC8] bg-white px-3.5 py-2.5 text-xs text-stone-600">
                  <span className="font-semibold text-[#1B365D]">
                    {activeRoleMeta.title}:
                  </span>{' '}
                  {activeRoleMeta.desc}
                </div>

                {restoreSuccessMsg && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
                    <span>{restoreSuccessMsg}</span>
                  </div>
                )}

                {errorMsg && (
                  <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                    {errorMsg}
                  </div>
                )}

                <form onSubmit={handleLogin} className="mt-4 space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      {selectedRole === 'MEMBER'
                        ? 'ชื่อผู้ใช้ หรือ รหัสสมาชิก (เช่น WHS-001)'
                        : 'ชื่อผู้ใช้ (Username)'}
                    </label>
                    <input
                      type="text"
                      required={
                        !(
                          (selectedRole === 'COMMITTEE' &&
                            authStatus.hasCommitteeEnv) ||
                          (selectedRole === 'SERICULTURE_OFFICER' &&
                            authStatus.hasOfficerEnv) ||
                          (selectedRole === 'MEMBER' && authStatus.hasMemberEnv)
                        )
                      }
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={
                        selectedRole === 'MEMBER'
                          ? 'เช่น WHS-001 หรือชื่อผู้ใช้'
                          : selectedRole === 'SERICULTURE_OFFICER'
                          ? 'เช่น officer1'
                          : 'เช่น admin'
                      }
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] bg-white px-3 text-sm focus:border-[#1B365D] focus:outline-none"
                    />
                  </div>

                  {selectedRole === 'MEMBER' && authStatus.hasMemberEnv && (
                    <div>
                      <label className="block text-xs font-medium text-stone-700">
                        รหัสสมาชิกเพื่อเปิดสมุดบัญชี (ถ้ามี)
                      </label>
                      <input
                        type="text"
                        value={memberCodeHint}
                        onChange={(e) => setMemberCodeHint(e.target.value)}
                        placeholder="เช่น WHS-001"
                        className="mt-1 min-h-[40px] w-full rounded-xl border border-[#D9CEB8] bg-white px-3 font-mono text-sm focus:border-[#1B365D] focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      รหัสผ่าน
                    </label>
                    <div className="relative mt-1">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="กรอกรหัสผ่าน"
                        className="min-h-[42px] w-full rounded-xl border border-[#D9CEB8] bg-white pl-3 pr-9 text-sm focus:border-[#1B365D] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                        aria-label="แสดง/ซ่อนรหัสผ่าน"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1B365D] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#142947] active:scale-[0.99] disabled:opacity-60 transition-all"
                  >
                    <Lock className="h-4 w-4 text-[#F4D58D]" />
                    <span>
                      {isSubmitting
                        ? 'กำลังตรวจสอบสิทธิ์...'
                        : `เข้าสู่ระบบในฐานะ ${activeRoleMeta.shortTitle}`}
                    </span>
                  </button>
                </form>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
};

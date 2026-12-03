import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  CloudDownload,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import { AuthStatus, AuthUser } from '../types/silkBank';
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
import {
  SILK_DRIFT_EASE,
  SILK_FLOW_EASE,
  SilkFlowRibbon,
} from './SilkFlowRibbon';
import { SilkLoomCartoonAnimation } from './SilkLoomCartoonAnimation';

interface LoginScreenProps {
  authStatus: AuthStatus;
  onAuthenticated: (user: AuthUser) => void;
  onRefreshStatus: () => Promise<void>;
}

/**
 * Full-bleed flowing silk fabric wave layers across the login backdrop.
 * Pure compositor animations (transform & opacity) respecting prefers-reduced-motion.
 */
const FlowingSilkBackdrop: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden"
    >
      {/* Warm luminous ambient silk gradients */}
      <motion.div
        animate={
          shouldReduceMotion
            ? undefined
            : { x: [0, 24, -12, 0], y: [0, -18, 12, 0] }
        }
        transition={
          shouldReduceMotion
            ? undefined
            : { duration: 18, repeat: Infinity, ease: SILK_DRIFT_EASE }
        }
        className="absolute -left-32 -top-32 h-[460px] w-[460px] rounded-full bg-[#E87EA1]/14 blur-3xl"
      />
      <motion.div
        animate={
          shouldReduceMotion
            ? undefined
            : { x: [0, -28, 16, 0], y: [0, 20, -14, 0] }
        }
        transition={
          shouldReduceMotion
            ? undefined
            : { duration: 22, repeat: Infinity, ease: SILK_DRIFT_EASE }
        }
        className="absolute -bottom-36 -right-24 h-[520px] w-[520px] rounded-full bg-[#D49B27]/14 blur-3xl"
      />

      {/* Sweeping draped silk ribbon curves */}
      <svg
        viewBox="0 0 1200 720"
        preserveAspectRatio="none"
        className="h-full w-full opacity-90"
      >
        <defs>
          <linearGradient id="loginSilkGold" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#D49B27" stopOpacity="0.03" />
            <stop offset="40%" stopColor="#D49B27" stopOpacity="0.22" />
            <stop offset="70%" stopColor="#F4D58D" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#D49B27" stopOpacity="0.03" />
          </linearGradient>
          <linearGradient id="loginSilkLotus" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#E87EA1" stopOpacity="0.04" />
            <stop offset="48%" stopColor="#E87EA1" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#88294B" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id="loginSilkIndigo" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#1B365D" stopOpacity="0.02" />
            <stop offset="50%" stopColor="#1B365D" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#1B365D" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Flowing lower silk wave */}
        <motion.g
          animate={
            shouldReduceMotion
              ? undefined
              : { x: [0, -600], y: [0, -8, 0] }
          }
          transition={
            shouldReduceMotion
              ? undefined
              : {
                  x: { duration: 28, repeat: Infinity, ease: 'linear' },
                  y: { duration: 10, repeat: Infinity, ease: SILK_DRIFT_EASE },
                }
          }
        >
          <path
            d="M0 560 Q 150 490, 300 560 T 600 560 T 900 560 T 1200 560 T 1500 560 T 1800 560"
            fill="none"
            stroke="url(#loginSilkGold)"
            strokeWidth="2.4"
          />
          <path
            d="M0 582 Q 150 512, 300 582 T 600 582 T 900 582 T 1200 582 T 1500 582 T 1800 582"
            fill="none"
            stroke="url(#loginSilkLotus)"
            strokeWidth="2.0"
          />
          <path
            d="M0 604 Q 150 536, 300 604 T 600 604 T 900 604 T 1200 604 T 1500 604 T 1800 604"
            fill="none"
            stroke="url(#loginSilkIndigo)"
            strokeWidth="1.6"
          />
        </motion.g>

        {/* Counter-drifting upper silk threads */}
        <motion.g
          animate={
            shouldReduceMotion
              ? undefined
              : { x: [-600, 0], y: [0, 7, 0] }
          }
          transition={
            shouldReduceMotion
              ? undefined
              : {
                  x: { duration: 34, repeat: Infinity, ease: 'linear' },
                  y: { duration: 12, repeat: Infinity, ease: SILK_DRIFT_EASE },
                }
          }
        >
          <path
            d="M0 120 Q 150 185, 300 120 T 600 120 T 900 120 T 1200 120 T 1500 120 T 1800 120"
            fill="none"
            stroke="url(#loginSilkLotus)"
            strokeWidth="1.8"
          />
          <path
            d="M0 138 Q 150 202, 300 138 T 600 138 T 900 138 T 1200 138 T 1500 138 T 1800 138"
            fill="none"
            stroke="url(#loginSilkGold)"
            strokeWidth="1.5"
          />
        </motion.g>
      </svg>
    </div>
  );
};

export const LoginScreen: React.FC<LoginScreenProps> = ({
  authStatus,
  onAuthenticated,
  onRefreshStatus,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [emblemError, setEmblemError] = useState(false);
  const [showGasRestore, setShowGasRestore] = useState(false);
  const [gasUrlInput, setGasUrlInput] = useState(() => getSavedGasUrl());
  const [isRestoringGas, setIsRestoringGas] = useState(false);
  const [restoreSuccessMsg, setRestoreSuccessMsg] = useState<string | null>(null);

  const bankName =
    authStatus.bankBranding?.bankName || DEFAULT_BANK_PROFILE.bankName;
  const bankTagline =
    authStatus.bankBranding?.shortTagline || DEFAULT_BANK_PROFILE.shortTagline;
  const organizationName =
    authStatus.bankBranding?.organizationName ||
    DEFAULT_BANK_PROFILE.organizationName;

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
        username: username.trim(),
        password,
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
    <div className="relative min-h-screen overflow-hidden bg-[#F9F6F0] flex flex-col">
      <div className="silk-khit-trim relative z-20" aria-hidden="true" />

      {/* Full-viewport flowing silk thread waves */}
      <FlowingSilkBackdrop />

      <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-8 sm:px-6">
        <motion.div
          initial={
            shouldReduceMotion
              ? { opacity: 1 }
              : { opacity: 0, y: 22, scale: 0.985 }
          }
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.65, ease: SILK_FLOW_EASE }}
          className="w-full max-w-4xl grid grid-cols-1 overflow-hidden rounded-3xl border border-[#E6DEC8] bg-white shadow-[0_24px_64px_-16px_rgba(27,54,93,0.16)] lg:grid-cols-12"
        >
          {/* Left Heritage Silk Showcase Panel (Clean Branding + Flowing Loom Threads) */}
          <div className="silk-hero-surface relative overflow-hidden lg:col-span-5 p-7 sm:p-8 text-white flex flex-col justify-between gap-6">
            {/* Internal flowing silk sheen across the deep indigo weave */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden"
            >
              <svg
                viewBox="0 0 400 500"
                preserveAspectRatio="none"
                className="h-full w-full opacity-55"
              >
                <defs>
                  <linearGradient id="heroThreadGold" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#F4D58D" stopOpacity="0" />
                    <stop offset="50%" stopColor="#F4D58D" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#F4D58D" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="heroThreadLotus" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#E87EA1" stopOpacity="0" />
                    <stop offset="50%" stopColor="#E87EA1" stopOpacity="0.42" />
                    <stop offset="100%" stopColor="#E87EA1" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <motion.g
                  animate={shouldReduceMotion ? undefined : { x: [0, -200] }}
                  transition={
                    shouldReduceMotion
                      ? undefined
                      : { duration: 18, repeat: Infinity, ease: 'linear' }
                  }
                >
                  <path
                    d="M0 220 Q 50 190, 100 220 T 200 220 T 300 220 T 400 220 T 500 220 T 600 220"
                    fill="none"
                    stroke="url(#heroThreadGold)"
                    strokeWidth="1.4"
                  />
                  <path
                    d="M0 236 Q 50 264, 100 236 T 200 236 T 300 236 T 400 236 T 500 236 T 600 236"
                    fill="none"
                    stroke="url(#heroThreadLotus)"
                    strokeWidth="1.2"
                  />
                </motion.g>
              </svg>
            </div>

            <div className="relative z-10 space-y-5">
              {/* Emblem & Bank Title */}
              <motion.div
                initial={shouldReduceMotion ? undefined : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.08, ease: SILK_FLOW_EASE }}
                className="flex items-center gap-3.5"
              >
                {!emblemError ? (
                  <img
                    src={
                      sanitizeMemberPhotoUrl(authStatus.bankBranding?.logoUrl) ||
                      DEFAULT_BANK_EMBLEM_SRC
                    }
                    alt={bankName}
                    referrerPolicy="no-referrer"
                    onError={() => setEmblemError(true)}
                    className="h-14 w-14 rounded-2xl border border-[#F4D58D]/70 object-cover shadow-md shrink-0"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F4D58D]/70 bg-white/10 text-sm font-bold text-[#F4D58D] shrink-0">
                    ธม
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-[11px] font-medium tracking-wide text-[#F4D58D]">
                    {bankTagline}
                  </p>
                  <h1 className="font-display text-xl font-bold leading-snug text-white">
                    {bankName}
                  </h1>
                </div>
              </motion.div>

              <motion.p
                initial={shouldReduceMotion ? undefined : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.16, ease: SILK_FLOW_EASE }}
                className="text-sm leading-relaxed text-stone-100/90"
              >
                คลังเส้นไหมชุมชน สมุดบัญชีสมาชิก และระบบตรวจสอบย้อนกลับมาตรฐานตรานกยูงพระราชทาน
              </motion.p>

              {/* Animated Cartoon Handloom Weaving Scene */}
              <motion.div
                initial={shouldReduceMotion ? undefined : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.24, ease: SILK_FLOW_EASE }}
              >
                <SilkLoomCartoonAnimation />
              </motion.div>
            </div>

            <div className="relative z-10 border-t border-white/15 pt-4">
              <p className="text-[11px] text-[#F4D58D]/90 leading-relaxed">
                {organizationName}
              </p>
            </div>
          </div>

          {/* Right Clean Authentication Form Panel */}
          <div className="silk-weave-surface relative overflow-hidden lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center">
            <SilkFlowRibbon variant="card" />

            {authStatus.needsAdminSetup ? (
              <motion.div
                initial={shouldReduceMotion ? undefined : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.12, ease: SILK_FLOW_EASE }}
                className="relative z-10"
              >
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#FEF3C7] px-3 py-1 text-xs font-semibold text-[#92400E]">
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>ตั้งค่าผู้ดูแลระบบครั้งแรก</span>
                </div>
                <h2 className="mt-3 font-display text-xl font-bold text-[#1B365D]">
                  สร้างบัญชีผู้ดูแลระบบหลัก
                </h2>
                <p className="mt-1 text-xs text-stone-600">
                  กรุณากำหนดชื่อผู้ใช้และรหัสผ่านสำหรับเริ่มต้นใช้งานระบบ
                </p>

                {/* Restore Existing Admin from Google Sheet Card */}
                <div className="mt-3.5 rounded-xl border border-[#E6DEC8] bg-[#FCF9F2] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B365D]">
                      <CloudDownload className="h-3.5 w-3.5 text-[#B87A14]" />
                      เคยตั้งค่าบัญชีไว้แล้วบนเครื่องอื่น / มี Google Sheet เดิม?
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
                        วางลิงก์ GAS Web App URL (ลงท้ายด้วย <span className="font-mono">/exec</span>) เพื่อดึงบัญชีเดิมกลับมาใช้รหัสผ่านเดิมทันที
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
                      placeholder="เช่น admin"
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] bg-white px-3.5 text-sm focus:border-[#1B365D] focus:outline-none"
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
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] bg-white px-3.5 text-sm focus:border-[#1B365D] focus:outline-none"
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
                          className="min-h-[42px] w-full rounded-xl border border-[#D9CEB8] bg-white pl-3.5 pr-9 text-sm focus:border-[#1B365D] focus:outline-none"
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
                        className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] bg-white px-3.5 text-sm focus:border-[#1B365D] focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1B365D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#142947] disabled:opacity-60 transition-colors"
                  >
                    <UserCheck className="h-4 w-4 text-[#F4D58D]" />
                    <span>
                      {isSubmitting
                        ? 'กำลังบันทึกบัญชีผู้ดูแล...'
                        : 'สร้างบัญชีผู้ดูแลและเข้าสู่ระบบ'}
                    </span>
                  </button>
                </form>
              </motion.div>
            ) : (
              <motion.div
                initial={shouldReduceMotion ? undefined : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.14, ease: SILK_FLOW_EASE }}
                className="relative z-10 mx-auto w-full max-w-md"
              >
                <div>
                  <p className="text-xs font-semibold tracking-wide text-[#88294B]">
                    ระบบบริหารจัดการธนาคารไหมชุมชน
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-bold text-[#1B365D]">
                    เข้าสู่ระบบ
                  </h2>
                  <p className="mt-1.5 text-xs text-stone-500">
                    กรอกชื่อผู้ใช้ หรือรหัสสมาชิก และรหัสผ่านเพื่อเข้าใช้งาน
                  </p>
                </div>

                {/* Flowing silk accent divider */}
                <div className="my-5">
                  <SilkFlowRibbon variant="divider" />
                </div>

                {restoreSuccessMsg && (
                  <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
                    <span>{restoreSuccessMsg}</span>
                  </div>
                )}

                {errorMsg && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                  >
                    {errorMsg}
                  </motion.div>
                )}

                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-username"
                      className="block text-xs font-semibold text-stone-700"
                    >
                      ชื่อผู้ใช้ หรือ รหัสสมาชิก
                    </label>
                    <input
                      id="login-username"
                      type="text"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="กรอกชื่อผู้ใช้"
                      className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D9CEB8] bg-white px-4 text-sm text-stone-900 shadow-2xs transition-colors focus:border-[#1B365D] focus:outline-none focus:ring-2 focus:ring-[#1B365D]/15"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold text-stone-700"
                    >
                      รหัสผ่าน
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="กรอกรหัสผ่าน"
                        className="min-h-[46px] w-full rounded-xl border border-[#D9CEB8] bg-white pl-4 pr-10 text-sm text-stone-900 shadow-2xs transition-colors focus:border-[#1B365D] focus:outline-none focus:ring-2 focus:ring-[#1B365D]/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 transition-colors"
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

                  <motion.button
                    type="submit"
                    disabled={isSubmitting}
                    whileHover={
                      shouldReduceMotion || isSubmitting ? undefined : { y: -1.5 }
                    }
                    whileTap={
                      shouldReduceMotion || isSubmitting ? undefined : { scale: 0.99 }
                    }
                    className="group relative mt-2 inline-flex min-h-[48px] w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-[#1B365D] px-5 py-3 text-sm font-semibold text-white shadow-md transition-colors hover:bg-[#142947] disabled:opacity-60"
                  >
                    {/* Subtle woven gold sheen glide on hover */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 -left-full w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-[#F4D58D]/20 to-transparent transition-transform duration-700 group-hover:translate-x-[320%]"
                    />
                    <Lock className="relative z-10 h-4 w-4 text-[#F4D58D]" />
                    <span className="relative z-10">
                      {isSubmitting ? 'กำลังตรวจสอบสิทธิ์...' : 'เข้าสู่ระบบ'}
                    </span>
                  </motion.button>
                </form>

                <p className="mt-6 text-center text-[11px] text-stone-400">
                  ระบบตรวจสอบสิทธิ์และความปลอดภัยที่ฝั่งเซิร์ฟเวอร์อัตโนมัติ
                </p>
              </motion.div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
};

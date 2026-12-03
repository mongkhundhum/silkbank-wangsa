import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import { SilkBankData, SystemAlert, UserRole } from '../types/silkBank';
import { formatBankFullAddress, resolveBankProfile } from '../data/wangHinSaSeed';
import {
  computeExecutiveMetrics,
  computeGradeDistribution,
  formatBaht,
  formatKg,
  formatKgAndKheed,
  formatThaiDate,
} from '../utils/analytics';
import { SummaryChart } from './SummaryChart';
import { MonthlyFinancialChart } from './MonthlyFinancialChart';
import {
  SILK_DRIFT_EASE,
  SILK_FLOW_EASE,
  SilkFlowRibbon,
  SilkValueTransition,
} from './SilkFlowRibbon';

interface DashboardViewProps {
  data: SilkBankData;
  alerts: SystemAlert[];
  userRole: UserRole;
  onNavigateTab: (
    tab: 'inventory' | 'transactions' | 'members' | 'reports' | 'export_reports'
  ) => void;
  onQuickNewTransaction: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  alerts,
  userRole,
  onNavigateTab,
  onQuickNewTransaction,
}) => {
  const [bannerError, setBannerError] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  const metrics = useMemo(() => computeExecutiveMetrics(data), [data]);
  const gradeDist = useMemo(() => computeGradeDistribution(data), [data]);
  const bp = useMemo(() => resolveBankProfile(data.bankProfile), [data.bankProfile]);
  const fullAddress = useMemo(() => formatBankFullAddress(bp), [bp]);

  const totalGradeKg = useMemo(
    () => Math.max(0.1, gradeDist.reduce((s, g) => s + g.weightKg, 0)),
    [gradeDist]
  );

  const activeLotsCount = useMemo(
    () => data.lots.filter((l) => l.remainingWeightKg > 0).length,
    [data.lots]
  );

  const recentTransactions = useMemo(
    () =>
      [...data.transactions]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 5),
    [data.transactions]
  );

  /** Triggers smooth silk-sheen responses whenever backing data loads or updates */
  const dataSignature = useMemo(
    () =>
      `${data.transactions.length}-${data.lots.length}-${data.members.length}-${metrics.totalInventoryKg.toFixed(2)}-${metrics.totalEconomicCirculation.toFixed(0)}`,
    [
      data.transactions.length,
      data.lots.length,
      data.members.length,
      metrics.totalInventoryKg,
      metrics.totalEconomicCirculation,
    ]
  );

  const alertsSignature = useMemo(
    () => alerts.slice(0, 6).map((a) => a.id).join('|') || 'none',
    [alerts]
  );

  const recentTxSignature = useMemo(
    () => recentTransactions.map((t) => t.id).join('|') || 'empty',
    [recentTransactions]
  );

  return (
    <div className="space-y-6">
      {/* Community Identity Hero Strip with Flowing Silk Threads & Khit Trim */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.48, ease: SILK_FLOW_EASE }}
        className="overflow-hidden rounded-3xl border border-[#E6DEC8] bg-white shadow-sm"
      >
        <div className="silk-khit-trim" aria-hidden="true" />
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="relative overflow-hidden lg:col-span-7 silk-weave-surface p-6 sm:p-8 flex flex-col justify-between">
            <SilkFlowRibbon variant="hero" pulseKey={dataSignature} />

            <div className="relative z-10">
              <p className="text-xs font-semibold text-[#88294B]">
                {bp.organizationName} · ก่อตั้ง {formatThaiDate(bp.establishedDate)}
              </p>
              <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#1B365D] [text-wrap:balance]">
                {bp.bankName}
              </h2>
              <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-stone-600">
                ศูนย์บริหารคลังเส้นไหม สมุดบัญชีเกษตรกร ควบคุมอายุล็อตจัดเก็บ
                บันทึกการรับฝาก-ยืมทอ และตรวจสอบย้อนกลับเพื่อยกระดับมาตรฐาน GI ·{' '}
                {fullAddress}
                {bp.phone ? ` (โทร ${bp.phone})` : ''}
              </p>
            </div>

            {userRole === 'COMMITTEE' && (
              <div className="relative z-10 mt-5 flex flex-wrap items-center gap-3">
                <motion.button
                  type="button"
                  onClick={onQuickNewTransaction}
                  whileHover={shouldReduceMotion ? undefined : { y: -2 }}
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.98 }}
                  transition={{ duration: 0.24, ease: SILK_FLOW_EASE }}
                  className="min-h-[44px] rounded-xl bg-[#1B365D] px-5 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-[#142947] transition-colors whitespace-nowrap"
                >
                  บันทึกรับฝาก / เบิกยืมเส้นไหม
                </motion.button>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 relative overflow-hidden min-h-[220px] lg:min-h-full bg-[#1B365D]">
            {!bannerError ? (
              <motion.img
                initial={shouldReduceMotion ? false : { opacity: 0.9, scale: 1.03 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.85, ease: SILK_FLOW_EASE }}
                src="/src/assets/images/nongbualamphu_khit_banner_1796270806290.jpg"
                alt={`${bp.bankName} — ผ้าขิดสลับหมี่ ลายบัวลุ่มภู`}
                referrerPolicy="no-referrer"
                onError={() => setBannerError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center silk-hero-surface p-6 text-center text-white">
                <div>
                  <p className="text-sm font-semibold">{bp.bankName}</p>
                  <p className="mt-1 text-xs text-[#F4D58D]">
                    ผ้าขิดสลับหมี่ ลายบัวลุ่มภู · มาตรฐานตรานกยูงพระราชทาน
                  </p>
                </div>
              </div>
            )}
            <SilkFlowRibbon variant="card" pulseKey={dataSignature} />
            <div className="absolute inset-0 bg-gradient-to-t from-[#132540]/90 via-[#132540]/35 to-transparent flex items-end p-5 sm:p-6">
              <div className="text-white">
                <p className="text-xs text-[#F4D58D]">
                  <SilkValueTransition
                    valueKey={`${data.members.length}-${activeLotsCount}`}
                  >
                    สมาชิกในระบบ {data.members.length} ราย · ล็อตจัดเก็บ{' '}
                    {activeLotsCount} ล็อต
                  </SilkValueTransition>
                </p>
                <p className="mt-0.5 text-sm font-semibold">
                  ผ้าขิดสลับหมี่ ลายบัวลุ่มภู · มาตรฐานตรานกยูงพระราชทานและ GI
                </p>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* 4-Column Executive KPI Strip with Staggered Silk Glide & Reactive Sheen */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={shouldReduceMotion ? undefined : { y: -2 }}
          transition={{ duration: 0.46, delay: 0.04, ease: SILK_FLOW_EASE }}
          className="relative overflow-hidden silk-card rounded-2xl border border-[#E6DEC8] bg-white p-5"
        >
          <SilkFlowRibbon variant="card" pulseKey={dataSignature} />
          <p className="relative z-10 text-xs font-medium text-[#1B365D]">
            ยอดคงเหลือในคลัง (Real-time)
          </p>
          <p className="relative z-10 mt-2 font-mono text-2xl font-bold text-stone-900 tabular-nums">
            <SilkValueTransition valueKey={metrics.totalInventoryKg.toFixed(2)}>
              {formatKg(metrics.totalInventoryKg)}{' '}
              <span className="text-sm font-normal text-stone-500">กก.</span>
            </SilkValueTransition>
          </p>
          <p className="relative z-10 mt-1.5 text-xs text-stone-600 tabular-nums">
            <SilkValueTransition
              valueKey={`${metrics.totalInventoryKg.toFixed(2)}-${metrics.totalInventoryValue.toFixed(0)}`}
            >
              {formatKgAndKheed(metrics.totalInventoryKg)} · มูลค่า{' '}
              {formatBaht(metrics.totalInventoryValue)} บาท
            </SilkValueTransition>
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={shouldReduceMotion ? undefined : { y: -2 }}
          transition={{ duration: 0.46, delay: 0.1, ease: SILK_FLOW_EASE }}
          className="relative overflow-hidden silk-card rounded-2xl border border-[#E6DEC8] bg-white p-5"
        >
          <SilkFlowRibbon variant="card" pulseKey={dataSignature} />
          <p className="relative z-10 text-xs font-medium text-[#92600A]">
            อัตราหมุนเวียนสต็อก (Turnover)
          </p>
          <p className="relative z-10 mt-2 font-mono text-2xl font-bold text-stone-900 tabular-nums">
            <SilkValueTransition valueKey={metrics.turnoverRatio.toFixed(2)}>
              {metrics.turnoverRatio.toFixed(2)}{' '}
              <span className="text-sm font-normal text-stone-500">เท่า</span>
            </SilkValueTransition>
          </p>
          <p className="relative z-10 mt-1.5 text-xs text-stone-600 tabular-nums">
            <SilkValueTransition
              valueKey={`${metrics.totalInboundKg.toFixed(1)}-${metrics.totalOutboundKg.toFixed(1)}`}
            >
              รับเข้า {formatKg(metrics.totalInboundKg)} กก. · จ่ายออก{' '}
              {formatKg(metrics.totalOutboundKg)} กก.
            </SilkValueTransition>
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={shouldReduceMotion ? undefined : { y: -2 }}
          transition={{ duration: 0.46, delay: 0.16, ease: SILK_FLOW_EASE }}
          className="relative overflow-hidden silk-card rounded-2xl border border-[#E6DEC8] bg-white p-5"
        >
          <SilkFlowRibbon variant="card" pulseKey={dataSignature} />
          <p className="relative z-10 text-xs font-medium text-[#166534]">
            เงินหมุนเวียนทางเศรษฐกิจรวม
          </p>
          <p className="relative z-10 mt-2 font-mono text-2xl font-bold text-stone-900 tabular-nums">
            <SilkValueTransition
              valueKey={metrics.totalEconomicCirculation.toFixed(0)}
            >
              {formatBaht(metrics.totalEconomicCirculation)}{' '}
              <span className="text-sm font-normal text-stone-500">บาท</span>
            </SilkValueTransition>
          </p>
          <p className="relative z-10 mt-1.5 text-xs text-[#166534] font-medium tabular-nums">
            <SilkValueTransition valueKey={metrics.weaverCostSavings.toFixed(0)}>
              กลุ่มผู้ทอประหยัดต้นทุน {formatBaht(metrics.weaverCostSavings)} บาท
            </SilkValueTransition>
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={shouldReduceMotion ? undefined : { y: -2 }}
          transition={{ duration: 0.46, delay: 0.22, ease: SILK_FLOW_EASE }}
          className="relative overflow-hidden silk-card rounded-2xl border border-[#E6DEC8] bg-white p-5"
        >
          <SilkFlowRibbon variant="card" pulseKey={dataSignature} />
          <p className="relative z-10 text-xs font-medium text-[#88294B]">
            อัตราชำระคืนและ NPL วัตถุดิบ
          </p>
          <p className="relative z-10 mt-2 font-mono text-2xl font-bold text-stone-900 tabular-nums">
            <SilkValueTransition
              valueKey={metrics.repaymentRatePercent.toFixed(1)}
            >
              {metrics.repaymentRatePercent.toFixed(1)}%{' '}
              <span className="text-xs font-medium text-stone-500">ชำระคืน</span>
            </SilkValueTransition>
          </p>
          <p
            className={`relative z-10 mt-1.5 text-xs tabular-nums ${
              metrics.nplRatioPercent > 15
                ? 'font-semibold text-red-700'
                : 'text-stone-600'
            }`}
          >
            <SilkValueTransition
              valueKey={`${metrics.nplRatioPercent.toFixed(1)}-${metrics.overdueLoanValue.toFixed(0)}`}
            >
              ค้างเกินกำหนด (NPL) {metrics.nplRatioPercent.toFixed(1)}% ·{' '}
              {formatBaht(metrics.overdueLoanValue)} บาท
            </SilkValueTransition>
          </p>
        </motion.div>
      </section>

      {/* Main Analytics Row: SummaryChart + Grade Distribution */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.1 }}
        transition={{ duration: 0.48, ease: SILK_FLOW_EASE }}
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        {/* Monthly Inbound vs Outbound Bar Chart (Recharts) */}
        <div className="lg:col-span-7 min-w-0">
          <SummaryChart transactions={data.transactions} />
        </div>

        {/* Grade & Economic Breakdown */}
        <div className="relative overflow-hidden lg:col-span-5 silk-card rounded-2xl border border-[#E6DEC8] bg-white p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#1B365D]">
              สัดส่วนสต็อกตามเกรดคุณภาพ
            </h3>
            <p className="mt-0.5 text-xs text-stone-500">
              แยกตามมาตรฐานตรานกยูงพระราชทานและเกรดกลุ่มวิสาหกิจชุมชน
            </p>
            <SilkFlowRibbon
              variant="divider"
              pulseKey={dataSignature}
              className="mt-3"
            />

            <div className="mt-4 space-y-3.5">
              {gradeDist.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.35, ease: SILK_FLOW_EASE }}
                  className="rounded-xl border border-[#EFE9DA] bg-[#FCF9F2] px-4 py-6 text-center"
                >
                  <p className="text-xs font-medium text-stone-700">
                    ยังไม่มีสต็อกเส้นไหมคงเหลือตามเกรดในคลัง
                  </p>
                  <p className="mt-1 text-[11px] text-stone-500">
                    เมื่อบันทึกรับฝากหรือรับซื้อเข้าคลังในเมนู &quot;ธุรกรรมรายวัน&quot; สัดส่วนตามเกรดจะแสดงอัตโนมัติ
                  </p>
                </motion.div>
              ) : (
                <AnimatePresence mode="popLayout" initial={false}>
                  {gradeDist.map((item, idx) => {
                    const pct = (item.weightKg / totalGradeKg) * 100;
                    const ratio = Math.max(0.02, Math.min(1, pct / 100));
                    return (
                      <motion.div
                        key={item.grade}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 10 }}
                        transition={{
                          duration: 0.44,
                          delay: idx * 0.05,
                          ease: SILK_FLOW_EASE,
                        }}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-2 font-medium text-stone-800 truncate pr-2">
                            <span
                              className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: item.colorHex }}
                            />
                            <span className="truncate">{item.grade}</span>
                          </span>
                          <span className="font-mono text-stone-700 tabular-nums shrink-0">
                            <SilkValueTransition
                              valueKey={`${item.weightKg.toFixed(1)}-${pct.toFixed(0)}`}
                            >
                              {formatKg(item.weightKg)} กก. ({pct.toFixed(0)}%)
                            </SilkValueTransition>
                          </span>
                        </div>
                        <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#F4EFE4]">
                          <motion.div
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: ratio }}
                            transition={{
                              duration: 0.78,
                              delay: 0.06 + idx * 0.06,
                              ease: SILK_FLOW_EASE,
                            }}
                            className="relative h-full w-full origin-left overflow-hidden rounded-full"
                            style={{ backgroundColor: item.colorHex }}
                          >
                            {!shouldReduceMotion && (
                              <motion.span
                                aria-hidden="true"
                                className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                                animate={{ x: ['-100%', '340%'] }}
                                transition={{
                                  duration: 2.4,
                                  repeat: Infinity,
                                  repeatDelay: 3.4,
                                  delay: idx * 0.45,
                                  ease: SILK_DRIFT_EASE,
                                }}
                              />
                            )}
                          </motion.div>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}
            </div>
          </div>

          <div className="mt-6 border-t border-[#EFE9DA] pt-4 grid grid-cols-2 gap-4">
            <div className="rounded-xl bg-[#FCF9F2] p-3">
              <p className="text-xs text-stone-500">รายได้เฉลี่ยเกษตรกร</p>
              <p className="mt-0.5 font-mono text-base font-semibold text-[#1B365D] tabular-nums">
                <SilkValueTransition valueKey={metrics.avgFarmerIncome.toFixed(0)}>
                  {formatBaht(metrics.avgFarmerIncome)} บาท/ราย
                </SilkValueTransition>
              </p>
              <p className="text-[11px] text-stone-500">
                จากผู้ส่งมอบ {metrics.farmerCountWithIncome} ราย
              </p>
            </div>
            <div className="rounded-xl bg-[#FCF9F2] p-3">
              <p className="text-xs text-stone-500">ยอดยืมรอชำระคืน</p>
              <p className="mt-0.5 font-mono text-base font-semibold text-[#88294B] tabular-nums">
                <SilkValueTransition
                  valueKey={(
                    metrics.pendingLoanValue + metrics.overdueLoanValue
                  ).toFixed(0)}
                >
                  {formatBaht(
                    metrics.pendingLoanValue + metrics.overdueLoanValue
                  )}{' '}
                  บาท
                </SilkValueTransition>
              </p>
              <p className="text-[11px] text-stone-500">
                จากยอดให้ยืมรวม {formatBaht(metrics.totalLoanValue)} บาท
              </p>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Monthly Income & Expense Financial Chart */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.1 }}
        transition={{ duration: 0.48, ease: SILK_FLOW_EASE }}
      >
        <MonthlyFinancialChart transactions={data.transactions} />
      </motion.section>

      {/* Alerts & Recent Transactions Split */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.1 }}
        transition={{ duration: 0.48, ease: SILK_FLOW_EASE }}
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        {/* System Alerts */}
        <div className="lg:col-span-6 silk-card rounded-2xl border border-[#E6DEC8] bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 pb-3.5">
            <div>
              <h3 className="text-base font-semibold text-[#1B365D]">
                การแจ้งเตือนคลังและกำหนดชำระคืน
              </h3>
              <p className="text-xs text-stone-500">
                ตรวจสอบสต็อกต่ำ/ล้นคลัง ล็อตเก็บเกิน 6 เดือน - 1 ปี และหนี้ใกล้ครบกำหนด
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-[#88294B] tabular-nums">
              <SilkValueTransition valueKey={alerts.length}>
                {alerts.length} รายการ
              </SilkValueTransition>
            </span>
          </div>
          <SilkFlowRibbon variant="divider" pulseKey={alertsSignature} />

          {alerts.length === 0 ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.35, ease: SILK_FLOW_EASE }}
              className="flex items-center gap-3 py-8 text-sm text-[#166534]"
            >
              <ShieldCheck className="h-5 w-5 shrink-0" />
              <span>สถานะคลังและการชำระคืนทั้งหมดอยู่ในเกณฑ์ปกติ</span>
            </motion.div>
          ) : (
            <div className="mt-3 divide-y divide-[#F4EFE4]">
              <AnimatePresence initial={false}>
                {alerts.slice(0, 6).map((alert, idx) => {
                  const isCritical = alert.severity === 'critical';
                  return (
                    <motion.div
                      key={alert.id}
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 12 }}
                      whileHover={shouldReduceMotion ? undefined : { x: 4 }}
                      transition={{
                        duration: 0.4,
                        delay: idx * 0.04,
                        ease: SILK_FLOW_EASE,
                      }}
                      className="rounded-xl px-2.5 -mx-2.5 py-3 flex items-start gap-3 transition-colors hover:bg-[#FAF6EC]"
                    >
                      <div
                        className={`mt-0.5 shrink-0 ${
                          isCritical ? 'text-red-700' : 'text-[#B87A14]'
                        }`}
                      >
                        {isCritical ? (
                          <AlertCircle className="h-4 w-4" />
                        ) : (
                          <AlertTriangle className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p
                            className={`text-sm font-medium ${
                              isCritical ? 'text-red-800' : 'text-stone-900'
                            }`}
                          >
                            {alert.title}
                          </p>
                          <span className="text-xs text-stone-400">
                            {alert.dateLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-stone-600">
                          {alert.detail}
                        </p>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-[#EFE9DA] flex flex-wrap gap-4">
            <button
              type="button"
              onClick={() => onNavigateTab('inventory')}
              className="text-xs font-medium text-[#1B365D] hover:underline"
            >
              จัดการคลังและล็อตอายุเกินกำหนด →
            </button>
            {userRole !== 'MEMBER' && (
              <button
                type="button"
                onClick={() => onNavigateTab('transactions')}
                className="text-xs font-medium text-[#88294B] hover:underline"
              >
                ติดตามรายการยืม-ชำระคืน →
              </button>
            )}
          </div>
        </div>

        {/* Recent Activity Feed */}
        <div className="lg:col-span-6 silk-card rounded-2xl border border-[#E6DEC8] bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 pb-3.5">
            <div>
              <h3 className="text-base font-semibold text-[#1B365D]">
                ความเคลื่อนไหวล่าสุด
              </h3>
              <p className="text-xs text-stone-500">
                ธุรกรรมรับฝาก รับซื้อ และเบิกยืมเส้นไหมล่าสุด
              </p>
            </div>
            {userRole !== 'MEMBER' && (
              <button
                type="button"
                onClick={() => onNavigateTab('transactions')}
                className="text-xs font-medium text-[#1B365D] hover:underline whitespace-nowrap"
              >
                ดูทั้งหมด
              </button>
            )}
          </div>
          <SilkFlowRibbon variant="divider" pulseKey={recentTxSignature} />

          <div className="mt-3 divide-y divide-[#F4EFE4]">
            {recentTransactions.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm text-stone-600">
                  ยังไม่มีรายการธุรกรรมรับฝาก-เบิกจ่ายในระบบ
                </p>
                {userRole === 'COMMITTEE' && (
                  <button
                    type="button"
                    onClick={onQuickNewTransaction}
                    className="mt-3 text-xs font-medium text-[#1B365D] underline"
                  >
                    บันทึกรายการรับฝาก / เบิกยืมรายการแรก →
                  </button>
                )}
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {recentTransactions.map((tx, idx) => {
                  const member = data.members.find((m) => m.id === tx.memberId);
                  const product = data.products.find(
                    (p) => p.id === tx.productId
                  );
                  const isInbound = tx.type === 'INBOUND';
                  return (
                    <motion.div
                      key={tx.id}
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 12 }}
                      whileHover={shouldReduceMotion ? undefined : { x: 4 }}
                      transition={{
                        duration: 0.4,
                        delay: idx * 0.04,
                        ease: SILK_FLOW_EASE,
                      }}
                      className="rounded-xl px-2.5 -mx-2.5 py-3 flex items-center justify-between gap-3 transition-colors hover:bg-[#FAF6EC]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                            isInbound
                              ? 'border-emerald-200 bg-emerald-50 text-[#166534]'
                              : 'border-[#E6DEC8] bg-[#FCF9F2] text-[#92600A]'
                          }`}
                        >
                          {isInbound ? (
                            <ArrowDownLeft className="h-4 w-4" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-stone-900">
                            {member?.fullName || tx.memberId}
                          </p>
                          <p className="truncate text-xs text-stone-500">
                            {tx.subType} · {product?.name || tx.productId} · ล็อต{' '}
                            <span className="font-mono">{tx.lotNo}</span>
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            isInbound ? 'text-[#166534]' : 'text-stone-900'
                          }`}
                        >
                          {isInbound ? '+' : '-'}
                          {tx.weightKg.toFixed(1)} กก.
                        </p>
                        <p className="font-mono text-xs text-stone-500 tabular-nums">
                          {formatBaht(tx.totalValue)} บาท
                        </p>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-[#EFE9DA] flex items-center justify-between text-xs text-stone-500">
            <span className="inline-flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-[#B87A14]" />
              <SilkValueTransition valueKey={data.transactions.length}>
                รวมรายการทั้งหมด {data.transactions.length} ธุรกรรม
              </SilkValueTransition>
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('members')}
              className="font-medium text-[#1B365D] hover:underline"
            >
              เปิดสมุดบัญชีสมาชิก →
            </button>
          </div>
        </div>
      </motion.section>
    </div>
  );
};

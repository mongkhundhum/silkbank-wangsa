import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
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

  const metrics = useMemo(() => computeExecutiveMetrics(data), [data]);
  const gradeDist = useMemo(() => computeGradeDistribution(data), [data]);
  const bp = useMemo(() => resolveBankProfile(data.bankProfile), [data.bankProfile]);
  const fullAddress = useMemo(() => formatBankFullAddress(bp), [bp]);

  const totalGradeKg = useMemo(
    () => Math.max(0.1, gradeDist.reduce((s, g) => s + g.weightKg, 0)),
    [gradeDist]
  );

  return (
    <div className="space-y-6">
      {/* Community Identity Hero Strip with Woven Silk Khit Trim */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
        className="overflow-hidden rounded-3xl border border-[#E6DEC8] bg-white shadow-sm"
      >
        <div className="silk-khit-trim" aria-hidden="true" />
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 silk-weave-surface p-6 sm:p-8 flex flex-col justify-between">
            <div>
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
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onQuickNewTransaction}
                  className="min-h-[44px] rounded-xl bg-[#1B365D] px-5 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-[#142947] hover:-translate-y-0.5 active:scale-[0.98] transition-all whitespace-nowrap"
                >
                  บันทึกรับฝาก / เบิกยืมเส้นไหม
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-full bg-[#1B365D]">
            {!bannerError ? (
              <img
                src="/src/assets/images/silk_community_banner_1796031443777.jpg"
                alt={bp.bankName}
                referrerPolicy="no-referrer"
                onError={() => setBannerError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center silk-hero-surface p-6 text-center text-white">
                <div>
                  <p className="text-sm font-semibold">{bp.bankName}</p>
                  <p className="mt-1 text-xs text-[#F4D58D]">
                    คลังวัตถุดิบเส้นไหมไทยพื้นบ้านและตรานกยูงพระราชทาน
                  </p>
                </div>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#132540]/90 via-[#132540]/35 to-transparent flex items-end p-5 sm:p-6">
              <div className="text-white">
                <p className="text-xs text-[#F4D58D]">
                  สมาชิกในระบบ {data.members.length} ราย · ล็อตจัดเก็บ{' '}
                  {data.lots.filter((l) => l.remainingWeightKg > 0).length} ล็อต
                </p>
                <p className="mt-0.5 text-sm font-semibold">
                  มาตรฐานตรานกยูงพระราชทานและ GI ท้องถิ่น
                </p>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* 4-Column Executive KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
          className="silk-card rounded-2xl border border-[#E6DEC8] bg-white p-5"
        >
          <p className="text-xs font-medium text-[#1B365D]">
            ยอดคงเหลือในคลัง (Real-time)
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-stone-900 tabular-nums">
            {formatKg(metrics.totalInventoryKg)}{' '}
            <span className="text-sm font-normal text-stone-500">กก.</span>
          </p>
          <p className="mt-1.5 text-xs text-stone-600 tabular-nums">
            {formatKgAndKheed(metrics.totalInventoryKg)} · มูลค่า{' '}
            {formatBaht(metrics.totalInventoryValue)} บาท
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.09, ease: [0.16, 1, 0.3, 1] }}
          className="silk-card rounded-2xl border border-[#E6DEC8] bg-white p-5"
        >
          <p className="text-xs font-medium text-[#92600A]">
            อัตราหมุนเวียนสต็อก (Turnover)
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-stone-900 tabular-nums">
            {metrics.turnoverRatio.toFixed(2)}{' '}
            <span className="text-sm font-normal text-stone-500">เท่า</span>
          </p>
          <p className="mt-1.5 text-xs text-stone-600 tabular-nums">
            รับเข้า {formatKg(metrics.totalInboundKg)} กก. · จ่ายออก{' '}
            {formatKg(metrics.totalOutboundKg)} กก.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
          className="silk-card rounded-2xl border border-[#E6DEC8] bg-white p-5"
        >
          <p className="text-xs font-medium text-[#166534]">
            เงินหมุนเวียนทางเศรษฐกิจรวม
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-stone-900 tabular-nums">
            {formatBaht(metrics.totalEconomicCirculation)}{' '}
            <span className="text-sm font-normal text-stone-500">บาท</span>
          </p>
          <p className="mt-1.5 text-xs text-[#166534] font-medium tabular-nums">
            กลุ่มผู้ทอประหยัดต้นทุน {formatBaht(metrics.weaverCostSavings)} บาท
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.19, ease: [0.16, 1, 0.3, 1] }}
          className="silk-card rounded-2xl border border-[#E6DEC8] bg-white p-5"
        >
          <p className="text-xs font-medium text-[#88294B]">
            อัตราชำระคืนและ NPL วัตถุดิบ
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-stone-900 tabular-nums">
            {metrics.repaymentRatePercent.toFixed(1)}%{' '}
            <span className="text-xs font-medium text-stone-500">ชำระคืน</span>
          </p>
          <p
            className={`mt-1.5 text-xs tabular-nums ${
              metrics.nplRatioPercent > 15
                ? 'font-semibold text-red-700'
                : 'text-stone-600'
            }`}
          >
            ค้างเกินกำหนด (NPL) {metrics.nplRatioPercent.toFixed(1)}% ·{' '}
            {formatBaht(metrics.overdueLoanValue)} บาท
          </p>
        </motion.div>
      </section>

      {/* Main Analytics Row: SummaryChart + Grade Distribution */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        {/* Monthly Inbound vs Outbound Bar Chart (Recharts) */}
        <div className="lg:col-span-7 min-w-0">
          <SummaryChart transactions={data.transactions} />
        </div>

        {/* Grade & Economic Breakdown */}
        <div className="lg:col-span-5 silk-card rounded-2xl border border-[#E6DEC8] bg-white p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#1B365D]">
              สัดส่วนสต็อกตามเกรดคุณภาพ
            </h3>
            <p className="mt-0.5 text-xs text-stone-500">
              แยกตามมาตรฐานตรานกยูงพระราชทานและเกรดกลุ่มวิสาหกิจชุมชน
            </p>

            <div className="mt-4 space-y-3.5">
              {gradeDist.length === 0 ? (
                <div className="rounded-xl border border-[#EFE9DA] bg-[#FCF9F2] px-4 py-6 text-center">
                  <p className="text-xs font-medium text-stone-700">
                    ยังไม่มีสต็อกเส้นไหมคงเหลือตามเกรดในคลัง
                  </p>
                  <p className="mt-1 text-[11px] text-stone-500">
                    เมื่อบันทึกรับฝากหรือรับซื้อเข้าคลังในเมนู &quot;ธุรกรรมรายวัน&quot; สัดส่วนตามเกรดจะแสดงอัตโนมัติ
                  </p>
                </div>
              ) : (
                gradeDist.map((item, idx) => {
                  const pct = (item.weightKg / totalGradeKg) * 100;
                  return (
                    <div key={item.grade}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-medium text-stone-800 truncate pr-2">
                          <span
                            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: item.colorHex }}
                          />
                          <span className="truncate">{item.grade}</span>
                        </span>
                        <span className="font-mono text-stone-700 tabular-nums shrink-0">
                          {formatKg(item.weightKg)} กก. ({pct.toFixed(0)}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#F4EFE4]">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          whileInView={{ scaleX: 1 }}
                          viewport={{ once: true, amount: 0.1 }}
                          transition={{
                            duration: 0.55,
                            delay: 0.08 + idx * 0.06,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          className="h-full origin-left rounded-full"
                          style={{
                            width: `${Math.min(100, pct)}%`,
                            backgroundColor: item.colorHex,
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="mt-6 border-t border-[#EFE9DA] pt-4 grid grid-cols-2 gap-4">
            <div className="rounded-xl bg-[#FCF9F2] p-3">
              <p className="text-xs text-stone-500">รายได้เฉลี่ยเกษตรกร</p>
              <p className="mt-0.5 font-mono text-base font-semibold text-[#1B365D] tabular-nums">
                {formatBaht(metrics.avgFarmerIncome)} บาท/ราย
              </p>
              <p className="text-[11px] text-stone-500">
                จากผู้ส่งมอบ {metrics.farmerCountWithIncome} ราย
              </p>
            </div>
            <div className="rounded-xl bg-[#FCF9F2] p-3">
              <p className="text-xs text-stone-500">ยอดยืมรอชำระคืน</p>
              <p className="mt-0.5 font-mono text-base font-semibold text-[#88294B] tabular-nums">
                {formatBaht(
                  metrics.pendingLoanValue + metrics.overdueLoanValue
                )}{' '}
                บาท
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
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      >
        <MonthlyFinancialChart transactions={data.transactions} />
      </motion.section>

      {/* Alerts & Recent Transactions Split */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        {/* System Alerts */}
        <div className="lg:col-span-6 silk-card rounded-2xl border border-[#E6DEC8] bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 border-b border-[#EFE9DA] pb-3.5">
            <div>
              <h3 className="text-base font-semibold text-[#1B365D]">
                การแจ้งเตือนคลังและกำหนดชำระคืน
              </h3>
              <p className="text-xs text-stone-500">
                ตรวจสอบสต็อกต่ำ/ล้นคลัง ล็อตเก็บเกิน 6 เดือน - 1 ปี และหนี้ใกล้ครบกำหนด
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-[#88294B] tabular-nums">
              {alerts.length} รายการ
            </span>
          </div>

          {alerts.length === 0 ? (
            <div className="flex items-center gap-3 py-8 text-sm text-[#166534]">
              <ShieldCheck className="h-5 w-5 shrink-0" />
              <span>สถานะคลังและการชำระคืนทั้งหมดอยู่ในเกณฑ์ปกติ</span>
            </div>
          ) : (
            <div className="mt-3 divide-y divide-[#F4EFE4]">
              {alerts.slice(0, 6).map((alert) => {
                const isCritical = alert.severity === 'critical';
                return (
                  <div
                    key={alert.id}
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
                  </div>
                );
              })}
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
          <div className="flex items-center justify-between gap-2 border-b border-[#EFE9DA] pb-3.5">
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

          <div className="mt-3 divide-y divide-[#F4EFE4]">
            {data.transactions.length === 0 ? (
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
              [...data.transactions]
                .sort((a, b) => b.date.localeCompare(a.date))
                .slice(0, 5)
                .map((tx) => {
                  const member = data.members.find((m) => m.id === tx.memberId);
                  const product = data.products.find(
                    (p) => p.id === tx.productId
                  );
                  const isInbound = tx.type === 'INBOUND';
                  return (
                    <div
                      key={tx.id}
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
                    </div>
                  );
                })
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-[#EFE9DA] flex items-center justify-between text-xs text-stone-500">
            <span className="inline-flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-[#B87A14]" />
              รวมรายการทั้งหมด {data.transactions.length} ธุรกรรม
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

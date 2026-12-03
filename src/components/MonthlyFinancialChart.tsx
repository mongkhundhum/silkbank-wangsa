import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowUpRight,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { SilkTransaction } from '../types/silkBank';
import {
  computeMonthlyFinancials,
  formatBaht,
  MonthlyFinancialPoint,
} from '../utils/analytics';
import {
  SILK_FLOW_EASE,
  SilkFlowRibbon,
  SilkValueTransition,
} from './SilkFlowRibbon';

interface MonthlyFinancialChartProps {
  transactions: SilkTransaction[];
}

interface CustomFinancialTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: MonthlyFinancialPoint;
  }>;
  label?: string;
}

const CustomFinancialTooltip: React.FC<CustomFinancialTooltipProps> = ({
  active,
  payload,
  label,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const isPositive = point.netBaht >= 0;

  return (
    <div className="rounded-2xl border border-[#E6DEC8] bg-white/95 p-3.5 shadow-lg backdrop-blur-xs text-xs min-w-[240px]">
      <p className="font-semibold text-[#1B365D] border-b border-[#EFE9DA] pb-1.5 mb-2">
        สรุปการเงิน งวด {label}
      </p>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-stone-700 font-medium">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#166534]" />
            รายรับรวม
          </span>
          <span className="font-mono font-semibold text-[#166534] tabular-nums">
            +{formatBaht(point.incomeBaht)} บาท
          </span>
        </div>
        {(point.cashSaleBaht > 0 || point.loanRepaidBaht > 0) && (
          <div className="pl-4 space-y-0.5 text-[11px] text-stone-500">
            {point.cashSaleBaht > 0 && (
              <div className="flex items-center justify-between gap-3">
                <span>• ขายเงินสด</span>
                <span className="font-mono tabular-nums">
                  {formatBaht(point.cashSaleBaht)} บ.
                </span>
              </div>
            )}
            {point.loanRepaidBaht > 0 && (
              <div className="flex items-center justify-between gap-3">
                <span>• รับชำระคืนยืมทอ</span>
                <span className="font-mono tabular-nums">
                  {formatBaht(point.loanRepaidBaht)} บ.
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-4 pt-0.5">
          <span className="inline-flex items-center gap-1.5 text-stone-700 font-medium">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#88294B]" />
            รายจ่ายรวม (รับซื้อเส้นไหม)
          </span>
          <span className="font-mono font-semibold text-[#88294B] tabular-nums">
            -{formatBaht(point.expenseBaht)} บาท
          </span>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[#EFE9DA] pt-1.5 mt-1.5">
          <span className="text-stone-700 font-medium">ดุลการเงินสุทธิ</span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              isPositive ? 'text-[#166534]' : 'text-[#88294B]'
            }`}
          >
            {isPositive ? '+' : ''}
            {formatBaht(point.netBaht)} บาท
          </span>
        </div>

        {(point.depositValueBaht > 0 || point.loanIssuedBaht > 0) && (
          <div className="border-t border-dashed border-[#EFE9DA] pt-1.5 mt-1.5 space-y-0.5 text-[11px] text-stone-500">
            {point.depositValueBaht > 0 && (
              <div className="flex items-center justify-between gap-3">
                <span>มูลค่ารับฝาก/ค้ำประกัน</span>
                <span className="font-mono tabular-nums">
                  {formatBaht(point.depositValueBaht)} บ.
                </span>
              </div>
            )}
            {point.loanIssuedBaht > 0 && (
              <div className="flex items-center justify-between gap-3">
                <span>มูลค่าให้ยืมวัตถุดิบ</span>
                <span className="font-mono tabular-nums">
                  {formatBaht(point.loanIssuedBaht)} บ.
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

function formatCompactBahtTick(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    const k = value / 1_000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `${value}`;
}

export const MonthlyFinancialChart: React.FC<MonthlyFinancialChartProps> = ({
  transactions,
}) => {
  const [granularity, setGranularity] = useState<'MONTHLY' | 'QUARTERLY'>(
    'MONTHLY'
  );

  const monthlyPoints = useMemo(
    () => computeMonthlyFinancials(transactions),
    [transactions]
  );

  const chartPoints = useMemo<MonthlyFinancialPoint[]>(() => {
    if (granularity === 'MONTHLY') {
      return monthlyPoints;
    }

    const qMap = new Map<string, MonthlyFinancialPoint>();
    monthlyPoints.forEach((p) => {
      const [y, m] = p.monthKey.split('-').map(Number);
      const q = Math.ceil((m || 1) / 3);
      const thaiYear = y + 543;
      const key = `${y}-Q${q}`;
      const existing = qMap.get(key) || {
        monthKey: key,
        label: `Q${q}/${String(thaiYear).slice(2)}`,
        incomeBaht: 0,
        expenseBaht: 0,
        netBaht: 0,
        cashSaleBaht: 0,
        loanRepaidBaht: 0,
        depositValueBaht: 0,
        loanIssuedBaht: 0,
      };
      existing.incomeBaht += p.incomeBaht;
      existing.expenseBaht += p.expenseBaht;
      existing.netBaht += p.netBaht;
      existing.cashSaleBaht += p.cashSaleBaht;
      existing.loanRepaidBaht += p.loanRepaidBaht;
      existing.depositValueBaht += p.depositValueBaht;
      existing.loanIssuedBaht += p.loanIssuedBaht;
      qMap.set(key, existing);
    });

    return Array.from(qMap.values()).sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey)
    );
  }, [monthlyPoints, granularity]);

  const shouldReduceMotion = useReducedMotion();

  const totals = useMemo(() => {
    return chartPoints.reduce(
      (acc, p) => ({
        incomeBaht: acc.incomeBaht + p.incomeBaht,
        expenseBaht: acc.expenseBaht + p.expenseBaht,
        netBaht: acc.netBaht + p.netBaht,
        cashSaleBaht: acc.cashSaleBaht + p.cashSaleBaht,
        loanRepaidBaht: acc.loanRepaidBaht + p.loanRepaidBaht,
      }),
      {
        incomeBaht: 0,
        expenseBaht: 0,
        netBaht: 0,
        cashSaleBaht: 0,
        loanRepaidBaht: 0,
      }
    );
  }, [chartPoints]);

  const flowSignature = `${granularity}-${transactions.length}-${totals.incomeBaht.toFixed(0)}-${totals.expenseBaht.toFixed(0)}`;

  return (
    <div className="silk-card rounded-2xl border border-[#E6DEC8] bg-white p-5 sm:p-6">
      {/* Header & Granularity Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F4EFE4] text-[#1B365D]">
            <Wallet className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#1B365D]">
              สรุปรายรับและรายจ่ายทางการเงินรายเดือน
            </h3>
            <p className="mt-0.5 text-xs text-stone-500">
              เปรียบเทียบกระแสเงินรับ (ขายเงินสด + รับชำระคืน) กับรายจ่ายรับซื้อเส้นไหมเข้าคลังจากธุรกรรมจริง
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl bg-[#F4EFE4] p-1">
          <button
            type="button"
            onClick={() => setGranularity('MONTHLY')}
            className={`relative rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              granularity === 'MONTHLY'
                ? 'text-[#1B365D]'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            {granularity === 'MONTHLY' && (
              <motion.span
                layoutId="financial-granularity-pill"
                transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                className="absolute inset-0 rounded-lg bg-white shadow-xs"
              />
            )}
            <span className="relative z-10">รายเดือน</span>
          </button>
          <button
            type="button"
            onClick={() => setGranularity('QUARTERLY')}
            className={`relative rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              granularity === 'QUARTERLY'
                ? 'text-[#1B365D]'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            {granularity === 'QUARTERLY' && (
              <motion.span
                layoutId="financial-granularity-pill"
                transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                className="absolute inset-0 rounded-lg bg-white shadow-xs"
              />
            )}
            <span className="relative z-10">รายไตรมาส</span>
          </button>
        </div>
      </div>
      <SilkFlowRibbon variant="divider" pulseKey={flowSignature} />

      {/* 3-Column Financial Totals Strip */}
      {chartPoints.length > 0 && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative overflow-hidden rounded-xl border border-emerald-200/70 bg-emerald-50/45 px-4 py-3">
            <SilkFlowRibbon variant="card" pulseKey={flowSignature} />
            <div className="relative z-10 flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#166534]">รายรับรวม</p>
              <ArrowDownLeft className="h-4 w-4 text-[#166534]" />
            </div>
            <p className="relative z-10 mt-1 font-mono text-lg font-bold text-[#166534] tabular-nums">
              <SilkValueTransition
                valueKey={`${granularity}-${totals.incomeBaht.toFixed(0)}`}
              >
                +{formatBaht(totals.incomeBaht)}{' '}
                <span className="text-xs font-normal text-stone-600">บาท</span>
              </SilkValueTransition>
            </p>
            <p className="relative z-10 mt-0.5 text-[11px] text-stone-600 tabular-nums">
              <SilkValueTransition
                valueKey={`${granularity}-${totals.cashSaleBaht.toFixed(0)}-${totals.loanRepaidBaht.toFixed(0)}`}
              >
                ขายสด {formatBaht(totals.cashSaleBaht)} · รับคืนยืมทอ{' '}
                {formatBaht(totals.loanRepaidBaht)} บ.
              </SilkValueTransition>
            </p>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-[#E6DEC8] bg-[#FDF7F8] px-4 py-3">
            <SilkFlowRibbon variant="card" pulseKey={flowSignature} />
            <div className="relative z-10 flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#88294B]">
                รายจ่ายรวม (รับซื้อเส้นไหม)
              </p>
              <ArrowUpRight className="h-4 w-4 text-[#88294B]" />
            </div>
            <p className="relative z-10 mt-1 font-mono text-lg font-bold text-[#88294B] tabular-nums">
              <SilkValueTransition
                valueKey={`${granularity}-${totals.expenseBaht.toFixed(0)}`}
              >
                -{formatBaht(totals.expenseBaht)}{' '}
                <span className="text-xs font-normal text-stone-600">บาท</span>
              </SilkValueTransition>
            </p>
            <p className="relative z-10 mt-0.5 text-[11px] text-stone-600">
              ยอดจ่ายซื้อขาดเส้นไหมเข้าคลังจากสมาชิก
            </p>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-[#EFE9DA] bg-[#FCF9F2] px-4 py-3">
            <SilkFlowRibbon variant="card" pulseKey={flowSignature} />
            <div className="relative z-10 flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#1B365D]">
                ดุลการเงินสุทธิ (รายรับ - รายจ่าย)
              </p>
              {totals.netBaht >= 0 ? (
                <TrendingUp className="h-4 w-4 text-[#166534]" />
              ) : (
                <TrendingDown className="h-4 w-4 text-[#88294B]" />
              )}
            </div>
            <p
              className={`relative z-10 mt-1 font-mono text-lg font-bold tabular-nums ${
                totals.netBaht >= 0 ? 'text-[#166534]' : 'text-[#88294B]'
              }`}
            >
              <SilkValueTransition
                valueKey={`${granularity}-${totals.netBaht.toFixed(0)}`}
              >
                {totals.netBaht >= 0 ? '+' : ''}
                {formatBaht(totals.netBaht)}{' '}
                <span className="text-xs font-normal text-stone-600">บาท</span>
              </SilkValueTransition>
            </p>
            <p className="relative z-10 mt-0.5 text-[11px] text-stone-600">
              {totals.netBaht >= 0
                ? 'กระแสเงินรับมากกว่ารายจ่ายรับซื้อ'
                : 'อยู่ระหว่างสะสมสต็อกวัตถุดิบเข้าคลัง'}
            </p>
          </div>
        </div>
      )}

      {/* Chart Area */}
      {chartPoints.length === 0 ? (
        <div className="py-14 text-center text-sm text-stone-500">
          ยังไม่มีข้อมูลธุรกรรมสำหรับคำนวณรายรับและรายจ่ายรายเดือน
        </div>
      ) : (
        <div className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex flex-wrap items-center gap-5 text-xs text-stone-600">
              <div className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-sm bg-[#166534]" />
                <span>รายรับ (บาท)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-sm bg-[#88294B]" />
                <span>รายจ่ายรับซื้อเข้าคลัง (บาท)</span>
              </div>
            </div>
            <span className="text-[11px] text-stone-400">
              แสดง {chartPoints.length}{' '}
              {granularity === 'MONTHLY' ? 'เดือน' : 'ไตรมาส'}
            </span>
          </div>

          <div className="h-[260px] sm:h-[290px] w-full min-w-0">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={granularity}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.34, ease: SILK_FLOW_EASE }}
                className="h-full w-full"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartPoints}
                    margin={{ top: 8, right: 12, left: -4, bottom: 2 }}
                    barGap={6}
                    barCategoryGap="26%"
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#EFE9DA"
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#57534E', fontSize: 12 }}
                      axisLine={{ stroke: '#E6DEC8' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#78716C', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={formatCompactBahtTick}
                    />
                    <Tooltip
                      content={<CustomFinancialTooltip />}
                      cursor={{ fill: '#FAF6EC', radius: 8 }}
                    />
                    <Bar
                      dataKey="incomeBaht"
                      name="รายรับ (บาท)"
                      fill="#166534"
                      radius={[10, 10, 0, 0]}
                      maxBarSize={42}
                      animationDuration={680}
                      animationEasing="ease-out"
                    />
                    <Bar
                      dataKey="expenseBaht"
                      name="รายจ่าย (บาท)"
                      fill="#88294B"
                      radius={[10, 10, 0, 0]}
                      maxBarSize={42}
                      animationDuration={680}
                      animationEasing="ease-out"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </motion.div>
            </AnimatePresence>
          </div>

          <p className="mt-3 border-t border-[#EFE9DA] pt-2.5 text-[11px] text-stone-500">
            หมายเหตุ: รายรับคำนวณจากยอดขายเงินสดและการรับชำระคืน (เงินสด/เส้นไหม/ผ้าไหมทอเสร็จ) ตามวันที่รับชำระ · รายจ่ายคำนวณจากยอดรับซื้อเส้นไหมขาดให้ธนาคาร (ไม่นับรายการรับฝากหรือฝากค้ำประกัน)
          </p>
        </div>
      )}
    </div>
  );
};

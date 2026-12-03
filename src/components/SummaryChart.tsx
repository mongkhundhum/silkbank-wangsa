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
import { BarChart3, TrendingDown, TrendingUp } from 'lucide-react';
import { SilkTransaction } from '../types/silkBank';
import {
  computeMonthlyTurnover,
  formatBaht,
  formatKg,
  MonthlyTurnoverPoint,
} from '../utils/analytics';
import {
  SILK_FLOW_EASE,
  SilkFlowRibbon,
  SilkValueTransition,
} from './SilkFlowRibbon';

interface SummaryChartProps {
  transactions: SilkTransaction[];
}

interface ChartPoint extends MonthlyTurnoverPoint {
  netKg: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    value?: number;
    payload?: ChartPoint;
  }>;
  label?: string;
}

const CustomSummaryTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  label,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const net = point.inboundKg - point.outboundKg;
  const isPositive = net >= 0;

  return (
    <div className="rounded-2xl border border-[#E6DEC8] bg-white/95 p-3.5 shadow-lg backdrop-blur-xs text-xs min-w-[215px]">
      <p className="font-semibold text-[#1B365D] border-b border-[#EFE9DA] pb-1.5 mb-2">
        งวด {label}
      </p>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-stone-700">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#1B365D]" />
            รับฝาก / รับซื้อ
          </span>
          <span className="font-mono font-semibold text-[#1B365D] tabular-nums">
            {formatKg(point.inboundKg)} กก.
          </span>
        </div>
        <div className="text-right text-[11px] text-stone-400 font-mono tabular-nums -mt-1">
          ({formatBaht(point.inboundValue)} บาท)
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-stone-700">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#C68B24]" />
            เบิกจ่าย / ยืมทอ
          </span>
          <span className="font-mono font-semibold text-[#92600A] tabular-nums">
            {formatKg(point.outboundKg)} กก.
          </span>
        </div>
        <div className="text-right text-[11px] text-stone-400 font-mono tabular-nums -mt-1">
          ({formatBaht(point.outboundValue)} บาท)
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[#EFE9DA] pt-1.5 mt-1.5">
          <span className="text-stone-600 font-medium">ส่วนต่างคลังสุทธิ</span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              isPositive ? 'text-[#166534]' : 'text-[#88294B]'
            }`}
          >
            {isPositive ? '+' : ''}
            {formatKg(net)} กก.
          </span>
        </div>
      </div>
    </div>
  );
};

export const SummaryChart: React.FC<SummaryChartProps> = ({ transactions }) => {
  const [granularity, setGranularity] = useState<'MONTHLY' | 'QUARTERLY'>(
    'MONTHLY'
  );

  const monthlyPoints = useMemo(
    () => computeMonthlyTurnover(transactions),
    [transactions]
  );

  const chartPoints = useMemo<ChartPoint[]>(() => {
    if (granularity === 'MONTHLY') {
      return monthlyPoints.map((p) => ({
        ...p,
        inboundKg: Number(p.inboundKg.toFixed(1)),
        outboundKg: Number(p.outboundKg.toFixed(1)),
        netKg: Number((p.inboundKg - p.outboundKg).toFixed(1)),
      }));
    }

    const qMap = new Map<string, MonthlyTurnoverPoint>();
    monthlyPoints.forEach((p) => {
      const [y, m] = p.monthKey.split('-').map(Number);
      const q = Math.ceil((m || 1) / 3);
      const thaiYear = y + 543;
      const key = `${y}-Q${q}`;
      const existing = qMap.get(key) || {
        monthKey: key,
        label: `Q${q}/${String(thaiYear).slice(2)}`,
        inboundKg: 0,
        outboundKg: 0,
        inboundValue: 0,
        outboundValue: 0,
      };
      existing.inboundKg += p.inboundKg;
      existing.outboundKg += p.outboundKg;
      existing.inboundValue += p.inboundValue;
      existing.outboundValue += p.outboundValue;
      qMap.set(key, existing);
    });

    return Array.from(qMap.values()).map((p) => ({
      ...p,
      inboundKg: Number(p.inboundKg.toFixed(1)),
      outboundKg: Number(p.outboundKg.toFixed(1)),
      netKg: Number((p.inboundKg - p.outboundKg).toFixed(1)),
    }));
  }, [monthlyPoints, granularity]);

  const shouldReduceMotion = useReducedMotion();

  const totals = useMemo(() => {
    const inboundKg = chartPoints.reduce((s, p) => s + p.inboundKg, 0);
    const outboundKg = chartPoints.reduce((s, p) => s + p.outboundKg, 0);
    return {
      inboundKg,
      outboundKg,
      netKg: inboundKg - outboundKg,
    };
  }, [chartPoints]);

  const flowSignature = `${granularity}-${transactions.length}-${totals.inboundKg.toFixed(1)}-${totals.outboundKg.toFixed(1)}`;

  return (
    <div className="silk-card rounded-2xl border border-[#E6DEC8] bg-white p-5 sm:p-6 h-full flex flex-col justify-between">
      <div>
        {/* Header & Granularity Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F4EFE4] text-[#1B365D]">
              <BarChart3 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#1B365D]">
                แนวโน้มรับฝากและเบิกจ่ายเส้นไหม
              </h3>
              <p className="mt-0.5 text-xs text-stone-500">
                เปรียบเทียบน้ำหนักเส้นไหมรับฝาก/รับซื้อเข้าคลัง กับเบิกจ่าย/ยืมทอ (กิโลกรัม)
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
                  layoutId="chart-granularity-pill"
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
                  layoutId="chart-granularity-pill"
                  transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                  className="absolute inset-0 rounded-lg bg-white shadow-xs"
                />
              )}
              <span className="relative z-10">รายไตรมาส</span>
            </button>
          </div>
        </div>
        <SilkFlowRibbon variant="divider" pulseKey={flowSignature} />

        {/* Summary KPI Strip for Committee */}
        {chartPoints.length > 0 && (
          <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl border border-[#EFE9DA] bg-[#FCF9F2] px-4 py-3">
            <div>
              <p className="text-[11px] text-stone-500">รับฝาก / รับซื้อรวม</p>
              <p className="font-mono text-sm font-semibold text-[#1B365D] tabular-nums">
                <SilkValueTransition
                  valueKey={`${granularity}-${totals.inboundKg.toFixed(1)}`}
                >
                  +{formatKg(totals.inboundKg)} กก.
                </SilkValueTransition>
              </p>
            </div>
            <div>
              <p className="text-[11px] text-stone-500">เบิกจ่าย / ยืมทอรวม</p>
              <p className="font-mono text-sm font-semibold text-[#92600A] tabular-nums">
                <SilkValueTransition
                  valueKey={`${granularity}-${totals.outboundKg.toFixed(1)}`}
                >
                  -{formatKg(totals.outboundKg)} กก.
                </SilkValueTransition>
              </p>
            </div>
            <div>
              <p className="text-[11px] text-stone-500">แนวโน้มคลังสุทธิ</p>
              <p
                className={`inline-flex items-center gap-1 font-mono text-sm font-semibold tabular-nums ${
                  totals.netKg >= 0 ? 'text-[#166534]' : 'text-[#88294B]'
                }`}
              >
                {totals.netKg >= 0 ? (
                  <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5 shrink-0" />
                )}
                <SilkValueTransition
                  valueKey={`${granularity}-${totals.netKg.toFixed(1)}`}
                >
                  {totals.netKg >= 0 ? '+' : ''}
                  {formatKg(totals.netKg)} กก.
                </SilkValueTransition>
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Chart Area */}
      {chartPoints.length === 0 ? (
        <div className="py-16 text-center text-sm text-stone-500">
          ยังไม่มีข้อมูลธุรกรรมสำหรับแสดงกราฟเปรียบเทียบรายเดือน
        </div>
      ) : (
        <div className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-5 text-xs text-stone-600">
              <div className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-sm bg-[#1B365D]" />
                <span>รับฝาก / รับซื้อ (กก.)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-sm bg-[#C68B24]" />
                <span>เบิกจ่าย / ยืมทอ (กก.)</span>
              </div>
            </div>
            <span className="text-[11px] text-stone-400">
              แสดง {chartPoints.length}{' '}
              {granularity === 'MONTHLY' ? 'เดือน' : 'ไตรมาส'}
            </span>
          </div>

          <div className="h-[250px] sm:h-[270px] w-full min-w-0">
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
                    margin={{ top: 8, right: 8, left: -12, bottom: 2 }}
                    barGap={6}
                    barCategoryGap="24%"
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
                      tickFormatter={(value: number) => `${value}`}
                    />
                    <Tooltip
                      content={<CustomSummaryTooltip />}
                      cursor={{ fill: '#FAF6EC', radius: 8 }}
                    />
                    <Bar
                      dataKey="inboundKg"
                      name="รับฝาก / รับซื้อ (กก.)"
                      fill="#1B365D"
                      radius={[10, 10, 0, 0]}
                      maxBarSize={38}
                      animationDuration={680}
                      animationEasing="ease-out"
                    />
                    <Bar
                      dataKey="outboundKg"
                      name="เบิกจ่าย / ยืมทอ (กก.)"
                      fill="#C68B24"
                      radius={[10, 10, 0, 0]}
                      maxBarSize={38}
                      animationDuration={680}
                      animationEasing="ease-out"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      )}
    </div>
  );
};

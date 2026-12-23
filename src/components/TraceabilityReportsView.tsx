import React, { useMemo, useState } from 'react';
import {
  Download,
  GitBranch,
  Printer,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { SilkBankData } from '../types/silkBank';
import {
  DEFAULT_BANK_EMBLEM_SRC,
  formatBankFullAddress,
  formatMemberFullAddress,
  resolveBankProfile,
} from '../data/wangHinSaSeed';
import {
  computeExecutiveMetrics,
  computeProductInventory,
  daysBetween,
  formatBaht,
  formatKg,
  formatThaiDate,
} from '../utils/analytics';
import { exportSericultureExcelReport } from '../utils/exportReports';
import { sanitizeMemberPhotoUrl } from '../utils/imageHelper';
import { ReportPrintModal } from './ReportPrintModal';

interface TraceabilityReportsViewProps {
  data: SilkBankData;
}

export const TraceabilityReportsView: React.FC<TraceabilityReportsViewProps> = ({
  data,
}) => {
  const [lotSearch, setLotSearch] = useState('');
  const [selectedLotId, setSelectedLotId] = useState<string>(
    data.lots[0]?.id || ''
  );
  const [emblemError, setEmblemError] = useState(false);
  const [isReportPrintOpen, setIsReportPrintOpen] = useState(false);

  const metrics = useMemo(() => computeExecutiveMetrics(data), [data]);
  const inventory = useMemo(() => computeProductInventory(data), [data]);
  const bp = useMemo(() => resolveBankProfile(data.bankProfile), [data.bankProfile]);
  const fullAddress = useMemo(() => formatBankFullAddress(bp), [bp]);
  const emblemSrc = sanitizeMemberPhotoUrl(bp.logoUrl) || DEFAULT_BANK_EMBLEM_SRC;

  const matchingLots = useMemo(() => {
    if (!lotSearch.trim()) return data.lots;
    const q = lotSearch.toLowerCase();
    return data.lots.filter((l) => {
      const prod = data.products.find((p) => p.id === l.productId);
      const mem = data.members.find((m) => m.id === l.producerMemberId);
      return (
        l.lotNo.toLowerCase().includes(q) ||
        (prod?.name.toLowerCase().includes(q) ?? false) ||
        (mem?.fullName.toLowerCase().includes(q) ?? false)
      );
    });
  }, [data.lots, data.members, data.products, lotSearch]);

  const activeLot = useMemo(
    () =>
      data.lots.find((l) => l.id === selectedLotId) ||
      matchingLots[0] ||
      data.lots[0],
    [data.lots, matchingLots, selectedLotId]
  );

  const traceabilityChain = useMemo(() => {
    if (!activeLot) return null;
    const product = data.products.find((p) => p.id === activeLot.productId);
    const producer = data.members.find(
      (m) => m.id === activeLot.producerMemberId
    );
    const inboundTxs = data.transactions.filter(
      (t) => !t.isVoided && t.lotId === activeLot.id && t.type === 'INBOUND'
    );
    const outboundTxs = data.transactions.filter(
      (t) => !t.isVoided && t.lotId === activeLot.id && t.type === 'OUTBOUND'
    );
    const adjustments = data.adjustments.filter(
      (a) => a.lotId === activeLot.id
    );
    return {
      lot: activeLot,
      product,
      producer,
      inboundTxs,
      outboundTxs,
      adjustments,
      ageDays: daysBetween(activeLot.receivedDate),
    };
  }, [activeLot, data]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-stone-900">
            รายงานกรมหม่อนไหมและการตรวจสอบย้อนกลับ (Traceability)
          </h2>
          <p className="text-xs text-stone-500">
            สืบค้นแหล่งที่มาของเส้นไหมรายล็อตเพื่อรองรับมาตรฐาน GI / ตรานกยูงพระราชทาน
            และส่งออกรายงานราชการ
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportSericultureExcelReport(data)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#142947] active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Export Excel (.xlsx) กรมหม่อนไหม
          </button>
          <button
            type="button"
            onClick={() => setIsReportPrintOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-800 hover:bg-stone-50 active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            พิมพ์รายงาน A4 (PDF)
          </button>
        </div>
      </div>

      {/* Traceability Explorer */}
      <section className="no-print grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-4 rounded-2xl border border-[#E6DEC8] bg-white p-4 space-y-3 shadow-2xs">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={lotSearch}
              onChange={(e) => setLotSearch(e.target.value)}
              placeholder="ค้นหา Lot No., ชื่อเกษตรกร, เกรด..."
              className="min-h-[38px] w-full rounded-xl border border-stone-300 pl-9 pr-3 text-sm focus:border-[#1B365D] focus:outline-none"
            />
          </div>

          <div className="max-h-[420px] divide-y divide-stone-100 overflow-y-auto">
            {matchingLots.length === 0 ? (
              <p className="px-3 py-8 text-center text-xs text-stone-500">
                {data.lots.length === 0
                  ? 'ยังไม่มีล็อตเส้นไหมในคลัง (ล็อตจะถูกสร้างเมื่อบันทึกรับฝาก/รับซื้อเข้าคลัง)'
                  : 'ไม่พบล็อตที่ตรงกับคำค้นหา'}
              </p>
            ) : (
              matchingLots.map((lot) => {
                const prod = data.products.find((p) => p.id === lot.productId);
                const isSelected = activeLot?.id === lot.id;
                return (
                  <button
                    key={lot.id}
                    type="button"
                    onClick={() => setSelectedLotId(lot.id)}
                    className={`w-full text-left py-3 px-3 rounded-xl transition-colors ${
                      isSelected ? 'bg-[#FCF9F2] font-medium' : 'hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#1B365D]">
                        {lot.lotNo}
                      </span>
                      <span className="font-mono text-xs text-stone-500 tabular-nums">
                        เหลือ {lot.remainingWeightKg.toFixed(1)} กก.
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-stone-800">
                      {prod?.name}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      ผลิต {lot.productionPeriod} · {lot.storageLocation}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Chain of Custody Details */}
        <div className="lg:col-span-8 rounded-2xl border border-[#E6DEC8] bg-white p-5 sm:p-6 shadow-2xs">
          {traceabilityChain ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6DEC8] pb-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-[#92400E]">
                    <GitBranch className="h-4 w-4" />
                    <span>สายพานตรวจสอบย้อนกลับ (GI / ตรานกยูงพระราชทาน)</span>
                  </div>
                  <h3 className="mt-1 font-mono text-lg font-bold text-stone-900">
                    Lot No. {traceabilityChain.lot.lotNo}
                  </h3>
                  <p className="text-sm text-stone-700">
                    {traceabilityChain.product?.name} ·{' '}
                    {traceabilityChain.product?.qualityGrade}
                  </p>
                </div>

                <div className="text-right">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                      traceabilityChain.lot.giCertified
                        ? 'text-emerald-800'
                        : 'text-stone-600'
                    }`}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {traceabilityChain.lot.giCertified
                      ? 'ผ่านเกณฑ์ตรวจย้อนกลับ GI'
                      : 'มาตรฐานกลุ่มวิสาหกิจชุมชน'}
                  </span>
                  <p className="mt-0.5 text-xs text-stone-500 tabular-nums">
                    อายุเก็บรักษา {traceabilityChain.ageDays} วัน
                  </p>
                </div>
              </div>

              {/* 4-Step Traceability Grid */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-[#E6DEC8] bg-[#FCF9F2] p-4">
                  <p className="text-xs font-medium text-stone-500">
                    01. แหล่งผลิตต้นทาง (เกษตรกร)
                  </p>
                  <p className="mt-1 text-sm font-semibold text-stone-900">
                    {traceabilityChain.producer?.fullName || '-'}
                  </p>
                  <p className="mt-0.5 text-xs text-stone-600">
                    รหัสสมาชิก {traceabilityChain.producer?.memberCode} ·{' '}
                    {formatMemberFullAddress(traceabilityChain.producer) || '-'}
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    ช่วงเวลาสาวไหม/ผลิต:{' '}
                    <strong className="text-stone-800">
                      {traceabilityChain.lot.productionPeriod}
                    </strong>
                  </p>
                </div>

                <div className="rounded-lg border border-[#E6DEC8] bg-[#FCF9F2] p-4">
                  <p className="text-xs font-medium text-stone-500">
                    02. การรับเข้าและคลังจัดเก็บ
                  </p>
                  <p className="mt-1 text-sm font-semibold text-stone-900">
                    {traceabilityChain.lot.storageLocation}
                  </p>
                  <p className="mt-0.5 text-xs text-stone-600 tabular-nums">
                    วันที่รับเข้า:{' '}
                    {formatThaiDate(traceabilityChain.lot.receivedDate)}
                  </p>
                  <p className="mt-1 text-xs text-stone-600 tabular-nums">
                    น้ำหนักตั้งต้น {traceabilityChain.lot.initialWeightKg.toFixed(1)} กก. · คงเหลือ{' '}
                    {traceabilityChain.lot.remainingWeightKg.toFixed(1)} กก.
                  </p>
                </div>
              </div>

              {/* Outbound Recipients & Adjustments */}
              <div className="space-y-3">
                <p className="text-xs font-semibold text-stone-700">
                  03. ประวัติการกระจายวัตถุดิบไปยังผู้ทอผ้า / ผู้รับซื้อ (
                  {traceabilityChain.outboundTxs.length} รายการ)
                </p>
                {traceabilityChain.outboundTxs.length === 0 ? (
                  <p className="rounded-lg border border-[#E6DEC8] p-3 text-xs text-stone-500">
                    ล็อตนี้ยังไม่มีการจ่ายออกจากคลัง
                  </p>
                ) : (
                  <div className="divide-y divide-stone-100 rounded-lg border border-[#E6DEC8]">
                    {traceabilityChain.outboundTxs.map((tx) => {
                      const receiver = data.members.find(
                        (m) => m.id === tx.memberId
                      );
                      return (
                        <div
                          key={tx.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <p className="font-medium text-stone-900">
                              {receiver?.fullName || tx.memberId} (
                              {tx.subType})
                            </p>
                            <p className="text-stone-500">
                              ใบเสร็จ {tx.receiptNo} · {formatThaiDate(tx.date)}
                            </p>
                          </div>
                          <div className="text-right font-mono tabular-nums">
                            <p className="font-semibold text-stone-900">
                              {tx.weightKg.toFixed(1)} กก.
                            </p>
                            <p className="text-stone-500">
                              {formatBaht(tx.totalValue)} บาท
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {traceabilityChain.adjustments.length > 0 && (
                  <div className="pt-2">
                    <p className="text-xs font-semibold text-stone-700">
                      04. ประวัติปรับปรุงสต็อกในล็อตนี้
                    </p>
                    <div className="mt-1.5 divide-y divide-stone-100 rounded-lg border border-[#E6DEC8]">
                      {traceabilityChain.adjustments.map((adj) => (
                        <div
                          key={adj.id}
                          className="flex items-center justify-between px-3.5 py-2 text-xs"
                        >
                          <span>
                            {formatThaiDate(adj.date)} · {adj.reason} (
                            {adj.notes})
                          </span>
                          <span className="font-mono font-medium tabular-nums">
                            {adj.deltaWeightKg > 0 ? '+' : ''}
                            {adj.deltaWeightKg.toFixed(1)} กก.
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-stone-500">
              ยังไม่มีข้อมูลล็อตสำหรับตรวจสอบ
            </p>
          )}
        </div>
      </section>

      {/* Official Printable A4 Summary Report for Department of Sericulture */}
      <section className="print-a4 official-doc overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white shadow-2xs print:rounded-none print:border-0 print:shadow-none">
        <div className="p-6 sm:p-8">
        <div className="flex items-center justify-between gap-4 border-b border-stone-300 pb-5">
          <div className="flex items-center gap-4">
            {!emblemError ? (
              <img
                src={emblemSrc}
                alt={`ตราสัญลักษณ์ ${bp.bankName}`}
                referrerPolicy="no-referrer"
                onError={() => setEmblemError(true)}
                className="h-16 w-16 rounded-lg border border-[#E6DEC8] object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-[#E6DEC8] bg-[#FCF9F2] text-xs font-bold text-[#1B365D]">
                ธม
              </div>
            )}
            <div>
              <h3 className="text-lg font-bold text-stone-900">
                รายงานสรุปผลการดำเนินงาน {bp.bankName}
              </h3>
              <p className="text-xs text-stone-600">
                {bp.organizationName} · สำหรับเจ้าหน้าที่กรมหม่อนไหม / ศูนย์หม่อนไหมเฉลิมพระเกียรติฯ
              </p>
              <p className="mt-0.5 text-xs text-stone-500">
                {fullAddress}
                {bp.phone ? ` · โทร ${bp.phone}` : ''} · ก่อตั้ง{' '}
                {formatThaiDate(bp.establishedDate)}
                {bp.registrationNo ? ` · ทะเบียน ${bp.registrationNo}` : ''} · ข้อมูล ณ วันที่{' '}
                {formatThaiDate(new Date().toISOString().slice(0, 10))}
              </p>
            </div>
          </div>
        </div>

        {/* Summary Metrics Table */}
        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4 text-xs">
          <div className="rounded-lg border border-[#E6DEC8] p-3">
            <p className="text-stone-500">สต็อกคงเหลือรวม</p>
            <p className="mt-1 font-mono text-base font-bold text-stone-900 tabular-nums">
              {formatKg(metrics.totalInventoryKg)} กก.
            </p>
          </div>
          <div className="rounded-lg border border-[#E6DEC8] p-3">
            <p className="text-stone-500">มูลค่าหมุนเวียนรวม</p>
            <p className="mt-1 font-mono text-base font-bold text-stone-900 tabular-nums">
              {formatBaht(metrics.totalEconomicCirculation)} บ.
            </p>
          </div>
          <div className="rounded-lg border border-[#E6DEC8] p-3">
            <p className="text-stone-500">ประหยัดต้นทุนผู้ทอ</p>
            <p className="mt-1 font-mono text-base font-bold text-stone-900 tabular-nums">
              {formatBaht(metrics.weaverCostSavings)} บ.
            </p>
          </div>
          <div className="rounded-lg border border-[#E6DEC8] p-3">
            <p className="text-stone-500">อัตราชำระคืน / NPL</p>
            <p className="mt-1 font-mono text-base font-bold text-stone-900 tabular-nums">
              {metrics.repaymentRatePercent.toFixed(1)}% /{' '}
              {metrics.nplRatioPercent.toFixed(1)}%
            </p>
          </div>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-y border-stone-300 bg-[#FAF9F6] font-semibold text-stone-700">
                <th className="px-3 py-2">ประเภทและชนิดเส้นไหม</th>
                <th className="px-3 py-2">เกรดตรานกยูง / คุณภาพ</th>
                <th className="px-3 py-2 text-right">คงเหลือ (กก.)</th>
                <th className="px-3 py-2">สถานะความเพียงพอ</th>
                <th className="px-3 py-2 text-right">มูลค่าประเมิน (บาท)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {inventory.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-stone-500">
                    ยังไม่มีข้อมูลประเภทและเกรดเส้นไหมในระบบ
                  </td>
                </tr>
              ) : (
                inventory.map(({ product, totalKg, totalValue, stockStatus }) => (
                  <tr key={product.id}>
                    <td className="px-3 py-2">
                      {product.name} ({product.silkCategory})
                    </td>
                    <td className="px-3 py-2">{product.qualityGrade}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {totalKg.toFixed(1)}
                    </td>
                    <td className="px-3 py-2">
                      {stockStatus === 'LOW'
                        ? 'ขาดแคลน/ต่ำกว่าเกณฑ์'
                        : stockStatus === 'OVER'
                        ? 'ล้นคลัง'
                        : 'สมดุลปกติ'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {formatBaht(totalValue)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        </div>
      </section>

      <ReportPrintModal
        isOpen={isReportPrintOpen}
        data={data}
        selectedLot={activeLot}
        onClose={() => setIsReportPrintOpen(false)}
      />
    </div>
  );
};

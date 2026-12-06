import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  Printer,
  X,
} from 'lucide-react';
import { SilkBankData, StorageLot } from '../types/silkBank';
import {
  DEFAULT_BANK_EMBLEM_SRC,
  formatBankFullAddress,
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
import {
  downloadPrintableElement,
  triggerNativePrint,
} from '../utils/printHelper';
import { sanitizeMemberPhotoUrl } from '../utils/imageHelper';

interface ReportPrintModalProps {
  isOpen: boolean;
  data: SilkBankData;
  selectedLot?: StorageLot;
  onClose: () => void;
}

export const ReportPrintModal: React.FC<ReportPrintModalProps> = ({
  isOpen,
  data,
  selectedLot,
  onClose,
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [emblemError, setEmblemError] = useState(false);
  const [includeLotTrace, setIncludeLotTrace] = useState(true);
  const [printBlockedHint, setPrintBlockedHint] = useState(false);
  const [downloadedNotice, setDownloadedNotice] = useState(false);

  const metrics = useMemo(() => computeExecutiveMetrics(data), [data]);
  const inventory = useMemo(() => computeProductInventory(data), [data]);

  const lotInfo = useMemo(() => {
    if (!selectedLot) return null;
    const product = data.products.find((p) => p.id === selectedLot.productId);
    const producer = data.members.find(
      (m) => m.id === selectedLot.producerMemberId
    );
    return {
      lot: selectedLot,
      product,
      producer,
      ageDays: daysBetween(selectedLot.receivedDate),
    };
  }, [data.members, data.products, selectedLot]);

  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('has-print-modal');
    setPrintBlockedHint(false);
    setDownloadedNotice(false);
    return () => {
      document.body.classList.remove('has-print-modal');
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const todayStr = new Date().toISOString().slice(0, 10);
  const bp = resolveBankProfile(data.bankProfile);
  const fullAddress = formatBankFullAddress(bp);
  const emblemSrc = sanitizeMemberPhotoUrl(bp.logoUrl) || DEFAULT_BANK_EMBLEM_SRC;

  const handlePrint = () => {
    setPrintBlockedHint(false);
    triggerNativePrint(() => {
      setPrintBlockedHint(true);
    });
  };

  const handleDownloadHtml = () => {
    const safeFileBase = bp.bankName.replace(/[^\u0E00-\u0E7Fa-zA-Z0-9_-]+/g, '_');
    const ok = downloadPrintableElement(sheetRef.current, {
      title: `รายงาน_${safeFileBase}_${todayStr}`,
      filename: `รายงาน_${safeFileBase}_${todayStr}.html`,
      pageSize: 'A4',
    });
    if (ok) {
      setDownloadedNotice(true);
    }
  };

  return createPortal(
    <div
      className="print-modal-reset fixed inset-0 z-50 flex items-start justify-center bg-stone-900/55 p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="print-modal-card my-2 w-full max-w-4xl rounded-xl border border-[#E6DEC8] bg-white shadow-xl overflow-hidden">
        {/* Toolbar */}
        <div className="no-print silk-khit-trim" aria-hidden="true" />
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#E6DEC8] px-5 py-3.5">
          <div>
            <h3 className="text-base font-semibold text-[#1B365D]">
              จัดพิมพ์รายงานสรุปผลขนาด A4 (กรมหม่อนไหม / คณะกรรมการกลุ่ม)
            </h3>
            <p className="text-xs text-stone-500">
              จัดรูปแบบกระดาษ A4 สำหรับยื่นรายงานหรือบันทึกเป็นไฟล์ PDF
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lotInfo && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E6DEC8] bg-[#FCF9F2] px-2.5 py-1.5 text-xs text-stone-700">
                <input
                  type="checkbox"
                  checked={includeLotTrace}
                  onChange={(e) => setIncludeLotTrace(e.target.checked)}
                  className="rounded border-stone-300 text-[#1B365D]"
                />
                <span>แนบข้อมูลย้อนกลับล็อต {lotInfo.lot.lotNo}</span>
              </label>
            )}

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1B365D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#142947] whitespace-nowrap"
            >
              <Printer className="h-4 w-4 text-[#F4D58D]" />
              สั่งพิมพ์รายงาน A4
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4B98C] bg-[#FCF9F2] px-3.5 py-2 text-xs font-medium text-[#1B365D] hover:bg-[#F3ECE0] whitespace-nowrap"
            >
              <Download className="h-4 w-4 text-[#B87A14]" />
              บันทึกไฟล์พร้อมพิมพ์ (.html)
            </button>
            <button
              type="button"
              onClick={() => exportSericultureExcelReport(data)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Fallback notice when iframe/mobile blocks window.print() */}
        {printBlockedHint && (
          <div className="no-print border-b border-amber-200 bg-amber-50 px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
              <span>
                หน้าต่างพรีวิว/มือถือในระบบนี้จำกัดการสั่งพิมพ์โดยตรง กรุณากด{' '}
                <strong>&ldquo;บันทึกไฟล์พร้อมพิมพ์ (.html)&rdquo;</strong>{' '}
                เพื่อดาวน์โหลดไฟล์ไปเปิดพิมพ์หรือบันทึกเป็น PDF ในเบราว์เซอร์ได้เลยครับ
              </span>
            </div>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="rounded-md bg-amber-700 px-3 py-1.5 font-medium text-white hover:bg-amber-800 whitespace-nowrap"
            >
              ดาวน์โหลดไฟล์สำหรับพิมพ์ทันที
            </button>
          </div>
        )}

        {downloadedNotice && (
          <div className="no-print border-b border-emerald-200 bg-emerald-50 px-5 py-2.5 text-xs text-emerald-900">
            บันทึกไฟล์รายงานสำหรับพิมพ์เรียบร้อยแล้ว สามารถเปิดไฟล์ที่ดาวน์โหลดเพื่อกดสั่งพิมพ์หรือแชร์เป็น PDF ได้ทันที
          </div>
        )}

        {/* Printable A4 Document */}
        <div className="bg-[#F2EDE2] p-4 sm:p-6 print:bg-white print:p-0">
          <div
            ref={sheetRef}
            className="print-a4 mx-auto overflow-hidden rounded-xl border border-[#E6DEC8] bg-white shadow-sm print:rounded-none print:border-none print:shadow-none"
          >
            <div className="silk-khit-trim" aria-hidden="true" />
            <div className="p-6 sm:p-8 space-y-5">
              {/* Official Header */}
              <div className="flex items-center justify-between gap-4 border-b border-stone-300 pb-4">
                <div className="flex items-center gap-4">
                  {!emblemError ? (
                    <img
                      src={emblemSrc}
                      alt={`ตราสัญลักษณ์ ${bp.bankName}`}
                      referrerPolicy="no-referrer"
                      onError={() => setEmblemError(true)}
                      className="h-16 w-16 rounded-lg border border-[#E6DEC8] object-cover shrink-0"
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-[#E6DEC8] bg-[#FCF9F2] text-xs font-bold text-[#1B365D] shrink-0">
                      ธม
                    </div>
                  )}
                  <div>
                    <h2 className="text-lg font-bold text-stone-900">
                      รายงานสรุปผลการดำเนินงาน {bp.bankName}
                    </h2>
                    <p className="text-xs text-stone-600">
                      {bp.organizationName} · สำหรับเจ้าหน้าที่กรมหม่อนไหม / ศูนย์หม่อนไหมเฉลิมพระเกียรติฯ
                    </p>
                    <p className="mt-0.5 text-xs text-stone-500">
                      {fullAddress}
                      {bp.phone ? ` · โทร ${bp.phone}` : ''} · ก่อตั้ง{' '}
                      {formatThaiDate(bp.establishedDate)}
                      {bp.registrationNo ? ` · ทะเบียน ${bp.registrationNo}` : ''} · ข้อมูล ณ วันที่{' '}
                      {formatThaiDate(todayStr)}
                    </p>
                  </div>
                </div>
              </div>

              {/* KPI Grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-lg border border-[#E6DEC8] p-3">
                  <p className="text-stone-500">สต็อกคงเหลือรวม</p>
                  <p className="mt-1 font-mono text-base font-bold text-stone-900 tabular-nums">
                    {formatKg(metrics.totalInventoryKg)} กก.
                  </p>
                  <p className="text-[11px] text-stone-500 tabular-nums">
                    มูลค่า {formatBaht(metrics.totalInventoryValue)} บ.
                  </p>
                </div>
                <div className="rounded-lg border border-[#E6DEC8] p-3">
                  <p className="text-stone-500">มูลค่าหมุนเวียนรวม</p>
                  <p className="mt-1 font-mono text-base font-bold text-stone-900 tabular-nums">
                    {formatBaht(metrics.totalEconomicCirculation)} บ.
                  </p>
                  <p className="text-[11px] text-stone-500 tabular-nums">
                    หมุนเวียน {metrics.turnoverRatio.toFixed(2)} เท่า
                  </p>
                </div>
                <div className="rounded-lg border border-[#E6DEC8] p-3">
                  <p className="text-stone-500">ประหยัดต้นทุนผู้ทอ</p>
                  <p className="mt-1 font-mono text-base font-bold text-stone-900 tabular-nums">
                    {formatBaht(metrics.weaverCostSavings)} บ.
                  </p>
                  <p className="text-[11px] text-stone-500 tabular-nums">
                    สมาชิก {data.members.length} ราย
                  </p>
                </div>
                <div className="rounded-lg border border-[#E6DEC8] p-3">
                  <p className="text-stone-500">อัตราชำระคืน / NPL</p>
                  <p className="mt-1 font-mono text-base font-bold text-stone-900 tabular-nums">
                    {metrics.repaymentRatePercent.toFixed(1)}% /{' '}
                    {metrics.nplRatioPercent.toFixed(1)}%
                  </p>
                  <p className="text-[11px] text-stone-500 tabular-nums">
                    ยอดให้ยืม {formatBaht(metrics.totalLoanValue)} บ.
                  </p>
                </div>
              </div>

              {/* Inventory Table */}
              <div className="overflow-x-auto print:overflow-visible">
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
                    {inventory.map(
                      ({ product, totalKg, totalValue, stockStatus }) => (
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
                      )
                    )}
                  </tbody>
                </table>
              </div>

              {/* Optional Selected Lot Traceability Section */}
              {includeLotTrace && lotInfo && (
                <div className="rounded-lg border border-[#E6DEC8] bg-[#FCF9F2] p-4 text-xs space-y-1.5">
                  <p className="font-semibold text-[#1B365D]">
                    ข้อมูลตรวจสอบย้อนกลับประจำล็อต (GI Traceability): Lot{' '}
                    <span className="font-mono">{lotInfo.lot.lotNo}</span>
                  </p>
                  <p className="text-stone-700">
                    ชนิดไหม: {lotInfo.product?.name} ·{' '}
                    {lotInfo.product?.qualityGrade} ·{' '}
                    {lotInfo.lot.giCertified
                      ? 'ผ่านเกณฑ์ตรวจย้อนกลับ GI'
                      : 'มาตรฐานกลุ่มวิสาหกิจชุมชน'}
                  </p>
                  <p className="text-stone-600">
                    เกษตรกรต้นทาง: {lotInfo.producer?.fullName || '-'} (
                    {lotInfo.producer?.memberCode}) · ผลิต{' '}
                    {lotInfo.lot.productionPeriod} · คลัง{' '}
                    {lotInfo.lot.storageLocation} · อายุจัดเก็บ{' '}
                    {lotInfo.ageDays} วัน (คงเหลือ{' '}
                    {lotInfo.lot.remainingWeightKg.toFixed(1)} กก.)
                  </p>
                </div>
              )}

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-8 pt-6 text-center text-xs">
                <div>
                  <div className="mx-auto h-8 w-52 border-b border-dotted border-stone-400" />
                  <p className="mt-1.5 text-stone-700">
                    ผู้จัดทำรายงาน / {bp.registrarTitle}
                    {bp.chairpersonName ? ` (${bp.chairpersonName})` : ''}
                  </p>
                </div>
                <div>
                  <div className="mx-auto h-8 w-52 border-b border-dotted border-stone-400" />
                  <p className="mt-1.5 text-stone-700">
                    เจ้าหน้าที่กรมหม่อนไหม / ผู้ตรวจประเมิน
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

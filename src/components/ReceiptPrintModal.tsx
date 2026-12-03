import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Download, Printer, X } from 'lucide-react';
import {
  BankProfile,
  Member,
  SilkProduct,
  SilkTransaction,
} from '../types/silkBank';
import { formatBankFullAddress, resolveBankProfile } from '../data/wangHinSaSeed';
import { formatBaht, formatKgAndKheed, formatThaiDate } from '../utils/analytics';
import {
  downloadPrintableElement,
  triggerNativePrint,
} from '../utils/printHelper';

interface ReceiptPrintModalProps {
  transaction: SilkTransaction | null;
  member?: Member;
  product?: SilkProduct;
  bankProfile?: BankProfile;
  onClose: () => void;
}

export const ReceiptPrintModal: React.FC<ReceiptPrintModalProps> = ({
  transaction,
  member,
  product,
  bankProfile,
  onClose,
}) => {
  const [paperMode, setPaperMode] = useState<'THERMAL' | 'A4'>('THERMAL');
  const [printBlockedHint, setPrintBlockedHint] = useState(false);
  const [downloadedNotice, setDownloadedNotice] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!transaction) return;
    document.body.classList.add('has-print-modal');
    setPrintBlockedHint(false);
    setDownloadedNotice(false);
    return () => {
      document.body.classList.remove('has-print-modal');
    };
  }, [transaction]);

  if (!transaction) return null;

  const isInbound = transaction.type === 'INBOUND';
  const bp = resolveBankProfile(bankProfile);
  const fullAddress = formatBankFullAddress(bp);

  const handlePrint = () => {
    setPrintBlockedHint(false);
    triggerNativePrint(() => {
      setPrintBlockedHint(true);
    });
  };

  const handleDownloadHtml = () => {
    const ok = downloadPrintableElement(sheetRef.current, {
      title: `ใบเสร็จ_${transaction.receiptNo}`,
      filename: `ใบเสร็จ_${transaction.receiptNo}.html`,
      pageSize: paperMode === 'THERMAL' ? '80mm' : 'A4',
    });
    if (ok) {
      setDownloadedNotice(true);
    }
  };

  return createPortal(
    <div
      className="print-modal-reset fixed inset-0 z-50 flex items-start justify-center bg-stone-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="print-modal-card my-auto w-full max-w-3xl rounded-xl border border-stone-200 bg-white shadow-xl overflow-hidden">
        {/* Toolbar (hidden on print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-stone-900">
              ตัวอย่างใบเสร็จ / ใบสำคัญรายการ
            </span>
            <div className="ml-2 inline-flex rounded-lg bg-stone-100 p-1">
              <button
                type="button"
                onClick={() => setPaperMode('THERMAL')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  paperMode === 'THERMAL'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                เครื่องพิมพ์ความร้อน 80mm
              </button>
              <button
                type="button"
                onClick={() => setPaperMode('A4')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  paperMode === 'A4'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                กระดาษมาตรฐาน A4
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#1E3A5F] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#162d4a]"
            >
              <Printer className="h-4 w-4" />
              สั่งพิมพ์เอกสาร
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              <Download className="h-4 w-4" />
              ไฟล์พร้อมพิมพ์ (.html)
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

        {printBlockedHint && (
          <div className="no-print border-b border-amber-200 bg-amber-50 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
              <span>
                หน้าต่างพรีวิว/มือถือจำกัดการพิมพ์โดยตรง กรุณากด{' '}
                <strong>&ldquo;ไฟล์พร้อมพิมพ์ (.html)&rdquo;</strong>{' '}
                เพื่อเปิดพิมพ์หรือบันทึก PDF
              </span>
            </div>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="rounded-md bg-amber-700 px-3 py-1 font-medium text-white hover:bg-amber-800 whitespace-nowrap"
            >
              ดาวน์โหลดทันที
            </button>
          </div>
        )}

        {downloadedNotice && (
          <div className="no-print border-b border-emerald-200 bg-emerald-50 px-5 py-2 text-xs text-emerald-900">
            บันทึกไฟล์ใบเสร็จพร้อมพิมพ์แล้ว สามารถเปิดไฟล์ที่ดาวน์โหลดเพื่อกดสั่งพิมพ์ได้ทันที
          </div>
        )}

        {/* Printable Paper Preview */}
        <div className="bg-stone-100 p-6 print:bg-white print:p-0">
          <div
            ref={sheetRef}
            className={`mx-auto bg-white text-stone-900 shadow-sm border border-stone-200 ${
              paperMode === 'THERMAL'
                ? 'print-thermal max-w-[320px] p-5 text-xs'
                : 'print-a4 max-w-[700px] p-8 text-sm'
            }`}
          >
            {/* Header */}
            <div className="border-b border-dashed border-stone-400 pb-3 text-center">
              <p className="font-bold text-stone-900">{bp.bankName}</p>
              <p className="mt-0.5 text-[11px] text-stone-600">
                {bp.organizationName}
              </p>
              <p className="mt-0.5 text-[10px] text-stone-500">
                {fullAddress}
                {bp.phone ? ` · โทร ${bp.phone}` : ''}
              </p>
              <p className="mt-1 font-semibold underline">
                {isInbound
                  ? 'ใบรับฝาก / ใบสำคัญรับซื้อเส้นไหม'
                  : 'ใบเบิกถอน / สัญญายืมวัตถุดิบเส้นไหม'}
              </p>
              {transaction.isVoided && (
                <div className="mt-2 rounded border-2 border-red-600 bg-red-50 px-2 py-1 text-center text-[11px] font-bold text-red-700">
                  *** เอกสารนี้ถูกยกเลิกรายการแล้ว (VOID) ***
                  {transaction.voidReason ? ` · เหตุผล: ${transaction.voidReason}` : ''}
                </div>
              )}
            </div>

            {/* Meta */}
            <div className="mt-3 space-y-1 border-b border-dashed border-stone-300 pb-3">
              <div className="flex justify-between gap-2">
                <span className="text-stone-500">เลขที่เอกสาร:</span>
                <span className="font-mono font-semibold tabular-nums">
                  {transaction.receiptNo}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-stone-500">วันที่ทำรายการ:</span>
                <span className="tabular-nums">
                  {formatThaiDate(transaction.date)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-stone-500">รูปแบบรายการ:</span>
                <span className="font-medium">{transaction.subType}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-stone-500">สมาชิก/ผู้ทำรายการ:</span>
                <span className="text-right font-medium">
                  {member?.fullName || transaction.memberId}
                </span>
              </div>
              {member && (
                <div className="flex justify-between gap-2">
                  <span className="text-stone-500">รหัสสมาชิก:</span>
                  <span className="font-mono tabular-nums">
                    {member.memberCode}
                  </span>
                </div>
              )}
            </div>

            {/* Line Item */}
            <div className="mt-3 border-b border-dashed border-stone-300 pb-3">
              <p className="font-semibold text-stone-900">
                {product?.name || transaction.productId}
              </p>
              <p className="mt-0.5 text-[11px] text-stone-600">
                {product?.silkCategory} · {product?.qualityGrade} · ล็อต{' '}
                <span className="font-mono">{transaction.lotNo}</span>
              </p>

              <div className="mt-2.5 space-y-1">
                <div className="flex justify-between">
                  <span className="text-stone-600">น้ำหนักสุทธิ:</span>
                  <span className="font-mono font-medium tabular-nums">
                    {transaction.weightKg.toFixed(1)} กก. (
                    {formatKgAndKheed(transaction.weightKg)})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600">ราคาประเมินต่อ กก.:</span>
                  <span className="font-mono tabular-nums">
                    {formatBaht(transaction.unitPricePerKg)} บาท
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 text-sm font-bold border-t border-stone-200">
                  <span>มูลค่ารวมสุทธิ:</span>
                  <span className="font-mono tabular-nums">
                    {formatBaht(transaction.totalValue)} บาท
                  </span>
                </div>
              </div>
            </div>

            {/* Due date / Repayment info if loan */}
            {(transaction.dueDate || transaction.repaymentMethod || transaction.repaidFabricDetail) && (
              <div className="mt-3 rounded border border-stone-300 bg-stone-50 p-2 text-[11px]">
                {transaction.dueDate && (
                  <div className="flex justify-between">
                    <span>กำหนดวันส่งคืน:</span>
                    <span className="font-semibold tabular-nums">
                      {formatThaiDate(transaction.dueDate)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between mt-0.5">
                  <span>สถานะการชำระคืน:</span>
                  <span>{transaction.repaymentStatus}</span>
                </div>
                {transaction.repaymentMethod && (
                  <div className="flex justify-between mt-0.5">
                    <span>รูปแบบรับคืนจริง:</span>
                    <span className="font-medium">{transaction.repaymentMethod}</span>
                  </div>
                )}
                {transaction.repaidFabricDetail && (
                  <div className="flex justify-between gap-2 mt-0.5">
                    <span>รายละเอียดผ้าไหมทอเสร็จ:</span>
                    <span className="text-right font-medium">
                      {transaction.repaidFabricDetail}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Signatures */}
            <div
              className={`mt-6 grid gap-4 pt-2 text-center text-[11px] ${
                paperMode === 'A4' ? 'grid-cols-2 mt-10' : 'grid-cols-2'
              }`}
            >
              <div>
                <div className="h-8 border-b border-dotted border-stone-400" />
                <p className="mt-1 text-stone-600">
                  ผู้ส่งมอบ / ผู้เบิกรับ ({member?.fullName || 'สมาชิก'})
                </p>
              </div>
              <div>
                <div className="h-8 border-b border-dotted border-stone-400" />
                <p className="mt-1 text-stone-600">
                  ผู้บันทึก ({transaction.recordedBy})
                </p>
              </div>
            </div>

            <p className="mt-5 text-center text-[10px] text-stone-400">
              {bp.documentFooterNote}
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

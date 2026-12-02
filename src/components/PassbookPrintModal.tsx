import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  BookOpen,
  Download,
  FileSpreadsheet,
  Printer,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { BankProfile, Member } from '../types/silkBank';
import {
  DEFAULT_BANK_EMBLEM_SRC,
  formatBankFullAddress,
  resolveBankProfile,
} from '../data/wangHinSaSeed';
import {
  buildMemberSearchUrl,
  formatBaht,
  formatThaiDate,
  maskNationalId,
} from '../utils/analytics';
import {
  exportMemberPassbookExcel,
  PassbookLedgerExportRow,
} from '../utils/exportReports';
import {
  downloadPrintableElement,
  triggerNativePrint,
} from '../utils/printHelper';
import { sanitizeMemberPhotoUrl } from '../utils/imageHelper';

interface PassbookPrintModalProps {
  isOpen: boolean;
  member: Member | null;
  bankProfile?: BankProfile;
  showFullNationalId: boolean;
  passbookData: {
    depositedKg: number;
    depositedValue: number;
    totalSalesIncome: number;
    outstandingLoanBaht: number;
    ledger: PassbookLedgerExportRow[];
  };
  onClose: () => void;
}

export const PassbookPrintModal: React.FC<PassbookPrintModalProps> = ({
  isOpen,
  member,
  bankProfile,
  showFullNationalId,
  passbookData,
  onClose,
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [emblemError, setEmblemError] = useState(false);
  const [printBlockedHint, setPrintBlockedHint] = useState(false);
  const [downloadedNotice, setDownloadedNotice] = useState(false);

  useEffect(() => {
    if (!isOpen || !member) return;
    document.body.classList.add('has-print-modal');
    setPrintBlockedHint(false);
    setDownloadedNotice(false);
    return () => {
      document.body.classList.remove('has-print-modal');
    };
  }, [isOpen, member]);

  if (!isOpen || !member) return null;

  const todayStr = new Date().toISOString().slice(0, 10);
  const bp = resolveBankProfile(bankProfile);
  const fullAddress = formatBankFullAddress(bp);
  const emblemSrc = sanitizeMemberPhotoUrl(bp.logoUrl) || DEFAULT_BANK_EMBLEM_SRC;

  const handlePrint = () => {
    setPrintBlockedHint(false);
    triggerNativePrint(() => {
      setPrintBlockedHint(true);
    });
  };

  const handleDownloadHtml = () => {
    const ok = downloadPrintableElement(sheetRef.current, {
      title: `สมุดบัญชีธนาคารไหม_${member.memberCode}_${member.fullName}`,
      filename: `สมุดบัญชี_${member.memberCode}_${todayStr}.html`,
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
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-[#1B365D]" />
            <div>
              <h3 className="text-base font-semibold text-[#1B365D]">
                ตัวอย่างพิมพ์สมุดบัญชีสมาชิก ({member.memberCode})
              </h3>
              <p className="text-xs text-stone-500">
                ขนาดมาตรฐาน A4 สำหรับพิมพ์ให้สมาชิกเก็บเป็นหลักฐานหรือบันทึกเป็น PDF
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1B365D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#142947] whitespace-nowrap"
            >
              <Printer className="h-4 w-4 text-[#F4D58D]" />
              สั่งพิมพ์สมุดบัญชี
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
              onClick={() => exportMemberPassbookExcel(member, passbookData, bp)}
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
            บันทึกไฟล์สมุดบัญชีสำหรับพิมพ์เรียบร้อยแล้ว สามารถเปิดไฟล์ที่ดาวน์โหลดเพื่อกดสั่งพิมพ์หรือแชร์เป็น PDF ได้ทันที
          </div>
        )}

        {/* Printable Sheet */}
        <div className="bg-[#F2EDE2] p-4 sm:p-6 print:bg-white print:p-0">
          <div
            ref={sheetRef}
            className="print-a4 mx-auto overflow-hidden rounded-xl border border-[#E6DEC8] bg-white shadow-sm print:rounded-none print:border-none print:shadow-none"
          >
            <div className="silk-khit-trim" aria-hidden="true" />
            <div className="p-5 sm:p-8 space-y-5">
              {/* Official Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-300 pb-4">
                <div className="flex items-center gap-3.5">
                  {!emblemError ? (
                    <img
                      src={emblemSrc}
                      alt={`ตราสัญลักษณ์ ${bp.bankName}`}
                      referrerPolicy="no-referrer"
                      onError={() => setEmblemError(true)}
                      className="h-14 w-14 rounded-lg border border-[#E6DEC8] object-cover shrink-0"
                    />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-[#E6DEC8] bg-[#FCF9F2] text-xs font-bold text-[#1B365D] shrink-0">
                      ธม
                    </div>
                  )}
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-[#1B365D]">
                      สมุดบัญชี{bp.bankName}
                    </h2>
                    <p className="text-xs text-stone-600">
                      {bp.organizationName} · บัญชีฝาก-เบิก-ยืมเส้นไหมรายบุคคล
                    </p>
                    <p className="text-[11px] text-stone-500">
                      {fullAddress}
                      {bp.phone ? ` · โทร ${bp.phone}` : ''} · ก่อตั้ง{' '}
                      {formatThaiDate(bp.establishedDate)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-right text-xs text-stone-600">
                  <div>
                    <p>
                      รหัสสมาชิก:{' '}
                      <span className="font-mono font-bold text-[#1B365D]">
                        {member.memberCode}
                      </span>
                    </p>
                    <p className="mt-0.5">
                      พิมพ์ ณ วันที่ {formatThaiDate(todayStr)}
                    </p>
                  </div>
                  <div className="rounded border border-[#D4B98C] bg-white p-1 shrink-0">
                    <QRCodeSVG
                      value={buildMemberSearchUrl(member.memberCode)}
                      size={48}
                      level="M"
                      fgColor="#1B365D"
                      bgColor="#ffffff"
                    />
                  </div>
                </div>
              </div>

              {/* Member Profile Block */}
              <div className="grid grid-cols-1 gap-2 rounded-lg border border-[#E6DEC8] bg-[#FCF9F2] p-4 text-xs sm:grid-cols-2">
                <p>
                  <span className="text-stone-500">ชื่อ-นามสกุล:</span>{' '}
                  <strong className="text-stone-900">{member.fullName}</strong>
                </p>
                <p>
                  <span className="text-stone-500">บทบาทสมาชิก:</span>{' '}
                  <strong className="text-stone-900">{member.role}</strong>
                </p>
                <p>
                  <span className="text-stone-500">เลขบัตรประชาชน:</span>{' '}
                  <span className="font-mono text-stone-900">
                    {showFullNationalId
                      ? member.nationalId
                      : maskNationalId(member.nationalId)}
                  </span>
                </p>
                <p>
                  <span className="text-stone-500">เบอร์ติดต่อ:</span>{' '}
                  <span className="font-mono text-stone-900">{member.phone}</span>
                </p>
                <p className="sm:col-span-2">
                  <span className="text-stone-500">ที่อยู่ / สังกัด:</span>{' '}
                  <span className="text-stone-900">
                    {member.village} {member.subDistrict} {member.district} ·{' '}
                    {member.communityGroup}
                  </span>
                </p>
              </div>

              {/* Balance Summary */}
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg border border-[#E6DEC8] p-3">
                  <p className="text-stone-500">ยอดฝากเส้นไหมคงเหลือ</p>
                  <p className="mt-1 font-mono text-base font-bold text-stone-900 tabular-nums">
                    {passbookData.depositedKg.toFixed(1)} กก.
                  </p>
                  <p className="text-[11px] text-stone-500 tabular-nums">
                    มูลค่า {formatBaht(passbookData.depositedValue)} บ.
                  </p>
                </div>
                <div className="rounded-lg border border-[#E6DEC8] p-3">
                  <p className="text-stone-500">ยอดยืมค้างชำระ</p>
                  <p
                    className={`mt-1 font-mono text-base font-bold tabular-nums ${
                      passbookData.outstandingLoanBaht > 0
                        ? 'text-red-700'
                        : 'text-emerald-800'
                    }`}
                  >
                    {formatBaht(passbookData.outstandingLoanBaht)} บ.
                  </p>
                  <p className="text-[11px] text-stone-500">
                    {passbookData.outstandingLoanBaht > 0
                      ? 'มียอดรอส่งคืน'
                      : 'ไม่มีหนี้ค้าง'}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E6DEC8] p-3">
                  <p className="text-stone-500">รายได้ขายไหมสะสม</p>
                  <p className="mt-1 font-mono text-base font-bold text-stone-900 tabular-nums">
                    {formatBaht(passbookData.totalSalesIncome)} บ.
                  </p>
                  <p className="text-[11px] text-stone-500">
                    ตั้งแต่ {formatThaiDate(member.joinedDate)}
                  </p>
                </div>
              </div>

              {/* Ledger Table */}
              <div className="overflow-x-auto print:overflow-visible rounded-lg border border-[#E6DEC8]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E6DEC8] bg-[#FCF9F2] font-semibold text-stone-700">
                      <th className="px-2.5 py-2">วันที่ / เลขที่</th>
                      <th className="px-2.5 py-2">รายการ / ชนิดเส้นไหม</th>
                      <th className="px-2.5 py-2 text-right">รับเข้า/ฝาก</th>
                      <th className="px-2.5 py-2 text-right">เบิก/ยืม</th>
                      <th className="px-2.5 py-2 text-right">มูลค่า (บาท)</th>
                      <th className="px-2.5 py-2">สถานะคืน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {passbookData.ledger.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-3 py-6 text-center text-stone-500"
                        >
                          ยังไม่มีประวัติธุรกรรมในสมุดบัญชี
                        </td>
                      </tr>
                    ) : (
                      passbookData.ledger.map((row, idx) => (
                        <tr key={row.id || `${row.receiptNo}-${idx}`}>
                          <td className="px-2.5 py-2 tabular-nums">
                            <p className="font-medium text-stone-900">
                              {formatThaiDate(row.date)}
                            </p>
                            <p className="font-mono text-[10px] text-stone-500">
                              {row.receiptNo}
                            </p>
                          </td>
                          <td className="px-2.5 py-2">
                            <p className="font-medium text-stone-800">
                              {row.desc}
                            </p>
                            <p className="text-[11px] text-stone-500">
                              {row.productName}
                            </p>
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono font-medium text-emerald-800 tabular-nums">
                            {row.inKg > 0 ? `+${row.inKg.toFixed(1)} กก.` : '-'}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono font-medium text-amber-800 tabular-nums">
                            {row.outKg > 0 ? `-${row.outKg.toFixed(1)} กก.` : '-'}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono font-semibold text-stone-900 tabular-nums">
                            {formatBaht(row.amountBaht)}
                          </td>
                          <td className="px-2.5 py-2 text-stone-600">
                            {row.statusNote}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Signature Lines */}
              <div className="grid grid-cols-2 gap-8 pt-6 text-center text-xs">
                <div>
                  <div className="mx-auto h-8 w-48 border-b border-dotted border-stone-400" />
                  <p className="mt-1.5 text-stone-700">
                    ลงชื่อสมาชิก ({member.fullName})
                  </p>
                </div>
                <div>
                  <div className="mx-auto h-8 w-48 border-b border-dotted border-stone-400" />
                  <p className="mt-1.5 text-stone-700">
                    {bp.registrarTitle}
                    {bp.chairpersonName ? ` (${bp.chairpersonName})` : ''}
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

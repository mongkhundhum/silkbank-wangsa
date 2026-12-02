import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  Printer,
  RotateCw,
  Upload,
  User as UserIcon,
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
  formatThaiDate,
  maskNationalId,
} from '../utils/analytics';
import {
  downloadPrintableElement,
  triggerNativePrint,
} from '../utils/printHelper';
import {
  compressMemberPhotoFile,
  sanitizeMemberPhotoUrl,
} from '../utils/imageHelper';

interface MemberIdCardModalProps {
  member: Member | null;
  bankProfile?: BankProfile;
  canViewFullNationalId: boolean;
  canEditPhoto?: boolean;
  onSaveMemberPhoto?: (memberId: string, photoUrl: string | undefined) => void;
  onClose: () => void;
}

export const MemberIdCardModal: React.FC<MemberIdCardModalProps> = ({
  member,
  bankProfile,
  canViewFullNationalId,
  canEditPhoto = false,
  onSaveMemberPhoto,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<'BOTH' | 'FRONT' | 'BACK'>('BOTH');
  const [photoUrl, setPhotoUrl] = useState<string | null>(() =>
    sanitizeMemberPhotoUrl(member?.photoUrl)
  );
  const [photoStatusMsg, setPhotoStatusMsg] = useState<string | null>(null);
  const [photoErrorMsg, setPhotoErrorMsg] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [showFullNid, setShowFullNid] = useState(false);
  const [cardTypeLabel, setCardTypeLabel] = useState('สมาชิกสามัญ');
  const [expiryLabel, setExpiryLabel] = useState('ตลอดสมาชิกภาพ');
  const [emblemError, setEmblemError] = useState(false);
  const [printBlockedHint, setPrintBlockedHint] = useState(false);
  const [downloadedNotice, setDownloadedNotice] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPhotoUrl(sanitizeMemberPhotoUrl(member?.photoUrl));
    setPhotoStatusMsg(null);
    setPhotoErrorMsg(null);
  }, [member?.id, member?.photoUrl]);

  useEffect(() => {
    if (!member) return;
    document.body.classList.add('has-print-modal');
    setPrintBlockedHint(false);
    setDownloadedNotice(false);
    return () => {
      document.body.classList.remove('has-print-modal');
    };
  }, [member]);

  const memberSearchUrl = useMemo(() => {
    if (!member) return '';
    return buildMemberSearchUrl(member.memberCode);
  }, [member]);

  if (!member) return null;

  const handlePrintCards = () => {
    setViewMode('BOTH');
    setPrintBlockedHint(false);
    setTimeout(() => {
      triggerNativePrint(() => setPrintBlockedHint(true));
    }, 60);
  };

  const handleDownloadCardsHtml = () => {
    setViewMode('BOTH');
    setTimeout(() => {
      const ok = downloadPrintableElement(sheetRef.current, {
        title: `บัตรสมาชิก_${member.memberCode}_${member.fullName}`,
        filename: `บัตรสมาชิก_${member.memberCode}.html`,
        pageSize: 'A4',
      });
      if (ok) setDownloadedNotice(true);
    }, 60);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoErrorMsg(null);
    setPhotoStatusMsg(null);
    setIsUploadingPhoto(true);
    try {
      const compressedDataUrl = await compressMemberPhotoFile(file);
      setPhotoUrl(compressedDataUrl);
      if (canEditPhoto && onSaveMemberPhoto) {
        onSaveMemberPhoto(member.id, compressedDataUrl);
        setPhotoStatusMsg('บันทึกรูปภาพลงฐานข้อมูลสมาชิกแล้ว (แสดงผลทุกเครื่อง)');
      } else {
        setPhotoStatusMsg('อัปโหลดรูปชั่วคราวสำหรับพิมพ์บัตรแล้ว');
      }
    } catch (err) {
      setPhotoErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้'
      );
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    setPhotoUrl(null);
    setPhotoErrorMsg(null);
    if (canEditPhoto && onSaveMemberPhoto) {
      onSaveMemberPhoto(member.id, undefined);
      setPhotoStatusMsg('ลบรูปถ่ายออกจากประวัติสมาชิกแล้ว');
    } else {
      setPhotoStatusMsg(null);
    }
  };

  const displayNid =
    canViewFullNationalId && showFullNid
      ? member.nationalId
      : maskNationalId(member.nationalId);

  const issueDateStr = formatThaiDate(new Date().toISOString().slice(0, 10));
  const bp = resolveBankProfile(bankProfile);
  const fullAddress = formatBankFullAddress(bp);
  const emblemSrc = sanitizeMemberPhotoUrl(bp.logoUrl) || DEFAULT_BANK_EMBLEM_SRC;

  return createPortal(
    <div
      className="print-modal-reset fixed inset-0 z-50 flex items-center justify-center bg-stone-900/55 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="print-modal-card my-6 w-full max-w-4xl rounded-xl border border-[#E6DEC8] bg-white shadow-xl overflow-hidden">
        {/* Top Control Bar (hidden on print) */}
        <div className="no-print silk-khit-trim" aria-hidden="true" />
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#E6DEC8] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <CreditCard className="h-5 w-5 text-[#1B365D]" />
            <div>
              <h3 className="text-base font-semibold text-[#1B365D]">
                ออกบัตรประจำตัวสมาชิก (หน้า - หลัง)
              </h3>
              <p className="text-xs text-stone-500">
                ขนาดมาตรฐานบัตร CR80 (85.6 × 54 มม.) รองรับการพิมพ์ตัดเคลือบแข็ง
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-[#F4EFE4] p-1">
              {[
                { id: 'BOTH', label: 'แสดงคู่ (หน้า-หลัง)' },
                { id: 'FRONT', label: 'ด้านหน้า' },
                { id: 'BACK', label: 'ด้านหลัง' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewMode(m.id as typeof viewMode)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    viewMode === m.id
                      ? 'bg-white text-[#1B365D] shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handlePrintCards}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#1B365D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#142947] whitespace-nowrap"
            >
              <Printer className="h-4 w-4 text-[#F4D58D]" />
              พิมพ์บัตร (หน้า-หลัง)
            </button>

            <button
              type="button"
              onClick={handleDownloadCardsHtml}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4B98C] bg-[#FCF9F2] px-3 py-2 text-xs font-medium text-[#1B365D] hover:bg-[#F3ECE0] whitespace-nowrap"
            >
              <Download className="h-4 w-4 text-[#B87A14]" />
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

        {/* Quick Customization Toolbar (hidden on print) */}
        <div className="no-print border-b border-[#E6DEC8] bg-[#FCF9F2] px-5 py-3 flex flex-wrap items-center gap-4 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#D9CEB8] bg-white px-3 py-1.5 font-medium text-[#1B365D] hover:bg-[#F5EFE2]">
            <Upload className="h-3.5 w-3.5 text-[#B87A14]" />
            <span>
              {isUploadingPhoto
                ? 'กำลังย่อและบันทึกรูป...'
                : photoUrl
                ? 'เปลี่ยนรูปถ่ายสมาชิก'
                : 'อัปโหลดรูปถ่ายสมาชิก'}
            </span>
            <input
              type="file"
              accept="image/*"
              disabled={isUploadingPhoto}
              onChange={handlePhotoUpload}
              className="hidden"
            />
          </label>

          {photoUrl && (
            <button
              type="button"
              onClick={handleRemovePhoto}
              className="text-stone-500 hover:text-red-700 underline"
            >
              ลบรูปถ่าย
            </button>
          )}

          <div className="flex items-center gap-2">
            <span className="text-stone-600">ประเภทบัตร:</span>
            <select
              value={cardTypeLabel}
              onChange={(e) => setCardTypeLabel(e.target.value)}
              className="rounded-md border border-[#D9CEB8] bg-white px-2 py-1 text-xs text-stone-900"
            >
              <option value="สมาชิกสามัญ">สมาชิกสามัญ</option>
              <option value="คณะกรรมการกลุ่ม">คณะกรรมการกลุ่ม</option>
              <option value="กลุ่มทอผ้าเครือข่าย">กลุ่มทอผ้าเครือข่าย</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-stone-600">อายุบัตร:</span>
            <select
              value={expiryLabel}
              onChange={(e) => setExpiryLabel(e.target.value)}
              className="rounded-md border border-[#D9CEB8] bg-white px-2 py-1 text-xs text-stone-900"
            >
              <option value="ตลอดสมาชิกภาพ">ตลอดสมาชิกภาพ</option>
              <option value="3 ปี นับจากวันออกบัตร">3 ปี นับจากวันออกบัตร</option>
              <option value="5 ปี นับจากวันออกบัตร">5 ปี นับจากวันออกบัตร</option>
            </select>
          </div>

          {canViewFullNationalId && (
            <button
              type="button"
              onClick={() => setShowFullNid((v) => !v)}
              className="ml-auto inline-flex items-center gap-1 font-medium text-[#1B365D] hover:underline"
            >
              {showFullNid ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" /> ซ่อนเลขบัตร ปชช.
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" /> แสดงเลขบัตร ปชช. เต็ม
                </>
              )}
            </button>
          )}
        </div>

        {printBlockedHint && (
          <div className="no-print border-b border-amber-200 bg-amber-50 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
              <span>
                หน้าต่างพรีวิว/มือถือจำกัดการพิมพ์โดยตรง กรุณากด{' '}
                <strong>&ldquo;ไฟล์พร้อมพิมพ์ (.html)&rdquo;</strong>{' '}
                เพื่อดาวน์โหลดไปเปิดสั่งพิมพ์หรือบันทึกเป็น PDF
              </span>
            </div>
            <button
              type="button"
              onClick={handleDownloadCardsHtml}
              className="rounded-md bg-amber-700 px-3 py-1 font-medium text-white hover:bg-amber-800 whitespace-nowrap"
            >
              ดาวน์โหลดทันที
            </button>
          </div>
        )}

        {downloadedNotice && (
          <div className="no-print border-b border-emerald-200 bg-emerald-50 px-5 py-2 text-xs text-emerald-900">
            บันทึกไฟล์บัตรสมาชิกพร้อมพิมพ์แล้ว สามารถเปิดไฟล์ที่ดาวน์โหลดเพื่อกดสั่งพิมพ์ได้ทันที
          </div>
        )}

        {photoStatusMsg && (
          <div className="no-print border-b border-emerald-200 bg-emerald-50/80 px-5 py-2 text-xs font-medium text-emerald-900">
            {photoStatusMsg}
          </div>
        )}

        {photoErrorMsg && (
          <div className="no-print border-b border-red-200 bg-red-50 px-5 py-2 text-xs font-medium text-red-800">
            {photoErrorMsg}
          </div>
        )}

        {/* Card Sheet Canvas */}
        <div
          ref={sheetRef}
          className="bg-[#F2EDE2] p-5 sm:p-8 print:bg-white print:p-4"
        >
          <div
            className={`mx-auto grid gap-6 items-start justify-items-center ${
              viewMode === 'BOTH'
                ? 'grid-cols-1 md:grid-cols-2 max-w-[740px]'
                : 'grid-cols-1 max-w-[360px]'
            }`}
          >
            {/* FRONT OF CARD */}
            {(viewMode === 'BOTH' || viewMode === 'FRONT') && (
              <div className="w-full max-w-[356px]">
                <div className="no-print mb-2 flex items-center justify-between text-xs font-medium text-stone-600">
                  <span>ด้านหน้าบัตร (Front)</span>
                  {viewMode !== 'BOTH' && (
                    <button
                      type="button"
                      onClick={() => setViewMode('BACK')}
                      className="inline-flex items-center gap-1 text-[#1B365D] hover:underline"
                    >
                      <RotateCw className="h-3 w-3" /> พลิกดูด้านหลัง
                    </button>
                  )}
                </div>

                {/* CR80 Card Front (aspect ~1.586:1) */}
                <div className="id-card-cr80 relative aspect-[85.6/54] w-full overflow-hidden rounded-xl border border-[#D4B98C] bg-white shadow-md print:shadow-none print:rounded-lg print:border-dashed print:border-stone-400 flex flex-col justify-between">
                  {/* Top Silk Khit Trim & Royal Indigo Header */}
                  <div>
                    <div className="silk-khit-trim" aria-hidden="true" />
                    <div className="silk-hero-surface px-3.5 py-2 text-white flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {!emblemError ? (
                          <img
                            src={emblemSrc}
                            alt={`ตราสัญลักษณ์ ${bp.bankName}`}
                            referrerPolicy="no-referrer"
                            onError={() => setEmblemError(true)}
                            className="h-7 w-7 shrink-0 rounded border border-[#F4D58D]/60 object-cover"
                          />
                        ) : (
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[#F4D58D]/60 bg-white/10 text-[9px] font-bold text-[#F4D58D]">
                            ธม
                          </div>
                        )}
                        <div className="min-w-0 leading-tight">
                          <p className="truncate font-display text-[11px] font-bold text-white">
                            {bp.bankName}
                          </p>
                          <p className="truncate text-[9px] text-[#F4D58D]">
                            บัตรประจำตัวสมาชิก · {cardTypeLabel}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-[10px] font-semibold text-[#F4D58D] shrink-0 tabular-nums">
                        {member.memberCode}
                      </span>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="silk-weave-surface flex-1 px-3.5 py-2.5 flex items-center gap-3">
                    {/* Portrait Box */}
                    <div className="h-[74px] w-[60px] shrink-0 overflow-hidden rounded-md border border-[#D4B98C] bg-white flex flex-col items-center justify-center">
                      {photoUrl ? (
                        <img
                          src={photoUrl}
                          alt={member.fullName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-stone-400">
                          <UserIcon className="h-6 w-6 text-[#1B365D]/40" />
                          <span className="mt-0.5 text-[8px] text-stone-400">
                            รูปสมาชิก
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Member Info */}
                    <div className="min-w-0 flex-1 space-y-0.5 text-[10px] leading-snug text-stone-800">
                      <p className="truncate font-display text-xs font-bold text-[#1B365D]">
                        {member.fullName}
                      </p>
                      <p className="truncate text-[9.5px] font-semibold text-[#88294B]">
                        บทบาท: {member.role}
                      </p>
                      <p className="truncate font-mono text-[9px] text-stone-600 tabular-nums">
                        ปชช: {displayNid}
                      </p>
                      <p className="truncate text-[9px] text-stone-600">
                        ที่อยู่: {member.village} {member.subDistrict}{' '}
                        {member.district}
                      </p>
                      <p className="truncate text-[9px] text-stone-600">
                        โทร: <span className="font-mono">{member.phone}</span>
                      </p>
                    </div>
                  </div>

                  {/* Card Front Footer */}
                  <div className="border-t border-[#E6DEC8] bg-[#FCF9F2] px-3.5 py-1.5 flex items-center justify-between text-[8.5px] text-stone-600">
                    <span className="truncate font-medium text-[#1B365D]">
                      {member.communityGroup}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums">
                      ออกบัตร {issueDateStr}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* BACK OF CARD */}
            {(viewMode === 'BOTH' || viewMode === 'BACK') && (
              <div className="w-full max-w-[356px]">
                <div className="no-print mb-2 flex items-center justify-between text-xs font-medium text-stone-600">
                  <span>ด้านหลังบัตร (Back)</span>
                  {viewMode !== 'BOTH' && (
                    <button
                      type="button"
                      onClick={() => setViewMode('FRONT')}
                      className="inline-flex items-center gap-1 text-[#1B365D] hover:underline"
                    >
                      <RotateCw className="h-3 w-3" /> พลิกดูด้านหน้า
                    </button>
                  )}
                </div>

                {/* CR80 Card Back */}
                <div className="id-card-cr80 relative aspect-[85.6/54] w-full overflow-hidden rounded-xl border border-[#D4B98C] bg-white shadow-md print:shadow-none print:rounded-lg print:border-dashed print:border-stone-400 flex flex-col justify-between">
                  {/* Top Woven Khit Trim */}
                  <div>
                    <div className="silk-khit-trim" aria-hidden="true" />
                    <div className="border-b border-[#E6DEC8] bg-[#FCF9F2] px-3.5 py-1.5 flex items-center justify-between">
                      <span className="font-display text-[10px] font-semibold text-[#1B365D]">
                        ข้อกำหนดและสิทธิประโยชน์สมาชิก
                      </span>
                      <span className="font-mono text-[9px] text-[#88294B] tabular-nums">
                        {member.memberCode}
                      </span>
                    </div>
                  </div>

                  {/* Back Content: Rules + Verification QR Matrix */}
                  <div className="silk-weave-surface flex-1 px-3.5 py-2 flex items-center gap-3">
                    <div className="flex-1 space-y-1 text-[8.5px] leading-relaxed text-stone-700">
                      <p>
                        1. ใช้แสดงตนเพื่อฝาก ขาย ยืมเส้นไหม และปรับปรุงสมุดบัญชีที่{' '}
                        {bp.bankName}
                      </p>
                      <p>
                        2. บัตรนี้ใช้เฉพาะบุคคล ห้ามโอนสิทธิ์ให้ผู้อื่น
                      </p>
                      <p>
                        3. หากบัตรสูญหายหรือชำรุด กรุณาแจ้งคณะกรรมการกลุ่มเพื่อออกบัตรใหม่
                      </p>
                      <p className="pt-0.5 font-medium text-[#1B365D]">
                        อายุบัตร: {expiryLabel}
                      </p>
                    </div>

                    {/* Scannable QR Code linking back to Member Search */}
                    <div className="shrink-0 flex flex-col items-center">
                      <div className="rounded border border-[#D4B98C] bg-white p-1">
                        <QRCodeSVG
                          value={memberSearchUrl}
                          size={56}
                          level="M"
                          fgColor="#1B365D"
                          bgColor="#ffffff"
                          title={`สแกนเปิดข้อมูลสมาชิก ${member.memberCode}`}
                        />
                      </div>
                      <span className="mt-0.5 font-mono text-[7.5px] text-stone-600">
                        สแกนค้นหา {member.memberCode}
                      </span>
                    </div>
                  </div>

                  {/* Card Back Footer: Signature & Contact */}
                  <div className="border-t border-[#E6DEC8] bg-[#FCF9F2] px-3.5 py-1.5 flex items-end justify-between gap-2 text-[8px] text-stone-600">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#1B365D]">
                        ที่ทำการ: {fullAddress}
                      </p>
                      <p className="truncate text-stone-500">
                        {bp.phone ? `โทร ${bp.phone} · ` : ''}
                        ก่อตั้ง {formatThaiDate(bp.establishedDate)} · สมาชิกตั้งแต่{' '}
                        {formatThaiDate(member.joinedDate)}
                      </p>
                    </div>
                    <div className="text-center shrink-0">
                      <div className="w-24 border-b border-dotted border-stone-400 h-3 mx-auto" />
                      <p className="mt-0.5 text-stone-600">
                        {bp.chairpersonName
                          ? `${bp.chairpersonName}`
                          : bp.registrarTitle}
                      </p>
                      {bp.chairpersonName && (
                        <p className="text-[7px] text-stone-500">
                          {bp.registrarTitle}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <p className="mt-5 text-center text-[11px] text-stone-500 print:text-stone-600">
            คำแนะนำการพิมพ์: ตั้งค่ากระดาษ A4 แนวตั้ง เปิดตัวเลือก &quot;Background graphics&quot; เพื่อพิมพ์ลายผ้าไหมและสีบัตรให้คมชัด แล้วตัดตามเส้นประ
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
};

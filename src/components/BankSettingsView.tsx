import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  Cloud,
  CloudOff,
  FileText,
  Landmark,
  MapPin,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { BankProfile } from '../types/silkBank';
import {
  DEFAULT_BANK_EMBLEM_SRC,
  DEFAULT_BANK_PROFILE,
  formatBankFullAddress,
  resolveBankProfile,
} from '../data/wangHinSaSeed';
import { formatThaiDate } from '../utils/analytics';
import {
  compressMemberPhotoFile,
  sanitizeMemberPhotoUrl,
} from '../utils/imageHelper';

interface BankSettingsViewProps {
  bankProfile: BankProfile;
  isCloudConnected: boolean;
  cloudModeLabel: string;
  hasBankProfileTab: boolean | null;
  onSaveBankProfile: (profile: BankProfile) => Promise<{
    sheetSynced: boolean;
    sheetSyncError?: string;
  }>;
  onOpenDatabaseSettings: () => void;
}

export const BankSettingsView: React.FC<BankSettingsViewProps> = ({
  bankProfile,
  isCloudConnected,
  cloudModeLabel,
  hasBankProfileTab,
  onSaveBankProfile,
  onOpenDatabaseSettings,
}) => {
  const [draft, setDraft] = useState<BankProfile>(() =>
    resolveBankProfile(bankProfile)
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [previewEmblemError, setPreviewEmblemError] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    setDraft(resolveBankProfile(bankProfile));
    setPreviewEmblemError(false);
  }, [bankProfile]);

  const previewProfile = useMemo(() => resolveBankProfile(draft), [draft]);
  const fullAddress = useMemo(
    () => formatBankFullAddress(previewProfile),
    [previewProfile]
  );

  const operatingAgeLabel = useMemo(() => {
    if (!previewProfile.establishedDate) return '';
    const start = new Date(`${previewProfile.establishedDate}T00:00:00`);
    if (Number.isNaN(start.getTime())) return '';
    const now = new Date();
    const months =
      (now.getFullYear() - start.getFullYear()) * 12 +
      (now.getMonth() - start.getMonth());
    if (months < 0) return 'ยังไม่ถึงวันก่อตั้ง';
    const years = Math.floor(months / 12);
    const remMonths = months % 12;
    if (years === 0) return `ก่อตั้งมาแล้ว ${remMonths} เดือน`;
    return remMonths > 0
      ? `ก่อตั้งมาแล้ว ${years} ปี ${remMonths} เดือน`
      : `ก่อตั้งมาแล้ว ${years} ปี`;
  }, [previewProfile.establishedDate]);

  const activeLogoSrc =
    sanitizeMemberPhotoUrl(draft.logoUrl) || DEFAULT_BANK_EMBLEM_SRC;

  const handleFieldChange = <K extends keyof BankProfile>(
    key: K,
    value: BankProfile[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setFeedback(null);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null);
    setFeedback(null);
    setIsUploadingLogo(true);
    try {
      const compressed = await compressMemberPhotoFile(file);
      setPreviewEmblemError(false);
      setDraft((prev) => ({ ...prev, logoUrl: compressed }));
    } catch (err) {
      setLogoError(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปตราสัญลักษณ์ได้'
      );
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!draft.bankName.trim() || !draft.organizationName.trim()) {
      setFeedback({
        type: 'error',
        message: 'กรุณาระบุชื่อธนาคารไหมและชื่อกลุ่มวิสาหกิจ / หน่วยงานให้ครบถ้วน',
      });
      return;
    }

    setIsSaving(true);
    try {
      const payload: BankProfile = {
        ...resolveBankProfile(draft),
        logoUrl: sanitizeMemberPhotoUrl(draft.logoUrl) || undefined,
        updatedAt: new Date().toISOString(),
      };
      const res = await onSaveBankProfile(payload);
      if (isCloudConnected && res.sheetSynced) {
        setFeedback({
          type: 'success',
          message:
            'บันทึกข้อมูลธนาคารและซิงค์ลง Google Sheets (แท็บ BankProfile) เรียบร้อยแล้ว ข้อมูลพร้อมใช้งานบนทุกเครื่องทันที',
        });
      } else if (isCloudConnected && res.sheetSyncError) {
        setFeedback({
          type: 'warning',
          message: `บันทึกข้อมูลบนเซิร์ฟเวอร์เรียบร้อยแล้ว แต่ซิงค์ไปยัง Google Sheets ไม่สำเร็จ: ${res.sheetSyncError}`,
        });
      } else {
        setFeedback({
          type: 'success',
          message:
            'บันทึกข้อมูลธนาคารบนเซิร์ฟเวอร์กลางแล้ว แนะนำให้เชื่อมต่อ Google Sheets เบื้องหลังเพื่อสำรองข้อมูลข้ามเครื่องถาวร',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'บันทึกข้อมูลธนาคารไม่สำเร็จ',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setDraft({ ...DEFAULT_BANK_PROFILE });
    setPreviewEmblemError(false);
    setLogoError(null);
    setFeedback(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-[#1B365D]">
            ตั้งค่าข้อมูลธนาคารและองค์กร (Bank Profile Settings)
          </h2>
          <p className="text-xs text-stone-600">
            ข้อมูลชื่อธนาคาร วันก่อตั้ง ที่อยู่ เบอร์โทร ผู้ลงนาม และตราสัญลักษณ์
            จะถูกนำไปแสดงบนบัตรสมาชิก สมุดบัญชี ใบเสร็จ รายงาน A4 และไฟล์ Excel โดยอัตโนมัติ
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenDatabaseSettings}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#D9CEB8] bg-white px-4 py-2 text-xs font-medium text-[#1B365D] hover:bg-[#FCF9F2] transition-colors whitespace-nowrap"
        >
          <Server className="h-4 w-4 text-[#B87A14]" />
          <span>ตั้งค่าฐานข้อมูลเบื้องหลัง (GAS / Sheets)</span>
        </button>
      </div>

      {/* Cross-Device Online Persistence Emphasis Panel */}
      <section
        className={`rounded-2xl border p-4 sm:p-5 ${
          isCloudConnected
            ? 'border-emerald-200 bg-emerald-50/60'
            : 'border-amber-200 bg-amber-50/70'
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-white ${
                isCloudConnected
                  ? 'border-emerald-200 text-[#166534]'
                  : 'border-amber-200 text-[#92600A]'
              }`}
            >
              {isCloudConnected ? (
                <Cloud className="h-5 w-5" />
              ) : (
                <CloudOff className="h-5 w-5" />
              )}
            </div>
            <div className="space-y-1 text-xs">
              <p
                className={`text-sm font-semibold ${
                  isCloudConnected ? 'text-[#166534]' : 'text-[#92400E]'
                }`}
              >
                {isCloudConnected
                  ? `เชื่อมต่อการจัดเก็บข้อมูลออนไลน์แล้ว (${cloudModeLabel})`
                  : 'ขณะนี้บันทึกข้อมูลอยู่บนเซิร์ฟเวอร์หลักของระบบเท่านั้น (ยังไม่ได้เชื่อมต่อ Google Sheets)'}
              </p>
              <p className="leading-relaxed text-stone-700">
                {isCloudConnected
                  ? 'ทุกครั้งที่กดบันทึก ข้อมูลธนาคารและรูปตราสัญลักษณ์จะถูกบันทึกลงทั้งเซิร์ฟเวอร์กลางและแท็บ BankProfile บน Google Sheets ทำให้เครื่องอื่นหรือสาขาอื่นที่เปิดระบบออนไลน์ได้รับข้อมูลเดียวกันทันที ไม่สูญหายแม้เปลี่ยนเครื่องหรือรีสตาร์ทเซิร์ฟเวอร์'
                  : 'เพื่อให้ข้อมูลธนาคาร สมาชิก รูปภาพ และธุรกรรมทั้งหมดออนไลน์ถาวรและเปิดดูจากเครื่องอื่นได้ไม่หาย แม้มีการอัปเดตหรือย้ายเซิร์ฟเวอร์ กรุณาเชื่อมต่อ Google Sheets / GAS เบื้องหลังไว้ด้วย'}
              </p>
              {isCloudConnected && hasBankProfileTab === false && (
                <p className="pt-1 font-medium text-[#92400E]">
                  คำแนะนำ: สคริปต์ GAS เดิมยังไม่พบแท็บ &ldquo;BankProfile&rdquo;
                  กรุณาคัดลอก Code.gs เวอร์ชันใหม่ (8 แท็บ) จากหน้าตั้งค่าฐานข้อมูลแล้วกด Deploy เวอร์ชันใหม่
                  เพื่อให้ Google Sheet ซิงค์ข้อมูลธนาคารกลับมาทุกเครื่องอัตโนมัติ
                </p>
              )}
              {draft.updatedAt && (
                <p className="text-[11px] text-stone-500">
                  บันทึกล่าสุด:{' '}
                  {new Date(draft.updatedAt).toLocaleString('th-TH')}
                </p>
              )}
            </div>
          </div>

          {!isCloudConnected && (
            <button
              type="button"
              onClick={onOpenDatabaseSettings}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-medium text-white hover:bg-[#142947] whitespace-nowrap"
            >
              <Cloud className="h-3.5 w-3.5 text-[#F4D58D]" />
              เชื่อมต่อ Google Sheets ทันที
            </button>
          )}
        </div>
      </section>

      {feedback && (
        <div
          className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : feedback.type === 'warning'
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Main Layout: Editor Form + Live Identity Preview */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-7 overflow-hidden rounded-3xl border border-[#E6DEC8] bg-white shadow-2xs"
        >
          <div className="silk-khit-trim" aria-hidden="true" />
          <div className="p-5 sm:p-7 space-y-6">
            {/* 1. Emblem & Bank Name */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-[#EFE9DA] pb-2.5">
                <Landmark className="h-4 w-4 text-[#B87A14]" />
                <h3 className="text-sm font-semibold text-[#1B365D]">
                  1. ตราสัญลักษณ์และชื่อธนาคาร
                </h3>
              </div>

              <div className="flex flex-col gap-4 sm:flex-row sm:items-center rounded-2xl border border-[#E6DEC8] bg-[#FCF9F2] p-4">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-[#D4B98C] bg-white flex items-center justify-center">
                  {!previewEmblemError ? (
                    <img
                      src={activeLogoSrc}
                      alt="ตราสัญลักษณ์ธนาคาร"
                      referrerPolicy="no-referrer"
                      onError={() => setPreviewEmblemError(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Landmark className="h-7 w-7 text-[#1B365D]/40" />
                  )}
                </div>
                <div className="flex-1 space-y-1.5 text-xs">
                  <p className="font-semibold text-[#1B365D]">
                    รูปตราสัญลักษณ์ธนาคารไหม (แสดงบนบัตร สมุดบัญชี และรายงาน)
                  </p>
                  <p className="text-[11px] text-stone-600">
                    ระบบจะย่อขนาดอัตโนมัติให้บันทึกใน Google Sheets ได้ทันที เพื่อแสดงผลเหมือนกันทุกเครื่อง
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#D9CEB8] bg-white px-3 py-1.5 text-xs font-medium text-[#1B365D] hover:bg-[#F5EFE2]">
                      <Camera className="h-3.5 w-3.5 text-[#B87A14]" />
                      <span>
                        {isUploadingLogo
                          ? 'กำลังย่อขนาดรูป...'
                          : draft.logoUrl
                          ? 'เปลี่ยนตราสัญลักษณ์'
                          : 'อัปโหลดโลโก้กลุ่ม'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isUploadingLogo}
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                    </label>
                    {draft.logoUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewEmblemError(false);
                          handleFieldChange('logoUrl', undefined);
                        }}
                        className="text-xs text-stone-600 hover:text-red-700 underline"
                      >
                        ใช้ตราเริ่มต้น
                      </button>
                    )}
                  </div>
                  {logoError && (
                    <p className="text-[11px] font-medium text-red-700">
                      {logoError}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-stone-700">
                    ชื่อธนาคารไหม (ใช้เป็นหัวข้อหลักบนบัตรสมาชิก ใบเสร็จ และระบบ) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={draft.bankName}
                    onChange={(e) => handleFieldChange('bankName', e.target.value)}
                    placeholder="เช่น ธนาคารไหม ชุมชนบ้านวังหินซา"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] px-3.5 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    ชื่อกลุ่มวิสาหกิจ / หน่วยงานต้นสังกัด *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={180}
                    value={draft.organizationName}
                    onChange={(e) =>
                      handleFieldChange('organizationName', e.target.value)
                    }
                    placeholder="เช่น กลุ่มวิสาหกิจชุมชนธนาคารไหมบ้านวังหินซา"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] px-3.5 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    คำโปรยย่อ / พื้นที่ (แสดงใต้ชื่อในแถบเมนู)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={draft.shortTagline}
                    onChange={(e) =>
                      handleFieldChange('shortTagline', e.target.value)
                    }
                    placeholder="เช่น วิสาหกิจชุมชน · ต.วังหินซา"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] px-3.5 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* 2. Established Date & Registration */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-[#EFE9DA] pb-2.5">
                <Calendar className="h-4 w-4 text-[#B87A14]" />
                <h3 className="text-sm font-semibold text-[#1B365D]">
                  2. วันก่อตั้งและเลขทะเบียนวิสาหกิจ
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    วันที่ก่อตั้งธนาคาร (วัน/เดือน/ปี)
                  </label>
                  <input
                    type="date"
                    value={draft.establishedDate}
                    onChange={(e) =>
                      handleFieldChange('establishedDate', e.target.value)
                    }
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] px-3.5 font-mono text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-[#1B365D]">
                    แสดงในเอกสาร: {formatThaiDate(previewProfile.establishedDate)}
                    {operatingAgeLabel ? ` · ${operatingAgeLabel}` : ''}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    เลขทะเบียนวิสาหกิจชุมชน / รหัสกลุ่ม
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={draft.registrationNo}
                    onChange={(e) =>
                      handleFieldChange('registrationNo', e.target.value)
                    }
                    placeholder="เช่น 4-41-01-05/1-0028"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] px-3.5 font-mono text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* 3. Address & Phone */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-[#EFE9DA] pb-2.5">
                <MapPin className="h-4 w-4 text-[#B87A14]" />
                <h3 className="text-sm font-semibold text-[#1B365D]">
                  3. ที่ตั้งที่ทำการและเบอร์ติดต่อ
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-stone-700">
                    ที่ตั้ง / หมู่บ้าน / เลขที่ตั้ง
                  </label>
                  <input
                    type="text"
                    maxLength={180}
                    value={draft.address}
                    onChange={(e) => handleFieldChange('address', e.target.value)}
                    placeholder="เช่น บ้านวังหินซา หมู่ 5"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] px-3.5 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    ตำบล / แขวง
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={draft.subDistrict}
                    onChange={(e) =>
                      handleFieldChange('subDistrict', e.target.value)
                    }
                    placeholder="เช่น ต.วังหินซา"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] px-3.5 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    อำเภอ / เขต
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={draft.district}
                    onChange={(e) => handleFieldChange('district', e.target.value)}
                    placeholder="เช่น อ.เมือง"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] px-3.5 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    จังหวัด
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={draft.province}
                    onChange={(e) => handleFieldChange('province', e.target.value)}
                    placeholder="เช่น จ.อุดรธานี"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] px-3.5 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    รหัสไปรษณีย์
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    value={draft.postalCode || ''}
                    onChange={(e) => handleFieldChange('postalCode', e.target.value)}
                    placeholder="เช่น 41000"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] px-3.5 font-mono text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-stone-700">
                    เบอร์โทรศัพท์ติดต่อธนาคาร
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={draft.phone}
                    onChange={(e) => handleFieldChange('phone', e.target.value)}
                    placeholder="เช่น 081-942-3810"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] px-3.5 font-mono text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* 4. Signatories & Footer Note */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-[#EFE9DA] pb-2.5">
                <UserCheck className="h-4 w-4 text-[#B87A14]" />
                <h3 className="text-sm font-semibold text-[#1B365D]">
                  4. ผู้ลงนามออกบัตรและข้อความท้ายเอกสาร
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    ชื่อประธานกลุ่ม / ผู้มีอำนาจลงนาม
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={draft.chairpersonName}
                    onChange={(e) =>
                      handleFieldChange('chairpersonName', e.target.value)
                    }
                    placeholder="เช่น นางบัวผัน ศรีลาชัย"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] px-3.5 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    ตำแหน่งผู้ลงนามบนบัตรและเอกสาร
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={draft.registrarTitle}
                    onChange={(e) =>
                      handleFieldChange('registrarTitle', e.target.value)
                    }
                    placeholder="เช่น ประธานกลุ่มฯ / นายทะเบียน"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] px-3.5 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-stone-700">
                    ข้อความหมายเหตุท้ายใบเสร็จ / เอกสาร
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={draft.documentFooterNote}
                    onChange={(e) =>
                      handleFieldChange('documentFooterNote', e.target.value)
                    }
                    placeholder="เช่น เอกสารออกโดยระบบจัดการข้อมูลธนาคารไหม ชุมชนบ้านวังหินซา"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#D9CEB8] px-3.5 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE9DA] pt-4">
              <button
                type="button"
                onClick={handleResetDefaults}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>คืนค่าข้อมูลเริ่มต้น</span>
              </button>

              <button
                type="submit"
                disabled={isSaving || isUploadingLogo}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1B365D] px-5 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-[#142947] disabled:opacity-60 transition-all"
              >
                <Save className="h-4 w-4 text-[#F4D58D]" />
                <span>
                  {isSaving
                    ? 'กำลังบันทึกและซิงค์...'
                    : 'บันทึกข้อมูลธนาคาร'}
                </span>
              </button>
            </div>
          </div>
        </form>

        {/* Live Document Preview Column */}
        <div className="xl:col-span-5 space-y-5">
          {/* Preview 1: Official Document / Passbook & Report Header */}
          <div className="overflow-hidden rounded-3xl border border-[#E6DEC8] bg-white shadow-2xs">
            <div className="silk-khit-trim" aria-hidden="true" />
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#1B365D]">
                  <FileText className="h-4 w-4 text-[#B87A14]" />
                  <span>ตัวอย่างหัวเอกสารรายงานและสมุดบัญชี</span>
                </div>
                <span className="text-[11px] font-medium text-[#88294B]">
                  อัปเดตตามที่พิมพ์
                </span>
              </div>

              <div className="rounded-2xl border border-[#E6DEC8] bg-[#FCF9F2] p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#D4B98C] bg-white flex items-center justify-center">
                    {!previewEmblemError ? (
                      <img
                        src={activeLogoSrc}
                        alt={previewProfile.bankName}
                        referrerPolicy="no-referrer"
                        onError={() => setPreviewEmblemError(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Building2 className="h-6 w-6 text-[#1B365D]/40" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#1B365D] leading-snug">
                      {previewProfile.bankName}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-stone-700">
                      {previewProfile.organizationName}
                    </p>
                    <p className="mt-1 text-[11px] text-stone-600 leading-relaxed">
                      ที่ตั้ง: {fullAddress}
                      {previewProfile.phone ? ` · โทร ${previewProfile.phone}` : ''}
                    </p>
                    <p className="mt-0.5 text-[11px] text-stone-500">
                      ก่อตั้ง {formatThaiDate(previewProfile.establishedDate)}
                      {previewProfile.registrationNo
                        ? ` · ทะเบียน ${previewProfile.registrationNo}`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="border-t border-dashed border-[#D9CEB8] pt-3 flex items-end justify-between gap-3 text-[11px]">
                  <div className="text-stone-500">
                    <p>{previewProfile.documentFooterNote}</p>
                  </div>
                  <div className="text-center shrink-0">
                    <div className="w-28 border-b border-dotted border-stone-400 h-4" />
                    <p className="mt-1 font-medium text-stone-700">
                      {previewProfile.chairpersonName
                        ? `(${previewProfile.chairpersonName})`
                        : previewProfile.registrarTitle}
                    </p>
                    {previewProfile.chairpersonName && (
                      <p className="text-[10px] text-stone-500">
                        {previewProfile.registrarTitle}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Preview 2: Member ID Card Header & Back Stamp */}
          <div className="overflow-hidden rounded-3xl border border-[#E6DEC8] bg-white shadow-2xs">
            <div className="p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1B365D]">
                <ShieldCheck className="h-4 w-4 text-[#B87A14]" />
                <span>ตัวอย่างข้อมูลที่จะปรากฏบนบัตรประจำตัวสมาชิก</span>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#D4B98C] bg-white">
                <div className="silk-khit-trim" aria-hidden="true" />
                <div className="silk-hero-surface px-4 py-2.5 text-white flex items-center gap-2.5">
                  <img
                    src={activeLogoSrc}
                    alt={previewProfile.bankName}
                    referrerPolicy="no-referrer"
                    className="h-8 w-8 rounded-lg border border-[#F4D58D]/60 object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-white">
                      {previewProfile.bankName}
                    </p>
                    <p className="truncate text-[10px] text-[#F4D58D]">
                      บัตรประจำตัวสมาชิก · {previewProfile.shortTagline}
                    </p>
                  </div>
                </div>
                <div className="silk-weave-surface px-4 py-3 text-[11px] text-stone-700 space-y-1">
                  <p className="font-medium text-[#1B365D]">
                    ที่ทำการ: {fullAddress}
                  </p>
                  <p className="text-stone-600">
                    โทร {previewProfile.phone || '-'} · ก่อตั้ง{' '}
                    {formatThaiDate(previewProfile.establishedDate)}
                  </p>
                  <p className="text-stone-600">
                    ผู้รับรอง: {previewProfile.registrarTitle}
                    {previewProfile.chairpersonName
                      ? ` (${previewProfile.chairpersonName})`
                      : ''}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

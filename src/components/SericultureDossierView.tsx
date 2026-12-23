import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ImagePlus,
  Mail,
  Plus,
  Printer,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  DossierActivityPhoto,
  DossierBankEntry,
  DossierCashEntry,
  DossierSubsidyItem,
  SericultureDossier,
  SilkBankData,
  UserRole,
} from '../types/silkBank';
import {
  formatBankFullAddress,
  resolveBankProfile,
} from '../data/wangHinSaSeed';
import { formatBaht, formatThaiDate } from '../utils/analytics';
import {
  buildBalanceSheet,
  buildBankLedger,
  buildCashLedger,
  buildIncomeStatement,
  buildInputControlLedgers,
  buildLoanLedgerRows,
  getEffectivePeriodRange,
} from '../utils/sericultureAccounting';
import { exportOfficialDossierExcel } from '../utils/exportReports';
import {
  compressMemberPhotoFile,
  sanitizeMemberPhotoUrl,
} from '../utils/imageHelper';
import {
  downloadPrintableElement,
  triggerNativePrint,
} from '../utils/printHelper';
import { ThaiDateInlinePicker } from './ThaiDateInlinePicker';

type LedgerFormId =
  | 'CASH'
  | 'BANK'
  | 'INPUTS'
  | 'LOAN_MEMBER'
  | 'LOAN_SUMMARY'
  | 'INCOME'
  | 'BALANCE';

interface SericultureDossierViewProps {
  mode: 'LEDGER' | 'ANNUAL_REPORT';
  data: SilkBankData;
  userRole: UserRole;
  dossier: SericultureDossier;
  fiscalYearBe: number;
  onFiscalYearChange: (fy: number) => void;
  onSaveDossier: (next: SericultureDossier) => Promise<{ ok: boolean; error?: string }>;
  onNotify: (type: 'success' | 'warning' | 'error', message: string) => void;
}

const LEDGER_TABS: {
  id: LedgerFormId;
  label: string;
  orientation: 'portrait' | 'landscape';
}[] = [
  { id: 'CASH', label: 'คุมเงินสด', orientation: 'portrait' },
  { id: 'BANK', label: 'คุมเงินฝากธนาคาร', orientation: 'portrait' },
  { id: 'INPUTS', label: 'คุมปัจจัยการผลิต', orientation: 'portrait' },
  { id: 'LOAN_MEMBER', label: 'ยืม-คืนรายคน (แนวนอน)', orientation: 'landscape' },
  { id: 'LOAN_SUMMARY', label: 'สรุปยืม-คืน (แนวนอน)', orientation: 'landscape' },
  { id: 'INCOME', label: 'งบผลการดำเนินงาน', orientation: 'portrait' },
  { id: 'BALANCE', label: 'งบฐานะการเงิน', orientation: 'portrait' },
];

const FISCAL_YEAR_OPTIONS = [2568, 2569, 2570, 2571, 2572];

function formatMoney(n: number): string {
  return Number(n || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function splitHouseNoAndMoo(raw: string): { houseNo: string; moo: string } {
  const s = (raw || '').trim();
  if (!s) return { houseNo: '-', moo: '-' };
  const match = s.match(/^(.*?)\s*(?:หมู่ที่|หมู่|ม\.)\s*(\d+.*)$/);
  if (match) {
    return {
      houseNo: match[1].trim() || '-',
      moo: match[2].trim() || '-',
    };
  }
  return { houseNo: s, moo: '-' };
}

export const SericultureDossierView: React.FC<SericultureDossierViewProps> = ({
  mode,
  data,
  userRole,
  dossier,
  fiscalYearBe,
  onFiscalYearChange,
  onSaveDossier,
  onNotify,
}) => {
  const canEdit = userRole === 'COMMITTEE';
  const [draft, setDraft] = useState<SericultureDossier>(dossier);
  const [ledgerTab, setLedgerTab] = useState<LedgerFormId>('CASH');
  const [selectedProductId, setSelectedProductId] = useState<string>(
    data.products[0]?.id || ''
  );
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [printHint, setPrintHint] = useState(false);
  const printAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(dossier);
  }, [dossier]);

  useEffect(() => {
    if (!selectedProductId && data.products[0]?.id) {
      setSelectedProductId(data.products[0].id);
    }
  }, [data.products, selectedProductId]);

  const bp = useMemo(() => resolveBankProfile(data.bankProfile), [data.bankProfile]);
  const fullAddress = useMemo(() => formatBankFullAddress(bp), [bp]);
  const fy = useMemo(
    () => getEffectivePeriodRange(draft, fiscalYearBe),
    [draft, fiscalYearBe]
  );

  const fromThaiDate = formatThaiDate(fy.startDate);
  const toThaiDate = formatThaiDate(fy.endDate);
  const bankDisplayName =
    draft.bankDisplayName !== undefined ? draft.bankDisplayName : bp.bankName;
  const bankLocation =
    draft.bankLocation !== undefined ? draft.bankLocation : fullAddress;
  const chairpersonName =
    draft.chairpersonName !== undefined
      ? draft.chairpersonName
      : bp.chairpersonName || '';

  const printBankName = bankDisplayName.trim() || bp.bankName;
  const printBankLocation = bankLocation.trim() || fullAddress;
  const printChairpersonName = chairpersonName.trim() || bp.chairpersonName || '-';

  const cashLedger = useMemo(
    () => buildCashLedger(data, draft, fiscalYearBe),
    [data, draft, fiscalYearBe]
  );
  const bankLedger = useMemo(
    () => buildBankLedger(draft, fiscalYearBe),
    [draft, fiscalYearBe]
  );
  const inputLedgers = useMemo(
    () => buildInputControlLedgers(data, fiscalYearBe, draft),
    [data, fiscalYearBe, draft]
  );
  const loanRows = useMemo(
    () => buildLoanLedgerRows(data, draft, fiscalYearBe),
    [data, draft, fiscalYearBe]
  );
  const incomeStmt = useMemo(
    () => buildIncomeStatement(data, draft, fiscalYearBe),
    [data, draft, fiscalYearBe]
  );
  const balanceSheet = useMemo(
    () => buildBalanceSheet(data, draft, fiscalYearBe),
    [data, draft, fiscalYearBe]
  );

  const borrowerMembers = useMemo(() => {
    const map = new Map<string, { id: string; name: string; code: string }>();
    for (const row of loanRows) {
      if (!map.has(row.memberId)) {
        map.set(row.memberId, {
          id: row.memberId,
          name: row.memberName,
          code: row.memberCode,
        });
      }
    }
    return Array.from(map.values());
  }, [loanRows]);

  const ALL_MEMBERS_VALUE = '__ALL__';
  const effectiveMemberId =
    selectedMemberId === ALL_MEMBERS_VALUE
      ? ALL_MEMBERS_VALUE
      : selectedMemberId && borrowerMembers.some((b) => b.id === selectedMemberId)
      ? selectedMemberId
      : borrowerMembers[0]?.id || '';

  const membersToRender = useMemo(() => {
    if (effectiveMemberId === ALL_MEMBERS_VALUE) return borrowerMembers;
    return borrowerMembers.filter((m) => m.id === effectiveMemberId);
  }, [borrowerMembers, effectiveMemberId]);

  const activeInputLedger = useMemo(
    () =>
      inputLedgers.find((l) => l.product.id === selectedProductId) ||
      inputLedgers[0],
    [inputLedgers, selectedProductId]
  );

  const handleSave = async () => {
    if (!canEdit) return;
    setIsSaving(true);
    try {
      const payload: SericultureDossier = { ...draft, fiscalYearBe };
      const res = await onSaveDossier(payload);
      if (res.ok) {
        onNotify('success', 'บันทึกข้อมูลเอกสารโครงการและบัญชีประจำปีเรียบร้อยแล้ว');
      } else {
        onNotify(
          'warning',
          res.error || 'บันทึกข้อมูลไว้ชั่วคราวแล้ว แต่ยังไม่สามารถเชื่อมระบบกลางได้'
        );
      }
    } finally {
      setIsSaving(false);
    }
  };

  const isLandscape =
    mode === 'LEDGER' &&
    (ledgerTab === 'LOAN_MEMBER' || ledgerTab === 'LOAN_SUMMARY');

  useEffect(() => {
    const styleId = 'dossier-print-page-orientation';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = isLandscape
      ? '@media print { @page { size: A4 landscape; margin: 7mm; } }'
      : '@media print { @page { size: A4 portrait; margin: 10mm; } }';
    return () => {
      styleEl?.remove();
    };
  }, [isLandscape]);

  const handlePrint = () => {
    setPrintHint(false);
    triggerNativePrint(() => setPrintHint(true));
  };

  const handleDownloadHtml = () => {
    const tabTitle =
      mode === 'ANNUAL_REPORT'
        ? `แบบรายงานผลการดำเนินงาน_ปีงบ${fiscalYearBe}`
        : `สมุดบัญชีธนาคารหม่อนไหม_${ledgerTab}_ปีงบ${fiscalYearBe}`;
    const ok = downloadPrintableElement(printAreaRef.current, {
      title: tabTitle,
      filename: `${tabTitle}.html`,
      pageSize: 'A4',
      orientation: isLandscape ? 'landscape' : 'portrait',
    });
    if (ok) {
      onNotify('success', 'ดาวน์โหลดไฟล์พร้อมพิมพ์ (.html) เรียบร้อยแล้ว');
    }
  };

  // Manual entry mutators
  const addCashRow = () => {
    const row: DossierCashEntry = {
      id: makeLocalId('cash'),
      date: new Date().toISOString().slice(0, 10),
      description: '',
      received: 0,
      paid: 0,
    };
    setDraft((prev) => ({ ...prev, cashEntries: [...prev.cashEntries, row] }));
  };

  const updateCashRow = (id: string, patch: Partial<DossierCashEntry>) => {
    setDraft((prev) => ({
      ...prev,
      cashEntries: prev.cashEntries.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
  };

  const removeCashRow = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      cashEntries: prev.cashEntries.filter((r) => r.id !== id),
    }));
  };

  const addBankRow = () => {
    const row: DossierBankEntry = {
      id: makeLocalId('bank'),
      date: new Date().toISOString().slice(0, 10),
      description: '',
      deposit: 0,
      withdraw: 0,
      interest: 0,
    };
    setDraft((prev) => ({ ...prev, bankEntries: [...prev.bankEntries, row] }));
  };

  const updateBankRow = (id: string, patch: Partial<DossierBankEntry>) => {
    setDraft((prev) => ({
      ...prev,
      bankEntries: prev.bankEntries.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
  };

  const removeBankRow = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      bankEntries: prev.bankEntries.filter((r) => r.id !== id),
    }));
  };

  const addSubsidyItem = () => {
    const item: DossierSubsidyItem = {
      id: makeLocalId('sub'),
      itemName: '',
      quantity: 1,
      unit: 'กก.',
      unitPrice: 0,
    };
    setDraft((prev) => ({ ...prev, subsidyItems: [...prev.subsidyItems, item] }));
  };

  const updateSubsidyItem = (id: string, patch: Partial<DossierSubsidyItem>) => {
    setDraft((prev) => ({
      ...prev,
      subsidyItems: prev.subsidyItems.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
  };

  const removeSubsidyItem = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      subsidyItems: prev.subsidyItems.filter((it) => it.id !== id),
    }));
  };

  const handleUploadActivityPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setIsUploadingPhoto(true);
    try {
      const added: DossierActivityPhoto[] = [];
      for (const file of files.slice(0, 6)) {
        const compressed = await compressMemberPhotoFile(file);
        added.push({
          id: makeLocalId('photo'),
          title: file.name.replace(/\.[^.]+$/, ''),
          caption: '',
          imageUrl: compressed,
        });
      }
      setDraft((prev) => ({
        ...prev,
        activityPhotos: [...prev.activityPhotos, ...added].slice(0, 20),
      }));
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปกิจกรรมได้'
      );
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const removeActivityPhoto = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      activityPhotos: prev.activityPhotos.filter((p) => p.id !== id),
    }));
  };

  const totalSubsidySpent = draft.subsidyItems.reduce(
    (s, it) => s + (it.quantity || 0) * (it.unitPrice || 0),
    0
  );

  // Submission readiness checks based on PDF requirements
  const hasTrainingDone =
    Boolean(draft.training.conductedDate.trim()) &&
    draft.training.participantsCount > 0;
  const hasBankInfo =
    Boolean(draft.bankAccount.bankName.trim()) &&
    Boolean(draft.bankAccount.accountNumber.trim());
  const hasSixPhotos = draft.activityPhotos.length >= 6;
  const isBalanceMatched = Math.abs(balanceSheet.balanceDifference) < 0.01;

  return (
    <div className="space-y-5">
      {/* Shared Toolbar */}
      <div className="no-print flex flex-col gap-3 rounded-2xl border border-[#E6DEC8] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-medium text-stone-600">ปีงบประมาณ</span>
            <select
              value={fiscalYearBe}
              onChange={(e) => onFiscalYearChange(Number(e.target.value))}
              className="min-h-[36px] rounded-lg border border-[#D9CEB8] bg-[#FCF9F2] px-2.5 text-xs font-semibold text-[#1B365D]"
            >
              {FISCAL_YEAR_OPTIONS.map((y) => (
                <option key={y} value={y}>
                  พ.ศ. {y}
                </option>
              ))}
            </select>
          </div>
          <span className="text-xs text-stone-500">
            กำหนดส่งงบการเงิน {fy.financialDueDate} · หน้าพิมพ์:{' '}
            <strong className="text-[#1B365D]">
              {isLandscape ? 'A4 แนวนอน' : 'A4 แนวตั้ง'}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1B365D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#142947] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Save className="h-3.5 w-3.5 text-[#F4D58D]" />
              {isSaving ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
            </button>
          )}
          <button
            type="button"
            onClick={() => exportOfficialDossierExcel(data, draft, fiscalYearBe)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D9CEB8] bg-[#FCF9F2] px-3.5 py-2 text-xs font-medium text-[#1B365D] hover:bg-[#F3ECE0] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-[#B87A14]" />
            Excel 8 แท็บ
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            {isLandscape ? 'พิมพ์ A4 แนวนอน' : 'พิมพ์ A4 แนวตั้ง'}
          </button>
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap shrink-0"
          >
            ไฟล์พิมพ์ (.html)
          </button>
        </div>
      </div>

      {printHint && (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              เปิดหน้าต่างพิมพ์ไม่สำเร็จ สามารถดาวน์โหลดไฟล์พร้อมพิมพ์ (.html) เพื่อสั่งพิมพ์หรือบันทึกเป็น PDF ได้ทันที
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800 whitespace-nowrap"
            >
              ดาวน์โหลดไฟล์พร้อมพิมพ์ (.html)
            </button>
            <button
              type="button"
              onClick={() => setPrintHint(false)}
              aria-label="ปิดข้อความแจ้งเตือน"
              className="rounded-lg p-1 text-amber-800 hover:bg-amber-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {!canEdit && (
        <div className="no-print rounded-xl border border-[#E6DEC8] bg-[#FCF9F2] px-4 py-2.5 text-xs text-stone-700">
          มุมมองสำหรับเจ้าหน้าที่กรมหม่อนไหม: สามารถตรวจสอบ ส่งออก Excel 8 แท็บ และสั่งพิมพ์เอกสารได้ทั้งหมด (การแก้ไขข้อมูลสงวนสิทธิ์เฉพาะกรรมการกลุ่ม)
        </div>
      )}

      {/* ==================== LEDGER MODE (7 Official Forms) ==================== */}
      {mode === 'LEDGER' && (
        <>
          <div className="no-print flex flex-wrap gap-1 rounded-xl bg-[#F4EFE4] p-1">
            {LEDGER_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setLedgerTab(t.id)}
                className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  ledgerTab === t.id
                    ? 'bg-white text-[#1B365D] shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div
            ref={printAreaRef}
            className={`${
              isLandscape ? 'print-a4-landscape' : 'print-a4'
            } official-doc overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white print:rounded-none print:border-0 print:shadow-none`}
          >
            <div className="p-5 sm:p-7 space-y-5">
              {/* 1. ทะเบียนคุมเงินสด (A4 แนวตั้ง) */}
              {ledgerTab === 'CASH' && (
                <div className="space-y-4">
                  <div className="text-center space-y-1 pb-2">
                    <h3 className="text-lg font-bold text-[#1B365D]">
                      ทะเบียนคุมเงินสด
                    </h3>
                    <p className="text-xs text-stone-700 flex flex-wrap items-center justify-center gap-1.5">
                      <span>ธนาคารหม่อนไหม</span>
                      {canEdit ? (
                        <input
                          type="text"
                          value={bankDisplayName}
                          onChange={(e) =>
                            setDraft((prev) => ({ ...prev, bankDisplayName: e.target.value }))
                          }
                          placeholder={bp.bankName}
                          aria-label="ชื่อธนาคารหม่อนไหม"
                          className="no-print min-w-[200px] border-b border-dotted border-stone-500 bg-transparent px-2 py-0.5 text-center text-xs font-medium text-stone-900 focus:border-[#1B365D] focus:outline-none"
                        />
                      ) : null}
                      <span
                        className={`${
                          canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                        } border-b border-dotted border-stone-500 px-2 font-medium`}
                      >
                        {printBankName}
                      </span>
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <p className="mb-1 text-right text-xs text-stone-700">(บาท)</p>
                    <table className="print-table-fit w-full min-w-[600px] border-collapse border border-stone-400 text-xs">
                      <thead>
                        <tr className="bg-[#FCF9F2] text-stone-800">
                          <th className="border border-stone-400 px-3 py-2 text-center w-28">วันที่</th>
                          <th className="border border-stone-400 px-3 py-2 text-center">รายการ</th>
                          <th className="border border-stone-400 px-3 py-2 text-center w-28">รับ</th>
                          <th className="border border-stone-400 px-3 py-2 text-center w-28">จ่าย</th>
                          <th className="border border-stone-400 px-3 py-2 text-center w-32">คงเหลือ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cashLedger.rows.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="border border-stone-300 px-3 py-6 text-center text-stone-500">
                              ยังไม่มีรายการรับ-จ่ายเงินสดในปีงบประมาณ พ.ศ. {fiscalYearBe}
                            </td>
                          </tr>
                        ) : (
                          cashLedger.rows.map((r) => (
                            <tr key={r.id}>
                              <td className="border border-stone-300 px-3 py-2 whitespace-nowrap font-mono tabular-nums">
                                {formatThaiDate(r.date)}
                              </td>
                              <td className="border border-stone-300 px-3 py-2">
                                {r.description}
                              </td>
                              <td className="border border-stone-300 px-3 py-2 text-right font-mono tabular-nums text-[#166534]">
                                {r.received > 0 ? formatMoney(r.received) : '-'}
                              </td>
                              <td className="border border-stone-300 px-3 py-2 text-right font-mono tabular-nums text-[#88294B]">
                                {r.paid > 0 ? formatMoney(r.paid) : '-'}
                              </td>
                              <td className="border border-stone-300 px-3 py-2 text-right font-mono tabular-nums font-semibold">
                                {formatMoney(r.balance)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      <tfoot>
                        <tr className="bg-[#FCF9F2] font-semibold">
                          <td colSpan={2} className="border border-stone-400 px-3 py-2 text-center">
                            รวม
                          </td>
                          <td className="border border-stone-400 px-3 py-2 text-right font-mono tabular-nums">
                            {formatMoney(cashLedger.totalReceived)}
                          </td>
                          <td className="border border-stone-400 px-3 py-2 text-right font-mono tabular-nums">
                            {formatMoney(cashLedger.totalPaid)}
                          </td>
                          <td className="border border-stone-400 px-3 py-2 text-right font-mono tabular-nums text-[#1B365D]">
                            {formatMoney(cashLedger.endingBalance)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {canEdit && (
                    <div className="no-print border-t border-[#E6DEC8] pt-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-[#1B365D]">
                          บันทึกรายการรับ-จ่ายเงินสดเพิ่มเติม (เช่น ทุนประเดิม, ค่าธรรมเนียมแรกเข้า, ค่าใช้จ่ายดำเนินงาน)
                        </p>
                        <button
                          type="button"
                          onClick={addCashRow}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D9CEB8] bg-white px-3 py-1 text-xs font-medium text-[#1B365D] hover:bg-[#FCF9F2] whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          เพิ่มรายการเงินสด
                        </button>
                      </div>

                      {draft.cashEntries.length > 0 && (
                        <div className="space-y-2">
                          {draft.cashEntries.map((entry) => (
                            <div
                              key={entry.id}
                              className="grid grid-cols-1 gap-2 rounded-xl border border-[#E6DEC8] bg-[#FCF9F2]/60 p-3 sm:grid-cols-12 items-center"
                            >
                              <input
                                type="date"
                                value={entry.date}
                                onChange={(e) => updateCashRow(entry.id, { date: e.target.value })}
                                className="sm:col-span-2 min-h-[36px] rounded-lg border border-[#D9CEB8] bg-white px-2 text-xs"
                              />
                              <input
                                type="text"
                                value={entry.description}
                                onChange={(e) =>
                                  updateCashRow(entry.id, { description: e.target.value })
                                }
                                placeholder="รายละเอียดรายการ"
                                className="sm:col-span-5 min-h-[36px] rounded-lg border border-[#D9CEB8] bg-white px-2.5 text-xs"
                              />
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={entry.received || ''}
                                onChange={(e) =>
                                  updateCashRow(entry.id, { received: Number(e.target.value) || 0 })
                                }
                                placeholder="รับ (บาท)"
                                className="sm:col-span-2 min-h-[36px] rounded-lg border border-[#D9CEB8] bg-white px-2 text-right font-mono text-xs tabular-nums"
                              />
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={entry.paid || ''}
                                onChange={(e) =>
                                  updateCashRow(entry.id, { paid: Number(e.target.value) || 0 })
                                }
                                placeholder="จ่าย (บาท)"
                                className="sm:col-span-2 min-h-[36px] rounded-lg border border-[#D9CEB8] bg-white px-2 text-right font-mono text-xs tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={() => removeCashRow(entry.id)}
                                className="sm:col-span-1 flex justify-center rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-700"
                                aria-label="ลบรายการ"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* 2. ทะเบียนคุมเงินฝากธนาคาร (A4 แนวตั้ง) */}
              {ledgerTab === 'BANK' && (
                <div className="space-y-4">
                  <div className="space-y-1.5 pb-2">
                    <h3 className="text-center text-lg font-bold text-[#1B365D]">
                      ทะเบียนคุมเงินฝากธนาคาร
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-stone-700 max-w-2xl mx-auto pt-1">
                      <p>
                        บัญชีธนาคาร{' '}
                        <span className="border-b border-dotted border-stone-500 px-2 font-medium">
                          {draft.bankAccount.bankName || '-'}
                        </span>
                      </p>
                      <p>
                        ประเภท{' '}
                        <span className="border-b border-dotted border-stone-500 px-2 font-medium">
                          {draft.bankAccount.accountType || '-'}
                        </span>
                      </p>
                      <p>
                        สาขา{' '}
                        <span className="border-b border-dotted border-stone-500 px-2 font-medium">
                          {draft.bankAccount.branch || '-'}
                        </span>
                      </p>
                      <p>
                        เลขบัญชี{' '}
                        <span className="border-b border-dotted border-stone-500 px-2 font-mono font-medium">
                          {draft.bankAccount.accountNumber || '-'}
                        </span>
                      </p>
                    </div>
                  </div>

                  {canEdit && (
                    <div className="no-print grid grid-cols-1 gap-3 rounded-xl border border-[#E6DEC8] bg-[#FCF9F2] p-4 sm:grid-cols-2 lg:grid-cols-5 text-xs">
                      <input
                        type="text"
                        value={draft.bankAccount.bankName}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            bankAccount: { ...prev.bankAccount, bankName: e.target.value },
                          }))
                        }
                        placeholder="ชื่อธนาคาร (เช่น ธ.ก.ส.)"
                        className="min-h-[36px] rounded-lg border border-[#D9CEB8] bg-white px-2.5"
                      />
                      <input
                        type="text"
                        value={draft.bankAccount.accountType}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            bankAccount: { ...prev.bankAccount, accountType: e.target.value },
                          }))
                        }
                        placeholder="ประเภทบัญชี (ออมทรัพย์)"
                        className="min-h-[36px] rounded-lg border border-[#D9CEB8] bg-white px-2.5"
                      />
                      <input
                        type="text"
                        value={draft.bankAccount.branch}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            bankAccount: { ...prev.bankAccount, branch: e.target.value },
                          }))
                        }
                        placeholder="สาขา"
                        className="min-h-[36px] rounded-lg border border-[#D9CEB8] bg-white px-2.5"
                      />
                      <input
                        type="text"
                        value={draft.bankAccount.accountName}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            bankAccount: { ...prev.bankAccount, accountName: e.target.value },
                          }))
                        }
                        placeholder="ชื่อบัญชี"
                        className="min-h-[36px] rounded-lg border border-[#D9CEB8] bg-white px-2.5"
                      />
                      <input
                        type="text"
                        value={draft.bankAccount.accountNumber}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            bankAccount: { ...prev.bankAccount, accountNumber: e.target.value },
                          }))
                        }
                        placeholder="เลขที่บัญชี"
                        className="min-h-[36px] rounded-lg border border-[#D9CEB8] bg-white px-2.5 font-mono"
                      />
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <p className="mb-1 text-right text-xs text-stone-700">(บาท)</p>
                    <table className="print-table-fit w-full min-w-[640px] border-collapse border border-stone-400 text-xs">
                      <thead>
                        <tr className="bg-[#FCF9F2] text-stone-800">
                          <th className="border border-stone-400 px-3 py-2 text-center w-28">วันที่</th>
                          <th className="border border-stone-400 px-3 py-2 text-center">รายการ</th>
                          <th className="border border-stone-400 px-3 py-2 text-center w-24">ฝาก</th>
                          <th className="border border-stone-400 px-3 py-2 text-center w-24">ถอน</th>
                          <th className="border border-stone-400 px-3 py-2 text-center w-24">ดอกเบี้ย</th>
                          <th className="border border-stone-400 px-3 py-2 text-center w-28">คงเหลือ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bankLedger.rows.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="border border-stone-300 px-3 py-6 text-center text-stone-500">
                              ยังไม่มีรายการฝาก-ถอนเงินฝากธนาคารในปีงบประมาณนี้
                            </td>
                          </tr>
                        ) : (
                          bankLedger.rows.map((r) => (
                            <tr key={r.id}>
                              <td className="border border-stone-300 px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                                {formatThaiDate(r.date)}
                              </td>
                              <td className="border border-stone-300 px-3 py-2">{r.description}</td>
                              <td className="border border-stone-300 px-3 py-2 text-right font-mono tabular-nums text-[#166534]">
                                {r.deposit > 0 ? formatMoney(r.deposit) : '-'}
                              </td>
                              <td className="border border-stone-300 px-3 py-2 text-right font-mono tabular-nums text-[#88294B]">
                                {r.withdraw > 0 ? formatMoney(r.withdraw) : '-'}
                              </td>
                              <td className="border border-stone-300 px-3 py-2 text-right font-mono tabular-nums text-[#B87A14]">
                                {r.interest > 0 ? formatMoney(r.interest) : '-'}
                              </td>
                              <td className="border border-stone-300 px-3 py-2 text-right font-mono tabular-nums font-semibold">
                                {formatMoney(r.balance)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      <tfoot>
                        <tr className="bg-[#FCF9F2] font-semibold">
                          <td colSpan={2} className="border border-stone-400 px-3 py-2 text-center">
                            รวม
                          </td>
                          <td className="border border-stone-400 px-3 py-2 text-right font-mono tabular-nums">
                            {formatMoney(bankLedger.totalDeposit)}
                          </td>
                          <td className="border border-stone-400 px-3 py-2 text-right font-mono tabular-nums">
                            {formatMoney(bankLedger.totalWithdraw)}
                          </td>
                          <td className="border border-stone-400 px-3 py-2 text-right font-mono tabular-nums">
                            {formatMoney(bankLedger.totalInterest)}
                          </td>
                          <td className="border border-stone-400 px-3 py-2 text-right font-mono tabular-nums text-[#1B365D]">
                            {formatMoney(bankLedger.endingBalance)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {canEdit && (
                    <div className="no-print border-t border-[#E6DEC8] pt-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-[#1B365D]">
                          จัดการรายการฝาก-ถอนและดอกเบี้ยเงินฝาก
                        </p>
                        <button
                          type="button"
                          onClick={addBankRow}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D9CEB8] bg-white px-3 py-1 text-xs font-medium text-[#1B365D] hover:bg-[#FCF9F2] whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          เพิ่มรายการบัญชีธนาคาร
                        </button>
                      </div>
                      {draft.bankEntries.map((entry) => (
                        <div
                          key={entry.id}
                          className="grid grid-cols-1 gap-2 rounded-xl border border-[#E6DEC8] bg-[#FCF9F2]/60 p-3 sm:grid-cols-12 items-center"
                        >
                          <input
                            type="date"
                            value={entry.date}
                            onChange={(e) => updateBankRow(entry.id, { date: e.target.value })}
                            className="sm:col-span-2 min-h-[36px] rounded-lg border border-[#D9CEB8] bg-white px-2 text-xs"
                          />
                          <input
                            type="text"
                            value={entry.description}
                            onChange={(e) =>
                              updateBankRow(entry.id, { description: e.target.value })
                            }
                            placeholder="รายละเอียดรายการ"
                            className="sm:col-span-3 min-h-[36px] rounded-lg border border-[#D9CEB8] bg-white px-2.5 text-xs"
                          />
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={entry.deposit || ''}
                            onChange={(e) =>
                              updateBankRow(entry.id, { deposit: Number(e.target.value) || 0 })
                            }
                            placeholder="ฝาก"
                            className="sm:col-span-2 min-h-[36px] rounded-lg border border-[#D9CEB8] bg-white px-2 text-right font-mono text-xs tabular-nums"
                          />
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={entry.withdraw || ''}
                            onChange={(e) =>
                              updateBankRow(entry.id, { withdraw: Number(e.target.value) || 0 })
                            }
                            placeholder="ถอน"
                            className="sm:col-span-2 min-h-[36px] rounded-lg border border-[#D9CEB8] bg-white px-2 text-right font-mono text-xs tabular-nums"
                          />
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={entry.interest || ''}
                            onChange={(e) =>
                              updateBankRow(entry.id, { interest: Number(e.target.value) || 0 })
                            }
                            placeholder="ดอกเบี้ย"
                            className="sm:col-span-2 min-h-[36px] rounded-lg border border-[#D9CEB8] bg-white px-2 text-right font-mono text-xs tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => removeBankRow(entry.id)}
                            className="sm:col-span-1 flex justify-center rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-700"
                            aria-label="ลบรายการ"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 3. ทะเบียนคุมปัจจัยการผลิตด้านหม่อนไหม (A4 แนวตั้ง) */}
              {ledgerTab === 'INPUTS' && (
                <div className="space-y-4">
                  <div className="space-y-2 pb-1">
                    <h3 className="text-center text-lg font-bold text-[#1B365D]">
                      ทะเบียนคุมปัจจัยการผลิตด้านหม่อนไหม
                    </h3>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-700">
                      <p>
                        ชื่อสินค้า{' '}
                        <span className="border-b border-dotted border-stone-500 px-2 font-medium">
                          {activeInputLedger
                            ? `${activeInputLedger.product.name} (${activeInputLedger.product.qualityGrade})`
                            : '-'}
                        </span>
                      </p>
                      {inputLedgers.length > 0 && (
                        <select
                          value={activeInputLedger?.product.id || ''}
                          onChange={(e) => setSelectedProductId(e.target.value)}
                          className="no-print min-h-[36px] rounded-lg border border-[#D9CEB8] bg-[#FCF9F2] px-3 text-xs font-medium text-[#1B365D]"
                        >
                          {inputLedgers.map((l) => (
                            <option key={l.product.id} value={l.product.id}>
                              {l.product.name} ({l.product.qualityGrade})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  {!activeInputLedger ? (
                    <p className="py-6 text-center text-xs text-stone-500">
                      ยังไม่มีรายการประเภท/เกรดเส้นไหมในคลัง
                    </p>
                  ) : (
                    <div className="space-y-2">
                      <div className="overflow-x-auto">
                        <table className="print-table-fit w-full min-w-[780px] border-collapse border border-stone-400 text-xs">
                          <thead>
                            <tr className="bg-[#FCF9F2] text-stone-800">
                              <th rowSpan={2} className="border border-stone-400 px-2 py-2 text-center w-20">
                                วัน<br />เดือน<br />ปี
                              </th>
                              <th rowSpan={2} className="border border-stone-400 px-2 py-2 text-center">
                                รายการ
                              </th>
                              <th colSpan={3} className="border border-stone-400 px-2 py-1.5 text-center">
                                รับ/ยืม
                              </th>
                              <th colSpan={3} className="border border-stone-400 px-2 py-1.5 text-center">
                                จ่าย/คืน
                              </th>
                              <th colSpan={2} className="border border-stone-400 px-2 py-1.5 text-center">
                                คงเหลือ
                              </th>
                            </tr>
                            <tr className="bg-[#FCF9F2] text-[11px] text-stone-700">
                              <th className="border border-stone-400 px-1.5 py-1 text-center">จำนวนหน่วย</th>
                              <th className="border border-stone-400 px-1.5 py-1 text-center">ราคาทุนต่อหน่วย</th>
                              <th className="border border-stone-400 px-1.5 py-1 text-center">จำนวนเงิน (บาท)</th>
                              <th className="border border-stone-400 px-1.5 py-1 text-center">จำนวนหน่วย</th>
                              <th className="border border-stone-400 px-1.5 py-1 text-center">ราคาทุนต่อหน่วย</th>
                              <th className="border border-stone-400 px-1.5 py-1 text-center">จำนวนเงิน (บาท)</th>
                              <th className="border border-stone-400 px-1.5 py-1 text-center">จำนวนหน่วย</th>
                              <th className="border border-stone-400 px-1.5 py-1 text-center">ราคาทุนต่อหน่วย</th>
                            </tr>
                          </thead>
                          <tbody>
                            {activeInputLedger.rows.length === 0 ? (
                              <tr>
                                <td colSpan={10} className="border border-stone-300 px-3 py-6 text-center text-stone-500">
                                  ยังไม่มีความเคลื่อนไหวของสินค้านี้ในปีงบประมาณ พ.ศ. {fiscalYearBe}
                                </td>
                              </tr>
                            ) : (
                              activeInputLedger.rows.map((r) => (
                                <tr key={r.id}>
                                  <td className="border border-stone-300 px-1.5 py-1.5 whitespace-nowrap font-mono tabular-nums">
                                    {formatThaiDate(r.date)}
                                  </td>
                                  <td className="border border-stone-300 px-2 py-1.5">
                                    {r.description}
                                  </td>
                                  <td className="border border-stone-300 px-1.5 py-1.5 text-right font-mono tabular-nums">
                                    {r.inQty > 0 ? r.inQty.toFixed(2) : '-'}
                                  </td>
                                  <td className="border border-stone-300 px-1.5 py-1.5 text-right font-mono tabular-nums">
                                    {r.inQty > 0 ? formatBaht(r.inUnitCost) : '-'}
                                  </td>
                                  <td className="border border-stone-300 px-1.5 py-1.5 text-right font-mono tabular-nums">
                                    {r.inAmount > 0 ? formatMoney(r.inAmount) : '-'}
                                  </td>
                                  <td className="border border-stone-300 px-1.5 py-1.5 text-right font-mono tabular-nums">
                                    {r.outQty > 0 ? r.outQty.toFixed(2) : '-'}
                                  </td>
                                  <td className="border border-stone-300 px-1.5 py-1.5 text-right font-mono tabular-nums">
                                    {r.outQty > 0 ? formatBaht(r.outUnitCost) : '-'}
                                  </td>
                                  <td className="border border-stone-300 px-1.5 py-1.5 text-right font-mono tabular-nums">
                                    {r.outAmount > 0 ? formatMoney(r.outAmount) : '-'}
                                  </td>
                                  <td className="border border-stone-300 px-1.5 py-1.5 text-right font-mono tabular-nums font-semibold">
                                    {r.balQty.toFixed(2)}
                                  </td>
                                  <td className="border border-stone-300 px-1.5 py-1.5 text-right font-mono tabular-nums">
                                    {formatBaht(r.balUnitCost)}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                          <tfoot>
                            <tr className="bg-[#FCF9F2] font-semibold">
                              <td colSpan={2} className="border border-stone-400 px-2 py-2 text-center">
                                รวม
                              </td>
                              <td className="border border-stone-400 px-1.5 py-2 text-right font-mono tabular-nums">
                                {activeInputLedger.totalInQty.toFixed(2)}
                              </td>
                              <td className="border border-stone-400 px-1.5 py-2" />
                              <td className="border border-stone-400 px-1.5 py-2 text-right font-mono tabular-nums">
                                {formatMoney(activeInputLedger.totalInAmount)}
                              </td>
                              <td className="border border-stone-400 px-1.5 py-2 text-right font-mono tabular-nums">
                                {activeInputLedger.totalOutQty.toFixed(2)}
                              </td>
                              <td className="border border-stone-400 px-1.5 py-2" />
                              <td className="border border-stone-400 px-1.5 py-2 text-right font-mono tabular-nums">
                                {formatMoney(activeInputLedger.totalOutAmount)}
                              </td>
                              <td className="border border-stone-400 px-1.5 py-2 text-right font-mono tabular-nums text-[#1B365D]">
                                {activeInputLedger.endQty.toFixed(2)}
                              </td>
                              <td className="border border-stone-400 px-1.5 py-2 text-right font-mono tabular-nums">
                                {formatBaht(activeInputLedger.endUnitCost)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                      <div className="text-xs text-stone-700 leading-relaxed pt-1">
                        <p>
                          <strong className="font-semibold">หมายเหตุ</strong> แยกปัจจัยการผลิตแต่ละประเภท
                        </p>
                        <p className="pl-12">
                          ชื่อสินค้า หมายถึง ผ้าไหม เส้นไหม และปัจจัยการผลิตด้านหม่อนไหมอื่นๆ
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 4. บัญชี ยืม - คืน ปัจจัยการผลิตด้านหม่อนไหม (บัญชีย่อยรายคน) — A4 แนวนอน */}
              {ledgerTab === 'LOAN_MEMBER' && (
                <div className="space-y-6">
                  {borrowerMembers.length > 0 && (
                    <div className="no-print flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E6DEC8]">
                      <span className="text-xs text-stone-600">
                        เลือกรายชื่อผู้ยืมที่ต้องการแสดงและสั่งพิมพ์
                      </span>
                      <select
                        value={effectiveMemberId}
                        onChange={(e) => setSelectedMemberId(e.target.value)}
                        className="min-h-[36px] rounded-lg border border-[#D9CEB8] bg-[#FCF9F2] px-3 text-xs font-medium text-[#1B365D]"
                      >
                        <option value={ALL_MEMBERS_VALUE}>
                          พิมพ์สมาชิกทั้งหมด ({borrowerMembers.length} คน)
                        </option>
                        {borrowerMembers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.code} · {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {borrowerMembers.length === 0 ? (
                    <div className="space-y-3">
                      <h3 className="text-center text-lg font-bold text-[#1B365D]">
                        บัญชี ยืม - คืน ปัจจัยการผลิตด้านหม่อนไหม (บัญชีย่อยรายคน)
                      </h3>
                      <p className="py-6 text-center text-xs text-stone-500">
                        ยังไม่มีรายการยืมวัตถุดิบไปทอในปีงบประมาณ พ.ศ. {fiscalYearBe}
                      </p>
                    </div>
                  ) : (
                    membersToRender.map((member, memberIdx) => {
                      const memberLoans = loanRows.filter((r) => r.memberId === member.id);
                      return (
                        <div
                          key={member.id}
                          className={`space-y-3 ${
                            memberIdx > 0
                              ? 'print-page-break pt-6 border-t border-dashed border-stone-300 print:pt-0 print:border-t-0'
                              : ''
                          }`}
                        >
                          <div className="space-y-1.5 pb-1">
                            <h3 className="text-center text-lg font-bold text-[#1B365D]">
                              บัญชี ยืม - คืน ปัจจัยการผลิตด้านหม่อนไหม (บัญชีย่อยรายคน)
                            </h3>
                            <p className="text-xs text-stone-700">
                              ชื่อ-สกุล (ผู้ยืม){' '}
                              <span className="border-b border-dotted border-stone-500 px-2 font-medium">
                                {member.name}
                              </span>
                            </p>
                          </div>

                          <div className="overflow-x-auto">
                            <table className="print-table-fit w-full min-w-[960px] border-collapse border border-stone-400 text-xs">
                              <thead>
                                <tr className="bg-[#FCF9F2] text-stone-800">
                                  <th rowSpan={2} className="border border-stone-400 px-1.5 py-2 text-center w-11">ลำดับ</th>
                                  <th rowSpan={2} className="border border-stone-400 px-1.5 py-2 text-center w-20">ว/ด/ป</th>
                                  <th colSpan={5} className="border border-stone-400 px-1.5 py-1.5 text-center">
                                    รายการยืมปัจจัยการผลิต
                                  </th>
                                  <th colSpan={6} className="border border-stone-400 px-1.5 py-1.5 text-center">
                                    รายการคืนปัจจัยการผลิต
                                  </th>
                                </tr>
                                <tr className="bg-[#FCF9F2] text-[11px] text-stone-700">
                                  <th className="border border-stone-400 px-1.5 py-1 text-center">ชนิด</th>
                                  <th className="border border-stone-400 px-1.5 py-1 text-center">จำนวน</th>
                                  <th className="border border-stone-400 px-1.5 py-1 text-center">หน่วยวัด</th>
                                  <th className="border border-stone-400 px-1.5 py-1 text-center">ราคา<br />(บาท/...)</th>
                                  <th className="border border-stone-400 px-1.5 py-1 text-center">รวม<br />บาท</th>
                                  <th className="border border-stone-400 px-1.5 py-1 text-center">ชนิด</th>
                                  <th className="border border-stone-400 px-1.5 py-1 text-center">จำนวน</th>
                                  <th className="border border-stone-400 px-1.5 py-1 text-center">หน่วยวัด</th>
                                  <th className="border border-stone-400 px-1.5 py-1 text-center">ราคา<br />(บาท/...)</th>
                                  <th className="border border-stone-400 px-1.5 py-1 text-center">ดอกเบี้ย<br />บาท</th>
                                  <th className="border border-stone-400 px-1.5 py-1 text-center">รวม<br />บาท</th>
                                </tr>
                              </thead>
                              <tbody>
                                {memberLoans.map((r, idx) => (
                                  <tr key={r.txId}>
                                    <td className="border border-stone-300 px-1.5 py-1.5 text-center font-mono">
                                      {idx + 1}
                                    </td>
                                    <td className="border border-stone-300 px-1.5 py-1.5 whitespace-nowrap font-mono tabular-nums">
                                      {formatThaiDate(r.date)}
                                    </td>
                                    <td className="border border-stone-300 px-1.5 py-1.5">{r.borrowItem}</td>
                                    <td className="border border-stone-300 px-1.5 py-1.5 text-right font-mono tabular-nums">
                                      {r.borrowQty.toFixed(2)}
                                    </td>
                                    <td className="border border-stone-300 px-1.5 py-1.5 text-center">{r.borrowUnit}</td>
                                    <td className="border border-stone-300 px-1.5 py-1.5 text-right font-mono tabular-nums">
                                      {formatBaht(r.borrowUnitPrice)}
                                    </td>
                                    <td className="border border-stone-300 px-1.5 py-1.5 text-right font-mono tabular-nums font-medium">
                                      {formatMoney(r.borrowTotal)}
                                    </td>
                                    <td className="border border-stone-300 px-1.5 py-1.5">{r.returnItem}</td>
                                    <td className="border border-stone-300 px-1.5 py-1.5 text-right font-mono tabular-nums">
                                      {r.returnQty > 0 ? r.returnQty.toFixed(2) : '-'}
                                    </td>
                                    <td className="border border-stone-300 px-1.5 py-1.5 text-center">
                                      {r.returnQty > 0 ? r.returnUnit : '-'}
                                    </td>
                                    <td className="border border-stone-300 px-1.5 py-1.5 text-right font-mono tabular-nums">
                                      {r.returnUnitPrice > 0 ? formatBaht(r.returnUnitPrice) : '-'}
                                    </td>
                                    <td className="border border-stone-300 px-1.5 py-1.5 text-right font-mono tabular-nums">
                                      {r.interestBaht > 0 ? formatMoney(r.interestBaht) : '-'}
                                    </td>
                                    <td className="border border-stone-300 px-1.5 py-1.5 text-right font-mono tabular-nums font-medium text-[#166534]">
                                      {r.returnTotal > 0 ? formatMoney(r.returnTotal) : '-'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                              <tfoot>
                                <tr className="bg-[#FCF9F2] font-semibold">
                                  <td colSpan={6} className="border border-stone-400 px-2 py-2 text-center">
                                    รวม
                                  </td>
                                  <td className="border border-stone-400 px-1.5 py-2 text-right font-mono tabular-nums">
                                    {formatMoney(memberLoans.reduce((s, r) => s + r.borrowTotal, 0))}
                                  </td>
                                  <td colSpan={4} className="border border-stone-400 px-1.5 py-2" />
                                  <td className="border border-stone-400 px-1.5 py-2 text-right font-mono tabular-nums">
                                    {formatMoney(memberLoans.reduce((s, r) => s + r.interestBaht, 0))}
                                  </td>
                                  <td className="border border-stone-400 px-1.5 py-2 text-right font-mono tabular-nums text-[#166534]">
                                    {formatMoney(memberLoans.reduce((s, r) => s + r.returnTotal, 0))}
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* 5. สรุปบัญชี ยืม - คืน ปัจจัยการผลิตด้านหม่อนไหม — A4 แนวนอน (17 คอลัมน์ตามแบบกรมหม่อนไหม) */}
              {ledgerTab === 'LOAN_SUMMARY' && (() => {
                return (
                  <div className="space-y-4">
                    <div className="space-y-1 pb-1">
                      <h3 className="text-center text-lg font-bold text-[#1B365D]">
                        สรุปบัญชี ยืม - คืน ปัจจัยการผลิตด้านหม่อนไหม
                      </h3>
                      <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-stone-700">
                        <p className="flex flex-wrap items-center justify-center gap-1.5">
                          <span>ตั้งแต่วันที่</span>
                          {canEdit ? (
                            <ThaiDateInlinePicker
                              value={fy.startDate}
                              onChange={(nextIso) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  periodStartDate: nextIso,
                                }))
                              }
                              ariaLabelPrefix="ตั้งแต่วันที่"
                            />
                          ) : null}
                          <span
                            className={`${
                              canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                            } border-b border-dotted border-stone-500 px-2 font-medium`}
                          >
                            {fromThaiDate}
                          </span>
                          <span>ถึง</span>
                          {canEdit ? (
                            <ThaiDateInlinePicker
                              value={fy.endDate}
                              onChange={(nextIso) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  periodEndDate: nextIso,
                                }))
                              }
                              ariaLabelPrefix="ถึงวันที่"
                            />
                          ) : null}
                          <span
                            className={`${
                              canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                            } border-b border-dotted border-stone-500 px-2 font-medium`}
                          >
                            {toThaiDate}
                          </span>
                        </p>
                        {canEdit && fy.startDate > fy.endDate && (
                          <p className="no-print w-full text-center text-[11px] font-medium text-amber-700">
                            วันที่เริ่มต้นควรมาก่อนหรือตรงกับวันที่สิ้นสุด
                          </p>
                        )}
                        {canEdit && (
                          <label className="no-print flex items-center gap-2 text-xs text-stone-700">
                            <span>อัตราดอกเบี้ยยืม (%)</span>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="0.5"
                              value={draft.loanInterestRatePercent}
                              onChange={(e) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  loanInterestRatePercent: Number(e.target.value) || 0,
                                }))
                              }
                              className="w-20 min-h-[32px] rounded-lg border border-[#D9CEB8] bg-[#FCF9F2] px-2 text-right font-mono tabular-nums"
                            />
                          </label>
                        )}
                      </div>
                    </div>

                    {loanRows.length === 0 ? (
                      <p className="py-6 text-center text-xs text-stone-500">
                        ยังไม่มีรายการยืม-คืนปัจจัยการผลิตในช่วงปีงบประมาณนี้
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="print-table-fit w-full min-w-[1120px] border-collapse border border-stone-400 text-[11px]">
                          <thead>
                            <tr className="bg-[#FCF9F2] text-stone-800">
                              <th rowSpan={2} className="border border-stone-400 px-1 py-2 text-center w-9">
                                ลำ<br />ดับ
                              </th>
                              <th rowSpan={2} className="border border-stone-400 px-1.5 py-2 text-center min-w-[110px]">
                                ชื่อ-สกุล
                              </th>
                              <th colSpan={5} className="border border-stone-400 px-1 py-1.5 text-center">
                                รายการยืมปัจจัยการผลิต
                              </th>
                              <th colSpan={6} className="border border-stone-400 px-1 py-1.5 text-center">
                                รายการคืนปัจจัยการผลิต
                              </th>
                              <th colSpan={3} className="border border-stone-400 px-1 py-1.5 text-center">
                                ผลิตภัณฑ์คาดว่าจะผลิตได้
                              </th>
                              <th rowSpan={2} className="border border-stone-400 px-1 py-2 text-center w-20">
                                รายได้<br />(บาท)
                              </th>
                            </tr>
                            <tr className="bg-[#FCF9F2] text-[10px] text-stone-700">
                              <th className="border border-stone-400 px-1 py-1 text-center">ชนิด</th>
                              <th className="border border-stone-400 px-1 py-1 text-center">จำนวน</th>
                              <th className="border border-stone-400 px-1 py-1 text-center">หน่วยวัด</th>
                              <th className="border border-stone-400 px-1 py-1 text-center">ราคา<br />(บาท/...)</th>
                              <th className="border border-stone-400 px-1 py-1 text-center">รวม<br />(บาท)</th>
                              <th className="border border-stone-400 px-1 py-1 text-center">ชนิด</th>
                              <th className="border border-stone-400 px-1 py-1 text-center">จำนวน</th>
                              <th className="border border-stone-400 px-1 py-1 text-center">หน่วยวัด</th>
                              <th className="border border-stone-400 px-1 py-1 text-center">ราคา<br />(บาท/...)</th>
                              <th className="border border-stone-400 px-1 py-1 text-center">ดอกเบี้ย<br />(บาท)</th>
                              <th className="border border-stone-400 px-1 py-1 text-center">รวม<br />(บาท)</th>
                              <th className="border border-stone-400 px-1 py-1 text-center">ประเภท</th>
                              <th className="border border-stone-400 px-1 py-1 text-center">จำนวน</th>
                              <th className="border border-stone-400 px-1 py-1 text-center">หน่วยวัด</th>
                            </tr>
                          </thead>
                          <tbody>
                            {loanRows.map((r, idx) => {
                              const exp = draft.expectedOutputs[r.txId] || {
                                productType: '',
                                expectedQty: 0,
                                unit: 'ผืน',
                                estimatedRevenue: 0,
                              };
                              const patchExp = (patch: Partial<typeof exp>) => {
                                setDraft((prev) => ({
                                  ...prev,
                                  expectedOutputs: {
                                    ...prev.expectedOutputs,
                                    [r.txId]: { ...exp, ...patch },
                                  },
                                }));
                              };
                              return (
                                <tr key={r.txId}>
                                  <td className="border border-stone-300 px-1 py-1.5 text-center font-mono">
                                    {idx + 1}
                                  </td>
                                  <td className="border border-stone-300 px-1.5 py-1.5 font-medium">
                                    {r.memberName}
                                  </td>
                                  <td className="border border-stone-300 px-1 py-1.5">{r.borrowItem}</td>
                                  <td className="border border-stone-300 px-1 py-1.5 text-right font-mono tabular-nums">
                                    {r.borrowQty.toFixed(2)}
                                  </td>
                                  <td className="border border-stone-300 px-1 py-1.5 text-center">{r.borrowUnit}</td>
                                  <td className="border border-stone-300 px-1 py-1.5 text-right font-mono tabular-nums">
                                    {formatBaht(r.borrowUnitPrice)}
                                  </td>
                                  <td className="border border-stone-300 px-1 py-1.5 text-right font-mono tabular-nums">
                                    {formatMoney(r.borrowTotal)}
                                  </td>
                                  <td className="border border-stone-300 px-1 py-1.5">{r.returnItem}</td>
                                  <td className="border border-stone-300 px-1 py-1.5 text-right font-mono tabular-nums">
                                    {r.returnQty > 0 ? r.returnQty.toFixed(2) : '-'}
                                  </td>
                                  <td className="border border-stone-300 px-1 py-1.5 text-center">
                                    {r.returnQty > 0 ? r.returnUnit : '-'}
                                  </td>
                                  <td className="border border-stone-300 px-1 py-1.5 text-right font-mono tabular-nums">
                                    {r.returnUnitPrice > 0 ? formatBaht(r.returnUnitPrice) : '-'}
                                  </td>
                                  <td className="border border-stone-300 px-1 py-1.5 text-right font-mono tabular-nums">
                                    {r.interestBaht > 0 ? formatMoney(r.interestBaht) : '-'}
                                  </td>
                                  <td className="border border-stone-300 px-1 py-1.5 text-right font-mono tabular-nums text-[#166534]">
                                    {r.returnTotal > 0 ? formatMoney(r.returnTotal) : '-'}
                                  </td>
                                  <td className="border border-stone-300 px-1 py-1">
                                    {canEdit ? (
                                      <input
                                        type="text"
                                        value={exp.productType}
                                        onChange={(e) => patchExp({ productType: e.target.value })}
                                        placeholder="ผ้าไหมลายขิด"
                                        className="no-print w-full min-h-[26px] rounded border border-[#D9CEB8] px-1 text-[11px]"
                                      />
                                    ) : null}
                                    <span className={canEdit ? 'hidden print:inline print-only-inline' : 'inline'}>
                                      {exp.productType || '-'}
                                    </span>
                                  </td>
                                  <td className="border border-stone-300 px-1 py-1 text-right">
                                    {canEdit ? (
                                      <input
                                        type="number"
                                        min={0}
                                        step="0.5"
                                        value={exp.expectedQty || ''}
                                        onChange={(e) =>
                                          patchExp({ expectedQty: Number(e.target.value) || 0 })
                                        }
                                        className="no-print w-12 min-h-[26px] rounded border border-[#D9CEB8] px-1 text-right font-mono text-[11px] tabular-nums"
                                      />
                                    ) : null}
                                    <span className={`${canEdit ? 'hidden print:inline print-only-inline' : 'inline'} font-mono tabular-nums`}>
                                      {exp.expectedQty > 0 ? exp.expectedQty : '-'}
                                    </span>
                                  </td>
                                  <td className="border border-stone-300 px-1 py-1 text-center">
                                    {canEdit ? (
                                      <input
                                        type="text"
                                        value={exp.unit}
                                        onChange={(e) => patchExp({ unit: e.target.value })}
                                        className="no-print w-11 min-h-[26px] rounded border border-[#D9CEB8] px-1 text-[11px]"
                                      />
                                    ) : null}
                                    <span className={canEdit ? 'hidden print:inline print-only-inline' : 'inline'}>
                                      {exp.unit || '-'}
                                    </span>
                                  </td>
                                  <td className="border border-stone-300 px-1 py-1 text-right">
                                    {canEdit ? (
                                      <input
                                        type="number"
                                        min={0}
                                        step="1"
                                        value={exp.estimatedRevenue || ''}
                                        onChange={(e) =>
                                          patchExp({ estimatedRevenue: Number(e.target.value) || 0 })
                                        }
                                        className="no-print w-16 min-h-[26px] rounded border border-[#D9CEB8] px-1 text-right font-mono text-[11px] tabular-nums"
                                      />
                                    ) : null}
                                    <span className={`${canEdit ? 'hidden print:inline print-only-inline' : 'inline'} font-mono tabular-nums`}>
                                      {exp.estimatedRevenue > 0
                                        ? formatMoney(exp.estimatedRevenue)
                                        : '-'}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            <tr className="bg-[#FCF9F2] font-semibold">
                              <td colSpan={6} className="border border-stone-400 px-2 py-2 text-center">
                                รวม
                              </td>
                              <td className="border border-stone-400 px-1 py-2 text-right font-mono tabular-nums">
                                {formatMoney(loanRows.reduce((s, r) => s + r.borrowTotal, 0))}
                              </td>
                              <td colSpan={4} className="border border-stone-400 px-1 py-2" />
                              <td className="border border-stone-400 px-1 py-2 text-right font-mono tabular-nums">
                                {formatMoney(loanRows.reduce((s, r) => s + r.interestBaht, 0))}
                              </td>
                              <td className="border border-stone-400 px-1 py-2 text-right font-mono tabular-nums text-[#166534]">
                                {formatMoney(loanRows.reduce((s, r) => s + r.returnTotal, 0))}
                              </td>
                              <td colSpan={3} className="border border-stone-400 px-1 py-2" />
                              <td className="border border-stone-400 px-1 py-2 text-right font-mono tabular-nums text-[#1B365D]">
                                {formatMoney(loanRows.reduce((s, r) => s + r.estimatedRevenue, 0))}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 6. งบแสดงผลการดำเนินงานธนาคารหม่อนไหม (A4 แนวตั้ง) */}
              {ledgerTab === 'INCOME' && (
                <div className="space-y-4">
                  <div className="space-y-2 pb-2 text-xs text-stone-800 max-w-3xl mx-auto">
                    <h3 className="text-center text-lg font-bold text-[#1B365D]">
                      งบแสดงผลการดำเนินงานธนาคารหม่อนไหม
                    </h3>
                    <p className="flex flex-wrap items-center justify-center gap-1.5 text-center">
                      <span>ระหว่างวันที่</span>
                      {canEdit ? (
                        <ThaiDateInlinePicker
                          value={fy.startDate}
                          onChange={(nextIso) =>
                            setDraft((prev) => ({
                              ...prev,
                              periodStartDate: nextIso,
                            }))
                          }
                          ariaLabelPrefix="วันที่เริ่มต้นงบผลการดำเนินงาน"
                        />
                      ) : null}
                      <span
                        className={`${
                          canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                        } border-b border-dotted border-stone-500 px-2 font-medium`}
                      >
                        {fromThaiDate}
                      </span>
                      <span>ถึง</span>
                      {canEdit ? (
                        <ThaiDateInlinePicker
                          value={fy.endDate}
                          onChange={(nextIso) =>
                            setDraft((prev) => ({
                              ...prev,
                              periodEndDate: nextIso,
                            }))
                          }
                          ariaLabelPrefix="วันที่สิ้นสุดงบผลการดำเนินงาน"
                        />
                      ) : null}
                      <span
                        className={`${
                          canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                        } border-b border-dotted border-stone-500 px-2 font-medium`}
                      >
                        {toThaiDate}
                      </span>
                    </p>
                    {canEdit && fy.startDate > fy.endDate && (
                      <p className="no-print text-center text-[11px] font-medium text-amber-700">
                        วันที่เริ่มต้นควรมาก่อนหรือตรงกับวันที่สิ้นสุด
                      </p>
                    )}
                    <div className="pt-1 space-y-1.5">
                      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1.5">
                        <span className="flex flex-wrap items-baseline gap-1.5 flex-1 min-w-[240px]">
                          <span className="shrink-0">ชื่อธนาคาร</span>
                          {canEdit ? (
                            <input
                              type="text"
                              value={bankDisplayName}
                              onChange={(e) =>
                                setDraft((prev) => ({ ...prev, bankDisplayName: e.target.value }))
                              }
                              placeholder={bp.bankName}
                              aria-label="ชื่อธนาคาร"
                              className="no-print flex-1 min-w-[160px] border-b border-dotted border-stone-500 bg-transparent px-1.5 py-0.5 text-xs font-medium text-stone-900 focus:border-[#1B365D] focus:outline-none"
                            />
                          ) : null}
                          <span
                            className={`${
                              canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                            } border-b border-dotted border-stone-500 px-2 font-medium`}
                          >
                            {printBankName}
                          </span>
                        </span>
                        <span className="flex flex-wrap items-baseline gap-1.5 flex-1 min-w-[240px]">
                          <span className="shrink-0">ที่ตั้ง</span>
                          {canEdit ? (
                            <input
                              type="text"
                              value={bankLocation}
                              onChange={(e) =>
                                setDraft((prev) => ({ ...prev, bankLocation: e.target.value }))
                              }
                              placeholder={fullAddress}
                              aria-label="ที่ตั้งธนาคาร"
                              className="no-print flex-1 min-w-[180px] border-b border-dotted border-stone-500 bg-transparent px-1.5 py-0.5 text-xs font-medium text-stone-900 focus:border-[#1B365D] focus:outline-none"
                            />
                          ) : null}
                          <span
                            className={`${
                              canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                            } border-b border-dotted border-stone-500 px-2 font-medium`}
                          >
                            {printBankLocation}
                          </span>
                        </span>
                      </div>
                      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1.5">
                        <span className="flex flex-wrap items-baseline gap-1.5 flex-1 min-w-[240px]">
                          <span className="shrink-0">หน่วยงานรับผิดชอบ</span>
                          {canEdit ? (
                            <input
                              type="text"
                              value={draft.responsibleAgency}
                              onChange={(e) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  responsibleAgency: e.target.value,
                                }))
                              }
                              aria-label="หน่วยงานรับผิดชอบ"
                              className="no-print flex-1 min-w-[160px] border-b border-dotted border-stone-500 bg-transparent px-1.5 py-0.5 text-xs font-medium text-stone-900 focus:border-[#1B365D] focus:outline-none"
                            />
                          ) : null}
                          <span
                            className={`${
                              canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                            } border-b border-dotted border-stone-500 px-2 font-medium`}
                          >
                            {draft.responsibleAgency || '-'}
                          </span>
                        </span>
                        <span className="flex flex-wrap items-baseline gap-1.5 flex-1 min-w-[240px]">
                          <span className="shrink-0">เจ้าหน้าที่ผู้รับผิดชอบโครงการ</span>
                          {canEdit ? (
                            <input
                              type="text"
                              value={draft.projectOfficerName}
                              onChange={(e) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  projectOfficerName: e.target.value,
                                }))
                              }
                              placeholder="ระบุชื่อ-สกุล"
                              aria-label="เจ้าหน้าที่ผู้รับผิดชอบโครงการ"
                              className="no-print flex-1 min-w-[140px] border-b border-dotted border-stone-500 bg-transparent px-1.5 py-0.5 text-xs font-medium text-stone-900 focus:border-[#1B365D] focus:outline-none"
                            />
                          ) : null}
                          <span
                            className={`${
                              canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                            } border-b border-dotted border-stone-500 px-2 font-medium`}
                          >
                            {draft.projectOfficerName || '-'}
                          </span>
                        </span>
                      </div>
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <span className="shrink-0">ประธานธนาคาร</span>
                        {canEdit ? (
                          <input
                            type="text"
                            value={chairpersonName}
                            onChange={(e) =>
                              setDraft((prev) => ({ ...prev, chairpersonName: e.target.value }))
                            }
                            placeholder={bp.chairpersonName || 'ระบุชื่อ-สกุล'}
                            aria-label="ประธานธนาคาร"
                            className="no-print w-full max-w-xs border-b border-dotted border-stone-500 bg-transparent px-1.5 py-0.5 text-xs font-medium text-stone-900 focus:border-[#1B365D] focus:outline-none"
                          />
                        ) : null}
                        <span
                          className={`${
                            canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                          } border-b border-dotted border-stone-500 px-2 font-medium`}
                        >
                          {printChairpersonName}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="print-table-fit w-full max-w-3xl mx-auto border-collapse border border-stone-400 text-xs">
                      <thead>
                        <tr className="bg-[#FCF9F2] text-stone-800">
                          <th className="border border-stone-400 px-3 py-2 text-center">รายการ</th>
                          <th className="border border-stone-400 px-3 py-2 text-center w-32">บาท</th>
                          <th className="border border-stone-400 px-3 py-2 text-center w-32">บาท</th>
                          <th className="border border-stone-400 px-3 py-2 text-center w-44">หมายเหตุ</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="font-semibold text-stone-900">
                          <td className="border border-stone-300 px-3 py-1.5">
                            กำไรขาดทุน (รายได้-รายจ่าย=กำไรขาดทุน)
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5" />
                        </tr>
                        <tr className="bg-stone-50 font-semibold text-[#1B365D]">
                          <td className="border border-stone-300 px-3 py-1.5 underline">รายได้</td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5 text-right font-mono tabular-nums text-[#166534]">
                            {formatMoney(incomeStmt.totalRevenue)}
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                        </tr>
                        <tr>
                          <td className="border border-stone-300 px-3 py-1.5">ขายเส้นไหม (เงินสด)</td>
                          <td className="border border-stone-300 px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatMoney(incomeStmt.silkYarnCashSales)}
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5 text-stone-500">จากรายการซื้อเงินสด</td>
                        </tr>
                        {(
                          [
                            ['silkFabricCashSales', 'ขายผ้าไหม (เงินสด)'],
                            ['otherInputCashSales', 'ขายปัจจัยการผลิตอื่นๆ (เงินสด)'],
                            ['loanInterestIncome', 'ดอกเบี้ยจากการยืมปัจจัยการผลิต'],
                            ['depositInterestIncome', 'ดอกเบี้ยเงินฝาก'],
                            ['otherIncome', 'รายได้อื่นๆ'],
                          ] as const
                        ).map(([key, label]) => (
                          <tr key={key}>
                            <td className="border border-stone-300 px-3 py-1.5">{label}</td>
                            <td className="border border-stone-300 px-2 py-1 text-right">
                              {canEdit ? (
                                <input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  value={draft.incomeStatementExtra[key] || ''}
                                  onChange={(e) =>
                                    setDraft((prev) => ({
                                      ...prev,
                                      incomeStatementExtra: {
                                        ...prev.incomeStatementExtra,
                                        [key]: Number(e.target.value) || 0,
                                      },
                                    }))
                                  }
                                  className="no-print w-full min-h-[28px] rounded border border-[#D9CEB8] px-1.5 text-right font-mono tabular-nums"
                                />
                              ) : null}
                              <span className={`${canEdit ? 'hidden print:inline print-only-inline' : 'inline'} font-mono tabular-nums`}>
                                {formatMoney(
                                  key === 'depositInterestIncome'
                                    ? incomeStmt.depositInterestIncome
                                    : draft.incomeStatementExtra[key]
                                )}
                              </span>
                            </td>
                            <td className="border border-stone-300 px-3 py-1.5" />
                            <td className="border border-stone-300 px-3 py-1.5 text-stone-400">
                              {key === 'depositInterestIncome' &&
                              draft.incomeStatementExtra.depositInterestIncome === 0
                                ? 'ดึงจากทะเบียนคุมเงินฝาก'
                                : ''}
                            </td>
                          </tr>
                        ))}

                        <tr className="bg-stone-50 font-semibold text-[#88294B]">
                          <td className="border border-stone-300 px-3 py-1.5 underline">ค่าใช้จ่าย</td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5 text-right font-mono tabular-nums text-[#88294B]">
                            {formatMoney(incomeStmt.totalExpenses)}
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                        </tr>
                        <tr>
                          <td className="border border-stone-300 px-3 py-1.5">ซื้อเส้นไหม</td>
                          <td className="border border-stone-300 px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatMoney(incomeStmt.silkYarnPurchase)}
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5 text-stone-500">จากรายการขายขาดให้ธนาคาร</td>
                        </tr>
                        {(
                          [
                            ['silkFabricPurchase', 'ซื้อผ้าไหม'],
                            ['otherInputPurchase', 'ซื้อปัจจัยการผลิตอื่นๆ'],
                            ['dividendPaid', 'เงินปันผล'],
                            ['otherExpenses', 'ค่าใช้จ่ายอื่นๆ'],
                          ] as const
                        ).map(([key, label]) => (
                          <tr key={key}>
                            <td className="border border-stone-300 px-3 py-1.5">{label}</td>
                            <td className="border border-stone-300 px-2 py-1 text-right">
                              {canEdit ? (
                                <input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  value={draft.incomeStatementExtra[key] || ''}
                                  onChange={(e) =>
                                    setDraft((prev) => ({
                                      ...prev,
                                      incomeStatementExtra: {
                                        ...prev.incomeStatementExtra,
                                        [key]: Number(e.target.value) || 0,
                                      },
                                    }))
                                  }
                                  className="no-print w-full min-h-[28px] rounded border border-[#D9CEB8] px-1.5 text-right font-mono tabular-nums"
                                />
                              ) : null}
                              <span className={`${canEdit ? 'hidden print:inline print-only-inline' : 'inline'} font-mono tabular-nums`}>
                                {formatMoney(draft.incomeStatementExtra[key])}
                              </span>
                            </td>
                            <td className="border border-stone-300 px-3 py-1.5" />
                            <td className="border border-stone-300 px-3 py-1.5" />
                          </tr>
                        ))}

                        <tr className="bg-[#FCF9F2] font-bold text-sm">
                          <td className="border border-stone-400 px-3 py-2.5 text-[#1B365D]">
                            สรุปสถานะการเงิน กำไร (ขาดทุน)
                          </td>
                          <td className="border border-stone-400 px-3 py-2.5" />
                          <td
                            className={`border border-stone-400 px-3 py-2.5 text-right font-mono tabular-nums ${
                              incomeStmt.netProfitLoss >= 0 ? 'text-[#166534]' : 'text-red-700'
                            }`}
                          >
                            {formatMoney(incomeStmt.netProfitLoss)}
                          </td>
                          <td className="border border-stone-400 px-3 py-2.5 text-xs font-normal text-stone-500">
                            รายได้ - ค่าใช้จ่าย
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 7. งบแสดงฐานะการเงินธนาคารหม่อนไหม (งบดุล) — A4 แนวตั้ง */}
              {ledgerTab === 'BALANCE' && (
                <div className="space-y-4">
                  <div className="space-y-2 pb-2 text-xs text-stone-800 max-w-3xl mx-auto">
                    <h3 className="text-center text-lg font-bold text-[#1B365D]">
                      งบแสดงฐานะการเงินธนาคารหม่อนไหม (งบดุล)
                    </h3>
                    <p className="flex flex-wrap items-center justify-center gap-1.5 text-center">
                      <span>ระหว่างวันที่</span>
                      {canEdit ? (
                        <ThaiDateInlinePicker
                          value={fy.startDate}
                          onChange={(nextIso) =>
                            setDraft((prev) => ({
                              ...prev,
                              periodStartDate: nextIso,
                            }))
                          }
                          ariaLabelPrefix="วันที่เริ่มต้นงบฐานะการเงิน"
                        />
                      ) : null}
                      <span
                        className={`${
                          canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                        } border-b border-dotted border-stone-500 px-2 font-medium`}
                      >
                        {fromThaiDate}
                      </span>
                      <span>ถึง</span>
                      {canEdit ? (
                        <ThaiDateInlinePicker
                          value={fy.endDate}
                          onChange={(nextIso) =>
                            setDraft((prev) => ({
                              ...prev,
                              periodEndDate: nextIso,
                            }))
                          }
                          ariaLabelPrefix="วันที่สิ้นสุดงบฐานะการเงิน"
                        />
                      ) : null}
                      <span
                        className={`${
                          canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                        } border-b border-dotted border-stone-500 px-2 font-medium`}
                      >
                        {toThaiDate}
                      </span>
                    </p>
                    {canEdit && fy.startDate > fy.endDate && (
                      <p className="no-print text-center text-[11px] font-medium text-amber-700">
                        วันที่เริ่มต้นควรมาก่อนหรือตรงกับวันที่สิ้นสุด
                      </p>
                    )}
                    <div className="pt-1 space-y-1.5">
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <span className="shrink-0">ชื่อธนาคาร</span>
                        {canEdit ? (
                          <input
                            type="text"
                            value={bankDisplayName}
                            onChange={(e) =>
                              setDraft((prev) => ({ ...prev, bankDisplayName: e.target.value }))
                            }
                            placeholder={bp.bankName}
                            aria-label="ชื่อธนาคาร"
                            className="no-print flex-1 min-w-[200px] border-b border-dotted border-stone-500 bg-transparent px-1.5 py-0.5 text-xs font-medium text-stone-900 focus:border-[#1B365D] focus:outline-none"
                          />
                        ) : null}
                        <span
                          className={`${
                            canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                          } border-b border-dotted border-stone-500 px-2 font-medium`}
                        >
                          {printBankName}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <span className="shrink-0">ที่ตั้ง</span>
                        {canEdit ? (
                          <input
                            type="text"
                            value={bankLocation}
                            onChange={(e) =>
                              setDraft((prev) => ({ ...prev, bankLocation: e.target.value }))
                            }
                            placeholder={fullAddress}
                            aria-label="ที่ตั้งธนาคาร"
                            className="no-print flex-1 min-w-[220px] border-b border-dotted border-stone-500 bg-transparent px-1.5 py-0.5 text-xs font-medium text-stone-900 focus:border-[#1B365D] focus:outline-none"
                          />
                        ) : null}
                        <span
                          className={`${
                            canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                          } border-b border-dotted border-stone-500 px-2 font-medium`}
                        >
                          {printBankLocation}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1.5">
                        <span className="flex flex-wrap items-baseline gap-1.5 flex-1 min-w-[240px]">
                          <span className="shrink-0">หน่วยงานรับผิดชอบ</span>
                          {canEdit ? (
                            <input
                              type="text"
                              value={draft.responsibleAgency}
                              onChange={(e) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  responsibleAgency: e.target.value,
                                }))
                              }
                              aria-label="หน่วยงานรับผิดชอบ"
                              className="no-print flex-1 min-w-[160px] border-b border-dotted border-stone-500 bg-transparent px-1.5 py-0.5 text-xs font-medium text-stone-900 focus:border-[#1B365D] focus:outline-none"
                            />
                          ) : null}
                          <span
                            className={`${
                              canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                            } border-b border-dotted border-stone-500 px-2 font-medium`}
                          >
                            {draft.responsibleAgency || '-'}
                          </span>
                        </span>
                        <span className="flex flex-wrap items-baseline gap-1.5 flex-1 min-w-[200px]">
                          <span className="shrink-0">เจ้าหน้าที่</span>
                          {canEdit ? (
                            <input
                              type="text"
                              value={draft.projectOfficerName}
                              onChange={(e) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  projectOfficerName: e.target.value,
                                }))
                              }
                              placeholder="ระบุชื่อ-สกุล"
                              aria-label="เจ้าหน้าที่"
                              className="no-print flex-1 min-w-[140px] border-b border-dotted border-stone-500 bg-transparent px-1.5 py-0.5 text-xs font-medium text-stone-900 focus:border-[#1B365D] focus:outline-none"
                            />
                          ) : null}
                          <span
                            className={`${
                              canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                            } border-b border-dotted border-stone-500 px-2 font-medium`}
                          >
                            {draft.projectOfficerName || '-'}
                          </span>
                        </span>
                      </div>
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <span className="shrink-0">ประธานธนาคาร</span>
                        {canEdit ? (
                          <input
                            type="text"
                            value={chairpersonName}
                            onChange={(e) =>
                              setDraft((prev) => ({ ...prev, chairpersonName: e.target.value }))
                            }
                            placeholder={bp.chairpersonName || 'ระบุชื่อ-สกุล'}
                            aria-label="ประธานธนาคาร"
                            className="no-print w-full max-w-xs border-b border-dotted border-stone-500 bg-transparent px-1.5 py-0.5 text-xs font-medium text-stone-900 focus:border-[#1B365D] focus:outline-none"
                          />
                        ) : null}
                        <span
                          className={`${
                            canEdit ? 'hidden print:inline print-only-inline' : 'inline'
                          } border-b border-dotted border-stone-500 px-2 font-medium`}
                        >
                          {printChairpersonName}
                        </span>
                      </div>
                    </div>
                    <p className="no-print pt-1 text-center font-medium">
                      สถานะสมดุลงบ:{' '}
                      {isBalanceMatched ? (
                        <span className="text-[#166534]">สมดุลเรียบร้อย (สินทรัพย์ = หนี้สิน + ทุน)</span>
                      ) : (
                        <span className="text-[#92400E]">
                          ผลต่าง {formatMoney(balanceSheet.balanceDifference)} บาท — กรุณาตรวจสอบช่องทุนและหนี้สิน
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="print-table-fit w-full max-w-3xl mx-auto border-collapse border border-stone-400 text-xs">
                      <thead>
                        <tr className="bg-[#FCF9F2] text-stone-800">
                          <th className="border border-stone-400 px-3 py-2 text-center">รายการ</th>
                          <th className="border border-stone-400 px-3 py-2 text-center w-32">บาท</th>
                          <th className="border border-stone-400 px-3 py-2 text-center w-32">บาท</th>
                          <th className="border border-stone-400 px-3 py-2 text-center w-44">หมายเหตุ</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="bg-[#FCF9F2] font-bold text-[#1B365D]">
                          <td className="border border-stone-300 px-3 py-1.5 underline">
                            สินทรัพย์ (สินทรัพย์หมุนเวียน+สินทรัพย์ไม่หมุนเวียน)
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatMoney(balanceSheet.totalAssets)}
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                        </tr>
                        <tr className="bg-stone-50 font-semibold">
                          <td className="border border-stone-300 px-3 py-1.5 underline">
                            สินทรัพย์หมุนเวียน
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatMoney(balanceSheet.totalCurrentAssets)}
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                        </tr>
                        <tr>
                          <td className="border border-stone-300 px-3 py-1.5">เงินสด (เงินสด+หุ้น+กำไรขาดทุนสะสม)</td>
                          <td className="border border-stone-300 px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatMoney(balanceSheet.cashOnHand)}
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5 text-stone-500">จากทะเบียนคุมเงินสด</td>
                        </tr>
                        <tr>
                          <td className="border border-stone-300 px-3 py-1.5">เงินฝากธนาคาร (ณ วันจัดทำบัญชี)</td>
                          <td className="border border-stone-300 px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatMoney(balanceSheet.bankDeposit)}
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5 text-stone-500">จากทะเบียนคุมเงินฝาก</td>
                        </tr>
                        <tr>
                          <td className="border border-stone-300 px-3 py-1.5">
                            ลูกหนี้ (ลูกหนี้ที่ยังไม่คืนปัจจัยการผลิต)
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatMoney(balanceSheet.accountsReceivableLoans)}
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5 text-stone-500">จากยอดยืมค้างชำระ</td>
                        </tr>
                        <tr>
                          <td className="border border-stone-300 px-3 py-1.5">เส้นไหม (คงเหลือ)</td>
                          <td className="border border-stone-300 px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatMoney(balanceSheet.silkYarnInventoryValue)}
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5 text-stone-500">มูลค่าคลังเส้นไหมปัจจุบัน</td>
                        </tr>
                        {(
                          [
                            ['otherInputInventoryValue', 'ปัจจัยการผลิตด้านหม่อนไหม (คงเหลือ)'],
                            ['silkFabricInventoryValue', 'ผ้าไหม (คงเหลือ)'],
                            ['accruedLoanInterest', 'ดอกเบี้ยจากการยืมปัจจัยการผลิตค้างรับ'],
                          ] as const
                        ).map(([key, label]) => (
                          <tr key={key}>
                            <td className="border border-stone-300 px-3 py-1.5">{label}</td>
                            <td className="border border-stone-300 px-2 py-1 text-right">
                              {canEdit ? (
                                <input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  value={draft.balanceSheetExtra[key] || ''}
                                  onChange={(e) =>
                                    setDraft((prev) => ({
                                      ...prev,
                                      balanceSheetExtra: {
                                        ...prev.balanceSheetExtra,
                                        [key]: Number(e.target.value) || 0,
                                      },
                                    }))
                                  }
                                  className="no-print w-full min-h-[28px] rounded border border-[#D9CEB8] px-1.5 text-right font-mono tabular-nums"
                                />
                              ) : null}
                              <span className={`${canEdit ? 'hidden print:inline print-only-inline' : 'inline'} font-mono tabular-nums`}>
                                {formatMoney(draft.balanceSheetExtra[key])}
                              </span>
                            </td>
                            <td className="border border-stone-300 px-3 py-1.5" />
                            <td className="border border-stone-300 px-3 py-1.5" />
                          </tr>
                        ))}
                        <tr className="bg-stone-50 font-semibold">
                          <td className="border border-stone-300 px-3 py-1.5 underline">
                            สินทรัพย์ไม่หมุนเวียน
                          </td>
                          <td className="border border-stone-300 px-2 py-1 text-right">
                            {canEdit ? (
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={draft.balanceSheetExtra.nonCurrentAssets || ''}
                                onChange={(e) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    balanceSheetExtra: {
                                      ...prev.balanceSheetExtra,
                                      nonCurrentAssets: Number(e.target.value) || 0,
                                    },
                                  }))
                                }
                                className="no-print w-full min-h-[28px] rounded border border-[#D9CEB8] px-1.5 text-right font-mono tabular-nums font-normal"
                              />
                            ) : null}
                            <span className={`${canEdit ? 'hidden print:inline print-only-inline' : 'inline'} font-mono tabular-nums font-normal`}>
                              {formatMoney(draft.balanceSheetExtra.nonCurrentAssets)}
                            </span>
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatMoney(draft.balanceSheetExtra.nonCurrentAssets)}
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                        </tr>

                        <tr className="bg-[#FCF9F2] font-bold text-[#1B365D]">
                          <td className="border border-stone-300 px-3 py-1.5 underline">
                            ส่วนของเจ้าของ (ทุน+หนี้สิน)
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatMoney(balanceSheet.totalLiabilitiesAndEquity)}
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                        </tr>
                        <tr className="bg-stone-50 font-semibold">
                          <td className="border border-stone-300 px-3 py-1.5 underline">ทุน</td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatMoney(balanceSheet.totalEquity)}
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                        </tr>
                        {(
                          [
                            ['initialGrantCapital', 'ทุนประเดิมจากกรมหม่อนไหม'],
                            ['shareCapital', 'หุ้น'],
                            ['entranceFees', 'ค่าธรรมเนียมแรกเข้าสมาชิกธนาคารหม่อนไหม'],
                            ['retainedEarnings', 'กำไรขาดทุนสะสม'],
                            ['accumulatedDepositInterest', 'ดอกเบี้ยเงินฝากสะสม'],
                          ] as const
                        ).map(([key, label]) => (
                          <tr key={key}>
                            <td className="border border-stone-300 px-3 py-1.5">{label}</td>
                            <td className="border border-stone-300 px-2 py-1 text-right">
                              {canEdit ? (
                                <input
                                  type="number"
                                  step="0.01"
                                  value={draft.balanceSheetExtra[key] || ''}
                                  onChange={(e) =>
                                    setDraft((prev) => ({
                                      ...prev,
                                      balanceSheetExtra: {
                                        ...prev.balanceSheetExtra,
                                        [key]: Number(e.target.value) || 0,
                                      },
                                    }))
                                  }
                                  className="no-print w-full min-h-[28px] rounded border border-[#D9CEB8] px-1.5 text-right font-mono tabular-nums"
                                />
                              ) : null}
                              <span className={`${canEdit ? 'hidden print:inline print-only-inline' : 'inline'} font-mono tabular-nums`}>
                                {formatMoney(draft.balanceSheetExtra[key])}
                              </span>
                            </td>
                            <td className="border border-stone-300 px-3 py-1.5" />
                            <td className="border border-stone-300 px-3 py-1.5" />
                          </tr>
                        ))}

                        <tr className="bg-stone-50 font-semibold text-[#88294B]">
                          <td className="border border-stone-300 px-3 py-1.5 underline">
                            หนี้สิน (หนี้สินหมุนเวียน+หนี้สินไม่หมุนเวียน)
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatMoney(balanceSheet.totalLiabilities)}
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                        </tr>
                        <tr className="bg-stone-50 font-semibold">
                          <td className="border border-stone-300 px-3 py-1.5 underline">
                            หนี้สินหมุนเวียน
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5" />
                          <td className="border border-stone-300 px-3 py-1.5" />
                        </tr>
                        {(
                          [
                            ['accountsPayable', 'เจ้าหนี้'],
                            ['otherLoans', 'เงินกู้อื่นๆ'],
                          ] as const
                        ).map(([key, label]) => (
                          <tr key={key}>
                            <td className="border border-stone-300 px-3 py-1.5">{label}</td>
                            <td className="border border-stone-300 px-2 py-1 text-right">
                              {canEdit ? (
                                <input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  value={draft.balanceSheetExtra[key] || ''}
                                  onChange={(e) =>
                                    setDraft((prev) => ({
                                      ...prev,
                                      balanceSheetExtra: {
                                        ...prev.balanceSheetExtra,
                                        [key]: Number(e.target.value) || 0,
                                      },
                                    }))
                                  }
                                  className="no-print w-full min-h-[28px] rounded border border-[#D9CEB8] px-1.5 text-right font-mono tabular-nums"
                                />
                              ) : null}
                              <span className={`${canEdit ? 'hidden print:inline print-only-inline' : 'inline'} font-mono tabular-nums`}>
                                {formatMoney(draft.balanceSheetExtra[key])}
                              </span>
                            </td>
                            <td className="border border-stone-300 px-3 py-1.5" />
                            <td className="border border-stone-300 px-3 py-1.5" />
                          </tr>
                        ))}
                        <tr className="bg-stone-50 font-semibold">
                          <td className="border border-stone-300 px-3 py-1.5 underline">
                            หนี้สินไม่หมุนเวียน
                          </td>
                          <td className="border border-stone-300 px-2 py-1 text-right">
                            {canEdit ? (
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={draft.balanceSheetExtra.nonCurrentLiabilities || ''}
                                onChange={(e) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    balanceSheetExtra: {
                                      ...prev.balanceSheetExtra,
                                      nonCurrentLiabilities: Number(e.target.value) || 0,
                                    },
                                  }))
                                }
                                className="no-print w-full min-h-[28px] rounded border border-[#D9CEB8] px-1.5 text-right font-mono tabular-nums font-normal"
                              />
                            ) : null}
                            <span className={`${canEdit ? 'hidden print:inline print-only-inline' : 'inline'} font-mono tabular-nums font-normal`}>
                              {formatMoney(draft.balanceSheetExtra.nonCurrentLiabilities)}
                            </span>
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatMoney(draft.balanceSheetExtra.nonCurrentLiabilities)}
                          </td>
                          <td className="border border-stone-300 px-3 py-1.5" />
                        </tr>
                        <tr className="bg-[#FCF9F2] font-bold text-sm">
                          <td className="border border-stone-400 px-3 py-2.5 text-[#1B365D]">
                            สรุปสถานะการเงินธนาคารหม่อนไหม
                          </td>
                          <td className="border border-stone-400 px-3 py-2.5 text-right font-mono tabular-nums text-[#1B365D]">
                            {formatMoney(balanceSheet.totalAssets)}
                          </td>
                          <td className="border border-stone-400 px-3 py-2.5 text-right font-mono tabular-nums text-[#1B365D]">
                            {formatMoney(balanceSheet.totalLiabilitiesAndEquity)}
                          </td>
                          <td className="border border-stone-400 px-3 py-2.5 text-xs font-normal text-stone-500">
                            {isBalanceMatched
                              ? 'สมดุล'
                              : `ผลต่าง ${formatMoney(balanceSheet.balanceDifference)}`}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* ==================== ANNUAL REPORT MODE (pp. 188-191) ==================== */}
      {mode === 'ANNUAL_REPORT' && (
        <div className="space-y-5">
          {/* Submission Checklist Banner */}
          <div className="no-print rounded-2xl border border-[#E6DEC8] bg-[#FCF9F2] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6DEC8]">
              <div>
                <h3 className="text-sm font-bold text-[#1B365D]">
                  เช็กลิสต์เอกสารที่ต้องจัดส่งให้กรมหม่อนไหม (สพท.)
                </h3>
                <p className="text-xs text-stone-600">
                  ส่งรายงานผลอบรมภายใน 30 วันหลังเสร็จสิ้น · ส่งบัญชีและงบการเงินภายใน {fy.financialDueDate}
                </p>
              </div>
              <a
                href={`mailto:${draft.submissionEmail || 'silkgroup@qsds.go.th'}`}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#D9CEB8] bg-white px-3 py-1.5 text-xs font-medium text-[#1B365D] hover:bg-[#F5EFE2] whitespace-nowrap"
              >
                <Mail className="h-3.5 w-3.5 text-[#B87A14]" />
                {draft.submissionEmail || 'silkgroup@qsds.go.th'}
              </a>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className={`h-4 w-4 shrink-0 ${data.members.length > 0 ? 'text-[#166534]' : 'text-stone-300'}`} />
                <span>รายชื่อสมาชิก ({data.members.length} ราย)</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className={`h-4 w-4 shrink-0 ${hasTrainingDone ? 'text-[#166534]' : 'text-stone-300'}`} />
                <span>สรุปผลฝึกอบรม 2 วัน</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className={`h-4 w-4 shrink-0 ${hasBankInfo ? 'text-[#166534]' : 'text-stone-300'}`} />
                <span>ข้อมูลบัญชีธนาคารกลุ่ม</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className={`h-4 w-4 shrink-0 ${hasSixPhotos ? 'text-[#166534]' : 'text-amber-500'}`} />
                <span>ภาพกิจกรรม ({draft.activityPhotos.length}/6 ภาพขึ้นไป)</span>
              </div>
            </div>
          </div>

          <div
            ref={printAreaRef}
            className="print-a4 official-doc overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white print:rounded-none print:border-0 print:shadow-none"
          >
            <div className="p-6 sm:p-8 space-y-7 text-xs">
              {/* Report Cover Header */}
              <div className="text-center border-b border-stone-300 pb-5 space-y-1">
                <h2 className="text-xl font-bold text-[#1B365D]">
                  แบบรายงานผลการดำเนินงาน โครงการธนาคารหม่อนไหม ประจำปีงบประมาณ พ.ศ. {fiscalYearBe}
                </h2>
                <p className="text-sm text-stone-700">
                  {printBankName} · จังหวัด {bp.province}
                </p>
                <p className="text-xs text-stone-500">
                  โดย {draft.centerName} · {draft.responsibleAgency}
                </p>
              </div>

              {/* Section 1: Group Details & Member Roster */}
              <section className="space-y-3">
                <h3 className="text-sm font-bold text-[#1B365D]">1. รายละเอียดกลุ่ม</h3>
                <div className="no-print grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block space-y-1">
                    <span className="font-medium text-stone-600">ศูนย์หม่อนไหมเฉลิมพระเกียรติฯ</span>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={draft.centerName}
                      onChange={(e) => setDraft((p) => ({ ...p, centerName: e.target.value }))}
                      className="min-h-[36px] w-full rounded-lg border border-[#D9CEB8] bg-white px-2.5 disabled:bg-stone-50"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-stone-600">เจ้าหน้าที่ผู้รับผิดชอบ</span>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={draft.projectOfficerName}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, projectOfficerName: e.target.value }))
                      }
                      className="min-h-[36px] w-full rounded-lg border border-[#D9CEB8] bg-white px-2.5 disabled:bg-stone-50"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-stone-600">สถานะกลุ่ม (ข้อ 1.2)</span>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={draft.groupStatus}
                      onChange={(e) => setDraft((p) => ({ ...p, groupStatus: e.target.value }))}
                      className="min-h-[36px] w-full rounded-lg border border-[#D9CEB8] bg-white px-2.5 disabled:bg-stone-50"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-stone-600">อีเมลจัดส่งรายงาน (สพท.)</span>
                    <input
                      type="email"
                      disabled={!canEdit}
                      value={draft.submissionEmail}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, submissionEmail: e.target.value }))
                      }
                      className="min-h-[36px] w-full rounded-lg border border-[#D9CEB8] bg-white px-2.5 disabled:bg-stone-50"
                    />
                  </label>
                </div>

                <div className="space-y-1 text-stone-700">
                  <p>
                    1.1 สถานที่ดำเนินการ:{' '}
                    <span className="border-b border-dotted border-stone-500 px-1.5 font-medium">
                      {printBankLocation}
                    </span>
                  </p>
                  <p>
                    1.2 สถานะกลุ่ม (เช่น สหกรณ์, วิสาหกิจชุมชน เป็นต้น):{' '}
                    <span className="border-b border-dotted border-stone-500 px-1.5 font-medium">
                      {draft.groupStatus || '-'}
                    </span>
                  </p>
                  <p>
                    1.3 จำนวนสมาชิก{' '}
                    <strong className="border-b border-dotted border-stone-500 px-2 font-mono tabular-nums">
                      {data.members.length}
                    </strong>{' '}
                    (ราย)
                  </p>
                  <p className="pt-1 font-medium text-stone-800">รายชื่อดังตารางนี้</p>
                </div>

                <div className="overflow-x-auto">
                  <table className="print-table-fit w-full min-w-[740px] border-collapse border border-stone-400">
                    <thead>
                      <tr className="bg-[#FCF9F2] text-stone-800">
                        <th rowSpan={2} className="border border-stone-400 px-2 py-1.5 text-center w-10">
                          ที่
                        </th>
                        <th rowSpan={2} className="border border-stone-400 px-2 py-1.5 text-center">
                          ชื่อ-สกุล
                        </th>
                        <th rowSpan={2} className="border border-stone-400 px-2 py-1.5 text-center w-36">
                          หมายเลขบัตร<br />ประจำตัวประชาชน
                        </th>
                        <th colSpan={5} className="border border-stone-400 px-2 py-1 text-center">
                          ที่อยู่
                        </th>
                        <th rowSpan={2} className="border border-stone-400 px-2 py-1.5 text-center w-28">
                          เบอร์<br />โทรศัพท์
                        </th>
                      </tr>
                      <tr className="bg-[#FCF9F2] text-[11px] text-stone-700">
                        <th className="border border-stone-400 px-1.5 py-1 text-center">เลขที่</th>
                        <th className="border border-stone-400 px-1.5 py-1 text-center">หมู่</th>
                        <th className="border border-stone-400 px-1.5 py-1 text-center">ตำบล</th>
                        <th className="border border-stone-400 px-1.5 py-1 text-center">อำเภอ</th>
                        <th className="border border-stone-400 px-1.5 py-1 text-center">จังหวัด</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.members.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="border border-stone-300 px-3 py-4 text-center text-stone-500">
                            ยังไม่มีรายชื่อสมาชิกในระบบ
                          </td>
                        </tr>
                      ) : (
                        data.members.map((m, idx) => {
                          const { houseNo, moo } = splitHouseNoAndMoo(m.village);
                          return (
                            <tr key={m.id}>
                              <td className="border border-stone-300 px-2 py-1.5 text-center font-mono">
                                {idx + 1}
                              </td>
                              <td className="border border-stone-300 px-2 py-1.5">{m.fullName}</td>
                              <td className="border border-stone-300 px-2 py-1.5 font-mono tabular-nums text-center">
                                {m.nationalId}
                              </td>
                              <td className="border border-stone-300 px-1.5 py-1.5 text-center">{houseNo}</td>
                              <td className="border border-stone-300 px-1.5 py-1.5 text-center">{moo}</td>
                              <td className="border border-stone-300 px-1.5 py-1.5">{m.subDistrict}</td>
                              <td className="border border-stone-300 px-1.5 py-1.5">{m.district}</td>
                              <td className="border border-stone-300 px-1.5 py-1.5">
                                {m.province || bp.province}
                              </td>
                              <td className="border border-stone-300 px-2 py-1.5 font-mono tabular-nums text-center">
                                {m.phone}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Section 2.1: Training 2 Days */}
              <section className="space-y-3 border-t border-[#E6DEC8] pt-5 print-break-inside-avoid">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-bold text-[#1B365D]">
                    2. การดำเนินงานรายกิจกรรม
                  </h3>
                  <p className="pl-4 text-xs font-medium text-stone-700">
                    ส่งเสริมการดำเนินงานธนาคารหม่อนไหม
                  </p>
                  <h4 className="pl-8 text-xs font-bold text-[#1B365D]">
                    2.1 ฝึกอบรมหลักสูตร การบริหารจัดการธนาคารหม่อนไหม (จำนวน 2 วัน)
                  </h4>
                </div>

                <div className="overflow-x-auto">
                  <table className="print-table-fit w-full border-collapse border border-stone-400 text-xs">
                    <thead>
                      <tr className="bg-[#FCF9F2] text-stone-800">
                        <th className="border border-stone-400 px-2.5 py-2 text-center w-36">ชื่อธนาคาร</th>
                        <th className="border border-stone-400 px-2.5 py-2 text-center w-28">วันเดือนปี<br />ที่ดำเนินการ</th>
                        <th className="border border-stone-400 px-2.5 py-2 text-center w-24">จำนวน<br />ผู้เข้าร่วม<br />(ราย)</th>
                        <th className="border border-stone-400 px-2.5 py-2 text-center">ประเด็นและข้อสรุปของการฝึกอบรม</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-stone-300 px-2.5 py-2 align-top">{printBankName}</td>
                        <td className="border border-stone-300 px-2.5 py-2 align-top text-center">
                          {draft.training.conductedDate || '-'}
                        </td>
                        <td className="border border-stone-300 px-2.5 py-2 align-top text-center font-mono tabular-nums">
                          {draft.training.participantsCount || '-'}
                        </td>
                        <td className="border border-stone-300 px-2.5 py-2 align-top space-y-1">
                          <p>1. รายละเอียดการฝึกอบรม: {draft.training.details || '-'}</p>
                          <p>
                            2. รายละเอียดการทบทวนหรือแก้ไข หลักเกณฑ์ วิธีการดำเนินงาน:{' '}
                            {draft.training.ruleRevisionNotes || '-'}
                          </p>
                          <p>3. วิทยากร: {draft.training.speakerName || '-'}</p>
                          <p>
                            4. งบประมาณที่ได้รับ/งบประมาณที่เบิกจ่าย:{' '}
                            <span className="font-mono tabular-nums">
                              {formatMoney(draft.training.budgetReceived)} /{' '}
                              {formatMoney(draft.training.budgetSpent)} บาท
                            </span>
                          </p>
                          <p>
                            5. ระดับความพึงพอใจของผู้เข้ารับการฝึกอบรม:{' '}
                            {draft.training.satisfactionLevel || '-'}
                          </p>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="no-print space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block space-y-1">
                    <span className="font-medium text-stone-600">วันเดือนปีที่ดำเนินการ</span>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={draft.training.conductedDate}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          training: { ...p.training, conductedDate: e.target.value },
                        }))
                      }
                      placeholder="เช่น 15-16 พ.ย. 2569"
                      className="min-h-[36px] w-full rounded-lg border border-[#D9CEB8] px-2.5 disabled:bg-stone-50"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-stone-600">จำนวนผู้เข้าร่วม (ราย)</span>
                    <input
                      type="number"
                      min={0}
                      disabled={!canEdit}
                      value={draft.training.participantsCount || ''}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          training: {
                            ...p.training,
                            participantsCount: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="min-h-[36px] w-full rounded-lg border border-[#D9CEB8] px-2.5 font-mono tabular-nums disabled:bg-stone-50"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-stone-600">งบประมาณที่ได้รับ (บาท)</span>
                    <input
                      type="number"
                      min={0}
                      disabled={!canEdit}
                      value={draft.training.budgetReceived || ''}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          training: {
                            ...p.training,
                            budgetReceived: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="min-h-[36px] w-full rounded-lg border border-[#D9CEB8] px-2.5 font-mono tabular-nums disabled:bg-stone-50"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-stone-600">งบประมาณที่เบิกจ่าย (บาท)</span>
                    <input
                      type="number"
                      min={0}
                      disabled={!canEdit}
                      value={draft.training.budgetSpent || ''}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          training: {
                            ...p.training,
                            budgetSpent: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="min-h-[36px] w-full rounded-lg border border-[#D9CEB8] px-2.5 font-mono tabular-nums disabled:bg-stone-50"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block space-y-1">
                    <span className="font-medium text-stone-600">วิทยากร</span>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={draft.training.speakerName}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          training: { ...p.training, speakerName: e.target.value },
                        }))
                      }
                      className="min-h-[36px] w-full rounded-lg border border-[#D9CEB8] px-2.5 disabled:bg-stone-50"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-stone-600">ระดับความพึงพอใจ</span>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={draft.training.satisfactionLevel}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          training: { ...p.training, satisfactionLevel: e.target.value },
                        }))
                      }
                      placeholder="เช่น มากที่สุด (ร้อยละ 94)"
                      className="min-h-[36px] w-full rounded-lg border border-[#D9CEB8] px-2.5 disabled:bg-stone-50"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-stone-600">รายละเอียดการฝึกอบรม</span>
                    <textarea
                      rows={3}
                      disabled={!canEdit}
                      value={draft.training.details}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          training: { ...p.training, details: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-[#D9CEB8] p-2.5 disabled:bg-stone-50"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-stone-600">
                      การทบทวน/แก้ไขหลักเกณฑ์และวิธีการดำเนินงาน
                    </span>
                    <textarea
                      rows={3}
                      disabled={!canEdit}
                      value={draft.training.ruleRevisionNotes}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          training: { ...p.training, ruleRevisionNotes: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-[#D9CEB8] p-2.5 disabled:bg-stone-50"
                    />
                  </label>
                </div>
                </div>
              </section>

              {/* Section 2.2: Governance & Bank Account */}
              <section className="space-y-3 border-t border-[#E6DEC8] pt-5 print-break-inside-avoid">
                <h3 className="text-sm font-bold text-[#1B365D]">
                  2.2 ผลการดำเนินงานด้านการบริหารจัดการธนาคารหม่อนไหม
                </h3>
                <div className="overflow-x-auto">
                  <table className="print-table-fit w-full border-collapse border border-stone-400 text-xs">
                    <thead>
                      <tr className="bg-[#FCF9F2] text-stone-800">
                        <th className="border border-stone-400 px-3 py-2 text-center w-64">รายการ</th>
                        <th className="border border-stone-400 px-3 py-2 text-center">
                          การบริหารจัดการ (ระบุรายละเอียด)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-stone-300 px-3 py-2 align-top font-medium">
                          1. การบริหารจัดการคณะกรรมการ
                        </td>
                        <td className="border border-stone-300 px-3 py-2 align-top space-y-1.5">
                          <p>
                            1. คณะกรรมการบริหารธนาคารหม่อนไหม:{' '}
                            {draft.governance.committeeList || '-'}
                          </p>
                          <p>
                            2. ระเบียบการบริหารโครงการธนาคาร:{' '}
                            {draft.governance.regulationsSummary || '-'}
                          </p>
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-stone-300 px-3 py-2 align-top font-medium">
                          2. การจัดการเงินกองทุน/บัญชีธนาคาร
                        </td>
                        <td className="border border-stone-300 px-3 py-2 align-top space-y-1.5">
                          <p>
                            1. สถานะเงินทุนหมุนเวียนในธนาคารเป็นเงินสด (บาท):{' '}
                            <strong className="font-mono tabular-nums text-[#166534]">
                              {formatMoney(cashLedger.endingBalance)}
                            </strong>
                          </p>
                          <p>
                            2. ชื่อบัญชีธนาคาร:{' '}
                            <strong>{draft.bankAccount.accountName || '-'}</strong>
                          </p>
                          <p>
                            3. หมายเลขบัญชี:{' '}
                            <strong className="font-mono">
                              {draft.bankAccount.accountNumber || '-'}
                            </strong>
                          </p>
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-stone-300 px-3 py-2 align-top font-medium">
                          3. การให้บริการ/ระบบการจัดการปัจจัยการผลิตด้านหม่อนไหม (การกระจายปัจจัยการผลิตด้านหม่อนไหม/แลกเปลี่ยน/จำหน่าย/ให้ยืม/ส่งคืน/กำหนดรูปแบบการชำระพร้อมอัตรา)
                        </td>
                        <td className="border border-stone-300 px-3 py-2 align-top">
                          <p>
                            1. ผลการยืม-คืน ปัจจัยการผลิต (ถ้ามี):{' '}
                            {draft.governance.lendingPolicySummary || '-'}
                          </p>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="no-print grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block space-y-1">
                    <span className="font-medium text-stone-600">คณะกรรมการบริหารธนาคารหม่อนไหม</span>
                    <textarea
                      rows={3}
                      disabled={!canEdit}
                      value={draft.governance.committeeList}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          governance: { ...p.governance, committeeList: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-[#D9CEB8] p-2.5 disabled:bg-stone-50"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-stone-600">ระเบียบการบริหารโครงการธนาคาร</span>
                    <textarea
                      rows={3}
                      disabled={!canEdit}
                      value={draft.governance.regulationsSummary}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          governance: { ...p.governance, regulationsSummary: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-[#D9CEB8] p-2.5 disabled:bg-stone-50"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-stone-600">
                      ผลการยืม-คืน ปัจจัยการผลิต (ถ้ามี)
                    </span>
                    <textarea
                      rows={3}
                      disabled={!canEdit}
                      value={draft.governance.lendingPolicySummary}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          governance: { ...p.governance, lendingPolicySummary: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-[#D9CEB8] p-2.5 disabled:bg-stone-50"
                    />
                  </label>
                </div>
              </section>

              {/* Section 2.3: Subsidy Procurement */}
              <section className="space-y-3 border-t border-[#E6DEC8] pt-5 print-break-inside-avoid">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#1B365D]">
                    2.3 การสนับสนุนปัจจัยการผลิตเพื่อหมุนเวียนวัตถุดิบในการผลิตหม่อนไหม (งบอุดหนุน)
                  </h3>
                  <div className="no-print flex items-center gap-3">
                    <label className="flex items-center gap-2">
                      <span className="text-stone-600">งบประมาณที่ได้รับ (บาท)</span>
                      <input
                        type="number"
                        min={0}
                        disabled={!canEdit}
                        value={draft.subsidyBudgetBaht || ''}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            subsidyBudgetBaht: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-32 min-h-[34px] rounded-lg border border-[#D9CEB8] px-2.5 text-right font-mono tabular-nums disabled:bg-stone-50"
                      />
                    </label>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={addSubsidyItem}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D9CEB8] bg-white px-3 py-1 font-medium text-[#1B365D] hover:bg-[#FCF9F2] whitespace-nowrap"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        เพิ่มรายการจัดซื้อ
                      </button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="print-table-fit w-full border-collapse border border-stone-400 text-xs">
                    <thead>
                      <tr className="bg-[#FCF9F2] text-stone-800">
                        <th className="border border-stone-400 px-3 py-2 text-center w-44">
                          งบประมาณที่ได้รับ (บาท)
                        </th>
                        <th className="border border-stone-400 px-3 py-2 text-center">
                          รายละเอียดปัจจัยการผลิตที่จัดซื้อ
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-stone-300 px-3 py-2 text-right font-mono tabular-nums align-top">
                          {draft.subsidyBudgetBaht > 0
                            ? formatMoney(draft.subsidyBudgetBaht)
                            : '-'}
                        </td>
                        <td className="border border-stone-300 px-3 py-2 align-top space-y-1">
                          {draft.subsidyItems.length === 0 ? (
                            <p className="text-stone-400">-</p>
                          ) : (
                            draft.subsidyItems.map((it, idx) => (
                              <p key={it.id}>
                                {idx + 1}. {it.itemName || '-'} · จำนวน{' '}
                                <span className="font-mono tabular-nums">{it.quantity}</span>{' '}
                                {it.unit} · ราคาต่อหน่วย{' '}
                                <span className="font-mono tabular-nums">
                                  {formatMoney(it.unitPrice)}
                                </span>{' '}
                                บาท (รวม{' '}
                                <span className="font-mono tabular-nums">
                                  {formatMoney((it.quantity || 0) * (it.unitPrice || 0))}
                                </span>{' '}
                                บาท)
                              </p>
                            ))
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="mt-1.5 text-xs text-stone-700">
                    <strong className="font-semibold">หมายเหตุ :</strong> ระบุประเภทปัจจัยการผลิต ปริมาณที่จัดซื้อ และราคาต่อหน่วย
                  </p>
                </div>

                {draft.subsidyItems.length > 0 && canEdit && (
                  <div className="no-print overflow-x-auto">
                    <table className="w-full min-w-[640px] border-collapse border border-stone-300">
                      <thead>
                        <tr className="bg-[#FCF9F2] text-stone-700">
                          <th className="border border-stone-300 px-2 py-1.5 w-12">ที่</th>
                          <th className="border border-stone-300 px-2 py-1.5 text-left">
                            ประเภท/รายการปัจจัยการผลิตที่จัดซื้อ
                          </th>
                          <th className="border border-stone-300 px-2 py-1.5 text-right w-24">ปริมาณ</th>
                          <th className="border border-stone-300 px-2 py-1.5 w-20">หน่วย</th>
                          <th className="border border-stone-300 px-2 py-1.5 text-right w-28">
                            ราคา/หน่วย
                          </th>
                          <th className="border border-stone-300 px-2 py-1.5 text-right w-28">รวม (บาท)</th>
                          {canEdit && <th className="no-print border border-stone-300 px-2 py-1.5 w-10" />}
                        </tr>
                      </thead>
                      <tbody>
                        {draft.subsidyItems.map((it, idx) => (
                          <tr key={it.id}>
                            <td className="border border-stone-200 px-2 py-1.5 text-center font-mono">
                              {idx + 1}
                            </td>
                            <td className="border border-stone-200 px-1.5 py-1">
                              {canEdit ? (
                                <input
                                  type="text"
                                  value={it.itemName}
                                  onChange={(e) =>
                                    updateSubsidyItem(it.id, { itemName: e.target.value })
                                  }
                                  placeholder="ระบุรายการ"
                                  className="w-full min-h-[30px] rounded border border-[#D9CEB8] px-2"
                                />
                              ) : (
                                it.itemName
                              )}
                            </td>
                            <td className="border border-stone-200 px-1.5 py-1">
                              {canEdit ? (
                                <input
                                  type="number"
                                  min={0}
                                  step="0.5"
                                  value={it.quantity || ''}
                                  onChange={(e) =>
                                    updateSubsidyItem(it.id, { quantity: Number(e.target.value) || 0 })
                                  }
                                  className="w-full min-h-[30px] rounded border border-[#D9CEB8] px-2 text-right font-mono tabular-nums"
                                />
                              ) : (
                                it.quantity
                              )}
                            </td>
                            <td className="border border-stone-200 px-1.5 py-1">
                              {canEdit ? (
                                <input
                                  type="text"
                                  value={it.unit}
                                  onChange={(e) => updateSubsidyItem(it.id, { unit: e.target.value })}
                                  className="w-full min-h-[30px] rounded border border-[#D9CEB8] px-1.5"
                                />
                              ) : (
                                it.unit
                              )}
                            </td>
                            <td className="border border-stone-200 px-1.5 py-1">
                              {canEdit ? (
                                <input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  value={it.unitPrice || ''}
                                  onChange={(e) =>
                                    updateSubsidyItem(it.id, {
                                      unitPrice: Number(e.target.value) || 0,
                                    })
                                  }
                                  className="w-full min-h-[30px] rounded border border-[#D9CEB8] px-2 text-right font-mono tabular-nums"
                                />
                              ) : (
                                formatMoney(it.unitPrice)
                              )}
                            </td>
                            <td className="border border-stone-200 px-2 py-1.5 text-right font-mono tabular-nums">
                              {formatMoney((it.quantity || 0) * (it.unitPrice || 0))}
                            </td>
                            {canEdit && (
                              <td className="no-print border border-stone-200 px-1 text-center">
                                <button
                                  type="button"
                                  onClick={() => removeSubsidyItem(it.id)}
                                  className="rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-700"
                                  aria-label="ลบรายการ"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-[#FCF9F2] font-semibold">
                          <td colSpan={5} className="border border-stone-300 px-2 py-2 text-right">
                            รวมมูลค่าจัดซื้อทั้งหมด
                          </td>
                          <td className="border border-stone-300 px-2 py-2 text-right font-mono tabular-nums text-[#1B365D]">
                            {formatMoney(totalSubsidySpent)}
                          </td>
                          {canEdit && <td className="no-print border border-stone-300" />}
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </section>

              {/* Section 3: Project Management Summary */}
              <section className="space-y-3 border-t border-[#E6DEC8] pt-5">
                <h3 className="text-sm font-bold text-[#1B365D]">3. การบริหารโครงการ</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(
                    [
                      ['successFactors', '3.1 ปัจจัยสู่ความสำเร็จในการดำเนินงานโครงการ'],
                      ['obstacles', '3.2 ปัญหาอุปสรรคในการดำเนินงานโครงการ'],
                      ['solutions', '3.3 แนวทางการแก้ไขปัญหาอุปสรรค'],
                      ['recommendations', '3.4 ข้อเสนอแนะการดำเนินงานโครงการ'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="block space-y-1">
                      <span className="font-medium text-stone-600 print:font-semibold">{label}</span>
                      <textarea
                        rows={3}
                        disabled={!canEdit}
                        value={draft.projectSummary[key]}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            projectSummary: { ...p.projectSummary, [key]: e.target.value },
                          }))
                        }
                        className="no-print w-full rounded-lg border border-[#D9CEB8] p-2.5 disabled:bg-stone-50"
                      />
                      <p className="hidden print:block print-only-block whitespace-pre-wrap pl-4 leading-relaxed text-black">
                        {draft.projectSummary[key]?.trim() || '-'}
                      </p>
                    </label>
                  ))}
                </div>
              </section>

              {/* Section 4: Activity Photos (≥ 6 photos) */}
              <section className="space-y-3 border-t border-[#E6DEC8] pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#1B365D]">
                      4. ภาพกิจกรรมประกอบการฝึกอบรม และการมอบวัสดุอุปกรณ์ (ไม่น้อยกว่า 6 ภาพ)
                    </h3>
                    <p className="text-xs text-stone-500">
                      อัปโหลดแล้ว {draft.activityPhotos.length} ภาพ{' '}
                      {hasSixPhotos ? '· ครบตามเกณฑ์รายงานแล้ว' : `· ควรเพิ่มอีกอย่างน้อย ${6 - draft.activityPhotos.length} ภาพ`}
                    </p>
                  </div>
                  {canEdit && (
                    <label className="no-print inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#1B365D] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#142947]">
                      <ImagePlus className="h-3.5 w-3.5 text-[#F4D58D]" />
                      <span>{isUploadingPhoto ? 'กำลังย่อและอัปโหลด...' : 'เพิ่มภาพกิจกรรม'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={isUploadingPhoto}
                        onChange={handleUploadActivityPhoto}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                {draft.activityPhotos.length === 0 ? (
                  <>
                    <p className="no-print rounded-xl border border-dashed border-[#D9CEB8] bg-[#FCF9F2]/50 py-8 text-center text-stone-500">
                      ยังไม่มีภาพกิจกรรมในรายงานประจำปี
                    </p>
                    <p className="hidden print:block print-only-block pl-4 text-black">-</p>
                  </>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2 print:gap-3">
                    {draft.activityPhotos.map((photo, idx) => {
                      const safeSrc = sanitizeMemberPhotoUrl(photo.imageUrl);
                      return (
                        <div
                          key={photo.id}
                          className="overflow-hidden rounded-xl border border-[#E6DEC8] bg-white print:rounded-none print:border-0 print-break-inside-avoid"
                        >
                          <div className="relative aspect-[4/3] bg-stone-100 print:bg-white">
                            {safeSrc && (
                              <img
                                src={safeSrc}
                                alt={photo.title || `ภาพกิจกรรมที่ ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            )}
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => removeActivityPhoto(photo.id)}
                                className="no-print absolute right-2 top-2 rounded-lg bg-white/90 p-1.5 text-red-700 hover:bg-red-50"
                                aria-label="ลบภาพ"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="p-2.5 space-y-1 print:px-0 print:py-1.5">
                            {canEdit ? (
                              <input
                                type="text"
                                value={photo.caption}
                                onChange={(e) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    activityPhotos: prev.activityPhotos.map((p) =>
                                      p.id === photo.id ? { ...p, caption: e.target.value } : p
                                    ),
                                  }))
                                }
                                placeholder={`คำบรรยายภาพที่ ${idx + 1}`}
                                className="no-print w-full min-h-[30px] rounded border border-[#D9CEB8] px-2 text-xs"
                              />
                            ) : null}
                            <p className={`${canEdit ? 'hidden print:block print-only-block' : 'block'} text-xs text-stone-700 text-center`}>
                              ภาพที่ {idx + 1}: {photo.caption || photo.title || 'ภาพกิจกรรม'}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <div className="border-t border-stone-300 pt-4 text-xs text-stone-700 leading-relaxed space-y-0.5 print-break-inside-avoid">
                <p>
                  <strong className="font-semibold">หมายเหตุ :</strong> ขอให้ สมข. รวบรวมรายงานสรุปผลการดำเนินงานประจำปี ทุกโครงการ
                </p>
                <p className="pl-14">
                  ส่งให้กลุ่มพัฒนาระบบการถ่ายทอดเทคโนโลยีการผลิตหม่อนไหมและผลิตภัณฑ์ (สพท.)
                </p>
                <p className="pl-14">
                  ทาง E-mail : {draft.submissionEmail || 'silkgroup@qsds.go.th'}
                </p>
                <p className="pl-14 underline">
                  รายงานผลการฝึกอบรมเสร็จสิ้น ภายใน 30 วัน
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

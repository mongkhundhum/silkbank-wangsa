import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
} from 'lucide-react';
import {
  SericultureDossier,
  SilkBankData,
  UserRole,
} from '../types/silkBank';
import {
  DEFAULT_BANK_EMBLEM_SRC,
  formatBankFullAddress,
  resolveBankProfile,
} from '../data/wangHinSaSeed';
import {
  computeExecutiveMetrics,
  computeProductInventory,
  formatBaht,
  formatKg,
  formatThaiDate,
} from '../utils/analytics';
import { exportSericultureExcelReport } from '../utils/exportReports';
import { sanitizeMemberPhotoUrl } from '../utils/imageHelper';
import { ReportPrintModal } from './ReportPrintModal';
import { SericultureDossierView } from './SericultureDossierView';

interface ExportReportsViewProps {
  data: SilkBankData;
  userRole: UserRole;
  dossier: SericultureDossier;
  onSaveDossier: (
    next: SericultureDossier
  ) => Promise<{ ok: boolean; error?: string }>;
  onNotify: (type: 'success' | 'warning' | 'error', message: string) => void;
}

type ReportsWorkspaceTab = 'OVERVIEW' | 'LEDGER' | 'ANNUAL_REPORT';

export const ExportReportsView: React.FC<ExportReportsViewProps> = ({
  data,
  userRole,
  dossier,
  onSaveDossier,
  onNotify,
}) => {
  const [emblemError, setEmblemError] = useState(false);
  const [isReportPrintOpen, setIsReportPrintOpen] = useState(false);
  const [workspaceTab, setWorkspaceTab] =
    useState<ReportsWorkspaceTab>('OVERVIEW');
  const [fiscalYearBe, setFiscalYearBe] = useState<number>(
    dossier.fiscalYearBe || 2570
  );

  useEffect(() => {
    if (dossier.fiscalYearBe && dossier.fiscalYearBe >= 2565) {
      setFiscalYearBe(dossier.fiscalYearBe);
    }
  }, [dossier.fiscalYearBe]);

  const metrics = useMemo(() => computeExecutiveMetrics(data), [data]);
  const inventory = useMemo(() => computeProductInventory(data), [data]);
  const todayStr = new Date().toISOString().slice(0, 10);
  const bp = useMemo(() => resolveBankProfile(data.bankProfile), [data.bankProfile]);
  const fullAddress = useMemo(() => formatBankFullAddress(bp), [bp]);
  const emblemSrc = sanitizeMemberPhotoUrl(bp.logoUrl) || DEFAULT_BANK_EMBLEM_SRC;

  return (
    <div className="space-y-5">
      {/* Top Segmented Workspace Mode Switcher */}
      <div className="no-print overflow-x-auto pb-1">
        <div
          className="inline-flex min-w-max items-center gap-1 rounded-2xl border border-[#E6DEC8] bg-[#F4EFE4] p-1"
          role="tablist"
          aria-label="หมวดหมู่รายงานและเอกสารกรมหม่อนไหม"
        >
          <button
            type="button"
            role="tab"
            aria-selected={workspaceTab === 'OVERVIEW'}
            onClick={() => setWorkspaceTab('OVERVIEW')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              workspaceTab === 'OVERVIEW'
                ? 'bg-[#1B365D] text-white shadow-xs'
                : 'text-stone-700 hover:bg-white/70 hover:text-[#1B365D]'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>สรุปภาพรวม & ส่งออก</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceTab === 'LEDGER'}
            onClick={() => setWorkspaceTab('LEDGER')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              workspaceTab === 'LEDGER'
                ? 'bg-[#1B365D] text-white shadow-xs'
                : 'text-stone-700 hover:bg-white/70 hover:text-[#1B365D]'
            }`}
          >
            <BookOpenCheck className="h-3.5 w-3.5" />
            <span>สมุดบัญชี & งบการเงิน (7 แบบฟอร์ม)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceTab === 'ANNUAL_REPORT'}
            onClick={() => setWorkspaceTab('ANNUAL_REPORT')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              workspaceTab === 'ANNUAL_REPORT'
                ? 'bg-[#1B365D] text-white shadow-xs'
                : 'text-stone-700 hover:bg-white/70 hover:text-[#1B365D]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>แบบรายงานประจำปี (กรมหม่อนไหม)</span>
          </button>
        </div>
      </div>

      {workspaceTab === 'OVERVIEW' ? (
        <div className="space-y-6">
          {/* Header & Export Actions (Admin & Sericulture Officer Only) */}
          <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-bold text-stone-900">
                รายงานสรุปผลและการส่งออกข้อมูล (Excel / PDF)
              </h2>
              <p className="text-xs text-stone-500">
                สำหรับกรรมการกลุ่มและเจ้าหน้าที่กรมหม่อนไหม เพื่อส่งออกไฟล์ Excel 4 ชีต หรือพิมพ์รายงานมาตรฐาน A4
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportSericultureExcelReport(data)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#142947] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
              >
                <Download className="h-4 w-4 text-[#F4D58D]" />
                Export Excel (.xlsx) กรมหม่อนไหม
              </button>
              <button
                type="button"
                onClick={() => setIsReportPrintOpen(true)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D9CEB8] bg-white px-4 py-2 text-xs font-medium text-[#88294B] hover:bg-[#F5EFE2] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
              >
                <Printer className="h-4 w-4 text-[#88294B]" />
                พิมพ์รายงาน A4 (PDF)
              </button>
            </div>
          </div>

          {/* Quick Export Summary Cards */}
          <section className="no-print grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="silk-card rounded-2xl border border-[#E6DEC8] bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1B365D]">
                <FileSpreadsheet className="h-4 w-4 text-[#B87A14]" />
                <span>ชุดข้อมูลในไฟล์ Excel (.xlsx)</span>
              </div>
              <p className="mt-1.5 text-xs text-stone-600 leading-relaxed">
                ประกอบด้วย 4 ชีต: สรุปภาพรวมกรมหม่อนไหม, ยอดคงเหลือตามเกรด, ตรวจสอบย้อนกลับ GI และธุรกรรมรายวัน
              </p>
            </div>
            <div className="silk-card rounded-2xl border border-[#E6DEC8] bg-white p-4">
              <p className="text-xs font-semibold text-[#1B365D]">
                ข้อมูลสมาชิกและล็อตปัจจุบัน
              </p>
              <p className="mt-1.5 font-mono text-sm font-bold text-stone-900 tabular-nums">
                สมาชิก {data.members.length} ราย · ล็อต {data.lots.length} ล็อต · ธุรกรรม {data.transactions.filter((t) => !t.isVoided).length} รายการ
              </p>
            </div>
            <div className="silk-card rounded-2xl border border-[#E6DEC8] bg-white p-4">
              <p className="text-xs font-semibold text-[#1B365D]">
                มูลค่าเศรษฐกิจหมุนเวียนรวม
              </p>
              <p className="mt-1.5 font-mono text-sm font-bold text-[#166534] tabular-nums">
                {formatBaht(metrics.totalEconomicCirculation)} บาท (ประหยัดต้นทุน {formatBaht(metrics.weaverCostSavings)} บ.)
              </p>
            </div>
          </section>

          {/* Official Printable A4 Summary Report Preview */}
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
                      className="h-16 w-16 rounded-xl border border-[#E6DEC8] object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-[#E6DEC8] bg-[#FCF9F2] text-xs font-bold text-[#1B365D]">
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
                      {formatThaiDate(todayStr)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4 text-xs">
                <div className="rounded-xl border border-[#E6DEC8] bg-[#FCF9F2]/60 p-3">
                  <p className="text-stone-500">สต็อกคงเหลือรวม</p>
                  <p className="mt-1 font-mono text-base font-bold text-stone-900 tabular-nums">
                    {formatKg(metrics.totalInventoryKg)} กก.
                  </p>
                </div>
                <div className="rounded-xl border border-[#E6DEC8] bg-[#FCF9F2]/60 p-3">
                  <p className="text-stone-500">มูลค่าหมุนเวียนรวม</p>
                  <p className="mt-1 font-mono text-base font-bold text-stone-900 tabular-nums">
                    {formatBaht(metrics.totalEconomicCirculation)} บ.
                  </p>
                </div>
                <div className="rounded-xl border border-[#E6DEC8] bg-[#FCF9F2]/60 p-3">
                  <p className="text-stone-500">ประหยัดต้นทุนผู้ทอ</p>
                  <p className="mt-1 font-mono text-base font-bold text-stone-900 tabular-nums">
                    {formatBaht(metrics.weaverCostSavings)} บ.
                  </p>
                </div>
                <div className="rounded-xl border border-[#E6DEC8] bg-[#FCF9F2]/60 p-3">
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
            selectedLot={data.lots[0]}
            onClose={() => setIsReportPrintOpen(false)}
          />
        </div>
      ) : (
        <SericultureDossierView
          mode={workspaceTab}
          data={data}
          userRole={userRole}
          dossier={dossier}
          fiscalYearBe={fiscalYearBe}
          onFiscalYearChange={setFiscalYearBe}
          onSaveDossier={onSaveDossier}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};

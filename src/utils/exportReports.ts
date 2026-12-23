import * as XLSX from 'xlsx';
import { BankProfile, SericultureDossier, SilkBankData } from '../types/silkBank';
import {
  formatBankFullAddress,
  formatMemberFullAddress,
  resolveBankProfile,
} from '../data/wangHinSaSeed';
import {
  computeExecutiveMetrics,
  computeProductInventory,
  daysBetween,
  formatThaiDate,
} from './analytics';
import {
  buildBalanceSheet,
  buildBankLedger,
  buildCashLedger,
  buildIncomeStatement,
  buildInputControlLedgers,
  buildLoanLedgerRows,
  getEffectivePeriodRange,
} from './sericultureAccounting';

function sanitizeExcelCell(val: unknown): string | number | boolean {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'boolean') return val;
  const s = String(val);
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

function sanitizeExcelRows(rows: unknown[][]): (string | number | boolean)[][] {
  return rows.map((row) => row.map(sanitizeExcelCell));
}

export function exportSericultureExcelReport(data: SilkBankData) {
  const wb = XLSX.utils.book_new();
  const metrics = computeExecutiveMetrics(data);
  const inventory = computeProductInventory(data);
  const todayStr = new Date().toISOString().slice(0, 10);
  const bp = resolveBankProfile(data.bankProfile);
  const fullAddress = formatBankFullAddress(bp);

  // Sheet 1: สรุปผลผู้บริหารและกรมหม่อนไหม
  const summaryRows = [
    [`รายงานผลการดำเนินงาน ${bp.bankName} (สำหรับเจ้าหน้าที่กรมหม่อนไหม / ศูนย์หม่อนไหมเฉลิมพระเกียรติฯ)`],
    ['วันที่ออกรายงาน', formatThaiDate(todayStr)],
    ['ชื่อธนาคารไหม', bp.bankName],
    ['กลุ่มวิสาหกิจชุมชน', bp.organizationName],
    ['วันก่อตั้งธนาคาร', formatThaiDate(bp.establishedDate), 'เลขทะเบียน', bp.registrationNo || '-'],
    ['ที่ตั้งที่ทำการ', fullAddress, 'เบอร์โทรติดต่อ', bp.phone || '-'],
    [],
    ['ตัวชี้วัดสำคัญ', 'ผลลัพธ์', 'หน่วย'],
    ['สต็อกเส้นไหมคงเหลือรวม', Number(metrics.totalInventoryKg.toFixed(2)), 'กิโลกรัม'],
    ['มูลค่าเส้นไหมคงเหลือในคลัง', Math.round(metrics.totalInventoryValue), 'บาท'],
    ['ปริมาณรับเข้าสะสม', Number(metrics.totalInboundKg.toFixed(2)), 'กิโลกรัม'],
    ['ปริมาณจ่ายออกสะสม', Number(metrics.totalOutboundKg.toFixed(2)), 'กิโลกรัม'],
    ['อัตราการหมุนเวียนสต็อก (Turnover Ratio)', Number(metrics.turnoverRatio.toFixed(2)), 'เท่า'],
    ['มูลค่าเงินหมุนเวียนทางเศรษฐกิจรวม', Math.round(metrics.totalEconomicCirculation), 'บาท'],
    ['รายได้เฉลี่ยเกษตรกรผู้เลี้ยงไหม', Math.round(metrics.avgFarmerIncome), 'บาท/ราย'],
    ['ต้นทุนที่กลุ่มผู้ทอผ้าประหยัดได้', Math.round(metrics.weaverCostSavings), 'บาท'],
    ['ยอดให้ยืมวัตถุดิบรวม', Math.round(metrics.totalLoanValue), 'บาท'],
    ['อัตราการชำระคืนสะสม', Number(metrics.repaymentRatePercent.toFixed(1)), '%'],
    ['สัดส่วนยอดค้างชำระเกินกำหนด (NPL วัตถุดิบ)', Number(metrics.nplRatioPercent.toFixed(1)), '%'],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(sanitizeExcelRows(summaryRows));
  XLSX.utils.book_append_sheet(wb, wsSummary, 'สรุปภาพรวมกรมหม่อนไหม');

  // Sheet 2: สต็อกคงเหลือแยกตามประเภทและเกรด
  const invRows = [
    [
      'รหัสสินค้า',
      'ชื่อรายการเส้นไหม',
      'ประเภทไหม',
      'ชนิดเส้น',
      'เกรดคุณภาพ',
      'สถานะเส้นไหม',
      'คงเหลือ (กก.)',
      'เกณฑ์ขั้นต่ำ (กก.)',
      'เพดานคลัง (กก.)',
      'สถานะคลัง',
      'มูลค่าประเมิน (บาท)',
    ],
    ...inventory.map(({ product, totalKg, totalValue, stockStatus }) => [
      product.skuCode,
      product.name,
      product.silkCategory,
      product.threadType,
      product.qualityGrade,
      product.processStatus,
      Number(totalKg.toFixed(2)),
      product.minStockKg,
      product.maxStockKg,
      stockStatus === 'LOW' ? 'ต่ำกว่าเกณฑ์' : stockStatus === 'OVER' ? 'ล้นคลัง' : 'ปกติ',
      Math.round(totalValue),
    ]),
  ];
  const wsInv = XLSX.utils.aoa_to_sheet(sanitizeExcelRows(invRows));
  XLSX.utils.book_append_sheet(wb, wsInv, 'ยอดคงเหลือตามเกรด');

  // Sheet 3: ตรวจสอบย้อนกลับ (Traceability)
  const traceRows = [
    [
      'รหัสล็อต (Lot No.)',
      'ชื่อเส้นไหม',
      'เกรดคุณภาพ',
      'เกษตรกรผู้ผลิต',
      'รหัสสมาชิก',
      'หมู่บ้าน / ที่อยู่แหล่งผลิต',
      'เดือนที่ผลิต',
      'วันที่รับเข้า',
      'อายุจัดเก็บ (วัน)',
      'จุดจัดเก็บ',
      'รับรอง GI',
      'น้ำหนักตั้งต้น (กก.)',
      'คงเหลือ (กก.)',
      'ผู้รับซื้อ/ผู้ทอปลายทาง',
    ],
    ...data.lots.map((lot) => {
      const prod = data.products.find((p) => p.id === lot.productId);
      const producer = data.members.find((m) => m.id === lot.producerMemberId);
      const outboundMembers = data.transactions
        .filter((t) => !t.isVoided && t.lotId === lot.id && t.type === 'OUTBOUND')
        .map((t) => {
          const m = data.members.find((mem) => mem.id === t.memberId);
          return `${m?.fullName || t.memberId} (${t.weightKg} กก.)`;
        })
        .join(', ');

      return [
        lot.lotNo,
        prod?.name || lot.productId,
        prod?.qualityGrade || '-',
        producer?.fullName || '-',
        producer?.memberCode || '-',
        formatMemberFullAddress(producer) || '-',
        lot.productionPeriod,
        lot.receivedDate,
        daysBetween(lot.receivedDate),
        lot.storageLocation,
        lot.giCertified ? 'รับรอง GI / ตรานกยูง' : 'มาตรฐานกลุ่ม',
        lot.initialWeightKg,
        lot.remainingWeightKg,
        outboundMembers || 'ยังอยู่ในคลัง',
      ];
    }),
  ];
  const wsTrace = XLSX.utils.aoa_to_sheet(sanitizeExcelRows(traceRows));
  XLSX.utils.book_append_sheet(wb, wsTrace, 'Traceability_ย้อนกลับ');

  // Sheet 4: รายการธุรกรรมทั้งหมด
  const txRows = [
    [
      'เลขที่ใบเสร็จ',
      'วันที่',
      'ประเภท',
      'รูปแบบรายการ',
      'สมาชิก/กลุ่มทอผ้า',
      'รหัสล็อต',
      'รายการเส้นไหม',
      'น้ำหนัก (กก.)',
      'ราคา/กก. (บาท)',
      'มูลค่ารวม (บาท)',
      'กำหนดวันคืน',
      'สถานะชำระคืน',
      'ชำระแล้ว (บาท)',
    ],
    ...data.transactions.map((t) => {
      const m = data.members.find((mem) => mem.id === t.memberId);
      const p = data.products.find((prod) => prod.id === t.productId);
      return [
        t.receiptNo,
        t.date,
        t.type === 'INBOUND' ? 'รับเข้า/ฝาก' : 'จ่ายออก/ยืม',
        t.subType,
        m?.fullName || t.memberId,
        t.lotNo,
        p?.name || t.productId,
        t.weightKg,
        t.unitPricePerKg,
        t.totalValue,
        t.dueDate || '-',
        t.isVoided
          ? `ยกเลิกรายการแล้ว${t.voidReason ? ` (${t.voidReason})` : ''}`
          : t.repaymentStatus,
        t.repaidAmount,
      ];
    }),
  ];
  const wsTx = XLSX.utils.aoa_to_sheet(sanitizeExcelRows(txRows));
  XLSX.utils.book_append_sheet(wb, wsTx, 'ธุรกรรมรายวัน');

  const safeFileBase = bp.bankName.replace(/[^\u0E00-\u0E7Fa-zA-Z0-9_-]+/g, '_');
  XLSX.writeFile(wb, `รายงาน_${safeFileBase}_${todayStr}.xlsx`);
}

export interface PassbookLedgerExportRow {
  id?: string;
  date: string;
  receiptNo: string;
  desc: string;
  productName: string;
  inKg: number;
  outKg: number;
  amountBaht: number;
  runningDepositKg: number;
  statusNote: string;
}

export function exportMemberPassbookExcel(
  member: {
    memberCode: string;
    fullName: string;
    role: string;
    village: string;
    subDistrict: string;
    district: string;
    province?: string;
    postalCode?: string;
    phone: string;
  },
  summary: {
    depositedKg: number;
    depositedValue: number;
    totalSalesIncome: number;
    outstandingLoanBaht: number;
    ledger: PassbookLedgerExportRow[];
  },
  bankProfile?: BankProfile
) {
  const wb = XLSX.utils.book_new();
  const todayStr = new Date().toISOString().slice(0, 10);
  const bp = resolveBankProfile(bankProfile);
  const fullAddress = formatBankFullAddress(bp);

  const rows = [
    [`สมุดบัญชี${bp.bankName} (รายบุคคล)`],
    ['หน่วยงาน/กลุ่ม', bp.organizationName, 'วันก่อตั้ง', formatThaiDate(bp.establishedDate)],
    ['ที่ตั้งธนาคาร', fullAddress, 'เบอร์โทรธนาคาร', bp.phone || '-'],
    ['วันที่ออกเอกสาร', formatThaiDate(todayStr)],
    ['รหัสสมาชิก', member.memberCode, 'ชื่อ-นามสกุล', member.fullName],
    ['บทบาท', member.role, 'ที่อยู่', formatMemberFullAddress(member) || '-'],
    ['เบอร์ติดต่อ', member.phone],
    [],
    ['สรุปยอดบัญชี', 'จำนวน', 'หน่วย'],
    ['ยอดฝากเส้นไหมคงเหลือ', Number(summary.depositedKg.toFixed(2)), 'กิโลกรัม'],
    ['มูลค่าเส้นไหมที่ฝากไว้', Math.round(summary.depositedValue), 'บาท'],
    ['ยอดยืมค้างชำระ', Math.round(summary.outstandingLoanBaht), 'บาท'],
    ['รายได้ขายไหมสะสม', Math.round(summary.totalSalesIncome), 'บาท'],
    [],
    [
      'วันที่',
      'เลขที่ใบเสร็จ',
      'ประเภทรายการ',
      'รายการเส้นไหม',
      'รับเข้า/ฝาก (กก.)',
      'เบิก/ยืม (กก.)',
      'มูลค่า (บาท)',
      'สถานะคืน',
    ],
    ...summary.ledger.map((r) => [
      r.date,
      r.receiptNo,
      r.desc,
      r.productName,
      r.inKg > 0 ? Number(r.inKg.toFixed(2)) : 0,
      r.outKg > 0 ? Number(r.outKg.toFixed(2)) : 0,
      Math.round(r.amountBaht),
      r.statusNote,
    ]),
  ];

  const ws = XLSX.utils.aoa_to_sheet(sanitizeExcelRows(rows));
  XLSX.utils.book_append_sheet(wb, ws, 'สมุดบัญชีสมาชิก');
  XLSX.writeFile(wb, `สมุดบัญชี_${member.memberCode}_${todayStr}.xlsx`);
}

function splitMemberAddress(raw: string): { houseNo: string; moo: string } {
  const s = (raw || '').trim();
  if (!s) return { houseNo: '-', moo: '-' };
  const match = s.match(/^(.*?)\s*(?:หมู่ที่|หมู่|ม\.)\s*(\d+.*)$/);
  if (match) {
    return { houseNo: match[1].trim() || '-', moo: match[2].trim() || '-' };
  }
  return { houseNo: s, moo: '-' };
}

export function exportOfficialDossierExcel(
  data: SilkBankData,
  dossier: SericultureDossier,
  fiscalYearBe: number
) {
  const wb = XLSX.utils.book_new();
  const bp = resolveBankProfile(data.bankProfile);
  const fullAddress = formatBankFullAddress(bp);
  const effectiveBankName = (dossier.bankDisplayName || '').trim() || bp.bankName;
  const effectiveBankLocation = (dossier.bankLocation || '').trim() || fullAddress;
  const effectiveChairperson =
    (dossier.chairpersonName || '').trim() || bp.chairpersonName || '-';
  const fy = getEffectivePeriodRange(dossier, fiscalYearBe);
  const todayStr = new Date().toISOString().slice(0, 10);

  // Sheet 1: ทะเบียนคุมเงินสด (p. 181 — แนวตั้ง)
  const cash = buildCashLedger(data, dossier, fiscalYearBe);
  const cashRows = [
    ['ทะเบียนคุมเงินสด'],
    [`ธนาคารหม่อนไหม ${effectiveBankName}`],
    ['', '', '', '', '(บาท)'],
    ['วันที่', 'รายการ', 'รับ', 'จ่าย', 'คงเหลือ'],
    ...cash.rows.map((r) => [
      r.date,
      r.description,
      Number(r.received.toFixed(2)),
      Number(r.paid.toFixed(2)),
      Number(r.balance.toFixed(2)),
    ]),
    ['รวม', '', Number(cash.totalReceived.toFixed(2)), Number(cash.totalPaid.toFixed(2)), Number(cash.endingBalance.toFixed(2))],
  ];
  const ws1 = XLSX.utils.aoa_to_sheet(sanitizeExcelRows(cashRows));
  ws1['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 4 } },
    { s: { r: cashRows.length - 1, c: 0 }, e: { r: cashRows.length - 1, c: 1 } },
  ];
  ws1['!cols'] = [{ wch: 14 }, { wch: 42 }, { wch: 15 }, { wch: 15 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, ws1, '1_ทะเบียนคุมเงินสด');

  // Sheet 2: ทะเบียนคุมเงินฝากธนาคาร (p. 182 — แนวตั้ง)
  const bank = buildBankLedger(dossier, fiscalYearBe);
  const bankRows = [
    ['ทะเบียนคุมเงินฝากธนาคาร'],
    ['บัญชีธนาคาร', dossier.bankAccount.bankName || '-', '', 'ประเภท', dossier.bankAccount.accountType || '-'],
    ['สาขา', dossier.bankAccount.branch || '-', '', 'เลขบัญชี', dossier.bankAccount.accountNumber || '-'],
    ['', '', '', '', '', '(บาท)'],
    ['วันที่', 'รายการ', 'ฝาก', 'ถอน', 'ดอกเบี้ย', 'คงเหลือ'],
    ...bank.rows.map((r) => [
      r.date,
      r.description,
      Number(r.deposit.toFixed(2)),
      Number(r.withdraw.toFixed(2)),
      Number(r.interest.toFixed(2)),
      Number(r.balance.toFixed(2)),
    ]),
    [
      'รวม',
      '',
      Number(bank.totalDeposit.toFixed(2)),
      Number(bank.totalWithdraw.toFixed(2)),
      Number(bank.totalInterest.toFixed(2)),
      Number(bank.endingBalance.toFixed(2)),
    ],
  ];
  const ws2 = XLSX.utils.aoa_to_sheet(sanitizeExcelRows(bankRows));
  ws2['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
    { s: { r: bankRows.length - 1, c: 0 }, e: { r: bankRows.length - 1, c: 1 } },
  ];
  ws2['!cols'] = [{ wch: 14 }, { wch: 38 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, ws2, '2_ทะเบียนคุมเงินฝาก');

  // Sheet 3: ทะเบียนคุมปัจจัยการผลิตด้านหม่อนไหม (p. 183 — แนวตั้ง)
  const inputLedgers = buildInputControlLedgers(data, fiscalYearBe, dossier);
  const inputRows: unknown[][] = [
    ['ทะเบียนคุมปัจจัยการผลิตด้านหม่อนไหม'],
    [],
  ];
  const inputMerges: XLSX.Range[] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 9 } }];
  inputLedgers.forEach((ledger) => {
    inputRows.push([`ชื่อสินค้า ${ledger.product.name} (${ledger.product.qualityGrade})`]);
    const h1 = inputRows.length;
    inputRows.push(['วัน เดือน ปี', 'รายการ', 'รับ/ยืม', '', '', 'จ่าย/คืน', '', '', 'คงเหลือ', '']);
    inputRows.push([
      '',
      '',
      'จำนวนหน่วย',
      'ราคาทุนต่อหน่วย',
      'จำนวนเงิน (บาท)',
      'จำนวนหน่วย',
      'ราคาทุนต่อหน่วย',
      'จำนวนเงิน (บาท)',
      'จำนวนหน่วย',
      'ราคาทุนต่อหน่วย',
    ]);
    inputMerges.push(
      { s: { r: h1, c: 0 }, e: { r: h1 + 1, c: 0 } },
      { s: { r: h1, c: 1 }, e: { r: h1 + 1, c: 1 } },
      { s: { r: h1, c: 2 }, e: { r: h1, c: 4 } },
      { s: { r: h1, c: 5 }, e: { r: h1, c: 7 } },
      { s: { r: h1, c: 8 }, e: { r: h1, c: 9 } }
    );
    ledger.rows.forEach((r) => {
      inputRows.push([
        r.date,
        r.description,
        Number(r.inQty.toFixed(2)),
        Number(r.inUnitCost.toFixed(2)),
        Number(r.inAmount.toFixed(2)),
        Number(r.outQty.toFixed(2)),
        Number(r.outUnitCost.toFixed(2)),
        Number(r.outAmount.toFixed(2)),
        Number(r.balQty.toFixed(2)),
        Number(r.balUnitCost.toFixed(2)),
      ]);
    });
    const totR = inputRows.length;
    inputRows.push([
      'รวม',
      '',
      Number(ledger.totalInQty.toFixed(2)),
      '',
      Number(ledger.totalInAmount.toFixed(2)),
      Number(ledger.totalOutQty.toFixed(2)),
      '',
      Number(ledger.totalOutAmount.toFixed(2)),
      Number(ledger.endQty.toFixed(2)),
      Number(ledger.endUnitCost.toFixed(2)),
    ]);
    inputMerges.push({ s: { r: totR, c: 0 }, e: { r: totR, c: 1 } });
    inputRows.push([]);
  });
  inputRows.push(['หมายเหตุ แยกปัจจัยการผลิตแต่ละประเภท']);
  inputRows.push(['ชื่อสินค้า หมายถึง ผ้าไหม เส้นไหม และปัจจัยการผลิตด้านหม่อนไหมอื่นๆ']);
  const ws3 = XLSX.utils.aoa_to_sheet(sanitizeExcelRows(inputRows));
  ws3['!merges'] = inputMerges;
  ws3['!cols'] = [{ wch: 13 }, { wch: 30 }, { wch: 12 }, { wch: 14 }, { wch: 15 }, { wch: 12 }, { wch: 14 }, { wch: 15 }, { wch: 12 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws3, '3_ทะเบียนคุมปัจจัยฯ');

  // Sheet 4: บัญชี ยืม - คืน ปัจจัยการผลิตด้านหม่อนไหม (บัญชีย่อยรายคน) (p. 184 — แนวนอน)
  const loanRows = buildLoanLedgerRows(data, dossier, fiscalYearBe);
  const subLoanRows: unknown[][] = [
    ['บัญชี ยืม - คืน ปัจจัยการผลิตด้านหม่อนไหม (บัญชีย่อยรายคน)'],
    [],
  ];
  const subMerges: XLSX.Range[] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 12 } }];
  const memberIds = Array.from(new Set(loanRows.map((r) => r.memberId)));
  if (memberIds.length === 0) {
    subLoanRows.push(['ยังไม่มีรายการยืม-คืนปัจจัยการผลิตในช่วงปีงบประมาณนี้']);
  } else {
    memberIds.forEach((mId) => {
      const mLoans = loanRows.filter((r) => r.memberId === mId);
      subLoanRows.push([`ชื่อ-สกุล (ผู้ยืม) ${mLoans[0].memberName}`]);
      const h1 = subLoanRows.length;
      subLoanRows.push([
        'ลำดับ',
        'ว/ด/ป',
        'รายการยืมปัจจัยการผลิต',
        '',
        '',
        '',
        '',
        'รายการคืนปัจจัยการผลิต',
        '',
        '',
        '',
        '',
        '',
      ]);
      subLoanRows.push([
        '',
        '',
        'ชนิด',
        'จำนวน',
        'หน่วยวัด',
        'ราคา (บาท/...)',
        'รวม บาท',
        'ชนิด',
        'จำนวน',
        'หน่วยวัด',
        'ราคา (บาท/...)',
        'ดอกเบี้ย บาท',
        'รวม บาท',
      ]);
      subMerges.push(
        { s: { r: h1, c: 0 }, e: { r: h1 + 1, c: 0 } },
        { s: { r: h1, c: 1 }, e: { r: h1 + 1, c: 1 } },
        { s: { r: h1, c: 2 }, e: { r: h1, c: 6 } },
        { s: { r: h1, c: 7 }, e: { r: h1, c: 12 } }
      );
      mLoans.forEach((r, idx) => {
        subLoanRows.push([
          idx + 1,
          r.date,
          r.borrowItem,
          Number(r.borrowQty.toFixed(2)),
          r.borrowUnit,
          Number(r.borrowUnitPrice.toFixed(2)),
          Number(r.borrowTotal.toFixed(2)),
          r.returnItem,
          Number(r.returnQty.toFixed(2)),
          r.returnUnit,
          Number(r.returnUnitPrice.toFixed(2)),
          Number(r.interestBaht.toFixed(2)),
          Number(r.returnTotal.toFixed(2)),
        ]);
      });
      const totR = subLoanRows.length;
      subLoanRows.push([
        'รวม',
        '',
        '',
        '',
        '',
        '',
        Number(mLoans.reduce((s, r) => s + r.borrowTotal, 0).toFixed(2)),
        '',
        '',
        '',
        '',
        Number(mLoans.reduce((s, r) => s + r.interestBaht, 0).toFixed(2)),
        Number(mLoans.reduce((s, r) => s + r.returnTotal, 0).toFixed(2)),
      ]);
      subMerges.push({ s: { r: totR, c: 0 }, e: { r: totR, c: 5 } });
      subLoanRows.push([]);
    });
  }
  const ws4 = XLSX.utils.aoa_to_sheet(sanitizeExcelRows(subLoanRows));
  ws4['!merges'] = subMerges;
  ws4['!cols'] = [{ wch: 7 }, { wch: 12 }, { wch: 18 }, { wch: 10 }, { wch: 10 }, { wch: 13 }, { wch: 13 }, { wch: 18 }, { wch: 10 }, { wch: 10 }, { wch: 13 }, { wch: 12 }, { wch: 13 }];
  XLSX.utils.book_append_sheet(wb, ws4, '4_บัญชียืมคืนรายคน');

  // Sheet 5: สรุปบัญชี ยืม - คืน ปัจจัยการผลิตด้านหม่อนไหม (p. 185 — แนวนอน, 17 คอลัมน์)
  const summaryLoanRows = [
    ['สรุปบัญชี ยืม - คืน ปัจจัยการผลิตด้านหม่อนไหม'],
    [`ตั้งแต่วันที่ ${fy.label}`],
    [],
    [
      'ลำดับ',
      'ชื่อ-สกุล',
      'รายการยืมปัจจัยการผลิต',
      '',
      '',
      '',
      '',
      'รายการคืนปัจจัยการผลิต',
      '',
      '',
      '',
      '',
      '',
      'ผลิตภัณฑ์คาดว่าจะผลิตได้',
      '',
      '',
      'รายได้ (บาท)',
    ],
    [
      '',
      '',
      'ชนิด',
      'จำนวน',
      'หน่วยวัด',
      'ราคา (บาท/...)',
      'รวม (บาท)',
      'ชนิด',
      'จำนวน',
      'หน่วยวัด',
      'ราคา (บาท/...)',
      'ดอกเบี้ย (บาท)',
      'รวม (บาท)',
      'ประเภท',
      'จำนวน',
      'หน่วยวัด',
      '',
    ],
    ...loanRows.map((r, idx) => [
      idx + 1,
      r.memberName,
      r.borrowItem,
      Number(r.borrowQty.toFixed(2)),
      r.borrowUnit,
      Number(r.borrowUnitPrice.toFixed(2)),
      Number(r.borrowTotal.toFixed(2)),
      r.returnItem,
      Number(r.returnQty.toFixed(2)),
      r.returnUnit,
      Number(r.returnUnitPrice.toFixed(2)),
      Number(r.interestBaht.toFixed(2)),
      Number(r.returnTotal.toFixed(2)),
      r.expectedProductType || '-',
      Number(r.expectedQty.toFixed(2)),
      r.expectedUnit,
      Number(r.estimatedRevenue.toFixed(2)),
    ]),
    [
      'รวม',
      '',
      '',
      '',
      '',
      '',
      Number(loanRows.reduce((s, r) => s + r.borrowTotal, 0).toFixed(2)),
      '',
      '',
      '',
      '',
      Number(loanRows.reduce((s, r) => s + r.interestBaht, 0).toFixed(2)),
      Number(loanRows.reduce((s, r) => s + r.returnTotal, 0).toFixed(2)),
      '',
      '',
      '',
      Number(loanRows.reduce((s, r) => s + r.estimatedRevenue, 0).toFixed(2)),
    ],
  ];
  const ws5 = XLSX.utils.aoa_to_sheet(sanitizeExcelRows(summaryLoanRows));
  ws5['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 16 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 16 } },
    { s: { r: 3, c: 0 }, e: { r: 4, c: 0 } },
    { s: { r: 3, c: 1 }, e: { r: 4, c: 1 } },
    { s: { r: 3, c: 2 }, e: { r: 3, c: 6 } },
    { s: { r: 3, c: 7 }, e: { r: 3, c: 12 } },
    { s: { r: 3, c: 13 }, e: { r: 3, c: 15 } },
    { s: { r: 3, c: 16 }, e: { r: 4, c: 16 } },
    { s: { r: summaryLoanRows.length - 1, c: 0 }, e: { r: summaryLoanRows.length - 1, c: 5 } },
  ];
  ws5['!cols'] = [{ wch: 6 }, { wch: 22 }, { wch: 16 }, { wch: 9 }, { wch: 9 }, { wch: 12 }, { wch: 12 }, { wch: 16 }, { wch: 9 }, { wch: 9 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 16 }, { wch: 9 }, { wch: 9 }, { wch: 13 }];
  XLSX.utils.book_append_sheet(wb, ws5, '5_สรุปยืมคืนปัจจัยฯ');

  // Sheet 6: งบแสดงผลการดำเนินงานธนาคารหม่อนไหม (p. 186 — แนวตั้ง)
  const inc = buildIncomeStatement(data, dossier, fiscalYearBe);
  const incRows = [
    ['งบแสดงผลการดำเนินงานธนาคารหม่อนไหม'],
    [`ระหว่างวันที่ ${fy.label}`],
    [`ชื่อธนาคาร ${effectiveBankName}`, '', `ที่ตั้ง ${effectiveBankLocation}`],
    [`หน่วยงานรับผิดชอบ ${dossier.responsibleAgency}`, '', `เจ้าหน้าที่ผู้รับผิดชอบโครงการ ${dossier.projectOfficerName || '-'}`],
    [`ประธานธนาคาร ${effectiveChairperson}`],
    [],
    ['รายการ', 'บาท', 'บาท', 'หมายเหตุ'],
    ['กำไรขาดทุน (รายได้-รายจ่าย=กำไรขาดทุน)', '', '', ''],
    ['รายได้', '', Number(inc.totalRevenue.toFixed(2)), ''],
    ['ขายเส้นไหม (เงินสด)', Number(inc.silkYarnCashSales.toFixed(2)), '', 'คำนวณจากรายการซื้อเงินสด'],
    ['ขายผ้าไหม (เงินสด)', Number(inc.silkFabricCashSales.toFixed(2)), '', ''],
    ['ขายปัจจัยการผลิตอื่นๆ (เงินสด)', Number(inc.otherInputCashSales.toFixed(2)), '', ''],
    ['ดอกเบี้ยจากการยืมปัจจัยการผลิต', Number(inc.loanInterestIncome.toFixed(2)), '', ''],
    ['ดอกเบี้ยเงินฝาก', Number(inc.depositInterestIncome.toFixed(2)), '', ''],
    ['รายได้อื่นๆ', Number(inc.otherIncome.toFixed(2)), '', ''],
    ['ค่าใช้จ่าย', '', Number(inc.totalExpenses.toFixed(2)), ''],
    ['ซื้อเส้นไหม', Number(inc.silkYarnPurchase.toFixed(2)), '', 'คำนวณจากรายการขายขาดให้ธนาคาร'],
    ['ซื้อผ้าไหม', Number(inc.silkFabricPurchase.toFixed(2)), '', ''],
    ['ซื้อปัจจัยการผลิตอื่นๆ', Number(inc.otherInputPurchase.toFixed(2)), '', ''],
    ['เงินปันผล', Number(inc.dividendPaid.toFixed(2)), '', ''],
    ['ค่าใช้จ่ายอื่นๆ', Number(inc.otherExpenses.toFixed(2)), '', ''],
    ['สรุปสถานะการเงิน กำไร (ขาดทุน)', '', Number(inc.netProfitLoss.toFixed(2)), 'รายได้ - ค่าใช้จ่าย'],
  ];
  const ws6 = XLSX.utils.aoa_to_sheet(sanitizeExcelRows(incRows));
  ws6['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 3 } },
  ];
  ws6['!cols'] = [{ wch: 40 }, { wch: 16 }, { wch: 16 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, ws6, '6_งบผลการดำเนินงาน');

  // Sheet 7: งบแสดงฐานะการเงินธนาคารหม่อนไหม (งบดุล) (p. 187 — แนวตั้ง)
  const bal = buildBalanceSheet(data, dossier, fiscalYearBe);
  const balRows = [
    ['งบแสดงฐานะการเงินธนาคารหม่อนไหม (งบดุล)'],
    [`ระหว่างวันที่ ${fy.label}`],
    [`ชื่อธนาคาร ${effectiveBankName}`],
    [`ที่ตั้ง ${effectiveBankLocation}`],
    [`หน่วยงานรับผิดชอบ ${dossier.responsibleAgency}`, '', `เจ้าหน้าที่ ${dossier.projectOfficerName || '-'}`],
    [`ประธานธนาคาร ${effectiveChairperson}`],
    [],
    ['รายการ', 'บาท', 'บาท', 'หมายเหตุ'],
    ['สินทรัพย์ (สินทรัพย์หมุนเวียน+สินทรัพย์ไม่หมุนเวียน)', '', Number(bal.totalAssets.toFixed(2)), ''],
    ['สินทรัพย์หมุนเวียน', '', Number(bal.totalCurrentAssets.toFixed(2)), ''],
    ['เงินสด (เงินสด+หุ้น+กำไรขาดทุนสะสม)', Number(bal.cashOnHand.toFixed(2)), '', 'จากทะเบียนคุมเงินสด'],
    ['เงินฝากธนาคาร (ณ วันจัดทำบัญชี)', Number(bal.bankDeposit.toFixed(2)), '', 'จากทะเบียนคุมเงินฝาก'],
    ['ลูกหนี้ (ลูกหนี้ที่ยังไม่คืนปัจจัยการผลิต)', Number(bal.accountsReceivableLoans.toFixed(2)), '', 'จากยอดยืมค้างชำระ'],
    ['เส้นไหม (คงเหลือ)', Number(bal.silkYarnInventoryValue.toFixed(2)), '', 'มูลค่าสต็อกคลังเส้นไหม'],
    ['ปัจจัยการผลิตด้านหม่อนไหม (คงเหลือ)', Number(bal.otherInputInventoryValue.toFixed(2)), '', ''],
    ['ผ้าไหม (คงเหลือ)', Number(bal.silkFabricInventoryValue.toFixed(2)), '', ''],
    ['ดอกเบี้ยจากการยืมปัจจัยการผลิตค้างรับ', Number(bal.accruedLoanInterest.toFixed(2)), '', ''],
    ['สินทรัพย์ไม่หมุนเวียน', Number(bal.nonCurrentAssets.toFixed(2)), Number(bal.nonCurrentAssets.toFixed(2)), ''],
    ['ส่วนของเจ้าของ (ทุน+หนี้สิน)', '', Number(bal.totalLiabilitiesAndEquity.toFixed(2)), ''],
    ['ทุน', '', Number(bal.totalEquity.toFixed(2)), ''],
    ['ทุนประเดิมจากกรมหม่อนไหม', Number(bal.initialGrantCapital.toFixed(2)), '', ''],
    ['หุ้น', Number(bal.shareCapital.toFixed(2)), '', ''],
    ['ค่าธรรมเนียมแรกเข้าสมาชิกธนาคารหม่อนไหม', Number(bal.entranceFees.toFixed(2)), '', ''],
    ['กำไรขาดทุนสะสม', Number(bal.retainedEarnings.toFixed(2)), '', ''],
    ['ดอกเบี้ยเงินฝากสะสม', Number(bal.accumulatedDepositInterest.toFixed(2)), '', ''],
    ['หนี้สิน (หนี้สินหมุนเวียน+หนี้สินไม่หมุนเวียน)', '', Number(bal.totalLiabilities.toFixed(2)), ''],
    ['หนี้สินหมุนเวียน', '', '', ''],
    ['เจ้าหนี้', Number(bal.accountsPayable.toFixed(2)), '', ''],
    ['เงินกู้อื่นๆ', Number(bal.otherLoans.toFixed(2)), '', ''],
    ['หนี้สินไม่หมุนเวียน', Number(bal.nonCurrentLiabilities.toFixed(2)), Number(bal.nonCurrentLiabilities.toFixed(2)), ''],
    ['สรุปสถานะการเงินธนาคารหม่อนไหม', Number(bal.totalAssets.toFixed(2)), Number(bal.totalLiabilitiesAndEquity.toFixed(2)), bal.balanceDifference === 0 ? 'สมดุล' : `ผลต่าง ${bal.balanceDifference.toFixed(2)}`],
  ];
  const ws7 = XLSX.utils.aoa_to_sheet(sanitizeExcelRows(balRows));
  ws7['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 3 } },
  ];
  ws7['!cols'] = [{ wch: 46 }, { wch: 16 }, { wch: 16 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, ws7, '7_งบฐานะการเงิน_งบดุล');

  // Sheet 8: แบบรายงานผลการดำเนินงานประจำปี (pp. 188–191 — แนวตั้ง)
  const reportRows: unknown[][] = [
    [`แบบรายงานผลการดำเนินงาน โครงการธนาคารหม่อนไหม ประจำปีงบประมาณ พ.ศ. ${fiscalYearBe}`],
    [`จังหวัด ${bp.province} · โดย ${dossier.centerName} กรมหม่อนไหม`],
    [],
    [`สรุปรายงานผลการดำเนินงานโครงการธนาคารหม่อนไหม ประจำปีงบประมาณ พ.ศ. ${fiscalYearBe}`],
    ['1. รายละเอียดกลุ่ม'],
    ['1.1 สถานที่ดำเนินการ', effectiveBankLocation],
    ['1.2 สถานะกลุ่ม (เช่น สหกรณ์, วิสาหกิจชุมชน เป็นต้น)', dossier.groupStatus],
    ['1.3 จำนวนสมาชิก (ราย)', data.members.length],
    ['รายชื่อดังตารางนี้'],
    ['ที่', 'ชื่อ-สกุล', 'หมายเลขบัตรประจำตัวประชาชน', 'ที่อยู่', '', '', '', '', 'เบอร์โทรศัพท์'],
    ['', '', '', 'เลขที่', 'หมู่', 'ตำบล', 'อำเภอ', 'จังหวัด', ''],
    ...data.members.map((m, idx) => {
      const { houseNo, moo } = splitMemberAddress(m.village);
      return [
        idx + 1,
        m.fullName,
        m.nationalId,
        houseNo,
        moo,
        m.subDistrict,
        m.district,
        m.province || bp.province,
        m.phone,
      ];
    }),
    [],
    ['2. การดำเนินงานรายกิจกรรม'],
    ['ส่งเสริมการดำเนินงานธนาคารหม่อนไหม'],
    ['2.1 ฝึกอบรมหลักสูตร การบริหารจัดการธนาคารหม่อนไหม (จำนวน 2 วัน)'],
    ['ชื่อธนาคาร', 'วันเดือนปีที่ดำเนินการ', 'จำนวนผู้เข้าร่วม (ราย)', 'ประเด็นและข้อสรุปของการฝึกอบรม'],
    [
      effectiveBankName,
      dossier.training.conductedDate || '-',
      dossier.training.participantsCount,
      `1. รายละเอียดการฝึกอบรม: ${dossier.training.details || '-'} | 2. รายละเอียดการทบทวนหรือแก้ไข หลักเกณฑ์ วิธีการดำเนินงาน: ${dossier.training.ruleRevisionNotes || '-'} | 3. วิทยากร: ${dossier.training.speakerName || '-'} | 4. งบประมาณที่ได้รับ/งบประมาณที่เบิกจ่าย: ${dossier.training.budgetReceived}/${dossier.training.budgetSpent} บาท | 5. ระดับความพึงพอใจของผู้เข้ารับการฝึกอบรม: ${dossier.training.satisfactionLevel || '-'}`,
    ],
    [],
    ['2.2 ผลการดำเนินงานด้านการบริหารจัดการธนาคารหม่อนไหม'],
    ['รายการ', 'การบริหารจัดการ (ระบุรายละเอียด)'],
    ['1. การบริหารจัดการคณะกรรมการ', `1. คณะกรรมการบริหารธนาคารหม่อนไหม: ${dossier.governance.committeeList || '-'} | 2. ระเบียบการบริหารโครงการธนาคาร: ${dossier.governance.regulationsSummary || '-'}`],
    ['2. การจัดการเงินกองทุน/บัญชีธนาคาร', `1. สถานะเงินทุนหมุนเวียนในธนาคารเป็นเงินสด (บาท): ${cash.endingBalance.toFixed(2)} | 2. ชื่อบัญชีธนาคาร: ${dossier.bankAccount.accountName || '-'} | 3. หมายเลขบัญชี: ${dossier.bankAccount.accountNumber || '-'}`],
    ['3. การให้บริการ/ระบบการจัดการปัจจัยการผลิตด้านหม่อนไหม (การกระจายปัจจัยการผลิตด้านหม่อนไหม/แลกเปลี่ยน/จำหน่าย/ให้ยืม/ส่งคืน/กำหนดรูปแบบการชำระพร้อมอัตรา)', `1. ผลการยืม-คืน ปัจจัยการผลิต (ถ้ามี): ${dossier.governance.lendingPolicySummary || '-'}`],
    [],
    ['2.3 การสนับสนุนปัจจัยการผลิตเพื่อหมุนเวียนวัตถุดิบในการผลิตหม่อนไหม (งบอุดหนุน)'],
    ['งบประมาณที่ได้รับ (บาท)', 'รายละเอียดปัจจัยการผลิตที่จัดซื้อ'],
    [
      dossier.subsidyBudgetBaht,
      dossier.subsidyItems.length > 0
        ? dossier.subsidyItems
            .map((it, idx) => `${idx + 1}. ${it.itemName} (${it.quantity} ${it.unit} x ${it.unitPrice} บาท)`)
            .join(' | ')
        : '-',
    ],
    ['หมายเหตุ : ระบุประเภทปัจจัยการผลิต ปริมาณที่จัดซื้อ และราคาต่อหน่วย'],
    [],
    ['3. การบริหารโครงการ'],
    ['3.1 ปัจจัยสู่ความสำเร็จในการดำเนินงานโครงการ', dossier.projectSummary.successFactors || '-'],
    ['3.2 ปัญหาอุปสรรคในการดำเนินงานโครงการ', dossier.projectSummary.obstacles || '-'],
    ['3.3 แนวทางการแก้ไขปัญหาอุปสรรค', dossier.projectSummary.solutions || '-'],
    ['3.4 ข้อเสนอแนะการดำเนินงานโครงการ', dossier.projectSummary.recommendations || '-'],
    [],
    ['4. ภาพกิจกรรมประกอบการฝึกอบรม และการมอบวัสดุอุปกรณ์ (ไม่น้อยกว่า 6 ภาพ)', `${dossier.activityPhotos.length} ภาพ`],
    [`หมายเหตุ : ขอให้ สมข. รวบรวมรายงานสรุปผลการดำเนินงานประจำปี ทุกโครงการ ส่งให้กลุ่มพัฒนาระบบการถ่ายทอดเทคโนโลยีการผลิตหม่อนไหมและผลิตภัณฑ์ (สพท.) ทาง E-mail : ${dossier.submissionEmail || 'silkgroup@qsds.go.th'} รายงานผลการฝึกอบรมเสร็จสิ้น ภายใน 30 วัน`],
  ];
  const ws8 = XLSX.utils.aoa_to_sheet(sanitizeExcelRows(reportRows));
  ws8['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 8 } },
    { s: { r: 9, c: 0 }, e: { r: 10, c: 0 } },
    { s: { r: 9, c: 1 }, e: { r: 10, c: 1 } },
    { s: { r: 9, c: 2 }, e: { r: 10, c: 2 } },
    { s: { r: 9, c: 3 }, e: { r: 9, c: 7 } },
    { s: { r: 9, c: 8 }, e: { r: 10, c: 8 } },
  ];
  ws8['!cols'] = [{ wch: 20 }, { wch: 26 }, { wch: 22 }, { wch: 16 }, { wch: 9 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, ws8, '8_แบบรายงานประจำปี');

  const safeFileBase = bp.bankName.replace(/[^\u0E00-\u0E7Fa-zA-Z0-9_-]+/g, '_');
  XLSX.writeFile(wb, `ชุดเอกสารกรมหม่อนไหม_ปีงบ${fiscalYearBe}_${safeFileBase}_${todayStr}.xlsx`);
}



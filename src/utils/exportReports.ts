import * as XLSX from 'xlsx';
import { BankProfile, SilkBankData } from '../types/silkBank';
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


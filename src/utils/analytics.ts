import {
  ShowcasePeriodMode,
  SilkBankData,
  SilkProduct,
  StorageLot,
  SilkTransaction,
  SystemAlert,
} from '../types/silkBank';

export function formatBaht(amount: number): string {
  return new Intl.NumberFormat('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function formatKg(kg: number): string {
  return kg.toFixed(1);
}

/**
 * แปลงน้ำหนักกิโลกรัมเป็นรูปแบบ "X กก. Y ขีด" (1 กก. = 10 ขีด)
 */
export function formatKgAndKheed(kg: number): string {
  const totalKheed = Math.round(kg * 10);
  const wholeKg = Math.floor(totalKheed / 10);
  const remKheed = totalKheed % 10;
  if (remKheed === 0) return `${wholeKg} กก.`;
  if (wholeKg === 0) return `${remKheed} ขีด`;
  return `${wholeKg} กก. ${remKheed} ขีด`;
}

export function formatThaiDate(isoDate?: string): string {
  if (!isoDate) return '-';
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  const d = isoMatch
    ? new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]))
    : new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function maskNationalId(nid: string): string {
  const digits = nid.replace(/\D/g, '');
  if (digits.length < 13) return nid;
  return `${digits[0]}-${digits.slice(1, 5)}-xxxxx-${digits.slice(10, 12)}-${digits[12]}`;
}

export function daysBetween(startIso: string, endDate = new Date()): number {
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return 0;
  return Math.floor((endDate.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

export interface ProductInventorySummary {
  product: SilkProduct;
  totalKg: number;
  totalValue: number;
  lotCount: number;
  stockStatus: 'LOW' | 'NORMAL' | 'OVER';
}

export function computeProductInventory(
  data: SilkBankData
): ProductInventorySummary[] {
  return data.products.map((product) => {
    const productLots = data.lots.filter(
      (l) => l.productId === product.id && l.remainingWeightKg > 0
    );
    const totalKg = productLots.reduce((sum, l) => sum + l.remainingWeightKg, 0);
    const totalValue = totalKg * product.standardSellPricePerKg;
    let stockStatus: 'LOW' | 'NORMAL' | 'OVER' = 'NORMAL';
    if (totalKg < product.minStockKg) {
      stockStatus = 'LOW';
    } else if (totalKg > product.maxStockKg) {
      stockStatus = 'OVER';
    }
    return {
      product,
      totalKg,
      totalValue,
      lotCount: productLots.length,
      stockStatus,
    };
  });
}

export function computeSystemAlerts(
  data: SilkBankData,
  refDate = new Date()
): SystemAlert[] {
  const alerts: SystemAlert[] = [];
  const inventory = computeProductInventory(data);

  // 1. Low Stock & Overstock alerts
  inventory.forEach(({ product, totalKg, stockStatus }) => {
    if (stockStatus === 'LOW') {
      alerts.push({
        id: `alert-low-${product.id}`,
        category: 'LOW_STOCK',
        severity: totalKg === 0 ? 'critical' : 'warning',
        title: `สต็อกต่ำกว่าเกณฑ์: ${product.name}`,
        detail: `คงเหลือ ${formatKg(totalKg)} กก. (เกณฑ์ขั้นต่ำ ${product.minStockKg} กก.) ควรรับซื้อเพิ่มจากสมาชิก`,
        referenceId: product.id,
        dateLabel: 'สถานะปัจจุบัน',
      });
    } else if (stockStatus === 'OVER') {
      alerts.push({
        id: `alert-over-${product.id}`,
        category: 'OVERSTOCK',
        severity: 'warning',
        title: `สินค้าล้นคลัง: ${product.name}`,
        detail: `คงเหลือ ${formatKg(totalKg)} กก. เกินเพดานคลัง ${product.maxStockKg} กก. แนะนำส่งเสริมการจำหน่าย`,
        referenceId: product.id,
        dateLabel: 'สถานะปัจจุบัน',
      });
    }
  });

  // 2. Lot aging alerts (>180 days warning, >365 days critical)
  data.lots
    .filter((l) => l.remainingWeightKg > 0)
    .forEach((lot) => {
      const ageDays = daysBetween(lot.receivedDate, refDate);
      const product = data.products.find((p) => p.id === lot.productId);
      if (ageDays >= 365) {
        alerts.push({
          id: `alert-age-crit-${lot.id}`,
          category: 'LOT_AGING',
          severity: 'critical',
          title: `ล็อตเก็บเกิน 1 ปี (${ageDays} วัน): ${lot.lotNo}`,
          detail: `${product?.name || lot.productId} คงเหลือ ${formatKg(
            lot.remainingWeightKg
          )} กก. ที่ ${lot.storageLocation} เสี่ยงเสื่อมสภาพ/ขึ้นรา ควรระบายด่วน`,
          referenceId: lot.id,
          dateLabel: `รับเข้า ${formatThaiDate(lot.receivedDate)}`,
        });
      } else if (ageDays >= 180) {
        alerts.push({
          id: `alert-age-warn-${lot.id}`,
          category: 'LOT_AGING',
          severity: 'warning',
          title: `ล็อตเก็บเกิน 6 เดือน (${ageDays} วัน): ${lot.lotNo}`,
          detail: `${product?.name || lot.productId} คงเหลือ ${formatKg(
            lot.remainingWeightKg
          )} กก. ควรจัดลำดับจ่ายออกก่อน (FIFO)`,
          referenceId: lot.id,
          dateLabel: `รับเข้า ${formatThaiDate(lot.receivedDate)}`,
        });
      }
    });

  // 3. Loan due soon / overdue alerts
  data.transactions
    .filter(
      (tx) =>
        !tx.isVoided &&
        tx.subType.startsWith('ยืมวัตถุดิบ') &&
        tx.repaymentStatus !== 'ชำระคืนแล้ว' &&
        tx.repaymentStatus !== 'ยกเลิกแล้ว' &&
        tx.dueDate
    )
    .forEach((tx) => {
      const member = data.members.find((m) => m.id === tx.memberId);
      const daysUntilDue = Math.ceil(
        (new Date(tx.dueDate!).getTime() - refDate.getTime()) /
          (1000 * 60 * 60 * 24)
      );
      const outstanding = Math.max(0, tx.totalValue - tx.repaidAmount);

      if (daysUntilDue < 0 || tx.repaymentStatus === 'เกินกำหนด') {
        alerts.push({
          id: `alert-loan-over-${tx.id}`,
          category: 'LOAN_OVERDUE',
          severity: 'critical',
          title: `เกินกำหนดชำระคืน: ${member?.fullName || tx.memberId}`,
          detail: `เลขที่ ${tx.receiptNo} (${tx.weightKg} กก.) ค้างชำระ ${formatBaht(
            outstanding
          )} บาท เกินกำหนดแล้ว ${Math.abs(daysUntilDue)} วัน`,
          referenceId: tx.id,
          dateLabel: `ครบกำหนด ${formatThaiDate(tx.dueDate)}`,
        });
      } else if (daysUntilDue <= 7) {
        alerts.push({
          id: `alert-loan-due-${tx.id}`,
          category: 'LOAN_DUE',
          severity: 'warning',
          title: `ใกล้ครบกำหนดคืนภายใน ${daysUntilDue} วัน: ${
            member?.fullName || tx.memberId
          }`,
          detail: `เลขที่ ${tx.receiptNo} (${tx.weightKg} กก.) มูลค่า ${formatBaht(
            outstanding
          )} บาท`,
          referenceId: tx.id,
          dateLabel: `ครบกำหนด ${formatThaiDate(tx.dueDate)}`,
        });
      }
    });

  return alerts.sort((a, b) =>
    a.severity === b.severity ? 0 : a.severity === 'critical' ? -1 : 1
  );
}

export interface MonthlyTurnoverPoint {
  monthKey: string;
  label: string;
  inboundKg: number;
  outboundKg: number;
  inboundValue: number;
  outboundValue: number;
}

export function computeMonthlyTurnover(
  transactions: SilkTransaction[]
): MonthlyTurnoverPoint[] {
  const map = new Map<string, MonthlyTurnoverPoint>();

  transactions.forEach((tx) => {
    if (tx.isVoided) return;
    const monthKey = tx.date.slice(0, 7); // YYYY-MM
    if (!monthKey || monthKey.length < 7) return;
    if (!map.has(monthKey)) {
      const [y, m] = monthKey.split('-').map(Number);
      const d = new Date(y, (m || 1) - 1, 1);
      const label = d.toLocaleDateString('th-TH', {
        month: 'short',
        year: '2-digit',
      });
      map.set(monthKey, {
        monthKey,
        label,
        inboundKg: 0,
        outboundKg: 0,
        inboundValue: 0,
        outboundValue: 0,
      });
    }
    const point = map.get(monthKey)!;
    if (tx.type === 'INBOUND') {
      point.inboundKg += tx.weightKg;
      point.inboundValue += tx.totalValue;
    } else {
      point.outboundKg += tx.weightKg;
      point.outboundValue += tx.totalValue;
    }
  });

  return Array.from(map.values()).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );
}

export interface MonthlyFinancialPoint {
  monthKey: string;
  label: string;
  incomeBaht: number;
  expenseBaht: number;
  netBaht: number;
  cashSaleBaht: number;
  loanRepaidBaht: number;
  depositValueBaht: number;
  loanIssuedBaht: number;
}

function formatMonthKeyThaiLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  if (Number.isNaN(d.getTime())) return monthKey;
  return d.toLocaleDateString('th-TH', {
    month: 'short',
    year: '2-digit',
  });
}

export function computeMonthlyFinancials(
  transactions: SilkTransaction[]
): MonthlyFinancialPoint[] {
  const map = new Map<string, MonthlyFinancialPoint>();

  const ensurePoint = (monthKey: string): MonthlyFinancialPoint => {
    let existing = map.get(monthKey);
    if (!existing) {
      existing = {
        monthKey,
        label: formatMonthKeyThaiLabel(monthKey),
        incomeBaht: 0,
        expenseBaht: 0,
        netBaht: 0,
        cashSaleBaht: 0,
        loanRepaidBaht: 0,
        depositValueBaht: 0,
        loanIssuedBaht: 0,
      };
      map.set(monthKey, existing);
    }
    return existing;
  };

  transactions.forEach((tx) => {
    if (tx.isVoided) return;
    const txMonth = (tx.date || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(txMonth)) return;

    const value = Number.isFinite(tx.totalValue) ? Math.max(0, tx.totalValue) : 0;
    const repaid = Number.isFinite(tx.repaidAmount)
      ? Math.max(0, tx.repaidAmount)
      : 0;

    if (tx.type === 'INBOUND') {
      const point = ensurePoint(txMonth);
      if (tx.subType === 'ขายขาดให้ธนาคาร') {
        point.expenseBaht += value;
      } else {
        point.depositValueBaht += value;
      }
      return;
    }

    // OUTBOUND
    if (tx.subType === 'ซื้อเงินสด') {
      const candidateRepayMonth = (tx.repaidDate || '').slice(0, 7);
      const targetMonth = /^\d{4}-\d{2}$/.test(candidateRepayMonth)
        ? candidateRepayMonth
        : txMonth;
      const point = ensurePoint(targetMonth);
      const cashAmount = Math.max(value, repaid);
      point.incomeBaht += cashAmount;
      point.cashSaleBaht += cashAmount;
    } else if (tx.subType.startsWith('ยืมวัตถุดิบ')) {
      const issuePoint = ensurePoint(txMonth);
      issuePoint.loanIssuedBaht += value;
      if (repaid > 0) {
        const candidateRepayMonth = (tx.repaidDate || '').slice(0, 7);
        const repayMonth = /^\d{4}-\d{2}$/.test(candidateRepayMonth)
          ? candidateRepayMonth
          : txMonth;
        const repayPoint = ensurePoint(repayMonth);
        repayPoint.incomeBaht += repaid;
        repayPoint.loanRepaidBaht += repaid;
      }
    } else {
      // ถอนคืนจากยอดฝาก: ensure month slot exists on timeline
      ensurePoint(txMonth);
    }
  });

  return Array.from(map.values())
    .map((p) => ({
      ...p,
      incomeBaht: Math.round(p.incomeBaht),
      expenseBaht: Math.round(p.expenseBaht),
      netBaht: Math.round(p.incomeBaht - p.expenseBaht),
      cashSaleBaht: Math.round(p.cashSaleBaht),
      loanRepaidBaht: Math.round(p.loanRepaidBaht),
      depositValueBaht: Math.round(p.depositValueBaht),
      loanIssuedBaht: Math.round(p.loanIssuedBaht),
    }))
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey));
}

export interface ExecutiveMetrics {
  totalInventoryKg: number;
  totalInventoryValue: number;
  totalInboundKg: number;
  totalOutboundKg: number;
  turnoverRatio: number;
  totalEconomicCirculation: number;
  avgFarmerIncome: number;
  farmerCountWithIncome: number;
  weaverCostSavings: number;
  totalLoanValue: number;
  repaidOnTimeValue: number;
  pendingLoanValue: number;
  overdueLoanValue: number;
  nplRatioPercent: number;
  repaymentRatePercent: number;
}

export function computeExecutiveMetrics(data: SilkBankData): ExecutiveMetrics {
  const totalInventoryKg = data.lots.reduce(
    (s, l) => s + Math.max(0, l.remainingWeightKg),
    0
  );
  const totalInventoryValue = data.lots.reduce((s, l) => {
    const prod = data.products.find((p) => p.id === l.productId);
    return s + Math.max(0, l.remainingWeightKg) * (prod?.standardSellPricePerKg || 0);
  }, 0);

  const activeTxs = data.transactions.filter((t) => !t.isVoided);

  const totalInboundKg = activeTxs
    .filter((t) => t.type === 'INBOUND')
    .reduce((s, t) => s + t.weightKg, 0);
  const totalOutboundKg = activeTxs
    .filter((t) => t.type === 'OUTBOUND')
    .reduce((s, t) => s + t.weightKg, 0);

  const avgInventoryKg = Math.max(totalInventoryKg, 1);
  const turnoverRatio = totalOutboundKg / avgInventoryKg;

  const totalEconomicCirculation = activeTxs.reduce(
    (s, t) => s + t.totalValue,
    0
  );

  // Farmer income from inbound sales/deposits
  const farmerIncomeMap = new Map<string, number>();
  activeTxs
    .filter((t) => t.type === 'INBOUND')
    .forEach((t) => {
      farmerIncomeMap.set(
        t.memberId,
        (farmerIncomeMap.get(t.memberId) || 0) + t.totalValue
      );
    });
  const farmerCountWithIncome = farmerIncomeMap.size;
  const totalFarmerIncome = Array.from(farmerIncomeMap.values()).reduce(
    (a, b) => a + b,
    0
  );
  const avgFarmerIncome =
    farmerCountWithIncome > 0 ? totalFarmerIncome / farmerCountWithIncome : 0;

  // Weaver cost savings: marketReferencePrice - actual unitPrice
  const weaverCostSavings = activeTxs
    .filter((t) => t.type === 'OUTBOUND')
    .reduce((sum, t) => {
      const prod = data.products.find((p) => p.id === t.productId);
      const marketPrice = prod?.marketReferencePricePerKg || t.unitPricePerKg;
      const diff = Math.max(0, marketPrice - t.unitPricePerKg);
      return sum + diff * t.weightKg;
    }, 0);

  // Loan repayment & NPL
  const loanTxs = activeTxs.filter((t) =>
    t.subType.startsWith('ยืมวัตถุดิบ')
  );
  const totalLoanValue = loanTxs.reduce((s, t) => s + t.totalValue, 0);
  let repaidOnTimeValue = 0;
  let pendingLoanValue = 0;
  let overdueLoanValue = 0;

  loanTxs.forEach((t) => {
    const outstanding = Math.max(0, t.totalValue - t.repaidAmount);
    repaidOnTimeValue += t.repaidAmount;
    if (t.repaymentStatus === 'เกินกำหนด') {
      overdueLoanValue += outstanding;
    } else if (t.repaymentStatus === 'รอชำระคืน') {
      pendingLoanValue += outstanding;
    }
  });

  const nplRatioPercent =
    totalLoanValue > 0 ? (overdueLoanValue / totalLoanValue) * 100 : 0;
  const repaymentRatePercent =
    totalLoanValue > 0 ? (repaidOnTimeValue / totalLoanValue) * 100 : 100;

  return {
    totalInventoryKg,
    totalInventoryValue,
    totalInboundKg,
    totalOutboundKg,
    turnoverRatio,
    totalEconomicCirculation,
    avgFarmerIncome,
    farmerCountWithIncome,
    weaverCostSavings,
    totalLoanValue,
    repaidOnTimeValue,
    pendingLoanValue,
    overdueLoanValue,
    nplRatioPercent,
    repaymentRatePercent,
  };
}

export interface GradeDistributionItem {
  grade: string;
  weightKg: number;
  valueBaht: number;
  colorHex: string;
}

export function computeGradeDistribution(
  data: SilkBankData
): GradeDistributionItem[] {
  const gradeColor = (grade: string): string => {
    if (grade.includes('สีทอง')) return '#B45309';
    if (grade.includes('สีน้ำเงินเข้ม')) return '#1E3A5F';
    if (grade.includes('สีน้ำเงิน')) return '#2563EB';
    if (grade.includes('สีเขียว')) return '#15803D';
    if (grade.includes('เกรด A')) return '#57534E';
    return '#78716C';
  };

  const map = new Map<string, GradeDistributionItem>();
  data.lots.forEach((lot) => {
    if (lot.remainingWeightKg <= 0) return;
    const prod = data.products.find((p) => p.id === lot.productId);
    const grade = prod?.qualityGrade || 'อื่นๆ';
    const current = map.get(grade) || {
      grade,
      weightKg: 0,
      valueBaht: 0,
      colorHex: gradeColor(grade),
    };
    current.weightKg += lot.remainingWeightKg;
    current.valueBaht +=
      lot.remainingWeightKg * (prod?.standardSellPricePerKg || 0);
    map.set(grade, current);
  });

  return Array.from(map.values()).sort((a, b) => b.weightKg - a.weightKg);
}

export function getSuggestedFifoLot(
  lots: StorageLot[],
  productId: string
): StorageLot | undefined {
  return lots
    .filter((l) => l.productId === productId && l.remainingWeightKg > 0)
    .sort((a, b) => a.receivedDate.localeCompare(b.receivedDate))[0];
}

export function buildMemberSearchUrl(memberCode: string): string {
  const base =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://silkbank.local';
  const params = new URLSearchParams({
    tab: 'members',
    member: memberCode,
  });
  return `${base}/?${params.toString()}`;
}

export interface PeriodAnalyticsPoint {
  key: string;
  label: string;
  salesBaht: number;
  incomeBaht: number;
  expenseBaht: number;
  netBaht: number;
  inboundKg: number;
  outboundKg: number;
  newMembersCount: number;
  cumulativeMembersCount: number;
}

export interface PeriodAnalyticsSummary {
  mode: ShowcasePeriodMode;
  modeLabel: string;
  points: PeriodAnalyticsPoint[];
  totalSalesBaht: number;
  totalIncomeBaht: number;
  totalExpenseBaht: number;
  totalInboundKg: number;
  totalOutboundKg: number;
  totalMembers: number;
  activeMembers: number;
  memberRoleCounts: Array<{ role: string; count: number; colorHex: string }>;
}

function getBucketKey(isoDate: string, mode: ShowcasePeriodMode): string | null {
  const clean = (isoDate || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
  if (mode === 'DAILY') return clean;
  if (mode === 'MONTHLY') return clean.slice(0, 7);
  return clean.slice(0, 4);
}

function formatBucketLabel(key: string, mode: ShowcasePeriodMode): string {
  if (mode === 'DAILY') {
    const [y, m, d] = key.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    if (Number.isNaN(dt.getTime())) return key;
    return dt.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
  }
  if (mode === 'MONTHLY') {
    return formatMonthKeyThaiLabel(key);
  }
  const adYear = Number(key);
  if (!Number.isFinite(adYear)) return key;
  return `พ.ศ. ${adYear + 543}`;
}

export function computePeriodAnalytics(
  data: SilkBankData,
  mode: ShowcasePeriodMode
): PeriodAnalyticsSummary {
  const bucketMap = new Map<string, PeriodAnalyticsPoint>();

  const ensureBucket = (key: string): PeriodAnalyticsPoint => {
    let existing = bucketMap.get(key);
    if (!existing) {
      existing = {
        key,
        label: formatBucketLabel(key, mode),
        salesBaht: 0,
        incomeBaht: 0,
        expenseBaht: 0,
        netBaht: 0,
        inboundKg: 0,
        outboundKg: 0,
        newMembersCount: 0,
        cumulativeMembersCount: 0,
      };
      bucketMap.set(key, existing);
    }
    return existing;
  };

  let totalSalesBaht = 0;
  let totalIncomeBaht = 0;
  let totalExpenseBaht = 0;
  let totalInboundKg = 0;
  let totalOutboundKg = 0;

  data.transactions.forEach((tx) => {
    if (tx.isVoided) return;
    const txBucket = getBucketKey(tx.date, mode);
    if (!txBucket) return;

    const value = Number.isFinite(tx.totalValue) ? Math.max(0, tx.totalValue) : 0;
    const repaid = Number.isFinite(tx.repaidAmount) ? Math.max(0, tx.repaidAmount) : 0;
    const weight = Number.isFinite(tx.weightKg) ? Math.max(0, tx.weightKg) : 0;

    const txPoint = ensureBucket(txBucket);
    if (tx.type === 'INBOUND') {
      txPoint.inboundKg += weight;
      totalInboundKg += weight;
      if (tx.subType === 'ขายขาดให้ธนาคาร') {
        txPoint.expenseBaht += value;
        totalExpenseBaht += value;
      }
      return;
    }

    // OUTBOUND
    txPoint.outboundKg += weight;
    totalOutboundKg += weight;

    if (tx.subType === 'ซื้อเงินสด') {
      const cashAmount = Math.max(value, repaid);
      const targetBucket =
        (tx.repaidDate && getBucketKey(tx.repaidDate, mode)) || txBucket;
      const point = ensureBucket(targetBucket);
      point.salesBaht += cashAmount;
      point.incomeBaht += cashAmount;
      totalSalesBaht += cashAmount;
      totalIncomeBaht += cashAmount;
    } else if (tx.subType.startsWith('ยืมวัตถุดิบ')) {
      if (repaid > 0) {
        const repayBucket =
          (tx.repaidDate && getBucketKey(tx.repaidDate, mode)) || txBucket;
        const repayPoint = ensureBucket(repayBucket);
        repayPoint.incomeBaht += repaid;
        totalIncomeBaht += repaid;
      }
    }
  });

  // Track member joins per bucket
  const memberJoinBucketMap = new Map<string, number>();
  let unbucketedMembers = 0;
  data.members.forEach((m) => {
    const b = getBucketKey(m.joinedDate, mode);
    if (b) {
      ensureBucket(b);
      memberJoinBucketMap.set(b, (memberJoinBucketMap.get(b) || 0) + 1);
    } else {
      unbucketedMembers += 1;
    }
  });

  // Ensure current bucket exists even when dataset is empty
  if (bucketMap.size === 0) {
    const todayKey = getBucketKey(new Date().toISOString().slice(0, 10), mode);
    if (todayKey) ensureBucket(todayKey);
  }

  const sortedAll = Array.from(bucketMap.values()).sort((a, b) =>
    a.key.localeCompare(b.key)
  );

  let runningMembers = unbucketedMembers;
  sortedAll.forEach((point) => {
    const joinedHere = memberJoinBucketMap.get(point.key) || 0;
    runningMembers += joinedHere;
    point.newMembersCount = joinedHere;
    point.cumulativeMembersCount = runningMembers;
    point.salesBaht = Math.round(point.salesBaht);
    point.incomeBaht = Math.round(point.incomeBaht);
    point.expenseBaht = Math.round(point.expenseBaht);
    point.netBaht = Math.round(point.incomeBaht - point.expenseBaht);
    point.inboundKg = Number(point.inboundKg.toFixed(1));
    point.outboundKg = Number(point.outboundKg.toFixed(1));
  });

  const maxPoints = mode === 'DAILY' ? 14 : mode === 'MONTHLY' ? 12 : 8;
  const points = sortedAll.slice(-maxPoints);

  const roleMap = new Map<string, number>();
  data.members.forEach((m) => {
    const roleName = m.role || 'สมาชิกทั่วไป';
    roleMap.set(roleName, (roleMap.get(roleName) || 0) + 1);
  });

  const roleColor = (role: string): string => {
    if (role.includes('ผู้ผลิต')) return '#1B365D';
    if (role.includes('ผู้ทอ')) return '#88294B';
    if (role.includes('ทั้งสอง')) return '#D49B27';
    return '#15803D';
  };

  const memberRoleCounts = Array.from(roleMap.entries()).map(([role, count]) => ({
    role,
    count,
    colorHex: roleColor(role),
  }));

  const modeLabel =
    mode === 'DAILY' ? 'รายวัน' : mode === 'MONTHLY' ? 'รายเดือน' : 'รายปี';

  return {
    mode,
    modeLabel,
    points,
    totalSalesBaht: Math.round(totalSalesBaht),
    totalIncomeBaht: Math.round(totalIncomeBaht),
    totalExpenseBaht: Math.round(totalExpenseBaht),
    totalInboundKg: Number(totalInboundKg.toFixed(1)),
    totalOutboundKg: Number(totalOutboundKg.toFixed(1)),
    totalMembers: data.members.length,
    activeMembers: data.members.filter((m) => m.status === 'ใช้งาน').length,
    memberRoleCounts,
  };
}



import {
  SericultureDossier,
  SilkBankData,
  SilkProduct,
  SilkTransaction,
} from '../types/silkBank';
import { formatThaiDate } from './analytics';

export interface FiscalYearRange {
  fiscalYearBe: number;
  startDate: string; // YYYY-10-01
  endDate: string; // YYYY-09-30
  label: string;
  financialDueDate: string; // 15 ต.ค. ของปีงบถัดไป
}

/**
 * Thai Government Fiscal Year: 1 October (prev CE year) – 30 September (CE year = BE - 543)
 * Example: FY 2570 -> 2026-10-01 to 2027-09-30 (due 15 Oct 2570)
 */
export function getFiscalYearRange(fiscalYearBe: number): FiscalYearRange {
  const endCe = fiscalYearBe - 543;
  const startCe = endCe - 1;
  const startDate = `${startCe}-10-01`;
  const endDate = `${endCe}-09-30`;
  return {
    fiscalYearBe,
    startDate,
    endDate,
    label: `${formatThaiDate(startDate)} – ${formatThaiDate(endDate)}`,
    financialDueDate: `15 ตุลาคม ${fiscalYearBe}`,
  };
}

export function getEffectivePeriodRange(
  dossier: SericultureDossier | undefined,
  fiscalYearBe: number
): FiscalYearRange {
  const fy = getFiscalYearRange(fiscalYearBe);
  const rawStart = (dossier?.periodStartDate || '').trim();
  const rawEnd = (dossier?.periodEndDate || '').trim();
  const isValidDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
  const startDate = isValidDate(rawStart) ? rawStart : fy.startDate;
  const endDate = isValidDate(rawEnd) ? rawEnd : fy.endDate;
  return {
    ...fy,
    startDate,
    endDate,
    label: `${formatThaiDate(startDate)} – ${formatThaiDate(endDate)}`,
  };
}

export function isDateInRange(dateStr: string, start: string, end: string): boolean {
  if (!dateStr) return false;
  return dateStr >= start && dateStr <= end;
}

export interface ComputedCashRow {
  id: string;
  date: string;
  description: string;
  received: number;
  paid: number;
  balance: number;
  source: 'AUTO' | 'MANUAL';
}

export function buildCashLedger(
  data: SilkBankData,
  dossier: SericultureDossier,
  fiscalYearBe: number
): {
  rows: ComputedCashRow[];
  totalReceived: number;
  totalPaid: number;
  endingBalance: number;
} {
  const { startDate, endDate } = getEffectivePeriodRange(dossier, fiscalYearBe);
  const raw: Omit<ComputedCashRow, 'balance'>[] = [];

  for (const tx of data.transactions) {
    if (tx.isVoided) continue;
    const member = data.members.find((m) => m.id === tx.memberId);
    const product = data.products.find((p) => p.id === tx.productId);
    const actor = member?.fullName || tx.memberId;

    if (isDateInRange(tx.date, startDate, endDate)) {
      if (tx.subType === 'ขายขาดให้ธนาคาร') {
        raw.push({
          id: `tx-cash-buy-${tx.id}`,
          date: tx.date,
          description: `รับซื้อเส้นไหม (${tx.receiptNo}) จาก ${actor} · ${product?.name || tx.productId} ${tx.weightKg.toFixed(2)} กก.`,
          received: 0,
          paid: tx.totalValue,
          source: 'AUTO',
        });
      } else if (tx.subType === 'ซื้อเงินสด') {
        raw.push({
          id: `tx-cash-sell-${tx.id}`,
          date: tx.date,
          description: `ขายเส้นไหมเงินสด (${tx.receiptNo}) ให้ ${actor} · ${product?.name || tx.productId} ${tx.weightKg.toFixed(2)} กก.`,
          received: tx.totalValue,
          paid: 0,
          source: 'AUTO',
        });
      }
    }

    if (
      tx.subType === 'ยืมวัตถุดิบไปทอ (คืนเป็นเงิน)' &&
      tx.repaidAmount > 0 &&
      isDateInRange(tx.repaidDate || tx.date, startDate, endDate)
    ) {
      raw.push({
        id: `tx-cash-repay-${tx.id}`,
        date: tx.repaidDate || tx.date,
        description: `รับชำระคืนค่ายืมวัตถุดิบ (${tx.receiptNo}) จาก ${actor}`,
        received: tx.repaidAmount,
        paid: 0,
        source: 'AUTO',
      });
    }
  }

  for (const entry of dossier.cashEntries) {
    if (isDateInRange(entry.date, startDate, endDate)) {
      raw.push({
        id: entry.id,
        date: entry.date,
        description: entry.description || 'รายการเงินสดเพิ่มเติม',
        received: entry.received,
        paid: entry.paid,
        source: 'MANUAL',
      });
    }
  }

  raw.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  let running = 0;
  let totalReceived = 0;
  let totalPaid = 0;
  const rows: ComputedCashRow[] = raw.map((r) => {
    totalReceived += r.received;
    totalPaid += r.paid;
    running += r.received - r.paid;
    return { ...r, balance: running };
  });

  return { rows, totalReceived, totalPaid, endingBalance: running };
}

export interface ComputedBankRow {
  id: string;
  date: string;
  description: string;
  deposit: number;
  withdraw: number;
  interest: number;
  balance: number;
}

export function buildBankLedger(
  dossier: SericultureDossier,
  fiscalYearBe: number
): {
  rows: ComputedBankRow[];
  totalDeposit: number;
  totalWithdraw: number;
  totalInterest: number;
  endingBalance: number;
} {
  const { startDate, endDate } = getEffectivePeriodRange(dossier, fiscalYearBe);
  const filtered = dossier.bankEntries
    .filter((e) => isDateInRange(e.date, startDate, endDate))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  let running = 0;
  let totalDeposit = 0;
  let totalWithdraw = 0;
  let totalInterest = 0;
  const rows: ComputedBankRow[] = filtered.map((e) => {
    totalDeposit += e.deposit;
    totalWithdraw += e.withdraw;
    totalInterest += e.interest;
    running += e.deposit + e.interest - e.withdraw;
    return {
      id: e.id,
      date: e.date,
      description: e.description,
      deposit: e.deposit,
      withdraw: e.withdraw,
      interest: e.interest,
      balance: running,
    };
  });

  return {
    rows,
    totalDeposit,
    totalWithdraw,
    totalInterest,
    endingBalance: running,
  };
}

export interface InputControlRow {
  id: string;
  date: string;
  description: string;
  inQty: number;
  inUnitCost: number;
  inAmount: number;
  outQty: number;
  outUnitCost: number;
  outAmount: number;
  balQty: number;
  balUnitCost: number;
}

export interface ProductInputLedger {
  product: SilkProduct;
  rows: InputControlRow[];
  totalInQty: number;
  totalInAmount: number;
  totalOutQty: number;
  totalOutAmount: number;
  endQty: number;
  endUnitCost: number;
}

/**
 * Matches p.183 ทะเบียนคุมปัจจัยการผลิตด้านหม่อนไหม
 */
export function buildInputControlLedgers(
  data: SilkBankData,
  fiscalYearBe: number,
  dossier?: SericultureDossier
): ProductInputLedger[] {
  const { startDate, endDate } = getEffectivePeriodRange(dossier, fiscalYearBe);

  return data.products.map((product) => {
    type RawEvent = {
      id: string;
      date: string;
      description: string;
      inQty: number;
      inUnitCost: number;
      inAmount: number;
      outQty: number;
      outUnitCost: number;
      outAmount: number;
    };

    const events: RawEvent[] = [];

    for (const tx of data.transactions) {
      if (tx.isVoided || tx.productId !== product.id) continue;
      const member = data.members.find((m) => m.id === tx.memberId);
      const actor = member?.fullName || tx.memberId;

      if (isDateInRange(tx.date, startDate, endDate)) {
        if (tx.type === 'INBOUND') {
          events.push({
            id: `in-${tx.id}`,
            date: tx.date,
            description: `${tx.subType} (${tx.receiptNo}) · ${actor}`,
            inQty: tx.weightKg,
            inUnitCost: tx.unitPricePerKg,
            inAmount: tx.totalValue,
            outQty: 0,
            outUnitCost: 0,
            outAmount: 0,
          });
        } else {
          events.push({
            id: `out-${tx.id}`,
            date: tx.date,
            description: `${tx.subType} (${tx.receiptNo}) · ${actor}`,
            inQty: 0,
            inUnitCost: 0,
            inAmount: 0,
            outQty: tx.weightKg,
            outUnitCost: tx.unitPricePerKg,
            outAmount: tx.totalValue,
          });
        }
      }

      if (
        tx.subType === 'ยืมวัตถุดิบไปทอ (คืนเป็นเส้นไหม)' &&
        tx.repaidWeightKg > 0 &&
        isDateInRange(tx.repaidDate || tx.date, startDate, endDate)
      ) {
        events.push({
          id: `ret-${tx.id}`,
          date: tx.repaidDate || tx.date,
          description: `รับคืนเส้นไหม (${tx.receiptNo}) · ${actor}`,
          inQty: tx.repaidWeightKg,
          inUnitCost: product.standardBuyPricePerKg,
          inAmount: tx.repaidWeightKg * product.standardBuyPricePerKg,
          outQty: 0,
          outUnitCost: 0,
          outAmount: 0,
        });
      }
    }

    for (const adj of data.adjustments) {
      if (adj.productId !== product.id || !isDateInRange(adj.date, startDate, endDate)) continue;
      if (adj.deltaWeightKg === 0) continue;
      if (adj.deltaWeightKg > 0) {
        events.push({
          id: `adj-${adj.id}`,
          date: adj.date,
          description: `ปรับปรุงสต็อก (${adj.reason}) · ${adj.lotNo}`,
          inQty: adj.deltaWeightKg,
          inUnitCost: product.standardBuyPricePerKg,
          inAmount: adj.deltaWeightKg * product.standardBuyPricePerKg,
          outQty: 0,
          outUnitCost: 0,
          outAmount: 0,
        });
      } else {
        const qty = Math.abs(adj.deltaWeightKg);
        events.push({
          id: `adj-${adj.id}`,
          date: adj.date,
          description: `ปรับลดสต็อก (${adj.reason}) · ${adj.lotNo}`,
          inQty: 0,
          inUnitCost: 0,
          inAmount: 0,
          outQty: qty,
          outUnitCost: product.standardBuyPricePerKg,
          outAmount: qty * product.standardBuyPricePerKg,
        });
      }
    }

    events.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

    let balQty = 0;
    let balValue = 0;
    let totalInQty = 0;
    let totalInAmount = 0;
    let totalOutQty = 0;
    let totalOutAmount = 0;

    const rows: InputControlRow[] = events.map((ev) => {
      totalInQty += ev.inQty;
      totalInAmount += ev.inAmount;
      totalOutQty += ev.outQty;
      totalOutAmount += ev.outAmount;
      balQty += ev.inQty - ev.outQty;
      balValue = Math.max(0, balValue + ev.inAmount - ev.outAmount);
      const unitCost =
        balQty > 0 ? balValue / balQty : product.standardBuyPricePerKg;
      return {
        ...ev,
        balQty,
        balUnitCost: unitCost,
      };
    });

    return {
      product,
      rows,
      totalInQty,
      totalInAmount,
      totalOutQty,
      totalOutAmount,
      endQty: balQty,
      endUnitCost:
        balQty > 0 ? balValue / balQty : product.standardBuyPricePerKg,
    };
  });
}

export function isLoanTransaction(tx: SilkTransaction): boolean {
  return !tx.isVoided && tx.subType.startsWith('ยืมวัตถุดิบไปทอ');
}

export interface LoanLedgerRow {
  txId: string;
  receiptNo: string;
  date: string;
  memberId: string;
  memberName: string;
  memberCode: string;
  borrowItem: string;
  borrowQty: number;
  borrowUnit: string;
  borrowUnitPrice: number;
  borrowTotal: number;
  returnItem: string;
  returnQty: number;
  returnUnit: string;
  returnUnitPrice: number;
  interestBaht: number;
  returnTotal: number;
  expectedProductType: string;
  expectedQty: number;
  expectedUnit: string;
  estimatedRevenue: number;
  status: string;
}

export function buildLoanLedgerRows(
  data: SilkBankData,
  dossier: SericultureDossier,
  fiscalYearBe: number
): LoanLedgerRow[] {
  const { startDate, endDate } = getEffectivePeriodRange(dossier, fiscalYearBe);

  return data.transactions
    .filter((tx) => isLoanTransaction(tx) && isDateInRange(tx.date, startDate, endDate))
    .sort((a, b) => a.date.localeCompare(b.date) || a.receiptNo.localeCompare(b.receiptNo))
    .map((tx) => {
      const member = data.members.find((m) => m.id === tx.memberId);
      const product = data.products.find((p) => p.id === tx.productId);
      const interestRate = dossier.loanInterestRatePercent || 0;
      const impliedInterest =
        tx.repaidAmount > tx.totalValue
          ? tx.repaidAmount - tx.totalValue
          : tx.repaymentStatus === 'ชำระคืนแล้ว'
          ? Math.round((tx.totalValue * interestRate) / 100)
          : 0;

      let returnItem = '-';
      let returnQty = 0;
      let returnUnit = 'กก.';
      let returnUnitPrice = 0;
      let returnTotal = 0;

      if (tx.repaidAmount > 0 || tx.repaidWeightKg > 0) {
        if (tx.repaymentMethod === 'ผ้าไหมทอเสร็จ') {
          returnItem = tx.repaidFabricDetail || 'ผ้าไหมทอเสร็จ';
          returnQty = tx.repaidWeightKg || 1;
          returnUnit = 'ผืน';
          returnUnitPrice = returnQty > 0 ? tx.repaidAmount / returnQty : tx.repaidAmount;
          returnTotal = tx.repaidAmount;
        } else if (tx.repaymentMethod === 'เส้นไหม') {
          returnItem = product?.name || 'เส้นไหม';
          returnQty = tx.repaidWeightKg;
          returnUnit = 'กก.';
          returnUnitPrice =
            tx.repaidWeightKg > 0 ? tx.repaidAmount / tx.repaidWeightKg : tx.unitPricePerKg;
          returnTotal = tx.repaidAmount;
        } else {
          returnItem = 'เงินสด/โอน';
          returnQty = 1;
          returnUnit = 'งวด';
          returnUnitPrice = tx.repaidAmount;
          returnTotal = tx.repaidAmount;
        }
      }

      const exp = dossier.expectedOutputs[tx.id];

      return {
        txId: tx.id,
        receiptNo: tx.receiptNo,
        date: tx.date,
        memberId: tx.memberId,
        memberName: member?.fullName || tx.memberId,
        memberCode: member?.memberCode || '-',
        borrowItem: product?.name || tx.productId,
        borrowQty: tx.weightKg,
        borrowUnit: 'กก.',
        borrowUnitPrice: tx.unitPricePerKg,
        borrowTotal: tx.totalValue,
        returnItem,
        returnQty,
        returnUnit,
        returnUnitPrice,
        interestBaht: impliedInterest,
        returnTotal,
        expectedProductType: exp?.productType || '',
        expectedQty: exp?.expectedQty || 0,
        expectedUnit: exp?.unit || 'ผืน',
        estimatedRevenue: exp?.estimatedRevenue || 0,
        status: tx.repaymentStatus,
      };
    });
}

export interface ComputedIncomeStatement {
  silkYarnCashSales: number;
  silkFabricCashSales: number;
  otherInputCashSales: number;
  loanInterestIncome: number;
  depositInterestIncome: number;
  otherIncome: number;
  totalRevenue: number;
  silkYarnPurchase: number;
  silkFabricPurchase: number;
  otherInputPurchase: number;
  dividendPaid: number;
  otherExpenses: number;
  totalExpenses: number;
  netProfitLoss: number;
}

export function buildIncomeStatement(
  data: SilkBankData,
  dossier: SericultureDossier,
  fiscalYearBe: number
): ComputedIncomeStatement {
  const { startDate, endDate } = getEffectivePeriodRange(dossier, fiscalYearBe);
  const bankSummary = buildBankLedger(dossier, fiscalYearBe);

  let silkYarnCashSales = 0;
  let silkYarnPurchase = 0;

  for (const tx of data.transactions) {
    if (tx.isVoided || !isDateInRange(tx.date, startDate, endDate)) continue;
    if (tx.subType === 'ซื้อเงินสด') {
      silkYarnCashSales += tx.totalValue;
    } else if (tx.subType === 'ขายขาดให้ธนาคาร') {
      silkYarnPurchase += tx.totalValue;
    }
  }

  const inc = dossier.incomeStatementExtra;
  const depositInterestIncome =
    inc.depositInterestIncome > 0
      ? inc.depositInterestIncome
      : bankSummary.totalInterest;

  const totalRevenue =
    silkYarnCashSales +
    inc.silkFabricCashSales +
    inc.otherInputCashSales +
    inc.loanInterestIncome +
    depositInterestIncome +
    inc.otherIncome;

  const totalExpenses =
    silkYarnPurchase +
    inc.silkFabricPurchase +
    inc.otherInputPurchase +
    inc.dividendPaid +
    inc.otherExpenses;

  return {
    silkYarnCashSales,
    silkFabricCashSales: inc.silkFabricCashSales,
    otherInputCashSales: inc.otherInputCashSales,
    loanInterestIncome: inc.loanInterestIncome,
    depositInterestIncome,
    otherIncome: inc.otherIncome,
    totalRevenue,
    silkYarnPurchase,
    silkFabricPurchase: inc.silkFabricPurchase,
    otherInputPurchase: inc.otherInputPurchase,
    dividendPaid: inc.dividendPaid,
    otherExpenses: inc.otherExpenses,
    totalExpenses,
    netProfitLoss: totalRevenue - totalExpenses,
  };
}

export interface ComputedBalanceSheet {
  // Current Assets
  cashOnHand: number;
  bankDeposit: number;
  accountsReceivableLoans: number;
  silkYarnInventoryValue: number;
  otherInputInventoryValue: number;
  silkFabricInventoryValue: number;
  accruedLoanInterest: number;
  totalCurrentAssets: number;
  nonCurrentAssets: number;
  totalAssets: number;
  // Equity
  initialGrantCapital: number;
  shareCapital: number;
  entranceFees: number;
  retainedEarnings: number;
  accumulatedDepositInterest: number;
  totalEquity: number;
  // Liabilities
  accountsPayable: number;
  otherLoans: number;
  totalCurrentLiabilities: number;
  nonCurrentLiabilities: number;
  totalLiabilities: number;
  totalLiabilitiesAndEquity: number;
  balanceDifference: number;
}

export function buildBalanceSheet(
  data: SilkBankData,
  dossier: SericultureDossier,
  fiscalYearBe: number
): ComputedBalanceSheet {
  const cashLedger = buildCashLedger(data, dossier, fiscalYearBe);
  const bankLedger = buildBankLedger(dossier, fiscalYearBe);
  const bal = dossier.balanceSheetExtra;

  // Accounts receivable = unpaid loan balance across active loans
  const accountsReceivableLoans = data.transactions
    .filter((tx) => isLoanTransaction(tx))
    .reduce((sum, tx) => sum + Math.max(0, tx.totalValue - tx.repaidAmount), 0);

  // Silk yarn ending stock value (current lot balance * standard buy price)
  const silkYarnInventoryValue = data.lots.reduce((sum, lot) => {
    if (lot.remainingWeightKg <= 0) return sum;
    const prod = data.products.find((p) => p.id === lot.productId);
    return sum + lot.remainingWeightKg * (prod?.standardBuyPricePerKg || 0);
  }, 0);

  const cashOnHand = Math.max(0, cashLedger.endingBalance);
  const bankDeposit = Math.max(0, bankLedger.endingBalance);

  const totalCurrentAssets =
    cashOnHand +
    bankDeposit +
    accountsReceivableLoans +
    silkYarnInventoryValue +
    bal.otherInputInventoryValue +
    bal.silkFabricInventoryValue +
    bal.accruedLoanInterest;

  const totalAssets = totalCurrentAssets + bal.nonCurrentAssets;

  const totalEquity =
    bal.initialGrantCapital +
    bal.shareCapital +
    bal.entranceFees +
    bal.retainedEarnings +
    bal.accumulatedDepositInterest;

  const totalCurrentLiabilities = bal.accountsPayable + bal.otherLoans;
  const totalLiabilities = totalCurrentLiabilities + bal.nonCurrentLiabilities;
  const totalLiabilitiesAndEquity = totalEquity + totalLiabilities;

  return {
    cashOnHand,
    bankDeposit,
    accountsReceivableLoans,
    silkYarnInventoryValue,
    otherInputInventoryValue: bal.otherInputInventoryValue,
    silkFabricInventoryValue: bal.silkFabricInventoryValue,
    accruedLoanInterest: bal.accruedLoanInterest,
    totalCurrentAssets,
    nonCurrentAssets: bal.nonCurrentAssets,
    totalAssets,
    initialGrantCapital: bal.initialGrantCapital,
    shareCapital: bal.shareCapital,
    entranceFees: bal.entranceFees,
    retainedEarnings: bal.retainedEarnings,
    accumulatedDepositInterest: bal.accumulatedDepositInterest,
    totalEquity,
    accountsPayable: bal.accountsPayable,
    otherLoans: bal.otherLoans,
    totalCurrentLiabilities,
    nonCurrentLiabilities: bal.nonCurrentLiabilities,
    totalLiabilities,
    totalLiabilitiesAndEquity,
    balanceDifference: totalAssets - totalLiabilitiesAndEquity,
  };
}

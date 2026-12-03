import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  MemberQrScannerModal,
  resolveMemberFromQrPayload,
} from './MemberQrScannerModal';
import { resolveBankProfile } from '../data/wangHinSaSeed';
import { generateNextReceiptNo } from '../utils/offlineSyncQueue';
import {
  RepaymentMethod,
  SilkBankData,
  SilkTransaction,
  StorageLot,
  TransactionSubType,
  TransactionType,
  UserRole,
} from '../types/silkBank';
import {
  formatBaht,
  formatKgAndKheed,
  formatThaiDate,
  getSuggestedFifoLot,
} from '../utils/analytics';

interface TransactionsViewProps {
  data: SilkBankData;
  userRole: UserRole;
  isCreateModalOpen: boolean;
  onOpenCreateModal: () => void;
  onCloseCreateModal: () => void;
  onCreateTransaction: (
    tx: SilkTransaction,
    newOrUpdatedLot: StorageLot
  ) => void;
  onRecordRepayment: (
    txId: string,
    paidAmount: number,
    paidWeightKg: number,
    markSettled: boolean,
    repaymentInfo?: {
      method: RepaymentMethod;
      fabricDetail?: string;
    }
  ) => void;
  onVoidTransaction?: (txId: string, reason: string) => void;
  onPrintReceipt: (tx: SilkTransaction) => void;
  onSeedStandardProducts?: () => void;
  onGoToInventoryCatalog?: () => void;
  onGoToMembers?: () => void;
}

const INBOUND_SUBTYPES: TransactionSubType[] = [
  'ฝากไว้เฉยๆ',
  'ขายขาดให้ธนาคาร',
  'ฝากค้ำประกัน',
];

const OUTBOUND_SUBTYPES: TransactionSubType[] = [
  'ซื้อเงินสด',
  'ยืมวัตถุดิบไปทอ (คืนเป็นเงิน)',
  'ยืมวัตถุดิบไปทอ (คืนเป็นเส้นไหม)',
  'ยืมวัตถุดิบไปทอ (คืนเป็นผ้าไหมทอเสร็จ)',
  'ถอนคืนจากยอดฝาก',
];

const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

function parseIsoDateParts(isoDate: string): {
  year: number;
  month: number;
  day: number;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (
      Number.isFinite(year) &&
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= 31
    ) {
      return { year, month, day };
    }
  }
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
}

export function generateNextLotNo(isoDate: string, lots: StorageLot[]): string {
  const { year, month, day } = parseIsoDateParts(isoDate);
  const beYear2 = String(year + 543).slice(-2);
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const dateCode = `${beYear2}${mm}${dd}`;
  const pattern = new RegExp(`^WHS-${dateCode}-(\\d+)$`, 'i');

  let maxSeq = 0;
  for (const lot of lots) {
    const m = pattern.exec((lot.lotNo || '').trim());
    if (m?.[1]) {
      const seq = Number.parseInt(m[1], 10);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }

  return `WHS-${dateCode}-${String(maxSeq + 1).padStart(3, '0')}`;
}

export function formatThaiProductionPeriod(isoDate: string): string {
  const { year, month } = parseIsoDateParts(isoDate);
  const shortMonth = THAI_SHORT_MONTHS[month - 1] || THAI_SHORT_MONTHS[0];
  return `${shortMonth} ${year + 543}`;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  data,
  userRole,
  isCreateModalOpen,
  onOpenCreateModal,
  onCloseCreateModal,
  onCreateTransaction,
  onRecordRepayment,
  onVoidTransaction,
  onPrintReceipt,
  onSeedStandardProducts,
  onGoToInventoryCatalog,
  onGoToMembers,
}) => {
  const defaultStorageName = useMemo(
    () => resolveBankProfile(data.bankProfile).bankName,
    [data.bankProfile]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | 'INBOUND' | 'OUTBOUND' | 'LOAN_ACTIVE'>('ALL');

  // Form states for new transaction
  const [txType, setTxType] = useState<TransactionType>('INBOUND');
  const [subType, setSubType] = useState<TransactionSubType>('ขายขาดให้ธนาคาร');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [memberId, setMemberId] = useState(data.members[0]?.id || '');
  const [memberQuickQuery, setMemberQuickQuery] = useState('');
  const [isMemberQrOpen, setIsMemberQrOpen] = useState(false);
  const [productId, setProductId] = useState(data.products[0]?.id || '');
  const [wholeKg, setWholeKg] = useState<number>(2);
  const [kheed, setKheed] = useState<number>(5);
  const [customUnitPrice, setCustomUnitPrice] = useState<number | null>(null);
  const [lotNoInput, setLotNoInput] = useState(() =>
    generateNextLotNo(new Date().toISOString().slice(0, 10), data.lots)
  );
  const [isLotNoCustom, setIsLotNoCustom] = useState(false);
  const [storageLocation, setStorageLocation] = useState(defaultStorageName);
  const [isStorageLocationCustom, setIsStorageLocationCustom] = useState(false);
  const [productionPeriod, setProductionPeriod] = useState(() =>
    formatThaiProductionPeriod(new Date().toISOString().slice(0, 10))
  );
  const [isPeriodCustom, setIsPeriodCustom] = useState(false);
  const [giCertified, setGiCertified] = useState(true);
  const [selectedLotId, setSelectedLotId] = useState('');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  // Repayment Modal state
  const [repayTx, setRepayTx] = useState<SilkTransaction | null>(null);
  const [repayMethod, setRepayMethod] = useState<RepaymentMethod>('เงินสด/โอน');
  const [repayAmountInput, setRepayAmountInput] = useState<number>(0);
  const [repayWeightInput, setRepayWeightInput] = useState<number>(0);
  const [repayFabricName, setRepayFabricName] = useState<string>('ผ้าขิดสลับหมี่ ลายบัวลุ่มภู');
  const [repayFabricPieces, setRepayFabricPieces] = useState<number>(1);
  const [repayFabricMeters, setRepayFabricMeters] = useState<number>(2);
  const [repayMarkSettled, setRepayMarkSettled] = useState<boolean>(true);

  // Void Modal state
  const [voidTargetTx, setVoidTargetTx] = useState<SilkTransaction | null>(null);
  const [voidReasonInput, setVoidReasonInput] = useState('');

  useEffect(() => {
    if (!isStorageLocationCustom) {
      setStorageLocation(defaultStorageName);
    }
  }, [defaultStorageName, isStorageLocationCustom]);

  // Keep memberId and productId synced when data loads/changes (e.g. after GAS fetch or adding items)
  useEffect(() => {
    if (data.members.length === 0) {
      if (memberId !== '') setMemberId('');
    } else if (!data.members.some((m) => m.id === memberId)) {
      setMemberId(data.members[0].id);
    }
  }, [data.members, memberId]);

  useEffect(() => {
    if (data.products.length === 0) {
      if (productId !== '') setProductId('');
    } else if (!data.products.some((p) => p.id === productId)) {
      setProductId(data.products[0].id);
    }
  }, [data.products, productId]);

  useEffect(() => {
    if (!isLotNoCustom) {
      setLotNoInput(generateNextLotNo(txDate, data.lots));
    }
  }, [txDate, data.lots, isLotNoCustom, isCreateModalOpen]);

  useEffect(() => {
    if (!isPeriodCustom) {
      setProductionPeriod(formatThaiProductionPeriod(txDate));
    }
  }, [txDate, isPeriodCustom, isCreateModalOpen]);

  const filteredMemberOptions = useMemo(() => {
    const q = memberQuickQuery.trim().toLowerCase();
    if (!q) return data.members;
    const qrMatched = resolveMemberFromQrPayload(memberQuickQuery, data.members);
    const list = data.members.filter(
      (m) =>
        m.memberCode.toLowerCase().includes(q) ||
        m.fullName.toLowerCase().includes(q) ||
        m.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '') || '___')
    );
    if (qrMatched && !list.some((m) => m.id === qrMatched.id)) {
      return [qrMatched, ...list];
    }
    return list;
  }, [data.members, memberQuickQuery]);

  useEffect(() => {
    if (
      filteredMemberOptions.length > 0 &&
      !filteredMemberOptions.some((m) => m.id === memberId)
    ) {
      setMemberId(filteredMemberOptions[0].id);
    }
  }, [filteredMemberOptions, memberId]);

  const selectedProduct = useMemo(
    () => data.products.find((p) => p.id === productId) || data.products[0],
    [data.products, productId]
  );

  const effectiveUnitPrice = useMemo(() => {
    if (customUnitPrice !== null && customUnitPrice >= 0) {
      return customUnitPrice;
    }
    if (!selectedProduct) return 0;
    return txType === 'INBOUND'
      ? selectedProduct.standardBuyPricePerKg
      : selectedProduct.standardSellPricePerKg;
  }, [customUnitPrice, selectedProduct, txType]);

  const totalWeightKg = useMemo(
    () => Number((Math.max(0, wholeKg) + Math.max(0, kheed) / 10).toFixed(2)),
    [wholeKg, kheed]
  );

  const computedTotalValue = useMemo(
    () => Math.round(totalWeightKg * effectiveUnitPrice),
    [totalWeightKg, effectiveUnitPrice]
  );

  const availableLotsForProduct = useMemo(
    () =>
      data.lots
        .filter((l) => l.productId === productId && l.remainingWeightKg > 0)
        .sort((a, b) => a.receivedDate.localeCompare(b.receivedDate)),
    [data.lots, productId]
  );

  const activeOutboundLot = useMemo(() => {
    if (selectedLotId) {
      const found = availableLotsForProduct.find((l) => l.id === selectedLotId);
      if (found) return found;
    }
    return getSuggestedFifoLot(data.lots, productId);
  }, [availableLotsForProduct, selectedLotId, data.lots, productId]);

  const handleSwitchTxType = (nextType: TransactionType) => {
    setTxType(nextType);
    setCustomUnitPrice(null);
    setFormError('');
    if (nextType === 'INBOUND') {
      setSubType('ขายขาดให้ธนาคาร');
    } else {
      setSubType('ซื้อเงินสด');
    }
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!memberId || !productId) {
      setFormError('กรุณาเลือกสมาชิกและประเภทเส้นไหม');
      return;
    }
    if (totalWeightKg <= 0) {
      setFormError('กรุณาระบุน้ำหนักเส้นไหมมากกว่า 0 กิโลกรัม');
      return;
    }

    const isLoan = subType.startsWith('ยืมวัตถุดิบ');
    const receiptNo = generateNextReceiptNo(data.transactions, txDate);

    if (txType === 'INBOUND') {
      if (!lotNoInput.trim()) {
        setFormError('กรุณาระบุเลขที่ล็อต (Batch/Lot No.)');
        return;
      }
      const existingLot = data.lots.find(
        (l) =>
          l.lotNo.toLowerCase() === lotNoInput.trim().toLowerCase() &&
          l.productId === productId
      );
      const lotId = existingLot ? existingLot.id : `lot-${Date.now()}`;
      const updatedLot: StorageLot = existingLot
        ? {
            ...existingLot,
            initialWeightKg: Number(
              (existingLot.initialWeightKg + totalWeightKg).toFixed(2)
            ),
            remainingWeightKg: Number(
              (existingLot.remainingWeightKg + totalWeightKg).toFixed(2)
            ),
            status: 'พร้อมจ่าย',
          }
        : {
            id: lotId,
            lotNo: lotNoInput.trim(),
            productId,
            producerMemberId: memberId,
            storageLocation,
            productionPeriod,
            receivedDate: txDate,
            initialWeightKg: totalWeightKg,
            remainingWeightKg: totalWeightKg,
            status: 'พร้อมจ่าย',
            giCertified,
            notes,
          };

      const newTx: SilkTransaction = {
        id: `tx-${Date.now()}`,
        receiptNo,
        date: txDate,
        type: 'INBOUND',
        subType,
        memberId,
        productId,
        lotId: updatedLot.id,
        lotNo: updatedLot.lotNo,
        weightKg: totalWeightKg,
        unitPricePerKg: effectiveUnitPrice,
        totalValue: computedTotalValue,
        repaymentStatus: 'ไม่มียอดค้าง',
        repaidAmount: 0,
        repaidWeightKg: 0,
        recordedBy: 'กรรมการคลัง (ระบบ)',
        notes,
      };

      onCreateTransaction(newTx, updatedLot);
      setIsLotNoCustom(false);
      setMemberQuickQuery('');
      onCloseCreateModal();
    } else {
      if (!activeOutboundLot) {
        setFormError('ไม่มีล็อตเส้นไหมคงเหลือในคลังสำหรับรายการที่เลือก');
        return;
      }
      if (totalWeightKg > activeOutboundLot.remainingWeightKg) {
        setFormError(
          `น้ำหนักเบิก (${totalWeightKg} กก.) มากกว่าคงเหลือในล็อต ${activeOutboundLot.lotNo} (${activeOutboundLot.remainingWeightKg} กก.)`
        );
        return;
      }

      const nextRemaining = Number(
        (activeOutboundLot.remainingWeightKg - totalWeightKg).toFixed(2)
      );
      const updatedLot: StorageLot = {
        ...activeOutboundLot,
        remainingWeightKg: nextRemaining,
        status:
          nextRemaining <= 0
            ? 'หมดล็อต'
            : nextRemaining < (selectedProduct?.minStockKg || 5)
            ? 'ใกล้หมด'
            : 'พร้อมจ่าย',
      };

      const newTx: SilkTransaction = {
        id: `tx-${Date.now()}`,
        receiptNo,
        date: txDate,
        type: 'OUTBOUND',
        subType,
        memberId,
        productId,
        lotId: updatedLot.id,
        lotNo: updatedLot.lotNo,
        weightKg: totalWeightKg,
        unitPricePerKg: effectiveUnitPrice,
        totalValue: computedTotalValue,
        dueDate: isLoan ? dueDate : undefined,
        repaymentStatus: isLoan ? 'รอชำระคืน' : 'ไม่มียอดค้าง',
        repaidAmount: subType === 'ซื้อเงินสด' ? computedTotalValue : 0,
        repaidWeightKg: 0,
        repaidDate: subType === 'ซื้อเงินสด' ? txDate : undefined,
        recordedBy: 'กรรมการคลัง (ระบบ)',
        notes,
      };

      onCreateTransaction(newTx, updatedLot);
      onCloseCreateModal();
    }
  };

  const filteredTransactions = useMemo(() => {
    return [...data.transactions]
      .filter((tx) => {
        if (filterType === 'INBOUND' && tx.type !== 'INBOUND') return false;
        if (filterType === 'OUTBOUND' && tx.type !== 'OUTBOUND') return false;
        if (
          filterType === 'LOAN_ACTIVE' &&
          !(
            !tx.isVoided &&
            tx.subType.startsWith('ยืมวัตถุดิบ') &&
            tx.repaymentStatus !== 'ชำระคืนแล้ว' &&
            tx.repaymentStatus !== 'ยกเลิกแล้ว'
          )
        ) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const member = data.members.find((m) => m.id === tx.memberId);
          const product = data.products.find((p) => p.id === tx.productId);
          return (
            tx.receiptNo.toLowerCase().includes(q) ||
            tx.lotNo.toLowerCase().includes(q) ||
            (member?.fullName.toLowerCase().includes(q) ?? false) ||
            (product?.name.toLowerCase().includes(q) ?? false)
          );
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data, filterType, searchQuery]);

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-stone-900">
            ธุรกรรมรายวัน (รับฝาก · ซื้อขาย · ยืมวัตถุดิบ)
          </h2>
          <p className="text-xs text-stone-500">
            บันทึกความเคลื่อนไหวเข้า-ออกคลังพร้อมคำนวณราคากลางและออกใบเสร็จอัตโนมัติ
          </p>
        </div>

        {userRole === 'COMMITTEE' && (
          <button
            type="button"
            onClick={onOpenCreateModal}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#1B365D] px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-[#142947] active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            บันทึกรายการใหม่
          </button>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E6DEC8] bg-white p-4 sm:flex-row sm:items-center sm:justify-between shadow-2xs">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#F4EFE4] p-1">
          {[
            { id: 'ALL', label: 'ทั้งหมด' },
            { id: 'INBOUND', label: 'รับฝาก / ซื้อเข้า' },
            { id: 'OUTBOUND', label: 'เบิก / ขาย / ยืม' },
            { id: 'LOAN_ACTIVE', label: 'ค้างชำระคืน' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                setFilterType(tab.id as typeof filterType)
              }
              className={`min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filterType === tab.id
                  ? 'bg-white text-[#1B365D] shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาเลขที่ใบเสร็จ, ชื่อสมาชิก, ล็อต..."
            className="min-h-[38px] w-full rounded-xl border border-[#D9CEB8] bg-white pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#1B365D] focus:outline-none"
          />
        </div>
      </div>

      {/* Transactions Table */}
      <div className="overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white shadow-2xs">
        <div className="silk-khit-trim" aria-hidden="true" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E6DEC8] bg-[#FCF9F2] text-xs font-semibold text-[#1B365D]">
                <th className="px-4 py-3">วันที่ / เลขที่</th>
                <th className="px-4 py-3">สมาชิก / กลุ่ม</th>
                <th className="px-4 py-3">ประเภทและเส้นไหม</th>
                <th className="px-4 py-3 text-right">น้ำหนัก</th>
                <th className="px-4 py-3 text-right">มูลค่า (บาท)</th>
                <th className="px-4 py-3">สถานะคืน</th>
                <th className="px-4 py-3 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-12 text-center text-sm text-stone-500"
                  >
                    {data.transactions.length === 0
                      ? 'ยังไม่มีรายการธุรกรรมในระบบ · กดปุ่ม "บันทึกรายการใหม่" ด้านบนเพื่อเริ่มต้นรับฝาก หรือรับซื้อเส้นไหมเข้าคลัง'
                      : 'ไม่พบรายการธุรกรรมที่ตรงกับเงื่อนไขการค้นหา'}
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => {
                  const member = data.members.find((m) => m.id === tx.memberId);
                  const product = data.products.find(
                    (p) => p.id === tx.productId
                  );
                  const isVoided = Boolean(tx.isVoided);
                  const isInbound = tx.type === 'INBOUND';
                  const isLoanPending =
                    !isVoided &&
                    tx.subType.startsWith('ยืมวัตถุดิบ') &&
                    tx.repaymentStatus !== 'ชำระคืนแล้ว' &&
                    tx.repaymentStatus !== 'ยกเลิกแล้ว';

                  return (
                    <tr
                      key={tx.id}
                      className={`transition-colors ${
                        isVoided
                          ? 'bg-stone-50/80 opacity-60'
                          : 'hover:bg-stone-50/70'
                      }`}
                    >
                      <td className="px-4 py-3 align-top">
                        <p className="text-xs font-medium text-stone-900 tabular-nums">
                          {formatThaiDate(tx.date)}
                        </p>
                        <p className="font-mono text-xs text-stone-500 tabular-nums">
                          {tx.receiptNo}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="font-medium text-stone-900">
                          {member?.fullName || tx.memberId}
                        </p>
                        <p className="text-xs text-stone-500">
                          {member?.memberCode} · ล็อต{' '}
                          <span className="font-mono">{tx.lotNo}</span>
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p
                          className={`text-xs font-semibold ${
                            isVoided
                              ? 'text-stone-500 line-through'
                              : isInbound
                              ? 'text-emerald-800'
                              : 'text-amber-800'
                          }`}
                        >
                          {tx.subType}
                        </p>
                        <p className="text-xs text-stone-600">
                          {product?.name || tx.productId}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right align-top">
                        <p
                          className={`font-mono font-semibold tabular-nums ${
                            isVoided
                              ? 'text-stone-400 line-through'
                              : isInbound
                              ? 'text-emerald-800'
                              : 'text-stone-900'
                          }`}
                        >
                          {isInbound ? '+' : '-'}
                          {tx.weightKg.toFixed(1)} กก.
                        </p>
                        <p className="text-xs text-stone-500">
                          {formatKgAndKheed(tx.weightKg)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right align-top">
                        <p
                          className={`font-mono font-semibold tabular-nums ${
                            isVoided
                              ? 'text-stone-400 line-through'
                              : 'text-stone-900'
                          }`}
                        >
                          {formatBaht(tx.totalValue)}
                        </p>
                        <p className="font-mono text-xs text-stone-500 tabular-nums">
                          @{formatBaht(tx.unitPricePerKg)}/กก.
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p
                          className={`text-xs font-medium ${
                            isVoided || tx.repaymentStatus === 'ยกเลิกแล้ว'
                              ? 'text-red-700 font-semibold'
                              : tx.repaymentStatus === 'เกินกำหนด'
                              ? 'text-red-700'
                              : tx.repaymentStatus === 'รอชำระคืน'
                              ? 'text-amber-800'
                              : tx.repaymentStatus === 'ชำระคืนแล้ว'
                              ? 'text-emerald-800'
                              : 'text-stone-500'
                          }`}
                        >
                          {isVoided ? 'ยกเลิกรายการแล้ว' : tx.repaymentStatus}
                        </p>
                        {isVoided && tx.voidReason && (
                          <p className="text-[11px] text-red-600">
                            เหตุผล: {tx.voidReason}
                          </p>
                        )}
                        {!isVoided &&
                          tx.dueDate &&
                          tx.repaymentStatus !== 'ชำระคืนแล้ว' && (
                            <p className="text-[11px] text-stone-500 tabular-nums">
                              ครบกำหนด {formatThaiDate(tx.dueDate)}
                            </p>
                          )}
                        {!isVoided &&
                          (tx.repaidAmount > 0 ||
                            tx.repaidWeightKg > 0 ||
                            tx.repaymentMethod) &&
                          tx.repaymentStatus !== 'ไม่มียอดค้าง' &&
                          tx.subType.startsWith('ยืมวัตถุดิบ') && (
                            <div className="mt-0.5 space-y-0.5 text-[11px] text-stone-500">
                              {tx.repaidAmount > 0 && (
                                <p className="font-mono tabular-nums">
                                  คืนแล้ว {formatBaht(tx.repaidAmount)} บ.
                                </p>
                              )}
                              {tx.repaymentMethod === 'ผ้าไหมทอเสร็จ' && (
                                <p className="text-[#88294B] font-medium">
                                  คืนเป็นผ้าไหมทอเสร็จ
                                  {tx.repaidFabricDetail
                                    ? `: ${tx.repaidFabricDetail}`
                                    : ''}
                                </p>
                              )}
                              {tx.repaymentMethod === 'เส้นไหม' &&
                                tx.repaidWeightKg > 0 && (
                                  <p className="font-mono tabular-nums">
                                    คืนเส้นไหม {tx.repaidWeightKg.toFixed(1)} กก.
                                  </p>
                                )}
                            </div>
                          )}
                      </td>
                      <td className="px-4 py-3 text-right align-top">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {isLoanPending && userRole === 'COMMITTEE' && (
                            <button
                              type="button"
                              onClick={() => {
                                const remainingBaht = Math.max(
                                  0,
                                  tx.totalValue - tx.repaidAmount
                                );
                                const remainingKg = Math.max(
                                  0,
                                  Number((tx.weightKg - tx.repaidWeightKg).toFixed(2))
                                );
                                const defaultMethod: RepaymentMethod =
                                  tx.subType.includes('ผ้าไหมทอเสร็จ')
                                    ? 'ผ้าไหมทอเสร็จ'
                                    : tx.subType.includes('คืนเป็นเส้นไหม')
                                    ? 'เส้นไหม'
                                    : 'เงินสด/โอน';
                                setRepayTx(tx);
                                setRepayMethod(defaultMethod);
                                setRepayAmountInput(remainingBaht);
                                setRepayWeightInput(
                                  defaultMethod === 'เส้นไหม' ? remainingKg : 0
                                );
                                setRepayFabricName('ผ้าขิดสลับหมี่ ลายบัวลุ่มภู');
                                setRepayFabricPieces(1);
                                setRepayFabricMeters(2);
                                setRepayMarkSettled(true);
                              }}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-900 hover:bg-emerald-100 whitespace-nowrap"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              รับคืน
                            </button>
                          )}
                          {!isVoided && userRole === 'COMMITTEE' && onVoidTransaction && (
                            <button
                              type="button"
                              onClick={() => {
                                setVoidTargetTx(tx);
                                setVoidReasonInput('');
                              }}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                              title="ยกเลิกรายการที่คีย์ผิดและปรับสต็อกอัตโนมัติ"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              ยกเลิก
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onPrintReceipt(tx)}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            ใบเสร็จ
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Transaction Modal */}
      {isCreateModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-stone-900/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="my-auto w-full max-w-2xl rounded-xl border border-stone-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-stone-200 pb-4">
              <div>
                <h3 className="text-lg font-semibold text-stone-900">
                  บันทึกรายการรับฝาก / เบิกยืมเส้นไหม
                </h3>
                <p className="text-xs text-stone-500">
                  ระบบดึงราคากลางและคำนวณมูลค่าอัตโนมัติ พร้อมปรับปรุงยอดคลังทันที
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseCreateModal}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="mt-5 space-y-4">
              {/* Inbound / Outbound toggle */}
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-stone-100 p-1">
                <button
                  type="button"
                  onClick={() => handleSwitchTxType('INBOUND')}
                  className={`min-h-[40px] rounded-md text-sm font-medium transition-colors ${
                    txType === 'INBOUND'
                      ? 'bg-white text-emerald-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  รับฝาก / รับซื้อเข้าคลัง
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchTxType('OUTBOUND')}
                  className={`min-h-[40px] rounded-md text-sm font-medium transition-colors ${
                    txType === 'OUTBOUND'
                      ? 'bg-white text-amber-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  เบิกถอน / ขายออก / ยืมทอ
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    รูปแบบการทำรายการ
                  </label>
                  <select
                    value={subType}
                    onChange={(e) =>
                      setSubType(e.target.value as TransactionSubType)
                    }
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  >
                    {(txType === 'INBOUND'
                      ? INBOUND_SUBTYPES
                      : OUTBOUND_SUBTYPES
                    ).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    วันที่ทำรายการ
                  </label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setTxDate(nextDate);
                      setIsLotNoCustom(false);
                      setIsPeriodCustom(false);
                      setLotNoInput(generateNextLotNo(nextDate, data.lots));
                      setProductionPeriod(formatThaiProductionPeriod(nextDate));
                    }}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-300 px-3 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-stone-700">
                      {txType === 'INBOUND'
                        ? 'เกษตรกรผู้นำส่ง'
                        : 'ผู้เบิก / กลุ่มทอผ้า'}
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsMemberQrOpen(true)}
                      disabled={data.members.length === 0}
                      className="inline-flex items-center gap-1 rounded-md border border-[#D9CEB8] bg-[#FCF9F2] px-2 py-0.5 text-[11px] font-medium text-[#1B365D] hover:bg-[#F3ECE0] disabled:opacity-50 transition-colors"
                    >
                      <QrCode className="h-3 w-3 text-[#B87A14]" />
                      สแกน QR
                    </button>
                  </div>
                  {data.members.length > 0 && (
                    <div className="relative mt-1">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                      <input
                        type="text"
                        value={memberQuickQuery}
                        onChange={(e) => {
                          const val = e.target.value;
                          setMemberQuickQuery(val);
                          const matched = resolveMemberFromQrPayload(
                            val,
                            data.members
                          );
                          if (matched) {
                            setMemberId(matched.id);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const matched = resolveMemberFromQrPayload(
                              memberQuickQuery,
                              data.members
                            );
                            if (matched) {
                              setMemberId(matched.id);
                              setMemberQuickQuery('');
                            }
                          }
                        }}
                        placeholder="ค้นหาเร็วด้วยรหัส ชื่อ หรือยิง QR..."
                        className="min-h-[34px] w-full rounded-lg border border-stone-300 bg-[#FCF9F2]/60 pl-8 pr-7 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#1B365D] focus:bg-white focus:outline-none"
                      />
                      {memberQuickQuery && (
                        <button
                          type="button"
                          onClick={() => setMemberQuickQuery('')}
                          aria-label="ล้างคำค้นหาสมาชิก"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                  <select
                    value={memberId}
                    onChange={(e) => setMemberId(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  >
                    {data.members.length === 0 ? (
                      <option value="">-- ยังไม่มีข้อมูลสมาชิกในระบบ --</option>
                    ) : filteredMemberOptions.length === 0 ? (
                      <option value="">
                        -- ไม่พบสมาชิกที่ตรงกับ &ldquo;{memberQuickQuery}&rdquo; --
                      </option>
                    ) : (
                      filteredMemberOptions.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.memberCode} - {m.fullName}
                        </option>
                      ))
                    )}
                  </select>
                  {data.members.length === 0 && (
                    <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                      <span>ยังไม่มีสมาชิก กรุณาขึ้นทะเบียนสมาชิกก่อน</span>
                      {onGoToMembers && (
                        <button
                          type="button"
                          onClick={() => {
                            onCloseCreateModal();
                            onGoToMembers();
                          }}
                          className="font-semibold text-[#1B365D] underline shrink-0"
                        >
                          ไปหน้าสมาชิก
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    ประเภทและเกรดเส้นไหม
                  </label>
                  <select
                    value={productId}
                    onChange={(e) => {
                      setProductId(e.target.value);
                      setCustomUnitPrice(null);
                      setSelectedLotId('');
                    }}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  >
                    {data.products.length === 0 ? (
                      <option value="">-- ยังไม่มีประเภทและเกรดเส้นไหม --</option>
                    ) : (
                      data.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.processStatus})
                        </option>
                      ))
                    )}
                  </select>
                  {data.products.length === 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                      <span>ยังไม่มีข้อมูลประเภท/เกรดเส้นไหม</span>
                      <div className="flex items-center gap-2">
                        {onSeedStandardProducts && (
                          <button
                            type="button"
                            onClick={onSeedStandardProducts}
                            className="inline-flex items-center gap-1 rounded-md bg-[#1B365D] px-2 py-0.5 font-semibold text-white hover:bg-[#142947]"
                          >
                            <Sparkles className="h-3 w-3 text-[#F4D58D]" />
                            โหลดมาตรฐาน 6 เกรด
                          </button>
                        )}
                        {onGoToInventoryCatalog && (
                          <button
                            type="button"
                            onClick={() => {
                              onCloseCreateModal();
                              onGoToInventoryCatalog();
                            }}
                            className="font-semibold text-[#1B365D] underline"
                          >
                            เพิ่มเอง
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Weight & Pricing */}
              <div className="grid grid-cols-1 gap-4 rounded-lg border border-stone-200 bg-[#FAF9F6] p-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    น้ำหนัก (กิโลกรัม)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={wholeKg}
                    onChange={(e) => setWholeKg(Number(e.target.value))}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-300 bg-white px-3 font-mono text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    เศษ (ขีด: 0 - 9)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={9}
                    step={1}
                    value={kheed}
                    onChange={(e) =>
                      setKheed(Math.min(9, Math.max(0, Number(e.target.value))))
                    }
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-300 bg-white px-3 font-mono text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    ราคาต่อ กก. (บาท)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={effectiveUnitPrice}
                    onChange={(e) =>
                      setCustomUnitPrice(Number(e.target.value))
                    }
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-300 bg-white px-3 font-mono text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-3">
                  <span className="text-xs text-stone-600">
                    รวมน้ำหนักสุทธิ{' '}
                    <strong className="font-mono text-stone-900">
                      {totalWeightKg.toFixed(1)} กก.
                    </strong>{' '}
                    ({formatKgAndKheed(totalWeightKg)})
                  </span>
                  <span className="text-sm font-semibold text-stone-900">
                    มูลค่ารวม:{' '}
                    <span className="font-mono text-lg text-[#1B365D] tabular-nums">
                      {formatBaht(computedTotalValue)} บาท
                    </span>
                  </span>
                </div>
              </div>

              {/* Lot Details */}
              {txType === 'INBOUND' ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <label className="block text-xs font-medium text-stone-700">
                        รหัสล็อต (Batch/Lot No.)
                      </label>
                      {isLotNoCustom && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsLotNoCustom(false);
                            setLotNoInput(generateNextLotNo(txDate, data.lots));
                          }}
                          className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#1B365D] hover:underline"
                          title="รีเซ็ตกลับเป็นรหัสล็อตอัตโนมัติตามวันที่"
                        >
                          <RotateCcw className="h-3 w-3" />
                          รันอัตโนมัติ
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={lotNoInput}
                      onChange={(e) => {
                        setIsLotNoCustom(true);
                        setLotNoInput(e.target.value);
                      }}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-300 px-3 font-mono text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      จุดจัดเก็บในคลัง
                    </label>
                    <input
                      type="text"
                      value={storageLocation}
                      onChange={(e) => {
                        setIsStorageLocationCustom(true);
                        setStorageLocation(e.target.value);
                      }}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-300 px-3 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      เดือน/ปีที่ผลิต (Traceability)
                    </label>
                    <input
                      type="text"
                      value={productionPeriod}
                      onChange={(e) => {
                        setIsPeriodCustom(true);
                        setProductionPeriod(e.target.value);
                      }}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-300 px-3 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3 flex items-center gap-2">
                    <input
                      id="gi-check"
                      type="checkbox"
                      checked={giCertified}
                      onChange={(e) => setGiCertified(e.target.checked)}
                      className="h-4 w-4 rounded border-stone-300"
                    />
                    <label
                      htmlFor="gi-check"
                      className="text-xs font-medium text-stone-700"
                    >
                      ผ่านเกณฑ์ตรวจสอบย้อนกลับเพื่อขอรับรองมาตรฐาน GI / ตรานกยูงพระราชทาน
                    </label>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      ตัดสต็อกจากล็อต (แนะนำล็อตเก่าสุดก่อน)
                    </label>
                    <select
                      value={activeOutboundLot?.id || ''}
                      onChange={(e) => setSelectedLotId(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900"
                    >
                      {availableLotsForProduct.length === 0 ? (
                        <option value="">-- ไม่มีสต็อกในคลัง --</option>
                      ) : (
                        availableLotsForProduct.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.lotNo} (เหลือ {l.remainingWeightKg.toFixed(1)} กก. ·{' '}
                            {l.storageLocation})
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  {subType.startsWith('ยืมวัตถุดิบ') && (
                    <div>
                      <label className="block text-xs font-medium text-stone-700">
                        กำหนดวันส่งคืน
                      </label>
                      <input
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-300 px-3 text-sm text-stone-900"
                      />
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-stone-700">
                  หมายเหตุเพิ่มเติม (ถ้ามี)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="เช่น ความชื้นปกติ, ออเดอร์ผ้าลายขิด..."
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-3 text-sm text-stone-900"
                />
              </div>

              {formError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-stone-200 pt-4">
                <button
                  type="button"
                  onClick={onCloseCreateModal}
                  className="min-h-[42px] rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-lg bg-[#1E3A5F] px-5 py-2 text-sm font-medium text-white hover:bg-[#142947]"
                >
                  บันทึกรายการและปรับสต็อก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <MemberQrScannerModal
        isOpen={isMemberQrOpen}
        members={data.members}
        onSelectMember={(member) => {
          setMemberId(member.id);
          setMemberQuickQuery('');
        }}
        onClose={() => setIsMemberQrOpen(false)}
      />

      {/* Repayment Recording Modal */}
      {repayTx && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-stone-900/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="my-auto w-full max-w-lg rounded-2xl border border-[#E6DEC8] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-2 border-b border-[#E6DEC8] pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#1B365D]">
                  บันทึกการชำระคืน / ส่งคืนวัตถุดิบหรือผ้าไหมทอเสร็จ
                </h3>
                <p className="mt-1 text-xs text-stone-500">
                  เลขที่ {repayTx.receiptNo} · ยอดเดิม {formatBaht(repayTx.totalValue)}{' '}
                  บาท ({repayTx.weightKg} กก.) · คงค้าง{' '}
                  {formatBaht(Math.max(0, repayTx.totalValue - repayTx.repaidAmount))} บาท
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRepayTx(null)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 shrink-0"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Repayment Method Selector */}
            <div className="mt-4">
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                รูปแบบการรับชำระคืนครั้งนี้
              </label>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F4EFE4] p-1">
                {(
                  [
                    { id: 'เงินสด/โอน', label: 'เงินสด / โอน' },
                    { id: 'เส้นไหม', label: 'เส้นไหม' },
                    { id: 'ผ้าไหมทอเสร็จ', label: 'ผ้าไหมทอเสร็จ' },
                  ] as Array<{ id: RepaymentMethod; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setRepayMethod(opt.id);
                      if (opt.id === 'เส้นไหม' && repayWeightInput === 0) {
                        setRepayWeightInput(
                          Math.max(
                            0,
                            Number((repayTx.weightKg - repayTx.repaidWeightKg).toFixed(2))
                          )
                        );
                      } else if (opt.id === 'เงินสด/โอน') {
                        setRepayWeightInput(0);
                      }
                    }}
                    className={`min-h-[36px] rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      repayMethod === opt.id
                        ? 'bg-white text-[#1B365D] shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {repayMethod === 'ผ้าไหมทอเสร็จ' && (
                <div className="space-y-3 rounded-xl border border-[#E6DEC8] bg-[#FCF9F2] p-3.5">
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      ชนิด / ลายผ้าไหมทอเสร็จที่นำมาส่งคืน
                    </label>
                    <input
                      type="text"
                      value={repayFabricName}
                      onChange={(e) => setRepayFabricName(e.target.value)}
                      placeholder="เช่น ผ้าขิดสลับหมี่ ลายบัวลุ่มภู, ผ้าขิดลายขอหนองบัวลำภู..."
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D9CEB8] bg-white px-3 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
                    />
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {[
                        'ผ้าขิดสลับหมี่ ลายบัวลุ่มภู',
                        'ผ้าขิดลายขอหนองบัวลำภู',
                        'ผ้าไหมลายขิดดอกบัวหลวง',
                        'ผ้าไหมมัดหมี่',
                      ].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setRepayFabricName(preset)}
                          className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                            repayFabricName === preset
                              ? 'border-[#1B365D] bg-[#1B365D] text-white'
                              : 'border-[#D9CEB8] bg-white text-stone-600 hover:bg-[#F3ECE0]'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700">
                        จำนวนผืน
                      </label>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={repayFabricPieces}
                        onChange={(e) =>
                          setRepayFabricPieces(Math.max(1, Number(e.target.value) || 1))
                        }
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D9CEB8] bg-white px-3 font-mono text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700">
                        ความยาวรวม (เมตร)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={repayFabricMeters}
                        onChange={(e) =>
                          setRepayFabricMeters(Math.max(0, Number(e.target.value) || 0))
                        }
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D9CEB8] bg-white px-3 font-mono text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-stone-700">
                  {repayMethod === 'ผ้าไหมทอเสร็จ'
                    ? 'มูลค่าประเมินผ้าไหมที่ตกลงรับคืน (บาท)'
                    : repayMethod === 'เส้นไหม'
                    ? 'มูลค่าเทียบเท่ายอดค้างที่หักลบ (บาท)'
                    : 'จำนวนเงินที่รับชำระเพิ่ม (บาท)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={repayAmountInput}
                  onChange={(e) => setRepayAmountInput(Number(e.target.value))}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-300 px-3 font-mono text-sm focus:border-[#1B365D] focus:outline-none"
                />
              </div>

              {(repayMethod === 'เส้นไหม' || repayMethod === 'ผ้าไหมทอเสร็จ') && (
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    {repayMethod === 'ผ้าไหมทอเสร็จ'
                      ? 'น้ำหนักผ้าไหมอ้างอิง (กก. · ถ้ามีชั่งน้ำหนัก)'
                      : 'น้ำหนักเส้นไหมที่นำมาคืน (กก.)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={repayWeightInput}
                    onChange={(e) =>
                      setRepayWeightInput(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-300 px-3 font-mono text-sm focus:border-[#1B365D] focus:outline-none"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 pt-1 text-xs font-medium text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={repayMarkSettled}
                  onChange={(e) => setRepayMarkSettled(e.target.checked)}
                  className="h-4 w-4 rounded border-stone-300 accent-[#1B365D]"
                />
                <span>ปิดยอดสัญญานี้เป็น &ldquo;ชำระคืนแล้ว&rdquo; ทันที</span>
              </label>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRepayTx(null)}
                className="min-h-[40px] rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={() => {
                  const fabricSummary =
                    repayMethod === 'ผ้าไหมทอเสร็จ'
                      ? `${repayFabricName.trim() || 'ผ้าไหมทอเสร็จ'} ${repayFabricPieces} ผืน${
                          repayFabricMeters > 0 ? ` (${repayFabricMeters} เมตร)` : ''
                        }`
                      : undefined;
                  onRecordRepayment(
                    repayTx.id,
                    repayAmountInput,
                    repayWeightInput,
                    repayMarkSettled,
                    {
                      method: repayMethod,
                      fabricDetail: fabricSummary,
                    }
                  );
                  setRepayTx(null);
                }}
                className="min-h-[40px] rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white hover:bg-[#142947]"
              >
                {repayMarkSettled ? 'ยืนยันบันทึกชำระคืนครบแล้ว' : 'บันทึกชำระคืนบางส่วน'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Void Transaction Modal */}
      {voidTargetTx && onVoidTransaction && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-stone-900/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="my-auto w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-2 border-b border-stone-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-red-800">
                  ยกเลิกรายการ {voidTargetTx.receiptNo}?
                </h3>
                <p className="mt-0.5 text-xs text-stone-600">
                  {voidTargetTx.subType} · {voidTargetTx.weightKg.toFixed(1)} กก. · ล็อต{' '}
                  {voidTargetTx.lotNo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVoidTargetTx(null)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 shrink-0"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 leading-relaxed">
                เมื่อยกเลิกรายการแล้ว ระบบจะปรับคืน/หักสต็อกในล็อต{' '}
                <strong>{voidTargetTx.lotNo}</strong> ให้อัตโนมัติ และไม่นำรายการนี้ไปคำนวณในรายงานหรือยอดบัญชี
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  สาเหตุการยกเลิก (ระบุเพื่อบันทึกตรวจสอบ)
                </label>
                <input
                  type="text"
                  value={voidReasonInput}
                  onChange={(e) => setVoidReasonInput(e.target.value)}
                  placeholder="เช่น คีย์น้ำหนักผิด, เลือกรายชื่อสมาชิกผิด..."
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-3 text-sm focus:border-red-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-stone-200 pt-4">
              <button
                type="button"
                onClick={() => setVoidTargetTx(null)}
                className="min-h-[40px] rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                ปิด
              </button>
              <button
                type="button"
                onClick={() => {
                  onVoidTransaction(
                    voidTargetTx.id,
                    voidReasonInput.trim() || 'ยกเลิกรายการโดยกรรมการคลัง'
                  );
                  setVoidTargetTx(null);
                }}
                className="min-h-[40px] rounded-lg bg-red-700 px-4 py-2 text-xs font-medium text-white hover:bg-red-800"
              >
                ยืนยันยกเลิกรายการและปรับสต็อก
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

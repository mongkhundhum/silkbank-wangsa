import React, { useMemo, useState } from 'react';
import {
  PackagePlus,
  Pencil,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  AdjustmentReason,
  ProcessStatus,
  QualityGrade,
  SilkBankData,
  SilkCategory,
  SilkProduct,
  StockAdjustment,
  StorageLot,
  ThreadType,
  UserRole,
} from '../types/silkBank';
import { STANDARD_SILK_PRODUCTS } from '../data/wangHinSaSeed';
import {
  computeProductInventory,
  daysBetween,
  formatBaht,
  formatKgAndKheed,
  formatThaiDate,
} from '../utils/analytics';

interface InventoryViewProps {
  data: SilkBankData;
  userRole: UserRole;
  initialSubTab?: 'BALANCE' | 'LOTS' | 'ADJUSTMENTS' | 'CATALOG';
  onAdjustStock: (adjustment: StockAdjustment, updatedLot: StorageLot) => void;
  onUpdateProductPrice: (
    productId: string,
    buyPrice: number,
    sellPrice: number,
    marketRefPrice?: number
  ) => void;
  onAddProduct: (product: SilkProduct) => void;
  onUpdateProduct: (product: SilkProduct) => void;
  onDeleteProduct: (productId: string) => void;
  onSeedStandardProducts: () => void;
  onGoToTransactions?: () => void;
}

const SILK_CATEGORIES: SilkCategory[] = [
  'ไหมไทยพื้นบ้าน',
  'ไหมลูกผสม',
  'ไหมอุตสาหกรรม',
];

const THREAD_TYPES: ThreadType[] = [
  'ไหมน้อย',
  'ไหมสาวเลย',
  'ไหมลืบ',
  'ไหมหลืบ',
];

const QUALITY_GRADES: QualityGrade[] = [
  'ตรานกยูงพระราชทาน สีทอง',
  'ตรานกยูงพระราชทาน สีน้ำเงิน',
  'ตรานกยูงพระราชทาน สีเขียว',
  'ตรานกยูงพระราชทาน สีน้ำเงินเข้ม',
  'เกรด A',
  'เกรด B',
  'เกรด C',
];

const PROCESS_STATUSES: ProcessStatus[] = [
  'เส้นดิบ',
  'ฟอกกาวแล้ว',
  'ย้อมสีธรรมชาติ',
  'ย้อมสีเคมี',
];

export const InventoryView: React.FC<InventoryViewProps> = ({
  data,
  userRole,
  initialSubTab,
  onAdjustStock,
  onUpdateProductPrice,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onSeedStandardProducts,
  onGoToTransactions,
}) => {
  const [subTab, setSubTab] = useState<'BALANCE' | 'LOTS' | 'ADJUSTMENTS' | 'CATALOG'>(
    initialSubTab || 'BALANCE'
  );
  const activeSubTab =
    subTab === 'CATALOG' && userRole !== 'COMMITTEE' ? 'BALANCE' : subTab;

  const [adjustingLot, setAdjustingLot] = useState<StorageLot | null>(null);
  const [reason, setReason] = useState<AdjustmentReason>('ความชื้นลดลง/น้ำหนักระเหย');
  const [deltaKg, setDeltaKg] = useState<number>(-0.2);
  const [newLocation, setNewLocation] = useState('');
  const [adjNotes, setAdjNotes] = useState('');

  // Quick price-only modal (retained for quick edits)
  const [editingProd, setEditingProd] = useState<SilkProduct | null>(null);
  const [buyInput, setBuyInput] = useState(0);
  const [sellInput, setSellInput] = useState(0);
  const [marketInput, setMarketInput] = useState(0);

  // Full Create / Edit Silk Product Modal (Admin Only)
  const [isProductFormOpen, setIsProductFormOpen] = useState(false);
  const [editingFullProd, setEditingFullProd] = useState<SilkProduct | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodCategory, setProdCategory] = useState<SilkCategory>('ไหมไทยพื้นบ้าน');
  const [prodThreadType, setProdThreadType] = useState<ThreadType>('ไหมน้อย');
  const [prodQualityGrade, setProdQualityGrade] = useState<QualityGrade>(
    'ตรานกยูงพระราชทาน สีทอง'
  );
  const [prodProcessStatus, setProdProcessStatus] =
    useState<ProcessStatus>('เส้นดิบ');
  const [prodBuyPrice, setProdBuyPrice] = useState<number>(3000);
  const [prodSellPrice, setProdSellPrice] = useState<number>(3250);
  const [prodMarketPrice, setProdMarketPrice] = useState<number>(3800);
  const [prodMinStock, setProdMinStock] = useState<number>(10);
  const [prodMaxStock, setProdMaxStock] = useState<number>(50);
  const [prodFormError, setProdFormError] = useState('');

  const inventorySummary = useMemo(() => computeProductInventory(data), [data]);

  const missingStandardCount = useMemo(() => {
    const existingIds = new Set(data.products.map((p) => p.id));
    const existingSkus = new Set(data.products.map((p) => p.skuCode));
    return STANDARD_SILK_PRODUCTS.filter(
      (sp) => !existingIds.has(sp.id) && !existingSkus.has(sp.skuCode)
    ).length;
  }, [data.products]);

  const openCreateProductModal = () => {
    const nextIdx = data.products.length + 1;
    setEditingFullProd(null);
    setProdName('');
    setProdSku(`SLK-CUSTOM-${String(nextIdx).padStart(3, '0')}`);
    setProdCategory('ไหมไทยพื้นบ้าน');
    setProdThreadType('ไหมน้อย');
    setProdQualityGrade('ตรานกยูงพระราชทาน สีทอง');
    setProdProcessStatus('เส้นดิบ');
    setProdBuyPrice(3000);
    setProdSellPrice(3250);
    setProdMarketPrice(3800);
    setProdMinStock(10);
    setProdMaxStock(50);
    setProdFormError('');
    setIsProductFormOpen(true);
  };

  const openEditFullProductModal = (prod: SilkProduct) => {
    setEditingFullProd(prod);
    setProdName(prod.name);
    setProdSku(prod.skuCode);
    setProdCategory(prod.silkCategory);
    setProdThreadType(prod.threadType);
    setProdQualityGrade(prod.qualityGrade);
    setProdProcessStatus(prod.processStatus);
    setProdBuyPrice(prod.standardBuyPricePerKg);
    setProdSellPrice(prod.standardSellPricePerKg);
    setProdMarketPrice(prod.marketReferencePricePerKg);
    setProdMinStock(prod.minStockKg);
    setProdMaxStock(prod.maxStockKg);
    setProdFormError('');
    setIsProductFormOpen(true);
  };

  const handleSubmitProductForm = (e: React.FormEvent) => {
    e.preventDefault();
    setProdFormError('');
    if (!prodName.trim()) {
      setProdFormError('กรุณาระบุชื่อรายการประเภทและเส้นไหม');
      return;
    }
    if (!prodSku.trim()) {
      setProdFormError('กรุณาระบุรหัส SKU');
      return;
    }
    const payload: SilkProduct = {
      id: editingFullProd ? editingFullProd.id : `prod-${Date.now()}`,
      skuCode: prodSku.trim().toUpperCase(),
      name: prodName.trim(),
      silkCategory: prodCategory,
      threadType: prodThreadType,
      qualityGrade: prodQualityGrade,
      processStatus: prodProcessStatus,
      standardBuyPricePerKg: Math.max(0, Number(prodBuyPrice) || 0),
      standardSellPricePerKg: Math.max(0, Number(prodSellPrice) || 0),
      marketReferencePricePerKg: Math.max(0, Number(prodMarketPrice) || 0),
      minStockKg: Math.max(0, Number(prodMinStock) || 0),
      maxStockKg: Math.max(Math.max(0, Number(prodMinStock) || 0), Number(prodMaxStock) || 0),
    };
    if (editingFullProd) {
      onUpdateProduct(payload);
    } else {
      onAddProduct(payload);
    }
    setIsProductFormOpen(false);
  };

  const handleOpenAdjust = (lot: StorageLot) => {
    setAdjustingLot(lot);
    setNewLocation(lot.storageLocation);
    setDeltaKg(0);
    setAdjNotes('');
  };

  const handleConfirmAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingLot) return;
    const nextRemaining = Math.max(
      0,
      Number((adjustingLot.remainingWeightKg + deltaKg).toFixed(2))
    );
    const updatedLot: StorageLot = {
      ...adjustingLot,
      remainingWeightKg: nextRemaining,
      storageLocation: newLocation.trim() || adjustingLot.storageLocation,
      status:
        nextRemaining === 0
          ? 'หมดล็อต'
          : reason === 'เส้นไหมชำรุด/ขึ้นรา'
          ? 'กักกันตรวจสอบ'
          : adjustingLot.status,
    };
    const adj: StockAdjustment = {
      id: `adj-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      lotId: adjustingLot.id,
      lotNo: adjustingLot.lotNo,
      productId: adjustingLot.productId,
      reason,
      deltaWeightKg: deltaKg,
      previousLocation: adjustingLot.storageLocation,
      newLocation: updatedLot.storageLocation,
      recordedBy: 'กรรมการคลัง (ระบบ)',
      notes: adjNotes || reason,
    };
    onAdjustStock(adj, updatedLot);
    setAdjustingLot(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-stone-900">
            {userRole === 'COMMITTEE'
              ? 'คลังเส้นไหม ล็อตจัดเก็บ ประเภท เกรด & ราคาประเมิน'
              : 'คลังเส้นไหมและล็อตจัดเก็บ'}
          </h2>
          <p className="text-xs text-stone-500">
            ตรวจสอบยอดคงเหลือแบบเรียลไทม์ อายุการเก็บรักษาล็อต
            และจัดการประเภท เกรดเส้นไหม และราคาประเมิน
          </p>
        </div>

        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[#F4EFE4] p-1">
          {[
            { id: 'BALANCE', label: 'ยอดคงเหลือตามเกรด', adminOnly: false },
            { id: 'LOTS', label: 'คลังจัดเก็บ & อายุล็อต', adminOnly: false },
            { id: 'ADJUSTMENTS', label: 'ประวัติปรับปรุงสต็อก', adminOnly: false },
            { id: 'CATALOG', label: 'ประเภท เกรด & ราคาประเมิน', adminOnly: true },
          ]
            .filter((tab) => !tab.adminOnly || userRole === 'COMMITTEE')
            .map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id as typeof subTab)}
                className={`min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeSubTab === tab.id
                    ? 'bg-white text-[#1B365D] shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
        </div>
      </div>

      {/* Tab 1: Inventory Balance */}
      {activeSubTab === 'BALANCE' && (
        <div className="overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white shadow-2xs">
          <div className="silk-khit-trim" aria-hidden="true" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E6DEC8] bg-[#FCF9F2] text-xs font-semibold text-[#1B365D]">
                  <th className="px-4 py-3">รหัส / รายการเส้นไหม</th>
                  <th className="px-4 py-3">ประเภท / ชนิดเส้น / สถานะ</th>
                  <th className="px-4 py-3">เกรดคุณภาพ</th>
                  <th className="px-4 py-3 text-right">คงเหลือ (กก.)</th>
                  <th className="px-4 py-3 text-right">เกณฑ์คลัง (Min-Max)</th>
                  <th className="px-4 py-3">สถานะสต็อก</th>
                  <th className="px-4 py-3 text-right">มูลค่าคงคลัง</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {inventorySummary.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center">
                      <p className="text-sm font-medium text-stone-700">
                        ยังไม่มีข้อมูลประเภท เกรด และชนิดเส้นไหมในระบบ
                      </p>
                      <p className="mt-1 text-xs text-stone-500">
                        {userRole === 'COMMITTEE'
                          ? 'กรุณาเพิ่มรายการประเภท/เกรดเส้นไหมเอง หรือโหลดมาตรฐานเส้นไหม 6 เกรดของกรมหม่อนไหมเพื่อเริ่มรับฝากและเบิกจ่าย'
                          : 'กรุณาติดต่อกรรมการกลุ่มเพื่อเพิ่มข้อมูลประเภทและเกรดเส้นไหมในระบบ'}
                      </p>
                      {userRole === 'COMMITTEE' && (
                        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={onSeedStandardProducts}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-medium text-white hover:bg-[#142947]"
                          >
                            <Sparkles className="h-3.5 w-3.5 text-[#F4D58D]" />
                            โหลดมาตรฐานเส้นไหม 6 เกรด (กรมหม่อนไหม)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSubTab('CATALOG');
                              openCreateProductModal();
                            }}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D9CEB8] bg-white px-4 py-2 text-xs font-medium text-[#1B365D] hover:bg-[#FCF9F2]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            เพิ่มประเภท/เกรดเส้นไหมเอง
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ) : (
                  inventorySummary.map(
                    ({ product, totalKg, totalValue, lotCount, stockStatus }) => (
                      <tr key={product.id} className="hover:bg-stone-50/70">
                        <td className="px-4 py-3 align-top">
                          <p className="font-medium text-stone-900">
                            {product.name}
                          </p>
                          <p className="font-mono text-xs text-stone-500">
                            {product.skuCode} · {lotCount} ล็อต
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top text-xs text-stone-600">
                          <p>{product.silkCategory}</p>
                          <p>
                            {product.threadType} · {product.processStatus}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top text-xs font-medium text-stone-800">
                          {product.qualityGrade}
                        </td>
                        <td className="px-4 py-3 text-right align-top">
                          <p className="font-mono font-semibold text-stone-900 tabular-nums">
                            {totalKg.toFixed(1)} กก.
                          </p>
                          <p className="text-xs text-stone-500">
                            {formatKgAndKheed(totalKg)}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right align-top font-mono text-xs text-stone-500 tabular-nums">
                          {product.minStockKg} - {product.maxStockKg} กก.
                        </td>
                        <td className="px-4 py-3 align-top text-xs font-semibold">
                          {stockStatus === 'LOW' ? (
                            <span className="text-red-700">ต่ำกว่าเกณฑ์</span>
                          ) : stockStatus === 'OVER' ? (
                            <span className="text-amber-800">ล้นคลัง</span>
                          ) : (
                            <span className="text-emerald-800">ปกติ</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right align-top font-mono font-semibold text-stone-900 tabular-nums">
                          {formatBaht(totalValue)} บาท
                        </td>
                      </tr>
                    )
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Storage Lots & Aging */}
      {activeSubTab === 'LOTS' && (
        <div className="overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E6DEC8] bg-[#FCF9F2] text-xs font-semibold text-stone-600">
                  <th className="px-4 py-3">Batch / Lot No.</th>
                  <th className="px-4 py-3">เส้นไหม & จุดจัดเก็บ</th>
                  <th className="px-4 py-3">ผู้ผลิต (Traceability)</th>
                  <th className="px-4 py-3">วันรับเข้า / อายุเก็บ</th>
                  <th className="px-4 py-3 text-right">ตั้งต้น / คงเหลือ</th>
                  <th className="px-4 py-3">สถานะ</th>
                  {userRole === 'COMMITTEE' && (
                    <th className="px-4 py-3 text-right">ปรับปรุง</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.lots.length === 0 ? (
                  <tr>
                    <td
                      colSpan={userRole === 'COMMITTEE' ? 7 : 6}
                      className="px-4 py-12 text-center"
                    >
                      <p className="text-sm font-medium text-stone-700">
                        ยังไม่มีล็อตเส้นไหมในคลังจัดเก็บ
                      </p>
                      <p className="mt-1 text-xs text-stone-500">
                        ล็อตจัดเก็บจะถูกสร้างขึ้นโดยอัตโนมัติเมื่อบันทึกรายการ &quot;รับฝาก / รับซื้อเข้าคลัง&quot; ในเมนู ธุรกรรมรายวัน
                      </p>
                      {userRole === 'COMMITTEE' && onGoToTransactions && (
                        <button
                          type="button"
                          onClick={onGoToTransactions}
                          className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-medium text-white hover:bg-[#142947]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          ไปบันทึกรับฝาก / รับซื้อเข้าคลัง
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  data.lots.map((lot) => {
                    const product = data.products.find(
                      (p) => p.id === lot.productId
                    );
                    const producer = data.members.find(
                      (m) => m.id === lot.producerMemberId
                    );
                    const ageDays = daysBetween(lot.receivedDate);
                    return (
                      <tr key={lot.id} className="hover:bg-stone-50/70">
                        <td className="px-4 py-3 align-top">
                          <p className="font-mono font-semibold text-stone-900">
                            {lot.lotNo}
                          </p>
                          <p className="text-xs text-stone-500">
                            {lot.giCertified ? 'มาตรฐาน GI / นกยูง' : 'มาตรฐานกลุ่ม'}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <p className="font-medium text-stone-900">
                            {product?.name || lot.productId}
                          </p>
                          <p className="text-xs text-stone-500">
                            จุดเก็บ: {lot.storageLocation}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top text-xs">
                          <p className="font-medium text-stone-800">
                            {producer?.fullName || lot.producerMemberId}
                          </p>
                          <p className="text-stone-500">
                            ผลิต {lot.productionPeriod}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top text-xs tabular-nums">
                          <p className="text-stone-700">
                            {formatThaiDate(lot.receivedDate)}
                          </p>
                          <p
                            className={`font-medium ${
                              ageDays >= 365
                                ? 'text-red-700'
                                : ageDays >= 180
                                ? 'text-amber-800'
                                : 'text-stone-500'
                            }`}
                          >
                            เก็บมา {ageDays} วัน
                            {ageDays >= 365
                              ? ' (เกิน 1 ปี)'
                              : ageDays >= 180
                              ? ' (เกิน 6 เดือน)'
                              : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right align-top font-mono tabular-nums">
                          <p className="font-semibold text-stone-900">
                            {lot.remainingWeightKg.toFixed(1)} กก.
                          </p>
                          <p className="text-xs text-stone-400">
                            จาก {lot.initialWeightKg.toFixed(1)} กก.
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top text-xs font-medium text-stone-700">
                          {lot.status}
                        </td>
                        {userRole === 'COMMITTEE' && (
                          <td className="px-4 py-3 text-right align-top">
                            <button
                              type="button"
                              onClick={() => handleOpenAdjust(lot)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" />
                              ปรับปรุงสต็อก
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Stock Adjustments */}
      {activeSubTab === 'ADJUSTMENTS' && (
        <div className="overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E6DEC8] bg-[#FCF9F2] text-xs font-semibold text-stone-600">
                  <th className="px-4 py-3">วันที่</th>
                  <th className="px-4 py-3">ล็อต / เส้นไหม</th>
                  <th className="px-4 py-3">สาเหตุการปรับปรุง</th>
                  <th className="px-4 py-3 text-right">น้ำหนักเปลี่ยน</th>
                  <th className="px-4 py-3">ย้ายจุดจัดเก็บ</th>
                  <th className="px-4 py-3">หมายเหตุ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.adjustments.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-sm text-stone-500"
                    >
                      ยังไม่มีประวัติการปรับปรุงสต็อก (สามารถบันทึกได้เมื่อตรวจนับหรือย้ายจุดเก็บในแท็บ &quot;คลังจัดเก็บ &amp; อายุล็อต&quot;)
                    </td>
                  </tr>
                ) : (
                  data.adjustments.map((adj) => {
                    const prod = data.products.find(
                      (p) => p.id === adj.productId
                    );
                    return (
                      <tr key={adj.id}>
                        <td className="px-4 py-3 text-xs tabular-nums">
                          {formatThaiDate(adj.date)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-mono text-xs font-semibold text-stone-900">
                            {adj.lotNo}
                          </p>
                          <p className="text-xs text-stone-500">{prod?.name}</p>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-stone-800">
                          {adj.reason}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-stone-900">
                          {adj.deltaWeightKg > 0 ? '+' : ''}
                          {adj.deltaWeightKg.toFixed(1)} กก.
                        </td>
                        <td className="px-4 py-3 text-xs text-stone-600">
                          {adj.previousLocation === adj.newLocation
                            ? adj.newLocation
                            : `${adj.previousLocation} → ${adj.newLocation}`}
                        </td>
                        <td className="px-4 py-3 text-xs text-stone-600">
                          {adj.notes}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Silk Categories, Grades & Valuation Price Settings (Admin Only) */}
      {activeSubTab === 'CATALOG' && userRole === 'COMMITTEE' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6DEC8] bg-[#FCF9F2] px-4 py-3.5">
            <div>
              <p className="text-sm font-semibold text-[#1B365D]">
                จัดการประเภท เกรด และราคาประเมินเส้นไหม ({data.products.length} รายการ)
              </p>
              <p className="text-xs text-stone-600">
                รายการทั้งหมดจะถูกนำไปใช้เป็นตัวเลือกในหน้า &quot;ธุรกรรมรายวัน&quot; และบันทึกลงแท็บ ProductCatalog บน Google Sheets
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {missingStandardCount > 0 && (
                <button
                  type="button"
                  onClick={onSeedStandardProducts}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#C68B24]/50 bg-white px-3.5 py-2 text-xs font-medium text-[#92600A] hover:bg-amber-50/70 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#B87A14]" />
                  โหลดมาตรฐาน 6 เกรด (เพิ่ม {missingStandardCount} รายการ)
                </button>
              )}
              <button
                type="button"
                onClick={openCreateProductModal}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#142947] active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <PackagePlus className="h-3.5 w-3.5 text-[#F4D58D]" />
                เพิ่มประเภท/เกรดเส้นไหม
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white shadow-2xs">
            <div className="silk-khit-trim" aria-hidden="true" />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E6DEC8] bg-[#FCF9F2] text-xs font-semibold text-stone-600">
                    <th className="px-4 py-3">รายการเส้นไหม</th>
                    <th className="px-4 py-3">มาตรฐาน / เกรด</th>
                    <th className="px-4 py-3 text-right">ราคาประเมินรับฝาก/ซื้อ (กก.)</th>
                    <th className="px-4 py-3 text-right">ราคาขาย/ยืม (กก.)</th>
                    <th className="px-4 py-3 text-right">ราคาตลาดอ้างอิง</th>
                    <th className="px-4 py-3 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {data.products.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center">
                        <p className="text-sm font-medium text-stone-700">
                          ยังไม่มีข้อมูลประเภท เกรด และเส้นไหมในแค็ตตาล็อก
                        </p>
                        <p className="mt-1 text-xs text-stone-500">
                          กด &quot;โหลดมาตรฐาน 6 เกรด&quot; เพื่อสร้างรายการมาตรฐานกรมหม่อนไหมทันที หรือกด &quot;เพิ่มประเภท/เกรดเส้นไหม&quot; เพื่อกำหนดเอง
                        </p>
                      </td>
                    </tr>
                  ) : (
                    data.products.map((p) => {
                      const isReferenced =
                        data.lots.some((l) => l.productId === p.id) ||
                        data.transactions.some((t) => t.productId === p.id);
                      return (
                        <tr key={p.id} className="hover:bg-[#FCF9F2]/60 transition-colors">
                          <td className="px-4 py-3">
                            <p className="font-medium text-stone-900">{p.name}</p>
                            <p className="text-xs text-stone-500">
                              <span className="font-mono">{p.skuCode}</span> ·{' '}
                              {p.silkCategory} · {p.threadType} · {p.processStatus}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-stone-800">
                            {p.qualityGrade}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {formatBaht(p.standardBuyPricePerKg)} บาท
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-[#1B365D] tabular-nums">
                            {formatBaht(p.standardSellPricePerKg)} บาท
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-stone-500 tabular-nums">
                            {formatBaht(p.marketReferencePricePerKg)} บาท
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditFullProductModal(p)}
                                className="inline-flex items-center gap-1 rounded-xl border border-[#D9CEB8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1B365D] hover:bg-[#F5EFE2] transition-colors whitespace-nowrap"
                              >
                                <Pencil className="h-3 w-3" />
                                แก้ไข
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingProd(p);
                                  setBuyInput(p.standardBuyPricePerKg);
                                  setSellInput(p.standardSellPricePerKg);
                                  setMarketInput(p.marketReferencePricePerKg);
                                }}
                                className="rounded-xl border border-[#D9CEB8] bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-[#F5EFE2] transition-colors whitespace-nowrap"
                              >
                                ราคาด่วน
                              </button>
                              {!isReferenced && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteProduct(p.id)}
                                  className="rounded-xl border border-stone-200 bg-white p-1.5 text-stone-400 hover:border-red-200 hover:bg-red-50 hover:text-red-700 transition-colors"
                                  title="ลบรายการนี้"
                                  aria-label={`ลบ ${p.name}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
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
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjustingLot && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-stone-900/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="my-auto w-full max-w-md rounded-xl border border-[#E6DEC8] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E6DEC8] pb-3">
              <h3 className="text-base font-semibold text-stone-900">
                ปรับปรุงสต็อกล็อต {adjustingLot.lotNo}
              </h3>
              <button
                type="button"
                onClick={() => setAdjustingLot(null)}
                className="rounded-lg p-1 text-stone-400 hover:text-stone-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmAdjust} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  สาเหตุการปรับปรุงสต็อก
                </label>
                <select
                  value={reason}
                  onChange={(e) =>
                    setReason(e.target.value as AdjustmentReason)
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 bg-white px-3 text-sm"
                >
                  <option value="ความชื้นลดลง/น้ำหนักระเหย">
                    ความชื้นลดลง/น้ำหนักระเหย
                  </option>
                  <option value="เส้นไหมชำรุด/ขึ้นรา">
                    เส้นไหมชำรุด/ขึ้นรา
                  </option>
                  <option value="ย้ายจุดจัดเก็บ">ย้ายจุดจัดเก็บ</option>
                  <option value="ตรวจนับสต็อกจริง">ตรวจนับสต็อกจริง</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  น้ำหนักที่เปลี่ยนแปลง (กก.) (ใส่ค่าลบ เช่น -0.3)
                </label>
                <input
                  type="number"
                  step={0.1}
                  value={deltaKg}
                  onChange={(e) => setDeltaKg(Number(e.target.value))}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-3 font-mono text-sm"
                />
                <p className="mt-1 text-xs text-stone-500">
                  คงเหลือเดิม {adjustingLot.remainingWeightKg.toFixed(1)} กก. →{' '}
                  ใหม่{' '}
                  {Math.max(
                    0,
                    adjustingLot.remainingWeightKg + deltaKg
                  ).toFixed(1)}{' '}
                  กก.
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  จุดจัดเก็บใหม่
                </label>
                <input
                  type="text"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  หมายเหตุ
                </label>
                <input
                  type="text"
                  value={adjNotes}
                  onChange={(e) => setAdjNotes(e.target.value)}
                  placeholder="บันทึกรายละเอียดจากการตรวจนับ"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setAdjustingLot(null)}
                  className="min-h-[40px] rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white"
                >
                  บันทึกปรับปรุงสต็อก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Full Create / Edit Silk Product Modal (Admin Only) */}
      {isProductFormOpen && userRole === 'COMMITTEE' && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-stone-900/50 backdrop-blur-[2px] p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="my-auto w-full max-w-xl overflow-hidden rounded-3xl border border-[#E6DEC8] bg-white shadow-2xl">
            <div className="silk-khit-trim" aria-hidden="true" />
            <div className="p-6">
              <div className="flex items-center justify-between border-b border-[#E6DEC8] pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#1B365D]">
                    {editingFullProd
                      ? `แก้ไขประเภท/เกรดเส้นไหม: ${editingFullProd.name}`
                      : 'เพิ่มประเภท เกรด และชนิดเส้นไหมใหม่'}
                  </h3>
                  <p className="text-xs text-stone-500">
                    กำหนดรายละเอียดมาตรฐานและราคากลางสำหรับรับฝาก-เบิกยืม
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsProductFormOpen(false)}
                  className="rounded-lg p-1 text-stone-400 hover:text-stone-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitProductForm} className="mt-4 space-y-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-stone-700">
                      ชื่อรายการเส้นไหม
                    </label>
                    <input
                      type="text"
                      required
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      placeholder="เช่น ไหมน้อยไทยพื้นบ้าน (นกยูงสีทอง)"
                      className="mt-1 min-h-[40px] w-full rounded-xl border border-stone-300 px-3 text-sm focus:border-[#1B365D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      รหัส SKU
                    </label>
                    <input
                      type="text"
                      required
                      value={prodSku}
                      onChange={(e) => setProdSku(e.target.value)}
                      placeholder="SLK-TH-NOI-GOLD"
                      className="mt-1 min-h-[40px] w-full rounded-xl border border-stone-300 px-3 font-mono text-xs uppercase focus:border-[#1B365D] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      ประเภทเส้นไหม
                    </label>
                    <select
                      value={prodCategory}
                      onChange={(e) =>
                        setProdCategory(e.target.value as SilkCategory)
                      }
                      className="mt-1 min-h-[40px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm focus:border-[#1B365D] focus:outline-none"
                    >
                      {SILK_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      ชนิดเส้นไหม
                    </label>
                    <select
                      value={prodThreadType}
                      onChange={(e) =>
                        setProdThreadType(e.target.value as ThreadType)
                      }
                      className="mt-1 min-h-[40px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm focus:border-[#1B365D] focus:outline-none"
                    >
                      {THREAD_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      เกรดคุณภาพ / มาตรฐานตรานกยูง
                    </label>
                    <select
                      value={prodQualityGrade}
                      onChange={(e) =>
                        setProdQualityGrade(e.target.value as QualityGrade)
                      }
                      className="mt-1 min-h-[40px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm focus:border-[#1B365D] focus:outline-none"
                    >
                      {QUALITY_GRADES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      สถานะการแปรรูป
                    </label>
                    <select
                      value={prodProcessStatus}
                      onChange={(e) =>
                        setProdProcessStatus(e.target.value as ProcessStatus)
                      }
                      className="mt-1 min-h-[40px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm focus:border-[#1B365D] focus:outline-none"
                    >
                      {PROCESS_STATUSES.map((ps) => (
                        <option key={ps} value={ps}>
                          {ps}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-2xl border border-[#E6DEC8] bg-[#FCF9F2] p-3.5">
                  <div>
                    <label className="block text-[11px] font-medium text-stone-700">
                      ราคารับฝาก / ซื้อ (บ./กก.)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={10}
                      value={prodBuyPrice}
                      onChange={(e) => setProdBuyPrice(Number(e.target.value))}
                      className="mt-1 min-h-[38px] w-full rounded-xl border border-[#D9CEB8] bg-white px-3 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-stone-700">
                      ราคาจำหน่าย / ยืม (บ./กก.)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={10}
                      value={prodSellPrice}
                      onChange={(e) => setProdSellPrice(Number(e.target.value))}
                      className="mt-1 min-h-[38px] w-full rounded-xl border border-[#D9CEB8] bg-white px-3 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-stone-700">
                      ราคาตลาดอ้างอิง (บ./กก.)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={10}
                      value={prodMarketPrice}
                      onChange={(e) => setProdMarketPrice(Number(e.target.value))}
                      className="mt-1 min-h-[38px] w-full rounded-xl border border-[#D9CEB8] bg-white px-3 font-mono text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      เกณฑ์สต็อกขั้นต่ำ (Min กก.)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={prodMinStock}
                      onChange={(e) => setProdMinStock(Number(e.target.value))}
                      className="mt-1 min-h-[38px] w-full rounded-xl border border-stone-300 px-3 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      เพดานสต็อกสูงสุด (Max กก.)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={prodMaxStock}
                      onChange={(e) => setProdMaxStock(Number(e.target.value))}
                      className="mt-1 min-h-[38px] w-full rounded-xl border border-stone-300 px-3 font-mono text-sm"
                    />
                  </div>
                </div>

                {prodFormError && (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {prodFormError}
                  </p>
                )}

                <div className="flex justify-end gap-2 border-t border-[#E6DEC8] pt-4">
                  <button
                    type="button"
                    onClick={() => setIsProductFormOpen(false)}
                    className="min-h-[40px] rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    className="min-h-[40px] rounded-xl bg-[#1B365D] px-5 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#142947]"
                  >
                    {editingFullProd ? 'บันทึกการแก้ไข' : 'เพิ่มประเภท/เกรดเส้นไหม'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Quick Valuation Price Edit Modal (Admin Only) */}
      {editingProd && userRole === 'COMMITTEE' && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-stone-900/50 backdrop-blur-[2px] p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="my-auto w-full max-w-md overflow-hidden rounded-3xl border border-[#E6DEC8] bg-white shadow-2xl">
            <div className="silk-khit-trim" aria-hidden="true" />
            <div className="p-6">
              <div className="flex items-start justify-between gap-2 border-b border-[#E6DEC8] pb-3">
                <h3 className="text-base font-bold text-[#1B365D]">
                  ตั้งค่าราคาประเมิน: {editingProd.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingProd(null)}
                  className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 shrink-0"
                  aria-label="ปิดหน้าต่าง"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    ราคาประเมินรับฝาก / รับซื้อ (บาท/กก.)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={buyInput}
                    onChange={(e) => setBuyInput(Number(e.target.value))}
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-stone-300 px-3 font-mono text-sm focus:border-[#1B365D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    ราคาจำหน่าย / ยืมวัตถุดิบ (บาท/กก.)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={sellInput}
                    onChange={(e) => setSellInput(Number(e.target.value))}
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-stone-300 px-3 font-mono text-sm focus:border-[#1B365D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    ราคาตลาดอ้างอิง (บาท/กก.)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={marketInput}
                    onChange={(e) => setMarketInput(Number(e.target.value))}
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-stone-300 px-3 font-mono text-sm focus:border-[#1B365D] focus:outline-none"
                  />
                </div>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingProd(null)}
                  className="min-h-[40px] rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateProductPrice(
                      editingProd.id,
                      buyInput,
                      sellInput,
                      marketInput
                    );
                    setEditingProd(null);
                  }}
                  className="min-h-[40px] rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#142947]"
                >
                  บันทึกราคาประเมิน
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


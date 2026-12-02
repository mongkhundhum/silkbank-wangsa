import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Plus, RotateCcw, Sparkles, Tag, X } from 'lucide-react';
import { SilkProduct } from '../types/silkBank';
import { formatBaht } from '../utils/analytics';

interface ValuationPriceModalProps {
  isOpen: boolean;
  products: SilkProduct[];
  onSaveAllPrices: (
    updates: Array<{
      productId: string;
      buyPrice: number;
      sellPrice: number;
      marketRefPrice: number;
    }>
  ) => void;
  onSeedStandardProducts?: () => void;
  onOpenInventoryCatalog?: () => void;
  onClose: () => void;
}

interface DraftPriceRow {
  buyPrice: number;
  sellPrice: number;
  marketRefPrice: number;
}

export const ValuationPriceModal: React.FC<ValuationPriceModalProps> = ({
  isOpen,
  products,
  onSaveAllPrices,
  onSeedStandardProducts,
  onOpenInventoryCatalog,
  onClose,
}) => {
  const [drafts, setDrafts] = useState<Record<string, DraftPriceRow>>({});

  useEffect(() => {
    if (!isOpen) return;
    const initial: Record<string, DraftPriceRow> = {};
    products.forEach((p) => {
      initial[p.id] = {
        buyPrice: p.standardBuyPricePerKg,
        sellPrice: p.standardSellPricePerKg,
        marketRefPrice: p.marketReferencePricePerKg,
      };
    });
    setDrafts(initial);
  }, [isOpen, products]);

  const updateField = (
    productId: string,
    field: keyof DraftPriceRow,
    rawValue: string
  ) => {
    const num = Math.max(0, Number(rawValue) || 0);
    setDrafts((prev) => ({
      ...prev,
      [productId]: {
        ...(prev[productId] || { buyPrice: 0, sellPrice: 0, marketRefPrice: 0 }),
        [field]: num,
      },
    }));
  };

  const handleReset = () => {
    const resetMap: Record<string, DraftPriceRow> = {};
    products.forEach((p) => {
      resetMap[p.id] = {
        buyPrice: p.standardBuyPricePerKg,
        sellPrice: p.standardSellPricePerKg,
        marketRefPrice: p.marketReferencePricePerKg,
      };
    });
    setDrafts(resetMap);
  };

  const changedProducts = products.filter((p) => {
    const d = drafts[p.id];
    if (!d) return false;
    return (
      d.buyPrice !== p.standardBuyPricePerKg ||
      d.sellPrice !== p.standardSellPricePerKg ||
      d.marketRefPrice !== p.marketReferencePricePerKg
    );
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (changedProducts.length === 0) {
      onClose();
      return;
    }
    const updates = changedProducts.map((p) => {
      const d = drafts[p.id];
      return {
        productId: p.id,
        buyPrice: d.buyPrice,
        sellPrice: d.sellPrice,
        marketRefPrice: d.marketRefPrice,
      };
    });
    onSaveAllPrices(updates);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="ตั้งค่าราคาประเมินเส้นไหม (เฉพาะแอดมิน)"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-stone-900/55 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#E6DEC8] bg-white shadow-2xl"
          >
            <div className="silk-khit-trim" aria-hidden="true" />

            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[#E6DEC8] bg-[#FCF9F2] px-6 py-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1B365D] text-[#F4D58D]">
                  <Tag className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[#1B365D]">
                    ตั้งค่าราคาประเมินเส้นไหม (เฉพาะผู้ดูแลระบบ)
                  </h2>
                  <p className="mt-0.5 text-xs text-stone-600">
                    กำหนดราคาประเมินรับฝาก-รับซื้อ ราคาจำหน่าย-ยืมวัตถุดิบ
                    และราคาตลาดอ้างอิงต่อกิโลกรัม เพื่อใช้คำนวณอัตโนมัติในธุรกรรมรายวันและมูลค่าคลัง
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl p-1.5 text-stone-400 hover:bg-stone-200/70 hover:text-stone-700 transition-colors"
                aria-label="ปิดหน้าต่างตั้งค่าราคาประเมิน"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Editable Price Table */}
            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
              <div className="flex-1 overflow-y-auto p-5 sm:p-6">
                {products.length === 0 ? (
                  <div className="rounded-2xl border border-[#E6DEC8] bg-[#FCF9F2] p-8 text-center">
                    <p className="text-sm font-semibold text-[#1B365D]">
                      ยังไม่มีข้อมูลประเภท เกรด และเส้นไหมในระบบ
                    </p>
                    <p className="mt-1 text-xs text-stone-600">
                      กรุณาโหลดมาตรฐานเส้นไหม 6 เกรด หรือเพิ่มรายการเส้นไหมเองก่อนตั้งค่าราคาประเมิน
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      {onSeedStandardProducts && (
                        <button
                          type="button"
                          onClick={onSeedStandardProducts}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-medium text-white hover:bg-[#142947]"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-[#F4D58D]" />
                          โหลดมาตรฐานเส้นไหม 6 เกรด
                        </button>
                      )}
                      {onOpenInventoryCatalog && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenInventoryCatalog();
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D9CEB8] bg-white px-4 py-2 text-xs font-medium text-[#1B365D] hover:bg-stone-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          จัดการประเภท/เกรดเส้นไหมเอง
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                <div className="space-y-3">
                  {products.map((prod) => {
                    const row = drafts[prod.id] || {
                      buyPrice: prod.standardBuyPricePerKg,
                      sellPrice: prod.standardSellPricePerKg,
                      marketRefPrice: prod.marketReferencePricePerKg,
                    };
                    const savingsPerKg = Math.max(
                      0,
                      row.marketRefPrice - row.sellPrice
                    );
                    const isDirty =
                      row.buyPrice !== prod.standardBuyPricePerKg ||
                      row.sellPrice !== prod.standardSellPricePerKg ||
                      row.marketRefPrice !== prod.marketReferencePricePerKg;

                    return (
                      <div
                        key={prod.id}
                        className={`rounded-2xl border p-4 transition-colors ${
                          isDirty
                            ? 'border-[#C68B24] bg-[#FCF9F2]'
                            : 'border-[#E6DEC8] bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EFE9DA]">
                          <div>
                            <p className="text-sm font-semibold text-[#1B365D]">
                              {prod.name}
                            </p>
                            <p className="text-xs text-stone-500">
                              {prod.skuCode} · {prod.silkCategory} ·{' '}
                              {prod.qualityGrade} · {prod.processStatus}
                            </p>
                          </div>
                          <div className="text-right text-xs text-[#166534] font-medium tabular-nums">
                            ประหยัดให้กลุ่มทอ {formatBaht(savingsPerKg)} บ./กก.
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div>
                            <label className="block text-[11px] font-medium text-stone-600">
                              ราคาประเมินรับฝาก / รับซื้อ (บ./กก.)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step={10}
                              value={row.buyPrice}
                              onChange={(e) =>
                                updateField(prod.id, 'buyPrice', e.target.value)
                              }
                              className="mt-1 min-h-[40px] w-full rounded-xl border border-[#D9CEB8] bg-white px-3 font-mono text-sm font-semibold text-stone-900 tabular-nums focus:border-[#1B365D] focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-stone-600">
                              ราคาประเมินขาย / ยืมทอ (บ./กก.)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step={10}
                              value={row.sellPrice}
                              onChange={(e) =>
                                updateField(prod.id, 'sellPrice', e.target.value)
                              }
                              className="mt-1 min-h-[40px] w-full rounded-xl border border-[#D9CEB8] bg-white px-3 font-mono text-sm font-semibold text-[#1B365D] tabular-nums focus:border-[#1B365D] focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-stone-600">
                              ราคาตลาดอ้างอิง (บ./กก.)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step={10}
                              value={row.marketRefPrice}
                              onChange={(e) =>
                                updateField(
                                  prod.id,
                                  'marketRefPrice',
                                  e.target.value
                                )
                              }
                              className="mt-1 min-h-[40px] w-full rounded-xl border border-[#D9CEB8] bg-white px-3 font-mono text-sm text-stone-700 tabular-nums focus:border-[#1B365D] focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                )}
              </div>

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6DEC8] bg-[#FCF9F2] px-6 py-4">
                <div className="text-xs text-stone-600 tabular-nums">
                  {changedProducts.length > 0
                    ? `แก้ไขราคาแล้ว ${changedProducts.length} รายการ`
                    : 'ยังไม่มีการเปลี่ยนแปลงราคา'}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleReset}
                    disabled={changedProducts.length === 0}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D9CEB8] bg-white px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-[#F5EFE2] disabled:opacity-50 transition-colors"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    คืนค่าเดิม
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[40px] rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors"
                  >
                    ปิด
                  </button>
                  <button
                    type="submit"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#142947] active:scale-[0.98] transition-all"
                  >
                    <Check className="h-3.5 w-3.5 text-[#F4D58D]" />
                    <span>
                      {changedProducts.length > 0
                        ? `บันทึกราคาประเมิน (${changedProducts.length})`
                        : 'ตกลง'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

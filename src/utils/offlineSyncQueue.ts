import {
  Member,
  SilkBankData,
  SilkTransaction,
  StorageLot,
} from '../types/silkBank';

const STORAGE_KEY_PENDING_SYNC = 'whs_silkbank_pending_sync_v1';

export interface PendingSyncItem {
  queuedAt: string;
  reason: string;
  baseSnapshot: SilkBankData;
  pendingData: SilkBankData;
  deletedMemberIds?: string[];
  deletedProductIds?: string[];
  skipRemoteMerge?: boolean;
}

export function loadPendingGasSync(): PendingSyncItem | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PENDING_SYNC);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingSyncItem>;
    if (!parsed || !parsed.pendingData || !Array.isArray(parsed.pendingData.members)) {
      return null;
    }
    return {
      queuedAt: parsed.queuedAt || new Date().toISOString(),
      reason: parsed.reason || 'รอซิงค์ข้อมูลที่ค้างไว้',
      baseSnapshot: parsed.baseSnapshot || parsed.pendingData,
      pendingData: parsed.pendingData,
      deletedMemberIds: Array.isArray(parsed.deletedMemberIds)
        ? parsed.deletedMemberIds
        : [],
      deletedProductIds: Array.isArray(parsed.deletedProductIds)
        ? parsed.deletedProductIds
        : [],
      skipRemoteMerge: Boolean(parsed.skipRemoteMerge),
    };
  } catch {
    return null;
  }
}

export function savePendingGasSync(item: PendingSyncItem): void {
  try {
    localStorage.setItem(STORAGE_KEY_PENDING_SYNC, JSON.stringify(item));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearPendingGasSync(): void {
  try {
    localStorage.removeItem(STORAGE_KEY_PENDING_SYNC);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Generates next collision-resistant Member code (WHS-NNN) by scanning max existing suffix
 */
export function generateNextMemberCode(members: Member[]): string {
  let maxSeq = 0;
  for (const m of members) {
    const match = /^WHS-(\d+)$/i.exec((m.memberCode || '').trim());
    if (match?.[1]) {
      const seq = Number.parseInt(match[1], 10);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  return `WHS-${String(maxSeq + 1).padStart(3, '0')}`;
}

/**
 * Generates next collision-resistant Receipt No (RCP-YYMM-NNN) by scanning max existing sequence
 */
export function generateNextReceiptNo(
  transactions: SilkTransaction[],
  isoDate?: string
): string {
  const ref = isoDate && /^\d{4}-\d{2}/.test(isoDate)
    ? new Date(isoDate)
    : new Date();
  const safeDate = Number.isNaN(ref.getTime()) ? new Date() : ref;
  const yy = String(safeDate.getFullYear() + 543).slice(-2);
  const mm = String(safeDate.getMonth() + 1).padStart(2, '0');
  const prefix = `RCP-${yy}${mm}-`;
  const pattern = new RegExp(`^RCP-${yy}${mm}-(\\d+)$`, 'i');

  let maxSeq = 0;
  for (const tx of transactions) {
    const match = pattern.exec((tx.receiptNo || '').trim());
    if (match?.[1]) {
      const seq = Number.parseInt(match[1], 10);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

function mergeById<T extends { id: string }>(
  baseList: T[],
  localList: T[],
  remoteList: T[],
  deletedIds: Set<string>,
  conflictResolver?: (localItem: T, remoteItem: T) => T
): T[] {
  const baseMap = new Map(baseList.map((i) => [i.id, JSON.stringify(i)]));
  const localMap = new Map(localList.map((i) => [i.id, i]));
  const remoteMap = new Map(remoteList.map((i) => [i.id, i]));

  const result: T[] = [];
  const seen = new Set<string>();

  // 1. Walk local items first (preserving order + newly prepended items)
  for (const localItem of localList) {
    if (deletedIds.has(localItem.id)) continue;
    seen.add(localItem.id);
    const remoteItem = remoteMap.get(localItem.id);
    if (!remoteItem) {
      result.push(localItem);
      continue;
    }
    const baseSerialized = baseMap.get(localItem.id);
    const localChanged = JSON.stringify(localItem) !== baseSerialized;
    if (localChanged) {
      result.push(
        conflictResolver ? conflictResolver(localItem, remoteItem) : localItem
      );
    } else {
      // Local didn't touch this record, accept latest remote edits
      result.push(remoteItem);
    }
  }

  // 2. Append any items added concurrently on other devices that were not in base or deleted intentionally
  for (const remoteItem of remoteList) {
    if (seen.has(remoteItem.id) || deletedIds.has(remoteItem.id)) continue;
    if (!baseMap.has(remoteItem.id) || localMap.has(remoteItem.id)) {
      result.push(remoteItem);
    }
  }

  return result;
}

/**
 * Merges concurrent edits from remote Google Sheet with local changes before pushing,
 * preventing Committee members on multiple devices from overwriting each other's new records.
 */
export function mergeSilkBankStates(
  baseSnapshot: SilkBankData,
  localMutated: SilkBankData,
  remoteLatest: SilkBankData | null,
  options?: {
    deletedMemberIds?: string[];
    deletedProductIds?: string[];
  }
): SilkBankData {
  if (!remoteLatest) return localMutated;

  const deletedMembers = new Set(options?.deletedMemberIds || []);
  const deletedProducts = new Set(options?.deletedProductIds || []);

  // Reconcile lot remainingWeight if both devices touched the same lot relative to base
  const baseLotMap = new Map(baseSnapshot.lots.map((l) => [l.id, l]));
  const lotConflictResolver = (
    localLot: StorageLot,
    remoteLot: StorageLot
  ): StorageLot => {
    const baseLot = baseLotMap.get(localLot.id);
    if (!baseLot) return localLot;
    const remoteRemDelta = remoteLot.remainingWeightKg - baseLot.remainingWeightKg;
    if (Math.abs(remoteRemDelta) < 0.001) return localLot;
    const nextRemaining = Math.max(
      0,
      Number((localLot.remainingWeightKg + remoteRemDelta).toFixed(2))
    );
    const remoteInitDelta = remoteLot.initialWeightKg - baseLot.initialWeightKg;
    const nextInitial = Math.max(
      0,
      Number((localLot.initialWeightKg + remoteInitDelta).toFixed(2))
    );
    return {
      ...localLot,
      initialWeightKg: nextInitial,
      remainingWeightKg: nextRemaining,
      status:
        nextRemaining <= 0
          ? 'หมดล็อต'
          : localLot.status === 'หมดล็อต'
          ? 'พร้อมจ่าย'
          : localLot.status,
    };
  };

  return {
    members: mergeById(
      baseSnapshot.members,
      localMutated.members,
      remoteLatest.members,
      deletedMembers
    ),
    products: mergeById(
      baseSnapshot.products,
      localMutated.products,
      remoteLatest.products,
      deletedProducts
    ),
    lots: mergeById(
      baseSnapshot.lots,
      localMutated.lots,
      remoteLatest.lots,
      new Set(),
      lotConflictResolver
    ),
    transactions: mergeById(
      baseSnapshot.transactions,
      localMutated.transactions,
      remoteLatest.transactions,
      new Set()
    ),
    adjustments: mergeById(
      baseSnapshot.adjustments,
      localMutated.adjustments,
      remoteLatest.adjustments,
      new Set()
    ),
    bankProfile: localMutated.bankProfile || remoteLatest.bankProfile,
  };
}

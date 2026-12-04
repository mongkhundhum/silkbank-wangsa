import {
  BankProfile,
  Member,
  SilkBankData,
  SilkProduct,
  SilkTransaction,
  StockAdjustment,
  StorageLot,
} from '../types/silkBank';
import { DEFAULT_BANK_PROFILE, resolveBankProfile } from '../data/wangHinSaSeed';
import { SHEET_TABS } from './googleSheetsService';
import { getRoleAuthHeaders } from './roleAuthService';
import { sanitizeMemberPhotoUrl } from '../utils/imageHelper';

const STORAGE_KEY_GAS_URL = 'whs_silkbank_gas_url';

const GAS_WEBAPP_URL_REGEX =
  /^https:\/\/script\.google\.com\/(?:a\/macros\/[^/\s]+\/|macros\/)s\/[A-Za-z0-9_-]+\/exec(\?.*)?$/;

export function isValidGasWebAppUrl(url: string): boolean {
  return GAS_WEBAPP_URL_REGEX.test(url.trim());
}

export const GAS_CODE_GS_TEMPLATE = `const TABS = [
  'Members',
  'ProductCatalog',
  'StorageLots',
  'Transactions',
  'StockAdjustments',
  'SummaryReport',
  'BankProfile',
  'Users'
];

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) {
      return jsonResponse({
        ok: false,
        error: 'ไม่พบไฟล์ Google Sheet (กรุณาสร้าง Apps Script จากเมนู ส่วนขยาย > Apps Script ภายใน Google Sheet)'
      });
    }
    const result = {};
    TABS.forEach(function(name) {
      const sheet = ss.getSheetByName(name);
      if (!sheet) {
        result[name] = [];
        return;
      }
      const values = sheet.getDataRange().getValues();
      result[name] = values.length > 1 ? values.slice(1) : [];
    });
    return jsonResponse({ ok: true, data: result });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) {
      return jsonResponse({
        ok: false,
        error: 'ไม่พบไฟล์ Google Sheet (กรุณาสร้าง Apps Script จากเมนู ส่วนขยาย > Apps Script ภายใน Google Sheet)'
      });
    }
    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const payload = JSON.parse(rawBody);
    if ((payload.action === 'syncAll' || payload.action === 'syncUsers') && payload.sheets) {
      Object.keys(payload.sheets).forEach(function(tabName) {
        var sheet = ss.getSheetByName(tabName);
        if (!sheet) {
          sheet = ss.insertSheet(tabName);
        }
        sheet.clearContents();
        var rows = payload.sheets[tabName];
        if (rows && rows.length > 0 && rows[0] && rows[0].length > 0) {
          var colCount = rows[0].length;
          var normalized = rows.map(function(row) {
            var out = [];
            for (var c = 0; c < colCount; c++) {
              var cell = row && c < row.length && row[c] !== null && row[c] !== undefined ? row[c] : '';
              out.push(cell);
            }
            return out;
          });
          sheet.getRange(1, 1, normalized.length, colCount).setValues(normalized);
          sheet.setFrozenRows(1);
        }
      });
      SpreadsheetApp.flush();
    }
    return jsonResponse({ ok: true, updatedAt: new Date().toISOString() });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  } finally {
    lock.releaseLock();
  }
}`;

export function getSavedGasUrl(): string {
  try {
    return localStorage.getItem(STORAGE_KEY_GAS_URL) || '';
  } catch {
    return '';
  }
}

export function saveGasUrl(url: string): void {
  try {
    if (url.trim()) {
      localStorage.setItem(STORAGE_KEY_GAS_URL, url.trim());
    } else {
      localStorage.removeItem(STORAGE_KEY_GAS_URL);
    }
  } catch {
    // ignore storage errors
  }
}

export async function checkServerGasConfig(): Promise<boolean> {
  try {
    const res = await fetch('/api/gas/status', {
      headers: {
        ...getRoleAuthHeaders(),
      },
    });
    if (!res.ok) return false;
    const json = await res.json();
    return Boolean(json.configured);
  } catch {
    return false;
  }
}

export async function fetchServerMemberPhotos(): Promise<Record<string, string>> {
  try {
    const res = await fetch('/api/members/photos', {
      headers: {
        ...getRoleAuthHeaders(),
      },
    });
    if (!res.ok) return {};
    const json = await res.json();
    return json?.photos && typeof json.photos === 'object' ? json.photos : {};
  } catch {
    return {};
  }
}

export async function saveServerMemberPhoto(
  memberId: string,
  photoUrl: string | undefined
): Promise<void> {
  const res = await fetch(`/api/members/${encodeURIComponent(memberId)}/photo`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...getRoleAuthHeaders(),
    },
    body: JSON.stringify({ photoUrl: photoUrl || null }),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json?.error || 'บันทึกรูปภาพสมาชิกบนเซิร์ฟเวอร์ไม่สำเร็จ');
  }
}

export async function fetchServerBankProfile(): Promise<BankProfile | null> {
  try {
    const res = await fetch('/api/bank-profile', {
      headers: {
        ...getRoleAuthHeaders(),
      },
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.bankProfile ? resolveBankProfile(json.bankProfile) : null;
  } catch {
    return null;
  }
}

export async function saveServerBankProfile(
  profile: BankProfile,
  gasUrl?: string
): Promise<{
  bankProfile: BankProfile;
  sheetSynced: boolean;
  sheetSyncError?: string;
}> {
  const res = await fetch('/api/bank-profile', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...getRoleAuthHeaders(),
    },
    body: JSON.stringify({
      ...profile,
      gasUrl: gasUrl?.trim() || undefined,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(json?.error || 'บันทึกข้อมูลธนาคารไม่สำเร็จ');
  }
  return {
    bankProfile: resolveBankProfile(json.bankProfile),
    sheetSynced: Boolean(json.sheetSynced),
    sheetSyncError: json.sheetSyncError,
  };
}

export async function disconnectGasServer(): Promise<void> {
  try {
    await fetch('/api/gas/config', {
      method: 'DELETE',
      headers: {
        ...getRoleAuthHeaders(),
      },
    });
  } catch {
    // ignore network errors during disconnect
  }
}

function sanitizeSheetCell(val: unknown): string | number | boolean {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'boolean') return val;
  let s = String(val);
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return s.length > 49500 ? s.slice(0, 49500) : s;
}

function sanitizeSheetRows(
  rows: Array<Array<unknown>>
): Array<Array<string | number | boolean>> {
  return rows.map((row) => row.map(sanitizeSheetCell));
}

function buildSheetsPayload(data: SilkBankData) {
  return {
    [SHEET_TABS.MEMBERS]: sanitizeSheetRows([
      [
        'id',
        'memberCode',
        'fullName',
        'nationalId',
        'phone',
        'village',
        'subDistrict',
        'district',
        'role',
        'communityGroup',
        'joinedDate',
        'status',
        'photoUrl',
        'province',
        'postalCode',
      ],
      ...data.members.map((m) => [
        m.id,
        m.memberCode,
        m.fullName,
        m.nationalId,
        m.phone,
        m.village,
        m.subDistrict,
        m.district,
        m.role,
        m.communityGroup,
        m.joinedDate,
        m.status,
        m.photoUrl || '',
        m.province || '',
        m.postalCode || '',
      ]),
    ]),
    [SHEET_TABS.PRODUCTS]: sanitizeSheetRows([
      [
        'id',
        'skuCode',
        'name',
        'silkCategory',
        'threadType',
        'qualityGrade',
        'processStatus',
        'standardBuyPricePerKg',
        'standardSellPricePerKg',
        'marketReferencePricePerKg',
        'minStockKg',
        'maxStockKg',
      ],
      ...data.products.map((p) => [
        p.id,
        p.skuCode,
        p.name,
        p.silkCategory,
        p.threadType,
        p.qualityGrade,
        p.processStatus,
        p.standardBuyPricePerKg,
        p.standardSellPricePerKg,
        p.marketReferencePricePerKg,
        p.minStockKg,
        p.maxStockKg,
      ]),
    ]),
    [SHEET_TABS.LOTS]: sanitizeSheetRows([
      [
        'id',
        'lotNo',
        'productId',
        'producerMemberId',
        'storageLocation',
        'productionPeriod',
        'receivedDate',
        'initialWeightKg',
        'remainingWeightKg',
        'status',
        'giCertified',
        'notes',
      ],
      ...data.lots.map((l) => [
        l.id,
        l.lotNo,
        l.productId,
        l.producerMemberId,
        l.storageLocation,
        l.productionPeriod,
        l.receivedDate,
        l.initialWeightKg,
        l.remainingWeightKg,
        l.status,
        l.giCertified ? 'TRUE' : 'FALSE',
        l.notes || '',
      ]),
    ]),
    [SHEET_TABS.TRANSACTIONS]: sanitizeSheetRows([
      [
        'id',
        'receiptNo',
        'date',
        'type',
        'subType',
        'memberId',
        'productId',
        'lotId',
        'lotNo',
        'weightKg',
        'unitPricePerKg',
        'totalValue',
        'dueDate',
        'repaymentStatus',
        'repaidAmount',
        'repaidWeightKg',
        'repaidDate',
        'recordedBy',
        'notes',
        'repaymentMethod',
        'repaidFabricDetail',
        'isVoided',
        'voidedAt',
        'voidedBy',
        'voidReason',
      ],
      ...data.transactions.map((t) => [
        t.id,
        t.receiptNo,
        t.date,
        t.type,
        t.subType,
        t.memberId,
        t.productId,
        t.lotId,
        t.lotNo,
        t.weightKg,
        t.unitPricePerKg,
        t.totalValue,
        t.dueDate || '',
        t.repaymentStatus,
        t.repaidAmount,
        t.repaidWeightKg,
        t.repaidDate || '',
        t.recordedBy,
        t.notes || '',
        t.repaymentMethod || '',
        t.repaidFabricDetail || '',
        t.isVoided ? 'TRUE' : 'FALSE',
        t.voidedAt || '',
        t.voidedBy || '',
        t.voidReason || '',
      ]),
    ]),
    [SHEET_TABS.ADJUSTMENTS]: sanitizeSheetRows([
      [
        'id',
        'date',
        'lotId',
        'lotNo',
        'productId',
        'reason',
        'deltaWeightKg',
        'previousLocation',
        'newLocation',
        'recordedBy',
        'notes',
      ],
      ...data.adjustments.map((a) => [
        a.id,
        a.date,
        a.lotId,
        a.lotNo,
        a.productId,
        a.reason,
        a.deltaWeightKg,
        a.previousLocation,
        a.newLocation,
        a.recordedBy,
        a.notes,
      ]),
    ]),
    [SHEET_TABS.SUMMARY]: sanitizeSheetRows([
      [
        'CommunityName',
        'LastUpdated',
        'TotalMembers',
        'TotalProducts',
        'TotalLots',
        'TotalTransactions',
      ],
      [
        resolveBankProfile(data.bankProfile).bankName,
        new Date().toISOString(),
        data.members.length,
        data.products.length,
        data.lots.length,
        data.transactions.length,
      ],
    ]),
    [SHEET_TABS.BANK_PROFILE]: (() => {
      const p = resolveBankProfile(data.bankProfile);
      return sanitizeSheetRows([
        ['field', 'value'],
        ['bankName', p.bankName],
        ['organizationName', p.organizationName],
        ['shortTagline', p.shortTagline],
        ['establishedDate', p.establishedDate],
        ['registrationNo', p.registrationNo],
        ['address', p.address],
        ['subDistrict', p.subDistrict],
        ['district', p.district],
        ['province', p.province],
        ['postalCode', p.postalCode || ''],
        ['phone', p.phone],
        ['chairpersonName', p.chairpersonName],
        ['registrarTitle', p.registrarTitle],
        ['documentFooterNote', p.documentFooterNote],
        ['logoUrl', sanitizeMemberPhotoUrl(p.logoUrl) || ''],
        ['updatedAt', p.updatedAt || new Date().toISOString()],
      ]);
    })(),
  };
}

const num = (val: unknown, fallback = 0): number => {
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const isoSlice = (val: unknown): string => {
  if (!val) return '';
  const s = String(val);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return s;
};

function parseGasResponseToData(
  rawSheets: Record<string, unknown[][]>
): SilkBankData | null {
  const memRows = rawSheets[SHEET_TABS.MEMBERS] || [];
  const prodRows = rawSheets[SHEET_TABS.PRODUCTS] || [];
  const lotRows = rawSheets[SHEET_TABS.LOTS] || [];
  const txRows = rawSheets[SHEET_TABS.TRANSACTIONS] || [];
  const adjRows = rawSheets[SHEET_TABS.ADJUSTMENTS] || [];

  if (memRows.length === 0 && prodRows.length === 0) {
    return null; // Empty spreadsheet
  }

  const members: Member[] = memRows
    .filter((r) => r[0] || r[2])
    .map((r, idx) => ({
      id: String(r[0] || r[1] || `mem-sheet-${idx + 1}`),
      memberCode: String(r[1] || `WHS-${String(idx + 1).padStart(3, '0')}`),
      fullName: String(r[2] || r[0] || ''),
      nationalId: String(r[3] || ''),
      phone: String(r[4] || ''),
      village: String(r[5] || 'บ้านวังหินซา'),
      subDistrict: String(r[6] || 'ต.วังหินซา'),
      district: String(r[7] || 'อ.เมือง'),
      role: (String(r[8]) as Member['role']) || 'ผู้ผลิตเส้นไหม',
      communityGroup:
        String(r[9] || 'กลุ่มวิสาหกิจชุมชนธนาคารไหมบ้านวังหินซา'),
      joinedDate: isoSlice(r[10]) || new Date().toISOString().slice(0, 10),
      status: (String(r[11]) as Member['status']) || 'ใช้งาน',
      photoUrl: sanitizeMemberPhotoUrl(r[12] ? String(r[12]) : '') || undefined,
      province: r[13] ? String(r[13]).trim() || undefined : undefined,
      postalCode: r[14] ? String(r[14]).trim() || undefined : undefined,
    }));

  const products: SilkProduct[] = prodRows
    .filter((r) => r[0] || r[2])
    .map((r, idx) => ({
      id: String(r[0] || r[1] || `prod-sheet-${idx + 1}`),
      skuCode: String(r[1] || `SLK-${String(idx + 1).padStart(3, '0')}`),
      name: String(r[2] || r[0] || ''),
      silkCategory:
        (String(r[3]) as SilkProduct['silkCategory']) || 'ไหมไทยพื้นบ้าน',
      threadType: (String(r[4]) as SilkProduct['threadType']) || 'ไหมน้อย',
      qualityGrade:
        (String(r[5]) as SilkProduct['qualityGrade']) ||
        'ตรานกยูงพระราชทาน สีทอง',
      processStatus:
        (String(r[6]) as SilkProduct['processStatus']) || 'เส้นดิบ',
      standardBuyPricePerKg: num(r[7], 2500),
      standardSellPricePerKg: num(r[8], 2700),
      marketReferencePricePerKg: num(r[9], 3100),
      minStockKg: num(r[10], 10),
      maxStockKg: num(r[11], 50),
    }));

  const lots: StorageLot[] = lotRows
    .filter((r) => r[0] && r[1])
    .map((r) => ({
      id: String(r[0]),
      lotNo: String(r[1]),
      productId: String(r[2] || ''),
      producerMemberId: String(r[3] || ''),
      storageLocation: String(r[4] || ''),
      productionPeriod: String(r[5] || ''),
      receivedDate: isoSlice(r[6]),
      initialWeightKg: num(r[7], 0),
      remainingWeightKg: num(r[8], 0),
      status: (String(r[9]) as StorageLot['status']) || 'พร้อมจ่าย',
      giCertified:
        String(r[10]).toUpperCase() === 'TRUE' || r[10] === true,
      notes: String(r[11] || ''),
    }));

  const transactions: SilkTransaction[] = txRows
    .filter((r) => r[0] && r[1])
    .map((r) => ({
      id: String(r[0]),
      receiptNo: String(r[1]),
      date: isoSlice(r[2]),
      type: (String(r[3]) as SilkTransaction['type']) || 'INBOUND',
      subType:
        (String(r[4]) as SilkTransaction['subType']) || 'ขายขาดให้ธนาคาร',
      memberId: String(r[5] || ''),
      productId: String(r[6] || ''),
      lotId: String(r[7] || ''),
      lotNo: String(r[8] || ''),
      weightKg: num(r[9], 0),
      unitPricePerKg: num(r[10], 0),
      totalValue: num(r[11], 0),
      dueDate: r[12] ? isoSlice(r[12]) : undefined,
      repaymentStatus:
        (String(r[13]) as SilkTransaction['repaymentStatus']) ||
        'ไม่มียอดค้าง',
      repaidAmount: num(r[14], 0),
      repaidWeightKg: num(r[15], 0),
      repaidDate: r[16] ? isoSlice(r[16]) : undefined,
      recordedBy: String(r[17] || 'กรรมการคลัง'),
      notes: String(r[18] || ''),
      repaymentMethod: r[19]
        ? (String(r[19]) as SilkTransaction['repaymentMethod'])
        : undefined,
      repaidFabricDetail: r[20] ? String(r[20]) : undefined,
      isVoided:
        String(r[21]).toUpperCase() === 'TRUE' ||
        r[21] === true ||
        String(r[13]) === 'ยกเลิกแล้ว',
      voidedAt: r[22] ? isoSlice(r[22]) : undefined,
      voidedBy: r[23] ? String(r[23]) : undefined,
      voidReason: r[24] ? String(r[24]) : undefined,
    }));

  const adjustments: StockAdjustment[] = adjRows
    .filter((r) => r[0] && r[2])
    .map((r) => ({
      id: String(r[0]),
      date: isoSlice(r[1]),
      lotId: String(r[2] || ''),
      lotNo: String(r[3] || ''),
      productId: String(r[4] || ''),
      reason:
        (String(r[5]) as StockAdjustment['reason']) || 'ตรวจนับสต็อกจริง',
      deltaWeightKg: num(r[6], 0),
      previousLocation: String(r[7] || ''),
      newLocation: String(r[8] || ''),
      recordedBy: String(r[9] || 'กรรมการคลัง'),
      notes: String(r[10] || ''),
    }));

  const bankProfileRows = rawSheets[SHEET_TABS.BANK_PROFILE] || [];
  let bankProfile: BankProfile | undefined;
  if (Array.isArray(bankProfileRows) && bankProfileRows.length > 0) {
    const map: Record<string, string> = {};
    for (const r of bankProfileRows) {
      if (!Array.isArray(r) || r.length < 2) continue;
      const key = String(r[0] ?? '').trim();
      if (!key || key === 'field') continue;
      map[key] = String(r[1] ?? '');
    }
    if (Object.keys(map).length > 0) {
      bankProfile = resolveBankProfile({
        bankName: map.bankName || DEFAULT_BANK_PROFILE.bankName,
        organizationName:
          map.organizationName || DEFAULT_BANK_PROFILE.organizationName,
        shortTagline: map.shortTagline || DEFAULT_BANK_PROFILE.shortTagline,
        establishedDate:
          isoSlice(map.establishedDate) || DEFAULT_BANK_PROFILE.establishedDate,
        registrationNo:
          map.registrationNo ?? DEFAULT_BANK_PROFILE.registrationNo,
        address: map.address || DEFAULT_BANK_PROFILE.address,
        subDistrict: map.subDistrict || DEFAULT_BANK_PROFILE.subDistrict,
        district: map.district || DEFAULT_BANK_PROFILE.district,
        province: map.province || DEFAULT_BANK_PROFILE.province,
        postalCode: map.postalCode ?? DEFAULT_BANK_PROFILE.postalCode,
        phone: map.phone ?? DEFAULT_BANK_PROFILE.phone,
        chairpersonName:
          map.chairpersonName ?? DEFAULT_BANK_PROFILE.chairpersonName,
        registrarTitle:
          map.registrarTitle || DEFAULT_BANK_PROFILE.registrarTitle,
        documentFooterNote:
          map.documentFooterNote || DEFAULT_BANK_PROFILE.documentFooterNote,
        logoUrl: sanitizeMemberPhotoUrl(map.logoUrl) || undefined,
        updatedAt: map.updatedAt || undefined,
      });
    }
  }

  return { members, products, lots, transactions, adjustments, bankProfile };
}

export async function fetchFromGasBackground(
  gasUrl?: string
): Promise<{
  data: SilkBankData | null;
  hasUsersTab?: boolean;
  hasBankProfileTab?: boolean;
}> {
  const res = await fetch('/api/gas/fetch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getRoleAuthHeaders(),
    },
    body: JSON.stringify({ gasUrl: gasUrl || undefined }),
  });

  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || 'ไม่สามารถดึงข้อมูลจาก GAS Web App ได้');
  }
  return {
    data: parseGasResponseToData(json.data || {}),
    hasUsersTab: Boolean(json.hasUsersTab),
    hasBankProfileTab: Boolean(json.hasBankProfileTab),
  };
}

export async function syncToGasBackground(
  data: SilkBankData,
  gasUrl?: string
): Promise<void> {
  const res = await fetch('/api/gas/sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getRoleAuthHeaders(),
    },
    body: JSON.stringify({
      gasUrl: gasUrl || undefined,
      action: 'syncAll',
      sheets: buildSheetsPayload(data),
    }),
  });

  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || 'ไม่สามารถอัปเดตข้อมูลไปยัง GAS Web App ได้');
  }
}

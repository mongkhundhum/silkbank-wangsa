import {
  BankProfile,
  Member,
  SilkProduct,
  StorageLot,
  SilkTransaction,
  StockAdjustment,
  SilkBankData,
} from '../types/silkBank';
import { DEFAULT_BANK_PROFILE, resolveBankProfile } from '../data/wangHinSaSeed';
import { sanitizeMemberPhotoUrl } from '../utils/imageHelper';

const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE_BASE = 'https://www.googleapis.com/drive/v3/files';

export const SHEET_TABS = {
  MEMBERS: 'Members',
  PRODUCTS: 'ProductCatalog',
  LOTS: 'StorageLots',
  TRANSACTIONS: 'Transactions',
  ADJUSTMENTS: 'StockAdjustments',
  SUMMARY: 'SummaryReport',
  BANK_PROFILE: 'BankProfile',
  USERS: 'Users',
} as const;

export const DATA_SHEET_TABS = [
  SHEET_TABS.MEMBERS,
  SHEET_TABS.PRODUCTS,
  SHEET_TABS.LOTS,
  SHEET_TABS.TRANSACTIONS,
  SHEET_TABS.ADJUSTMENTS,
  SHEET_TABS.SUMMARY,
  SHEET_TABS.BANK_PROFILE,
] as const;

const HEADERS = {
  [SHEET_TABS.MEMBERS]: [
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
  [SHEET_TABS.PRODUCTS]: [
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
  [SHEET_TABS.LOTS]: [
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
  [SHEET_TABS.TRANSACTIONS]: [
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
  [SHEET_TABS.ADJUSTMENTS]: [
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
  [SHEET_TABS.SUMMARY]: [
    'CommunityName',
    'LastUpdated',
    'TotalMembers',
    'TotalProducts',
    'TotalLots',
    'TotalTransactions',
  ],
  [SHEET_TABS.BANK_PROFILE]: ['field', 'value'],
  [SHEET_TABS.USERS]: [
    'id',
    'username',
    'displayName',
    'role',
    'memberCode',
    'salt',
    'passwordHash',
    'createdAt',
  ],
};

async function apiFetch<T>(
  url: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let errMessage = `Google API Error (${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) {
        errMessage = errJson.error.message;
      }
    } catch {
      // ignore json parse error
    }
    if (res.status === 401) {
      throw new Error('เซสชันการเชื่อมต่อ Google หมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
    }
    throw new Error(errMessage);
  }
  return res.json();
}

export interface DriveSpreadsheetFile {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export async function listAppSpreadsheets(
  accessToken: string
): Promise<DriveSpreadsheetFile[]> {
  const q = encodeURIComponent(
    "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false"
  );
  const fields = encodeURIComponent(
    'files(id,name,modifiedTime,webViewLink)'
  );
  const url = `${DRIVE_BASE}?q=${q}&fields=${fields}&orderBy=modifiedTime desc&pageSize=20`;
  const data = await apiFetch<{ files?: DriveSpreadsheetFile[] }>(
    url,
    accessToken
  );
  return data.files || [];
}

export async function createSilkBankSpreadsheet(
  accessToken: string,
  title: string,
  initialData: SilkBankData
): Promise<{
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
}> {
  const createPayload = {
    properties: {
      title,
      locale: 'th_TH',
    },
    sheets: [
      { properties: { title: SHEET_TABS.MEMBERS, gridProperties: { frozenRowCount: 1 } } },
      { properties: { title: SHEET_TABS.PRODUCTS, gridProperties: { frozenRowCount: 1 } } },
      { properties: { title: SHEET_TABS.LOTS, gridProperties: { frozenRowCount: 1 } } },
      { properties: { title: SHEET_TABS.TRANSACTIONS, gridProperties: { frozenRowCount: 1 } } },
      { properties: { title: SHEET_TABS.ADJUSTMENTS, gridProperties: { frozenRowCount: 1 } } },
      { properties: { title: SHEET_TABS.SUMMARY, gridProperties: { frozenRowCount: 1 } } },
      { properties: { title: SHEET_TABS.BANK_PROFILE, gridProperties: { frozenRowCount: 1 } } },
      { properties: { title: SHEET_TABS.USERS, gridProperties: { frozenRowCount: 1 } } },
    ],
  };

  const created = await apiFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
  }>(SHEETS_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify(createPayload),
  });

  await syncFullStateToSheets(accessToken, created.spreadsheetId, initialData);

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetTitle: created.properties?.title || title,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}`,
  };
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<{
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheetTitles: string[];
}> {
  const url = `${SHEETS_BASE}/${encodeURIComponent(
    spreadsheetId
  )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`;
  const data = await apiFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
    sheets: Array<{ properties: { title: string } }>;
  }>(url, accessToken);

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Silk Bank Database',
    spreadsheetUrl:
      data.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}`,
    sheetTitles: (data.sheets || []).map((s) => s.properties.title),
  };
}

export async function ensureSpreadsheetTabs(
  accessToken: string,
  spreadsheetId: string
): Promise<void> {
  const meta = await getSpreadsheetMetadata(accessToken, spreadsheetId);
  const existing = new Set(meta.sheetTitles);
  const required = Object.values(SHEET_TABS);
  const missing = required.filter((name) => !existing.has(name));

  if (missing.length > 0) {
    await apiFetch(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        requests: missing.map((title) => ({
          addSheet: {
            properties: {
              title,
              gridProperties: { frozenRowCount: 1 },
            },
          },
        })),
      }),
    });
  }
}

function membersToRows(members: Member[]): (string | number | boolean)[][] {
  return [
    HEADERS[SHEET_TABS.MEMBERS],
    ...members.map((m) => [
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
  ];
}

function productsToRows(products: SilkProduct[]): (string | number | boolean)[][] {
  return [
    HEADERS[SHEET_TABS.PRODUCTS],
    ...products.map((p) => [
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
  ];
}

function lotsToRows(lots: StorageLot[]): (string | number | boolean)[][] {
  return [
    HEADERS[SHEET_TABS.LOTS],
    ...lots.map((l) => [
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
  ];
}

function transactionsToRows(
  transactions: SilkTransaction[]
): (string | number | boolean)[][] {
  return [
    HEADERS[SHEET_TABS.TRANSACTIONS],
    ...transactions.map((t) => [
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
  ];
}

function adjustmentsToRows(
  adjustments: StockAdjustment[]
): (string | number | boolean)[][] {
  return [
    HEADERS[SHEET_TABS.ADJUSTMENTS],
    ...adjustments.map((a) => [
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
  ];
}

function bankProfileToRows(
  bankProfile?: BankProfile
): (string | number | boolean)[][] {
  const p = resolveBankProfile(bankProfile);
  return [
    HEADERS[SHEET_TABS.BANK_PROFILE],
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
  ];
}

function parseBankProfileRows(
  rows?: unknown[][]
): BankProfile | undefined {
  if (!Array.isArray(rows) || rows.length === 0) return undefined;
  const map: Record<string, string> = {};
  for (const r of rows) {
    if (!Array.isArray(r) || r.length < 2) continue;
    const key = String(r[0] ?? '').trim();
    if (!key || key === 'field') continue;
    map[key] = String(r[1] ?? '');
  }
  if (Object.keys(map).length === 0) return undefined;
  return resolveBankProfile({
    bankName: map.bankName || DEFAULT_BANK_PROFILE.bankName,
    organizationName: map.organizationName || DEFAULT_BANK_PROFILE.organizationName,
    shortTagline: map.shortTagline || DEFAULT_BANK_PROFILE.shortTagline,
    establishedDate: map.establishedDate || DEFAULT_BANK_PROFILE.establishedDate,
    registrationNo: map.registrationNo ?? DEFAULT_BANK_PROFILE.registrationNo,
    address: map.address || DEFAULT_BANK_PROFILE.address,
    subDistrict: map.subDistrict || DEFAULT_BANK_PROFILE.subDistrict,
    district: map.district || DEFAULT_BANK_PROFILE.district,
    province: map.province || DEFAULT_BANK_PROFILE.province,
    postalCode: map.postalCode ?? DEFAULT_BANK_PROFILE.postalCode,
    phone: map.phone ?? DEFAULT_BANK_PROFILE.phone,
    chairpersonName: map.chairpersonName ?? DEFAULT_BANK_PROFILE.chairpersonName,
    registrarTitle: map.registrarTitle || DEFAULT_BANK_PROFILE.registrarTitle,
    documentFooterNote:
      map.documentFooterNote || DEFAULT_BANK_PROFILE.documentFooterNote,
    logoUrl: sanitizeMemberPhotoUrl(map.logoUrl) || undefined,
    updatedAt: map.updatedAt || undefined,
  });
}

function cleanSheetCell(val: unknown): string | number | boolean {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'boolean') return val;
  let s = String(val);
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return s.length > 49500 ? s.slice(0, 49500) : s;
}

function cleanSheetRows(
  rows: (string | number | boolean)[][]
): (string | number | boolean)[][] {
  return rows.map((r) => r.map(cleanSheetCell));
}

export async function syncFullStateToSheets(
  accessToken: string,
  spreadsheetId: string,
  data: SilkBankData
): Promise<void> {
  await ensureSpreadsheetTabs(accessToken, spreadsheetId);

  const ranges = DATA_SHEET_TABS.map((tab) => `${tab}!A:Z`);
  await apiFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ ranges }),
    }
  );

  const resolvedProfile = resolveBankProfile(data.bankProfile);
  const summaryRows = [
    HEADERS[SHEET_TABS.SUMMARY],
    [
      resolvedProfile.bankName,
      new Date().toISOString(),
      data.members.length,
      data.products.length,
      data.lots.length,
      data.transactions.length,
    ],
  ];

  await apiFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: `${SHEET_TABS.MEMBERS}!A1`, values: cleanSheetRows(membersToRows(data.members)) },
          { range: `${SHEET_TABS.PRODUCTS}!A1`, values: cleanSheetRows(productsToRows(data.products)) },
          { range: `${SHEET_TABS.LOTS}!A1`, values: cleanSheetRows(lotsToRows(data.lots)) },
          {
            range: `${SHEET_TABS.TRANSACTIONS}!A1`,
            values: cleanSheetRows(transactionsToRows(data.transactions)),
          },
          {
            range: `${SHEET_TABS.ADJUSTMENTS}!A1`,
            values: cleanSheetRows(adjustmentsToRows(data.adjustments)),
          },
          { range: `${SHEET_TABS.SUMMARY}!A1`, values: cleanSheetRows(summaryRows) },
          {
            range: `${SHEET_TABS.BANK_PROFILE}!A1`,
            values: cleanSheetRows(bankProfileToRows(resolvedProfile)),
          },
        ],
      }),
    }
  );
}

const num = (val: unknown, fallback = 0): number => {
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export async function fetchAllDataFromSheets(
  accessToken: string,
  spreadsheetId: string
): Promise<SilkBankData> {
  const meta = await getSpreadsheetMetadata(accessToken, spreadsheetId);
  const existing = new Set(meta.sheetTitles);

  const tabsToRead = [
    SHEET_TABS.MEMBERS,
    SHEET_TABS.PRODUCTS,
    SHEET_TABS.LOTS,
    SHEET_TABS.TRANSACTIONS,
    SHEET_TABS.ADJUSTMENTS,
    SHEET_TABS.BANK_PROFILE,
  ].filter((tab) => existing.has(tab));

  if (tabsToRead.length === 0) {
    throw new Error('ไม่พบชีตข้อมูลธนาคารไหมในสเปรดชีตนี้ กรุณากด "เขียนโครงสร้างเริ่มต้นลงชีต"');
  }

  const queryRanges = tabsToRead
    .map((tab) => `ranges=${encodeURIComponent(`${tab}!A2:Z`)}`)
    .join('&');

  const res = await apiFetch<{
    valueRanges: Array<{ range: string; values?: string[][] }>;
  }>(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${queryRanges}`,
    accessToken
  );

  const byTab: Record<string, string[][]> = {};
  (res.valueRanges || []).forEach((vr, idx) => {
    const tabName = tabsToRead[idx];
    byTab[tabName] = vr.values || [];
  });

  const members: Member[] = (byTab[SHEET_TABS.MEMBERS] || [])
    .filter((r) => r[0] || r[2])
    .map((r, idx) => ({
      id: r[0] || r[1] || `mem-sheet-${idx + 1}`,
      memberCode: r[1] || `WHS-${String(idx + 1).padStart(3, '0')}`,
      fullName: r[2] || r[0] || '',
      nationalId: r[3] || '',
      phone: r[4] || '',
      village: r[5] || 'บ้านวังหินซา',
      subDistrict: r[6] || 'ต.วังหินซา',
      district: r[7] || 'อ.เมือง',
      role: (r[8] as Member['role']) || 'ผู้ผลิตเส้นไหม',
      communityGroup: r[9] || 'กลุ่มวิสาหกิจชุมชนธนาคารไหมบ้านวังหินซา',
      joinedDate: r[10] || new Date().toISOString().slice(0, 10),
      status: (r[11] as Member['status']) || 'ใช้งาน',
      photoUrl: sanitizeMemberPhotoUrl(r[12]) || undefined,
      province: r[13] ? String(r[13]).trim() || undefined : undefined,
      postalCode: r[14] ? String(r[14]).trim() || undefined : undefined,
    }));

  const products: SilkProduct[] = (byTab[SHEET_TABS.PRODUCTS] || [])
    .filter((r) => r[0] || r[2])
    .map((r, idx) => ({
      id: r[0] || r[1] || `prod-sheet-${idx + 1}`,
      skuCode: r[1] || `SLK-${String(idx + 1).padStart(3, '0')}`,
      name: r[2] || r[0] || '',
      silkCategory: (r[3] as SilkProduct['silkCategory']) || 'ไหมไทยพื้นบ้าน',
      threadType: (r[4] as SilkProduct['threadType']) || 'ไหมน้อย',
      qualityGrade: (r[5] as SilkProduct['qualityGrade']) || 'ตรานกยูงพระราชทาน สีทอง',
      processStatus: (r[6] as SilkProduct['processStatus']) || 'เส้นดิบ',
      standardBuyPricePerKg: num(r[7], 2500),
      standardSellPricePerKg: num(r[8], 2700),
      marketReferencePricePerKg: num(r[9], 3100),
      minStockKg: num(r[10], 10),
      maxStockKg: num(r[11], 50),
    }));

  const lots: StorageLot[] = (byTab[SHEET_TABS.LOTS] || [])
    .filter((r) => r[0] && r[1])
    .map((r) => ({
      id: r[0],
      lotNo: r[1],
      productId: r[2] || '',
      producerMemberId: r[3] || '',
      storageLocation: r[4] || '',
      productionPeriod: r[5] || '',
      receivedDate: r[6] || '',
      initialWeightKg: num(r[7], 0),
      remainingWeightKg: num(r[8], 0),
      status: (r[9] as StorageLot['status']) || 'พร้อมจ่าย',
      giCertified: String(r[10]).toUpperCase() === 'TRUE',
      notes: r[11] || '',
    }));

  const transactions: SilkTransaction[] = (byTab[SHEET_TABS.TRANSACTIONS] || [])
    .filter((r) => r[0] && r[1])
    .map((r) => ({
      id: r[0],
      receiptNo: r[1],
      date: r[2] || '',
      type: (r[3] as SilkTransaction['type']) || 'INBOUND',
      subType: (r[4] as SilkTransaction['subType']) || 'ขายขาดให้ธนาคาร',
      memberId: r[5] || '',
      productId: r[6] || '',
      lotId: r[7] || '',
      lotNo: r[8] || '',
      weightKg: num(r[9], 0),
      unitPricePerKg: num(r[10], 0),
      totalValue: num(r[11], 0),
      dueDate: r[12] || undefined,
      repaymentStatus:
        (r[13] as SilkTransaction['repaymentStatus']) || 'ไม่มียอดค้าง',
      repaidAmount: num(r[14], 0),
      repaidWeightKg: num(r[15], 0),
      repaidDate: r[16] || undefined,
      recordedBy: r[17] || 'กรรมการคลัง',
      notes: r[18] || '',
      repaymentMethod: r[19]
        ? (r[19] as SilkTransaction['repaymentMethod'])
        : undefined,
      repaidFabricDetail: r[20] || undefined,
      isVoided: String(r[21]).toUpperCase() === 'TRUE' || r[13] === 'ยกเลิกแล้ว',
      voidedAt: r[22] || undefined,
      voidedBy: r[23] || undefined,
      voidReason: r[24] || undefined,
    }));

  const adjustments: StockAdjustment[] = (byTab[SHEET_TABS.ADJUSTMENTS] || [])
    .filter((r) => r[0] && r[2])
    .map((r) => ({
      id: r[0],
      date: r[1] || '',
      lotId: r[2] || '',
      lotNo: r[3] || '',
      productId: r[4] || '',
      reason: (r[5] as StockAdjustment['reason']) || 'ตรวจนับสต็อกจริง',
      deltaWeightKg: num(r[6], 0),
      previousLocation: r[7] || '',
      newLocation: r[8] || '',
      recordedBy: r[9] || 'กรรมการคลัง',
      notes: r[10] || '',
    }));

  const bankProfile = parseBankProfileRows(byTab[SHEET_TABS.BANK_PROFILE]);

  return {
    members,
    products,
    lots,
    transactions,
    adjustments,
    bankProfile,
  };
}

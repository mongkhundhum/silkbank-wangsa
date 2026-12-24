import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GAS_URL_REGEX =
  /^https:\/\/script\.google\.com\/(?:a\/macros\/[^/\s]+\/|macros\/)s\/[A-Za-z0-9_-]+\/exec(\?.*)?$/;

let geminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return geminiClient;
}

function isValidThaiNationalIdChecksum(id13: string): boolean {
  if (!/^\d{13}$/.test(id13)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    sum += Number(id13[i]) * (13 - i);
  }
  const checkDigit = (11 - (sum % 11)) % 10;
  return checkDigit === Number(id13[12]);
}

function cleanOcrText(val: unknown, maxLen = 160): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function parseGasJsonResponse<T = Record<string, unknown>>(
  text: string
): { parsed?: T; error?: string } {
  const trimmed = text.trim();
  if (!trimmed) {
    return { error: 'GAS Web App ตอบกลับข้อมูลว่างเปล่า' };
  }
  try {
    const json = JSON.parse(trimmed) as T & { ok?: boolean; error?: string };
    if (json && typeof json === 'object' && json.ok === false) {
      return {
        error:
          typeof json.error === 'string' && json.error.trim()
            ? json.error.trim()
            : 'สคริปต์ Code.gs ตอบกลับสถานะไม่สำเร็จ',
      };
    }
    return { parsed: json };
  } catch {
    const lower = trimmed.toLowerCase();
    if (
      lower.includes('accounts.google.com') ||
      lower.includes('servicelogin') ||
      lower.includes('sign in')
    ) {
      return {
        error:
          'GAS Web App ติดสิทธิ์การเข้าถึง กรุณาตั้งค่า Deploy > Who has access เป็น "Anyone (ทุกคน)" แล้วคัดลอก URL ใหม่',
      };
    }
    if (lower.includes('<html') || lower.includes('<!doctype')) {
      return {
        error:
          'GAS Web App ส่งหน้าเว็บ HTML กลับมาแทน JSON กรุณาตรวจสอบสิทธิ์ Deploy เป็น "Anyone (ทุกคน)" และวางโค้ด Code.gs ล่าสุด',
      };
    }
    return {
      error:
        'ไม่สามารถอ่านผลลัพธ์ JSON จาก GAS Web App ได้ กรุณาตรวจสอบโค้ด Code.gs และ Deploy เวอร์ชันใหม่',
    };
  }
}

type UserRole = 'COMMITTEE' | 'MEMBER' | 'SERICULTURE_OFFICER';
const VALID_ROLES = new Set<UserRole>([
  'COMMITTEE',
  'MEMBER',
  'SERICULTURE_OFFICER',
]);

interface StoredUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  memberCode?: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

interface SessionPayload {
  sub: string;
  username: string;
  displayName: string;
  role: UserRole;
  memberCode?: string;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: SessionPayload;
}

// Ephemeral fallback if AUTH_SESSION_SECRET is not provided in environment
const SESSION_SIGNING_KEY =
  (process.env.AUTH_SESSION_SECRET || '').trim() ||
  crypto.randomBytes(32).toString('hex');

const AUTH_DATA_DIR = path.resolve(__dirname, '.data');
const AUTH_USERS_FILE = path.join(AUTH_DATA_DIR, 'auth-users.json');
const GAS_CONFIG_FILE = path.join(AUTH_DATA_DIR, 'gas-config.json');
const MEMBER_PHOTOS_FILE = path.join(AUTH_DATA_DIR, 'member-photos.json');
const BANK_PROFILE_FILE = path.join(AUTH_DATA_DIR, 'bank-profile.json');
const SHOWCASE_CONFIG_FILE = path.join(AUTH_DATA_DIR, 'showcase-config.json');
const SERICULTURE_DOSSIER_FILE = path.join(AUTH_DATA_DIR, 'sericulture-dossier.json');

interface ServerBankProfile {
  bankName: string;
  organizationName: string;
  shortTagline: string;
  establishedDate: string;
  registrationNo: string;
  address: string;
  subDistrict: string;
  district: string;
  province: string;
  postalCode?: string;
  phone: string;
  chairpersonName: string;
  registrarTitle: string;
  documentFooterNote: string;
  logoUrl?: string;
  updatedAt?: string;
}

const DEFAULT_SERVER_BANK_PROFILE: ServerBankProfile = {
  bankName: 'ธนาคารไหม ชุมชนบ้านวังหินซา',
  organizationName: 'กลุ่มวิสาหกิจชุมชนธนาคารไหมบ้านวังหินซา',
  shortTagline: 'วิสาหกิจชุมชน · ต.วังหินซา',
  establishedDate: '2024-02-15',
  registrationNo: '4-41-01-05/1-0028',
  address: 'บ้านวังหินซา หมู่ 5',
  subDistrict: 'ต.วังหินซา',
  district: 'อ.เมือง',
  province: 'จ.อุดรธานี',
  postalCode: '',
  phone: '081-942-3810',
  chairpersonName: 'นางบัวผัน ศรีลาชัย',
  registrarTitle: 'ประธานกลุ่มฯ / นายทะเบียน',
  documentFooterNote:
    'เอกสารออกโดยระบบจัดการข้อมูลธนาคารไหม ชุมชนบ้านวังหินซา',
};

const USERS_SHEET_HEADERS = [
  'id',
  'username',
  'displayName',
  'role',
  'memberCode',
  'salt',
  'passwordHash',
  'createdAt',
];

let hasHydratedFromGasOnBoot = false;
let lastGasHydrationAttempt = 0;
let activeGasHydrationPromise: Promise<void> | null = null;

// In-memory rate limiting for login & setup routes
const loginRateMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxAttempts = 20, windowMs = 5 * 60 * 1000): boolean {
  const now = Date.now();
  if (loginRateMap.size > 2000) {
    for (const [k, v] of loginRateMap.entries()) {
      if (v.resetAt <= now) {
        loginRateMap.delete(k);
      }
    }
  }
  const entry = loginRateMap.get(key);
  if (!entry || entry.resetAt <= now) {
    loginRateMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxAttempts) {
    return false;
  }
  entry.count += 1;
  return true;
}

function ensureAuthDataDir(): void {
  if (!fs.existsSync(AUTH_DATA_DIR)) {
    fs.mkdirSync(AUTH_DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function loadStoredUsers(): StoredUser[] {
  try {
    if (!fs.existsSync(AUTH_USERS_FILE)) return [];
    const raw = fs.readFileSync(AUTH_USERS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveStoredUsers(users: StoredUser[]): void {
  ensureAuthDataDir();
  const tmpFile = `${AUTH_USERS_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(users, null, 2), {
    encoding: 'utf-8',
    mode: 0o600,
  });
  fs.renameSync(tmpFile, AUTH_USERS_FILE);
}

function isValidMemberPhotoUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) &&
    trimmed.length <= 49_000
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' && trimmed.length <= 2048) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function loadMemberPhotos(): Record<string, string> {
  try {
    if (!fs.existsSync(MEMBER_PHOTOS_FILE)) return {};
    const raw = fs.readFileSync(MEMBER_PHOTOS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const safe: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(k)) continue;
      const valid = isValidMemberPhotoUrl(v);
      if (valid) safe[k] = valid;
    }
    return safe;
  } catch {
    return {};
  }
}

function saveMemberPhotos(photos: Record<string, string>): void {
  ensureAuthDataDir();
  const tmpFile = `${MEMBER_PHOTOS_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(photos, null, 2), {
    encoding: 'utf-8',
    mode: 0o600,
  });
  fs.renameSync(tmpFile, MEMBER_PHOTOS_FILE);
}

interface ServerShowcasePhotoItem {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
}

interface ServerShowcaseConfig {
  headline: string;
  subheadline: string;
  slideIntervalSec: number;
  autoCyclePeriod: boolean;
  defaultPeriodMode: 'DAILY' | 'MONTHLY' | 'YEARLY';
  musicMode: 'BUILTIN_SILK' | 'CUSTOM_AUDIO' | 'MUTED';
  customAudioUrl?: string;
  musicVolume: number;
  photos: ServerShowcasePhotoItem[];
  video?: {
    title: string;
    caption: string;
    url: string;
  };
  showQrCode: boolean;
  updatedAt?: string;
}

const DEFAULT_SHOWCASE_CONFIG: ServerShowcaseConfig = {
  headline: 'สืบสานภูมิปัญญาเส้นไหมพื้นบ้าน สู่อัตลักษณ์ลายผ้าขิดหนองบัวลำภู',
  subheadline:
    'คลังเส้นไหมชุมชนมาตรฐานตรานกยูงพระราชทาน เชื่อมโยงผู้เลี้ยงไหมและช่างทอผ้าอย่างยั่งยืน',
  slideIntervalSec: 12,
  autoCyclePeriod: true,
  defaultPeriodMode: 'MONTHLY',
  musicMode: 'BUILTIN_SILK',
  customAudioUrl: '',
  musicVolume: 0.35,
  photos: [
    {
      id: 'photo-reeling',
      title: 'สาวเส้นไหมทองพื้นบ้านด้วยมือ',
      caption: 'คัดสรรเส้นไหมน้อยคุณภาพสูงจากรังไหมเกษตรกรสมาชิก',
      imageUrl: '/src/assets/images/booth_silk_reeling_1796274008889.jpg',
    },
    {
      id: 'photo-weaving',
      title: 'ทอผ้าขิดลายอัตลักษณ์หนองบัวลำภู',
      caption: 'ประณีตทุกเส้นด้ายด้วยกี่ทอพื้นบ้าน สีคราม-ชมพูบัวลุ่มภู',
      imageUrl: '/src/assets/images/booth_khit_weaving_1796274009332.jpg',
    },
    {
      id: 'photo-dyeing',
      title: 'ย้อมสีธรรมชาติจากครามและแก่นไม้',
      caption: 'ภูมิปัญญาสีธรรมชาติที่เป็นมิตรต่อสิ่งแวดล้อมและได้มาตรฐาน GI',
      imageUrl: '/src/assets/images/booth_natural_dyeing_1796274008712.jpg',
    },
    {
      id: 'photo-khit-banner',
      title: 'ลวดลายผ้าขิดสลับหมี่ขอลุ่มภู',
      caption: 'มรดกทางวัฒนธรรมท้องถิ่นจังหวัดหนองบัวลำภู',
      imageUrl: '/src/assets/images/nongbualamphu_khit_banner_1796270806290.jpg',
    },
  ],
  video: {
    title: 'วิดีทัศน์แนะนำธนาคารไหมและวิถีการทอผ้าชุมชน',
    caption: 'กรรมการกลุ่มสามารถเพิ่มลิงก์ YouTube, Google Drive หรือไฟล์ MP4 เพื่อแสดงบนเวทีบูธ',
    url: '',
  },
  showQrCode: true,
};

function sanitizeShowcaseImageUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\/src\/assets\/images\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(trimmed)) {
    return trimmed;
  }
  return isValidMemberPhotoUrl(trimmed);
}

function sanitizeShowcaseHttpsUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function sanitizeShowcaseConfig(raw: unknown): ServerShowcaseConfig {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const validPeriodModes = new Set(['DAILY', 'MONTHLY', 'YEARLY']);
  const validMusicModes = new Set(['BUILTIN_SILK', 'CUSTOM_AUDIO', 'MUTED']);

  const rawInterval = Number(input.slideIntervalSec);
  const slideIntervalSec = Number.isFinite(rawInterval)
    ? Math.min(60, Math.max(5, Math.round(rawInterval)))
    : DEFAULT_SHOWCASE_CONFIG.slideIntervalSec;

  const rawVol = Number(input.musicVolume);
  const musicVolume = Number.isFinite(rawVol)
    ? Math.min(1, Math.max(0, Number(rawVol.toFixed(2))))
    : DEFAULT_SHOWCASE_CONFIG.musicVolume;

  const photos: ServerShowcasePhotoItem[] = [];
  if (Array.isArray(input.photos)) {
    for (const item of input.photos.slice(0, 15)) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const imageUrl = sanitizeShowcaseImageUrl(obj.imageUrl);
      if (!imageUrl) continue;
      const id = cleanProfileText(obj.id, `photo-${photos.length + 1}`, 64);
      const title = cleanProfileText(obj.title, 'ภาพกิจกรรมกลุ่มทอผ้า', 120);
      const caption = cleanProfileText(obj.caption, '', 220, true);
      photos.push({ id, title, caption, imageUrl });
    }
  }

  const rawVideo =
    input.video && typeof input.video === 'object'
      ? (input.video as Record<string, unknown>)
      : null;

  const safeVideoUrl = rawVideo ? sanitizeShowcaseHttpsUrl(rawVideo.url) || '' : '';

  return {
    headline: cleanProfileText(input.headline, DEFAULT_SHOWCASE_CONFIG.headline, 180),
    subheadline: cleanProfileText(
      input.subheadline,
      DEFAULT_SHOWCASE_CONFIG.subheadline,
      320,
      true
    ),
    slideIntervalSec,
    autoCyclePeriod:
      typeof input.autoCyclePeriod === 'boolean'
        ? input.autoCyclePeriod
        : DEFAULT_SHOWCASE_CONFIG.autoCyclePeriod,
    defaultPeriodMode:
      typeof input.defaultPeriodMode === 'string' &&
      validPeriodModes.has(input.defaultPeriodMode)
        ? (input.defaultPeriodMode as 'DAILY' | 'MONTHLY' | 'YEARLY')
        : DEFAULT_SHOWCASE_CONFIG.defaultPeriodMode,
    musicMode:
      typeof input.musicMode === 'string' && validMusicModes.has(input.musicMode)
        ? (input.musicMode as 'BUILTIN_SILK' | 'CUSTOM_AUDIO' | 'MUTED')
        : DEFAULT_SHOWCASE_CONFIG.musicMode,
    customAudioUrl: sanitizeShowcaseHttpsUrl(input.customAudioUrl) || '',
    musicVolume,
    photos: photos.length > 0 ? photos : DEFAULT_SHOWCASE_CONFIG.photos,
    video: {
      title: cleanProfileText(
        rawVideo?.title,
        DEFAULT_SHOWCASE_CONFIG.video?.title || 'วิดีทัศน์แนะนำชุมชน',
        140
      ),
      caption: cleanProfileText(
        rawVideo?.caption,
        DEFAULT_SHOWCASE_CONFIG.video?.caption || '',
        240,
        true
      ),
      url: safeVideoUrl,
    },
    showQrCode:
      typeof input.showQrCode === 'boolean'
        ? input.showQrCode
        : DEFAULT_SHOWCASE_CONFIG.showQrCode,
    updatedAt:
      typeof input.updatedAt === 'string' ? input.updatedAt : undefined,
  };
}

function loadShowcaseConfig(): ServerShowcaseConfig {
  try {
    if (!fs.existsSync(SHOWCASE_CONFIG_FILE)) return DEFAULT_SHOWCASE_CONFIG;
    const raw = fs.readFileSync(SHOWCASE_CONFIG_FILE, 'utf-8');
    return sanitizeShowcaseConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_SHOWCASE_CONFIG;
  }
}

function saveShowcaseConfig(config: ServerShowcaseConfig): void {
  ensureAuthDataDir();
  const tmpFile = `${SHOWCASE_CONFIG_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(config, null, 2), {
    encoding: 'utf-8',
    mode: 0o600,
  });
  fs.renameSync(tmpFile, SHOWCASE_CONFIG_FILE);
}

function cleanDossierNumber(val: unknown, fallback = 0, min = -1e12, max = 1e12): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function cleanDossierText(val: unknown, maxLen = 1000): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function cleanDossierDate(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
}

const DEFAULT_SERICULTURE_DOSSIER = {
  fiscalYearBe: 2570,
  periodStartDate: '',
  periodEndDate: '',
  bankDisplayName: '',
  bankLocation: '',
  chairpersonName: '',
  centerName: 'ศูนย์หม่อนไหมเฉลิมพระเกียรติฯ',
  responsibleAgency: 'สำนักพัฒนาและถ่ายทอดเทคโนโลยีหม่อนไหม กรมหม่อนไหม',
  projectOfficerName: '',
  groupStatus: 'วิสาหกิจชุมชน',
  submissionEmail: 'silkgroup@qsds.go.th',
  bankAccount: {
    bankName: '',
    accountType: 'ออมทรัพย์',
    branch: '',
    accountName: '',
    accountNumber: '',
  },
  loanInterestRatePercent: 0,
  cashEntries: [] as Array<{
    id: string;
    date: string;
    description: string;
    received: number;
    paid: number;
  }>,
  bankEntries: [] as Array<{
    id: string;
    date: string;
    description: string;
    deposit: number;
    withdraw: number;
    interest: number;
  }>,
  expectedOutputs: {} as Record<
    string,
    { productType: string; expectedQty: number; unit: string; estimatedRevenue: number }
  >,
  incomeStatementExtra: {
    silkFabricCashSales: 0,
    otherInputCashSales: 0,
    loanInterestIncome: 0,
    depositInterestIncome: 0,
    otherIncome: 0,
    silkFabricPurchase: 0,
    otherInputPurchase: 0,
    dividendPaid: 0,
    otherExpenses: 0,
  },
  balanceSheetExtra: {
    otherInputInventoryValue: 0,
    silkFabricInventoryValue: 0,
    accruedLoanInterest: 0,
    nonCurrentAssets: 0,
    initialGrantCapital: 0,
    shareCapital: 0,
    entranceFees: 0,
    retainedEarnings: 0,
    accumulatedDepositInterest: 0,
    accountsPayable: 0,
    otherLoans: 0,
    nonCurrentLiabilities: 0,
  },
  training: {
    conductedDate: '',
    participantsCount: 0,
    details: '',
    ruleRevisionNotes: '',
    speakerName: '',
    budgetReceived: 0,
    budgetSpent: 0,
    satisfactionLevel: '',
  },
  governance: {
    committeeList: '',
    regulationsSummary: '',
    lendingPolicySummary: '',
  },
  subsidyBudgetBaht: 0,
  subsidyItems: [] as Array<{
    id: string;
    itemName: string;
    quantity: number;
    unit: string;
    unitPrice: number;
  }>,
  projectSummary: {
    successFactors: '',
    obstacles: '',
    solutions: '',
    recommendations: '',
  },
  activityPhotos: [] as Array<{
    id: string;
    title: string;
    caption: string;
    imageUrl: string;
  }>,
};

function sanitizeSericultureDossier(raw: unknown) {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const bankAcc =
    input.bankAccount && typeof input.bankAccount === 'object'
      ? (input.bankAccount as Record<string, unknown>)
      : {};
  const inc =
    input.incomeStatementExtra && typeof input.incomeStatementExtra === 'object'
      ? (input.incomeStatementExtra as Record<string, unknown>)
      : {};
  const bal =
    input.balanceSheetExtra && typeof input.balanceSheetExtra === 'object'
      ? (input.balanceSheetExtra as Record<string, unknown>)
      : {};
  const tr =
    input.training && typeof input.training === 'object'
      ? (input.training as Record<string, unknown>)
      : {};
  const gov =
    input.governance && typeof input.governance === 'object'
      ? (input.governance as Record<string, unknown>)
      : {};
  const sum =
    input.projectSummary && typeof input.projectSummary === 'object'
      ? (input.projectSummary as Record<string, unknown>)
      : {};

  const cashEntries = Array.isArray(input.cashEntries)
    ? input.cashEntries
        .slice(0, 500)
        .map((item, idx) => {
          const r = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
          return {
            id: cleanDossierText(r.id, 80) || `cash-${idx + 1}`,
            date: cleanDossierDate(r.date) || new Date().toISOString().slice(0, 10),
            description: cleanDossierText(r.description, 300),
            received: cleanDossierNumber(r.received, 0, 0),
            paid: cleanDossierNumber(r.paid, 0, 0),
          };
        })
        .filter((e) => e.description.length > 0 || e.received > 0 || e.paid > 0)
    : [];

  const bankEntries = Array.isArray(input.bankEntries)
    ? input.bankEntries
        .slice(0, 500)
        .map((item, idx) => {
          const r = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
          return {
            id: cleanDossierText(r.id, 80) || `bank-${idx + 1}`,
            date: cleanDossierDate(r.date) || new Date().toISOString().slice(0, 10),
            description: cleanDossierText(r.description, 300),
            deposit: cleanDossierNumber(r.deposit, 0, 0),
            withdraw: cleanDossierNumber(r.withdraw, 0, 0),
            interest: cleanDossierNumber(r.interest, 0, 0),
          };
        })
        .filter((e) => e.description.length > 0 || e.deposit > 0 || e.withdraw > 0 || e.interest > 0)
    : [];

  const expectedOutputs: Record<
    string,
    { productType: string; expectedQty: number; unit: string; estimatedRevenue: number }
  > = {};
  if (input.expectedOutputs && typeof input.expectedOutputs === 'object') {
    const entries = Object.entries(input.expectedOutputs as Record<string, unknown>).slice(0, 500);
    for (const [k, v] of entries) {
      const safeKey = cleanDossierText(k, 80);
      if (!safeKey || !v || typeof v !== 'object') continue;
      const r = v as Record<string, unknown>;
      expectedOutputs[safeKey] = {
        productType: cleanDossierText(r.productType, 200),
        expectedQty: cleanDossierNumber(r.expectedQty, 0, 0),
        unit: cleanDossierText(r.unit, 40) || 'ผืน',
        estimatedRevenue: cleanDossierNumber(r.estimatedRevenue, 0, 0),
      };
    }
  }

  const subsidyItems = Array.isArray(input.subsidyItems)
    ? input.subsidyItems
        .slice(0, 100)
        .map((item, idx) => {
          const r = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
          return {
            id: cleanDossierText(r.id, 80) || `sub-${idx + 1}`,
            itemName: cleanDossierText(r.itemName, 200),
            quantity: cleanDossierNumber(r.quantity, 0, 0),
            unit: cleanDossierText(r.unit, 40) || 'กก.',
            unitPrice: cleanDossierNumber(r.unitPrice, 0, 0),
          };
        })
        .filter((i) => i.itemName.length > 0 || i.quantity > 0 || i.unitPrice > 0)
    : [];

  const activityPhotos = Array.isArray(input.activityPhotos)
    ? input.activityPhotos
        .slice(0, 20)
        .map((item, idx) => {
          const r = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
          const imageUrl = sanitizeShowcaseImageUrl(r.imageUrl);
          if (!imageUrl) return null;
          return {
            id: cleanDossierText(r.id, 80) || `act-${idx + 1}`,
            title: cleanDossierText(r.title, 160),
            caption: cleanDossierText(r.caption, 400),
            imageUrl,
          };
        })
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
    : [];

  const rawEmail = cleanDossierText(input.submissionEmail, 120);
  const safeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
    ? rawEmail
    : DEFAULT_SERICULTURE_DOSSIER.submissionEmail;

  return {
    fiscalYearBe: Math.round(cleanDossierNumber(input.fiscalYearBe, 2570, 2560, 2600)),
    periodStartDate: cleanDossierDate(input.periodStartDate),
    periodEndDate: cleanDossierDate(input.periodEndDate),
    bankDisplayName: cleanDossierText(input.bankDisplayName, 160),
    bankLocation: cleanDossierText(input.bankLocation, 300),
    chairpersonName: cleanDossierText(input.chairpersonName, 160),
    centerName:
      cleanDossierText(input.centerName, 200) || DEFAULT_SERICULTURE_DOSSIER.centerName,
    responsibleAgency:
      cleanDossierText(input.responsibleAgency, 240) ||
      DEFAULT_SERICULTURE_DOSSIER.responsibleAgency,
    projectOfficerName: cleanDossierText(input.projectOfficerName, 160),
    groupStatus:
      cleanDossierText(input.groupStatus, 120) || DEFAULT_SERICULTURE_DOSSIER.groupStatus,
    submissionEmail: safeEmail,
    bankAccount: {
      bankName: cleanDossierText(bankAcc.bankName, 120),
      accountType: cleanDossierText(bankAcc.accountType, 80) || 'ออมทรัพย์',
      branch: cleanDossierText(bankAcc.branch, 120),
      accountName: cleanDossierText(bankAcc.accountName, 160),
      accountNumber: cleanDossierText(bankAcc.accountNumber, 60),
    },
    loanInterestRatePercent: cleanDossierNumber(input.loanInterestRatePercent, 0, 0, 100),
    cashEntries,
    bankEntries,
    expectedOutputs,
    incomeStatementExtra: {
      silkFabricCashSales: cleanDossierNumber(inc.silkFabricCashSales, 0, 0),
      otherInputCashSales: cleanDossierNumber(inc.otherInputCashSales, 0, 0),
      loanInterestIncome: cleanDossierNumber(inc.loanInterestIncome, 0, 0),
      depositInterestIncome: cleanDossierNumber(inc.depositInterestIncome, 0, 0),
      otherIncome: cleanDossierNumber(inc.otherIncome, 0, 0),
      silkFabricPurchase: cleanDossierNumber(inc.silkFabricPurchase, 0, 0),
      otherInputPurchase: cleanDossierNumber(inc.otherInputPurchase, 0, 0),
      dividendPaid: cleanDossierNumber(inc.dividendPaid, 0, 0),
      otherExpenses: cleanDossierNumber(inc.otherExpenses, 0, 0),
    },
    balanceSheetExtra: {
      otherInputInventoryValue: cleanDossierNumber(bal.otherInputInventoryValue, 0, 0),
      silkFabricInventoryValue: cleanDossierNumber(bal.silkFabricInventoryValue, 0, 0),
      accruedLoanInterest: cleanDossierNumber(bal.accruedLoanInterest, 0, 0),
      nonCurrentAssets: cleanDossierNumber(bal.nonCurrentAssets, 0, 0),
      initialGrantCapital: cleanDossierNumber(bal.initialGrantCapital, 0, 0),
      shareCapital: cleanDossierNumber(bal.shareCapital, 0, 0),
      entranceFees: cleanDossierNumber(bal.entranceFees, 0, 0),
      retainedEarnings: cleanDossierNumber(bal.retainedEarnings, 0, -1e12, 1e12),
      accumulatedDepositInterest: cleanDossierNumber(bal.accumulatedDepositInterest, 0, 0),
      accountsPayable: cleanDossierNumber(bal.accountsPayable, 0, 0),
      otherLoans: cleanDossierNumber(bal.otherLoans, 0, 0),
      nonCurrentLiabilities: cleanDossierNumber(bal.nonCurrentLiabilities, 0, 0),
    },
    training: {
      conductedDate: cleanDossierText(tr.conductedDate, 120),
      participantsCount: Math.round(cleanDossierNumber(tr.participantsCount, 0, 0, 10000)),
      details: cleanDossierText(tr.details, 2000),
      ruleRevisionNotes: cleanDossierText(tr.ruleRevisionNotes, 2000),
      speakerName: cleanDossierText(tr.speakerName, 300),
      budgetReceived: cleanDossierNumber(tr.budgetReceived, 0, 0),
      budgetSpent: cleanDossierNumber(tr.budgetSpent, 0, 0),
      satisfactionLevel: cleanDossierText(tr.satisfactionLevel, 160),
    },
    governance: {
      committeeList: cleanDossierText(gov.committeeList, 2000),
      regulationsSummary: cleanDossierText(gov.regulationsSummary, 2000),
      lendingPolicySummary: cleanDossierText(gov.lendingPolicySummary, 2000),
    },
    subsidyBudgetBaht: cleanDossierNumber(input.subsidyBudgetBaht, 0, 0),
    subsidyItems,
    projectSummary: {
      successFactors: cleanDossierText(sum.successFactors, 2000),
      obstacles: cleanDossierText(sum.obstacles, 2000),
      solutions: cleanDossierText(sum.solutions, 2000),
      recommendations: cleanDossierText(sum.recommendations, 2000),
    },
    activityPhotos,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : undefined,
  };
}

function loadSericultureDossier() {
  try {
    if (!fs.existsSync(SERICULTURE_DOSSIER_FILE)) {
      return DEFAULT_SERICULTURE_DOSSIER;
    }
    const raw = fs.readFileSync(SERICULTURE_DOSSIER_FILE, 'utf-8');
    return sanitizeSericultureDossier(JSON.parse(raw));
  } catch {
    return DEFAULT_SERICULTURE_DOSSIER;
  }
}

function saveSericultureDossier(dossier: ReturnType<typeof sanitizeSericultureDossier>): void {
  ensureAuthDataDir();
  const tmpFile = `${SERICULTURE_DOSSIER_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(dossier, null, 2), {
    encoding: 'utf-8',
    mode: 0o600,
  });
  fs.renameSync(tmpFile, SERICULTURE_DOSSIER_FILE);
}

function cleanProfileText(
  val: unknown,
  fallback: string,
  maxLen = 200,
  allowEmpty = false
): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim().slice(0, maxLen);
  if (!trimmed && !allowEmpty) return fallback;
  return trimmed;
}

function sanitizeBankProfileInput(
  raw: unknown,
  strictLogo = false
): { profile?: ServerBankProfile; error?: string } {
  if (!raw || typeof raw !== 'object') {
    return { error: 'รูปแบบข้อมูลธนาคารไม่ถูกต้อง' };
  }
  const obj = raw as Record<string, unknown>;
  const bankName = cleanProfileText(
    obj.bankName,
    DEFAULT_SERVER_BANK_PROFILE.bankName,
    140,
    true
  );
  const organizationName = cleanProfileText(
    obj.organizationName,
    DEFAULT_SERVER_BANK_PROFILE.organizationName,
    180,
    true
  );
  if (!bankName || bankName.length < 2) {
    return { error: 'กรุณาระบุชื่อธนาคารไหม (อย่างน้อย 2 ตัวอักษร)' };
  }
  if (!organizationName || organizationName.length < 2) {
    return { error: 'กรุณาระบุชื่อกลุ่มวิสาหกิจ / หน่วยงาน (อย่างน้อย 2 ตัวอักษร)' };
  }

  const rawDate =
    typeof obj.establishedDate === 'string' ? obj.establishedDate.trim() : '';
  const establishedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? rawDate
    : DEFAULT_SERVER_BANK_PROFILE.establishedDate;

  let logoUrl: string | undefined;
  if (
    obj.logoUrl !== undefined &&
    obj.logoUrl !== null &&
    String(obj.logoUrl).trim() !== ''
  ) {
    const validated = isValidMemberPhotoUrl(obj.logoUrl);
    if (!validated) {
      if (strictLogo) {
        return {
          error:
            'รูปตราสัญลักษณ์ไม่ถูกต้อง (รองรับเฉพาะ JPG, PNG, WEBP ขนาดที่บีบอัดแล้ว)',
        };
      }
    } else {
      logoUrl = validated;
    }
  }

  return {
    profile: {
      bankName,
      organizationName,
      shortTagline: cleanProfileText(
        obj.shortTagline,
        DEFAULT_SERVER_BANK_PROFILE.shortTagline,
        120
      ),
      establishedDate,
      registrationNo: cleanProfileText(
        obj.registrationNo,
        DEFAULT_SERVER_BANK_PROFILE.registrationNo,
        100,
        true
      ),
      address: cleanProfileText(
        obj.address,
        DEFAULT_SERVER_BANK_PROFILE.address,
        180
      ),
      subDistrict: cleanProfileText(
        obj.subDistrict,
        DEFAULT_SERVER_BANK_PROFILE.subDistrict,
        80
      ),
      district: cleanProfileText(
        obj.district,
        DEFAULT_SERVER_BANK_PROFILE.district,
        80
      ),
      province: cleanProfileText(
        obj.province,
        DEFAULT_SERVER_BANK_PROFILE.province,
        80
      ),
      postalCode: cleanProfileText(
        obj.postalCode,
        DEFAULT_SERVER_BANK_PROFILE.postalCode || '',
        16,
        true
      ),
      phone: cleanProfileText(
        obj.phone,
        DEFAULT_SERVER_BANK_PROFILE.phone,
        60,
        true
      ),
      chairpersonName: cleanProfileText(
        obj.chairpersonName,
        DEFAULT_SERVER_BANK_PROFILE.chairpersonName,
        120,
        true
      ),
      registrarTitle: cleanProfileText(
        obj.registrarTitle,
        DEFAULT_SERVER_BANK_PROFILE.registrarTitle,
        120
      ),
      documentFooterNote: cleanProfileText(
        obj.documentFooterNote,
        DEFAULT_SERVER_BANK_PROFILE.documentFooterNote,
        240
      ),
      logoUrl,
      updatedAt:
        typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
          ? obj.updatedAt.trim().slice(0, 64)
          : new Date().toISOString(),
    },
  };
}

function hasSavedBankProfileFile(): boolean {
  return fs.existsSync(BANK_PROFILE_FILE);
}

function loadBankProfile(): ServerBankProfile {
  try {
    if (!fs.existsSync(BANK_PROFILE_FILE)) {
      return { ...DEFAULT_SERVER_BANK_PROFILE };
    }
    const raw = fs.readFileSync(BANK_PROFILE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    const { profile } = sanitizeBankProfileInput(parsed, false);
    return profile || { ...DEFAULT_SERVER_BANK_PROFILE };
  } catch {
    return { ...DEFAULT_SERVER_BANK_PROFILE };
  }
}

function saveBankProfile(profile: ServerBankProfile): void {
  ensureAuthDataDir();
  const tmpFile = `${BANK_PROFILE_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(profile, null, 2), {
    encoding: 'utf-8',
    mode: 0o600,
  });
  fs.renameSync(tmpFile, BANK_PROFILE_FILE);
}

function bankProfileToSheetRows(profile: ServerBankProfile): string[][] {
  return [
    ['field', 'value'],
    ['bankName', profile.bankName],
    ['organizationName', profile.organizationName],
    ['shortTagline', profile.shortTagline],
    ['establishedDate', profile.establishedDate],
    ['registrationNo', profile.registrationNo],
    ['address', profile.address],
    ['subDistrict', profile.subDistrict],
    ['district', profile.district],
    ['province', profile.province],
    ['postalCode', profile.postalCode || ''],
    ['phone', profile.phone],
    ['chairpersonName', profile.chairpersonName],
    ['registrarTitle', profile.registrarTitle],
    ['documentFooterNote', profile.documentFooterNote],
    ['logoUrl', profile.logoUrl || ''],
    ['updatedAt', profile.updatedAt || new Date().toISOString()],
  ];
}

function parseBankProfileFromSheetRows(rows: unknown): ServerBankProfile | null {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const map: Record<string, string> = {};
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const key = String(row[0] ?? '').trim();
    if (!key || key === 'field') continue;
    map[key] = String(row[1] ?? '');
  }
  if (Object.keys(map).length === 0) return null;
  const { profile } = sanitizeBankProfileInput(map, false);
  return profile || null;
}

async function syncBankProfileToGasUrl(
  gasUrl: string,
  profile: ServerBankProfile
): Promise<{ ok: boolean; error?: string }> {
  try {
    const upstream = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'syncAll',
        sheets: {
          BankProfile: bankProfileToSheetRows(profile),
        },
      }),
      redirect: 'follow',
      signal: AbortSignal.timeout(25000),
    });
    const text = await upstream.text();
    if (!upstream.ok) {
      return { ok: false, error: `GAS ตอบกลับสถานะ ${upstream.status}` };
    }
    const { parsed, error } = parseGasJsonResponse<{ ok?: boolean; error?: string }>(text);
    if (error || !parsed) {
      return { ok: false, error: error || 'GAS sync failed' };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกชีต BankProfile ลง GAS ได้',
    };
  }
}

function loadSavedGasUrl(): string | null {
  try {
    if (!fs.existsSync(GAS_CONFIG_FILE)) return null;
    const raw = fs.readFileSync(GAS_CONFIG_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as { gasUrl?: unknown };
    const candidate = typeof parsed?.gasUrl === 'string' ? parsed.gasUrl.trim() : '';
    return candidate && GAS_URL_REGEX.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

function saveServerGasUrl(gasUrl: string): void {
  const trimmed = gasUrl.trim();
  if (!trimmed) {
    if (fs.existsSync(GAS_CONFIG_FILE)) {
      fs.unlinkSync(GAS_CONFIG_FILE);
    }
    return;
  }
  if (!GAS_URL_REGEX.test(trimmed)) return;
  ensureAuthDataDir();
  const tmpFile = `${GAS_CONFIG_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify({ gasUrl: trimmed }, null, 2), {
    encoding: 'utf-8',
    mode: 0o600,
  });
  fs.renameSync(tmpFile, GAS_CONFIG_FILE);
}

function getConfiguredGasUrl(): string | null {
  const envUrl = (process.env.GAS_WEBAPP_URL || '').trim();
  if (envUrl && GAS_URL_REGEX.test(envUrl)) {
    return envUrl;
  }
  return loadSavedGasUrl();
}

function usersToSheetRows(users: StoredUser[]): string[][] {
  return [
    USERS_SHEET_HEADERS,
    ...users.map((u) => [
      u.id,
      u.username,
      u.displayName,
      u.role,
      u.memberCode || '',
      u.salt,
      u.passwordHash,
      u.createdAt,
    ]),
  ];
}

function parseUsersFromSheetRows(rows: unknown): StoredUser[] {
  if (!Array.isArray(rows)) return [];
  const parsed: StoredUser[] = [];
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 7) continue;
    const id = String(row[0] ?? '').trim();
    const username = String(row[1] ?? '').trim().toLowerCase();
    const displayName = String(row[2] ?? '').trim();
    const role = String(row[3] ?? '').trim() as UserRole;
    const memberCodeRaw = String(row[4] ?? '').trim().toUpperCase();
    const salt = String(row[5] ?? '').trim();
    const passwordHash = String(row[6] ?? '').trim();
    const createdAtRaw = String(row[7] ?? '').trim();

    if (id.toLowerCase() === 'id' && username === 'username') continue;
    if (!id || username.length < 3 || !VALID_ROLES.has(role)) continue;
    if (!/^[0-9a-f]{16,}$/i.test(salt) || !/^[0-9a-f]{64,}$/i.test(passwordHash)) {
      continue;
    }

    parsed.push({
      id,
      username,
      displayName: displayName || username,
      role,
      memberCode: role === 'MEMBER' && memberCodeRaw ? memberCodeRaw : undefined,
      salt,
      passwordHash,
      createdAt: createdAtRaw || new Date().toISOString(),
    });
  }
  return parsed;
}

function mergeUsers(
  localUsers: StoredUser[],
  remoteUsers: StoredUser[]
): { merged: StoredUser[]; addedFromRemote: number; addedFromLocal: number } {
  const merged: StoredUser[] = [];
  const seenIds = new Set<string>();
  const seenRoleUser = new Set<string>();
  const localKeys = new Set(localUsers.map((u) => `${u.role}:${u.username}`));
  const remoteKeys = new Set(remoteUsers.map((u) => `${u.role}:${u.username}`));

  let addedFromRemote = 0;
  let addedFromLocal = 0;

  for (const ru of remoteUsers) {
    const key = `${ru.role}:${ru.username}`;
    if (seenIds.has(ru.id) || seenRoleUser.has(key)) continue;
    seenIds.add(ru.id);
    seenRoleUser.add(key);
    merged.push(ru);
    if (!localKeys.has(key)) {
      addedFromRemote += 1;
    }
  }

  for (const lu of localUsers) {
    const key = `${lu.role}:${lu.username}`;
    if (seenIds.has(lu.id) || seenRoleUser.has(key)) continue;
    seenIds.add(lu.id);
    seenRoleUser.add(key);
    merged.push(lu);
    if (!remoteKeys.has(key)) {
      addedFromLocal += 1;
    }
  }

  return { merged, addedFromRemote, addedFromLocal };
}

async function syncUsersToGasUrl(
  gasUrl: string,
  users: StoredUser[]
): Promise<{ ok: boolean; error?: string }> {
  try {
    const upstream = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'syncAll',
        sheets: {
          Users: usersToSheetRows(users),
        },
      }),
      redirect: 'follow',
      signal: AbortSignal.timeout(25000),
    });
    const text = await upstream.text();
    if (!upstream.ok) {
      return { ok: false, error: `GAS ตอบกลับสถานะ ${upstream.status}` };
    }
    const { parsed, error } = parseGasJsonResponse<{ ok?: boolean; error?: string }>(text);
    if (error || !parsed) {
      return { ok: false, error: error || 'GAS sync failed' };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ไม่สามารถบันทึกชีต Users ลง GAS ได้',
    };
  }
}

async function ensureUsersHydratedFromGas(force = false): Promise<void> {
  const gasUrl = getConfiguredGasUrl();
  if (!gasUrl) return;

  const localUsers = loadStoredUsers();
  const now = Date.now();
  const retryCooldownMs = localUsers.length === 0 ? 5_000 : 20_000;
  if (!force) {
    if (hasHydratedFromGasOnBoot && localUsers.length > 0) return;
    if (now - lastGasHydrationAttempt < retryCooldownMs) return;
  }

  if (activeGasHydrationPromise) {
    return activeGasHydrationPromise;
  }

  lastGasHydrationAttempt = now;
  activeGasHydrationPromise = (async () => {
    try {
      const upstream = await fetch(gasUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(22000),
      });
      if (!upstream.ok) return;
      const text = await upstream.text();
      const { parsed: json } = parseGasJsonResponse<{
        ok?: boolean;
        data?: Record<string, unknown>;
      }>(text);
      if (!json?.ok || !json.data || typeof json.data !== 'object') return;

      const remoteUsers = parseUsersFromSheetRows(json.data.Users);
      const remoteBankProfile = parseBankProfileFromSheetRows(json.data.BankProfile);
      hasHydratedFromGasOnBoot = true;

      if (remoteBankProfile && !hasSavedBankProfileFile()) {
        saveBankProfile(remoteBankProfile);
      }

      if (remoteUsers.length > 0) {
        const currentLocal = loadStoredUsers();
        const { merged, addedFromRemote } = mergeUsers(currentLocal, remoteUsers);
        if (addedFromRemote > 0 || currentLocal.length === 0) {
          saveStoredUsers(merged);
        }
      }
    } catch {
      // Fall back to local disk store gracefully
    } finally {
      activeGasHydrationPromise = null;
    }
  })();

  return activeGasHydrationPromise;
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const useSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, useSalt, 64).toString('hex');
  return { salt: useSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + 12 * 60 * 60 * 1000, // 12 hours
  };
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString(
    'base64url'
  );
  const payloadB64 = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const dataToSign = `${headerB64}.${payloadB64}`;
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(dataToSign)
    .digest('base64url');
  return `${dataToSign}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const dataToSign = `${headerB64}.${payloadB64}`;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SIGNING_KEY)
      .update(dataToSign)
      .digest('base64url');
    const sigBuf = Buffer.from(sigB64);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

    const payload = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf-8')
    ) as SessionPayload;
    if (!payload.exp || payload.exp <= Date.now()) return null;
    if (!VALID_ROLES.has(payload.role)) return null;
    return payload;
  } catch {
    return null;
  }
}

function requireAuth(allowedRoles?: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (!match) {
      return res.status(401).json({
        ok: false,
        error: 'กรุณาเข้าสู่ระบบก่อนใช้งานส่วนนี้',
      });
    }
    const payload = verifySessionToken(match[1]);
    if (!payload) {
      return res.status(401).json({
        ok: false,
        error: 'เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่',
      });
    }
    if (allowedRoles && !allowedRoles.includes(payload.role)) {
      return res.status(403).json({
        ok: false,
        error: 'สิทธิ์ผู้ใช้งานของคุณไม่สามารถดำเนินการในส่วนนี้ได้',
      });
    }
    req.authUser = payload;
    return next();
  };
}

function getEnvPasscodeForRole(role: UserRole): string {
  if (role === 'COMMITTEE') return (process.env.COMMITTEE_PASSCODE || '').trim();
  if (role === 'SERICULTURE_OFFICER') return (process.env.OFFICER_PASSCODE || '').trim();
  return (process.env.MEMBER_PASSCODE || '').trim();
}

function resolveGasUrl(requestedUrl?: unknown): string | null {
  if (typeof requestedUrl === 'string' && requestedUrl.trim()) {
    const trimmed = requestedUrl.trim();
    if (!GAS_URL_REGEX.test(trimmed)) {
      return null;
    }
    return trimmed;
  }
  return getConfiguredGasUrl();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  const httpServer = http.createServer(app);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(self), microphone=(), geolocation=()'
    );
    next();
  });
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, status: 'healthy' });
  });

  // --- Role-Based Authentication Endpoints ---

  app.get('/api/auth/status', async (_req, res) => {
    await ensureUsersHydratedFromGas();
    const users = loadStoredUsers();
    const hasCommitteeUser = users.some((u) => u.role === 'COMMITTEE');
    const hasCommitteeEnv = Boolean(getEnvPasscodeForRole('COMMITTEE'));
    const profile = loadBankProfile();
    res.json({
      needsAdminSetup: !hasCommitteeUser && !hasCommitteeEnv,
      hasCommitteeEnv,
      hasOfficerEnv: Boolean(getEnvPasscodeForRole('SERICULTURE_OFFICER')),
      hasMemberEnv: Boolean(getEnvPasscodeForRole('MEMBER')),
      hasGasPersistence: Boolean(getConfiguredGasUrl()),
      bankBranding: {
        bankName: profile.bankName,
        organizationName: profile.organizationName,
        shortTagline: profile.shortTagline,
        logoUrl: profile.logoUrl,
      },
    });
  });

  // Restore existing admin/users from Google Sheet (only while initial setup is needed)
  app.post('/api/auth/restore-from-gas', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`restore:${clientIp}`, 12)) {
      return res.status(429).json({
        ok: false,
        error: 'มีการส่งคำขอมากเกินไป กรุณารอสักครู่แล้วลองใหม่',
      });
    }

    await ensureUsersHydratedFromGas();
    const existingUsers = loadStoredUsers();
    if (
      existingUsers.some((u) => u.role === 'COMMITTEE') ||
      Boolean(getEnvPasscodeForRole('COMMITTEE'))
    ) {
      return res.json({
        ok: true,
        restored: true,
        userCount: existingUsers.length,
        hasBankProfile: hasSavedBankProfileFile(),
      });
    }

    const existingServerGas = getConfiguredGasUrl();
    const requestedGas =
      !existingServerGas && typeof req.body?.gasUrl === 'string'
        ? req.body.gasUrl.trim()
        : '';
    const targetUrl = existingServerGas || resolveGasUrl(requestedGas || undefined);
    if (!targetUrl) {
      return res.status(400).json({
        ok: false,
        error:
          'กรุณาระบุ URL ของ Google Apps Script ให้ถูกต้อง (ขึ้นต้นด้วย https://script.google.com/macros/s/.../exec)',
      });
    }

    try {
      const upstream = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(25000),
      });
      if (!upstream.ok) {
        return res.status(upstream.status).json({
          ok: false,
          error: `GAS Web App ตอบกลับสถานะ ${upstream.status}`,
        });
      }
      const text = await upstream.text();
      const { parsed: json, error: parseError } = parseGasJsonResponse<{
        ok?: boolean;
        data?: Record<string, unknown>;
      }>(text);
      if (parseError || !json?.ok || !json.data || typeof json.data !== 'object') {
        return res.status(502).json({
          ok: false,
          error:
            parseError ||
            'ไม่สามารถอ่านข้อมูลจาก Google Apps Script ได้ กรุณาตรวจสอบสิทธิ์ Deploy เป็น "Anyone (ทุกคน)"',
        });
      }

      if (!existingServerGas && requestedGas) {
        saveServerGasUrl(targetUrl);
      }
      hasHydratedFromGasOnBoot = true;

      const remoteBankProfile = parseBankProfileFromSheetRows(json.data.BankProfile);
      if (remoteBankProfile && !hasSavedBankProfileFile()) {
        saveBankProfile(remoteBankProfile);
      }

      const remoteUsers = parseUsersFromSheetRows(json.data.Users);
      const { merged } = mergeUsers(existingUsers, remoteUsers);
      if (merged.length > 0) {
        saveStoredUsers(merged);
      }

      const hasCommittee = merged.some((u) => u.role === 'COMMITTEE');
      return res.json({
        ok: true,
        restored: hasCommittee,
        userCount: merged.length,
        hasBankProfile: Boolean(remoteBankProfile),
      });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'ไม่สามารถเชื่อมต่อ Google Sheet เพื่อดึงบัญชีผู้ใช้เดิมได้',
      });
    }
  });

  // One-time bootstrap route for initial Committee Admin setup
  app.post('/api/auth/setup-admin', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`setup:${clientIp}`, 10)) {
      return res.status(429).json({
        ok: false,
        error: 'มีการส่งคำขอมากเกินไป กรุณารอสักครู่แล้วลองใหม่',
      });
    }

    await ensureUsersHydratedFromGas();
    const users = loadStoredUsers();
    const hasCommitteeUser = users.some((u) => u.role === 'COMMITTEE');
    const hasCommitteeEnv = Boolean(getEnvPasscodeForRole('COMMITTEE'));

    if (hasCommitteeUser || hasCommitteeEnv) {
      return res.status(403).json({
        ok: false,
        error: 'ระบบมีบัญชีกรรมการผู้ดูแลแล้ว กรุณาเข้าสู่ระบบตามปกติ',
      });
    }

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawDisplayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const requestedGas =
      typeof req.body?.gasUrl === 'string' ? req.body.gasUrl.trim() : '';

    if (rawUsername.length < 3 || rawUsername.length > 64) {
      return res.status(400).json({
        ok: false,
        error: 'ชื่อผู้ใช้ต้องมีความยาว 3-64 ตัวอักษร',
      });
    }
    if (rawPassword.length < 6 || rawPassword.length > 128) {
      return res.status(400).json({
        ok: false,
        error: 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร',
      });
    }

    if (!getConfiguredGasUrl() && requestedGas && GAS_URL_REGEX.test(requestedGas)) {
      saveServerGasUrl(requestedGas);
    }

    const { salt, hash } = hashPassword(rawPassword);
    const adminUser: StoredUser = {
      id: `usr-${crypto.randomUUID()}`,
      username: rawUsername.toLowerCase(),
      displayName: rawDisplayName || rawUsername,
      role: 'COMMITTEE',
      salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };

    const nextUsers = [...users, adminUser];
    saveStoredUsers(nextUsers);

    const configuredGas = getConfiguredGasUrl();
    let sheetSynced = false;
    if (configuredGas) {
      const syncRes = await syncUsersToGasUrl(configuredGas, nextUsers);
      sheetSynced = syncRes.ok;
    }

    const token = signSessionToken({
      sub: adminUser.id,
      username: adminUser.username,
      displayName: adminUser.displayName,
      role: adminUser.role,
    });

    return res.status(201).json({
      ok: true,
      token,
      sheetSynced,
      user: {
        id: adminUser.id,
        username: adminUser.username,
        displayName: adminUser.displayName,
        role: adminUser.role,
      },
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`login:${clientIp}`, 25)) {
      return res.status(429).json({
        ok: false,
        error: 'พยายามเข้าสู่ระบบหลายครั้งเกินกำหนด กรุณารอสักครู่แล้วลองใหม่',
      });
    }

    const rawRole = req.body?.role;
    const hasExplicitRole =
      typeof rawRole === 'string' && VALID_ROLES.has(rawRole as UserRole);
    if (
      rawRole !== undefined &&
      rawRole !== null &&
      rawRole !== 'AUTO' &&
      !hasExplicitRole
    ) {
      return res.status(400).json({
        ok: false,
        error: 'สิทธิ์ผู้ใช้งานที่ระบุไม่ถูกต้อง',
      });
    }
    const requestedRole: UserRole | null = hasExplicitRole
      ? (rawRole as UserRole)
      : null;

    const rawUsername =
      typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPassword =
      typeof req.body?.password === 'string' ? req.body.password : '';
    const rawMemberCode =
      typeof req.body?.memberCode === 'string'
        ? req.body.memberCode.trim().toUpperCase()
        : '';

    if (!rawPassword || rawPassword.length > 128) {
      return res.status(400).json({
        ok: false,
        error: 'กรุณากรอกรหัสผ่านให้ครบถ้วน',
      });
    }

    // 1. Check stored scrypt-hashed user accounts (hydrating from GAS sheet if needed)
    let users = loadStoredUsers();
    const normalizedInput = rawUsername.toLowerCase();

    const findCandidates = (list: StoredUser[]): StoredUser[] =>
      list.filter((u) => {
        if (requestedRole && u.role !== requestedRole) return false;
        const usernameMatch = u.username === normalizedInput;
        const memberCodeMatch = Boolean(
          u.memberCode && u.memberCode.toLowerCase() === normalizedInput
        );
        return usernameMatch || memberCodeMatch;
      });

    let candidates = normalizedInput ? findCandidates(users) : [];

    if (candidates.length === 0 && normalizedInput && getConfiguredGasUrl()) {
      await ensureUsersHydratedFromGas(false);
      users = loadStoredUsers();
      candidates = findCandidates(users);
    }

    const matchedUser = candidates.find((u) =>
      verifyPassword(rawPassword, u.salt, u.passwordHash)
    );

    if (matchedUser) {
      const token = signSessionToken({
        sub: matchedUser.id,
        username: matchedUser.username,
        displayName: matchedUser.displayName,
        role: matchedUser.role,
        memberCode: matchedUser.memberCode,
      });
      return res.json({
        ok: true,
        token,
        user: {
          id: matchedUser.id,
          username: matchedUser.username,
          displayName: matchedUser.displayName,
          role: matchedUser.role,
          memberCode: matchedUser.memberCode,
        },
      });
    }

    // 2. Check optional environment-configured passcode override
    const rolesToCheck: UserRole[] = requestedRole
      ? [requestedRole]
      : ['COMMITTEE', 'SERICULTURE_OFFICER', 'MEMBER'];

    for (const candidateRole of rolesToCheck) {
      const envPasscode = getEnvPasscodeForRole(candidateRole);
      if (envPasscode && timingSafeTextEqual(rawPassword, envPasscode)) {
        const displayFallback =
          candidateRole === 'COMMITTEE'
            ? rawUsername || 'กรรมการผู้ดูแลคลัง'
            : candidateRole === 'SERICULTURE_OFFICER'
              ? rawUsername || 'เจ้าหน้าที่กรมหม่อนไหม'
              : rawUsername ||
                (rawMemberCode ? `สมาชิก ${rawMemberCode}` : 'สมาชิกธนาคารไหม');
        const resolvedMemberCode =
          candidateRole === 'MEMBER'
            ? rawMemberCode ||
              (/^WHS-\d+$/i.test(rawUsername)
                ? rawUsername.toUpperCase()
                : undefined)
            : undefined;
        const subId = `env-${candidateRole.toLowerCase()}-${normalizedInput || 'default'}`;

        const token = signSessionToken({
          sub: subId,
          username: normalizedInput || candidateRole.toLowerCase(),
          displayName: displayFallback,
          role: candidateRole,
          memberCode: resolvedMemberCode,
        });
        return res.json({
          ok: true,
          token,
          user: {
            id: subId,
            username: normalizedInput || candidateRole.toLowerCase(),
            displayName: displayFallback,
            role: candidateRole,
            memberCode: resolvedMemberCode,
          },
        });
      }
    }

    return res.status(401).json({
      ok: false,
      error: 'ชื่อผู้ใช้ หรือรหัสผ่านไม่ถูกต้อง',
    });
  });

  app.get('/api/auth/me', requireAuth(), (req: AuthenticatedRequest, res) => {
    res.json({
      ok: true,
      user: {
        id: req.authUser!.sub,
        username: req.authUser!.username,
        displayName: req.authUser!.displayName,
        role: req.authUser!.role,
        memberCode: req.authUser!.memberCode,
      },
    });
  });

  app.post('/api/auth/change-password', requireAuth(), async (req: AuthenticatedRequest, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`chg-pwd:${req.authUser!.sub}:${clientIp}`, 12)) {
      return res.status(429).json({
        ok: false,
        error: 'มีการเปลี่ยนรหัสผ่านบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่',
      });
    }

    const userId = req.authUser!.sub;
    if (userId.startsWith('env-')) {
      return res.status(400).json({
        ok: false,
        error: 'บัญชีรหัสผ่านด่วนไม่สามารถเปลี่ยนรหัสผ่านผ่านหน้าเว็บได้ กรุณาให้กรรมการสร้างบัญชีส่วนตัวให้',
      });
    }

    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || currentPassword.length > 128) {
      return res.status(400).json({
        ok: false,
        error: 'กรุณากรอกรหัสผ่านเดิมให้ถูกต้อง',
      });
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({
        ok: false,
        error: 'รหัสผ่านใหม่ต้องมีความยาว 6-128 ตัวอักษร',
      });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({
        ok: false,
        error: 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม',
      });
    }

    const users = loadStoredUsers();
    const targetIdx = users.findIndex((u) => u.id === userId);
    if (targetIdx === -1) {
      return res.status(404).json({
        ok: false,
        error: 'ไม่พบบัญชีผู้ใช้ในระบบ',
      });
    }

    const target = users[targetIdx];
    if (!verifyPassword(currentPassword, target.salt, target.passwordHash)) {
      return res.status(401).json({
        ok: false,
        error: 'รหัสผ่านเดิมไม่ถูกต้อง',
      });
    }

    const { salt, hash } = hashPassword(newPassword);
    const nextUsers = users.map((u, idx) =>
      idx === targetIdx ? { ...u, salt, passwordHash: hash } : u
    );
    saveStoredUsers(nextUsers);

    const configuredGas = getConfiguredGasUrl();
    let sheetSynced = false;
    let sheetSyncError: string | undefined;
    if (configuredGas) {
      const syncRes = await syncUsersToGasUrl(configuredGas, nextUsers);
      sheetSynced = syncRes.ok;
      sheetSyncError = syncRes.error;
    }

    return res.json({
      ok: true,
      sheetSynced,
      sheetSyncError,
    });
  });

  // Committee-only account management
  app.get('/api/auth/users', requireAuth(['COMMITTEE']), (_req, res) => {
    const users = loadStoredUsers().map((u) => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      role: u.role,
      memberCode: u.memberCode,
      createdAt: u.createdAt,
    }));
    res.json({
      ok: true,
      users,
      hasGasConfigured: Boolean(getConfiguredGasUrl()),
    });
  });

  app.post('/api/auth/users', requireAuth(['COMMITTEE']), async (req, res) => {
    const role = req.body?.role as UserRole;
    const rawUsername =
      typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const rawDisplayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const rawMemberCode =
      typeof req.body?.memberCode === 'string' ? req.body.memberCode.trim().toUpperCase() : '';

    if (!VALID_ROLES.has(role)) {
      return res.status(400).json({ ok: false, error: 'สิทธิ์ผู้ใช้งานไม่ถูกต้อง' });
    }
    if (rawUsername.length < 3 || rawUsername.length > 64) {
      return res.status(400).json({
        ok: false,
        error: 'ชื่อผู้ใช้ต้องมีความยาว 3-64 ตัวอักษร',
      });
    }
    if (rawPassword.length < 6 || rawPassword.length > 128) {
      return res.status(400).json({
        ok: false,
        error: 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร',
      });
    }

    const users = loadStoredUsers();
    if (users.some((u) => u.username === rawUsername && u.role === role)) {
      return res.status(409).json({
        ok: false,
        error: 'มีชื่อผู้ใช้นี้ในสิทธิ์ที่เลือกอยู่แล้ว',
      });
    }

    const { salt, hash } = hashPassword(rawPassword);
    const created: StoredUser = {
      id: `usr-${crypto.randomUUID()}`,
      username: rawUsername,
      displayName: rawDisplayName || rawUsername,
      role,
      memberCode: role === 'MEMBER' && rawMemberCode ? rawMemberCode : undefined,
      salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };
    const nextUsers = [...users, created];
    saveStoredUsers(nextUsers);

    const configuredGas = getConfiguredGasUrl();
    let sheetSynced = false;
    let sheetSyncError: string | undefined;
    if (configuredGas) {
      const syncRes = await syncUsersToGasUrl(configuredGas, nextUsers);
      sheetSynced = syncRes.ok;
      sheetSyncError = syncRes.error;
    }

    return res.status(201).json({
      ok: true,
      sheetSynced,
      sheetSyncError,
      user: {
        id: created.id,
        username: created.username,
        displayName: created.displayName,
        role: created.role,
        memberCode: created.memberCode,
        createdAt: created.createdAt,
      },
    });
  });

  app.delete(
    '/api/auth/users/:id',
    requireAuth(['COMMITTEE']),
    async (req: AuthenticatedRequest, res) => {
      const targetId = String(req.params.id || '');
      if (targetId === req.authUser?.sub) {
        return res.status(400).json({
          ok: false,
          error: 'ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้',
        });
      }
      const users = loadStoredUsers();
      const target = users.find((u) => u.id === targetId);
      if (!target) {
        return res.status(404).json({ ok: false, error: 'ไม่พบบัญชีผู้ใช้' });
      }
      if (
        target.role === 'COMMITTEE' &&
        users.filter((u) => u.role === 'COMMITTEE').length <= 1 &&
        !getEnvPasscodeForRole('COMMITTEE')
      ) {
        return res.status(400).json({
          ok: false,
          error: 'ต้องมีบัญชีกรรมการผู้ดูแลระบบอย่างน้อย 1 บัญชี',
        });
      }
      const nextUsers = users.filter((u) => u.id !== targetId);
      saveStoredUsers(nextUsers);

      const configuredGas = getConfiguredGasUrl();
      let sheetSynced = false;
      let sheetSyncError: string | undefined;
      if (configuredGas) {
        const syncRes = await syncUsersToGasUrl(configuredGas, nextUsers);
        sheetSynced = syncRes.ok;
        sheetSyncError = syncRes.error;
      }

      return res.json({ ok: true, sheetSynced, sheetSyncError });
    }
  );

  // Sync Users sheet with GAS (Committee-only)
  app.post('/api/auth/users/sync-gas', requireAuth(['COMMITTEE']), async (req, res) => {
    try {
      const requestedGas = typeof req.body?.gasUrl === 'string' ? req.body.gasUrl.trim() : '';
      const targetUrl = resolveGasUrl(requestedGas || undefined);
      if (!targetUrl) {
        return res.status(400).json({
          ok: false,
          error: 'ยังไม่ได้ตั้งค่า GAS Web App URL ที่ถูกต้อง',
        });
      }
      if (requestedGas) {
        saveServerGasUrl(targetUrl);
      }

      const mode = req.body?.mode === 'push' ? 'push' : 'merge';
      const localUsers = loadStoredUsers();

      if (mode === 'push') {
        const syncRes = await syncUsersToGasUrl(targetUrl, localUsers);
        if (!syncRes.ok) {
          return res.status(502).json({
            ok: false,
            error: syncRes.error || 'ส่งข้อมูลชีต Users ไปยัง GAS ไม่สำเร็จ',
          });
        }
        return res.json({
          ok: true,
          userCount: localUsers.length,
          addedFromSheet: 0,
        });
      }

      const upstream = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(25000),
      });
      if (!upstream.ok) {
        return res.status(upstream.status).json({
          ok: false,
          error: `GAS Web App ตอบกลับสถานะ ${upstream.status}`,
        });
      }
      const text = await upstream.text();
      const { parsed: json, error: parseError } = parseGasJsonResponse<{
        ok?: boolean;
        data?: Record<string, unknown>;
      }>(text);
      if (parseError || !json) {
        return res.status(502).json({
          ok: false,
          error: parseError || 'ไม่สามารถอ่านผลลัพธ์จาก GAS Web App ได้',
        });
      }
      const hasUsersTab = Boolean(
        json?.data &&
          typeof json.data === 'object' &&
          Object.prototype.hasOwnProperty.call(json.data, 'Users')
      );
      const remoteUsers = parseUsersFromSheetRows(json?.data?.Users);
      const { merged, addedFromRemote, addedFromLocal } = mergeUsers(localUsers, remoteUsers);

      if (addedFromRemote > 0) {
        saveStoredUsers(merged);
      }
      if (addedFromLocal > 0 || !hasUsersTab || remoteUsers.length === 0) {
        await syncUsersToGasUrl(targetUrl, merged);
      }

      return res.json({
        ok: true,
        userCount: merged.length,
        addedFromSheet: addedFromRemote,
        hasUsersTab,
      });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'ซิงค์ชีต Users ผ่าน GAS ไม่สำเร็จ',
      });
    }
  });

  // Sync Users sheet with Direct Google Sheets API (Committee-only, hashes stay on server)
  app.post(
    '/api/auth/users/sync-google-sheet',
    requireAuth(['COMMITTEE']),
    async (req, res) => {
      try {
        const googleTokenHeader = req.headers['x-google-access-token'];
        const accessToken =
          typeof googleTokenHeader === 'string' ? googleTokenHeader.trim() : '';
        const spreadsheetId =
          typeof req.body?.spreadsheetId === 'string' ? req.body.spreadsheetId.trim() : '';
        const mode = req.body?.mode === 'push' ? 'push' : 'merge';

        if (!accessToken) {
          return res.status(401).json({
            ok: false,
            error: 'ไม่พบสิทธิ์การเข้าถึง Google Sheets (กรุณาเข้าสู่ระบบ Google อีกครั้ง)',
          });
        }
        if (!/^[a-zA-Z0-9-_]{10,128}$/.test(spreadsheetId)) {
          return res.status(400).json({
            ok: false,
            error: 'รหัสสเปรดชีต (Spreadsheet ID) ไม่ถูกต้อง',
          });
        }

        const sheetsBase = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
          spreadsheetId
        )}`;
        const metaRes = await fetch(
          `${sheetsBase}?fields=sheets.properties.title`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );
        if (!metaRes.ok) {
          return res.status(metaRes.status).json({
            ok: false,
            error: 'ไม่สามารถอ่านข้อมูลแท็บของสเปรดชีตได้',
          });
        }
        const metaJson = (await metaRes.json()) as {
          sheets?: Array<{ properties?: { title?: string } }>;
        };
        const sheetTitles = new Set(
          (metaJson.sheets || []).map((s) => s.properties?.title || '')
        );

        if (!sheetTitles.has('Users')) {
          const addRes = await fetch(`${sheetsBase}:batchUpdate`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              requests: [
                {
                  addSheet: {
                    properties: {
                      title: 'Users',
                      gridProperties: { frozenRowCount: 1 },
                    },
                  },
                },
              ],
            }),
          });
          if (!addRes.ok) {
            return res.status(addRes.status).json({
              ok: false,
              error: 'ไม่สามารถสร้างแท็บ Users ใน Google Sheets ได้',
            });
          }
        }

        const localUsers = loadStoredUsers();
        let nextUsers = localUsers;
        let addedFromRemote = 0;
        let shouldWriteSheet = mode === 'push';

        if (mode === 'merge') {
          const readRes = await fetch(
            `${sheetsBase}/values/${encodeURIComponent('Users!A2:H')}`,
            {
              headers: { Authorization: `Bearer ${accessToken}` },
            }
          );
          if (readRes.ok) {
            const readJson = (await readRes.json()) as { values?: unknown[][] };
            const remoteUsers = parseUsersFromSheetRows(readJson.values || []);
            const mergedResult = mergeUsers(localUsers, remoteUsers);
            nextUsers = mergedResult.merged;
            addedFromRemote = mergedResult.addedFromRemote;
            if (addedFromRemote > 0) {
              saveStoredUsers(nextUsers);
            }
            if (mergedResult.addedFromLocal > 0 || remoteUsers.length === 0) {
              shouldWriteSheet = true;
            }
          } else {
            shouldWriteSheet = true;
          }
        }

        if (shouldWriteSheet) {
          await fetch(`${sheetsBase}/values/${encodeURIComponent('Users!A:H')}:clear`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
          });

          const writeRes = await fetch(
            `${sheetsBase}/values/${encodeURIComponent(
              'Users!A1'
            )}?valueInputOption=USER_ENTERED`,
            {
              method: 'PUT',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                values: usersToSheetRows(nextUsers),
              }),
            }
          );
          if (!writeRes.ok) {
            return res.status(writeRes.status).json({
              ok: false,
              error: 'ไม่สามารถบันทึกข้อมูลผู้ใช้ลงแท็บ Users ใน Google Sheets ได้',
            });
          }
        }

        return res.json({
          ok: true,
          userCount: nextUsers.length,
          addedFromSheet: addedFromRemote,
        });
      } catch (err) {
        return res.status(500).json({
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'ซิงค์แท็บ Users กับ Google Sheets ไม่สำเร็จ',
        });
      }
    }
  );

  // --- Member Photo Persistence Endpoints (Authenticated) ---

  app.get('/api/members/photos', requireAuth(), (req: AuthenticatedRequest, res) => {
    if (req.authUser?.role === 'MEMBER') {
      return res.json({ ok: true, photos: {} });
    }
    res.json({ ok: true, photos: loadMemberPhotos() });
  });

  app.put('/api/members/:id/photo', requireAuth(['COMMITTEE']), (req, res) => {
    const memberId = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(memberId)) {
      return res.status(400).json({ ok: false, error: 'รหัสสมาชิกไม่ถูกต้อง' });
    }

    const rawPhoto = req.body?.photoUrl;
    const photos = loadMemberPhotos();

    if (rawPhoto === null || rawPhoto === undefined || rawPhoto === '') {
      delete photos[memberId];
      saveMemberPhotos(photos);
      return res.json({ ok: true, photoUrl: null });
    }

    const validUrl = isValidMemberPhotoUrl(rawPhoto);
    if (!validUrl) {
      return res.status(400).json({
        ok: false,
        error: 'รูปแบบหรือขนาดรูปภาพไม่รองรับ (รองรับเฉพาะ JPG, PNG, WEBP ขนาดที่บีบอัดแล้ว)',
      });
    }

    photos[memberId] = validUrl;
    saveMemberPhotos(photos);
    return res.json({ ok: true, photoUrl: validUrl });
  });

  // --- Bank Profile Settings Endpoints (Authenticated) ---

  app.get('/api/bank-profile', requireAuth(), (_req, res) => {
    res.json({
      ok: true,
      bankProfile: loadBankProfile(),
      hasGasConfigured: Boolean(getConfiguredGasUrl()),
    });
  });

  app.put('/api/bank-profile', requireAuth(['COMMITTEE']), async (req: AuthenticatedRequest, res) => {
    const { profile, error } = sanitizeBankProfileInput(
      {
        ...(req.body && typeof req.body === 'object' ? req.body : {}),
        updatedAt: new Date().toISOString(),
      },
      true
    );
    if (!profile || error) {
      return res.status(400).json({
        ok: false,
        error: error || 'ข้อมูลธนาคารไม่ถูกต้อง',
      });
    }

    saveBankProfile(profile);

    const requestedGas =
      typeof req.body?.gasUrl === 'string' ? req.body.gasUrl.trim() : '';
    const targetGas = resolveGasUrl(requestedGas || undefined);
    if (requestedGas && targetGas) {
      saveServerGasUrl(targetGas);
    }

    let sheetSynced = false;
    let sheetSyncError: string | undefined;
    if (targetGas) {
      const syncRes = await syncBankProfileToGasUrl(targetGas, profile);
      sheetSynced = syncRes.ok;
      sheetSyncError = syncRes.error;
    }

    return res.json({
      ok: true,
      bankProfile: profile,
      sheetSynced,
      sheetSyncError,
    });
  });

  // --- Booth Showcase Config Endpoints (Authenticated) ---

  app.get('/api/showcase-config', requireAuth(['COMMITTEE', 'SERICULTURE_OFFICER']), (_req, res) => {
    res.json({
      ok: true,
      showcaseConfig: loadShowcaseConfig(),
    });
  });

  app.put('/api/showcase-config', requireAuth(['COMMITTEE']), (req: AuthenticatedRequest, res) => {
    const sanitized = sanitizeShowcaseConfig({
      ...(req.body && typeof req.body === 'object' ? req.body : {}),
      updatedAt: new Date().toISOString(),
    });
    saveShowcaseConfig(sanitized);
    return res.json({
      ok: true,
      showcaseConfig: sanitized,
    });
  });

  // --- Official FY2570 Sericulture Accounting & Report Dossier Endpoints ---

  app.get('/api/sericulture-dossier', requireAuth(['COMMITTEE', 'SERICULTURE_OFFICER']), (_req, res) => {
    res.json({
      ok: true,
      dossier: loadSericultureDossier(),
    });
  });

  app.put('/api/sericulture-dossier', requireAuth(['COMMITTEE']), (req: AuthenticatedRequest, res) => {
    const sanitized = sanitizeSericultureDossier({
      ...(req.body && typeof req.body === 'object' ? req.body : {}),
      updatedAt: new Date().toISOString(),
    });
    saveSericultureDossier(sanitized);
    return res.json({
      ok: true,
      dossier: sanitized,
    });
  });

  // --- GAS Proxy Endpoints (Authenticated) ---

  app.get('/api/gas/status', requireAuth(), (_req, res) => {
    res.json({ configured: Boolean(getConfiguredGasUrl()) });
  });

  app.get('/api/gas/config', requireAuth(['COMMITTEE']), (_req, res) => {
    const envUrl = (process.env.GAS_WEBAPP_URL || '').trim();
    const hasServerEnv = Boolean(envUrl && GAS_URL_REGEX.test(envUrl));
    const configured = Boolean(getConfiguredGasUrl());
    res.json({
      configured,
      hasServerEnv,
      hasSavedConfig: Boolean(loadSavedGasUrl()),
    });
  });

  app.delete('/api/gas/config', requireAuth(['COMMITTEE']), (_req, res) => {
    saveServerGasUrl('');
    res.json({ ok: true });
  });

  app.post('/api/gas/fetch', requireAuth(), async (req: AuthenticatedRequest, res) => {
    try {
      const isCommittee = req.authUser?.role === 'COMMITTEE';
      const requestedGas =
        isCommittee && typeof req.body?.gasUrl === 'string'
          ? req.body.gasUrl.trim()
          : '';
      const targetUrl = isCommittee
        ? resolveGasUrl(requestedGas || undefined)
        : getConfiguredGasUrl();

      if (!targetUrl) {
        return res.status(400).json({
          ok: false,
          error:
            'URL ของ Google Apps Script ไม่ถูกต้อง (ต้องขึ้นต้นด้วย https://script.google.com/macros/s/.../exec)',
        });
      }

      if (isCommittee && requestedGas) {
        saveServerGasUrl(targetUrl);
      }

      const upstream = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(25000),
      });

      const text = await upstream.text();
      if (!upstream.ok) {
        return res.status(upstream.status).json({
          ok: false,
          error: `GAS Web App ตอบกลับสถานะ ${upstream.status}`,
        });
      }

      const { parsed: json, error: parseError } = parseGasJsonResponse<{
        ok?: boolean;
        data?: Record<string, unknown>;
        hasUsersTab?: boolean;
        hasBankProfileTab?: boolean;
      }>(text);

      if (parseError || !json) {
        return res.status(502).json({
          ok: false,
          error:
            parseError ||
            'GAS Web App ไม่ได้ส่งข้อมูล JSON กลับมา กรุณาตรวจสอบสิทธิ์ Deploy เป็น "Anyone (ทุกคน)"',
        });
      }

      let hasUsersTab = false;
      let hasBankProfileTab = false;
      if (json?.data && typeof json.data === 'object') {
        hasUsersTab = Object.prototype.hasOwnProperty.call(json.data, 'Users');
        hasBankProfileTab = Object.prototype.hasOwnProperty.call(
          json.data,
          'BankProfile'
        );
        const remoteUsers = parseUsersFromSheetRows(json.data.Users);
        // Strictly strip password hashes & salts before responding to browser
        delete json.data.Users;
        hasHydratedFromGasOnBoot = true;

        const remoteBankProfile = parseBankProfileFromSheetRows(
          json.data.BankProfile
        );
        if (remoteBankProfile) {
          const localProfile = loadBankProfile();
          const remoteTime = Date.parse(remoteBankProfile.updatedAt || '') || 0;
          const localTime = Date.parse(localProfile.updatedAt || '') || 0;
          if (!hasSavedBankProfileFile() || remoteTime >= localTime) {
            saveBankProfile(remoteBankProfile);
          }
        } else if (isCommittee && hasSavedBankProfileFile()) {
          await syncBankProfileToGasUrl(targetUrl, loadBankProfile());
        }

        const localUsers = loadStoredUsers();
        const { merged, addedFromRemote, addedFromLocal } = mergeUsers(
          localUsers,
          remoteUsers
        );
        if (addedFromRemote > 0) {
          saveStoredUsers(merged);
        }
        if (isCommittee && (addedFromLocal > 0 || (localUsers.length > 0 && remoteUsers.length === 0))) {
          await syncUsersToGasUrl(targetUrl, merged);
        }

        // Redact other members' PII and private financial details when caller is MEMBER
        if (req.authUser?.role === 'MEMBER') {
          const boundCode = (req.authUser.memberCode || '').trim().toUpperCase();
          let ownMemberId: string | null = null;
          if (Array.isArray(json.data.Members)) {
            const rawMembers = json.data.Members as unknown[][];
            const redactedMembers: unknown[][] = [];
            for (const row of rawMembers) {
              if (!Array.isArray(row)) continue;
              const rowId = String(row[0] ?? '').trim();
              const rowCode = String(row[1] ?? '').trim().toUpperCase();
              const isOwn = Boolean(boundCode && rowCode === boundCode);
              if (isOwn) {
                ownMemberId = rowId || rowCode;
                const ownRow = [...row];
                if (!ownRow[12] && ownMemberId) {
                  const savedPhotos = loadMemberPhotos();
                  if (savedPhotos[ownMemberId]) {
                    ownRow[12] = savedPhotos[ownMemberId];
                  }
                }
                redactedMembers.push(ownRow);
              } else {
                const masked = [...row];
                masked[3] = ''; // nationalId
                masked[4] = ''; // phone
                masked[5] = ''; // village
                masked[6] = ''; // subDistrict
                masked[7] = ''; // district
                masked[12] = ''; // photoUrl
                if (masked.length > 13) masked[13] = ''; // province
                if (masked.length > 14) masked[14] = ''; // postalCode
                redactedMembers.push(masked);
              }
            }
            json.data.Members = redactedMembers;
          }

          if (Array.isArray(json.data.Transactions)) {
            const rawTxs = json.data.Transactions as unknown[][];
            json.data.Transactions = rawTxs.map((row) => {
              if (!Array.isArray(row)) return row;
              const txMemberId = String(row[5] ?? '').trim();
              const isOwnTx = Boolean(
                (ownMemberId && txMemberId === ownMemberId) ||
                  (boundCode && txMemberId.toUpperCase() === boundCode)
              );
              if (isOwnTx) return row;
              const maskedTx = [...row];
              maskedTx[1] = 'REDACTED'; // receiptNo
              maskedTx[5] = 'member-redacted'; // memberId
              maskedTx[17] = ''; // recordedBy
              maskedTx[18] = ''; // notes
              maskedTx[20] = ''; // repaidFabricDetail
              maskedTx[23] = ''; // voidedBy
              maskedTx[24] = ''; // voidReason
              return maskedTx;
            });
          }
        }
      }
      json.hasUsersTab = hasUsersTab;
      json.hasBankProfileTab = hasBankProfileTab;

      return res.json(json);
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error:
          err instanceof Error ? err.message : 'เชื่อมต่อ GAS Web App ไม่สำเร็จ',
      });
    }
  });

  app.post('/api/gas/sync', requireAuth(['COMMITTEE']), async (req, res) => {
    try {
      const requestedGas =
        typeof req.body?.gasUrl === 'string' ? req.body.gasUrl.trim() : '';
      const targetUrl = resolveGasUrl(requestedGas || undefined);
      if (!targetUrl) {
        return res.status(400).json({
          ok: false,
          error:
            'URL ของ Google Apps Script ไม่ถูกต้อง (ต้องขึ้นต้นด้วย https://script.google.com/macros/s/.../exec)',
        });
      }

      if (requestedGas) {
        saveServerGasUrl(targetUrl);
      }

      const incomingSheets =
        req.body?.sheets && typeof req.body.sheets === 'object'
          ? { ...(req.body.sheets as Record<string, unknown>) }
          : {};
      // Prevent client payloads from touching the server-managed Users sheet
      delete incomingSheets.Users;

      // Mirror incoming BankProfile rows to server disk storage for instant cross-device reads
      if (incomingSheets.BankProfile) {
        const parsedIncomingProfile = parseBankProfileFromSheetRows(
          incomingSheets.BankProfile
        );
        if (parsedIncomingProfile) {
          saveBankProfile(parsedIncomingProfile);
        }
      }

      const payload = {
        action: req.body?.action || 'syncAll',
        sheets: incomingSheets,
      };

      const upstream = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
        redirect: 'follow',
        signal: AbortSignal.timeout(25000),
      });

      const text = await upstream.text();
      if (!upstream.ok) {
        return res.status(upstream.status).json({
          ok: false,
          error: `GAS Web App ตอบกลับสถานะ ${upstream.status}`,
        });
      }

      const { parsed: json, error: parseError } = parseGasJsonResponse(text);
      if (parseError || !json) {
        return res.status(502).json({
          ok: false,
          error:
            parseError ||
            'ไม่สามารถอ่านผลลัพธ์ JSON จาก GAS Web App ได้ กรุณาตรวจสอบโค้ด Code.gs',
        });
      }
      return res.json(json);
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error:
          err instanceof Error ? err.message : 'อัปเดตข้อมูลไปยัง GAS ไม่สำเร็จ',
      });
    }
  });

  // Committee-only Thai National ID Card OCR (stateless: store:false, never persisted)
  app.post(
    '/api/members/parse-id-card',
    requireAuth(['COMMITTEE']),
    async (req: AuthenticatedRequest, res: Response) => {
      const clientIp =
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        req.ip ||
        'unknown';
      if (!checkRateLimit(`id-ocr:${req.authUser!.sub}:${clientIp}`, 30, 5 * 60 * 1000)) {
        return res.status(429).json({
          ok: false,
          error: 'สแกนบัตรบ่อยเกินไปชั่วคราว กรุณารอสักครู่แล้วลองใหม่',
        });
      }

      const rawDataUrl =
        typeof req.body?.imageDataUrl === 'string'
          ? req.body.imageDataUrl.trim()
          : '';
      const match = rawDataUrl.match(
        /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i
      );
      if (!match) {
        return res.status(400).json({
          ok: false,
          error: 'รูปแบบรูปภาพไม่ถูกต้อง กรุณาใช้ไฟล์ JPG, PNG หรือ WEBP',
        });
      }
      if (rawDataUrl.length > 4_000_000) {
        return res.status(400).json({
          ok: false,
          error: 'ไฟล์รูปภาพมีขนาดใหญ่เกินกำหนด กรุณาถ่ายหรือเลือกรูปที่เล็กลง',
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          ok: false,
          error:
            'ยังไม่ได้ตั้งค่า GEMINI_API_KEY บนเซิร์ฟเวอร์ กรุณาตรวจสอบใน Settings > Secrets',
        });
      }

      const normalizedMime =
        match[1].toLowerCase() === 'image/jpg'
          ? 'image/jpeg'
          : match[1].toLowerCase();
      const base64Data = match[2];

      try {
        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          store: false,
          system_instruction:
            'คุณคือระบบอ่านข้อมูลจากภาพบัตรประจำตัวประชาชนไทยอย่างแม่นยำ อ่านเฉพาะข้อความภาษาไทยและตัวเลขที่ปรากฏชัดเจนบนบัตรเท่านั้น ห้ามคาดเดาหรือแต่งข้อมูลที่อ่านไม่เห็น หากภาพไม่ใช่บัตรประชาชนไทยให้ตั้ง isThaiIdCard เป็น false หากช่องใดไม่ชัดเจนหรือไม่มีบนบัตรให้คืนค่าสตริงว่าง "" แยกคำนำหน้า (เช่น นาย, นาง, นางสาว, เด็กชาย, เด็กหญิง) ออกจากชื่อและนามสกุล เลขประจำตัวประชาชนให้คืนเป็นตัวเลข 13 หลักติดกันไม่มีขีด ที่อยู่ให้แยกเป็น village (บ้านเลขที่ หมู่ ซอย ถนน), subDistrict (ต.หรือแขวง), district (อ.หรือเขต), province (จ.หรือกรุงเทพมหานคร), postalCode (รหัสไปรษณีย์ถ้ามีบนบัตร)',
          input: [
            {
              type: 'image',
              mime_type: normalizedMime,
              data: base64Data,
            },
            {
              type: 'text',
              text: 'กรุณาอ่านข้อมูลภาษาไทยจากบัตรประชาชนนี้: คำนำหน้า ชื่อ นามสกุล เลขประจำตัวประชาชน 13 หลัก และที่อยู่',
            },
          ],
          generation_config: {
            thinking_level: 'low',
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                isThaiIdCard: { type: 'boolean' },
                prefix: { type: 'string' },
                firstName: { type: 'string' },
                lastName: { type: 'string' },
                nationalId: { type: 'string' },
                village: { type: 'string' },
                subDistrict: { type: 'string' },
                district: { type: 'string' },
                province: { type: 'string' },
                postalCode: { type: 'string' },
                note: { type: 'string' },
              },
              required: [
                'isThaiIdCard',
                'prefix',
                'firstName',
                'lastName',
                'nationalId',
                'village',
                'subDistrict',
                'district',
                'province',
                'postalCode',
                'note',
              ],
            },
          },
        });

        const rawText = (interaction.output_text || '').trim();
        if (!rawText) {
          return res.status(502).json({
            ok: false,
            error: 'ไม่สามารถอ่านข้อมูลจากภาพได้ กรุณาถ่ายภาพใหม่ให้ชัดเจนขึ้น',
          });
        }

        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          return res.status(502).json({
            ok: false,
            error: 'รูปแบบข้อมูลที่อ่านได้ไม่สมบูรณ์ กรุณาลองใหม่อีกครั้ง',
          });
        }

        const isThaiIdCard = Boolean(parsed.isThaiIdCard);
        const prefix = cleanOcrText(parsed.prefix, 40);
        const firstName = cleanOcrText(parsed.firstName, 100);
        const lastName = cleanOcrText(parsed.lastName, 100);
        const nationalId = cleanOcrText(parsed.nationalId, 30)
          .replace(/\D/g, '')
          .slice(0, 13);
        const village = cleanOcrText(parsed.village, 180);
        const subDistrict = cleanOcrText(parsed.subDistrict, 100);
        const district = cleanOcrText(parsed.district, 100);
        const province = cleanOcrText(parsed.province, 100);
        const postalCode = cleanOcrText(parsed.postalCode, 10)
          .replace(/\D/g, '')
          .slice(0, 5);
        const note = cleanOcrText(parsed.note, 220);

        const fullName = [
          `${prefix}${firstName}`.trim(),
          lastName,
        ]
          .filter(Boolean)
          .join(' ')
          .trim();

        return res.json({
          ok: true,
          data: {
            isThaiIdCard,
            prefix,
            firstName,
            lastName,
            fullName,
            nationalId,
            nationalIdValidChecksum:
              nationalId.length === 13
                ? isValidThaiNationalIdChecksum(nationalId)
                : false,
            village,
            subDistrict,
            district,
            province,
            postalCode,
            note,
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(msg)) {
          return res.status(502).json({
            ok: false,
            error:
              'ไม่สามารถใช้งานบริการอ่านบัตรได้ กรุณาตรวจสอบ GEMINI_API_KEY ใน Settings > Secrets',
          });
        }
        if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
          return res.status(429).json({
            ok: false,
            error:
              'เกินโควต้าการใช้งานชั่วคราว กรุณารอสักครู่แล้วลองใหม่อีกครั้ง',
          });
        }
        return res.status(502).json({
          ok: false,
          error:
            'อ่านข้อมูลจากภาพบัตรประชาชนไม่สำเร็จ กรุณาลองถ่ายภาพที่คมชัดและไม่มีแสงสะท้อน',
        });
      }
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
        watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Ban Wang Hin Sa Silk Bank server running on port ${PORT}`);
  });
}

startServer();

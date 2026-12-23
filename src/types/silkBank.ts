export type UserRole = 'COMMITTEE' | 'MEMBER' | 'SERICULTURE_OFFICER';

export type MemberRole = 'ผู้ผลิตเส้นไหม' | 'ผู้รับซื้อ-ผู้ทอ' | 'ทั้งสองอย่าง';

export interface Member {
  id: string;
  memberCode: string;
  fullName: string;
  nationalId: string;
  phone: string;
  village: string;
  subDistrict: string;
  district: string;
  province?: string;
  postalCode?: string;
  role: MemberRole;
  communityGroup: string;
  joinedDate: string;
  status: 'ใช้งาน' | 'ระงับชั่วคราว';
  photoUrl?: string;
}

export type SilkCategory = 'ไหมไทยพื้นบ้าน' | 'ไหมลูกผสม' | 'ไหมอุตสาหกรรม';
export type ThreadType = 'ไหมน้อย' | 'ไหมลืบ' | 'ไหมสาวเลย' | 'ไหมหลืบ';
export type QualityGrade =
  | 'ตรานกยูงพระราชทาน สีทอง'
  | 'ตรานกยูงพระราชทาน สีน้ำเงิน'
  | 'ตรานกยูงพระราชทาน สีเขียว'
  | 'ตรานกยูงพระราชทาน สีน้ำเงินเข้ม'
  | 'เกรด A'
  | 'เกรด B'
  | 'เกรด C';
export type ProcessStatus = 'เส้นดิบ' | 'ฟอกกาวแล้ว' | 'ย้อมสีธรรมชาติ' | 'ย้อมสีเคมี';

export interface SilkProduct {
  id: string;
  skuCode: string;
  name: string;
  silkCategory: SilkCategory;
  threadType: ThreadType;
  qualityGrade: QualityGrade;
  processStatus: ProcessStatus;
  standardBuyPricePerKg: number;
  standardSellPricePerKg: number;
  marketReferencePricePerKg: number; // ราคาตลาดทั่วไปสำหรับเทียบต้นทุนที่กลุ่มทอผ้าประหยัดได้
  minStockKg: number;
  maxStockKg: number;
}

export type LotStatus = 'พร้อมจ่าย' | 'ใกล้หมด' | 'หมดล็อต' | 'กักกันตรวจสอบ';

export interface StorageLot {
  id: string;
  lotNo: string;
  productId: string;
  producerMemberId: string;
  storageLocation: string;
  productionPeriod: string; // e.g., "พ.ย. 2569"
  receivedDate: string; // YYYY-MM-DD
  initialWeightKg: number;
  remainingWeightKg: number;
  status: LotStatus;
  giCertified: boolean;
  notes?: string;
}

export type TransactionType = 'INBOUND' | 'OUTBOUND';

export type TransactionSubType =
  | 'ฝากไว้เฉยๆ'
  | 'ขายขาดให้ธนาคาร'
  | 'ฝากค้ำประกัน'
  | 'ถอนคืนจากยอดฝาก'
  | 'ซื้อเงินสด'
  | 'ยืมวัตถุดิบไปทอ (คืนเป็นเงิน)'
  | 'ยืมวัตถุดิบไปทอ (คืนเป็นเส้นไหม)'
  | 'ยืมวัตถุดิบไปทอ (คืนเป็นผ้าไหมทอเสร็จ)';

export type RepaymentStatus =
  | 'ไม่มียอดค้าง'
  | 'รอชำระคืน'
  | 'ชำระคืนแล้ว'
  | 'เกินกำหนด'
  | 'ยกเลิกแล้ว';

export type RepaymentMethod = 'เงินสด/โอน' | 'เส้นไหม' | 'ผ้าไหมทอเสร็จ';

export interface SilkTransaction {
  id: string;
  receiptNo: string;
  date: string; // YYYY-MM-DD
  type: TransactionType;
  subType: TransactionSubType;
  memberId: string;
  productId: string;
  lotId: string;
  lotNo: string;
  weightKg: number;
  unitPricePerKg: number;
  totalValue: number;
  dueDate?: string; // สำหรับกรณียืมวัตถุดิบไปทอ
  repaymentStatus: RepaymentStatus;
  repaidAmount: number;
  repaidWeightKg: number;
  repaidDate?: string;
  repaymentMethod?: RepaymentMethod;
  repaidFabricDetail?: string;
  recordedBy: string;
  notes?: string;
  isVoided?: boolean;
  voidedAt?: string;
  voidedBy?: string;
  voidReason?: string;
}

export type AdjustmentReason =
  | 'ความชื้นลดลง/น้ำหนักระเหย'
  | 'เส้นไหมชำรุด/ขึ้นรา'
  | 'ย้ายจุดจัดเก็บ'
  | 'ตรวจนับสต็อกจริง';

export interface StockAdjustment {
  id: string;
  date: string;
  lotId: string;
  lotNo: string;
  productId: string;
  reason: AdjustmentReason;
  deltaWeightKg: number; // ลบหรือบวก
  previousLocation: string;
  newLocation: string;
  recordedBy: string;
  notes: string;
}

export interface BankProfile {
  bankName: string;
  organizationName: string;
  shortTagline: string;
  establishedDate: string; // YYYY-MM-DD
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

export interface SilkBankData {
  members: Member[];
  products: SilkProduct[];
  lots: StorageLot[];
  transactions: SilkTransaction[];
  adjustments: StockAdjustment[];
  bankProfile?: BankProfile;
}

export interface SystemAlert {
  id: string;
  category: 'LOW_STOCK' | 'OVERSTOCK' | 'LOT_AGING' | 'LOAN_DUE' | 'LOAN_OVERDUE';
  severity: 'warning' | 'critical';
  title: string;
  detail: string;
  referenceId: string;
  dateLabel: string;
}

export interface GoogleSheetsConnection {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  lastSyncedAt: string | null;
  autoSyncEnabled: boolean;
}

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  memberCode?: string;
}

export interface AuthStatus {
  needsAdminSetup: boolean;
  hasCommitteeEnv: boolean;
  hasOfficerEnv: boolean;
  hasMemberEnv: boolean;
  hasGasPersistence?: boolean;
  bankBranding?: {
    bankName: string;
    organizationName: string;
    shortTagline: string;
    logoUrl?: string;
  };
}

export interface ManagedAccount {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  memberCode?: string;
  createdAt: string;
}

export type ShowcasePeriodMode = 'DAILY' | 'MONTHLY' | 'YEARLY';

export type ShowcaseMusicMode = 'BUILTIN_SILK' | 'CUSTOM_AUDIO' | 'MUTED';

export interface ShowcasePhotoItem {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
}

export interface ShowcaseVideoConfig {
  title: string;
  caption: string;
  url: string;
}

export interface ShowcaseConfig {
  headline: string;
  subheadline: string;
  slideIntervalSec: number;
  autoCyclePeriod: boolean;
  defaultPeriodMode: ShowcasePeriodMode;
  musicMode: ShowcaseMusicMode;
  customAudioUrl?: string;
  musicVolume: number;
  photos: ShowcasePhotoItem[];
  video?: ShowcaseVideoConfig;
  showQrCode: boolean;
  updatedAt?: string;
}

export interface DossierCashEntry {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  received: number;
  paid: number;
}

export interface DossierBankEntry {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  deposit: number;
  withdraw: number;
  interest: number;
}

export interface DossierBankAccountInfo {
  bankName: string;
  accountType: string;
  branch: string;
  accountName: string;
  accountNumber: string;
}

export interface DossierExpectedOutput {
  productType: string;
  expectedQty: number;
  unit: string;
  estimatedRevenue: number;
}

export interface DossierIncomeStatementExtra {
  silkFabricCashSales: number;
  otherInputCashSales: number;
  loanInterestIncome: number;
  depositInterestIncome: number;
  otherIncome: number;
  silkFabricPurchase: number;
  otherInputPurchase: number;
  dividendPaid: number;
  otherExpenses: number;
}

export interface DossierBalanceSheetExtra {
  otherInputInventoryValue: number;
  silkFabricInventoryValue: number;
  accruedLoanInterest: number;
  nonCurrentAssets: number;
  initialGrantCapital: number;
  shareCapital: number;
  entranceFees: number;
  retainedEarnings: number;
  accumulatedDepositInterest: number;
  accountsPayable: number;
  otherLoans: number;
  nonCurrentLiabilities: number;
}

export interface DossierTrainingSummary {
  conductedDate: string;
  participantsCount: number;
  details: string;
  ruleRevisionNotes: string;
  speakerName: string;
  budgetReceived: number;
  budgetSpent: number;
  satisfactionLevel: string;
}

export interface DossierGovernanceSummary {
  committeeList: string;
  regulationsSummary: string;
  lendingPolicySummary: string;
}

export interface DossierSubsidyItem {
  id: string;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export interface DossierProjectSummary {
  successFactors: string;
  obstacles: string;
  solutions: string;
  recommendations: string;
}

export interface DossierActivityPhoto {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
}

export interface SericultureDossier {
  fiscalYearBe: number;
  periodStartDate?: string; // YYYY-MM-DD
  periodEndDate?: string; // YYYY-MM-DD
  bankDisplayName?: string;
  bankLocation?: string;
  chairpersonName?: string;
  centerName: string;
  responsibleAgency: string;
  projectOfficerName: string;
  groupStatus: string;
  submissionEmail: string;
  bankAccount: DossierBankAccountInfo;
  loanInterestRatePercent: number;
  cashEntries: DossierCashEntry[];
  bankEntries: DossierBankEntry[];
  expectedOutputs: Record<string, DossierExpectedOutput>;
  incomeStatementExtra: DossierIncomeStatementExtra;
  balanceSheetExtra: DossierBalanceSheetExtra;
  training: DossierTrainingSummary;
  governance: DossierGovernanceSummary;
  subsidyBudgetBaht: number;
  subsidyItems: DossierSubsidyItem[];
  projectSummary: DossierProjectSummary;
  activityPhotos: DossierActivityPhoto[];
  updatedAt?: string;
}

import { SericultureDossier } from '../types/silkBank';
import { getRoleAuthHeaders } from './roleAuthService';
import { sanitizeMemberPhotoUrl } from '../utils/imageHelper';

const DOSSIER_CACHE_KEY = 'whs_silkbank_sericulture_dossier_v1';

export const DEFAULT_SERICULTURE_DOSSIER: SericultureDossier = {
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
  cashEntries: [],
  bankEntries: [],
  expectedOutputs: {},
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
  subsidyItems: [],
  projectSummary: {
    successFactors: '',
    obstacles: '',
    solutions: '',
    recommendations: '',
  },
  activityPhotos: [],
};

function mergeDossierDefaults(raw: Partial<SericultureDossier> | null | undefined): SericultureDossier {
  if (!raw || typeof raw !== 'object') return DEFAULT_SERICULTURE_DOSSIER;
  const photos = Array.isArray(raw.activityPhotos)
    ? raw.activityPhotos.filter((p) => p && typeof p.imageUrl === 'string' && sanitizeMemberPhotoUrl(p.imageUrl))
    : [];
  return {
    ...DEFAULT_SERICULTURE_DOSSIER,
    ...raw,
    bankAccount: {
      ...DEFAULT_SERICULTURE_DOSSIER.bankAccount,
      ...(raw.bankAccount || {}),
    },
    incomeStatementExtra: {
      ...DEFAULT_SERICULTURE_DOSSIER.incomeStatementExtra,
      ...(raw.incomeStatementExtra || {}),
    },
    balanceSheetExtra: {
      ...DEFAULT_SERICULTURE_DOSSIER.balanceSheetExtra,
      ...(raw.balanceSheetExtra || {}),
    },
    training: {
      ...DEFAULT_SERICULTURE_DOSSIER.training,
      ...(raw.training || {}),
    },
    governance: {
      ...DEFAULT_SERICULTURE_DOSSIER.governance,
      ...(raw.governance || {}),
    },
    projectSummary: {
      ...DEFAULT_SERICULTURE_DOSSIER.projectSummary,
      ...(raw.projectSummary || {}),
    },
    cashEntries: Array.isArray(raw.cashEntries) ? raw.cashEntries : [],
    bankEntries: Array.isArray(raw.bankEntries) ? raw.bankEntries : [],
    expectedOutputs:
      raw.expectedOutputs && typeof raw.expectedOutputs === 'object'
        ? raw.expectedOutputs
        : {},
    subsidyItems: Array.isArray(raw.subsidyItems) ? raw.subsidyItems : [],
    activityPhotos: photos,
  };
}

export function loadLocalSericultureDossier(): SericultureDossier {
  try {
    const raw = localStorage.getItem(DOSSIER_CACHE_KEY);
    if (!raw) return DEFAULT_SERICULTURE_DOSSIER;
    return mergeDossierDefaults(JSON.parse(raw) as Partial<SericultureDossier>);
  } catch {
    return DEFAULT_SERICULTURE_DOSSIER;
  }
}

export function saveLocalSericultureDossier(dossier: SericultureDossier): void {
  try {
    localStorage.setItem(DOSSIER_CACHE_KEY, JSON.stringify(dossier));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchSericultureDossier(): Promise<SericultureDossier> {
  try {
    const res = await fetch('/api/sericulture-dossier', {
      headers: {
        ...getRoleAuthHeaders(),
      },
    });
    if (!res.ok) return loadLocalSericultureDossier();
    const json = (await res.json()) as {
      ok?: boolean;
      dossier?: SericultureDossier;
    };
    if (json.ok && json.dossier) {
      const merged = mergeDossierDefaults(json.dossier);
      saveLocalSericultureDossier(merged);
      return merged;
    }
  } catch {
    // Fallback to local cache offline
  }
  return loadLocalSericultureDossier();
}

export async function saveSericultureDossier(
  dossier: SericultureDossier
): Promise<{ ok: boolean; dossier: SericultureDossier; error?: string }> {
  saveLocalSericultureDossier(dossier);
  try {
    const res = await fetch('/api/sericulture-dossier', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...getRoleAuthHeaders(),
      },
      body: JSON.stringify(dossier),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      dossier?: SericultureDossier;
      error?: string;
    };
    if (!res.ok || !json.ok || !json.dossier) {
      return {
        ok: false,
        dossier,
        error: json.error || 'บันทึกข้อมูลเอกสารโครงการไม่สำเร็จ',
      };
    }
    const merged = mergeDossierDefaults(json.dossier);
    saveLocalSericultureDossier(merged);
    return {
      ok: true,
      dossier: merged,
    };
  } catch {
    return {
      ok: false,
      dossier,
      error: 'ไม่สามารถเชื่อมต่อระบบกลางได้ (บันทึกข้อมูลไว้ชั่วคราวในอุปกรณ์นี้แล้ว)',
    };
  }
}

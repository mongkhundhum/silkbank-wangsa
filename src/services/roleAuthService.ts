import {
  AuthStatus,
  AuthUser,
  ManagedAccount,
  UserRole,
} from '../types/silkBank';

// Strictly held in JavaScript memory (never localStorage or sessionStorage)
let memorySessionToken: string | null = null;

export function getSessionToken(): string | null {
  return memorySessionToken;
}

export function setSessionToken(token: string | null): void {
  memorySessionToken = token;
}

export function getRoleAuthHeaders(): Record<string, string> {
  if (!memorySessionToken) return {};
  return {
    Authorization: `Bearer ${memorySessionToken}`,
  };
}

export async function fetchAuthStatus(): Promise<AuthStatus> {
  const res = await fetch('/api/auth/status');
  if (!res.ok) {
    throw new Error('ไม่สามารถตรวจสอบสถานะระบบล็อกอินได้');
  }
  return res.json();
}

export async function restoreAdminFromGas(gasUrl?: string): Promise<{
  restored: boolean;
  userCount: number;
  hasBankProfile: boolean;
}> {
  const res = await fetch('/api/auth/restore-from-gas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      gasUrl: gasUrl?.trim() || undefined,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(
      json?.error || 'ไม่สามารถดึงบัญชีผู้ดูแลจาก Google Sheet ได้'
    );
  }
  return {
    restored: Boolean(json.restored),
    userCount: Number(json.userCount || 0),
    hasBankProfile: Boolean(json.hasBankProfile),
  };
}

export async function setupFirstCommitteeAdmin(input: {
  username: string;
  displayName: string;
  password: string;
  gasUrl?: string;
}): Promise<{ user: AuthUser; token: string; sheetSynced?: boolean }> {
  const res = await fetch('/api/auth/setup-admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || 'ตั้งค่าบัญชีกรรมการครั้งแรกไม่สำเร็จ');
  }
  memorySessionToken = json.token;
  return {
    user: json.user,
    token: json.token,
    sheetSynced: Boolean(json.sheetSynced),
  };
}

export async function loginWithRole(input: {
  role?: UserRole;
  username: string;
  password: string;
  memberCode?: string;
}): Promise<{ user: AuthUser; token: string }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || 'เข้าสู่ระบบไม่สำเร็จ');
  }
  memorySessionToken = json.token;
  return { user: json.user, token: json.token };
}

export async function fetchManagedAccounts(): Promise<{
  users: ManagedAccount[];
  hasGasConfigured: boolean;
}> {
  const res = await fetch('/api/auth/users', {
    headers: {
      ...getRoleAuthHeaders(),
    },
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || 'ไม่สามารถดึงรายการบัญชีผู้ใช้ได้');
  }
  return {
    users: json.users || [],
    hasGasConfigured: Boolean(json.hasGasConfigured),
  };
}

export async function createManagedAccount(input: {
  role: UserRole;
  username: string;
  displayName: string;
  password: string;
  memberCode?: string;
}): Promise<{
  user: ManagedAccount;
  sheetSynced: boolean;
  sheetSyncError?: string;
}> {
  const res = await fetch('/api/auth/users', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getRoleAuthHeaders(),
    },
    body: JSON.stringify(input),
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || 'สร้างบัญชีผู้ใช้ไม่สำเร็จ');
  }
  return {
    user: json.user,
    sheetSynced: Boolean(json.sheetSynced),
    sheetSyncError: json.sheetSyncError,
  };
}

export async function deleteManagedAccount(userId: string): Promise<{
  sheetSynced: boolean;
  sheetSyncError?: string;
}> {
  const res = await fetch(`/api/auth/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: {
      ...getRoleAuthHeaders(),
    },
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || 'ลบบัญชีผู้ใช้ไม่สำเร็จ');
  }
  return {
    sheetSynced: Boolean(json.sheetSynced),
    sheetSyncError: json.sheetSyncError,
  };
}

export async function syncUsersWithGas(
  gasUrl?: string,
  mode: 'merge' | 'push' = 'merge'
): Promise<{
  userCount: number;
  addedFromSheet: number;
  hasUsersTab?: boolean;
}> {
  const res = await fetch('/api/auth/users/sync-gas', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getRoleAuthHeaders(),
    },
    body: JSON.stringify({ gasUrl: gasUrl || undefined, mode }),
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || 'ซิงค์บัญชีผู้ใช้งานกับ Google Sheets ไม่สำเร็จ');
  }
  return {
    userCount: Number(json.userCount || 0),
    addedFromSheet: Number(json.addedFromSheet || 0),
    hasUsersTab: json.hasUsersTab,
  };
}

export async function syncUsersWithGoogleSheet(
  spreadsheetId: string,
  googleAccessToken: string,
  mode: 'merge' | 'push' = 'merge'
): Promise<{
  userCount: number;
  addedFromSheet: number;
}> {
  const res = await fetch('/api/auth/users/sync-google-sheet', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-google-access-token': googleAccessToken,
      ...getRoleAuthHeaders(),
    },
    body: JSON.stringify({ spreadsheetId, mode }),
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || 'ซิงค์แท็บ Users กับ Google Sheets ไม่สำเร็จ');
  }
  return {
    userCount: Number(json.userCount || 0),
    addedFromSheet: Number(json.addedFromSheet || 0),
  };
}

export async function changeOwnPassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ sheetSynced: boolean; sheetSyncError?: string }> {
  const res = await fetch('/api/auth/change-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getRoleAuthHeaders(),
    },
    body: JSON.stringify(input),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(json?.error || 'เปลี่ยนรหัสผ่านไม่สำเร็จ');
  }
  return {
    sheetSynced: Boolean(json.sheetSynced),
    sheetSyncError: json.sheetSyncError,
  };
}

export function logoutRoleSession(): void {
  memorySessionToken = null;
}

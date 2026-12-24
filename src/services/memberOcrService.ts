import { getRoleAuthHeaders } from './roleAuthService';

export interface ParsedThaiIdCard {
  isThaiIdCard: boolean;
  prefix: string;
  firstName: string;
  lastName: string;
  fullName: string;
  nationalId: string;
  nationalIdValidChecksum: boolean;
  village: string;
  subDistrict: string;
  district: string;
  province: string;
  postalCode: string;
  note: string;
}

export async function parseThaiIdCardImage(
  imageDataUrl: string
): Promise<ParsedThaiIdCard> {
  const res = await fetch('/api/members/parse-id-card', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getRoleAuthHeaders(),
    },
    body: JSON.stringify({ imageDataUrl }),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.ok || !json?.data) {
    throw new Error(
      typeof json?.error === 'string' && json.error.trim()
        ? json.error.trim()
        : 'ไม่สามารถอ่านข้อมูลจากภาพบัตรประชาชนได้ กรุณาลองใหม่อีกครั้ง'
    );
  }

  return json.data as ParsedThaiIdCard;
}

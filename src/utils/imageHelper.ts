const MAX_SHEET_IMAGE_CHARS = 42_000;
const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

/**
 * Validates that an image URL is either a safe raster base64 Data URL
 * (JPEG/PNG/WEBP — explicitly excluding SVG/HTML) or an HTTPS URL.
 */
export function sanitizeMemberPhotoUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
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

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพนี้ได้ กรุณาเลือกไฟล์ JPG หรือ PNG'));
    };
    img.src = objectUrl;
  });
}

function renderScaledJpeg(
  img: HTMLImageElement,
  maxWidth: number,
  maxHeight: number,
  quality: number
): string {
  const ratio = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
  const targetW = Math.max(1, Math.round(img.width * ratio));
  const targetH = Math.max(1, Math.round(img.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('เบราว์เซอร์ไม่รองรับการย่อขนาดรูปภาพ');
  }

  // Fill white background in case source PNG/WEBP has transparency
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Compresses an uploaded member portrait client-side into a crisp JPEG Data URL
 * sized safely under Google Sheets' 50,000-character cell limit (<= 42,000 chars).
 */
export async function compressMemberPhotoFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('กรุณาเลือกไฟล์รูปภาพเท่านั้น (JPG, PNG, WEBP)');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('ไฟล์รูปภาพมีขนาดใหญ่เกิน 15 MB');
  }

  const img = await loadImageElement(file);

  const presets: Array<{ maxW: number; maxH: number; quality: number }> = [
    { maxW: 260, maxH: 320, quality: 0.78 },
    { maxW: 240, maxH: 300, quality: 0.68 },
    { maxW: 220, maxH: 275, quality: 0.58 },
    { maxW: 190, maxH: 240, quality: 0.48 },
    { maxW: 160, maxH: 200, quality: 0.40 },
  ];

  for (const preset of presets) {
    const dataUrl = renderScaledJpeg(
      img,
      preset.maxW,
      preset.maxH,
      preset.quality
    );
    if (dataUrl.length <= MAX_SHEET_IMAGE_CHARS) {
      return dataUrl;
    }
  }

  throw new Error('ไม่สามารถบีบอัดรูปภาพให้พอดีสำหรับบันทึกลงฐานข้อมูลได้ กรุณาลองเลือกรูปอื่น');
}

/**
 * Compresses a landscape booth exhibition photo client-side into a crisp JPEG Data URL
 * sized safely under 42,000 characters for reliable server/cloud persistence.
 */
export async function compressBoothPhotoFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('กรุณาเลือกไฟล์รูปภาพเท่านั้น (JPG, PNG, WEBP)');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('ไฟล์รูปภาพมีขนาดใหญ่เกิน 15 MB');
  }

  const img = await loadImageElement(file);

  const presets: Array<{ maxW: number; maxH: number; quality: number }> = [
    { maxW: 720, maxH: 480, quality: 0.72 },
    { maxW: 640, maxH: 420, quality: 0.64 },
    { maxW: 560, maxH: 360, quality: 0.56 },
    { maxW: 480, maxH: 320, quality: 0.48 },
    { maxW: 360, maxH: 240, quality: 0.40 },
  ];

  for (const preset of presets) {
    const dataUrl = renderScaledJpeg(
      img,
      preset.maxW,
      preset.maxH,
      preset.quality
    );
    if (dataUrl.length <= MAX_SHEET_IMAGE_CHARS) {
      return dataUrl;
    }
  }

  throw new Error('ไม่สามารถบีบอัดรูปภาพให้พอดีสำหรับบันทึกได้ กรุณาลองเลือกรูปอื่น');
}


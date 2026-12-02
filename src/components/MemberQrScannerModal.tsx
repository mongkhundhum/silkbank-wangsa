import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import jsQR from 'jsqr';
import {
  Camera,
  CheckCircle2,
  ImageUp,
  QrCode,
  Search,
  VideoOff,
  X,
} from 'lucide-react';
import { Member } from '../types/silkBank';

export function resolveMemberFromQrPayload(
  rawPayload: string,
  members: Member[]
): Member | undefined {
  const trimmed = rawPayload.trim();
  if (!trimmed || members.length === 0) return undefined;

  let extractedMemberParam = '';
  if (trimmed.includes('://') || trimmed.includes('member=')) {
    try {
      const normalizedUrl = trimmed.startsWith('http')
        ? trimmed
        : `https://silkbank.local/${trimmed.replace(/^\/+/, '')}`;
      const url = new URL(normalizedUrl);
      extractedMemberParam = (url.searchParams.get('member') || '').trim();
    } catch {
      const match = /[?&]member=([^&#]+)/i.exec(trimmed);
      if (match?.[1]) {
        try {
          extractedMemberParam = decodeURIComponent(match[1]).trim();
        } catch {
          extractedMemberParam = match[1].trim();
        }
      }
    }
  }

  const candidate = (extractedMemberParam || trimmed).toLowerCase();
  const digitsOnly = candidate.replace(/\D/g, '');

  // 1. Exact memberCode or id match
  const exactMatch = members.find(
    (m) =>
      m.memberCode.trim().toLowerCase() === candidate ||
      m.id.trim().toLowerCase() === candidate
  );
  if (exactMatch) return exactMatch;

  // 2. Exact nationalId or phone digits match
  if (digitsOnly.length >= 6) {
    const idOrPhoneMatch = members.find(
      (m) =>
        m.nationalId.replace(/\D/g, '') === digitsOnly ||
        m.phone.replace(/\D/g, '') === digitsOnly
    );
    if (idOrPhoneMatch) return idOrPhoneMatch;
  }

  // 3. Partial match on memberCode or fullName
  return members.find(
    (m) =>
      m.memberCode.toLowerCase().includes(candidate) ||
      m.fullName.toLowerCase().includes(candidate)
  );
}

interface MemberQrScannerModalProps {
  isOpen: boolean;
  members: Member[];
  onSelectMember: (member: Member) => void;
  onClose: () => void;
}

export const MemberQrScannerModal: React.FC<MemberQrScannerModalProps> = ({
  isOpen,
  members,
  onSelectMember,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const hasDetectedRef = useRef(false);

  const [cameraState, setCameraState] = useState<
    'STARTING' | 'ACTIVE' | 'UNAVAILABLE'
  >('STARTING');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [scanFeedback, setScanFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleDecodedPayload = useCallback(
    (payload: string) => {
      const matched = resolveMemberFromQrPayload(payload, members);
      if (!matched) {
        setScanFeedback({
          type: 'error',
          message: `อ่าน QR Code สำเร็จ (${payload.slice(
            0,
            40
          )}) แต่ไม่พบรหัสสมาชิกที่ตรงในระบบ`,
        });
        return false;
      }
      hasDetectedRef.current = true;
      setScanFeedback({
        type: 'success',
        message: `พบสมาชิก: ${matched.memberCode} - ${matched.fullName}`,
      });
      stopCamera();
      setTimeout(() => {
        onSelectMember(matched);
        onClose();
      }, 280);
      return true;
    },
    [members, onClose, onSelectMember, stopCamera]
  );

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    hasDetectedRef.current = false;
    setManualInput('');
    setScanFeedback(null);
    setCameraError(null);
    setCameraState('STARTING');

    let cancelled = false;

    const startCamera = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        if (!cancelled) {
          setCameraState('UNAVAILABLE');
          setCameraError(
            'เบราว์เซอร์หรืออุปกรณ์นี้ไม่รองรับการเปิดกล้องโดยตรง กรุณาอัปโหลดรูป QR หรือพิมพ์รหัสสมาชิกด้านล่าง'
          );
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraState('ACTIVE');

        const scanFrame = () => {
          if (cancelled || hasDetectedRef.current) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (
            video &&
            canvas &&
            video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA &&
            video.videoWidth > 0 &&
            video.videoHeight > 0
          ) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imageData = ctx.getImageData(
                0,
                0,
                canvas.width,
                canvas.height
              );
              const code = jsQR(
                imageData.data,
                imageData.width,
                imageData.height,
                { inversionAttempts: 'dontInvert' }
              );
              if (code?.data) {
                const ok = handleDecodedPayload(code.data);
                if (ok) return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };

        rafRef.current = requestAnimationFrame(scanFrame);
      } catch (err) {
        if (!cancelled) {
          setCameraState('UNAVAILABLE');
          const msg =
            err instanceof Error && err.name === 'NotAllowedError'
              ? 'ไม่ได้รับอนุญาตให้เข้าถึงกล้อง กรุณาอนุญาตการใช้กล้อง หรืออัปโหลดรูปภาพ QR Code แทน'
              : 'ไม่สามารถเปิดกล้องได้ในอุปกรณ์นี้ กรุณาอัปโหลดรูปภาพ QR Code หรือกรอกรหัสสมาชิกด้านล่าง';
          setCameraError(msg);
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [handleDecodedPayload, isOpen, stopCamera]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanFeedback(null);

    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setScanFeedback({
          type: 'error',
          message: 'ไม่สามารถอ่านข้อมูลรูปภาพได้',
        });
        return;
      }
      ctx.drawImage(bitmap, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (!code?.data) {
        setScanFeedback({
          type: 'error',
          message: 'ไม่พบ QR Code ในรูปภาพนี้ กรุณาเลือกรูปที่เห็น QR Code ชัดเจน',
        });
        return;
      }
      handleDecodedPayload(code.data);
    } catch {
      setScanFeedback({
        type: 'error',
        message: 'ไม่สามารถเปิดไฟล์รูปภาพนี้ได้ กรุณาลองไฟล์ JPG หรือ PNG',
      });
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    handleDecodedPayload(manualInput);
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-stone-900/65 p-4 backdrop-blur-[2px] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="สแกน QR Code ค้นหาสมาชิก"
    >
      <div className="my-8 w-full max-w-md overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white shadow-2xl">
        <div className="silk-khit-trim" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3 border-b border-[#E6DEC8] bg-[#FCF9F2] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1B365D] text-[#F4D58D]">
              <QrCode className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#1B365D]">
                สแกน QR Code ค้นหาสมาชิก
              </h3>
              <p className="text-xs text-stone-600">
                ส่องบัตรสมาชิก QR หรืออัปโหลดรูป QR / ยิงบาร์โค้ด
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-200/70 hover:text-stone-700"
            aria-label="ปิดหน้าต่างสแกน QR Code"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Camera Preview Box */}
          <div className="relative overflow-hidden rounded-xl border border-[#E6DEC8] bg-stone-950 aspect-[4/3] flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-full w-full object-cover ${
                cameraState === 'ACTIVE' ? 'opacity-100' : 'opacity-0'
              }`}
            />
            <canvas ref={canvasRef} className="hidden" />

            {cameraState === 'ACTIVE' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-44 w-44 rounded-2xl border-2 border-[#F4D58D] shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              </div>
            )}

            {cameraState === 'STARTING' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white text-xs">
                <Camera className="h-6 w-6 text-[#F4D58D] animate-pulse" />
                <span>กำลังเปิดกล้องสำหรับสแกน QR Code...</span>
              </div>
            )}

            {cameraState === 'UNAVAILABLE' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-5 text-center text-stone-200">
                <VideoOff className="h-7 w-7 text-amber-300" />
                <p className="text-xs leading-relaxed">
                  {cameraError || 'ไม่สามารถเปิดกล้องได้'}
                </p>
              </div>
            )}
          </div>

          {/* Upload QR Image Button */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6DEC8] bg-[#FCF9F2] px-3.5 py-2.5">
            <span className="text-xs text-stone-600">
              ไม่มีกล้อง หรือใช้รูปภาพ QR จากเครื่อง?
            </span>
            <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#D9CEB8] bg-white px-3 py-1.5 text-xs font-medium text-[#1B365D] hover:bg-[#F3ECE0] transition-colors">
              <ImageUp className="h-3.5 w-3.5 text-[#B87A14]" />
              <span>อัปโหลดรูป QR</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="sr-only"
              />
            </label>
          </div>

          {/* Barcode Scanner Gun / Manual QR Text Fallback */}
          <form onSubmit={handleManualSubmit} className="space-y-1.5">
            <label className="block text-xs font-medium text-stone-700">
              หรือวางลิงก์จาก QR / ยิงเครื่องสแกน / พิมพ์รหัสสมาชิก
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => {
                    setManualInput(e.target.value);
                    setScanFeedback(null);
                  }}
                  placeholder="เช่น WHS-001, ชื่อสมาชิก หรือ URL จากบัตร..."
                  className="min-h-[40px] w-full rounded-xl border border-[#D9CEB8] bg-white pl-8 pr-3 text-xs text-stone-900 focus:border-[#1B365D] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={!manualInput.trim()}
                className="min-h-[40px] rounded-xl bg-[#1B365D] px-3.5 text-xs font-medium text-white hover:bg-[#142947] disabled:opacity-50 whitespace-nowrap"
              >
                ค้นหา
              </button>
            </div>
          </form>

          {scanFeedback && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium ${
                scanFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              {scanFeedback.type === 'success' && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              )}
              <span>{scanFeedback.message}</span>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

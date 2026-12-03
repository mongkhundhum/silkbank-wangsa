import React, { useEffect, useRef, useState } from 'react';
import {
  Film,
  ImagePlus,
  Loader2,
  Music,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ShowcaseConfig,
  ShowcaseMusicMode,
  ShowcasePeriodMode,
  ShowcasePhotoItem,
} from '../types/silkBank';
import { compressBoothPhotoFile } from '../utils/imageHelper';
import {
  DEFAULT_SHOWCASE_CONFIG,
  parseSafeVideoSource,
  resolveShowcaseImageSrc,
} from '../services/showcaseService';

interface BoothMediaSettingsModalProps {
  isOpen: boolean;
  config: ShowcaseConfig;
  localVideoName?: string | null;
  localAudioName?: string | null;
  onClose: () => void;
  onSaveConfig: (nextConfig: ShowcaseConfig) => Promise<{ ok: boolean; error?: string }>;
  onSelectLocalVideo: (file: File | null) => void;
  onSelectLocalAudio: (file: File | null) => void;
}

export const BoothMediaSettingsModal: React.FC<BoothMediaSettingsModalProps> = ({
  isOpen,
  config,
  localVideoName,
  localAudioName,
  onClose,
  onSaveConfig,
  onSelectLocalVideo,
  onSelectLocalAudio,
}) => {
  const [draft, setDraft] = useState<ShowcaseConfig>(config);
  const [newPhotoTitle, setNewPhotoTitle] = useState('');
  const [newPhotoCaption, setNewPhotoCaption] = useState('');
  const [newPhotoUrl, setNewPhotoUrl] = useState('');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const photoFileInputRef = useRef<HTMLInputElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft({
        ...config,
        photos: [...(config.photos || [])],
        video: {
          title: config.video?.title || '',
          caption: config.video?.caption || '',
          url: config.video?.url || '',
        },
      });
      setErrorMsg(null);
    }
  }, [config, isOpen]);

  if (!isOpen) return null;

  const handleUploadPhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setIsUploadingPhoto(true);
    try {
      const compressed = await compressBoothPhotoFile(file);
      const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'ภาพกิจกรรมออกบูธ';
      const item: ShowcasePhotoItem = {
        id: `photo-${Date.now()}`,
        title: newPhotoTitle.trim() || cleanName,
        caption: newPhotoCaption.trim(),
        imageUrl: compressed,
      };
      setDraft((prev) => ({
        ...prev,
        photos: [...prev.photos.slice(0, 14), item],
      }));
      setNewPhotoTitle('');
      setNewPhotoCaption('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพนี้ได้'
      );
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleAddPhotoUrl = () => {
    setErrorMsg(null);
    const trimmed = newPhotoUrl.trim();
    if (!trimmed) {
      setErrorMsg('กรุณาวางลิงก์รูปภาพ (https://...)');
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') {
        setErrorMsg('ลิงก์รูปภาพต้องขึ้นต้นด้วย https:// เท่านั้น');
        return;
      }
      const item: ShowcasePhotoItem = {
        id: `photo-${Date.now()}`,
        title: newPhotoTitle.trim() || 'ภาพกิจกรรมธนาคารไหม',
        caption: newPhotoCaption.trim(),
        imageUrl: parsed.toString(),
      };
      setDraft((prev) => ({
        ...prev,
        photos: [...prev.photos.slice(0, 14), item],
      }));
      setNewPhotoUrl('');
      setNewPhotoTitle('');
      setNewPhotoCaption('');
    } catch {
      setErrorMsg('รูปแบบลิงก์รูปภาพไม่ถูกต้อง');
    }
  };

  const handleRemovePhoto = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      photos: prev.photos.filter((p) => p.id !== id),
    }));
  };

  const handleResetDefaultPhotos = () => {
    setDraft((prev) => ({
      ...prev,
      photos: [...DEFAULT_SHOWCASE_CONFIG.photos],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (draft.video?.url?.trim()) {
      const parsedVideo = parseSafeVideoSource(draft.video.url.trim());
      if (parsedVideo.kind === 'none') {
        setErrorMsg(
          'ลิงก์วิดีโอไม่ถูกต้อง รองรับลิงก์ YouTube, Google Drive หรือไฟล์ .mp4 แบบ https://'
        );
        return;
      }
    }

    if (draft.musicMode === 'CUSTOM_AUDIO' && draft.customAudioUrl?.trim()) {
      try {
        const parsed = new URL(draft.customAudioUrl.trim());
        if (parsed.protocol !== 'https:') {
          setErrorMsg('ลิงก์ไฟล์เสียงเพลงต้องขึ้นต้นด้วย https:// เท่านั้น');
          return;
        }
      } catch {
        setErrorMsg('รูปแบบลิงก์ไฟล์เสียงเพลงไม่ถูกต้อง');
        return;
      }
    }

    setIsSaving(true);
    try {
      const payload: ShowcaseConfig = {
        ...draft,
        photos:
          draft.photos.length > 0 ? draft.photos : DEFAULT_SHOWCASE_CONFIG.photos,
      };
      const res = await onSaveConfig(payload);
      if (!res.ok) {
        setErrorMsg(res.error || 'บันทึกการตั้งค่าไม่สำเร็จ');
        return;
      }
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const videoPreview = parseSafeVideoSource(draft.video?.url);

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-black/55 p-3 sm:p-6">
      <div className="my-4 w-full max-w-3xl overflow-hidden rounded-3xl border border-[#E6DEC8] bg-[#FAF6EC] shadow-2xl">
        <div className="silk-khit-trim" aria-hidden="true" />

        <div className="flex items-start justify-between gap-3 border-b border-[#E6DEC8] bg-white px-5 py-4">
          <div>
            <h3 className="text-lg font-bold text-[#1B365D]">
              ตั้งค่าสื่อและหน้าจอนำเสนอออกบูธ
            </h3>
            <p className="text-xs text-stone-500">
              จัดการข้อความหัวข้อ จังหวะสลับสไลด์ ดนตรีประกอบ ภาพถ่าย และวิดีโอแนะนำชุมชน
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="max-h-[78vh] space-y-5 overflow-y-auto p-5 sm:p-6"
        >
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}

          {/* Headline & Timing */}
          <section className="rounded-2xl border border-[#E6DEC8] bg-white p-4 space-y-3">
            <h4 className="text-sm font-bold text-[#1B365D]">
              1. ข้อความหน้าปกและจังหวะการแสดงผล
            </h4>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                หัวข้อหลักหน้าจอออกบูธ
              </label>
              <input
                type="text"
                value={draft.headline}
                onChange={(e) => setDraft({ ...draft, headline: e.target.value })}
                maxLength={180}
                required
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                คำอธิบายรอง
              </label>
              <textarea
                rows={2}
                value={draft.subheadline}
                onChange={(e) => setDraft({ ...draft, subheadline: e.target.value })}
                maxLength={320}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#1B365D] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  เวลาเปลี่ยนสไลด์ (วินาที)
                </label>
                <select
                  value={draft.slideIntervalSec}
                  onChange={(e) =>
                    setDraft({ ...draft, slideIntervalSec: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                >
                  <option value={8}>8 วินาที (กระชับ)</option>
                  <option value={12}>12 วินาที (แนะนำ)</option>
                  <option value={16}>16 วินาที (อ่านสบาย)</option>
                  <option value={24}>24 วินาที (เจาะลึกรายงาน)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  มุมมองช่วงเวลาเริ่มต้น
                </label>
                <select
                  value={draft.defaultPeriodMode}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      defaultPeriodMode: e.target.value as ShowcasePeriodMode,
                    })
                  }
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                >
                  <option value="DAILY">รายวัน</option>
                  <option value="MONTHLY">รายเดือน</option>
                  <option value="YEARLY">รายปี</option>
                </select>
              </div>
              <div className="flex flex-col justify-end gap-2 pb-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.autoCyclePeriod}
                    onChange={(e) =>
                      setDraft({ ...draft, autoCyclePeriod: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-stone-300 text-[#1B365D]"
                  />
                  สลับ รายวัน-เดือน-ปี อัตโนมัติ
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.showQrCode}
                    onChange={(e) =>
                      setDraft({ ...draft, showQrCode: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-stone-300 text-[#1B365D]"
                  />
                  แสดง QR Code บนหน้าปก
                </label>
              </div>
            </div>
          </section>

          {/* Music Settings */}
          <section className="rounded-2xl border border-[#E6DEC8] bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="flex items-center gap-2 text-sm font-bold text-[#1B365D]">
                <Music className="h-4 w-4 text-[#88294B]" />
                2. ดนตรีบรรเลงเบาๆ ประกอบการนำเสนอ
              </h4>
              <span className="text-xs text-stone-500">
                ความดัง {Math.round(draft.musicVolume * 100)}%
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'BUILTIN_SILK',
                    title: 'เสียงบรรเลงลายไหม (ในตัว)',
                    desc: 'ดนตรีไทยบรรเลงนุ่มๆ ใช้งานได้ทันทีไม่ต้องต่อเน็ต',
                  },
                  {
                    id: 'CUSTOM_AUDIO',
                    title: 'ใช้ไฟล์เพลง / ลิงก์เสียงเอง',
                    desc: 'วางลิงก์ .mp3 หรือเลือกไฟล์เพลงจากเครื่องออกบูธ',
                  },
                  {
                    id: 'MUTED',
                    title: 'ปิดเสียงเพลงไว้ก่อน',
                    desc: 'เหมาะสำหรับงานที่มีเสียงพิธีกรหรือเปิดลำโพงแยก',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setDraft({ ...draft, musicMode: opt.id as ShowcaseMusicMode })
                  }
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    draft.musicMode === opt.id
                      ? 'border-[#1B365D] bg-[#1B365D]/5'
                      : 'border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  <p className="text-xs font-bold text-stone-900">{opt.title}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-stone-500">
                    {opt.desc}
                  </p>
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                ระดับความดังเสียงเพลง
              </label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={draft.musicVolume}
                onChange={(e) =>
                  setDraft({ ...draft, musicVolume: Number(e.target.value) })
                }
                className="w-full accent-[#1B365D]"
              />
            </div>

            {draft.musicMode === 'CUSTOM_AUDIO' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-stone-50 p-3 border border-stone-200">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    ลิงก์ไฟล์เสียง (HTTPS .mp3 / .wav)
                  </label>
                  <input
                    type="url"
                    placeholder="https://.../music.mp3"
                    value={draft.customAudioUrl || ''}
                    onChange={(e) =>
                      setDraft({ ...draft, customAudioUrl: e.target.value })
                    }
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    หรือเลือกไฟล์เพลงจากเครื่องออกบูธ
                  </label>
                  <input
                    ref={audioFileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      onSelectLocalAudio(f);
                    }}
                    className="hidden"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => audioFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      เลือกไฟล์เสียง
                    </button>
                    {localAudioName && (
                      <span className="truncate text-[11px] font-medium text-emerald-700">
                        กำลังใช้: {localAudioName}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Photos Gallery Manager */}
          <section className="rounded-2xl border border-[#E6DEC8] bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="flex items-center gap-2 text-sm font-bold text-[#1B365D]">
                <ImagePlus className="h-4 w-4 text-[#D49B27]" />
                3. แกลเลอรีภาพถ่ายแสดงในบูธ ({draft.photos.length}/15 ภาพ)
              </h4>
              <button
                type="button"
                onClick={handleResetDefaultPhotos}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-[11px] font-medium text-stone-600 hover:bg-stone-50"
              >
                <RotateCcw className="h-3 w-3" />
                คืนค่าภาพชุดเริ่มต้น
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {draft.photos.map((photo, index) => (
                <div
                  key={photo.id}
                  className="flex items-center gap-3 rounded-xl border border-stone-200 bg-stone-50/60 p-2"
                >
                  <div className="h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-stone-200">
                    <img
                      src={resolveShowcaseImageSrc(photo.imageUrl)}
                      alt={photo.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-stone-900">
                      {index + 1}. {photo.title}
                    </p>
                    <p className="truncate text-[11px] text-stone-500">
                      {photo.caption || 'ไม่มีคำอธิบาย'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemovePhoto(photo.id)}
                    aria-label="ลบภาพ"
                    className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            {draft.photos.length < 15 && (
              <div className="rounded-xl border border-dashed border-[#D49B27]/60 bg-[#FAF6EC]/70 p-3 space-y-2.5">
                <p className="text-xs font-bold text-[#1B365D]">
                  เพิ่มภาพถ่ายใหม่เข้าสไลด์
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="ชื่อภาพ เช่น กิจกรรมออกบูธ OTOP 2569"
                    value={newPhotoTitle}
                    onChange={(e) => setNewPhotoTitle(e.target.value)}
                    maxLength={120}
                    className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="คำบรรยายสั้นๆ (ถ้ามี)"
                    value={newPhotoCaption}
                    onChange={(e) => setNewPhotoCaption(e.target.value)}
                    maxLength={220}
                    className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={photoFileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleUploadPhotoFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isUploadingPhoto}
                    onClick={() => photoFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#152B4A] disabled:opacity-60"
                  >
                    {isUploadingPhoto ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    อัปโหลดรูปจากเครื่อง
                  </button>
                  <span className="text-[11px] text-stone-400">หรือ</span>
                  <input
                    type="url"
                    placeholder="วางลิงก์รูปภาพ https://..."
                    value={newPhotoUrl}
                    onChange={(e) => setNewPhotoUrl(e.target.value)}
                    className="min-w-[180px] flex-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddPhotoUrl}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    เพิ่มจากลิงก์
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Video Section */}
          <section className="rounded-2xl border border-[#E6DEC8] bg-white p-4 space-y-3">
            <h4 className="flex items-center gap-2 text-sm font-bold text-[#1B365D]">
              <Film className="h-4 w-4 text-[#88294B]" />
              4. วิดีทัศน์แนะนำชุมชน (YouTube / Google Drive / MP4)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ชื่อเรื่องวิดีโอ
                </label>
                <input
                  type="text"
                  value={draft.video?.title || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      video: {
                        title: e.target.value,
                        caption: draft.video?.caption || '',
                        url: draft.video?.url || '',
                      },
                    })
                  }
                  maxLength={140}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  คำบรรยายวิดีโอ
                </label>
                <input
                  type="text"
                  value={draft.video?.caption || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      video: {
                        title: draft.video?.title || '',
                        caption: e.target.value,
                        url: draft.video?.url || '',
                      },
                    })
                  }
                  maxLength={240}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                ลิงก์วิดีโอออนไลน์ (รองรับ YouTube, Google Drive แชร์สาธารณะ หรือไฟล์ .mp4)
              </label>
              <input
                type="url"
                placeholder="https://www.youtube.com/watch?v=... หรือ https://drive.google.com/file/d/.../view"
                value={draft.video?.url || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    video: {
                      title: draft.video?.title || '',
                      caption: draft.video?.caption || '',
                      url: e.target.value,
                    },
                  })
                }
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
              />
              {videoPreview.kind !== 'none' && (
                <p className="mt-1 text-[11px] font-medium text-emerald-700">
                  พร้อมแสดงผลรูปแบบ: {videoPreview.providerLabel}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 p-3 border border-stone-200">
              <div>
                <p className="text-xs font-semibold text-stone-800">
                  หรือเลือกไฟล์วิดีโอจากเครื่องออกบูธโดยตรง (เล่นได้แม้ไม่มีเน็ต)
                </p>
                <p className="text-[11px] text-stone-500">
                  ไฟล์วิดีโอจากเครื่องจะเล่นบนเครื่องนี้ทันทีโดยไม่ต้องอัปโหลดขึ้นคลาวด์
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={videoFileInputRef}
                  type="file"
                  accept="video/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    onSelectLocalVideo(file);
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => videoFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                >
                  <Upload className="h-3.5 w-3.5" />
                  เลือกไฟล์วิดีโอ (.mp4)
                </button>
                {localVideoName && (
                  <button
                    type="button"
                    onClick={() => onSelectLocalVideo(null)}
                    className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-medium text-red-700"
                  >
                    ล้างไฟล์ ({localVideoName.slice(0, 16)})
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 border-t border-[#E6DEC8] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#1B365D] px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#152B4A] disabled:opacity-60"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              บันทึกการตั้งค่าบูธ
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

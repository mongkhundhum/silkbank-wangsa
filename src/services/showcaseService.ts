import { ShowcaseConfig } from '../types/silkBank';
import { getRoleAuthHeaders } from './roleAuthService';
import { sanitizeMemberPhotoUrl } from '../utils/imageHelper';
import boothReelingImg from '../assets/images/booth_silk_reeling_1796274008889.jpg';
import boothWeavingImg from '../assets/images/booth_khit_weaving_1796274009332.jpg';
import boothDyeingImg from '../assets/images/booth_natural_dyeing_1796274008712.jpg';
import khitBannerImg from '../assets/images/nongbualamphu_khit_banner_1796270806290.jpg';

const SHOWCASE_STORAGE_KEY = 'whs_silkbank_showcase_config_v1';

const BUNDLED_IMAGE_MAP: Record<string, string> = {
  '/src/assets/images/booth_silk_reeling_1796274008889.jpg': boothReelingImg,
  '/src/assets/images/booth_khit_weaving_1796274009332.jpg': boothWeavingImg,
  '/src/assets/images/booth_natural_dyeing_1796274008712.jpg': boothDyeingImg,
  '/src/assets/images/nongbualamphu_khit_banner_1796270806290.jpg': khitBannerImg,
};

export const DEFAULT_SHOWCASE_CONFIG: ShowcaseConfig = {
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

export function resolveShowcaseImageSrc(imageUrl: string): string {
  const trimmed = (imageUrl || '').trim();
  if (BUNDLED_IMAGE_MAP[trimmed]) {
    return BUNDLED_IMAGE_MAP[trimmed];
  }
  return sanitizeMemberPhotoUrl(trimmed) || '';
}

export type ParsedVideoSource =
  | { kind: 'none' }
  | { kind: 'iframe'; embedUrl: string; providerLabel: string }
  | { kind: 'video'; videoUrl: string; providerLabel: string };

export function parseSafeVideoSource(
  rawUrl?: string | null,
  loopVideo = false
): ParsedVideoSource {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return { kind: 'none' };

  if (trimmed.startsWith('blob:')) {
    return { kind: 'video', videoUrl: trimmed, providerLabel: 'ไฟล์วิดีโอในเครื่อง' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { kind: 'none' };
  }

  if (parsed.protocol !== 'https:') {
    return { kind: 'none' };
  }

  const host = parsed.hostname.toLowerCase();

  // YouTube watch / shorts / youtu.be / embed
  if (host === 'youtu.be' || host.endsWith('.youtube.com') || host === 'youtube.com') {
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.replace(/^\//, '').split('/')[0] || '';
    } else if (parsed.pathname.startsWith('/watch')) {
      videoId = parsed.searchParams.get('v') || '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      videoId = parsed.pathname.split('/')[2] || '';
    } else if (parsed.pathname.startsWith('/embed/')) {
      videoId = parsed.pathname.split('/')[2] || '';
    }

    if (/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      const loopParams = loopVideo ? `&loop=1&playlist=${videoId}` : '';
      return {
        kind: 'iframe',
        embedUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1${loopParams}&rel=0&enablejsapi=1`,
        providerLabel: 'YouTube',
      };
    }
  }

  // Google Drive file share link -> preview iframe
  if (host === 'drive.google.com') {
    const fileMatch = parsed.pathname.match(/\/file\/d\/([A-Za-z0-9_-]{10,80})/);
    const openId = parsed.searchParams.get('id');
    const driveId = fileMatch?.[1] || (openId && /^[A-Za-z0-9_-]{10,80}$/.test(openId) ? openId : '');
    if (driveId) {
      return {
        kind: 'iframe',
        embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
        providerLabel: 'Google Drive',
      };
    }
  }

  // Direct HTTPS video URL (.mp4, .webm, .ogg, etc.)
  return {
    kind: 'video',
    videoUrl: parsed.toString(),
    providerLabel: 'วิดีโอออนไลน์',
  };
}

export function loadLocalShowcaseCache(): ShowcaseConfig {
  try {
    const raw = localStorage.getItem(SHOWCASE_STORAGE_KEY);
    if (!raw) return DEFAULT_SHOWCASE_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ShowcaseConfig>;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_SHOWCASE_CONFIG;

    const safePhotos = Array.isArray(parsed.photos)
      ? parsed.photos.filter((p) => {
          if (!p || typeof p !== 'object' || typeof p.imageUrl !== 'string') {
            return false;
          }
          const img = p.imageUrl.trim();
          return Boolean(BUNDLED_IMAGE_MAP[img] || sanitizeMemberPhotoUrl(img));
        })
      : [];

    let safeCustomAudioUrl = '';
    if (typeof parsed.customAudioUrl === 'string' && parsed.customAudioUrl.trim()) {
      try {
        const audioParsed = new URL(parsed.customAudioUrl.trim());
        if (audioParsed.protocol === 'https:') {
          safeCustomAudioUrl = audioParsed.toString();
        }
      } catch {
        safeCustomAudioUrl = '';
      }
    }

    const parsedVideo = parseSafeVideoSource(parsed.video?.url);

    return {
      ...DEFAULT_SHOWCASE_CONFIG,
      ...parsed,
      customAudioUrl: safeCustomAudioUrl,
      photos:
        safePhotos.length > 0 ? safePhotos : DEFAULT_SHOWCASE_CONFIG.photos,
      video: {
        title: parsed.video?.title || DEFAULT_SHOWCASE_CONFIG.video?.title || '',
        caption: parsed.video?.caption || DEFAULT_SHOWCASE_CONFIG.video?.caption || '',
        url: parsedVideo.kind !== 'none' ? parsed.video?.url || '' : '',
      },
    };
  } catch {
    return DEFAULT_SHOWCASE_CONFIG;
  }
}

export function saveLocalShowcaseCache(config: ShowcaseConfig): void {
  try {
    localStorage.setItem(SHOWCASE_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchShowcaseConfig(): Promise<ShowcaseConfig> {
  try {
    const res = await fetch('/api/showcase-config', {
      headers: {
        ...getRoleAuthHeaders(),
      },
    });
    if (!res.ok) return loadLocalShowcaseCache();
    const json = (await res.json()) as {
      ok?: boolean;
      showcaseConfig?: ShowcaseConfig;
    };
    if (json.ok && json.showcaseConfig) {
      saveLocalShowcaseCache(json.showcaseConfig);
      return json.showcaseConfig;
    }
  } catch {
    // Fallback gracefully to local cache when offline
  }
  return loadLocalShowcaseCache();
}

export async function saveShowcaseConfig(
  config: ShowcaseConfig
): Promise<{ ok: boolean; showcaseConfig: ShowcaseConfig; error?: string }> {
  saveLocalShowcaseCache(config);
  try {
    const res = await fetch('/api/showcase-config', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...getRoleAuthHeaders(),
      },
      body: JSON.stringify(config),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      showcaseConfig?: ShowcaseConfig;
      error?: string;
    };
    if (!res.ok || !json.ok || !json.showcaseConfig) {
      return {
        ok: false,
        showcaseConfig: config,
        error: json.error || 'บันทึกการตั้งค่าหน้าจอนำเสนอไม่สำเร็จ',
      };
    }
    saveLocalShowcaseCache(json.showcaseConfig);
    return {
      ok: true,
      showcaseConfig: json.showcaseConfig,
    };
  } catch {
    return {
      ok: false,
      showcaseConfig: config,
      error: 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ (บันทึกในเครื่องชั่วคราวแล้ว)',
    };
  }
}

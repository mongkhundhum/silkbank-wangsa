import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ChevronLeft,
  ChevronRight,
  Film,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Play,
  Settings2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ShowcaseConfig,
  ShowcasePeriodMode,
  SilkBankData,
  UserRole,
} from '../types/silkBank';
import { formatBankFullAddress, resolveBankProfile } from '../data/wangHinSaSeed';
import {
  computeExecutiveMetrics,
  computeGradeDistribution,
  computePeriodAnalytics,
  formatBaht,
  formatKg,
} from '../utils/analytics';
import { ambientSilkAudio } from '../utils/ambientSilkAudio';
import {
  parseSafeVideoSource,
  resolveShowcaseImageSrc,
} from '../services/showcaseService';
import { sanitizeMemberPhotoUrl } from '../utils/imageHelper';
import {
  SILK_FLOW_EASE,
  SilkFlowRibbon,
  SilkValueTransition,
} from './SilkFlowRibbon';
import { BoothMediaSettingsModal } from './BoothMediaSettingsModal';

interface BoothShowcaseViewProps {
  data: SilkBankData;
  userRole: UserRole;
  showcaseConfig: ShowcaseConfig;
  onUpdateShowcaseConfig: (
    nextConfig: ShowcaseConfig
  ) => Promise<{ ok: boolean; error?: string }>;
}

type SlideId =
  | 'overview'
  | 'financials'
  | 'members_inventory'
  | 'gallery'
  | 'video';

interface SlideMeta {
  id: SlideId;
  shortLabel: string;
}

const SLIDE_LIST: SlideMeta[] = [
  { id: 'overview', shortLabel: '1. ภาพรวมชุมชน' },
  { id: 'financials', shortLabel: '2. ยอดขาย-รายรับรายจ่าย' },
  { id: 'members_inventory', shortLabel: '3. สมาชิก & สต็อกไหม' },
  { id: 'gallery', shortLabel: '4. แกลเลอรีภาพถ่าย' },
  { id: 'video', shortLabel: '5. วิดีทัศน์ชุมชน' },
];

const PERIOD_SEQUENCE: ShowcasePeriodMode[] = ['DAILY', 'MONTHLY', 'YEARLY'];

interface AnimatedCountProps {
  value: number;
  decimals?: number;
}

const AnimatedMetricCount: React.FC<AnimatedCountProps> = ({
  value,
  decimals = 0,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(value);
  const prevValueRef = useRef(value);

  useEffect(() => {
    if (shouldReduceMotion) {
      setDisplayValue(value);
      prevValueRef.current = value;
      return;
    }

    const startVal = prevValueRef.current;
    const endVal = value;
    if (startVal === endVal) return;

    let rafId = 0;
    const durationMs = 750;
    const startTs = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTs) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startVal + (endVal - startVal) * eased;
      setDisplayValue(current);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        prevValueRef.current = endVal;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value, shouldReduceMotion]);

  if (decimals > 0) {
    return (
      <span className="tabular-nums">
        {displayValue.toLocaleString('th-TH', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })}
      </span>
    );
  }
  return <span className="tabular-nums">{formatBaht(displayValue)}</span>;
};

export const BoothShowcaseView: React.FC<BoothShowcaseViewProps> = ({
  data,
  userRole,
  showcaseConfig,
  onUpdateShowcaseConfig,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);

  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const [periodMode, setPeriodMode] = useState<ShowcasePeriodMode>(
    showcaseConfig.defaultPeriodMode || 'MONTHLY'
  );
  const [galleryIndex, setGalleryIndex] = useState(0);

  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [musicVolume, setMusicVolume] = useState(showcaseConfig.musicVolume ?? 0.35);
  const [localAudioUrl, setLocalAudioUrl] = useState<string | null>(null);
  const [localAudioName, setLocalAudioName] = useState<string | null>(null);
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const [localVideoName, setLocalVideoName] = useState<string | null>(null);
  const [videoAudioMuted, setVideoAudioMuted] = useState(true);

  const [isTheaterFullscreen, setIsTheaterFullscreen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [periodCycleStep, setPeriodCycleStep] = useState(0);
  const [videoProgressPct, setVideoProgressPct] = useState<number | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    setPeriodMode(showcaseConfig.defaultPeriodMode || 'MONTHLY');
    setMusicVolume(showcaseConfig.musicVolume ?? 0.35);
  }, [showcaseConfig.defaultPeriodMode, showcaseConfig.musicVolume]);

  useEffect(() => {
    return () => {
      ambientSilkAudio.stop();
    };
  }, []);

  // Listen to native fullscreen exit and Escape key
  useEffect(() => {
    const handleFsChange = () => {
      if (!document.fullscreenElement) {
        setIsTheaterFullscreen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsTheaterFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const bp = useMemo(() => resolveBankProfile(data.bankProfile), [data.bankProfile]);
  const fullAddress = useMemo(() => formatBankFullAddress(bp), [bp]);
  const metrics = useMemo(() => computeExecutiveMetrics(data), [data]);
  const gradeDist = useMemo(() => computeGradeDistribution(data), [data]);
  const periodSummary = useMemo(
    () => computePeriodAnalytics(data, periodMode),
    [data, periodMode]
  );

  const totalGradeKg = useMemo(
    () => Math.max(0.1, gradeDist.reduce((s, g) => s + g.weightKg, 0)),
    [gradeDist]
  );

  const activeVideoRawUrl = localVideoUrl || showcaseConfig.video?.url || '';
  const parsedVideo = useMemo(
    () => parseSafeVideoSource(activeVideoRawUrl, !isAutoPlaying),
    [activeVideoRawUrl, isAutoPlaying]
  );

  const availableSlides = useMemo(() => {
    if (parsedVideo.kind !== 'none' || userRole === 'COMMITTEE') {
      return SLIDE_LIST;
    }
    return SLIDE_LIST.filter((s) => s.id !== 'video');
  }, [parsedVideo.kind, userRole]);

  const currentSlide =
    availableSlides[activeSlideIndex % availableSlides.length] || availableSlides[0];

  const photos = useMemo(
    () => (showcaseConfig.photos.length > 0 ? showcaseConfig.photos : []),
    [showcaseConfig.photos]
  );

  const currentPhoto = photos[galleryIndex % Math.max(1, photos.length)];

  const qrTargetUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://silkbank.local';
    return window.location.origin;
  }, []);

  const advanceToNextSlide = useCallback(() => {
    setActiveSlideIndex((prev) => {
      let next = (prev + 1) % availableSlides.length;
      if (availableSlides[next]?.id === 'video' && parsedVideo.kind === 'none') {
        next = (next + 1) % availableSlides.length;
      }
      return next;
    });
  }, [availableSlides, parsedVideo.kind]);

  const perPhotoSec = 5;
  const baseSlideSec = Math.max(5, showcaseConfig.slideIntervalSec || 12);
  const perPeriodSec = Math.max(4, Math.round(baseSlideSec * 0.5));

  // Reset sub-indices cleanly whenever entering a new slide
  useEffect(() => {
    if (currentSlide.id === 'gallery') {
      setGalleryIndex(0);
    }
    if (
      (currentSlide.id === 'financials' || currentSlide.id === 'members_inventory') &&
      showcaseConfig.autoCyclePeriod
    ) {
      setPeriodCycleStep(0);
      setPeriodMode(PERIOD_SEQUENCE[0]);
    }
    if (currentSlide.id === 'video') {
      setVideoProgressPct(null);
    }
  }, [activeSlideIndex, currentSlide.id, showcaseConfig.autoCyclePeriod]);

  // Slide 1 (overview): advance after configured slide interval
  useEffect(() => {
    if (!isAutoPlaying || isSettingsOpen || currentSlide.id !== 'overview') return;
    const timer = window.setTimeout(advanceToNextSlide, baseSlideSec * 1000);
    return () => window.clearTimeout(timer);
  }, [isAutoPlaying, isSettingsOpen, currentSlide.id, baseSlideSec, advanceToNextSlide]);

  // Overview slide ambient photo rotation
  useEffect(() => {
    if (!isAutoPlaying || isSettingsOpen || currentSlide.id !== 'overview' || photos.length <= 1) {
      return;
    }
    const timer = window.setInterval(() => {
      setGalleryIndex((prev) => (prev + 1) % photos.length);
    }, perPhotoSec * 1000);
    return () => window.clearInterval(timer);
  }, [isAutoPlaying, isSettingsOpen, currentSlide.id, photos.length]);

  // Slides 2 & 3 (financials / members_inventory): cycle DAILY -> MONTHLY -> YEARLY completely before advancing
  useEffect(() => {
    if (
      !isAutoPlaying ||
      isSettingsOpen ||
      (currentSlide.id !== 'financials' && currentSlide.id !== 'members_inventory')
    ) {
      return;
    }

    if (!showcaseConfig.autoCyclePeriod) {
      const timer = window.setTimeout(advanceToNextSlide, baseSlideSec * 1000);
      return () => window.clearTimeout(timer);
    }

    const timer = window.setTimeout(() => {
      if (periodCycleStep + 1 < PERIOD_SEQUENCE.length) {
        const nextStep = periodCycleStep + 1;
        setPeriodCycleStep(nextStep);
        setPeriodMode(PERIOD_SEQUENCE[nextStep]);
      } else {
        advanceToNextSlide();
      }
    }, perPeriodSec * 1000);

    return () => window.clearTimeout(timer);
  }, [
    isAutoPlaying,
    isSettingsOpen,
    currentSlide.id,
    showcaseConfig.autoCyclePeriod,
    baseSlideSec,
    perPeriodSec,
    periodCycleStep,
    advanceToNextSlide,
  ]);

  // Slide 4 (gallery): show EVERY photo completely (5s each) before advancing to next slide
  useEffect(() => {
    if (!isAutoPlaying || isSettingsOpen || currentSlide.id !== 'gallery') return;

    if (photos.length === 0) {
      const timer = window.setTimeout(advanceToNextSlide, 3000);
      return () => window.clearTimeout(timer);
    }

    const timer = window.setTimeout(() => {
      if (galleryIndex + 1 < photos.length) {
        setGalleryIndex((prev) => prev + 1);
      } else {
        advanceToNextSlide();
      }
    }, perPhotoSec * 1000);

    return () => window.clearTimeout(timer);
  }, [
    isAutoPlaying,
    isSettingsOpen,
    currentSlide.id,
    photos.length,
    galleryIndex,
    advanceToNextSlide,
  ]);

  // Slide 5 (video): wait for video completion (HTML5 <video> uses onEnded; YouTube uses postMessage playerState=0; Drive uses 60s fallback)
  useEffect(() => {
    if (!isAutoPlaying || isSettingsOpen || currentSlide.id !== 'video') return;

    if (parsedVideo.kind === 'none') {
      advanceToNextSlide();
      return;
    }

    if (parsedVideo.kind === 'iframe' && parsedVideo.providerLabel === 'YouTube') {
      const handleMessage = (event: MessageEvent) => {
        if (
          event.origin !== 'https://www.youtube.com' &&
          event.origin !== 'https://www.youtube-nocookie.com'
        ) {
          return;
        }
        try {
          const payload =
            typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
          if (!payload || typeof payload !== 'object') return;
          const isEnded =
            (payload.event === 'onStateChange' && payload.info === 0) ||
            (payload.event === 'infoDelivery' && payload.info?.playerState === 0);
          if (isEnded) {
            advanceToNextSlide();
          }
        } catch {
          // ignore non-JSON postMessage frames
        }
      };

      window.addEventListener('message', handleMessage);
      return () => window.removeEventListener('message', handleMessage);
    }

    if (parsedVideo.kind === 'iframe' && parsedVideo.providerLabel === 'Google Drive') {
      const timer = window.setTimeout(advanceToNextSlide, 60000);
      return () => window.clearTimeout(timer);
    }
  }, [
    isAutoPlaying,
    isSettingsOpen,
    currentSlide.id,
    parsedVideo,
    advanceToNextSlide,
  ]);

  const startMusicIfConfigured = useCallback(async () => {
    if (showcaseConfig.musicMode === 'MUTED') return;
    const targetAudioUrl =
      showcaseConfig.musicMode === 'CUSTOM_AUDIO'
        ? localAudioUrl || showcaseConfig.customAudioUrl
        : undefined;
    const started = await ambientSilkAudio.start(
      showcaseConfig.musicMode,
      musicVolume,
      targetAudioUrl
    );
    setIsMusicPlaying(started);
  }, [
    showcaseConfig.musicMode,
    showcaseConfig.customAudioUrl,
    localAudioUrl,
    musicVolume,
  ]);

  const handleToggleMusic = async () => {
    if (isMusicPlaying) {
      ambientSilkAudio.stop();
      setIsMusicPlaying(false);
      return;
    }
    const modeToUse =
      showcaseConfig.musicMode === 'MUTED' ? 'BUILTIN_SILK' : showcaseConfig.musicMode;
    const targetAudioUrl =
      modeToUse === 'CUSTOM_AUDIO'
        ? localAudioUrl || showcaseConfig.customAudioUrl
        : undefined;
    const started = await ambientSilkAudio.start(
      modeToUse,
      musicVolume,
      targetAudioUrl
    );
    setIsMusicPlaying(started);
  };

  const handleVolumeChange = (nextVol: number) => {
    setMusicVolume(nextVol);
    ambientSilkAudio.setVolume(nextVol);
  };

  const handleEnterTheater = async () => {
    setIsTheaterFullscreen(true);
    setIsAutoPlaying(true);

    const fsPromise =
      document.documentElement && document.documentElement.requestFullscreen
        ? document.documentElement.requestFullscreen().catch(() => undefined)
        : Promise.resolve();

    await Promise.all([fsPromise, startMusicIfConfigured()]);
  };

  const handleExitTheater = async () => {
    setIsTheaterFullscreen(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  };

  const handleSelectLocalVideo = (file: File | null) => {
    if (localVideoUrl) {
      URL.revokeObjectURL(localVideoUrl);
    }
    if (!file) {
      setLocalVideoUrl(null);
      setLocalVideoName(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setLocalVideoUrl(url);
    setLocalVideoName(file.name);
  };

  const handleSelectLocalAudio = (file: File | null) => {
    if (localAudioUrl) {
      URL.revokeObjectURL(localAudioUrl);
    }
    if (!file) {
      setLocalAudioUrl(null);
      setLocalAudioName(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setLocalAudioUrl(url);
    setLocalAudioName(file.name);
  };

  const handlePrevSlide = () => {
    setActiveSlideIndex(
      (prev) => (prev - 1 + availableSlides.length) % availableSlides.length
    );
  };

  const handleNextSlide = () => {
    setActiveSlideIndex((prev) => (prev + 1) % availableSlides.length);
  };

  const todayFormatted = useMemo(
    () =>
      new Date().toLocaleDateString('th-TH', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    []
  );

  const stageContent = (
    <div
      ref={stageRef}
      className={
        isTheaterFullscreen
          ? 'fixed inset-0 z-[9999] flex h-[100dvh] w-screen flex-col overflow-hidden rounded-none bg-[#FAF6EC]'
          : 'relative flex h-[680px] min-h-[600px] flex-col overflow-hidden rounded-3xl border border-[#E6DEC8] bg-[#FAF6EC] shadow-md'
      }
    >
      <div className="silk-khit-trim shrink-0" aria-hidden="true" />
      <SilkFlowRibbon
        variant="hero"
        pulseKey={`${currentSlide.id}-${periodMode}`}
      />

        {/* Slide Progress Silk Thread */}
        {isAutoPlaying && !shouldReduceMotion && (
          <div className="relative h-1 w-full bg-[#E6DEC8]/60 overflow-hidden shrink-0">
            {currentSlide.id === 'video' && parsedVideo.kind === 'video' ? (
              <div
                className="h-full bg-gradient-to-r from-[#1B365D] via-[#88294B] to-[#D49B27] transition-[width] duration-300"
                style={{ width: `${videoProgressPct ?? 0}%` }}
              />
            ) : currentSlide.id === 'video' &&
              parsedVideo.kind === 'iframe' &&
              parsedVideo.providerLabel === 'YouTube' ? (
              <div className="h-full w-full bg-gradient-to-r from-[#1B365D]/40 via-[#88294B]/60 to-[#D49B27]/40" />
            ) : (
              <motion.div
                key={`${currentSlide.id}-${activeSlideIndex}-${periodMode}-${galleryIndex}-${baseSlideSec}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{
                  duration:
                    currentSlide.id === 'gallery'
                      ? perPhotoSec
                      : (currentSlide.id === 'financials' ||
                            currentSlide.id === 'members_inventory') &&
                          showcaseConfig.autoCyclePeriod
                        ? perPeriodSec
                        : currentSlide.id === 'video'
                          ? 60
                          : baseSlideSec,
                  ease: 'linear',
                }}
                style={{ transformOrigin: 'left center' }}
                className="h-full w-full bg-gradient-to-r from-[#1B365D] via-[#88294B] to-[#D49B27]"
              />
            )}
          </div>
        )}

        {/* Exhibition Stage Header */}
        <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-[#E6DEC8]/80 bg-white/85 px-5 py-3.5 backdrop-blur-sm shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E6DEC8] bg-[#FAF6EC]">
              {sanitizeMemberPhotoUrl(bp.logoUrl) && !failedImages['bank-logo'] ? (
                <img
                  src={sanitizeMemberPhotoUrl(bp.logoUrl) || ''}
                  alt={bp.bankName}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedImages((p) => ({ ...p, 'bank-logo': true }))
                  }
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-base font-bold text-[#1B365D]">ม</span>
              )}
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-base sm:text-lg font-bold text-[#1B365D]">
                {bp.bankName}
              </h3>
              <p className="truncate text-xs text-stone-600">
                {bp.organizationName} · {fullAddress}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Period Granularity Switcher */}
            <div className="inline-flex rounded-xl border border-[#E6DEC8] bg-[#FAF6EC] p-0.5">
              {PERIOD_SEQUENCE.map((mode) => {
                const label =
                  mode === 'DAILY'
                    ? 'รายวัน'
                    : mode === 'MONTHLY'
                      ? 'รายเดือน'
                      : 'รายปี';
                const active = periodMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setPeriodMode(mode);
                      setPeriodCycleStep(PERIOD_SEQUENCE.indexOf(mode));
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#1B365D] text-white shadow-xs'
                        : 'text-stone-600 hover:text-[#1B365D]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <span className="hidden md:inline text-xs font-medium text-stone-500">
              {todayFormatted}
            </span>
          </div>
        </header>

        {/* Animated Slide Content Area */}
        <div className="relative z-10 min-h-0 flex-1 flex flex-col overflow-y-auto p-5 sm:p-7">
          <AnimatePresence mode="wait">
            {/* SLIDE 1: OVERVIEW */}
            {currentSlide.id === 'overview' && (
              <motion.div
                key="slide-overview"
                initial={{ opacity: 0, x: shouldReduceMotion ? 0 : 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: shouldReduceMotion ? 0 : -28 }}
                transition={{ duration: 0.52, ease: SILK_FLOW_EASE }}
                className="grid h-full grid-cols-1 lg:grid-cols-12 gap-6 items-center"
              >
                <div className="lg:col-span-7 space-y-5">
                  <div>
                    <p className="text-xs font-semibold text-[#88294B]">
                      {bp.shortTagline} · ทะเบียนวิสาหกิจ {bp.registrationNo}
                    </p>
                    <h2 className="mt-1.5 text-2xl sm:text-4xl font-bold leading-tight text-[#1B365D] [text-wrap:balance]">
                      {showcaseConfig.headline}
                    </h2>
                    <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-stone-600">
                      {showcaseConfig.subheadline}
                    </p>
                  </div>

                  {/* 4 Hero Count-up KPIs */}
                  <div className="grid grid-cols-2 gap-3.5">
                    <div className="rounded-2xl border border-[#E6DEC8] bg-white/95 p-4 shadow-xs">
                      <p className="text-xs font-medium text-stone-500">
                        สมาชิกเครือข่ายชุมชน
                      </p>
                      <p className="mt-1 text-2xl sm:text-3xl font-bold text-[#1B365D]">
                        <AnimatedMetricCount value={data.members.length} />{' '}
                        <span className="text-sm font-medium text-stone-500">
                          ราย
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-stone-500">
                        ใช้งานอยู่ {periodSummary.activeMembers} ราย
                      </p>
                    </div>

                    <div className="rounded-2xl border border-[#E6DEC8] bg-white/95 p-4 shadow-xs">
                      <p className="text-xs font-medium text-stone-500">
                        สต็อกเส้นไหมคงเหลือ
                      </p>
                      <p className="mt-1 text-2xl sm:text-3xl font-bold text-[#88294B]">
                        <AnimatedMetricCount
                          value={metrics.totalInventoryKg}
                          decimals={1}
                        />{' '}
                        <span className="text-sm font-medium text-stone-500">
                          กก.
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-stone-500">
                        มูลค่าคลัง ฿{formatBaht(metrics.totalInventoryValue)}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-[#E6DEC8] bg-white/95 p-4 shadow-xs">
                      <p className="text-xs font-medium text-stone-500">
                        มูลค่าหมุนเวียนเศรษฐกิจ
                      </p>
                      <p className="mt-1 text-2xl sm:text-3xl font-bold text-[#D49B27]">
                        ฿<AnimatedMetricCount value={metrics.totalEconomicCirculation} />
                      </p>
                      <p className="mt-0.5 text-[11px] text-stone-500">
                        รับเข้า {formatKg(metrics.totalInboundKg)} กก. · จ่ายออก{' '}
                        {formatKg(metrics.totalOutboundKg)} กก.
                      </p>
                    </div>

                    <div className="rounded-2xl border border-[#E6DEC8] bg-white/95 p-4 shadow-xs">
                      <p className="text-xs font-medium text-stone-500">
                        ยอดขายและรายรับสะสม
                      </p>
                      <p className="mt-1 text-2xl sm:text-3xl font-bold text-[#15803D]">
                        ฿<AnimatedMetricCount value={periodSummary.totalIncomeBaht} />
                      </p>
                      <p className="mt-0.5 text-[11px] text-stone-500">
                        ขายเงินสด ฿{formatBaht(periodSummary.totalSalesBaht)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Right: Featured Photo + Optional QR */}
                <div className="lg:col-span-5 flex flex-col gap-3">
                  {currentPhoto && (
                    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl border border-[#E6DEC8] bg-stone-200 shadow-sm">
                      <AnimatePresence mode="wait">
                        <motion.img
                          key={currentPhoto.id}
                          src={resolveShowcaseImageSrc(currentPhoto.imageUrl)}
                          alt={currentPhoto.title}
                          referrerPolicy="no-referrer"
                          initial={{ opacity: 0.4, scale: shouldReduceMotion ? 1 : 1.06 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0.4 }}
                          transition={{ duration: 1.2, ease: SILK_FLOW_EASE }}
                          className="h-full w-full object-cover"
                        />
                      </AnimatePresence>
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-4 text-white">
                        <p className="text-sm font-bold">{currentPhoto.title}</p>
                        {currentPhoto.caption && (
                          <p className="text-xs text-white/85">{currentPhoto.caption}</p>
                        )}
                      </div>
                    </div>
                  )}

                  {showcaseConfig.showQrCode && (
                    <div className="flex items-center gap-4 rounded-2xl border border-[#E6DEC8] bg-white/95 p-3.5 shadow-xs">
                      <div className="rounded-xl border border-stone-200 bg-white p-1.5 shrink-0">
                        <QRCodeSVG value={qrTargetUrl} size={64} level="M" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#1B365D]">
                          สแกนเยี่ยมชมฐานข้อมูลธนาคารไหม
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-stone-600">
                          ตรวจสอบแหล่งที่มาเส้นไหม GI ลวดลายผ้าขิด และข้อมูลติดต่อกลุ่มวิสาหกิจ
                        </p>
                        {bp.phone && (
                          <p className="mt-1 text-[11px] font-semibold text-[#88294B]">
                            ติดต่อสอบถาม: {bp.phone}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* SLIDE 2: SALES, INCOME & EXPENSE (DAILY / MONTHLY / YEARLY) */}
            {currentSlide.id === 'financials' && (
              <motion.div
                key="slide-financials"
                initial={{ opacity: 0, x: shouldReduceMotion ? 0 : 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: shouldReduceMotion ? 0 : -28 }}
                transition={{ duration: 0.52, ease: SILK_FLOW_EASE }}
                className="flex h-full flex-col gap-4"
              >
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#88294B]">
                      สรุปผลการดำเนินงานทางเศรษฐกิจ · มุมมอง{periodSummary.modeLabel}
                    </p>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#1B365D]">
                      ยอดขาย รายรับ และรายจ่ายธนาคารไหม ({periodSummary.modeLabel})
                    </h2>
                  </div>
                  <p className="text-xs text-stone-500">
                    แสดงข้อมูลล่าสุด {periodSummary.points.length} ช่วงเวลา
                  </p>
                </div>

                {/* Financial Summary Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-2xl border border-[#E6DEC8] bg-white/95 p-3.5">
                    <p className="text-xs text-stone-500">ยอดขายเงินสดรวม</p>
                    <SilkValueTransition valueKey={`sale-${periodMode}`}>
                      <p className="mt-1 text-xl sm:text-2xl font-bold text-[#D49B27] tabular-nums">
                        ฿{formatBaht(periodSummary.totalSalesBaht)}
                      </p>
                    </SilkValueTransition>
                  </div>
                  <div className="rounded-2xl border border-[#E6DEC8] bg-white/95 p-3.5">
                    <p className="text-xs text-stone-500">
                      รายรับรวม (ขายสด + ชำระคืน)
                    </p>
                    <SilkValueTransition valueKey={`inc-${periodMode}`}>
                      <p className="mt-1 text-xl sm:text-2xl font-bold text-[#15803D] tabular-nums">
                        ฿{formatBaht(periodSummary.totalIncomeBaht)}
                      </p>
                    </SilkValueTransition>
                  </div>
                  <div className="rounded-2xl border border-[#E6DEC8] bg-white/95 p-3.5">
                    <p className="text-xs text-stone-500">
                      รายจ่ายรับซื้อเส้นไหมสมาชิก
                    </p>
                    <SilkValueTransition valueKey={`exp-${periodMode}`}>
                      <p className="mt-1 text-xl sm:text-2xl font-bold text-[#88294B] tabular-nums">
                        ฿{formatBaht(periodSummary.totalExpenseBaht)}
                      </p>
                    </SilkValueTransition>
                  </div>
                  <div className="rounded-2xl border border-[#E6DEC8] bg-white/95 p-3.5">
                    <p className="text-xs text-stone-500">ปริมาณไหมหมุนเวียนรวม</p>
                    <p className="mt-1 text-xl sm:text-2xl font-bold text-[#1B365D] tabular-nums">
                      {formatKg(
                        periodSummary.totalInboundKg + periodSummary.totalOutboundKg
                      )}{' '}
                      <span className="text-xs font-medium text-stone-500">กก.</span>
                    </p>
                  </div>
                </div>

                {/* Composed Chart */}
                <div className="min-h-[280px] flex-1 rounded-3xl border border-[#E6DEC8] bg-white/95 p-4 shadow-xs">
                  <ResponsiveContainer width="100%" height="100%" minHeight={260}>
                    <ComposedChart
                      data={periodSummary.points}
                      margin={{ top: 12, right: 18, left: 6, bottom: 4 }}
                    >
                      <defs>
                        <linearGradient id="boothIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#15803D" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#15803D" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFE9DA" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 12, fill: '#57534E' }}
                      />
                      <YAxis
                        tick={{ fontSize: 12, fill: '#57534E' }}
                        tickFormatter={(v) =>
                          v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
                        }
                      />
                      <Tooltip
                        formatter={(value, name) => [
                          `฿${formatBaht(Number(value) || 0)}`,
                          String(name || ''),
                        ]}
                        contentStyle={{
                          borderRadius: '14px',
                          borderColor: '#E6DEC8',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Area
                        type="monotone"
                        dataKey="incomeBaht"
                        name="รายรับรวม (บาท)"
                        stroke="#15803D"
                        strokeWidth={2.5}
                        fill="url(#boothIncomeGrad)"
                      />
                      <Bar
                        dataKey="salesBaht"
                        name="ยอดขายเงินสด (บาท)"
                        fill="#D49B27"
                        radius={[6, 6, 0, 0]}
                        barSize={24}
                      />
                      <Bar
                        dataKey="expenseBaht"
                        name="รายจ่ายรับซื้อไหม (บาท)"
                        fill="#88294B"
                        radius={[6, 6, 0, 0]}
                        barSize={24}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </motion.div>
            )}

            {/* SLIDE 3: MEMBER GROWTH & SILK GRADES */}
            {currentSlide.id === 'members_inventory' && (
              <motion.div
                key="slide-members"
                initial={{ opacity: 0, x: shouldReduceMotion ? 0 : 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: shouldReduceMotion ? 0 : -28 }}
                transition={{ duration: 0.52, ease: SILK_FLOW_EASE }}
                className="grid h-full grid-cols-1 lg:grid-cols-12 gap-5"
              >
                {/* Left: Member Growth */}
                <div className="lg:col-span-7 flex flex-col rounded-3xl border border-[#E6DEC8] bg-white/95 p-5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <p className="text-xs font-semibold text-[#88294B]">
                        ฐานสมาชิกเครือข่าย · {periodSummary.modeLabel}
                      </p>
                      <h3 className="text-lg font-bold text-[#1B365D]">
                        การเติบโตจำนวนสมาชิกทั้งหมด ({data.members.length} ราย)
                      </h3>
                    </div>
                  </div>

                  <div className="flex-1 min-h-[235px]">
                    <ResponsiveContainer width="100%" height="100%" minHeight={225}>
                      <AreaChart
                        data={periodSummary.points}
                        margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="memberGrowthGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#1B365D" stopOpacity={0.32} />
                            <stop offset="95%" stopColor="#1B365D" stopOpacity={0.03} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFE9DA" />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: '#57534E' }}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: '#57534E' }}
                        />
                        <Tooltip
                          formatter={(value, name) => [
                            `${Number(value) || 0} ราย`,
                            String(name || ''),
                          ]}
                          contentStyle={{
                            borderRadius: '12px',
                            borderColor: '#E6DEC8',
                            fontSize: '12px',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="cumulativeMembersCount"
                          name="สมาชิกสะสม (ราย)"
                          stroke="#1B365D"
                          strokeWidth={2.5}
                          fill="url(#memberGrowthGrad)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Role breakdown */}
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 border-t border-[#EFE9DA] pt-3">
                    {periodSummary.memberRoleCounts.map((item) => (
                      <div
                        key={item.role}
                        className="rounded-xl bg-[#FAF6EC] px-3 py-2 border border-[#E6DEC8]"
                      >
                        <p className="text-[11px] font-medium text-stone-600 truncate">
                          {item.role}
                        </p>
                        <p
                          className="text-lg font-bold tabular-nums"
                          style={{ color: item.colorHex }}
                        >
                          {item.count} <span className="text-xs font-normal">ราย</span>
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right: Royal Peacock Silk Stock */}
                <div className="lg:col-span-5 flex flex-col rounded-3xl border border-[#E6DEC8] bg-white/95 p-5 shadow-xs">
                  <p className="text-xs font-semibold text-[#D49B27]">
                    คลังวัตถุดิบมาตรฐานชุมชน
                  </p>
                  <h3 className="text-lg font-bold text-[#1B365D] mb-4">
                    สัดส่วนเส้นไหมแยกตามเกรดคุณภาพ
                  </h3>

                  <div className="flex-1 space-y-3.5">
                    {gradeDist.length === 0 ? (
                      <p className="text-sm text-stone-500 py-8 text-center">
                        ยังไม่มีข้อมูลล็อตเส้นไหมคงเหลือในระบบ
                      </p>
                    ) : (
                      gradeDist.map((item) => {
                        const pct = Math.min(
                          100,
                          Math.round((item.weightKg / totalGradeKg) * 100)
                        );
                        return (
                          <div key={item.grade} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-stone-800 truncate">
                                {item.grade}
                              </span>
                              <span className="font-bold text-[#1B365D] tabular-nums shrink-0">
                                {formatKg(item.weightKg)} กก. ({pct}%)
                              </span>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFE9DA]">
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${pct}%` }}
                                transition={{ duration: 0.9, ease: SILK_FLOW_EASE }}
                                className="h-full rounded-full"
                                style={{ backgroundColor: item.colorHex }}
                              />
                            </div>
                            <p className="text-[11px] text-stone-500 tabular-nums">
                              มูลค่าประเมิน ฿{formatBaht(item.valueBaht)}
                            </p>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="mt-4 border-t border-[#EFE9DA] pt-3 flex items-center justify-between text-xs">
                    <span className="text-stone-600">ปริมาณรวมทั้งคลัง</span>
                    <span className="font-bold text-[#88294B] tabular-nums">
                      {formatKg(metrics.totalInventoryKg)} กก. · ฿
                      {formatBaht(metrics.totalInventoryValue)}
                    </span>
                  </div>
                </div>
              </motion.div>
            )}

            {/* SLIDE 4: PHOTO GALLERY */}
            {currentSlide.id === 'gallery' && (
              <motion.div
                key="slide-gallery"
                initial={{ opacity: 0, x: shouldReduceMotion ? 0 : 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: shouldReduceMotion ? 0 : -28 }}
                transition={{ duration: 0.52, ease: SILK_FLOW_EASE }}
                className="flex min-h-0 flex-1 flex-col gap-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#88294B]">
                      แกลเลอรีภูมิปัญญาและกิจกรรมกลุ่มทอผ้า
                    </p>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#1B365D]">
                      วิถีการผลิตเส้นไหมและผ้าขิดหนองบัวลำภู
                    </h2>
                  </div>
                  <span className="text-xs font-semibold text-stone-500 tabular-nums">
                    ภาพที่ {(galleryIndex % Math.max(1, photos.length)) + 1} /{' '}
                    {photos.length} · แสดงครบทุกภาพก่อนเปลี่ยนสไลด์
                  </span>
                </div>

                {currentPhoto ? (
                  <div className="relative min-h-[320px] flex-1 overflow-hidden rounded-3xl border border-[#E6DEC8] bg-stone-900 shadow-sm">
                    <AnimatePresence mode="wait">
                      <motion.img
                        key={currentPhoto.id}
                        src={resolveShowcaseImageSrc(currentPhoto.imageUrl)}
                        alt={currentPhoto.title}
                        referrerPolicy="no-referrer"
                        initial={{
                          opacity: 0.25,
                          scale: shouldReduceMotion ? 1 : 1.05,
                        }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0.25 }}
                        transition={{ duration: 1.3, ease: SILK_FLOW_EASE }}
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    </AnimatePresence>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-5 sm:p-7 text-white">
                      <h3 className="text-lg sm:text-2xl font-bold">
                        {currentPhoto.title}
                      </h3>
                      {currentPhoto.caption && (
                        <p className="mt-1 text-xs sm:text-sm text-white/90">
                          {currentPhoto.caption}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-1 items-center justify-center rounded-3xl border border-dashed border-[#E6DEC8] bg-white p-8 text-stone-500">
                    <ImageIcon className="mr-2 h-5 w-5" /> ยังไม่มีภาพถ่ายในแกลเลอรี
                  </div>
                )}

                {/* Thumbnail Strip */}
                {photos.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {photos.map((p, idx) => {
                      const active = idx === galleryIndex % photos.length;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setGalleryIndex(idx)}
                          className={`group relative h-14 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                            active
                              ? 'border-[#1B365D] ring-2 ring-[#D49B27]/50'
                              : 'border-transparent opacity-70 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={resolveShowcaseImageSrc(p.imageUrl)}
                            alt={p.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}

            {/* SLIDE 5: VIDEO SHOWCASE */}
            {currentSlide.id === 'video' && (
              <motion.div
                key="slide-video"
                initial={{ opacity: 0, x: shouldReduceMotion ? 0 : 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: shouldReduceMotion ? 0 : -28 }}
                transition={{ duration: 0.52, ease: SILK_FLOW_EASE }}
                className="flex min-h-0 flex-1 flex-col gap-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#88294B]">
                      สื่อวีดิทัศน์ประกอบนิทรรศการ
                    </p>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#1B365D]">
                      {showcaseConfig.video?.title || 'วิดีทัศน์แนะนำธนาคารไหมชุมชน'}
                    </h2>
                    {showcaseConfig.video?.caption && (
                      <p className="text-xs text-stone-600">
                        {showcaseConfig.video.caption}
                      </p>
                    )}
                  </div>

                  {parsedVideo.kind === 'video' && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextMuted = !videoAudioMuted;
                        setVideoAudioMuted(nextMuted);
                        if (!nextMuted && isMusicPlaying) {
                          ambientSilkAudio.stop();
                          setIsMusicPlaying(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DEC8] bg-white px-3 py-1.5 text-xs font-semibold text-stone-700"
                    >
                      {videoAudioMuted ? (
                        <>
                          <VolumeX className="h-4 w-4 text-stone-500" />
                          เปิดเสียงวิดีโอ
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-4 w-4 text-[#1B365D]" />
                          กำลังเปิดเสียงวิดีโอ
                        </>
                      )}
                    </button>
                  )}
                </div>

                {parsedVideo.kind === 'iframe' && (
                  <div className="relative min-h-[320px] flex-1 w-full overflow-hidden rounded-3xl border border-[#E6DEC8] bg-black shadow-sm">
                    <iframe
                      ref={ytIframeRef}
                      src={parsedVideo.embedUrl}
                      title={showcaseConfig.video?.title || 'วิดีทัศน์แนะนำชุมชน'}
                      allow="autoplay; encrypted-media; picture-in-picture"
                      allowFullScreen
                      onLoad={() => {
                        if (parsedVideo.providerLabel === 'YouTube') {
                          try {
                            ytIframeRef.current?.contentWindow?.postMessage(
                              JSON.stringify({ event: 'listening' }),
                              '*'
                            );
                          } catch {
                            // ignore
                          }
                        }
                      }}
                      className="absolute inset-0 h-full w-full border-0"
                    />
                  </div>
                )}

                {parsedVideo.kind === 'video' && (
                  <div className="relative min-h-[320px] flex-1 w-full overflow-hidden rounded-3xl border border-[#E6DEC8] bg-black shadow-sm">
                    <video
                      src={parsedVideo.videoUrl}
                      autoPlay
                      loop={!isAutoPlaying}
                      muted={videoAudioMuted}
                      controls
                      playsInline
                      onTimeUpdate={(e) => {
                        const el = e.currentTarget;
                        if (el.duration > 0) {
                          setVideoProgressPct(
                            Math.min(100, Math.round((el.currentTime / el.duration) * 100))
                          );
                        }
                      }}
                      onEnded={() => {
                        setVideoProgressPct(100);
                        if (isAutoPlaying) {
                          advanceToNextSlide();
                        }
                      }}
                      className="absolute inset-0 h-full w-full object-contain"
                    />
                  </div>
                )}

                {parsedVideo.kind === 'none' && (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-3xl border border-dashed border-[#D49B27]/60 bg-white/90 p-8 text-center">
                    <Film className="h-10 w-10 text-[#88294B]" />
                    <h3 className="mt-3 text-base font-bold text-[#1B365D]">
                      ยังไม่ได้เพิ่มวิดีโอสำหรับแสดงบนบูธ
                    </h3>
                    <p className="mt-1 max-w-md text-xs text-stone-600">
                      กรรมการกลุ่มสามารถเพิ่มลิงก์ YouTube, Google Drive หรือเลือกไฟล์วิดีโอ .mp4 จากเครื่องได้ทันที
                      (ระหว่างการเล่นอัตโนมัติ ระบบจะข้ามสไลด์นี้จนกว่าจะตั้งค่าวิดีโอ)
                    </p>
                    {userRole === 'COMMITTEE' && (
                      <button
                        type="button"
                        onClick={() => setIsSettingsOpen(true)}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#152B4A]"
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                        เพิ่มวิดีโอแนะนำชุมชน
                      </button>
                    )}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Bottom Exhibition Controls Rail */}
        <footer className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6DEC8]/80 bg-white/90 px-4 py-3 backdrop-blur-sm shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {availableSlides.map((slide, idx) => {
              const active = idx === activeSlideIndex % availableSlides.length;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveSlideIndex(idx)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#1B365D] text-white'
                      : 'bg-[#FAF6EC] text-stone-600 hover:text-[#1B365D]'
                  }`}
                >
                  {slide.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrevSlide}
              aria-label="สไลด์ก่อนหน้า"
              className="rounded-xl border border-stone-200 bg-white p-1.5 text-stone-700 hover:bg-stone-50"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsAutoPlaying((p) => !p)}
              aria-label={isAutoPlaying ? 'หยุดชั่วคราว' : 'เล่นต่อ'}
              className="rounded-xl border border-stone-200 bg-white p-1.5 text-stone-700 hover:bg-stone-50"
            >
              {isAutoPlaying ? (
                <Pause className="h-4 w-4 text-emerald-700" />
              ) : (
                <Play className="h-4 w-4 text-[#1B365D]" />
              )}
            </button>
            <button
              type="button"
              onClick={handleNextSlide}
              aria-label="สไลด์ถัดไป"
              className="rounded-xl border border-stone-200 bg-white p-1.5 text-stone-700 hover:bg-stone-50"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {isTheaterFullscreen && (
              <>
                <button
                  type="button"
                  onClick={handleToggleMusic}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E6DEC8] bg-[#FAF6EC] px-2.5 py-1.5 text-xs font-semibold text-[#88294B]"
                >
                  {isMusicPlaying ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  {isMusicPlaying ? 'เสียงเพลง' : 'ปิดเสียง'}
                </button>
                <button
                  type="button"
                  onClick={handleExitTheater}
                  className="inline-flex items-center gap-1 rounded-xl bg-stone-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-900"
                >
                  <Minimize2 className="h-3.5 w-3.5" />
                  ออกจากเต็มจอ
                </button>
              </>
            )}
          </div>
        </footer>
      </div>
  );

  return (
    <div className="space-y-4">
      {/* Presenter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6DEC8] bg-white px-4 py-3 shadow-sm">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#1B365D]">
            หน้าจอนำเสนอออกบูธนิทรรศการ (Kiosk Mode)
          </h2>
          <p className="text-xs text-stone-500">
            แสดงผลสถิติจริง รายวัน · รายเดือน · รายปี พร้อมแกลเลอรีภาพ วิดีโอ และดนตรีบรรเลงเบาๆ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Play / Pause Toggle */}
          <button
            type="button"
            onClick={() => setIsAutoPlaying((p) => !p)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              isAutoPlaying
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-stone-200 bg-stone-50 text-stone-700'
            }`}
          >
            {isAutoPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                เล่นสไลด์อัตโนมัติ
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                หยุดชั่วคราว
              </>
            )}
          </button>

          {/* Ambient Music Control */}
          <div className="flex items-center gap-2 rounded-xl border border-[#E6DEC8] bg-[#FAF6EC] px-3 py-1.5">
            <button
              type="button"
              onClick={handleToggleMusic}
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                isMusicPlaying ? 'text-[#88294B]' : 'text-stone-600'
              }`}
            >
              {isMusicPlaying ? (
                <Volume2 className="h-4 w-4 text-[#88294B]" />
              ) : (
                <Music className="h-4 w-4 text-stone-500" />
              )}
              {isMusicPlaying ? 'ดนตรี: เปิดอยู่' : 'เปิดดนตรีเบาๆ'}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={musicVolume}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              aria-label="ปรับเสียงดนตรีประกอบ"
              className="w-16 accent-[#88294B]"
            />
          </div>

          {userRole === 'COMMITTEE' && (
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DEC8] bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <Settings2 className="h-3.5 w-3.5 text-[#1B365D]" />
              ตั้งค่ารูป/วิดีโอ/เพลง
            </button>
          )}

          <button
            type="button"
            onClick={handleEnterTheater}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#152B4A]"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            เริ่มนำเสนอเต็มจอ + เปิดเพลง
          </button>
        </div>
      </div>

      {/* Main Animated Exhibition Stage (Portal to document.body in Fullscreen) */}
      {isTheaterFullscreen && typeof document !== 'undefined'
        ? createPortal(stageContent, document.body)
        : stageContent}

      {/* Media & Audio Settings Modal (Committee Only) */}
      <BoothMediaSettingsModal
        isOpen={isSettingsOpen}
        config={showcaseConfig}
        localVideoName={localVideoName}
        localAudioName={localAudioName}
        onClose={() => setIsSettingsOpen(false)}
        onSaveConfig={onUpdateShowcaseConfig}
        onSelectLocalVideo={handleSelectLocalVideo}
        onSelectLocalAudio={handleSelectLocalAudio}
      />
    </div>
  );
};

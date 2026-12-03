import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

/** Smooth, supple deceleration curve modeled on woven silk gliding across a loom */
export const SILK_FLOW_EASE = [0.22, 1, 0.36, 1] as const;
export const SILK_DRIFT_EASE = [0.45, 0, 0.55, 1] as const;

interface SilkFlowRibbonProps {
  /** 'hero' = ambient flowing background weave; 'divider' = slim horizontal silk thread accent; 'card' = subtle corner/top shimmer */
  variant?: 'hero' | 'divider' | 'card';
  /** Changing this key triggers a smooth reactive silk sheen sweep across the container */
  pulseKey?: string | number;
  className?: string;
}

/**
 * Reusable Framer Motion "ผ้าไหมไหล" (Silk Flow) visual motif:
 * - Continuous ambient drifting threads in Nong Bua Lamphu colors (Indigo, Lotus Pink, Silk Gold, Mudmee Crimson)
 * - Reactive silk-gold + lotus-pink sheen sweep whenever data updates (`pulseKey` changes)
 * - Compositor-only animations (`transform` & `opacity`), honoring `prefers-reduced-motion`
 */
export const SilkFlowRibbon: React.FC<SilkFlowRibbonProps> = ({
  variant = 'hero',
  pulseKey,
  className = '',
}) => {
  const shouldReduceMotion = useReducedMotion();

  if (variant === 'divider') {
    return (
      <div
        aria-hidden="true"
        className={`relative h-[3px] w-full overflow-hidden rounded-full bg-[#EFE9DA]/80 ${className}`}
      >
        {/* Continuous ambient flowing silk thread */}
        <motion.div
          className="absolute inset-y-0 left-0 flex w-[200%]"
          animate={shouldReduceMotion ? undefined : { x: ['0%', '-50%'] }}
          transition={
            shouldReduceMotion
              ? undefined
              : {
                  duration: 14,
                  repeat: Infinity,
                  ease: 'linear',
                }
          }
          style={{
            backgroundImage:
              'linear-gradient(90deg, rgba(27,54,93,0.18) 0%, rgba(232,126,161,0.52) 22%, rgba(212,155,39,0.58) 42%, rgba(136,41,75,0.4) 50%, rgba(27,54,93,0.18) 55%, rgba(232,126,161,0.52) 72%, rgba(212,155,39,0.58) 92%, rgba(27,54,93,0.18) 100%)',
          }}
        />

        {/* Reactive sheen pulse when underlying data updates */}
        {!shouldReduceMotion && pulseKey !== undefined && (
          <AnimatePresence mode="wait">
            <motion.div
              key={String(pulseKey)}
              initial={{ x: '-100%', opacity: 0 }}
              animate={{ x: '160%', opacity: [0, 0.95, 0] }}
              transition={{ duration: 1.25, ease: SILK_FLOW_EASE }}
              className="absolute inset-y-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-[#F4D58D] to-transparent"
            />
          </AnimatePresence>
        )}
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] ${className}`}
      >
        {/* Subtle flowing silk threads along upper edge */}
        <svg
          viewBox="0 0 600 90"
          preserveAspectRatio="none"
          className="absolute inset-x-0 top-0 h-16 w-full opacity-55"
        >
          <motion.g
            animate={shouldReduceMotion ? undefined : { x: [0, -300] }}
            transition={
              shouldReduceMotion
                ? undefined
                : { duration: 22, repeat: Infinity, ease: 'linear' }
            }
          >
            <path
              d="M0 24 Q 75 8, 150 24 T 300 24 T 450 24 T 600 24 T 750 24 T 900 24"
              fill="none"
              stroke="#E87EA1"
              strokeWidth="1.25"
              strokeOpacity="0.24"
            />
            <path
              d="M0 32 Q 75 46, 150 32 T 300 32 T 450 32 T 600 32 T 750 32 T 900 32"
              fill="none"
              stroke="#D49B27"
              strokeWidth="1.1"
              strokeOpacity="0.22"
            />
          </motion.g>
        </svg>

        {/* Reactive silk-gold sheen sweep on data change */}
        {!shouldReduceMotion && pulseKey !== undefined && (
          <AnimatePresence>
            <motion.div
              key={String(pulseKey)}
              initial={{ x: '-120%', opacity: 0 }}
              animate={{ x: '130%', opacity: [0, 0.45, 0] }}
              transition={{ duration: 1.35, ease: SILK_FLOW_EASE }}
              className="absolute inset-y-0 w-2/3 -skew-x-12 bg-gradient-to-r from-transparent via-[#F4D58D]/35 to-transparent"
            />
          </AnimatePresence>
        )}
      </div>
    );
  }

  // 'hero' ambient woven silk wave background
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      {/* Flowing multi-strand silk threads (period = 300, repeated seamlessly across 900px) */}
      <svg
        viewBox="0 0 600 260"
        preserveAspectRatio="none"
        className="h-full w-full"
      >
        <defs>
          <linearGradient id="silkFlowGold" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#D49B27" stopOpacity="0.06" />
            <stop offset="35%" stopColor="#D49B27" stopOpacity="0.26" />
            <stop offset="65%" stopColor="#F4D58D" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#D49B27" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id="silkFlowLotus" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#E87EA1" stopOpacity="0.05" />
            <stop offset="50%" stopColor="#E87EA1" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#88294B" stopOpacity="0.08" />
          </linearGradient>
          <linearGradient id="silkFlowIndigo" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#1B365D" stopOpacity="0.04" />
            <stop offset="50%" stopColor="#1B365D" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#1B365D" stopOpacity="0.04" />
          </linearGradient>
        </defs>

        {/* Primary slow silk wave band */}
        <motion.g
          animate={
            shouldReduceMotion
              ? undefined
              : {
                  x: [0, -300],
                  y: [0, -5, 0],
                }
          }
          transition={
            shouldReduceMotion
              ? undefined
              : {
                  x: { duration: 24, repeat: Infinity, ease: 'linear' },
                  y: {
                    duration: 9,
                    repeat: Infinity,
                    ease: SILK_DRIFT_EASE,
                  },
                }
          }
        >
          <path
            d="M0 190 Q 75 150, 150 190 T 300 190 T 450 190 T 600 190 T 750 190 T 900 190"
            fill="none"
            stroke="url(#silkFlowLotus)"
            strokeWidth="2.2"
          />
          <path
            d="M0 202 Q 75 162, 150 202 T 300 202 T 450 202 T 600 202 T 750 202 T 900 202"
            fill="none"
            stroke="url(#silkFlowGold)"
            strokeWidth="1.8"
          />
          <path
            d="M0 214 Q 75 176, 150 214 T 300 214 T 450 214 T 600 214 T 750 214 T 900 214"
            fill="none"
            stroke="url(#silkFlowIndigo)"
            strokeWidth="1.6"
          />
        </motion.g>

        {/* Counter-drifting fine upper silk filament */}
        <motion.g
          animate={
            shouldReduceMotion
              ? undefined
              : {
                  x: [-300, 0],
                  y: [0, 4, 0],
                }
          }
          transition={
            shouldReduceMotion
              ? undefined
              : {
                  x: { duration: 30, repeat: Infinity, ease: 'linear' },
                  y: {
                    duration: 11,
                    repeat: Infinity,
                    ease: SILK_DRIFT_EASE,
                  },
                }
          }
        >
          <path
            d="M0 44 Q 75 74, 150 44 T 300 44 T 450 44 T 600 44 T 750 44 T 900 44"
            fill="none"
            stroke="url(#silkFlowGold)"
            strokeWidth="1.4"
          />
          <path
            d="M0 54 Q 75 84, 150 54 T 300 54 T 450 54 T 600 54 T 750 54 T 900 54"
            fill="none"
            stroke="url(#silkFlowLotus)"
            strokeWidth="1.1"
          />
        </motion.g>
      </svg>

      {/* Reactive silk shimmer sweep when data updates */}
      {!shouldReduceMotion && pulseKey !== undefined && (
        <AnimatePresence>
          <motion.div
            key={String(pulseKey)}
            initial={{ x: '-115%', opacity: 0 }}
            animate={{ x: '135%', opacity: [0, 0.55, 0] }}
            transition={{ duration: 1.5, ease: SILK_FLOW_EASE }}
            className="absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-[#F4D58D]/28 to-transparent"
          />
        </AnimatePresence>
      )}
    </div>
  );
};

interface SilkValueTransitionProps {
  /** Changing value key triggers a smooth vertical silk-glide crossfade */
  valueKey: string | number;
  children: React.ReactNode;
  className?: string;
}

/** Smoothly cross-glides KPI numbers & summary labels when data updates */
export const SilkValueTransition: React.FC<SilkValueTransitionProps> = ({
  valueKey,
  children,
  className = '',
}) => {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <span className={className}>{children}</span>;
  }

  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={String(valueKey)}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -5 }}
        transition={{ duration: 0.42, ease: SILK_FLOW_EASE }}
        className={`inline-block ${className}`}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  );
};

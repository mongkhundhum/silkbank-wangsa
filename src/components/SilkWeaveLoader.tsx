import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { WifiOff } from 'lucide-react';

interface SilkWeaveLoaderProps {
  isError?: boolean;
}

const WARP_POSITIONS = [22, 46, 70, 94, 118, 142, 166, 190, 214];
const KHIT_DIAMONDS = [34, 82, 130, 178, 226];

export const SilkWeaveLoader: React.FC<SilkWeaveLoaderProps> = ({
  isError = false,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const shouldAnimate = !isError && !prefersReducedMotion;

  return (
    <div
      className="relative mx-auto w-full max-w-[260px] overflow-hidden rounded-2xl border border-[#E6DEC8] bg-[#FCF9F2] px-3 py-3 shadow-2xs"
      aria-hidden="true"
    >
      {/* Subtle top woven khit hairline */}
      <div className="silk-khit-trim absolute inset-x-0 top-0 opacity-85" />

      {isError ? (
        <div className="flex h-[84px] flex-col items-center justify-center gap-2 pt-1">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700">
            <WifiOff className="h-5 w-5" />
          </div>
        </div>
      ) : (
        <div className="relative h-[88px] w-full pt-1">
          <svg
            viewBox="0 0 260 88"
            className="h-full w-full overflow-hidden"
            fill="none"
          >
            <defs>
              <linearGradient id="silkIndigoGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#1B365D" stopOpacity="0.15" />
                <stop offset="50%" stopColor="#1B365D" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#1B365D" stopOpacity="0.15" />
              </linearGradient>
              <linearGradient id="silkCrimsonGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#88294B" stopOpacity="0.12" />
                <stop offset="50%" stopColor="#88294B" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#88294B" stopOpacity="0.12" />
              </linearGradient>
              <linearGradient id="silkGoldGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#D49B27" stopOpacity="0.2" />
                <stop offset="50%" stopColor="#D49B27" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#F4D58D" stopOpacity="0.95" />
              </linearGradient>
              <clipPath id="loomStageClip">
                <rect x="6" y="4" width="248" height="80" rx="8" />
              </clipPath>
            </defs>

            <g clipPath="url(#loomStageClip)">
              {/* Vertical Warp Threads (เส้นยืน) */}
              {WARP_POSITIONS.map((x, idx) => (
                <motion.line
                  key={x}
                  x1={x}
                  y1={6}
                  x2={x}
                  y2={82}
                  stroke={idx % 2 === 0 ? '#1B365D' : '#B87A14'}
                  strokeWidth="1"
                  strokeDasharray="2 3"
                  initial={{ opacity: 0.18 }}
                  animate={
                    shouldAnimate
                      ? { opacity: [0.14, 0.36, 0.14] }
                      : { opacity: 0.22 }
                  }
                  transition={{
                    duration: 2.2,
                    repeat: Infinity,
                    delay: idx * 0.14,
                    ease: 'easeInOut',
                  }}
                />
              ))}

              {/* Flowing Silk Cloth Ribbon 1 (Royal Silk Indigo Wave) */}
              <motion.g
                initial={{ x: 0 }}
                animate={shouldAnimate ? { x: [-120, 0] } : { x: 0 }}
                transition={{
                  duration: 3.4,
                  repeat: Infinity,
                  ease: 'linear',
                }}
              >
                <path
                  d="M-120 34 Q-90 20 -60 34 T0 34 T60 34 T120 34 T180 34 T240 34 T300 34 T360 34"
                  stroke="url(#silkIndigoGrad)"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
                <path
                  d="M-120 38 Q-90 24 -60 38 T0 38 T60 38 T120 38 T180 38 T240 38 T300 38 T360 38"
                  stroke="#1B365D"
                  strokeOpacity="0.22"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </motion.g>

              {/* Flowing Silk Cloth Ribbon 2 (Mudmee Crimson Wave) */}
              <motion.g
                initial={{ x: -60 }}
                animate={shouldAnimate ? { x: [-180, -60] } : { x: -60 }}
                transition={{
                  duration: 4.2,
                  repeat: Infinity,
                  ease: 'linear',
                }}
              >
                <path
                  d="M-120 46 Q-90 60 -60 46 T0 46 T60 46 T120 46 T180 46 T240 46 T300 46 T360 46 T420 46"
                  stroke="url(#silkCrimsonGrad)"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              </motion.g>

              {/* Flowing Golden Silk Thread (เส้นไหมทอง) */}
              <motion.g
                initial={{ x: -120 }}
                animate={shouldAnimate ? { x: [0, -120] } : { x: -40 }}
                transition={{
                  duration: 2.8,
                  repeat: Infinity,
                  ease: 'linear',
                }}
              >
                <path
                  d="M-120 40 Q-90 54 -60 40 T0 40 T60 40 T120 40 T180 40 T240 40 T300 40 T360 40"
                  stroke="url(#silkGoldGrad)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </motion.g>

              {/* Subtle Khit Woven Diamonds Shimmering Across Weft */}
              {KHIT_DIAMONDS.map((cx, idx) => (
                <motion.polygon
                  key={cx}
                  points={`${cx},61 ${cx + 5},66 ${cx},71 ${cx - 5},66`}
                  fill={idx % 2 === 0 ? '#D49B27' : '#88294B'}
                  initial={{ opacity: 0.2, scale: 0.9 }}
                  animate={
                    shouldAnimate
                      ? {
                          opacity: [0.18, 0.85, 0.18],
                          scale: [0.88, 1.08, 0.88],
                        }
                      : { opacity: 0.55, scale: 1 }
                  }
                  style={{ transformOrigin: `${cx}px 66px` }}
                  transition={{
                    duration: 2.4,
                    repeat: Infinity,
                    delay: idx * 0.28,
                    ease: 'easeInOut',
                  }}
                />
              ))}

              {/* Gliding Silk Shuttle (กระสวยทอผ้าไหม) */}
              <motion.g
                initial={{ x: 24 }}
                animate={
                  shouldAnimate
                    ? { x: [24, 212, 24] }
                    : { x: 118 }
                }
                transition={{
                  duration: 2.8,
                  repeat: Infinity,
                  ease: [0.45, 0.05, 0.55, 0.95],
                }}
              >
                <path
                  d="M0 19 Q12 13 24 19 Q12 25 0 19 Z"
                  fill="#1B365D"
                  stroke="#D49B27"
                  strokeWidth="1.4"
                />
                <rect x="8" y="17.5" width="8" height="3" rx="1.5" fill="#F4D58D" />
              </motion.g>
            </g>
          </svg>
        </div>
      )}
    </div>
  );
};

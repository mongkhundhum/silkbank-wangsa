import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { WifiOff } from 'lucide-react';

interface SilkWeaveLoaderProps {
  isError?: boolean;
}

const WARP_POSITIONS = [22, 46, 70, 94, 118, 142, 166, 190, 214, 238];
const LOTUS_MOTIF_POSITIONS = [38, 84, 130, 176, 222];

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
      {/* Top Nong Bua Lamphu Bua Lum Phu woven trim */}
      <div className="silk-khit-trim absolute inset-x-0 top-0 opacity-90" />

      {isError ? (
        <div className="flex h-[88px] flex-col items-center justify-center gap-2 pt-1.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700">
            <WifiOff className="h-5 w-5" />
          </div>
        </div>
      ) : (
        <div className="relative h-[92px] w-full pt-1.5">
          <svg
            viewBox="0 0 260 92"
            className="h-full w-full overflow-hidden"
            fill="none"
          >
            <defs>
              <linearGradient id="silkIndigoGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#1B365D" stopOpacity="0.16" />
                <stop offset="50%" stopColor="#1B365D" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#1B365D" stopOpacity="0.16" />
              </linearGradient>
              <linearGradient id="silkLotusPinkGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#E87EA1" stopOpacity="0.18" />
                <stop offset="50%" stopColor="#E87EA1" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#88294B" stopOpacity="0.25" />
              </linearGradient>
              <linearGradient id="silkGoldGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#D49B27" stopOpacity="0.2" />
                <stop offset="50%" stopColor="#D49B27" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#F4D58D" stopOpacity="0.95" />
              </linearGradient>
              <clipPath id="loomStageClip">
                <rect x="6" y="4" width="248" height="84" rx="8" />
              </clipPath>
            </defs>

            <g clipPath="url(#loomStageClip)">
              {/* Vertical Warp Threads (เส้นยืน: คราม / ชมพูกลีบบัว) */}
              {WARP_POSITIONS.map((x, idx) => (
                <motion.line
                  key={x}
                  x1={x}
                  y1={6}
                  x2={x}
                  y2={86}
                  stroke={idx % 2 === 0 ? '#1B365D' : '#D86A8C'}
                  strokeWidth="1"
                  strokeDasharray="2 3"
                  initial={{ opacity: 0.16 }}
                  animate={
                    shouldAnimate
                      ? { opacity: [0.14, 0.36, 0.14] }
                      : { opacity: 0.22 }
                  }
                  transition={{
                    duration: 2.2,
                    repeat: Infinity,
                    delay: idx * 0.13,
                    ease: 'easeInOut',
                  }}
                />
              ))}

              {/* Flowing Silk Cloth Wave 1 (คราม) */}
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
                  d="M-120 34 Q-90 21 -60 34 T0 34 T60 34 T120 34 T180 34 T240 34 T300 34 T360 34"
                  stroke="url(#silkIndigoGrad)"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </motion.g>

              {/* Flowing Silk Cloth Wave 2 (ชมพูกลีบบัว หนองบัวลำภู) */}
              <motion.g
                initial={{ x: -60 }}
                animate={shouldAnimate ? { x: [-180, -60] } : { x: -60 }}
                transition={{
                  duration: 3.8,
                  repeat: Infinity,
                  ease: 'linear',
                }}
              >
                <path
                  d="M-120 44 Q-90 57 -60 44 T0 44 T60 44 T120 44 T180 44 T240 44 T300 44 T360 44 T420 44"
                  stroke="url(#silkLotusPinkGrad)"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              </motion.g>

              {/* Flowing Golden Khit Thread (เส้นไหมทอง) */}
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
                  d="M-120 39 Q-90 51 -60 39 T0 39 T60 39 T120 39 T180 39 T240 39 T300 39 T360 39"
                  stroke="url(#silkGoldGrad)"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </motion.g>

              {/* Alternating Khit Bua Lum Phu: Blooming Lotus (ดอกบัวบาน) & Lotus Bud / Pine (บัวตูม) */}
              {LOTUS_MOTIF_POSITIONS.map((cx, idx) => {
                const isBloomingLotus = idx % 2 === 0;
                return (
                  <motion.g
                    key={cx}
                    initial={{ opacity: 0.25, scale: 0.9 }}
                    animate={
                      shouldAnimate
                        ? {
                            opacity: [0.22, 0.95, 0.22],
                            scale: [0.9, 1.08, 0.9],
                          }
                        : { opacity: 0.65, scale: 1 }
                    }
                    style={{ transformOrigin: `${cx}px 70px` }}
                    transition={{
                      duration: 2.5,
                      repeat: Infinity,
                      delay: idx * 0.28,
                      ease: 'easeInOut',
                    }}
                  >
                    {isBloomingLotus ? (
                      <>
                        {/* Blooming Lotus Khit (ดอกบัวหลวงบาน) */}
                        <polygon
                          points={`${cx},61 ${cx + 3.5},69 ${cx},76 ${cx - 3.5},69`}
                          fill="#E87EA1"
                        />
                        <polygon
                          points={`${cx - 7},65 ${cx - 2.5},69 ${cx - 5},74`}
                          fill="#88294B"
                        />
                        <polygon
                          points={`${cx + 7},65 ${cx + 2.5},69 ${cx + 5},74`}
                          fill="#88294B"
                        />
                        <circle cx={cx} cy={69} r="1.4" fill="#F4D58D" />
                      </>
                    ) : (
                      <>
                        {/* Lotus Bud & Pine Diamond (ดอกบัวตูม-ลายสน) */}
                        <polygon
                          points={`${cx},62 ${cx + 5},69 ${cx},76 ${cx - 5},69`}
                          fill="#D49B27"
                        />
                        <polygon
                          points={`${cx},65 ${cx + 2.4},69 ${cx},73 ${cx - 2.4},69`}
                          fill="#1B365D"
                        />
                      </>
                    )}
                  </motion.g>
                );
              })}

              {/* Gliding Silk Shuttle (กระสวยทอผ้าขิด) */}
              <motion.g
                initial={{ x: 24 }}
                animate={shouldAnimate ? { x: [24, 212, 24] } : { x: 118 }}
                transition={{
                  duration: 2.8,
                  repeat: Infinity,
                  ease: [0.45, 0.05, 0.55, 0.95],
                }}
              >
                <path
                  d="M0 17 Q12 11 24 17 Q12 23 0 17 Z"
                  fill="#1B365D"
                  stroke="#D49B27"
                  strokeWidth="1.4"
                />
                <rect x="8" y="15.5" width="8" height="3" rx="1.5" fill="#E87EA1" />
              </motion.g>
            </g>
          </svg>
        </div>
      )}
    </div>
  );
};

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { SILK_DRIFT_EASE } from './SilkFlowRibbon';

interface SilkLoomCartoonAnimationProps {
  className?: string;
}

/**
 * Animated cartoon scene of a traditional Thai weaver hand-weaving
 * Nong Bua Lam Phu Khit silk on a wooden loom (กี่ทอผ้าพื้นบ้าน).
 * Synchronized compositor-only animations respecting prefers-reduced-motion.
 */
export const SilkLoomCartoonAnimation: React.FC<
  SilkLoomCartoonAnimationProps
> = ({ className = '' }) => {
  const shouldReduceMotion = useReducedMotion();
  const cycleSec = 4.8;

  return (
    <div
      className={`relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#F4D58D]/40 bg-gradient-to-b from-[#162C4E] via-[#1B365D] to-[#132542] shadow-lg ${className}`}
    >
      {/* Warm ambient glow behind the weaver & loom */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_55%_45%,rgba(244,213,141,0.18),transparent_62%)]"
      />

      <svg
        viewBox="0 0 420 262"
        className="h-full w-full"
        role="img"
        aria-label="แอนิเมชันการ์ตูนช่างทอผ้าไหมบนกี่ทอผ้าพื้นบ้าน"
      >
        <defs>
          {/* Wood Gradients */}
          <linearGradient id="loomWoodLight" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#B87A3E" />
            <stop offset="100%" stopColor="#855225" />
          </linearGradient>
          <linearGradient id="loomWoodDark" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8C5828" />
            <stop offset="100%" stopColor="#5C3614" />
          </linearGradient>

          {/* Khit Silk Pattern */}
          <pattern
            id="khitClothPattern"
            width="24"
            height="16"
            patternUnits="userSpaceOnUse"
          >
            <rect width="24" height="16" fill="#88294B" />
            <polygon points="12,1 18,8 12,15 6,8" fill="#E87EA1" />
            <polygon points="12,3.5 15.5,8 12,12.5 8.5,8" fill="#F4D58D" />
            <polygon points="0,8 4,3 8,8 4,13" fill="#1B365D" />
            <polygon points="24,8 20,3 16,8 20,13" fill="#1B365D" />
            <line
              x1="0"
              y1="1"
              x2="24"
              y2="1"
              stroke="#F4D58D"
              strokeWidth="0.9"
              strokeOpacity="0.8"
            />
            <line
              x1="0"
              y1="15"
              x2="24"
              y2="15"
              stroke="#F4D58D"
              strokeWidth="0.9"
              strokeOpacity="0.8"
            />
          </pattern>

          {/* Gold Silk Sheen */}
          <linearGradient id="silkClothSheen" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="50%" stopColor="#F4D58D" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Subtle Wooden Floor Line & Shadow */}
        <ellipse
          cx="215"
          cy="232"
          rx="155"
          ry="10"
          fill="#0B1629"
          opacity="0.55"
        />

        {/* === 1. BACK LOOM POSTS & WARP BEAM === */}
        {/* Back upright posts */}
        <rect x="64" y="42" width="12" height="186" rx="3" fill="url(#loomWoodDark)" />
        <rect x="296" y="42" width="12" height="186" rx="3" fill="url(#loomWoodDark)" />
        {/* Upper top crossbeams (คานกี่บน) */}
        <rect x="56" y="36" width="260" height="12" rx="4" fill="url(#loomWoodLight)" />
        <rect x="64" y="54" width="244" height="6" rx="2" fill="url(#loomWoodDark)" />
        {/* Side lower stretcher bars */}
        <rect x="68" y="188" width="236" height="8" rx="3" fill="url(#loomWoodDark)" />
        {/* Back warp roller (แกนม้วนด้ายยืน) */}
        <rect x="74" y="96" width="110" height="14" rx="7" fill="#D49B27" opacity="0.92" />
        <rect x="70" y="94" width="10" height="18" rx="3" fill="url(#loomWoodLight)" />

        {/* === 2. WARP SILK THREADS (เส้นยืนสีทอง) === */}
        <g stroke="#F4D58D" strokeWidth="1.15" strokeOpacity="0.82">
          {Array.from({ length: 13 }).map((_, idx) => {
            const xTop = 94 + idx * 9;
            return (
              <line
                key={`warp-${idx}`}
                x1={xTop}
                y1="103"
                x2={xTop + 26}
                y2="148"
              />
            );
          })}
        </g>

        {/* === 3. HEDDLES / SHAFTS (ตะกอเขาหูก ยกขึ้น-ลงสลับจังหวะ) === */}
        {/* Heddle Shaft A */}
        <motion.g
          animate={
            shouldReduceMotion
              ? undefined
              : { y: [-4, -4, 4, 4, -4] }
          }
          transition={
            shouldReduceMotion
              ? undefined
              : {
                  duration: cycleSec,
                  repeat: Infinity,
                  times: [0, 0.35, 0.5, 0.85, 1],
                  ease: 'easeInOut',
                }
          }
        >
          {/* Hanging cords */}
          <line x1="126" y1="48" x2="126" y2="92" stroke="#E6DEC8" strokeWidth="1.2" />
          <line x1="206" y1="48" x2="206" y2="92" stroke="#E6DEC8" strokeWidth="1.2" />
          <rect x="114" y="90" width="104" height="5" rx="2" fill="url(#loomWoodLight)" />
          <rect x="114" y="138" width="104" height="5" rx="2" fill="url(#loomWoodLight)" />
          <g stroke="#FAF6EC" strokeWidth="0.8" strokeOpacity="0.6">
            {Array.from({ length: 11 }).map((_, i) => (
              <line key={`h1-${i}`} x1={122 + i * 9} y1="95" x2={122 + i * 9} y2="138" />
            ))}
          </g>
        </motion.g>

        {/* Heddle Shaft B (counter-moving) */}
        <motion.g
          animate={
            shouldReduceMotion
              ? undefined
              : { y: [4, 4, -4, -4, 4] }
          }
          transition={
            shouldReduceMotion
              ? undefined
              : {
                  duration: cycleSec,
                  repeat: Infinity,
                  times: [0, 0.35, 0.5, 0.85, 1],
                  ease: 'easeInOut',
                }
          }
        >
          <line x1="142" y1="48" x2="142" y2="96" stroke="#E6DEC8" strokeWidth="1.1" />
          <line x1="222" y1="48" x2="222" y2="96" stroke="#E6DEC8" strokeWidth="1.1" />
          <rect x="132" y="96" width="100" height="4.5" rx="2" fill="url(#loomWoodDark)" />
          <rect x="132" y="143" width="100" height="4.5" rx="2" fill="url(#loomWoodDark)" />
        </motion.g>

        {/* === 4. BEATER REED (ฟืมทอผ้า กระทบเส้นพุ่งเป็นจังหวะ) === */}
        <motion.g
          style={{ originX: '198px', originY: '48px' }}
          animate={
            shouldReduceMotion
              ? undefined
              : {
                  rotate: [0, 0, -9, 0, 0, -9, 0],
                }
          }
          transition={
            shouldReduceMotion
              ? undefined
              : {
                  duration: cycleSec,
                  repeat: Infinity,
                  times: [0, 0.25, 0.35, 0.46, 0.75, 0.85, 1],
                  ease: 'easeInOut',
                }
          }
        >
          <line x1="176" y1="48" x2="176" y2="152" stroke="url(#loomWoodLight)" strokeWidth="4" />
          <line x1="244" y1="48" x2="244" y2="152" stroke="url(#loomWoodLight)" strokeWidth="4" />
          <rect x="172" y="114" width="76" height="6" rx="2" fill="url(#loomWoodLight)" />
          <rect x="172" y="149" width="76" height="7" rx="2.5" fill="url(#loomWoodLight)" />
          <g stroke="#F4D58D" strokeWidth="1" strokeOpacity="0.5">
            {Array.from({ length: 12 }).map((_, i) => (
              <line key={`reed-${i}`} x1={180 + i * 5.5} y1="120" x2={180 + i * 5.5} y2="149" />
            ))}
          </g>
        </motion.g>

        {/* === 5. FLYING WOODEN SHUTTLE (กระสวยพุ่งซ้าย-ขวา) === */}
        <motion.g
          animate={
            shouldReduceMotion
              ? undefined
              : {
                  x: [-52, 54, 54, -52, -52],
                  y: [0, -2, 0, -2, 0],
                }
          }
          transition={
            shouldReduceMotion
              ? undefined
              : {
                  duration: cycleSec,
                  repeat: Infinity,
                  times: [0, 0.24, 0.5, 0.74, 1],
                  ease: 'easeInOut',
                }
          }
        >
          {/* Trailing silk weft thread */}
          <line
            x1="158"
            y1="145"
            x2="220"
            y2="145"
            stroke="#E87EA1"
            strokeWidth="1.8"
            strokeOpacity="0.9"
          />
          {/* Wooden boat shuttle body */}
          <path
            d="M174 145 Q194 136 214 145 Q194 154 174 145 Z"
            fill="#C7823B"
            stroke="#F4D58D"
            strokeWidth="0.9"
          />
          {/* Pink silk bobbin inside shuttle */}
          <rect x="187" y="142.5" width="14" height="5" rx="2.5" fill="#E87EA1" />
          <line x1="189" y1="145" x2="199" y2="145" stroke="#F4D58D" strokeWidth="1" />
        </motion.g>

        {/* === 6. WOVEN KHIT SILK FABRIC ON FRONT BEAM === */}
        <path
          d="M124 148 L244 148 L256 172 L134 172 Z"
          fill="url(#khitClothPattern)"
          stroke="#F4D58D"
          strokeWidth="1.2"
        />
        {/* Draped cloth hanging down */}
        <rect
          x="134"
          y="170"
          width="122"
          height="34"
          rx="4"
          fill="url(#khitClothPattern)"
          stroke="#F4D58D"
          strokeWidth="1.2"
        />
        {/* Subtle luminous sheen passing across woven cloth */}
        {!shouldReduceMotion && (
          <motion.rect
            x="134"
            y="148"
            width="42"
            height="56"
            fill="url(#silkClothSheen)"
            animate={{ x: [110, 240], opacity: [0, 0.85, 0] }}
            transition={{
              duration: 3.6,
              repeat: Infinity,
              ease: SILK_DRIFT_EASE,
            }}
          />
        )}

        {/* Front breast wooden beam & posts */}
        <rect x="128" y="166" width="134" height="10" rx="4" fill="url(#loomWoodLight)" />
        <rect x="120" y="102" width="11" height="126" rx="3" fill="url(#loomWoodLight)" />
        <rect x="260" y="102" width="11" height="126" rx="3" fill="url(#loomWoodLight)" />

        {/* Weaver Wooden Bench */}
        <rect x="282" y="176" width="54" height="8" rx="3" fill="url(#loomWoodLight)" />
        <rect x="290" y="184" width="7" height="44" rx="2" fill="url(#loomWoodDark)" />
        <rect x="322" y="184" width="7" height="44" rx="2" fill="url(#loomWoodDark)" />

        {/* === 7. CHARMING CARTOON THAI WEAVER (ช่างทอผ้า) === */}
        {/* Legs & Indigo Mudmee Sinh Skirt (ผ้าซิ่นมัดหมี่) */}
        <path
          d="M286 154 L322 154 L326 202 Q302 206 276 202 L272 178 Z"
          fill="#88294B"
        />
        {/* Golden hemline on Sinh */}
        <path d="M276 196 L325 196 L326 202 L276 202 Z" fill="#D49B27" />
        {/* Feet on loom treadles (เท้าเหยียบกี่) */}
        <ellipse cx="268" cy="212" rx="8" ry="4.5" fill="#F2C6A0" />

        {/* Upper Body & Arms Swaying Gently */}
        <motion.g
          style={{ originX: '306px', originY: '162px' }}
          animate={
            shouldReduceMotion
              ? undefined
              : { rotate: [-2, 1.5, -2.5, 1.5, -2] }
          }
          transition={
            shouldReduceMotion
              ? undefined
              : {
                  duration: cycleSec,
                  repeat: Infinity,
                  times: [0, 0.25, 0.5, 0.75, 1],
                  ease: 'easeInOut',
                }
          }
        >
          {/* Back Arm reaching toward beater/shuttle cord */}
          <motion.g
            style={{ originX: '294px', originY: '126px' }}
            animate={
              shouldReduceMotion
                ? undefined
                : { rotate: [-6, 5, -6] }
            }
            transition={
              shouldReduceMotion
                ? undefined
                : { duration: cycleSec, repeat: Infinity, ease: 'easeInOut' }
            }
          >
            <path
              d="M294 126 Q266 122 242 132"
              fill="none"
              stroke="#F2C6A0"
              strokeWidth="8"
              strokeLinecap="round"
            />
          </motion.g>

          {/* Traditional Indigo Cotton Blouse (เสื้อผ้าฝ้ายสีคราม) */}
          <path
            d="M288 118 Q305 112 322 120 L325 158 L286 158 Z"
            fill="#284B7E"
          />
          {/* Lotus-pink woven sash / scarf accent (ผ้าเบี่ยง) */}
          <path
            d="M292 118 L314 156 L305 157 L286 124 Z"
            fill="#E87EA1"
            opacity="0.9"
          />

          {/* Neck */}
          <rect x="299" y="102" width="11" height="16" rx="5" fill="#F2C6A0" />

          {/* Head */}
          <circle cx="303" cy="90" r="17" fill="#F6D0AF" />
          {/* Hair & Traditional Top Bun (มวยผมประดับดอกบัวสีชมพู) */}
          <path
            d="M286 88 Q288 68 308 70 Q322 72 321 90 Q314 79 301 79 Q291 80 286 88 Z"
            fill="#1F2430"
          />
          <circle cx="320" cy="79" r="8.5" fill="#1F2430" />
          {/* Pink Lotus Hairpin */}
          <circle cx="315" cy="76" r="3.5" fill="#E87EA1" />
          <circle cx="315" cy="76" r="1.4" fill="#F4D58D" />

          {/* Cheek Blush & Warm Smile */}
          <circle cx="294" cy="95" r="2.6" fill="#E87EA1" opacity="0.48" />
          <path
            d="M291 97 Q295 100 299 97"
            fill="none"
            stroke="#88294B"
            strokeWidth="1.6"
            strokeLinecap="round"
          />

          {/* Blinking Eye */}
          <motion.ellipse
            cx="293"
            cy="89"
            rx="1.8"
            ry="2.1"
            fill="#1C1917"
            animate={
              shouldReduceMotion
                ? undefined
                : { scaleY: [1, 1, 0.15, 1, 1] }
            }
            transition={
              shouldReduceMotion
                ? undefined
                : {
                    duration: 4.2,
                    repeat: Infinity,
                    times: [0, 0.88, 0.92, 0.96, 1],
                  }
            }
          />

          {/* Front Arm guiding the loom shuttle & reed */}
          <path
            d="M310 126 Q290 144 260 145"
            fill="none"
            stroke="#284B7E"
            strokeWidth="11"
            strokeLinecap="round"
          />
          <path
            d="M284 142 Q266 146 250 144"
            fill="none"
            stroke="#F6D0AF"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <circle cx="249" cy="144" r="4.5" fill="#F6D0AF" />
        </motion.g>

        {/* === 8. FLOATING GOLDEN SILK SPARKLES === */}
        {!shouldReduceMotion &&
          [
            { cx: 145, cy: 76, delay: 0 },
            { cx: 230, cy: 66, delay: 1.4 },
            { cx: 185, cy: 196, delay: 0.7 },
          ].map((spark, idx) => (
            <motion.circle
              key={`spark-${idx}`}
              cx={spark.cx}
              cy={spark.cy}
              r="2.2"
              fill="#F4D58D"
              animate={{
                y: [0, -10, 0],
                opacity: [0.2, 0.9, 0.2],
                scale: [0.8, 1.25, 0.8],
              }}
              transition={{
                duration: 3.4,
                delay: spark.delay,
                repeat: Infinity,
                ease: SILK_DRIFT_EASE,
              }}
            />
          ))}
      </svg>

      {/* Bottom Caption Scrim */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B172A]/90 via-[#0B172A]/40 to-transparent px-4 py-3">
        <p className="text-[11px] font-medium text-[#F4D58D]">
          หัตถศิลป์ถิ่นลุ่มภู
        </p>
        <p className="text-xs font-semibold text-white">
          ทอผ้าขิดสลับหมี่ด้วยกี่พื้นบ้าน · จังหวัดหนองบัวลำภู
        </p>
      </div>
    </div>
  );
};

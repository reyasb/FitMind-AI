import React from 'react';
import { ASSET_PATHS } from '../../data/demoData';
import { SmartImage } from '../ui/Primitives';

interface MotionParticle {
  id: string;
  left: string;
  top: string;
  size: number;
  duration: string;
  delay: string;
  bright?: boolean;
}

const MOTION_PARTICLES: MotionParticle[] = [
  { id: 'p1', left: '14%', top: '39%', size: 2, duration: '5.8s', delay: '-0.8s' },
  { id: 'p2', left: '22%', top: '53%', size: 2.5, duration: '6.4s', delay: '-2.6s', bright: true },
  { id: 'p3', left: '31%', top: '44%', size: 2, duration: '5.2s', delay: '-1.5s' },
  { id: 'p4', left: '26%', top: '61%', size: 1.75, duration: '7.1s', delay: '-4.2s' },
  { id: 'p5', left: '39%', top: '36%', size: 2, duration: '6.0s', delay: '-3.1s', bright: true },
  { id: 'p6', left: '47%', top: '58%', size: 1.75, duration: '5.6s', delay: '-0.4s' },
  { id: 'p7', left: '54%', top: '41%', size: 2.25, duration: '6.9s', delay: '-4.9s' },
  { id: 'p8', left: '72%', top: '46%', size: 2, duration: '5.4s', delay: '-2.1s', bright: true },
  { id: 'p9', left: '81%', top: '43%', size: 1.75, duration: '6.2s', delay: '-3.7s' },
  { id: 'p10', left: '78%', top: '52%', size: 2.25, duration: '5.9s', delay: '-1.1s' },
  { id: 'p11', left: '18%', top: '47%', size: 1.5, duration: '7.4s', delay: '-5.2s' },
  { id: 'p12', left: '66%', top: '63%', size: 1.75, duration: '6.6s', delay: '-2.9s' },
];

export const HeroAthleteVisual: React.FC = () => {
  return (
    <div className="lg:col-span-6 relative">
      {/* Subtle outer ambient halo anchoring the visual to the dark hero canvas */}
      <div
        className="pointer-events-none absolute -inset-2 sm:-inset-4 rounded-[2rem] opacity-60 blur-2xl hero-outer-halo hero-aura-pulse"
        aria-hidden="true"
      />

      <div className="relative rounded-3xl overflow-hidden border border-[rgba(182,242,58,0.18)] bg-[#080A08] shadow-[0_24px_64px_-24px_rgba(0,0,0,0.9),0_0_40px_-20px_rgba(182,242,58,0.22)]">
        {/* Enhanced Running Athlete Photography */}
        <SmartImage
          src={ASSET_PATHS.heroAthlete}
          alt="Sprinter in dynamic forward motion framed by flowing neon-green light trails"
          fallbackTitle="FITMIND AI"
          className="block relative z-0 w-full aspect-[4/3] object-cover object-center contrast-[1.04] saturate-[1.06]"
        />

        {/* Soft pulsing atmospheric green glow behind and around the athlete */}
        <div
          className="pointer-events-none absolute inset-0 z-10 mix-blend-screen hero-inner-aura hero-aura-pulse"
          aria-hidden="true"
        />

        {/* Layered flowing aerodynamic energy ribbons & light streaks */}
        <svg
          className="pointer-events-none absolute inset-0 z-10 h-full w-full mix-blend-screen"
          viewBox="0 0 800 600"
          preserveAspectRatio="xMidYMid slice"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="fitmind-trail-primary" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#B6F23A" stopOpacity="0" />
              <stop offset="28%" stopColor="#B6F23A" stopOpacity="0.45" />
              <stop offset="58%" stopColor="#E6FF9E" stopOpacity="0.82" />
              <stop offset="84%" stopColor="#B6F23A" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#B6F23A" stopOpacity="0" />
            </linearGradient>

            <linearGradient id="fitmind-trail-ribbon" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#8FBF31" stopOpacity="0" />
              <stop offset="35%" stopColor="#B6F23A" stopOpacity="0.22" />
              <stop offset="65%" stopColor="#B6F23A" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#8FBF31" stopOpacity="0" />
            </linearGradient>

            <linearGradient id="fitmind-trail-fine" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#B6F23A" stopOpacity="0" />
              <stop offset="40%" stopColor="#DDFC8B" stopOpacity="0.6" />
              <stop offset="78%" stopColor="#B6F23A" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#B6F23A" stopOpacity="0" />
            </linearGradient>

            <filter id="fitmind-trail-glow" x="-25%" y="-40%" width="150%" height="180%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <filter id="fitmind-wave-soft" x="-25%" y="-40%" width="150%" height="180%">
              <feGaussianBlur stdDeviation="8" />
            </filter>
          </defs>

          {/* Back transparent aerodynamic motion wave */}
          <g className="hero-trail-flow-slow">
            <path
              d="M -60 318 C 95 245, 225 322, 372 252 C 505 188, 632 308, 840 258"
              stroke="url(#fitmind-trail-ribbon)"
              strokeWidth="22"
              strokeLinecap="round"
              filter="url(#fitmind-wave-soft)"
            />
            <path
              d="M -40 385 C 125 405, 245 278, 395 338 C 515 385, 650 356, 830 288"
              stroke="url(#fitmind-trail-ribbon)"
              strokeWidth="18"
              strokeLinecap="round"
              filter="url(#fitmind-wave-soft)"
            />
          </g>

          {/* Mid luminous curved energy trails sweeping along the running stride */}
          <g className="hero-trail-flow" filter="url(#fitmind-trail-glow)">
            <path
              d="M -30 278 C 110 340, 265 270, 415 224 C 540 186, 652 316, 835 266"
              stroke="url(#fitmind-trail-primary)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M 10 374 C 155 415, 242 292, 378 336 C 492 372, 622 396, 785 304"
              stroke="url(#fitmind-trail-fine)"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </g>

          {/* Fine leading acceleration streaks */}
          <g className="hero-trail-flow-delayed" filter="url(#fitmind-trail-glow)">
            <path
              d="M 40 242 C 185 302, 315 232, 472 210 C 590 194, 688 278, 845 244"
              stroke="url(#fitmind-trail-fine)"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <path
              d="M 520 274 C 605 292, 688 282, 822 252"
              stroke="url(#fitmind-trail-primary)"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </g>
        </svg>

        {/* Subtle glowing micro-particles drifting along the motion trails */}
        <div
          className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
          aria-hidden="true"
        >
          {MOTION_PARTICLES.map((particle) => (
            <span
              key={particle.id}
              className="absolute rounded-full hero-particle-drift"
              style={{
                left: particle.left,
                top: particle.top,
                width: `${particle.size}px`,
                height: `${particle.size}px`,
                backgroundColor: particle.bright ? '#E6FF9E' : '#B6F23A',
                boxShadow: particle.bright
                  ? '0 0 8px 1.5px rgba(182, 242, 58, 0.78)'
                  : '0 0 5px 1px rgba(182, 242, 58, 0.52)',
                animationDuration: particle.duration,
                animationDelay: particle.delay,
              }}
            />
          ))}
        </div>

        {/* Subtle neon-green floor light reflection beneath the athlete's stride */}
        <div
          className="pointer-events-none absolute inset-x-[18%] bottom-[3.5%] z-10 h-6 rounded-full mix-blend-screen blur-md hero-floor-glow hero-floor-shimmer"
          aria-hidden="true"
        />

        {/* Refined edge vignette preserving bright athlete clarity while integrating into #080A08 */}
        <div
          className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-t from-[#080A08]/68 via-transparent to-[#080A08]/18"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-r from-[#080A08]/38 via-transparent to-[#080A08]/12"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 z-20 rounded-3xl ring-1 ring-inset ring-[rgba(182,242,58,0.12)]"
          aria-hidden="true"
        />
      </div>
    </div>
  );
};

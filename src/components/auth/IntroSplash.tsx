import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { getIstTimeHHMM } from '../../utils/workforce';

interface IntroSplashProps {
  onComplete: () => void;
}

const LOGO_FRAME_A = '/src/assets/images/clay_logo_intro_a_1795770754859.jpg';
const LOGO_FRAME_B = '/src/assets/images/clay_logo_intro_b_1795770753936.jpg';

const WORDMARK = 'SHT Flow';
const TAGLINE = ['One', 'Workspace.', 'Every', 'Task.', 'One', 'Team.'];

// Timeline (ms). The exit is a white circle that opens out of the logo onto the white login screen.
const EXIT_AT = 3900;
const COMPLETE_AT = 4500;
const REDUCED_MOTION_COMPLETE_AT = 1600;

function istGreeting(): string {
  const hour = Number(getIstTimeHHMM().split(':')[0]);
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function IntroSplash({ onComplete }: IntroSplashProps) {
  const [exiting, setExiting] = useState(false);
  const completedRef = useRef(false);
  const [greeting] = useState(istGreeting);

  const finish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  useEffect(() => {
    const reduced = prefersReducedMotion();
    const exitTimer = reduced ? undefined : window.setTimeout(() => setExiting(true), EXIT_AT);
    const doneTimer = window.setTimeout(finish, reduced ? REDUCED_MOTION_COMPLETE_AT : COMPLETE_AT);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const skip = () => {
    if (prefersReducedMotion()) {
      finish();
      return;
    }
    setExiting(true);
    window.setTimeout(finish, 420);
  };

  return (
    <div
      className="sht-intro h-screen w-full relative overflow-hidden bg-[#071331] text-white select-none"
      role="dialog"
      aria-label="Welcome to SHT Flow"
    >
      {/* Stage: breathing glow + drifting hexagon pattern */}
      <div className="sht-intro-glow absolute inset-0" aria-hidden="true" />
      <div className="sht-intro-hexgrid absolute inset-0" aria-hidden="true" />

      <main className="relative z-10 h-full flex flex-col items-center justify-center px-6">
        <div className={`flex flex-col items-center text-center ${exiting ? 'sht-intro-content-out' : ''}`}>
          {/* Emblem */}
          <div className="relative w-[230px] h-[230px] sm:w-[280px] sm:h-[280px]">
            {/* Outer dashed ring, slowly turning */}
            <svg viewBox="0 0 200 200" className="sht-intro-ring absolute inset-0 w-full h-full" aria-hidden="true">
              <polygon
                points="100,2 185,51 185,149 100,198 15,149 15,51"
                fill="none"
                stroke="rgba(147,197,253,0.28)"
                strokeWidth="0.8"
                strokeDasharray="2 5"
              />
            </svg>
            {/* Hexagon outline drawing itself */}
            <svg viewBox="0 0 200 200" className="absolute inset-0 w-full h-full" aria-hidden="true">
              <defs>
                <linearGradient id="sht-intro-stroke" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#60A5FA" />
                  <stop offset="100%" stopColor="#1D4ED8" />
                </linearGradient>
              </defs>
              <polygon
                className="sht-intro-draw"
                points="100,14 175,57 175,143 100,186 25,143 25,57"
                fill="none"
                stroke="url(#sht-intro-stroke)"
                strokeWidth="2.2"
                strokeLinejoin="round"
                pathLength={1}
              />
            </svg>

            {/* White clay tile with the stop-motion clay logo */}
            <div className="sht-intro-tile absolute inset-[18%] bg-white shadow-[0_24px_60px_-12px_rgba(0,0,0,0.55)]">
              <img
                src={LOGO_FRAME_A}
                alt="SHT Flow claymation logo"
                className="absolute inset-[9%] w-[82%] h-[82%] object-contain"
                draggable={false}
              />
              <img
                src={LOGO_FRAME_B}
                alt=""
                aria-hidden="true"
                className="sht-intro-frame-b absolute inset-[9%] w-[82%] h-[82%] object-contain"
                draggable={false}
              />
            </div>

            {/* The two clay dots from the logo, orbiting */}
            <div className="sht-intro-orbit absolute inset-0" aria-hidden="true">
              <span className="sht-intro-ball absolute top-[3%] left-1/2 w-3.5 h-3.5 -ml-[7px] rounded-full" />
            </div>
            <div className="sht-intro-orbit sht-intro-orbit-2 absolute inset-0" aria-hidden="true">
              <span className="sht-intro-ball absolute top-[3%] left-1/2 w-2.5 h-2.5 -ml-[5px] rounded-full" />
            </div>
          </div>

          {/* Wordmark: letters rise one by one in stop-motion steps */}
          <h1
            className="mt-8 font-display text-4xl sm:text-5xl font-extrabold tracking-tight flex"
            aria-label={WORDMARK}
          >
            {WORDMARK.split('').map((ch, i) => (
              <span
                key={i}
                aria-hidden="true"
                className="sht-intro-letter inline-block"
                style={{ animationDelay: `${1450 + i * 70}ms`, width: ch === ' ' ? '0.3em' : undefined }}
              >
                {ch === ' ' ? ' ' : ch}
              </span>
            ))}
          </h1>

          <p className="mt-2 text-xs sm:text-sm font-medium tracking-[0.2em] uppercase text-blue-300/90 sht-intro-fade" style={{ animationDelay: '2000ms' }}>
            Sakith Harvan Technologies
          </p>

          <p className="mt-5 text-sm sm:text-base text-blue-100/85 flex flex-wrap justify-center gap-x-1.5">
            {TAGLINE.map((word, i) => (
              <span key={i} className="sht-intro-fade inline-block" style={{ animationDelay: `${2250 + i * 90}ms` }}>
                {word}
              </span>
            ))}
          </p>

          <div
            className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs text-blue-100 sht-intro-fade"
            style={{ animationDelay: '2850ms' }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 sht-intro-pulse" aria-hidden="true" />
            {greeting} — your workspace is ready
          </div>

          {/* Progress line */}
          <div className="mt-6 w-44 h-[3px] rounded-full bg-white/10 overflow-hidden" aria-hidden="true">
            <div className="sht-intro-progress h-full w-full rounded-full bg-linear-to-r from-blue-400 to-blue-600" />
          </div>
        </div>
      </main>

      <button
        type="button"
        onClick={skip}
        className="absolute z-20 bottom-6 right-6 inline-flex items-center gap-1.5 rounded-full px-4 py-2 min-h-[40px] text-xs font-semibold text-blue-100 hover:text-white bg-white/5 hover:bg-white/10 border border-white/15 transition-colors"
      >
        Skip
        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      {/* Exit: white circle opens out of the emblem onto the login screen */}
      {exiting && <div className="sht-intro-wipe absolute inset-0 z-30 bg-white" aria-hidden="true" />}
    </div>
  );
}

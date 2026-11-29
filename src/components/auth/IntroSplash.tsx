import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowRight } from 'lucide-react';

interface IntroSplashProps {
  onComplete: () => void;
}

const BASE = '/assets/brand/intro';
const LOGO_FULL = `${BASE}/logo-full.webp`;

/**
 * The SHT logo cut into its five real parts (same canvas size, so they stack exactly).
 * fx / fy: where each part starts, as a % of the emblem size; fr: starting rotation.
 */
const PIECES = [
  { src: `${BASE}/piece-1.webp`, fx: '165%', fy: '-25%', fr: '28deg' }, // right "H"
  { src: `${BASE}/piece-2.webp`, fx: '-15%', fy: '-175%', fr: '-32deg' }, // top
  { src: `${BASE}/piece-3.webp`, fx: '-175%', fy: '-35%', fr: '-22deg' }, // upper-left "S"
  { src: `${BASE}/piece-4.webp`, fx: '20%', fy: '175%', fr: '30deg' }, // bottom
  { src: `${BASE}/piece-5.webp`, fx: '-160%', fy: '120%', fr: '42deg' }, // lower-left
];

// Onion-skin "motion frames" trailing each piece while it flies in
const GHOST_FRAMES = [
  { delayMs: 70, opacity: 0.28 },
  { delayMs: 140, opacity: 0.14 },
];

const SPARKLES = [
  { top: '4%', left: '18%', size: 14, delay: 0 },
  { top: '10%', left: '86%', size: 18, delay: 60 },
  { top: '46%', left: '-6%', size: 12, delay: 120 },
  { top: '52%', left: '104%', size: 14, delay: 30 },
  { top: '92%', left: '12%', size: 16, delay: 90 },
  { top: '96%', left: '80%', size: 12, delay: 150 },
];

// Timeline (ms after the pieces have loaded)
const EXIT_AT = 3500;
const COMPLETE_AT = 4000;
const REDUCED_MOTION_COMPLETE_AT = 1400;
const MAX_WAIT_FOR_IMAGES = 2500;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

function preload(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = src;
  });
}

export function IntroSplash({ onComplete }: IntroSplashProps) {
  const [ready, setReady] = useState(false);
  const [exiting, setExiting] = useState(false);
  const completedRef = useRef(false);

  const finish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  // Start only once every piece is loaded, so no part flies in half-drawn
  useEffect(() => {
    let cancelled = false;
    const fallback = window.setTimeout(() => !cancelled && setReady(true), MAX_WAIT_FOR_IMAGES);
    Promise.all([LOGO_FULL, ...PIECES.map((p) => p.src)].map(preload)).then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(fallback);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const reduced = prefersReducedMotion();
    const exitTimer = reduced ? undefined : window.setTimeout(() => setExiting(true), EXIT_AT);
    const doneTimer = window.setTimeout(finish, reduced ? REDUCED_MOTION_COMPLETE_AT : COMPLETE_AT);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const skip = () => {
    if (prefersReducedMotion()) {
      finish();
      return;
    }
    setExiting(true);
    window.setTimeout(finish, 400);
  };

  return (
    <div
      className={`sht-intro h-screen w-full relative overflow-hidden bg-white select-none ${ready ? 'is-ready' : ''} ${
        exiting ? 'is-exiting' : ''
      }`}
      role="dialog"
      aria-label="Welcome to SHT Flow"
    >
      <div className="sht-intro-backdrop absolute inset-0" aria-hidden="true" />

      <main className="relative z-10 h-full flex flex-col items-center justify-center px-6">
        <div className="sht-intro-stage flex flex-col items-center text-center">
          {/* Emblem: five logo parts that fly in together and join */}
          <div
            className="sht-intro-emblem relative"
            style={{ width: 'min(230px, 56vw)', aspectRatio: '521 / 612' }}
          >
            {/* Flash ring when the parts join */}
            <svg viewBox="0 0 200 200" className="sht-intro-ring absolute inset-[-22%] w-[144%] h-[144%]" aria-hidden="true">
              <polygon
                points="100,8 180,54 180,146 100,192 20,146 20,54"
                fill="none"
                stroke="#3B82F6"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            </svg>

            <div className="sht-intro-logo absolute inset-0" role="img" aria-label="Sakith Harvan Technologies logo">
              {PIECES.map((piece, i) => {
                const vars = { '--fx': piece.fx, '--fy': piece.fy, '--fr': piece.fr } as CSSProperties;
                return (
                  <div key={piece.src} className="absolute inset-0" aria-hidden="true">
                    {GHOST_FRAMES.map((g) => (
                      <img
                        key={g.delayMs}
                        src={piece.src}
                        alt=""
                        draggable={false}
                        className="sht-intro-ghost absolute inset-0 w-full h-full"
                        style={{ ...vars, animationDelay: `${g.delayMs}ms`, ['--ghost-opacity' as string]: g.opacity }}
                      />
                    ))}
                    <img
                      src={piece.src}
                      alt=""
                      draggable={false}
                      className="sht-intro-piece absolute inset-0 w-full h-full"
                      style={{ ...vars, zIndex: 2 + i }}
                    />
                  </div>
                );
              })}

              {/* Shine: a light band sweeping across the joined logo (masked to the logo shape) */}
              <div
                className="sht-intro-shine absolute inset-0 z-10"
                style={{ maskImage: `url(${LOGO_FULL})`, WebkitMaskImage: `url(${LOGO_FULL})` }}
                aria-hidden="true"
              />
            </div>

            {SPARKLES.map((s, i) => (
              <svg
                key={i}
                viewBox="0 0 24 24"
                className="sht-intro-sparkle absolute"
                style={{ top: s.top, left: s.left, width: s.size, height: s.size, animationDelay: `${1350 + s.delay}ms` }}
                aria-hidden="true"
              >
                <path d="M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0Z" fill="#60A5FA" />
              </svg>
            ))}
          </div>

          <h1 className="sht-intro-title mt-10 font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-[#0B1B3B]">
            SHT Flow
          </h1>
          <p className="sht-intro-subtitle mt-2 text-xs sm:text-sm font-semibold tracking-[0.22em] uppercase text-blue-700">
            Sakith Harvan Technologies
          </p>
        </div>
      </main>

      <button
        type="button"
        onClick={skip}
        className="absolute z-20 bottom-6 right-6 inline-flex items-center gap-1.5 rounded-full px-4 py-2 min-h-[40px] text-xs font-semibold text-slate-600 hover:text-[#0B1B3B] bg-white/80 hover:bg-slate-50 border border-slate-200 transition-colors"
      >
        Skip
        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

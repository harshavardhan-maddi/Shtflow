import { useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { ShtWebsiteFooter } from '../brand/ShtWebsiteFooter';
import { ClaymationScene } from '../clay/ClaymationScene';

interface IntroSplashProps {
  onComplete: () => void;
}

export function IntroSplash({ onComplete }: IntroSplashProps) {
  useEffect(() => {
    const timer = setTimeout(onComplete, 2200);
    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <div className="h-screen w-full bg-white flex flex-col justify-between relative overflow-hidden">
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-6">
        <div className="max-w-md w-full flex flex-col items-center text-center space-y-4">
          {/* Dual-frame Real Stop-Motion Claymation Animation of the Official SHT Company Logo */}
          <ClaymationScene mode="intro-logo" size={216} surface="light" animate="logo-pop" />

          <div
            className="flex flex-col items-center space-y-1.5 animate-intro-up"
            style={{ animationDelay: '100ms' }}
          >
            <h1 className="font-display text-3xl md:text-4xl font-extrabold tracking-tight text-[#0B1B3B] text-balance">
              SHT Flow
            </h1>
            <p className="text-sm font-medium text-blue-700 tracking-wide">
              Sakith Harvan Technologies
            </p>
          </div>

          <div
            className="w-40 h-1 rounded-full bg-slate-100 overflow-hidden animate-intro-up"
            style={{ animationDelay: '160ms' }}
            aria-hidden="true"
          >
            <div className="h-full w-full bg-blue-700 rounded-full animate-intro-progress" />
          </div>

          <button
            type="button"
            onClick={onComplete}
            style={{ animationDelay: '200ms' }}
            className="animate-intro-up inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
          >
            <span>Enter SHT Flow</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </main>
      <ShtWebsiteFooter variant="light" />
    </div>
  );
}

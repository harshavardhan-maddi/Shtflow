import { ExternalLink } from 'lucide-react';

interface ShtWebsiteFooterProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
}

export function ShtWebsiteFooter({ variant = 'light', compact = false }: ShtWebsiteFooterProps) {
  const isDark = variant === 'dark';

  return (
    <footer
      className={`w-full border-t ${
        isDark
          ? 'border-white/10 text-blue-200/75'
          : 'border-slate-200/80 text-slate-500'
      } ${compact ? 'py-4 px-4' : 'py-5 px-4 lg:px-8'} text-xs no-print`}
    >
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
        <span className={isDark ? 'text-blue-200/70' : 'text-slate-500'}>
          SHT Flow · Sakith Harvan Technologies
        </span>
        <a
          href="https://sakith-harvan-technologies.vercel.app"
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center gap-1.5 font-medium transition-colors whitespace-nowrap ${
            isDark
              ? 'text-blue-200 hover:text-white hover:underline'
              : 'text-blue-700 hover:text-blue-900 hover:underline'
          }`}
        >
          <span>sakith-harvan-technologies.vercel.app</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </a>
      </div>
    </footer>
  );
}

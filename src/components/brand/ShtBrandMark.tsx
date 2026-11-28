// Official Sakith Harvan Technologies brand logo emblem and SHT Flow wordmark.

interface ShtBrandMarkProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'light' | 'dark';
  showWordmark?: boolean;
  showTagline?: boolean;
}

const SIZE_MAP = {
  sm: 32,
  md: 40,
  lg: 52,
  xl: 76,
};

export const SHT_LOGO_URL = '/assets/aistudio/logo_of_sht_621fb7c5.png';

export function ShtBrandMark({
  size = 'md',
  variant = 'light',
  showWordmark = true,
  showTagline = false,
}: ShtBrandMarkProps) {
  const px = SIZE_MAP[size];
  const titleColor = variant === 'dark' ? 'text-white' : 'text-[#0B1B3B]';
  const subColor = variant === 'dark' ? 'text-blue-200/80' : 'text-slate-500';
  const isDark = variant === 'dark';

  return (
    <div className="inline-flex items-center gap-3 shrink-0 select-none">
      <div
        style={{ width: px, height: px }}
        className={`shrink-0 flex items-center justify-center overflow-hidden ${
          isDark ? 'bg-white rounded-xl p-1 shadow-sm' : ''
        }`}
      >
        <img
          src={SHT_LOGO_URL}
          alt="Sakith Harvan Technologies Official Logo"
          referrerPolicy="no-referrer"
          className={`w-full h-full object-contain ${isDark ? '' : 'mix-blend-multiply'}`}
        />
      </div>

      {showWordmark && (
        <div className="flex flex-col min-w-0">
          <span
            className={`font-display font-bold tracking-tight leading-none whitespace-nowrap ${
              size === 'xl'
                ? 'text-2xl'
                : size === 'lg'
                  ? 'text-xl'
                  : size === 'sm'
                    ? 'text-sm'
                    : 'text-base'
            } ${titleColor}`}
          >
            SHT Flow
          </span>
          {showTagline && (
            <span className={`text-xs mt-1 leading-tight ${subColor}`}>
              Sakith Harvan Technologies
            </span>
          )}
        </div>
      )}
    </div>
  );
}

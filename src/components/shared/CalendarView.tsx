import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CalendarDayItem } from '../../types/workspace';
import { CalendarGridSkeleton } from '../ui/Skeleton';

// Exact 9-color calendar legend specified in Section 13
export const CALENDAR_COLOR_LEGEND = [
  { label: 'Present (target reached)', swatch: 'bg-emerald-500', cell: 'bg-emerald-500 border-emerald-600 text-white' },
  { label: 'Partial (left before target)', swatch: 'bg-blue-900', cell: 'bg-blue-900 border-blue-950 text-white' },
  { label: 'Absent', swatch: 'bg-red-600', cell: 'bg-red-50 border-red-200 text-red-900' },
  { label: 'Late Arrival', swatch: 'bg-orange-500', cell: 'bg-orange-50 border-orange-200 text-orange-900' },
  { label: 'Approved Leave', swatch: 'bg-blue-600', cell: 'bg-blue-50 border-blue-200 text-blue-900' },
  { label: 'Permission', swatch: 'bg-violet-600', cell: 'bg-violet-50 border-violet-200 text-violet-900' },
  { label: 'Half Day', swatch: 'bg-amber-500', cell: 'bg-amber-50 border-amber-200 text-amber-900' },
  { label: 'Weekly Off', swatch: 'bg-slate-400', cell: 'bg-slate-100 border-slate-200 text-slate-600' },
  { label: 'Holiday / Festival', swatch: 'bg-pink-500', cell: 'bg-pink-50 border-pink-300 text-pink-900' },
  { label: 'Future / No Record', swatch: 'bg-slate-200', cell: 'bg-white border-slate-200 text-slate-500' },
];

export function getCalendarDayStyle(status: string): string {
  switch (status) {
    case 'Present':
      return 'bg-emerald-500 border-emerald-600 text-white';
    case 'Partial':
      return 'bg-blue-900 border-blue-950 text-white';
    case 'Absent':
      return 'bg-red-50 border-red-300 text-red-900';
    case 'Late':
      return 'bg-orange-50 border-orange-300 text-orange-900';
    case 'Approved Leave':
    case 'On Leave':
      return 'bg-blue-50 border-blue-300 text-blue-900';
    case 'Permission':
      return 'bg-violet-50 border-violet-300 text-violet-900';
    case 'Half Day':
      return 'bg-amber-50 border-amber-300 text-amber-900';
    case 'Weekly Off':
      return 'bg-slate-100 border-slate-200 text-slate-600';
    case 'Holiday':
      return 'bg-pink-50 border-pink-300 text-pink-900';
    default:
      return 'bg-white border-slate-200 text-slate-500';
  }
}

interface CalendarViewProps {
  month: string; // YYYY-MM
  days: CalendarDayItem[];
  loading: boolean;
  onMonthChange: (nextMonth: string) => void;
  onSelectDay: (day: CalendarDayItem) => void;
  selectedDate?: string | null;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarView({
  month,
  days,
  loading,
  onMonthChange,
  onSelectDay,
  selectedDate,
}: CalendarViewProps) {
  const [y, m] = month.split('-').map(Number);
  const firstWeekday = new Date(y, m - 1, 1).getDay();
  const monthLabel = new Date(y, m - 1, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  const shiftMonth = (delta: number) => {
    const next = new Date(y, m - 1 + delta, 1);
    onMonthChange(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-display font-semibold text-base text-[#0B1B3B]">{monthLabel}</h3>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <CalendarGridSkeleton />
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl p-3 md:p-4">
          <div className="grid grid-cols-7 gap-1.5 mb-2 text-center text-xs font-medium text-slate-500">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <div key={`pad-${i}`} className="h-14 md:h-16" aria-hidden="true" />
            ))}
            {days.map((d) => {
              const isSelected = selectedDate === d.date;
              const statusLabel =
                d.holidays.length > 0
                  ? d.holidays[0].name
                  : d.primaryStatus === 'Future' || d.primaryStatus === 'No Record'
                    ? ''
                    : d.primaryStatus === 'Present'
                      ? 'Present · Full Day'
                      : d.primaryStatus;
              const dotClass =
                d.primaryStatus === 'Present'
                  ? 'bg-white'
                  : d.primaryStatus === 'Partial'
                    ? 'bg-blue-200'
                    : d.primaryStatus === 'Absent'
                    ? 'bg-red-600'
                    : d.primaryStatus === 'Late'
                      ? 'bg-orange-500'
                      : d.primaryStatus === 'Approved Leave' || d.primaryStatus === 'On Leave'
                        ? 'bg-blue-600'
                        : d.primaryStatus === 'Permission'
                          ? 'bg-violet-600'
                          : d.primaryStatus === 'Half Day'
                            ? 'bg-amber-500'
                            : d.primaryStatus === 'Weekly Off'
                              ? 'bg-slate-400'
                              : d.primaryStatus === 'Holiday'
                                ? 'bg-pink-500'
                                : '';
              return (
                <button
                  key={d.date}
                  type="button"
                  title={`${d.date}${statusLabel ? ` · ${statusLabel}` : ''}`}
                  onClick={() => onSelectDay(d)}
                  className={`h-12 sm:h-16 p-1.5 rounded-xl border text-left flex flex-col justify-between transition-all ${getCalendarDayStyle(
                    d.primaryStatus,
                  )} ${isSelected ? 'ring-2 ring-blue-600 ring-offset-1' : 'hover:opacity-90'}`}
                >
                  <span className="text-xs font-semibold tabular-nums leading-none">{d.day}</span>
                  {dotClass ? (
                    <span className={`sm:hidden w-2 h-2 rounded-full ${dotClass}`} aria-label={statusLabel} />
                  ) : (
                    <span className="sm:hidden h-2" aria-hidden="true" />
                  )}
                  <span className="hidden sm:block text-[10px] leading-tight truncate font-medium">
                    {statusLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Clear 9-Color Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600 px-1">
        {CALENDAR_COLOR_LEGEND.map((item) => (
          <div key={item.label} className="inline-flex items-center gap-1.5">
            <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${item.swatch}`} aria-hidden="true" />
            <span>{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// Skeleton loading blocks with smooth light-blue and grey shimmer

export function SkeletonBlock({ className = 'h-4 w-full' }: { className?: string }) {
  return <div className={`sht-skeleton rounded-lg ${className}`} aria-hidden="true" />;
}

export function AdminDashboardSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading dashboard">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <SkeletonBlock className="h-3 w-24" />
            <SkeletonBlock className="h-7 w-16" />
            <SkeletonBlock className="h-2.5 w-28" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <SkeletonBlock className="h-4 w-44" />
          <SkeletonBlock className="h-56 w-full" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <SkeletonBlock className="h-4 w-40" />
          <SkeletonBlock className="h-56 w-full" />
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden" aria-label="Loading table">
      <div className="px-4 py-3 border-b border-slate-200 flex gap-4">
        <SkeletonBlock className="h-4 w-32" />
        <SkeletonBlock className="h-4 w-44" />
        <SkeletonBlock className="h-4 w-28" />
        <SkeletonBlock className="h-4 w-24 ml-auto" />
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="px-4 py-3.5 flex items-center gap-4">
            <SkeletonBlock className="h-8 w-8 rounded-full shrink-0" />
            <div className="space-y-2 flex-1">
              <SkeletonBlock className="h-3.5 w-44" />
              <SkeletonBlock className="h-2.5 w-28" />
            </div>
            <SkeletonBlock className="h-3.5 w-24" />
            <SkeletonBlock className="h-7 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function MobileHomeSkeleton() {
  return (
    <div className="space-y-4 p-4" aria-label="Loading staff workspace">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-3">
        <SkeletonBlock className="h-12 w-12 rounded-full shrink-0" />
        <div className="space-y-2 flex-1">
          <SkeletonBlock className="h-4 w-36" />
          <SkeletonBlock className="h-3 w-48" />
        </div>
      </div>
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <SkeletonBlock className="h-4 w-32" />
        <SkeletonBlock className="h-10 w-40" />
        <SkeletonBlock className="h-12 w-full rounded-xl" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="h-6 w-12" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CalendarGridSkeleton() {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3" aria-label="Loading calendar">
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 35 }).map((_, i) => (
          <SkeletonBlock key={i} className="h-12 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

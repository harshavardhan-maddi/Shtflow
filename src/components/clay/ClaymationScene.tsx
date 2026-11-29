import { useState } from 'react';

export type ClaySceneMode =
  | 'intro'
  | 'intro-logo'
  | 'login-wave'
  | 'shift-stride'
  | 'hero-navy'
  | 'consent'
  | 'admin-overview'
  | 'employees'
  | 'roles'
  | 'teams'
  | 'tasks'
  | 'attendance'
  | 'daily-reports'
  | 'leaves'
  | 'permissions'
  | 'holidays'
  | 'calendar'
  | 'notifications'
  | 'reports'
  | 'audit-logs'
  | 'settings'
  | 'profile'
  | 'punch-in'
  | 'punch-out'
  | 'task-work'
  | 'celebrate'
  | 'leave-calendar'
  | 'empty-tasks'
  | 'empty-done'
  | 'notification-bell';

export type ClayAnimationPreset = 'typing' | 'logo-pop' | 'wave' | 'stride' | 'stop-idle' | 'work' | 'celebrate';

interface ClaymationSceneProps {
  mode: ClaySceneMode;
  size?: number;
  surface?: 'light' | 'dark';
  animate?: ClayAnimationPreset;
  caption?: string;
}

interface ClayAssetSpec {
  src: string;
  altFrameSrc?: string;
  alt: string;
  darkNative?: boolean;
  defaultAnimation: ClayAnimationPreset;
}

const CLAY_SCALE = 1.3;

const CLAY_ASSETS: Record<ClaySceneMode, ClayAssetSpec> = {
  intro: {
    src: '/src/assets/images/clay_intro_laptop_typing_1795661940751.jpg',
    altFrameSrc: '/src/assets/images/clay_intro_laptop_typing_b_1795662036292.jpg',
    alt: 'Handcrafted claymation person working and typing on a laptop keyboard',
    defaultAnimation: 'typing',
  },
  'intro-logo': {
    src: '/src/assets/images/clay_logo_intro_a_1795770754859.jpg',
    altFrameSrc: '/src/assets/images/clay_logo_intro_b_1795770753936.jpg',
    alt: 'Handcrafted polymer claymation animation of the Sakith Harvan Technologies SHT logo',
    defaultAnimation: 'logo-pop',
  },
  'login-wave': {
    src: '/src/assets/images/clay_login_wave_b_1795770752959.jpg',
    altFrameSrc: '/src/assets/images/clay_login_wave_frame2_1795770830735.jpg',
    alt: 'Handcrafted claymation teammate waving hand cheerfully to say Hi',
    defaultAnimation: 'wave',
  },
  'shift-stride': {
    src: '/src/assets/images/clay_shift_stride_a_1795663359579.jpg',
    altFrameSrc: '/src/assets/images/clay_shift_stride_b_1795663948858.jpg',
    alt: '',
    defaultAnimation: 'stride',
  },
  'hero-navy': {
    src: '/src/assets/images/clay_hero_navy_1795658627105.jpg',
    alt: 'Handcrafted claymation SHT Flow teammate holding a laptop and task board',
    darkNative: true,
    defaultAnimation: 'stop-idle',
  },
  consent: {
    src: '/src/assets/images/clay_consent_policy_1795661941939.jpg',
    alt: 'Handcrafted claymation teammate holding policy checklist clipboard',
    defaultAnimation: 'stop-idle',
  },
  'admin-overview': {
    src: '/src/assets/images/clay_admin_desk_1795661943394.jpg',
    alt: 'Handcrafted claymation operations lead beside workforce analytics and task board',
    defaultAnimation: 'work',
  },
  employees: {
    src: '/src/assets/images/clay_team_huddle_1795663359771.jpg',
    alt: 'Handcrafted claymation teammates greeting with employee directory folder',
    defaultAnimation: 'stop-idle',
  },
  roles: {
    src: '/src/assets/images/clay_consent_policy_1795661941939.jpg',
    alt: 'Handcrafted claymation specialist reviewing role permissions clipboard',
    defaultAnimation: 'stop-idle',
  },
  teams: {
    src: '/src/assets/images/clay_team_huddle_1795663359771.jpg',
    alt: 'Handcrafted claymation team members collaborating together',
    defaultAnimation: 'work',
  },
  tasks: {
    src: '/src/assets/images/clay_tasks_focus_1795658626309.jpg',
    alt: 'Handcrafted claymation teammate organizing task checklists',
    defaultAnimation: 'work',
  },
  attendance: {
    src: '/src/assets/images/clay_punch_clock_1795658625805.jpg',
    alt: 'Handcrafted claymation teammate beside royal blue attendance clock',
    defaultAnimation: 'stop-idle',
  },
  'daily-reports': {
    src: '/src/assets/images/clay_intro_laptop_typing_1795661940751.jpg',
    altFrameSrc: '/src/assets/images/clay_intro_laptop_typing_b_1795662036292.jpg',
    alt: 'Handcrafted claymation teammate typing daily work update on laptop',
    defaultAnimation: 'typing',
  },
  leaves: {
    src: '/src/assets/images/clay_calendar_leave_1795663968912.jpg',
    alt: 'Handcrafted claymation teammate holding calendar for leave planning',
    defaultAnimation: 'work',
  },
  permissions: {
    src: '/src/assets/images/clay_punch_clock_1795658625805.jpg',
    alt: 'Handcrafted claymation teammate checking short-permission shift clock',
    defaultAnimation: 'stop-idle',
  },
  holidays: {
    src: '/src/assets/images/clay_celebrate_done_1795658628158.jpg',
    alt: 'Handcrafted claymation teammate celebrating upcoming organisation holidays',
    defaultAnimation: 'celebrate',
  },
  calendar: {
    src: '/src/assets/images/clay_calendar_leave_1795663968912.jpg',
    alt: 'Handcrafted claymation teammate holding organisation schedule calendar',
    defaultAnimation: 'work',
  },
  notifications: {
    src: '/src/assets/images/clay_bell_notify_1795663362328.jpg',
    alt: 'Handcrafted claymation teammate cheerfully holding a notification bell',
    defaultAnimation: 'celebrate',
  },
  reports: {
    src: '/src/assets/images/clay_admin_desk_1795661943394.jpg',
    alt: 'Handcrafted claymation analyst beside workforce bar chart',
    defaultAnimation: 'work',
  },
  'audit-logs': {
    src: '/src/assets/images/clay_consent_policy_1795661941939.jpg',
    alt: 'Handcrafted claymation compliance auditor holding verified checklist',
    defaultAnimation: 'stop-idle',
  },
  settings: {
    src: '/src/assets/images/clay_settings_gears_1795663363259.jpg',
    alt: 'Handcrafted claymation specialist holding royal blue settings gear',
    defaultAnimation: 'stop-idle',
  },
  profile: {
    src: '/src/assets/images/clay_settings_gears_1795663363259.jpg',
    alt: 'Handcrafted claymation staff member configuring workspace preferences',
    defaultAnimation: 'stop-idle',
  },
  'punch-in': {
    src: '/src/assets/images/clay_punch_clock_1795658625805.jpg',
    alt: 'Handcrafted claymation teammate ready to punch in for shift',
    defaultAnimation: 'stop-idle',
  },
  'punch-out': {
    src: '/src/assets/images/clay_punch_clock_1795658625805.jpg',
    alt: 'Handcrafted claymation teammate completing workday shift',
    defaultAnimation: 'stop-idle',
  },
  'task-work': {
    src: '/src/assets/images/clay_tasks_focus_1795658626309.jpg',
    alt: 'Handcrafted claymation teammate organizing royal blue task checklists',
    defaultAnimation: 'work',
  },
  'empty-tasks': {
    src: '/src/assets/images/clay_tasks_focus_1795658626309.jpg',
    alt: 'Handcrafted claymation teammate reviewing task board',
    defaultAnimation: 'work',
  },
  'leave-calendar': {
    src: '/src/assets/images/clay_calendar_leave_1795663968912.jpg',
    alt: 'Handcrafted claymation teammate organizing schedule calendar blocks',
    defaultAnimation: 'work',
  },
  celebrate: {
    src: '/src/assets/images/clay_celebrate_done_1795658628158.jpg',
    alt: 'Handcrafted claymation teammate celebrating completed milestone',
    defaultAnimation: 'celebrate',
  },
  'empty-done': {
    src: '/src/assets/images/clay_celebrate_done_1795658628158.jpg',
    alt: 'Handcrafted claymation teammate celebrating all tasks completed',
    defaultAnimation: 'celebrate',
  },
  'notification-bell': {
    src: '/src/assets/images/clay_bell_notify_1795663362328.jpg',
    alt: 'Handcrafted claymation teammate cheerfully holding notification bell',
    defaultAnimation: 'celebrate',
  },
};

/**
 * Renders genuine handcrafted matte polymer claymation figures seamlessly on the page
 * without enclosing cards or boxes, animated exclusively in authentic stop-motion style.
 */
export function ClaymationScene({
  mode,
  size: requestedSize = 148,
  surface = 'light',
  animate,
  caption,
}: ClaymationSceneProps) {
  const [imgFailed, setImgFailed] = useState(false);
  // Every claymation figure renders ~30% larger than the size requested by its screen,
  // capped to the viewport width so large scenes still fit on small phones.
  const size = Math.round(requestedSize * CLAY_SCALE);
  const boxStyle = { width: size, height: size, maxWidth: '85vw', maxHeight: '85vw' };
  const asset = CLAY_ASSETS[mode];
  const isDarkSurface = surface === 'dark' || asset.darkNative;
  const resolvedAnimate = animate ?? asset.defaultAnimation;

  const animClass =
    resolvedAnimate === 'typing'
      ? 'animate-clay-typing'
      : resolvedAnimate === 'logo-pop'
        ? 'animate-clay-logo-pop'
        : resolvedAnimate === 'wave'
          ? 'animate-clay-wave'
          : resolvedAnimate === 'stride'
            ? ''
            : resolvedAnimate === 'work'
              ? 'animate-clay-stop-work'
              : resolvedAnimate === 'celebrate'
                ? 'animate-clay-celebrate'
                : 'animate-clay-stop-idle';

  const frameToggleClass =
    resolvedAnimate === 'stride'
      ? 'animate-clay-stride-b'
      : resolvedAnimate === 'wave'
        ? 'animate-clay-wave-b'
        : resolvedAnimate === 'logo-pop'
          ? 'animate-clay-logo-frame-b'
          : 'animate-clay-frame-b';

  const blendClass = isDarkSurface
    ? '[mask-image:radial-gradient(closest-side,black_76%,transparent_100%)]'
    : 'mix-blend-multiply brightness-[1.03] contrast-[1.03] [mask-image:radial-gradient(closest-side,black_74%,transparent_100%)]';

  return (
    <figure className="flex flex-col items-center justify-center select-none shrink-0">
      {!imgFailed ? (
        asset.altFrameSrc ? (
          <div
            style={boxStyle}
            className={`relative pointer-events-none ${animClass} ${blendClass}`}
          >
            <img
              src={asset.src}
              alt={asset.alt}
              width={size}
              height={size}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 w-full h-full object-contain"
            />
            <img
              src={asset.altFrameSrc}
              alt=""
              aria-hidden="true"
              width={size}
              height={size}
              referrerPolicy="no-referrer"
              className={`absolute inset-0 w-full h-full object-contain ${frameToggleClass}`}
            />
          </div>
        ) : (
          <img
            src={asset.src}
            alt={asset.alt}
            width={size}
            height={size}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            style={boxStyle}
            className={`object-contain pointer-events-none ${animClass} ${blendClass}`}
          />
        )
      ) : (
        <div
          style={boxStyle}
          className="flex items-center justify-center text-xs font-medium text-slate-400"
          role="img"
          aria-label={asset.alt}
        >
          SHT Flow
        </div>
      )}
      {caption && (
        <figcaption
          className={`mt-2 text-xs font-medium text-center ${
            isDarkSurface ? 'text-blue-200/80' : 'text-slate-500'
          }`}
        >
          {caption}
        </figcaption>
      )}
    </figure>
  );
}

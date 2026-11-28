import { useEffect, useRef, useState } from 'react';
import { ClaymationScene } from './ClaymationScene';

interface ClayModuleTransitionProps {
  /** Changes whenever the user shifts from one module or page to another */
  transitionKey: string;
  /** 'container' covers the workspace content panel; 'viewport' covers the full screen */
  scope?: 'container' | 'viewport';
}

/**
 * Pure-emotion, zero-text real stop-motion claymation transition played when shifting
 * from one module or page to another. Renders strictly the claymation character in motion
 * with no text, labels, or cards.
 */
export function ClayModuleTransition({
  transitionKey,
  scope = 'container',
}: ClayModuleTransitionProps) {
  const prevKeyRef = useRef<string>(transitionKey);
  const [burstId, setBurstId] = useState<number>(0);

  useEffect(() => {
    if (prevKeyRef.current === transitionKey) return;
    prevKeyRef.current = transitionKey;

    const id = Date.now();
    setBurstId(id);
    const timer = window.setTimeout(() => {
      setBurstId((curr) => (curr === id ? 0 : curr));
    }, 760);

    return () => window.clearTimeout(timer);
  }, [transitionKey]);

  if (!burstId) return null;

  return (
    <div
      key={burstId}
      aria-hidden="true"
      data-testid="clay-module-transition"
      className={`${
        scope === 'viewport' ? 'fixed inset-0 z-[70]' : 'fixed inset-0 lg:left-[264px] z-40'
      } pointer-events-none flex items-center justify-center bg-white/80 backdrop-blur-[2px] animate-clay-shift-overlay`}
    >
      <div className="animate-clay-shift-glide">
        <ClaymationScene mode="shift-stride" size={200} surface="light" animate="stride" />
      </div>
    </div>
  );
}

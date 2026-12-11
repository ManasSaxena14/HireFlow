'use client';

import Lenis from 'lenis';
import { useEffect } from 'react';
import { afterLoad } from '@/lib/after-load';

/** Makes the mouse wheel glide on the landing page. People who ask for less motion skip it. */
export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Starts after the page has loaded, so its per-frame work never delays the first paint.
    let lenis: Lenis | undefined;
    const cancelStart = afterLoad(() => {
      lenis = new Lenis({ autoRaf: true, anchors: true, lerp: 0.09 });
    });
    return () => {
      cancelStart();
      lenis?.destroy();
    };
  }, []);
  return null;
}

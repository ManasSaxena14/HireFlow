/**
 * Runs `start` once the page has loaded and the browser has a quiet moment, so effects that
 * work on every frame never compete with the first paint and the page becoming usable.
 * Returns a function that cancels it, safe to call at any point.
 */
export function afterLoad(start: () => void): () => void {
  let cancelled = false;
  let idle = 0;
  let timer = 0;
  const run = () => {
    if (!cancelled) start();
  };
  const whenIdle = () => {
    if (cancelled) return;
    // Older Safari has no idle callback, so a short wait stands in for it.
    if (typeof window.requestIdleCallback === 'function') {
      idle = window.requestIdleCallback(run, { timeout: 2000 });
    } else {
      timer = window.setTimeout(run, 300);
    }
  };
  if (document.readyState === 'complete') whenIdle();
  else window.addEventListener('load', whenIdle, { once: true });
  return () => {
    cancelled = true;
    window.removeEventListener('load', whenIdle);
    if (idle) window.cancelIdleCallback(idle);
    window.clearTimeout(timer);
  };
}

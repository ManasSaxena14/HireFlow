'use client';

import { CircleCheck, LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { onServerWaking, type ServerNote } from '@/lib/api';

/** How long the "ready" note stays after the server has woken. */
const READY_NOTE_MS = 3500;

/**
 * On a free host the server sleeps when nobody uses it. The root layout starts waking it as
 * soon as any page opens. If someone still has to wait for it, this says the server is
 * starting, and then briefly that it is ready. When the server is already awake, it shows
 * nothing at all.
 */
export function WakingNote() {
  const [note, setNote] = useState<ServerNote>('none');

  useEffect(() => {
    let hideReady: ReturnType<typeof setTimeout> | undefined;
    const stop = onServerWaking((next) => {
      clearTimeout(hideReady);
      setNote(next);
      if (next === 'ready') hideReady = setTimeout(() => setNote('none'), READY_NOTE_MS);
    });
    return () => {
      clearTimeout(hideReady);
      stop();
    };
  }, []);

  // The live region stays on the page, so screen readers announce each change.
  return (
    <div role="status" aria-live="polite">
      {note !== 'none' && (
        <div
          key={note}
          className="animate-fade-up fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line-strong bg-raised px-4 py-3 text-sm shadow-lg"
        >
          {note === 'waking' ? (
            <>
              <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin text-accent" />
              <span>
                <span className="font-semibold">Starting the server.</span>{' '}
                <span className="text-muted">
                  It was resting, and waking can take up to a minute.
                </span>
              </span>
            </>
          ) : (
            <>
              <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
              <span>
                <span className="font-semibold">The server is ready.</span>{' '}
                <span className="text-muted">Thanks for waiting.</span>
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

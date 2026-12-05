'use client';

import { clsx } from 'clsx';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';

type Tone = 'neutral' | 'error';

interface Toast {
  id: number;
  message: string;
  tone: Tone;
}

const ToastContext = createContext<((message: string, tone?: Tone) => void) | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const show = useCallback((message: string, tone: Tone = 'neutral') => {
    const id = nextId.current++;
    setToasts((current) => [...current, { id, message, tone }]);
    setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), 4500);
  }, []);

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2"
      >
        {toasts.map((toast) => (
          <p
            key={toast.id}
            className={clsx(
              'animate-toast-in flex max-w-sm items-center gap-3 rounded-xl border bg-overlay/95 py-3 pr-4 pl-3.5 text-sm font-medium shadow-[var(--shadow-float)] backdrop-blur-md',
              toast.tone === 'error'
                ? 'border-danger/40 text-danger'
                : 'border-line-strong text-fg',
            )}
          >
            <span
              aria-hidden
              className={clsx(
                'station [box-shadow:none]',
                toast.tone === 'error' ? 'text-danger' : 'station-live text-accent',
              )}
            />
            {toast.message}
          </p>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const show = useContext(ToastContext);
  if (!show) throw new Error('useToast must be used inside ToastProvider');
  return show;
}

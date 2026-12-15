import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, JetBrains_Mono, Schibsted_Grotesk } from 'next/font/google';
import type { ReactNode } from 'react';
import { PointerGlow } from '@/components/pointer-glow';
import { WakingNote } from '@/components/waking-note';
import { SITE_URL } from '@/lib/site-url';
import './globals.css';

const schibsted = Schibsted_Grotesk({ subsets: ['latin'], variable: '--font-schibsted' });
const bricolage = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-bricolage' });
const jetbrains = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains' });

const WAKE_BACKEND = `(function () {
  var last = 0;
  function wake() {
    last = Date.now();
    window.__hireflowWake = fetch('/api/v1/ready');
    window.__hireflowWake
      .then(function (response) {
        if (response.ok) window.__hireflowAwakeAt = Date.now();
      })
      .catch(function () {});
  }
  wake();
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && Date.now() - last > 600000) wake();
  });
})();`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'HireFlow', template: '%s | HireFlow' },
  description: 'Two-sided hiring platform',
};

export const viewport: Viewport = { themeColor: '#131518', colorScheme: 'dark' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${schibsted.variable} ${bricolage.variable} ${jetbrains.variable}`}>
      <head>
        {/*
          Nothing keeps the free backend awake around the clock. Instead, this wakes it, and the
          database with it, the moment someone opens any page, before the app's code has loaded,
          so it is already starting while the person reads. If they come back to the tab after
          10 minutes or more, it asks again, since the backend may have gone back to sleep.
        */}
        {/*
          The browser starts this request as soon as it sees the page, without waiting for the
          stylesheets above the script. The script's first ask then reuses it.
        */}
        <link rel="preload" href="/api/v1/ready" as="fetch" crossOrigin="anonymous" />
        <script dangerouslySetInnerHTML={{ __html: WAKE_BACKEND }} />
      </head>
      <body>
        <PointerGlow />
        {children}
        <WakingNote />
      </body>
    </html>
  );
}

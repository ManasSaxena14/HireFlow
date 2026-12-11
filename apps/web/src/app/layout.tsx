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
          Starts waking the backend the moment a page arrives, before the app's code has loaded,
          so a sleeping free server is already starting while the person reads.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: "fetch('/api/v1/ready',{cache:'no-store'}).catch(function(){})",
          }}
        />
      </head>
      <body>
        <PointerGlow />
        {children}
        <WakingNote />
      </body>
    </html>
  );
}

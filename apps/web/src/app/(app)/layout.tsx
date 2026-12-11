import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';

/**
 * Every page except the landing page: they sign in, load data and show toasts. The landing page
 * sits outside this group, so it loads none of that code. Its links into the group are set
 * not to prefetch, so the code is not fetched in the background while the landing page loads.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return <Providers>{children}</Providers>;
}

'use client';

import { clsx } from 'clsx';
import {
  Bell,
  BellPlus,
  CalendarDays,
  Building2,
  Dumbbell,
  FileText,
  KanbanSquare,
  LogOut,
  type LucideIcon,
  Menu,
  Search,
  Settings,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useNotifications } from '@/lib/tracker';
import { LiveUpdates } from './live-updates';
import { Logo } from './logo';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Job search',
    items: [
      { href: '/app/tracker', label: 'Job board', icon: KanbanSquare },
      { href: '/app/feed', label: 'Find jobs', icon: Search },
      { href: '/app/alerts', label: 'Job alerts', icon: BellPlus },
      { href: '/app/resumes', label: 'Resumes', icon: FileText },
      { href: '/app/prep', label: 'Practice', icon: Dumbbell },
      { href: '/app/interviews', label: 'Interviews', icon: CalendarDays },
    ],
  },
  { title: 'Teams', items: [{ href: '/company', label: 'Hiring', icon: Building2 }] },
  {
    title: 'You',
    items: [
      { href: '/app/notifications', label: 'Notifications', icon: Bell },
      { href: '/app/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const NAV = NAV_GROUPS.flatMap((group) => group.items);

/**
 * The links hang off one thin rail, like stops on a line. The current page is the lit stop,
 * and a soft highlight slides to it.
 */
function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { data: notifications } = useNotifications();
  const unread = notifications?.unreadCount ?? 0;
  const activeHref = NAV.find(({ href }) => pathname.startsWith(href))?.href;
  const listRef = useRef<HTMLDivElement>(null);
  const [marker, setMarker] = useState<{ top: number; height: number } | null>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    // Measure again whenever the list changes size: it may mount hidden (the desktop rail on a
    // small screen) and only get a real layout later, or move when the fonts arrive.
    const measure = () => {
      const link = activeHref
        ? list.querySelector<HTMLElement>(`[data-href="${activeHref}"]`)
        : null;
      setMarker(
        link && link.offsetHeight > 0 ? { top: link.offsetTop, height: link.offsetHeight } : null,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [activeHref]);

  return (
    <div ref={listRef} className="relative">
      <span aria-hidden className="absolute top-3 bottom-3 left-[21px] w-px bg-line" />
      {marker && (
        <span
          aria-hidden
          className="absolute inset-x-0 rounded-xl bg-raised shadow-[0_0_0_1px_var(--color-line),inset_0_1px_0_rgb(255_255_255/0.04)] transition-[transform,height] duration-500 ease-[var(--ease-out)]"
          style={{ transform: `translateY(${marker.top}px)`, height: marker.height }}
        />
      )}
      {NAV_GROUPS.map((group, groupIndex) => (
        <div key={group.title} className={clsx(groupIndex > 0 && 'mt-5')}>
          <p className="eyebrow relative mb-1.5 bg-sunken py-1 pl-[38px]">{group.title}</p>
          <ul className="space-y-0.5">
            {group.items.map(({ href, label, icon: Icon }) => {
              const active = href === activeHref;
              const isBell = href === '/app/notifications';
              return (
                <li key={href} className="relative" data-href={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={clsx(
                      'press group/nav relative flex h-10 items-center gap-3 rounded-xl pr-3 pl-[15px] text-[14px] font-medium',
                      active ? 'text-fg' : 'text-muted hover:text-fg',
                    )}
                  >
                    <span
                      aria-hidden
                      className={clsx(
                        'station size-[13px] border-[3px] border-sunken transition-colors duration-300',
                        active
                          ? 'station-live bg-accent text-accent'
                          : 'bg-rail text-rail group-hover/nav:bg-muted',
                      )}
                      style={{ boxShadow: 'none' }}
                    />
                    <Icon
                      aria-hidden
                      strokeWidth={active ? 2.25 : 1.75}
                      className={clsx(
                        'size-[18px] transition-colors',
                        active ? 'text-accent' : 'text-subtle group-hover/nav:text-fg',
                        isBell && unread > 0 && 'animate-ring',
                      )}
                    />
                    {label}
                    {isBell && unread > 0 && (
                      <span
                        key={unread}
                        className="animate-pop ml-auto rounded-full bg-accent px-1.5 py-px font-mono text-[11px] font-semibold text-on-accent tabular-nums"
                      >
                        {unread}
                        <span className="sr-only"> unread</span>
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function UserBlock() {
  const { profile, signOut } = useAuth();
  const router = useRouter();
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-canvas/60 p-2">
      <span
        aria-hidden
        className="font-display grid size-9 shrink-0 place-items-center rounded-[10px] bg-accent-soft text-base font-semibold text-accent shadow-[inset_0_0_0_1px_rgb(255_75_50/0.25)]"
      >
        {profile?.fullName.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold">{profile?.fullName}</p>
        <p className="truncate text-xs text-subtle">{profile?.email}</p>
      </div>
      <button
        type="button"
        aria-label="Sign out"
        title="Sign out"
        onClick={() => signOut().then(() => router.replace('/login'))}
        className="press grid size-9 shrink-0 place-items-center rounded-control text-subtle hover:bg-raised hover:text-fg"
      >
        <LogOut aria-hidden className="size-4" />
      </button>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: KeyboardEvent) => event.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menuOpen]);

  return (
    <div className="min-h-dvh lg:grid lg:h-dvh lg:grid-cols-[256px_minmax(0,1fr)]">
      <LiveUpdates />
      <aside className="hidden h-dvh flex-col border-r border-line bg-sunken px-3 pt-5 pb-3 lg:flex">
        <Link href="/app" className="press mb-7 self-start rounded-control px-2.5 py-1 text-xl">
          <Logo />
        </Link>
        <nav aria-label="Main" className="-mr-1 flex-1 overflow-y-auto pr-1">
          <NavLinks />
        </nav>
        <UserBlock />
      </aside>

      <header className="sticky top-0 z-30 flex h-15 items-center justify-between border-b border-line bg-sunken/85 px-4 backdrop-blur-xl lg:hidden">
        <Link href="/app" className="text-lg">
          <Logo />
        </Link>
        <button
          type="button"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
          className="press grid size-10 place-items-center rounded-control text-muted hover:bg-raised hover:text-fg"
        >
          {menuOpen ? (
            <X aria-hidden className="animate-pop-in size-5" />
          ) : (
            <Menu aria-hidden className="size-5" />
          )}
        </button>
      </header>

      {menuOpen && (
        <div className="animate-page fixed inset-x-0 top-15 bottom-0 z-30 flex flex-col overflow-y-auto bg-sunken px-3 pt-4 pb-3 lg:hidden">
          <nav aria-label="Main" className="flex-1">
            <NavLinks onNavigate={() => setMenuOpen(false)} />
          </nav>
          <UserBlock />
        </div>
      )}

      <main className="relative min-w-0 overflow-x-hidden lg:h-dvh lg:overflow-y-auto">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[28rem] overflow-hidden"
        >
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/40 to-transparent" />
          <div className="orb animate-drift absolute -top-80 left-1/2 size-[48rem] -translate-x-1/2 text-accent/[0.07]" />
        </div>
        <div className="relative lg:h-full">{children}</div>
      </main>
    </div>
  );
}

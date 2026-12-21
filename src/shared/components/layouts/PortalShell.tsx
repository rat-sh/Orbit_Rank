'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { LogOut, Menu, X } from 'lucide-react';
import { ThemeToggle } from '@/shared/components/ui/ThemeToggle';

export type PortalNavItem = {
  id: string;
  label: string;
  href?: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  disabled?: boolean;
};

export type PortalNavGroup = {
  label: string;
  items: PortalNavItem[];
};

function isActive(pathname: string, href: string | undefined, homeHref: string) {
  if (!href) return false;
  if (href === homeHref) return pathname === homeHref;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function OrbitMark({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-display text-[22px] font-semibold tracking-tight text-current ${className}`}>
      <i className="block h-[22px] w-[22px] rounded-full border-[3px] border-current" aria-hidden="true" />
      Orbit
    </span>
  );
}

export function PortalShell({
  homeHref,
  groups,
  pathname,
  userName,
  userMeta,
  profileHref,
  onSignOut,
  children,
}: {
  homeHref: string;
  groups: PortalNavGroup[];
  pathname: string;
  userName: string;
  userMeta: string;
  profileHref?: string;
  onSignOut: () => void;
  children: React.ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isTeacher = groups.some((group) => group.label.toLowerCase() === 'teach');
  const active = groups.flatMap((group) => group.items).find((item) => isActive(pathname, item.href, homeHref));
  const initials = userName.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'O';

  useEffect(() => {
    if (!drawerOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [drawerOpen]);

  return (
    <div className="orbit-shell" data-portal={isTeacher ? 'teacher' : 'student'} style={{ '--orbit-sidebar-width': isTeacher ? '236px' : '248px' } as React.CSSProperties}>
      <aside id="orbit-primary-navigation" className="orbit-shell__sidebar" data-open={drawerOpen} aria-label="Primary navigation">
        <div className="mb-2 flex items-center px-2">
          <OrbitMark />
          <button type="button" className="ml-auto grid h-9 w-9 place-items-center rounded-lg text-orbit-muted hover:bg-orbit-bg min-[901px]:hidden" onClick={() => setDrawerOpen(false)} aria-label="Close navigation">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto" aria-label="Portal">
          {groups.map((group) => (
            <section key={group.label}>
              <h2 className="orbit-shell__group-label">{group.label}</h2>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const current = isActive(pathname, item.href, homeHref);
                  const content = <>
                    <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.badge && <span className="rounded-full bg-orbit-saf-bg px-2 py-0.5 text-[11px] font-semibold text-orbit-saf-ink">{item.badge}</span>}
                  </>;

                  return item.href && !item.disabled ? (
                    <Link key={item.id} href={item.href} onClick={() => setDrawerOpen(false)} className="orbit-shell__nav-link" aria-current={current ? 'page' : undefined}>
                      {content}
                    </Link>
                  ) : (
                    <button key={item.id} type="button" className="orbit-shell__nav-link w-full text-left" disabled aria-disabled="true" title="Not available yet">
                      {content}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </nav>

        <div className="mt-3 space-y-2 border-t border-orbit-line/70 pt-3">
          <ThemeToggle />
          {profileHref ? (
            <Link href={profileHref} className="flex min-w-0 items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-orbit-pine-bg/60">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-orbit-sage-bg text-xs font-semibold text-orbit-sage-ink" aria-hidden="true">{initials}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-orbit-ink">{userName}</span>
                <span className="block truncate text-xs text-orbit-muted">{userMeta}</span>
              </span>
            </Link>
          ) : (
            <div className="flex min-w-0 items-center gap-2.5 rounded-lg px-2 py-2">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-orbit-sage-bg text-xs font-semibold text-orbit-sage-ink" aria-hidden="true">{initials}</span>
              <span className="min-w-0"><span className="block truncate text-sm font-medium text-orbit-ink">{userName}</span><span className="block truncate text-xs text-orbit-muted">{userMeta}</span></span>
            </div>
          )}
          <button type="button" onClick={onSignOut} className="flex min-h-9 w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-sm text-orbit-clay-ink transition-colors hover:bg-orbit-clay-bg">
            <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
          </button>
        </div>
      </aside>

      {drawerOpen && <button type="button" className="orbit-shell__overlay min-[901px]:hidden" aria-label="Close navigation" onClick={() => setDrawerOpen(false)} />}

      <div className="orbit-shell__main">
        <header className="orbit-shell__mobile-header min-[901px]:hidden">
          <button type="button" onClick={() => setDrawerOpen(true)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-orbit-bg" aria-label="Open navigation" aria-controls="orbit-primary-navigation" aria-expanded={drawerOpen}>
            <Menu className="h-5 w-5" />
          </button>
          <span className="max-w-[60vw] truncate text-sm font-semibold text-orbit-ink">{active?.label ?? 'Orbit'}</span>
          <span className="w-9" aria-hidden="true" />
        </header>
        <main className="orbit-shell__content">{children}</main>
      </div>
    </div>
  );
}

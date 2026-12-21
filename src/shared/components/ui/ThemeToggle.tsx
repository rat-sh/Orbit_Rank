'use client';

import { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';

/**
 * ThemeToggle
 *
 * Reads/writes the `data-theme` attribute on <html> and persists to localStorage.
 * Defaults to the prototype's light theme, then honors the user's saved preference.
 */
export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const task = window.setTimeout(() => {
      const saved = localStorage.getItem('theme');
      const isDark = saved === 'dark';

      setDark(isDark);
      document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    }, 0);
    return () => window.clearTimeout(task);
  }, []);

  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.setAttribute('data-theme', next ? 'dark' : 'light');
    localStorage.setItem('theme', next ? 'dark' : 'light');
  };

  return (
    <button
      type="button"
      onClick={toggle}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={dark}
      className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-orbit-muted transition-colors hover:bg-orbit-bg hover:text-orbit-ink"
    >
      {dark
        ? <Sun className="h-4 w-4 shrink-0 text-orbit-saf-ink" />
        : <Moon className="h-4 w-4 shrink-0 text-orbit-pine" />}
      {dark ? 'Light Mode' : 'Dark Mode'}
    </button>
  );
}

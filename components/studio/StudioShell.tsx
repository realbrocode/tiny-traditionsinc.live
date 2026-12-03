import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '../ui/Logo';

/** Page frame for the studio: logo, a way back, then cream cards on the night sky. */
export function StudioShell({ title, lede, back, children }: { title: ReactNode; lede?: ReactNode; back?: { href: string; label: string }; children: ReactNode }) {
  return (
    <div className="studio">
      <header className="host-header studio-header">
        <Logo />
        <nav className="studio-nav" aria-label="Studio">
          {back && <Link className="pill-btn" href={back.href}>{back.label}</Link>}
        </nav>
      </header>
      <main className="studio-main">
        <div className="studio-title">
          <span className="sticker">Make it yours</span>
          <h1>{title}</h1>
          {lede && <p className="lede">{lede}</p>}
        </div>
        {children}
      </main>
    </div>
  );
}

/** One cream section card. */
export function StudioCard({ id, title, hint, children, className = '' }: { id?: string; title: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={`tt-card studio-card ${className}`} aria-labelledby={id ? `${id}-h` : undefined}>
      <h2 id={id ? `${id}-h` : undefined}>{title}</h2>
      {hint && <p className="studio-hint">{hint}</p>}
      {children}
    </section>
  );
}

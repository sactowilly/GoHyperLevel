import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { useSession } from '../session';
import { navigate, useRoute } from '../ui';
import { journeyStatus, toursForPath, tourById } from './catalog';
import { accessOf, startTour } from './engine';
import { FIRST_TOUR } from './learn';
import { useAcademy } from './progress';
import type { Tour } from './types';

/** The help menu shows tours for the current page, a resume action, and a link to the Academy. */
export function HelpButton() {
  const session = useSession();
  const route = useRoute();
  const academy = useAcademy();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const access = accessOf(session);
  const path = route.join('/') || (session.user.role === 'admin' ? 'agency' : 'dashboard');
  const tours = toursForPath(path, access).slice(0, 5);
  const progress = academy?.tours ?? {};
  const active = academy?.active ? tourById(academy.active.tour) : undefined;
  const journey = journeyStatus(progress, access);
  // Offer the introductory tour until it is complete or already listed for this page.
  const first = !progress[FIRST_TOUR]?.done && !tours.some((t) => t.id === FIRST_TOUR) ? tourById(FIRST_TOUR) : undefined;

  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', off);
    window.addEventListener('keydown', esc);
    return () => (document.removeEventListener('mousedown', off), window.removeEventListener('keydown', esc));
  }, [open]);

  const begin = (t: Tour, step = 0) => {
    setOpen(false);
    startTour(t.id, step);
  };
  const resumeStep = (t: Tour) => {
    const p = progress[t.id];
    return p && !p.done && p.step > 0 && p.step < p.total - 1 ? p.step : 0;
  };

  return (
    <div className="help-wrap" ref={ref}>
      <button className="btn secondary small help-btn" data-tour="help" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Help and tours" title="Help and guided tours for this page">
        <Icon name="help" size={16} />
      </button>
      {open && (
        <div className="help-pop" role="dialog" aria-label="Help">
          <div className="help-head">
            <strong>Help for this page</strong>
            <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close">
              ✕
            </button>
          </div>
          {active && (
            <button className="help-row resume" onClick={() => begin(active, academy!.active!.step)}>
              <Icon name="play" size={15} />
              <span className="grow">
                Resume: {active.title}
                <small>Step {academy!.active!.step + 1}</small>
              </span>
            </button>
          )}
          {first && (
            <button className="help-row" onClick={() => begin(first, resumeStep(first))} data-tour="help-first-tour">
              <Icon name="academy" size={15} />
              <span className="grow">
                Get started in 10 minutes
                <small>{first.title} · about {first.minutes} min</small>
              </span>
              <Icon name="play" size={14} className="ico muted" />
            </button>
          )}
          {tours.length ? (
            tours.map((t) => (
              <button key={t.id} className="help-row" onClick={() => begin(t, resumeStep(t))}>
                <Icon name={t.icon} size={15} />
                <span className="grow">
                  {t.title}
                  <small>
                    {t.steps.length} steps · about {t.minutes} min{progress[t.id]?.done ? ' · ✓ complete' : resumeStep(t) ? ' · in progress' : ''}
                  </small>
                </span>
                <Icon name="play" size={14} className="ico muted" />
              </button>
            ))
          ) : (
            <p className="muted small" style={{ margin: '6px 10px' }}>
              There is no tour for this page. Browse all tours in the Academy.
            </p>
          )}
          {journey.next && (
            <button className="help-row" onClick={() => begin(journey.next!, resumeStep(journey.next!))}>
              <Icon name="trophy" size={15} />
              <span className="grow">
                Taking over the company
                <small>
                  {journey.done}/{journey.total} chapters · next: {journey.next.title}
                </small>
              </span>
            </button>
          )}
          <a
            className="help-all"
            href="/app/academy"
            onClick={(e) => {
              e.preventDefault();
              setOpen(false);
              navigate('academy');
            }}
          >
            All Academy tours →
          </a>
        </div>
      )}
    </div>
  );
}

/** A clear hint while you are in the practice sub-account. */
export function SandboxBanner() {
  const t = useT('onboarding');
  const session = useSession();
  const academy = useAcademy();
  if (!academy?.sandbox || academy.sandbox.id !== session.locationId) return null;
  return (
    <div className="sandbox-banner" data-tour="sandbox-banner">
      <Icon name="academy" size={16} />
      <span className="grow">
        <strong>{t('Übungs-Firma:')}</strong> {t('Hier ist alles erfunden – probier ruhig alles aus.')}<span className="sb-more"> {t('E-Mails und SMS werden nur gespeichert, nie verschickt.')}</span>
      </span>
      <a
        href="/app/academy"
        onClick={(e) => {
          e.preventDefault();
          navigate('academy');
        }}
      >
        {t('Zur Akademie')}
      </a>
    </div>
  );
}

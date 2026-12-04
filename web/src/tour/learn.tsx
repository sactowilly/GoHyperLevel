import { Icon } from '../icons';

/**
 * Learn links in empty states, page heads, the demo banner, and the start page. They start the
 * tour that fits the page (or a given one) and load the tour engine only on click, so this file stays in the first download
 * without pulling the catalog in. Without a tour for the page the link opens the academy.
 */

/** The first tour in the Academy, Finding your way around. */
export const FIRST_TOUR = 'start-basics';

const curPath = () => location.pathname.replace(/^\/app\/?/, '').replace(/\/+$/, '');

/** Start a tour by id, or the tour of a page (`contacts`, `settings/telephony` …; default: the open page). */
export function learn(tourOrPath?: string) {
  void import('./engine').then((m) => m.learnHere(tourOrPath ?? curPath()));
}

const LABELS = { tour: 'Start the tour', learn: 'Learn', guided: 'Start guided tour', academy: 'Start the Academy' } as const;

export function LearnLink({ tour, label = 'tour', className = 'btn small secondary' }: { tour?: string; label?: keyof typeof LABELS; className?: string }) {
  return (
    <button type="button" className={`${className} learn-link`} data-tour="learn" onClick={() => learn(tour)} title="Take a guided tour of this area">
      <Icon name="academy" size={14} /> {LABELS[label]}
    </button>
  );
}

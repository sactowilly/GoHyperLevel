import { setLocale, type Namespace } from './index';
import { DEFAULT_LOCALE } from './registry';

/**
 * Prepare the English catalogs required to render the next screen. Legacy profile and device preferences have no effect.
 */

export function startSignedIn(_user: { lang?: unknown }, also: Namespace[] = []): Promise<void> {
  return startSignedOut(also);
}

export function startSignedOut(also: Namespace[] = []): Promise<void> {
  return setLocale(DEFAULT_LOCALE, { remember: false, also });
}

import type { Module } from '../core/app.js';
import { bad } from '../core/http.js';

/**
 * English is the application language for every client. The existing API routes report that policy and retain
 * the nullable profile preference for API compatibility.
 *
 *   GET /api/language          public – { lang: 'en', locales: ['en'] }
 *   GET /api/me/language       user   – { lang: 'en' | null, auto: 'en', locales: ['en'] }
 *   PUT /api/me/language       user   – { lang: 'en' | null }
 */

export const UI_LOCALES = ['en'] as const;
export type UiLocale = (typeof UI_LOCALES)[number];
const DEFAULT = UI_LOCALES[0];
const isUiLocale = (v: unknown): v is UiLocale => v === DEFAULT;

export function pickLocale(_header: string | string[] | undefined): UiLocale {
  return DEFAULT;
}

export const languageModule: Module = {
  name: 'language',
  migrations: [['001-user-lang', `ALTER TABLE users ADD COLUMN lang TEXT;`]],
  register(app) {
    const { router, db } = app;
    const saved = (userId: string): UiLocale | null => {
      const v = db.get<{ lang: string | null }>('SELECT lang FROM users WHERE id = ?', userId)?.lang;
      return isUiLocale(v) ? v : null;
    };

    // Retain the locale field for clients that already read it.
    app.services.meFields = [...(app.services.meFields ?? []), (user: { id: string }) => ({ lang: saved(user.id) })];

    router.get('/api/language', 'public', (ctx) => ({ lang: pickLocale(ctx.req.headers['accept-language']), locales: UI_LOCALES }));

    router.get('/api/me/language', 'user', (ctx) => ({ lang: saved(ctx.user!.id), auto: pickLocale(ctx.req.headers['accept-language']), locales: UI_LOCALES }));

    router.put('/api/me/language', 'user', (ctx) => {
      const lang = ctx.body?.lang ?? null;
      if (lang !== null && !isUiLocale(lang)) throw bad(`Unknown language. Allowed: ${UI_LOCALES.join(', ')}`);
      db.run('UPDATE users SET lang = ? WHERE id = ?', lang, ctx.user!.id);
      return { lang };
    });
  },
};

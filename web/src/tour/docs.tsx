import { useEffect } from 'react';
import { api } from '../api';
import { useLocale, useT } from '../i18n';
import { Icon } from '../icons';
import { useSession } from '../session';
import { Empty, Link, PageHead, Spinner, useLoad } from '../ui';
import { handbookMarkdown } from './handbook';
import { Markdown } from './markdown';

// Old links keep their document names and fragments. Resolve them to the headings in the English copies.
const ENGLISH_ANCHORS = new Map([
  ['README#ab-tests-order-bumps--upsells', 'features'],
  ['README#als-agentur', 'features'], // i18n-ignore (legacy URL fragment)
  ['README#backup', 'documentation'],
  ['README#blog--kurse', 'features'],
  ['README#community', 'features'],
  ['README#eigene-domains', 'features'],
  ['README#funktionen', 'features'],
  ['README#kostenlos-e-mails--sms-senden', 'features'], // i18n-ignore (legacy URL fragment)
  ['bug-reports#fehler-melden', 'reporting-a-bug'],
  ['bug-reports#report-a-bug', 'reporting-a-bug'],
  ['handbook#kapitel-1-zugang--sicherheit', 'chapter-1-access--security'],
  ['handbook#kapitel-4-kunden--projekte', 'chapter-4-clients--projects'],
  ['handbook#chapter-4-customers--projects', 'chapter-4-clients--projects'],
  ['handbook#kapitel-13-betrieb', 'chapter-13-operations'],
  ['helpdesk#wissensdatenbank--hilfe-center', 'knowledge-base--help-center'],
  ['helpdesk#zufriedenheit-csat--nps', 'satisfaction-csat--nps'],
  ['integrations#eingehende-webhooks', 'inbound-webhooks'],
  ['integrations#lexware-office-sevdesk-live-sync', 'lexware-office-and-sevdesk-live-sync'],
  ['integrations#lexware-office-und-sevdesk-live-sync', 'lexware-office-and-sevdesk-live-sync'],
  ['objects#eigene-objekte', 'custom-objects'],
  ['objects#eigenschaften', 'properties'],
  ['objects#firmen', 'companies'],
  ['self-hosting#google--microsoft-verbinden-oauth', 'connect-google--microsoft-oauth'],
  ['self-hosting#google--microsoft-oauth', 'connect-google--microsoft-oauth'],
  ['self-hosting#google-bewertungen', 'google-reviews'],
  ['self-hosting#ki-telefonagent', 'ai-phone-agent'],
  ['self-hosting#supabase-spiegel', 'supabase-mirror'],
  ['self-hosting#telefonie-twilio', 'telephony-twilio'],
  ['self-hosting#twilio-telephony', 'telephony-twilio'],
  ['sites#der-editor', 'the-editor'],
  ['sites#inhalte-cms', 'content-cms'],
  ['stripe#kauf-links', 'buy-links'],
  ['werkstatt#so-testest-du-die-werkstatt', 'how-to-test-the-workshop'],
]);

export const englishDocAnchor = (page: string, anchor: string): string => ENGLISH_ANCHORS.get(`${page}#${anchor}`) ?? anchor;

/** Scrolls to `#anchor` once the document is on screen. */
function useAnchor(ready: boolean, page: string) {
  useEffect(() => {
    if (!ready) return;
    const id = englishDocAnchor(page, decodeURIComponent(location.hash.slice(1)));
    if (!id) return window.scrollTo(0, 0);
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 60);
    return () => clearTimeout(t);
  }, [ready, page]);
}

/** Read the English documentation in the app, including through old `.de` links. */
export function DocViewer({ name }: { name: string }) {
  const t = useT('academy');
  const page = name.replace(/\.de$/, '');
  const doc = useLoad(() => api.get<{ name: string; title: string; markdown: string }>(`/api/academy/docs/${encodeURIComponent(page)}`), [page]);
  useAnchor(!!doc.data && !doc.loading, page);
  return (
    <div className="doc-view">
      <PageHead title={doc.data?.title ?? t('Anleitung')} sub={<Link to="academy">{t('← Akademie')}</Link>}>
        <button className="btn secondary" onClick={() => window.print()}>
          <Icon name="printer" size={15} /> {t('Drucken / PDF')}
        </button>
      </PageHead>
      {doc.error ? <Empty>{doc.error}</Empty> : !doc.data ? <Spinner /> : <div className="card doc-card"><Markdown text={doc.data.markdown} /></div>}
    </div>
  );
}

/** The complete tour guide as a printable handbook. */
export function Handbook() {
  const t = useT('academy');
  const session = useSession();
  const locale = useLocale();
  useAnchor(true, 'handbook');
  return (
    <div className="doc-view handbook" data-tour="handbook">
      <PageHead title={t('Handbuch')} sub={<Link to="academy">{t('← Akademie')}</Link>}>
        <button className="btn" data-tour="handbook-print" onClick={() => window.print()}>
          <Icon name="printer" size={15} /> {t('Drucken / als PDF speichern')}
        </button>
      </PageHead>
      <p className="muted no-print">{t('Tipp: Im Druckdialog „Als PDF speichern“ wählen – dann hast du das Handbuch als Datei. Die Markdown-Fassung liegt im Code unter docs/handbook.de.md (Englisch: docs/handbook.md).')}</p>
      <div className="card doc-card">
        <Markdown text={handbookMarkdown(session.branding.name || 'HyperLevel', locale)} />
      </div>
    </div>
  );
}

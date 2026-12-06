import { Link } from '../ui';

/** A small card on the Settings tabs that points to the Umzug assistant and the delivery check (both are lazy pages of their own). */
export function UmzugPointer({ kind }: { kind: 'umzug' | 'deliverability' }) {
  return kind === 'umzug' ? (
    <div className="card notice-card" data-tour="umzug-pointer">
      <strong>Switching from Mailchimp, Klaviyo, Zendesk, Salesforce, monday.com, Notion, Typeform, Calendly, sevDesk, or another tool?</strong>
      <p className="muted">The migration assistant imports contacts, deals, tickets, projects, wiki pages, forms, appointments, and more using an API key or export file, with preview, dry run, and undo.</p>
      <Link to="settings/umzug" className="btn secondary">
        Open migration assistant
      </Link>
    </div>
  ) : (
    <div className="card notice-card" data-tour="deliverability-pointer">
      <strong>Are your emails getting through?</strong>
      <p className="muted">Check SPF, DKIM, and DMARC for your sending domain, then copy any missing DNS records.</p>
      <Link to="settings/deliverability" className="btn secondary">
        Check email delivery
      </Link>
    </div>
  );
}

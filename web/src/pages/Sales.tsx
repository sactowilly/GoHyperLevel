import { PageHead, Tabs, navigate } from '../ui';
import { SalesAccess } from './SalesAccess';
import { SalesDupes } from './SalesDupes';
import { SalesQuotas } from './SalesQuotas';
import { SalesQuotes } from './SalesQuotes';
import { SalesSequences } from './SalesSequences';
import './sales.css';

/**
 * Sales (docs/sales.md): sequences from your own mailbox, quotes from a deal, quotas and leaderboard, duplicate review,
 * and record access by team. Deal line items and meeting notes are available on each opportunity.
 */

const TABS: [string, string][] = [
  ['sequenzen', 'Sequences'],
  ['angebote', "Quotes"],
  ['quoten', 'Quotas & leaderboard'],
  ['dubletten', 'Duplicates'],
  ['zugriff', 'Access & teams'],
];

export function Sales({ tab }: { tab?: string }) {
  const cur = TABS.some(([k]) => k === tab) ? tab! : 'sequenzen';
  return (
    <div className="sales" data-tour="sales-page">
      <PageHead title="Sales" sub="Sequences, quotes, quotas, duplicates, and record access" />
      <Tabs tabs={TABS} value={cur} onChange={(v) => navigate(`sales/${v}`)} />
      <div style={{ marginTop: 14 }}>
        {cur === 'sequenzen' && <SalesSequences />}
        {cur === 'angebote' && <SalesQuotes />}
        {cur === 'quoten' && <SalesQuotas />}
        {cur === 'dubletten' && <SalesDupes />}
        {cur === 'zugriff' && <SalesAccess />}
      </div>
    </div>
  );
}

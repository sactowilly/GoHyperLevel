import type { Tour } from '../types';

/** SEPA without a payment provider: mandates, collection runs, returns and transfer files (web/src/pages/Sepa.tsx, SepaRuns.tsx). */
export const SEPA_TOURS: Tour[] = [
  {
    id: 'sepa',
    title: "SEPA: direct debit without a payment provider",
    summary: "Collect mandates, collect open invoices by direct debit, record returned debits and create credit transfer files for suppliers.",
    icon: 'bank',
    group: 'revenue',
    perm: 'payments',
    minutes: 7,
    routes: ['sepa'],
    keywords: 'SEPA direct debit mandate creditor ID advance notice pain.008 pain.001 returned debit credit transfer bank debit collection',
    learned: [
      'Set the creditor ID and advance notice period',
      'Record paper mandates or collect them online with proof',
      'Create a debit run with a preview, submit it, and upload the return file',
      'Record paid and returned debits so invoices are updated',
      'Create a credit transfer file for supplier invoices',
    ],
    docs: { label: 'SEPA', file: 'sepa' },
    steps: [
      { title: 'SEPA', route: 'sepa', target: 'nav-sepa', text: 'Collect open invoices by **direct debit** using your own mandates, without Stripe. HyperLevel creates a file for you to upload through online banking; it never connects to your bank.' },
      { title: 'Overview', target: 'sepa-stats', text: 'Review active mandates, invoices ready to collect, runs at the bank, and recent returned debits.' },
      { title: 'Start with settings', target: 'tab-settings', kind: 'click', do: 'Click **Settings**.', text: 'A creditor ID is required for direct debit.' },
      { title: 'Creditor ID and account', target: 'sepa-creditor', text: 'Get a **creditor ID** from the Bundesbank at no cost; HyperLevel checks its checksum. If you do not enter an account here, it uses the account in invoice settings.' },
      { title: 'Advance notice', target: 'sepa-lead', text: 'The default is **14 days** before collection. A shorter period (at least one day) is allowed only if the mandate says so, so HyperLevel includes the period in the mandate text.' },
      { title: 'Mandates', target: 'tab-mandates', kind: 'click', do: 'Click **Mandates**.', text: 'Every direct debit requires a mandate from the account holder.' },
      { title: 'Online mandate', target: 'sepa-new-online', text: 'The person receives a link, reviews the mandate text, and enters their bank account. The timestamp, IP network, browser fingerprint, and text checksum are stored as proof.' },
      { title: 'Paper mandate', target: 'sepa-new-paper', text: 'Record a signed paper mandate here. The mandate reference must match the one on the document exactly.' },
      { title: 'Collections', target: 'tab-collect', kind: 'click', do: 'Click **Collections**.', text: 'Create a direct debit run here.' },
      { title: 'Choose invoices', target: 'sepa-collect', optional: true, missing: 'No invoices are ready to collect. They appear after an invoice is finalised and remains open, and the contact has an active mandate.', text: 'Choose finalised, open invoices for contacts with mandates. **FRST** marks the first debit under a mandate; later debits use **RCUR**.' },
      { title: 'Preview and date', target: 'sepa-preview', optional: true, text: 'Review the date, batches by sequence type, and totals. The run sends advance notices. Submit it under **Runs**, where you download the bank file and record paid or returned debits.' },
      { title: 'Transfers', target: 'tab-transfers', kind: 'click', do: 'Click **Transfers**.', text: 'Create a credit transfer file for posted supplier invoices or a payout list. Upload it, approve it, and you are done.' },
    ],
  },
];

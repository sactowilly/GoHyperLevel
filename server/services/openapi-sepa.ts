import type { RouteDoc } from './openapi.js';

/** OpenAPI entries of the SEPA module (docs/sepa.md) – spread into ROUTE_DOCS of services/openapi.ts. */

const T = 'SEPA';
const str = (description?: string, extra: Record<string, unknown> = {}) => ({ type: 'string', ...(description ? { description } : {}), ...extra });
const int = (description?: string) => ({ type: 'integer', ...(description ? { description } : {}) });
const bool = (description?: string) => ({ type: 'boolean', ...(description ? { description } : {}) });
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}) });
const arr = (items: unknown) => ({ type: 'array', items });
const q = (name: string, description: string) => ({ name, in: 'query' as const, description, schema: { type: 'string' } });

export const SEPA_DOCS: RouteDoc[] = [
  { method: 'get', path: '/api/sepa/overview', tag: T, summary: 'Overview: creditor ID and account readiness, mandates, collectible invoices, and open or returned direct debits' },
  { method: 'get', path: '/api/sepa/settings', tag: T, summary: 'SEPA settings, effective creditor details, and return reasons' },
  {
    method: 'put',
    path: '/api/sepa/settings',
    tag: T,
    summary: 'Creditor ID (including check digits), recipient account, advance notice period (1–60 days, default 14), message text, and mandate reference prefix',
    body: obj({ creditor_id: str(), creditor_name: str(), iban: str(), bic: str(), prenotify_days: int(), prenotify_email: bool(), prenotify_subject: str(), prenotify_body: str(), mandate_prefix: str(), batch_booking: bool(), capture_days: int(), default_scheme: str(undefined, { enum: ['CORE', 'B2B'] }), return_fee_cents: int() }),
  },
  { method: 'get', path: '/api/sepa/mandates', tag: T, summary: 'Mandates (IBANs are masked)', query: [q('status', 'pending | active | suspended | ended'), q('contact_id', "Contact"), q('q', 'Search by reference, account holder, or contact')] },
  {
    method: 'post',
    path: '/api/sepa/mandates',
    tag: T,
    summary: 'Record a paper mandate (active immediately)',
    body: obj({ contact_id: str(), holder: str(), iban: str(), bic: str('Required outside the EEA'), signed_at: str("YYYY-MM-DD"), signed_place: str(), scheme: str(undefined, { enum: ['CORE', 'B2B'] }), kind: str(undefined, { enum: ['RCUR', 'OOFF'] }), reference: str('Leave blank to generate automatically'), street: str(), postal_code: str(), city: str(), country: str() }, ['contact_id', 'holder', 'iban', 'signed_at']),
  },
  { method: 'post', path: '/api/sepa/mandates/request', tag: T, summary: 'Request an online mandate: link to the mandate page (optionally send it by email)', body: obj({ contact_id: str(), scheme: str(undefined, { enum: ['CORE', 'B2B'] }), kind: str(undefined, { enum: ['RCUR', 'OOFF'] }), send: bool('Email the link to the contact') }, ['contact_id']) },
  { method: 'get', path: '/api/sepa/mandates/{id}', tag: T, summary: 'Mandate details, including full IBAN, mandate text, proof, and collections' },
  { method: 'patch', path: '/api/sepa/mandates/{id}', tag: T, summary: 'Update the note, mark the next collection as final (FNAL), or update the account holder/BIC before the first collection', body: obj({ note: str(), final_next: bool(), holder: str(), bic: str() }) },
  { method: 'post', path: '/api/sepa/mandates/{id}/revoke', tag: T, summary: 'Revoke a mandate', body: obj({ reason: str() }) },
  { method: 'post', path: '/api/sepa/mandates/{id}/reactivate', tag: T, summary: 'Reactivate a suspended mandate' },
  { method: 'post', path: '/api/sepa/mandates/{id}/link', tag: T, summary: 'Create a new link for an open online mandate (the previous link will stop working)', body: obj({ send: bool() }) },
  { method: 'get', path: '/api/sepa/candidates', tag: T, summary: 'Collectible invoices (finalized, open, EUR, contact with an active mandate), with sequence type' },
  { method: 'post', path: '/api/sepa/runs/preview', tag: T, summary: 'Preview a collection run: groups by sequence type, totals, errors, and earliest due date', body: obj({ invoice_ids: arr(str()), collection_date: str("YYYY-MM-DD") }, ['invoice_ids']) },
  { method: 'post', path: '/api/sepa/runs', tag: T, summary: 'Create a direct debit run and send advance notices', body: obj({ invoice_ids: arr(str()), collection_date: str("YYYY-MM-DD"), notify: bool('false = advance notice is sent another way') }, ['invoice_ids', 'collection_date']) },
  { method: 'get', path: '/api/sepa/runs', tag: T, summary: 'Collection run history', query: [q('kind', 'debit | transfer')] },
  { method: 'get', path: '/api/sepa/runs/{id}', tag: T, summary: 'Collection run with its items' },
  { method: 'get', path: '/api/sepa/runs/{id}/xml', tag: T, summary: 'Download a SEPA file (pain.008.001.08 or pain.001.001.09)' },
  { method: 'post', path: '/api/sepa/runs/{id}/submit', tag: T, summary: 'Submit a run: generate XML, mark invoices as "direct debit submitted", and advance FRST → RCUR' },
  { method: 'post', path: '/api/sepa/runs/{id}/notify', tag: T, summary: 'Resend the advance notice (draft)' },
  { method: 'post', path: '/api/sepa/runs/{id}/cancel', tag: T, summary: 'Discard a draft run or withdraw a run whose file the bank rejected', body: obj({ reason: str() }) },
  { method: 'post', path: '/api/sepa/runs/{id}/paid', tag: T, summary: 'Mark every submitted item as paid (payment is recorded on the invoice)', body: obj({ paid_at: str() }) },
  { method: 'post', path: '/api/sepa/items/{id}/paid', tag: T, summary: 'Mark an item as paid', body: obj({ paid_at: str() }) },
  { method: 'post', path: '/api/sepa/items/{id}/return', tag: T, summary: 'Record a returned direct debit: reverse the payment, add a reason code, and optionally create a draft invoice for the fee', body: obj({ code: str('For example: AM04, MD06, AC04'), note: str(), fee_cents: int(), fee_invoice: bool(), returned_at: str() }, ['code']) },
  { method: 'get', path: '/api/sepa/payables', tag: T, summary: 'Open, posted purchase invoices (receipts) for a bank transfer file' },
  {
    method: 'post',
    path: '/api/sepa/transfers',
    tag: T,
    summary: 'Create a transfer file (pain.001.001.09) from receipts and/or a payout list',
    body: obj({ execution_date: str("YYYY-MM-DD"), receipt_ids: arr(str()), lines: arr(obj({ name: str(), iban: str(), bic: str(), amount_cents: int(), reference: str() }, ['name', 'iban', 'amount_cents'])), note: str() }),
  },
];

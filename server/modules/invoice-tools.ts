import type { Module } from '../core/app.js';
import type { Tool } from './mcp.js';

/**
 * MCP tools for the GoBD invoicing (finalise, cancel with a Stornorechnung, credit notes, payments, XRechnung): thin relays onto
 * the invoice routes, so rights, rules (409 on frozen invoices) and the audit trail are the same as in the app.
 * The existing tools ghl_list_invoices / ghl_link_invoice live in invoice-links.ts.
 */

const LOC = { location_id: { type: 'string', description: 'Sub-account/project ID (from ghl_list_projects)' } };
const ID = { invoice_id: { type: 'string', description: 'Invoice ID (from ghl_list_invoices)' } };
const ITEM = {
  type: 'object',
  properties: { name: { type: 'string' }, description: { type: 'string' }, qty: { type: 'number' }, price_cents: { type: 'integer', description: 'Net price per unit in cents' }, tax_rate: { type: 'number', description: 'Tax rate as a percentage (0 for small businesses/reverse charge)' } },
  required: ['name', 'price_cents'],
  additionalProperties: false,
};
const path = (id: string, tail = '') => `/api/invoices/${encodeURIComponent(id)}${tail}`;

const TOOLS: Tool[] = [
  {
    name: 'ghl_invoice_finalise',
    title: 'Finalise invoice',
    description:
      'Finalises an invoice draft (German GoBD accounting rules): assigns the next sequential number without gaps, locks line items, amounts, and customer details, and stores a snapshot plus SHA-256 hash. Afterwards, only the note and due date can be changed; corrections require a credit invoice (ghl_invoice_cancel). Required fields are checked (for example, reverse charge requires both VAT IDs and a note). Optional invoice_date (ISO).',
    inputSchema: { type: 'object', properties: { ...LOC, ...ID, invoice_date: { type: 'string', description: 'Invoice date (ISO); defaults to today' } }, required: ['invoice_id'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    run: (call, a) => call.api('POST', path(a.invoice_id, '/finalise'), { location: a.location_id, body: a.invoice_date ? { issued_at: a.invoice_date } : {} }),
  },
  {
    name: 'ghl_invoice_cancel',
    title: 'Cancel invoice (credit invoice)',
    description:
      'Cancels a finalised invoice by creating a credit invoice with its own number, a reference to the original invoice, and negative amounts. The invoice is marked as cancelled and the accounting entries are reversed. This cannot be undone; invoices are never reset. Drafts are deleted instead. If credit notes already exist, cancellation is rejected because it would refund more than the invoice value; use ghl_invoice_credit_note with remainder=true. Optional reason is printed on the document.',
    inputSchema: { type: 'object', properties: { ...LOC, ...ID, reason: { type: 'string', description: 'Reason for cancellation (max 300 characters)' } }, required: ['invoice_id'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    run: (call, a) => call.api('POST', path(a.invoice_id, '/storno'), { location: a.location_id, body: { reason: a.reason } }),
  },
  {
    name: 'ghl_invoice_credit_note',
    title: 'Create credit note / invoice correction',
    description:
      'Erstellt eine Teil-Gutschrift (Rechnungskorrektur) zu einer festgeschriebenen Rechnung. items positiv angeben (Menge × Preis netto, gutzuschreibender Betrag) – gespeichert wird negativ, mit Verweis auf die Rechnung. Standard: Entwurf; mit finalise=true gleich festschreiben (Nummer, Buchung). Die Summe aller Gutschriften darf die Rechnung nicht übersteigen. remainder=true statt items: „Restbetrag gutschreiben“ – je Steuersatz das, was noch nicht gutgeschrieben ist (so wird der Rest einer Rechnung mit Gutschriften aufgehoben; eine Stornorechnung ist dann nicht mehr möglich).',
    inputSchema: {
      type: 'object',
      properties: {
        ...LOC,
        ...ID,
        items: { type: 'array', items: ITEM, minItems: 1 },
        remainder: { type: 'boolean', description: 'Credit the entire remaining amount not yet credited (instead of items)' },
        reason: { type: 'string' },
        finalise: { type: 'boolean', description: 'Finalise immediately (default: no, save as draft)' },
      },
      required: ['invoice_id'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    klassFor: (a) => (a.finalise ? 'sensitive' : 'write'),
    run: async (call, a) => {
      const draft = await call.api('POST', path(a.invoice_id, '/credit-note'), { location: a.location_id, body: a.remainder ? { remainder: true, reason: a.reason } : { items: a.items, reason: a.reason } });
      return a.finalise ? call.api('POST', path(draft.id, '/finalise'), { location: a.location_id, body: {} }) : draft;
    },
  },
  {
    name: 'ghl_invoice_record_payment',
    title: 'Record payment (including partial payment)',
    description: 'Record a payment on a finalised invoice. If amount_cents is omitted, the outstanding balance is paid. Partial payments leave the invoice partially paid; when the balance reaches zero, it is paid (invoice.paid). Set skonto=true when the customer deducted an early payment discount; the remaining balance is recorded as the discount (within the deadline and agreed percentage).',
    inputSchema: { type: 'object', properties: { ...LOC, ...ID, amount_cents: { type: 'integer' }, paid_at: { type: 'string', description: 'Payment date (ISO)' }, method: { type: 'string' }, note: { type: 'string' }, skonto: { type: 'boolean' } }, required: ['invoice_id'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    run: (call, a) => {
      const { location_id, invoice_id, ...body } = a;
      return call.api('POST', path(invoice_id, '/payments'), { location: location_id, body });
    },
  },
  {
    name: 'ghl_invoice_xrechnung',
    title: 'Generate XRechnung (electronic invoice)',
    description:
      'Generate an XRechnung 3.0 (EN 16931) XML file for a finalised invoice or credit note. Choose syntax cii (UN/CEFACT, default) or ubl (UBL 2.1). The document is checked against built-in EN 16931 rules and archived immutably (SHA-256, eight-year retention). Missing details (such as sender phone number, IBAN, or customer address/email) produce a readable error. This does not replace the official KoSIT validator before the first production send.',
    inputSchema: { type: 'object', properties: { ...LOC, ...ID, syntax: { type: 'string', enum: ['cii', 'ubl'] } }, required: ['invoice_id'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: (call, a) => call.api('GET', `${path(a.invoice_id, '/xrechnung')}?format=json&syntax=${a.syntax === 'ubl' ? 'ubl' : 'cii'}`, { location: a.location_id }),
  },
  {
    name: 'ghl_quote_to_invoice',
    title: 'Convert quote to invoice',
    description: 'Create an invoice draft from a sent or accepted quote, with a reference to the quote. Line items, customer, and notes are copied. inv_type: standard, partial (progress invoice), or final (final invoice). The draft has no number yet; use ghl_invoice_finalise to finalise it.',
    inputSchema: { type: 'object', properties: { ...LOC, quote_id: { type: 'string' }, inv_type: { type: 'string', enum: ['standard', 'partial', 'final'] } }, required: ['quote_id'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    run: (call, a) => call.api('POST', path(a.quote_id, '/convert'), { location: a.location_id, body: { inv_type: a.inv_type } }),
  },
];

export const invoiceToolsModule: Module = {
  name: 'invoice-tools',
  register(app) {
    app.services.mcpTools = [...(app.services.mcpTools ?? []), ...TOOLS];
  },
};

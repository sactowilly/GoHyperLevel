import type { Module } from '../core/app.js';
import type { Tool } from './mcp.js';

/**
 * MCP tools of the online store and gift cards (docs/store.md#mcp-tools) – thin relays onto /api/store and /api/gift-cards, so rights,
 * sub-account scope and the audit log are the same as in the app.
 */

const LOC = { location_id: { type: 'string', description: 'Sub-account/project ID (from ghl_list_projects)' } };

const TOOLS: Tool[] = [
  {
    name: 'ghl_store_orders',
    title: 'List store orders',
    description:
      'Lists online store orders, newest first: number, buyer, items, total, payment status (pending, paid, cancelled, refunded), fulfilment status (unfulfilled, processing, shipped, delivered, cancelled), tracking number, and invoice. Filters: status, fulfilment ("open" = paid and not yet shipped), q (number, email, name, tracking number), limit.',
    inputSchema: {
      type: 'object',
      properties: {
        ...LOC,
        status: { type: 'string', enum: ['pending', 'paid', 'cancelled', 'refunded'] },
        fulfilment: { type: 'string', enum: ['open', 'unfulfilled', 'processing', 'shipped', 'delivered', 'cancelled'] },
        q: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 500 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: (call, a) => {
      const qs = new URLSearchParams();
      for (const k of ['status', 'fulfilment', 'q', 'limit']) if (a[k] !== undefined && a[k] !== '') qs.set(k, String(a[k]));
      return call.api('GET', `/api/store/orders${qs.size ? `?${qs}` : ''}`, { location: a.location_id });
    },
  },
  {
    name: 'ghl_store_order_status',
    title: 'View or update store order status',
    description:
      'Without update fields, returns an order with payment, invoice, shipping, and gift cards sold. With fulfilment (processing, shipped, delivered, cancelled), carrier (dhl, dpd, hermes, gls, ups, post_at, other), or tracking_number, updates shipping. Setting "shipped" emails the buyer tracking details (notify=false suppresses the email) and starts the "Store: Order shipped" trigger.',
    inputSchema: {
      type: 'object',
      properties: {
        ...LOC,
        order_id: { type: 'string', description: 'Order ID (from ghl_store_orders)' },
        fulfilment: { type: 'string', enum: ['processing', 'shipped', 'delivered', 'cancelled'] },
        carrier: { type: 'string', enum: ['dhl', 'dpd', 'hermes', 'gls', 'ups', 'post_at', 'other'] },
        tracking_number: { type: 'string' },
        notify: { type: 'boolean' },
      },
      required: ['order_id'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    run: (call, a) => {
      const path = `/api/store/orders/${encodeURIComponent(String(a.order_id))}`;
      const body: Record<string, unknown> = {};
      for (const k of ['fulfilment', 'carrier', 'tracking_number', 'notify']) if (a[k] !== undefined) body[k] = a[k];
      return Object.keys(body).length ? call.api('PATCH', path, { location: a.location_id, body }) : call.api('GET', path, { location: a.location_id });
    },
  },
  {
    name: 'ghl_gift_card_create',
    title: "Issue gift card",
    description:
      'Issues a gift card with a code and balance: amount_cents (at least 100), optional expires_at (date; blank means no expiration), contact_id (buyer/owner), recipient_name/recipient_email/message (recipient), and note. send=true emails the code to recipient_email, or to the contact if no recipient email is supplied. Redeemable in the online store, on invoices, and for appointments.',
    inputSchema: {
      type: 'object',
      properties: {
        ...LOC,
        amount_cents: { type: 'integer', minimum: 100 },
        expires_at: { type: 'string', description: 'YYYY-MM-DD; blank means no expiration' },
        contact_id: { type: 'string' },
        recipient_name: { type: 'string' },
        recipient_email: { type: 'string' },
        message: { type: 'string' },
        note: { type: 'string' },
        send: { type: 'boolean' },
      },
      required: ['amount_cents'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    run: (call, a) => {
      const { location_id, ...body } = a;
      return call.api('POST', '/api/gift-cards', { location: location_id, body });
    },
  },
];

export const storeToolsModule: Module = {
  name: 'store-tools',
  register(app) {
    app.services.mcpTools = [...(app.services.mcpTools ?? []), ...TOOLS];
  },
};

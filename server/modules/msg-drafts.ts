import type { Module } from '../core/app.js';
import { HttpError, bad, notFound, str } from '../core/http.js';
import { id, now } from '../core/util.js';
import { getContact } from '../services/contacts.js';
import { getOrCreateConversation } from '../services/messaging.js';
import { WINDOW_MS } from '../services/meta.js';
import type { Tool } from './mcp.js';

/**
 * SMS and WhatsApp reply drafts (docs/team-inbox.md#sms-and-whatsapp-drafts): the in-app agent and MCP store a draft reply in a
 * conversation – a `messages` row with status `draft`, like the e-mail drafts of ghl_draft_email. Nothing is sent here:
 * the inbox puts the draft into the composer of that conversation, a person edits it and sends it through the normal send
 * path (POST /api/messages or /api/messages/meta), so DND, the WhatsApp 24-hour window and templates stay enforced there.
 * Discarding is the existing DELETE /api/messages/:id (drafts only, undo journal). The route sits under /api/conversations,
 * so the "Conversations" area and sub-account scope apply as for every inbox route.
 */

export const DRAFT_CHANNELS = ['sms', 'whatsapp'] as const;
export type DraftChannel = (typeof DRAFT_CHANNELS)[number];
/** Longest text a draft may hold: a long SMS (10 parts) and WhatsApp's free-text limit. */
export const DRAFT_LIMITS: Record<DraftChannel, number> = { sms: 1600, whatsapp: 4096 };
const DEFAULT_SOURCE = 'KI-Agent';

export const MSG_DRAFT_TOOLS: Tool[] = [
  {
    name: 'ghl_draft_message',
    title: 'Create SMS or WhatsApp draft',
    description:
      'Create an SMS or WhatsApp reply draft in a contact’s conversation. Nothing is sent; the draft appears in the inbox composer for a person to edit and send. A new draft replaces the previous AI draft for that channel. WhatsApp free text can be sent only within 24 hours of the contact’s last message; otherwise use a template (see window_open in the result). For email drafts, use ghl_draft_email.',
    inputSchema: {
      type: 'object',
      properties: {
        location_id: { type: 'string', description: 'Sub-account/project ID (from ghl_list_projects)' },
        contact_id: { type: 'string', description: 'Contact ID (or provide conversation_id)' },
        conversation_id: { type: 'string', description: 'Conversation ID (or provide contact_id)' },
        channel: { type: 'string', enum: [...DRAFT_CHANNELS] },
        body: { type: 'string', description: 'Reply text' },
      },
      required: ['channel', 'body'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    run: async (call, a) => {
      if (!a.contact_id && !a.conversation_id) throw new HttpError(400, "Give contact_id or conversation_id");
      const r = await call.api('POST', '/api/conversations/drafts', { location: a.location_id, body: { contact_id: a.contact_id, conversation_id: a.conversation_id, channel: a.channel, body: a.body } });
      return { ok: true, draft: true, sent: false, id: r.id, channel: r.channel, contact_id: r.contact_id, conversation_id: r.conversation_id, replaced: r.replaced, window_open: r.window_open, hint: r.hint, link: `conversations/${r.conversation_id}` };
    },
  },
];

export const msgDraftsModule: Module = {
  name: 'msg-drafts',
  register(app) {
    const { db, router } = app;
    app.services.mcpTools = [...(app.services.mcpTools ?? []), ...MSG_DRAFT_TOOLS];

    router.post('/api/conversations/drafts', 'location', (ctx) => {
      const channel = ctx.body.channel as DraftChannel;
      if (!DRAFT_CHANNELS.includes(channel)) throw bad("Channel: sms or whatsapp (email drafts: ghl_draft_email)");
      const body = str(ctx.body.body, "Message", { required: true, max: DRAFT_LIMITS[channel] }).trim();
      if (!body) throw bad('Message is required');
      let conversationId: string;
      let contactId: string;
      if (ctx.body.conversation_id) {
        const v = db.get<{ id: string; contact_id: string }>('SELECT id, contact_id FROM conversations WHERE id = ? AND location_id = ?', String(ctx.body.conversation_id), ctx.locationId);
        if (!v) throw notFound("Conversation not found");
        if (ctx.body.contact_id && String(ctx.body.contact_id) !== v.contact_id) throw bad("contact_id does not match the conversation");
        conversationId = v.id;
        contactId = v.contact_id;
      } else {
        contactId = str(ctx.body.contact_id, "Contact", { required: true });
        if (!getContact(app, ctx.locationId, contactId)) throw notFound("Contact not found");
        conversationId = '';
      }
      const contact = getContact(app, ctx.locationId, contactId)!;
      if (!String(contact.phone ?? '').trim()) throw bad(`The contact has no phone number; no ${channel === 'sms' ? 'SMS' : 'WhatsApp'} draft possible`);
      conversationId ||= getOrCreateConversation(app, ctx.locationId, contactId);
      const source = str(ctx.body.source, "Source", { max: 60 }) || DEFAULT_SOURCE;
      // one open draft per channel and author: a new one replaces the previous one instead of piling up
      const replaced = db.run(`DELETE FROM messages WHERE conversation_id = ? AND location_id = ? AND status = 'draft' AND channel = ? AND source = ?`, conversationId, ctx.locationId, channel, source).changes;
      const row = {
        id: id(),
        location_id: ctx.locationId,
        conversation_id: conversationId,
        contact_id: contactId,
        channel,
        direction: 'out',
        subject: '',
        body,
        status: 'draft',
        error: '',
        source,
        user_id: ctx.user?.id ?? null,
        created_at: now(),
      };
      db.insert('messages', row);
      let windowOpen: boolean | undefined;
      let hint: string | undefined;
      if (channel === 'whatsapp') {
        const at = db.get<{ at: string | null }>(`SELECT MAX(created_at) AS at FROM messages WHERE location_id = ? AND contact_id = ? AND channel = 'whatsapp' AND direction = 'in'`, ctx.locationId, contactId)?.at;
        windowOpen = !!at && new Date(at).getTime() + WINDOW_MS > Date.now();
        if (!windowOpen) hint = 'The 24-hour window has closed. Free text can be sent only after the contact sends another message; until then, use an approved template.';
      }
      app.services.audit?.({ ctx, action: 'message.draft', summary: `${channel === 'sms' ? 'SMS' : 'WhatsApp'} draft created for ${[contact.first_name, contact.last_name].filter(Boolean).join(' ') || contact.phone}`, locationId: ctx.locationId, entityId: row.id });
      return { id: row.id, conversation_id: conversationId, contact_id: contactId, channel, status: 'draft', replaced, window_open: windowOpen, hint };
    });
  },
};

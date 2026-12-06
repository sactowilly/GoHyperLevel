'use strict';

/**
 * What the HyperLevel server offers (GET /api/hooks/triggers and /api/hooks/actions), as Zapier
 * definitions. Kept in sync with server/services/rest-hooks.ts by the repo's test suite.
 */

const CONTACT_SAMPLE = {
  id: 'con_123',
  first_name: 'Anna',
  last_name: 'Example',
  email: 'anna@example.com',
  phone: '+4915112345678',
  company: 'Example Inc.',
  tags: ['lead'],
  custom: { budget: '5000' },
  created_at: '2026-10-04T09:00:00.000Z',
};

const sample = (event, type, data = {}) => ({
  id: `sample_${event.replace(/\W/g, '_')}`,
  event,
  type,
  location_id: 'loc_123',
  occurred_at: '2026-10-04T09:00:00.000Z',
  contact_id: CONTACT_SAMPLE.id,
  contact: CONTACT_SAMPLE,
  data: { contactId: CONTACT_SAMPLE.id, ...data },
});

const OPP = { id: 'opp_123', name: 'Website redesign', value: 4500, status: 'open', pipeline_id: 'pip_1', stage_id: 'stg_2' };
const APPT = { id: 'apt_123', title: 'Introductory call', start_at: '2026-10-06T09:00:00.000Z', end_at: '2026-10-06T09:30:00.000Z', status: 'confirmed' };

/** filter keys → Zapier input fields */
const FILTER_FIELDS = {
  tag: { key: 'tag', label: 'This tag only', helpText: 'Leave blank for any tag', dynamic: 'tag_list.id.name' },
  pipeline_id: { key: 'pipeline_id', label: 'This pipeline only', dynamic: 'pipeline_list.id.name' },
  stage_id: { key: 'stage_id', label: 'This stage only', dynamic: 'stage_list.id.name' },
  form_id: { key: 'form_id', label: 'This form only', dynamic: 'form_list.id.name' },
  calendar_id: { key: 'calendar_id', label: 'This calendar only', dynamic: 'calendar_list.id.name' },
  product_id: { key: 'product_id', label: 'This product only', dynamic: 'product_list.id.name' },
  channel: { key: 'channel', label: 'This channel only', choices: { email: 'Email', sms: 'SMS', chat: 'Live chat', whatsapp: 'WhatsApp', messenger: 'Messenger', instagram: 'Instagram' } },
  events: { key: 'events', label: 'These event types only', list: true, helpText: 'For example, contact.created or invoice.paid – leave blank for all' },
};

const TRIGGERS = [
  { key: 'contact_created', event: 'contact.created', noun: 'Contact', label: 'New contact', description: 'Triggers when a contact is created.', filters: [], sample: sample('contact.created', 'contact.created') },
  { key: 'contact_updated', event: 'contact.updated', noun: 'Contact', label: 'Contact updated', description: 'Triggers when a contact field changes.', filters: [], sample: sample('contact.updated', 'contact.updated', { changed: ['phone'] }) },
  { key: 'contact_tagged', event: 'contact.tagged', noun: 'Contact', label: 'Tag added', description: 'Triggers when a tag is added to a contact.', filters: ['tag'], sample: sample('contact.tagged', 'contact.tag_added', { tag: 'lead' }) },
  { key: 'opportunity_created', event: 'opportunity.created', noun: 'Opportunity', label: 'New opportunity', description: 'Triggers when a deal is created.', filters: ['pipeline_id'], sample: sample('opportunity.created', 'opportunity.created', { opportunity: OPP }) },
  { key: 'opportunity_stage_changed', event: 'opportunity.stage_changed', noun: 'Opportunity', label: 'Pipeline stage changed', description: 'Triggers when a deal moves to another stage.', filters: ['pipeline_id', 'stage_id'], sample: sample('opportunity.stage_changed', 'opportunity.stage_changed', { opportunity: OPP, stageId: 'stg_2' }) },
  { key: 'opportunity_won', event: 'opportunity.won', noun: 'Opportunity', label: 'Deal won', description: 'Triggers when a deal is won.', filters: ['pipeline_id'], sample: sample('opportunity.won', 'opportunity.status_changed', { opportunity: { ...OPP, status: 'won' }, status: 'won' }) },
  { key: 'opportunity_lost', event: 'opportunity.lost', noun: 'Opportunity', label: 'Deal lost', description: 'Triggers when a deal is lost.', filters: ['pipeline_id'], sample: sample('opportunity.lost', 'opportunity.status_changed', { opportunity: { ...OPP, status: 'lost' }, status: 'lost' }) },
  { key: 'form_submitted', event: 'form.submitted', noun: 'Submission', label: 'Form submitted', description: 'Triggers when a form or survey is submitted.', filters: ['form_id'], sample: sample('form.submitted', 'form.submitted', { formId: 'frm_1', answers: { email: 'anna@example.com', nachricht: 'Please call me back' } }) },
  { key: 'appointment_booked', event: 'appointment.booked', noun: 'Appointment', label: 'Appointment booked', description: 'Triggers when an appointment is booked.', filters: ['calendar_id'], sample: sample('appointment.booked', 'appointment.booked', { appointment: APPT, calendarId: 'cal_1' }) },
  { key: 'appointment_cancelled', event: 'appointment.cancelled', noun: 'Appointment', label: 'Appointment cancelled', description: 'Triggers when an appointment is cancelled.', filters: ['calendar_id'], sample: sample('appointment.cancelled', 'appointment.status_changed', { appointment: { ...APPT, status: 'cancelled' }, status: 'cancelled' }) },
  { key: 'invoice_paid', event: 'invoice.paid', noun: 'Invoice', label: 'Invoice paid', description: 'Triggers when an invoice is paid.', filters: [], sample: sample('invoice.paid', 'invoice.paid', { invoice: { id: 'inv_1', number: 'INV-1001', total_cents: 119000, currency: 'EUR', status: 'paid' } }) },
  { key: 'product_purchased', event: 'product.purchased', noun: 'Purchase', label: 'Product purchased', description: 'Triggers when a product is paid for through a purchase link.', filters: ['product_id'], sample: sample('product.purchased', 'product.purchased', { productId: 'prd_1', amount_cents: 19900, currency: 'EUR' }) },
  { key: 'task_completed', event: 'task.completed', noun: 'Task', label: 'Task completed', description: 'Triggers when a task is completed.', filters: [], sample: sample('task.completed', 'task.completed', { task: { id: 'tsk_1', title: 'Follow up on proposal', done: 1 } }) },
  { key: 'message_inbound', event: 'message.inbound', noun: 'Message', label: 'Message received', description: 'Triggers when an email, SMS, chat, or WhatsApp message arrives.', filters: ['channel'], sample: sample('message.inbound', 'message.inbound', { message: { id: 'msg_1', channel: 'email', subject: 'Request', body: 'Hello …' } }) },
  { key: 'call_missed', event: 'call.missed', noun: 'Call', label: 'Missed call', description: 'Triggers when an incoming call is not answered.', filters: [], sample: sample('call.missed', 'call.missed', { callId: 'call_1', from: '+4915112345678' }) },
  { key: 'review_received', event: 'review.received', noun: 'Review', label: 'Review received', description: 'Triggers when a review arrives, including Google reviews.', filters: [], sample: sample('review.received', 'review.received', { rating: 5, comment: 'Great service!' }) },
  { key: 'any_event', event: 'any', noun: 'Event', label: 'Any event', description: 'Triggers for any event in the sub-account; optionally limit by type.', filters: ['events'], sample: sample('any', 'contact.created') },
];

const WHO = [
  { key: 'contact_id', label: 'Contact ID', helpText: 'Or enter an email or phone number' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
];
const CONTACT_FIELDS = [
  { key: 'first_name', label: 'First name' },
  { key: 'last_name', label: 'Last name' },
  { key: 'company', label: 'Company' },
  { key: 'address', label: 'Address' },
  { key: 'city', label: 'City' },
  { key: 'postal_code', label: 'Postal code' },
  { key: 'country', label: 'Country' },
  { key: 'website', label: 'Website' },
  { key: 'source', label: 'Source' },
  { key: 'tags', label: 'Tags', list: true },
  { key: 'custom', label: 'Custom fields', dict: true, helpText: 'Custom field key → value' },
];
const STATUS_CHOICES = { open: 'Open', won: 'Won', lost: 'Lost', abandoned: 'Abandoned' };

const ACTIONS = [
  { key: 'create_contact', noun: 'Contact', label: 'Create or update contact', description: 'Creates a contact, or updates it when the email or phone number already exists.', fields: [WHO[1], WHO[2], ...CONTACT_FIELDS] },
  { key: 'update_contact', noun: 'Contact', label: 'Update contact', description: 'Updates an existing contact.', fields: [...WHO, { key: 'new_email', label: 'New email' }, ...CONTACT_FIELDS] },
  { key: 'add_tag', noun: 'Contact', label: 'Add tag', description: 'Adds tags to a contact and creates the contact if needed.', fields: [...WHO, { key: 'tags', label: 'Tags', list: true, required: true, dynamic: 'tag_list.id.name' }] },
  { key: 'remove_tag', noun: 'Contact', label: 'Remove tag', description: 'Removes tags from a contact.', fields: [...WHO, { key: 'tags', label: 'Tags', list: true, required: true, dynamic: 'tag_list.id.name' }] },
  {
    key: 'create_opportunity',
    noun: 'Opportunity',
    label: 'Create opportunity',
    description: 'Creates a deal for a contact.',
    fields: [...WHO, { key: 'first_name', label: 'First name (if new)' }, { key: 'last_name', label: 'Last name (if new)' }, { key: 'pipeline', label: 'Pipeline', dynamic: 'pipeline_list.id.name' }, { key: 'stage', label: 'Stage', dynamic: 'stage_list.id.name', helpText: 'Stage ID or name' }, { key: 'name', label: 'Name' }, { key: 'value', label: 'Value (€)', type: 'number' }, { key: 'status', label: 'Status', choices: STATUS_CHOICES }],
  },
  { key: 'move_stage', noun: 'Opportunity', label: 'Move opportunity', description: 'Sets the stage and/or status of a deal.', fields: [{ key: 'opportunity_id', label: 'Opportunity ID', required: true }, { key: 'stage', label: 'Stage', dynamic: 'stage_list.id.name' }, { key: 'status', label: 'Status', choices: STATUS_CHOICES }] },
  { key: 'create_task', noun: 'Task', label: 'Create task', description: 'Creates a task, optionally for a contact.', fields: [...WHO, { key: 'title', label: 'Title', required: true }, { key: 'description', label: 'Description', type: 'text' }, { key: 'due_at', label: 'Due date', type: 'datetime' }] },
  { key: 'add_note', noun: 'Note', label: 'Add note', description: 'Adds a note to a contact.', fields: [...WHO, { key: 'body', label: 'Note', type: 'text', required: true }] },
  { key: 'send_message', noun: 'Message', label: 'Send message', description: 'Sends an email, SMS, chat, or WhatsApp message.', fields: [...WHO, { key: 'channel', label: 'Channel', choices: { email: 'Email', sms: 'SMS', chat: 'Live chat', whatsapp: 'WhatsApp', messenger: 'Messenger', instagram: 'Instagram' }, default: 'email' }, { key: 'subject', label: 'Subject (email)' }, { key: 'body', label: 'Message', type: 'text', required: true }] },
  {
    key: 'create_invoice_draft',
    noun: 'Invoice',
    label: 'Create invoice draft',
    description: 'Creates an invoice draft without sending it.',
    fields: [...WHO, { key: 'title', label: 'Title' }, { key: 'items', label: 'Line items', required: true, children: [{ key: 'name', label: 'Item', required: true }, { key: 'qty', label: 'Quantity', type: 'number' }, { key: 'price', label: 'Net price (€)', type: 'number' }, { key: 'tax_rate', label: 'Tax rate %', type: 'number' }] }, { key: 'due_at', label: 'Due date', type: 'datetime' }, { key: 'notes', label: 'Notes', type: 'text' }],
  },
];

module.exports = { TRIGGERS, ACTIONS, FILTER_FIELDS, CONTACT_SAMPLE };

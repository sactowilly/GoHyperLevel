import type { FieldType, FormField, FormSettings } from './form-fields.js';

/**
 * Ready-made forms for lead qualification with a score, NPS surveys, job applications, event registration, quizzes,
 * quote request for craftspeople, coaching intro call, calculators, a paid order and more. Each one is a plain list of fields plus
 * settings – opening one makes a normal form that can be changed like any other.
 */

type Draft = Partial<Omit<FormField, 'jumps' | 'show_if' | 'type'>> & {
  type: FieldType;
  label: string;
  /** Short name other fields refer to (jumps, show_if). */
  key?: string;
  jumps?: { op: string; value?: string; goto: string }[];
  show_if?: { field: string; op: string; value?: string };
};

export interface Template {
  id: string;
  name: string;
  category: string;
  description: string;
  kind: 'form' | 'survey';
  mode: 'classic' | 'typeform';
  /** The form needs one of the sub-account's products (payment field). */
  needs_product?: boolean;
  fields: FormField[];
  settings: FormSettings;
}

const t = (type: FieldType, label: string, extra: Partial<Draft> = {}): Draft => ({ type, label, ...extra });
const text = (label: string, extra: Partial<Draft> = {}) => t('text', label, extra);
const first = () => t('text', 'First name', { name: 'first_name', required: true, key: 'vorname' });
const last = () => t('text', 'Last name', { name: 'last_name', key: 'nachname' });
const email = () => t('email', 'Email', { name: 'email', required: true, key: 'email' });
const phone = (req = false) => t('phone', 'Phone', { name: 'phone', required: req, key: 'telefon' });
const consent = (label = 'I agree to the processing of my personal data as described in the privacy policy.') => t('consent', label, { name: 'consent', required: true, key: 'consent' });
const contact = (withPhone = true, req = false): Draft[] => [first(), last(), email(), ...(withPhone ? [phone(req)] : []), consent()];
const choice = (type: 'radio' | 'select' | 'checkbox', label: string, options: string[], extra: Partial<Draft> = {}) => t(type, label, { options, ...extra });
const pts = (options: string[], points: number[]) => Object.fromEntries(options.map((o, i) => [o, points[i] ?? 0]));

/** Drafts → fields: ids f1…, names from keys, `@key` references turned into ids (jumps) and names (show_if). */
function build(drafts: Draft[]): FormField[] {
  const idOf = new Map<string, string>();
  const nameOf = new Map<string, string>();
  drafts.forEach((d, i) => {
    const id = `f${i + 1}`;
    const name = d.name ?? d.key ?? `feld_${i + 1}`;
    if (d.key) {
      idOf.set(d.key, id);
      nameOf.set(d.key, name);
    }
  });
  const ref = (v: string, m: Map<string, string>) => (v.startsWith('@') ? (m.get(v.slice(1)) ?? v) : v);
  return drafts.map((d, i) => {
    const { key, jumps, show_if, ...rest } = d;
    const out: FormField = { id: `f${i + 1}`, name: d.name ?? key ?? `feld_${i + 1}`, required: false, options: [], ...rest } as FormField;
    if (jumps) out.jumps = jumps.map((j) => ({ op: j.op as any, value: j.value ?? '', goto: j.goto === 'end' ? 'end' : ref(j.goto, idOf) }));
    if (show_if) out.show_if = { field: ref(show_if.field, nameOf), op: show_if.op as any, value: show_if.value ?? '' };
    return out;
  });
}

const THANKS = 'Thanks! We will be in touch soon.';

const defs: (Omit<Template, 'fields'> & { drafts: Draft[] })[] = [
  {
    id: 'kontakt',
    name: "Contact form",
    category: "General",
    description: 'A contact form with name, email, phone, and message fields.',
    kind: 'form',
    mode: 'classic',
    settings: { title: 'Contact us', thank_you: THANKS, submit_text: 'Send message', theme: { preset: 'standard' } },
    drafts: [first(), last(), email(), phone(), t('textarea', 'Your message', { name: 'message', required: true, key: 'nachricht' }), consent()],
  },
  {
    id: 'lead-qualifizierung',
    name: 'Lead qualification',
    category: "Sales",
    description: 'Score and tag leads based on their answers. People without a budget skip ahead to the contact details.',
    kind: 'form',
    mode: 'typeform',
    settings: {
      title: 'Are we a good fit?',
      thank_you: THANKS,
      submit_text: 'Submit',
      auto_advance: true,
      theme: { preset: 'dunkel' },
      welcome: { title: 'Find out in two minutes if we are a good fit', text: 'Answer a few questions and we will follow up with you.', button: "Let’s go" },
      show_result: false,
      endings: [
        { var: 'score', min: 9, max: null, title: 'We are a great fit!', text: 'We will call you today. You scored {{score}} out of 12 points.', redirect_url: '', tag: 'lead:heiss' },
        { var: 'score', min: 5, max: 8, title: 'This looks promising', text: 'We will get back to you with a proposal in the next few days. You scored {{score}} out of 12 points.', redirect_url: '', tag: 'lead:warm' },
        { var: 'score', min: null, max: 4, title: 'Thanks for your interest', text: 'We will send you some resources to help you get ready.', redirect_url: '', tag: 'lead:kalt' },
      ],
    },
    drafts: [
      choice('radio', 'How many people work at your company?', ["Only me", '2 to 5', '6 to 20', 'More than 20'], { key: 'team', required: true, points: pts(["Only me", '2 to 5', '6 to 20', 'More than 20'], [0, 1, 2, 3]) }),
      choice('radio', 'What is your budget for this project?', ['No budget', 'Up to €1,000', '€1,000 to €5,000', 'More than €5,000'], {
        key: 'budget',
        required: true,
        points: pts(['No budget', 'Up to €1,000', '€1,000 to €5,000', 'More than €5,000'], [0, 1, 2, 3]),
        jumps: [{ op: 'eq', value: 'No budget', goto: '@vorname' }],
      }),
      choice('radio', 'When would you like to start?', ['Right away', 'In 1 to 3 months', "Later", 'I am not sure yet'], { key: 'start', required: true, points: pts(['Right away', 'In 1 to 3 months', "Later", 'I am not sure yet'], [3, 2, 1, 0]) }),
      choice('radio', 'Who will make the decision?', ['I will decide on my own', 'I will decide with others', 'I am gathering information for someone else'], { key: 'entscheider', required: true, points: pts(['I will decide on my own', 'I will decide with others', 'I am gathering information for someone else'], [3, 2, 0]) }),
      t('heading', 'How can we reach you?', { key: 'ueberschrift' }),
      ...contact(true, false),
    ],
  },
  {
    id: 'nps-umfrage',
    name: 'Customer survey with NPS',
    category: "Surveys",
    description: 'Ask how likely customers are to recommend you on a scale of 0 to 10, then ask a follow-up question based on their rating.',
    kind: 'survey',
    mode: 'typeform',
    settings: { title: 'How satisfied are you?', thank_you: 'Thank you for your feedback!', theme: { preset: 'ozean' }, auto_advance: true, tags: ['umfrage:nps'] },
    drafts: [
      t('nps', 'How likely are you to recommend us?', { name: 'nps', key: 'nps', required: true }),
      t('textarea', 'What do you like most?', { name: 'gut', key: 'gut', show_if: { field: '@nps', op: 'gte', value: '9' } }),
      t('textarea', 'What could we do better?', { name: 'besser', key: 'besser', show_if: { field: '@nps', op: 'lte', value: '6' } }),
      t('textarea', 'Is there anything else you would like us to know?', { name: 'sonstiges', key: 'sonstiges', show_if: { field: '@nps', op: 'filled' } }),
      t('email', 'If we may follow up with you, enter your email address.', { name: 'email', key: 'email' }),
    ],
  },
  {
    id: 'bewerbung',
    name: 'Job application',
    category: 'Human resources',
    description: 'A two-page job application with a résumé upload, preferred start date, and salary expectations.',
    kind: 'form',
    mode: 'classic',
    settings: { title: 'Apply to join our team', thank_you: 'Thank you for applying. We will be in touch within two weeks.', submit_text: 'Submit application', theme: { preset: 'wald' }, tags: ['bewerbung'] },
    drafts: [
      t('heading', 'About you', { key: 'h1' }),
      first(),
      last(),
      email(),
      phone(),
      t('page_break', '', { key: 'p1' }),
      t('heading', 'Your application', { key: 'h2' }),
      choice('select', 'Which position are you applying for?', ['Customer service', "Sales", 'Marketing', "Accounting", 'General application'], { name: 'stelle', key: 'stelle', required: true }),
      t('date', 'Earliest start date', { name: 'start', key: 'start' }),
      t('number', 'Expected annual salary before tax (€)', { name: 'gehalt', key: 'gehalt', min: 0 }),
      t('file', 'Résumé (PDF)', { name: 'lebenslauf', key: 'cv', required: true }),
      t('file', 'Cover letter and certificates (optional)', { name: 'unterlagen', key: 'unterlagen' }),
      t('textarea', 'Why would you like to work with us?', { name: 'motivation', key: 'motivation' }),
      consent('I consent to the storage of my application data for the recruitment process.'),
    ],
  },
  {
    id: 'event-anmeldung',
    name: 'Event registration',
    category: 'Events',
    description: 'Register attendees, collect dietary preferences, and ask what they want covered.',
    kind: 'form',
    mode: 'classic',
    settings: { title: 'Register for the event', thank_you: 'You are registered! We will email you the details.', submit_text: 'Confirm registration', theme: { preset: 'pastell' }, tags: ['event:angemeldet'] },
    drafts: [
      first(),
      last(),
      email(),
      phone(),
      t('number', 'How many people will attend, including you?', { name: 'personen', key: 'personen', required: true, min: 1, max: 10, value: '1' }),
      choice('checkbox', 'Dietary preferences', ['Vegetarian', 'Vegan', 'Gluten-free', 'Lactose-free', "None"], { name: 'essen', key: 'essen' }),
      t('textarea', 'What question would you like us to answer at the event?', { name: 'frage', key: 'frage' }),
      consent(),
    ],
  },
  {
    id: 'wissensquiz',
    name: 'Scored quiz',
    category: 'Marketing',
    description: 'Use five scored questions as a lead magnet. Show results and apply tags based on the score.',
    kind: 'form',
    mode: 'typeform',
    settings: {
      title: 'How well do you know online marketing?',
      thank_you: 'Thanks for taking the quiz!',
      theme: { preset: 'knallig' },
      auto_advance: true,
      show_result: true,
      welcome: { title: 'How well do you know online marketing?', text: 'Answer five questions in two minutes to get your results.', button: 'Start quiz' },
      endings: [
        { var: 'score', min: 5, max: null, title: 'Expert!', text: 'You got {{score}} out of 5 correct. You know your stuff. Would you like to talk about the next step?', redirect_url: '', tag: 'quiz:profi' },
        { var: 'score', min: 3, max: 4, title: 'Well done', text: 'You got {{score}} out of 5 correct. A few more tips could help you improve.', redirect_url: '', tag: 'quiz:fortgeschritten' },
        { var: 'score', min: null, max: 2, title: 'Keep practising', text: 'You got {{score}} out of 5 correct. We will send you a guide to the basics.', redirect_url: '', tag: 'quiz:einsteiger' },
      ],
    },
    drafts: [
      choice('radio', 'What does SEO stand for?', ['Search Engine Optimization', 'Social Email Outreach', 'Sales Evaluation Overview'], { key: 'q1', required: true, points: { 'Search Engine Optimization': 1 } }),
      choice('radio', 'Which metric shows the percentage of visitors who made a purchase?', ['Bounce rate', 'Conversion rate', 'Reach'], { key: 'q2', required: true, points: { 'Conversion rate': 1 } }),
      choice('radio', 'How many versions of a newsletter do you need to compare results?', ['None', 'One version', 'At least two versions (A/B test)'], { key: 'q3', required: true, points: { 'At least two versions (A/B test)': 1 } }),
      choice('radio', 'What makes a good call to action?', ['One clear goal', 'As many buttons as possible', 'Small grey text'], { key: 'q4', required: true, points: { 'One clear goal': 1 } }),
      choice('radio', 'When can you use an email address for marketing?', ['Whenever it is publicly available', 'Only with valid consent', 'When you know the person\'s name'], { key: 'q5', required: true, points: { 'Only with valid consent': 1 } }),
      t('heading', 'Where should we send your results?', { key: 'ueb' }),
      first(),
      email(),
      consent(),
    ],
  },
  {
    id: 'angebot-handwerk',
    name: 'Quote request for trades',
    category: "Trades & services",
    description: 'Collect the trade, property details, timing, and photos needed to prepare a quote.',
    kind: 'form',
    mode: 'typeform',
    settings: { title: 'Request a quote', thank_you: 'Thanks for your request. We usually send a quote within two business days.', theme: { preset: 'warm' }, auto_advance: true, tags: ['anfrage:handwerk'] },
    drafts: [
      choice('radio', 'What kind of work do you need?', ['Painting', 'Electrical work', 'Plumbing and heating', 'Carpentry', 'Gardening and landscaping', "Other"], { name: 'gewerk', key: 'gewerk', required: true }),
      choice('radio', 'What type of property is it?', ['Apartment', 'Single-family home', 'Multi-family home', 'Commercial property'], { name: 'objekt', key: 'objekt', required: true }),
      t('textarea', 'Briefly describe the work you need', { name: 'beschreibung', key: 'beschreibung', required: true, placeholder: 'For example, paint the living room and hallway. The ceilings are white.' }),
      t('file', 'Upload any photos that could help us', { name: 'fotos', key: 'fotos' }),
      choice('radio', 'When should the work begin?', ['As soon as possible', 'In 1 to 2 months', 'Later this year', 'I am still planning'], { name: 'zeitraum', key: 'zeitraum', required: true }),
      text('Property postal code', { name: 'plz', key: 'plz', required: true }),
      t('heading', 'Where should we send your quote?', { key: 'ueb' }),
      ...contact(true, true),
    ],
  },
  {
    id: 'coaching-erstgespraech',
    name: 'Introductory coaching call',
    category: 'Coaching',
    description: 'Collect goals, urgency, and availability before the introductory call.',
    kind: 'form',
    mode: 'typeform',
    settings: { title: 'Schedule an introductory call', thank_you: 'Thanks! I will suggest some times within 24 hours.', theme: { preset: 'pastell' }, welcome: { title: 'Welcome', text: 'Tell me a little about your situation so we can make the most of our call.', button: "Next" }, tags: ['coaching:erstgespraech'] },
    drafts: [
      t('textarea', 'What is your biggest goal for the next six months?', { name: 'ziel', key: 'ziel', required: true }),
      t('textarea', 'What has been holding you back?', { name: 'hindernis', key: 'hindernis' }),
      t('scale', 'How urgent is this for you?', { name: 'dringlichkeit', key: 'dringlichkeit', required: true, min: 1, max: 10, labels: ['Not urgent', 'Very urgent'] }),
      choice('radio', 'How much time can you set aside each week?', ['Up to 1 hour', '1 to 3 hours', 'More than 3 hours'], { name: 'zeit', key: 'zeit', required: true }),
      t('date_range', 'What date range works for a call?', { name: 'zeitraum', key: 'zeitraum', required: true }),
      ...contact(true, false),
    ],
  },
  {
    id: 'newsletter',
    name: 'Newsletter sign-up',
    category: 'Marketing',
    description: 'Collect an email address, first name, and explicit consent to receive the newsletter.',
    kind: 'form',
    mode: 'classic',
    settings: { title: 'Stay up to date', thank_you: 'Almost done. Please confirm your subscription using the email we just sent you.', submit_text: 'Subscribe', theme: { preset: 'minimal' }, tags: ['newsletter'], consent: { marketing: true, field: 'consent', purposes: ['newsletter'], channels: [], doi: 'inherit' } },
    drafts: [first(), email(), consent('I would like to receive the newsletter. I can unsubscribe at any time.')],
  },
  {
    id: 'terminanfrage',
    name: 'Appointment request',
    category: "Trades & services",
    description: 'Collect a preferred date range and time of day, then confirm the appointment by phone or email.',
    kind: 'form',
    mode: 'classic',
    settings: { title: 'Request an appointment', thank_you: 'Thanks! We will confirm your appointment as soon as possible.', submit_text: 'Request an appointment', theme: { preset: 'ozean' } },
    drafts: [
      choice('select', "What is it about?", ['Consultation', 'Treatment or service', 'Question about an order', "Other"], { name: 'anliegen', key: 'anliegen', required: true }),
      t('date_range', 'What date range works for you?', { name: 'wunschzeitraum', key: 'zeitraum', required: true }),
      choice('radio', 'Time of day', ['Morning', 'Midday', 'Afternoon', 'Evening'], { name: 'tageszeit', key: 'tageszeit' }),
      ...contact(true, true),
    ],
  },
  {
    id: 'csat',
    name: 'Customer satisfaction (star ratings)',
    category: "Surveys",
    description: 'Collect star ratings for your service and product, and ask what went well or could improve.',
    kind: 'survey',
    mode: 'typeform',
    settings: { title: 'How was your experience?', thank_you: 'Thanks for helping us improve!', theme: { preset: 'warm' }, auto_advance: true },
    drafts: [
      t('rating', 'How satisfied are you overall?', { name: 'gesamt', key: 'gesamt', required: true }),
      t('rating', 'How would you rate our service?', { name: 'service', key: 'service', required: true }),
      t('rating', 'How would you rate the product?', { name: 'produkt', key: 'produkt' }),
      t('textarea', 'What could we do better?', { name: 'besser', key: 'besser', show_if: { field: '@gesamt', op: 'lte', value: '3' } }),
      t('textarea', 'What did you like?', { name: 'gefallen', key: 'gefallen', show_if: { field: '@gesamt', op: 'gte', value: '4' } }),
    ],
  },
  {
    id: 'mitarbeiterbefragung',
    name: 'Employee survey',
    category: 'Human resources',
    description: 'An anonymous survey about job satisfaction, collaboration, leadership, and anything else employees want to share.',
    kind: 'survey',
    mode: 'classic',
    settings: { title: 'How are things going on your team?', description: 'This survey is anonymous. We do not collect names.', thank_you: 'Thank you for sharing your feedback!', submit_text: 'Submit', theme: { preset: 'wald' }, notify_team: false },
    drafts: [
      t('scale', 'I enjoy working here.', { name: 'zufriedenheit', key: 'a', required: true, min: 1, max: 5, labels: ['Strongly disagree', 'Strongly agree'] }),
      t('scale', 'Our team works well together.', { name: 'team', key: 'b', required: true, min: 1, max: 5, labels: ['Strongly disagree', 'Strongly agree'] }),
      t('scale', 'I get the feedback I need.', { name: 'feedback', key: 'c', required: true, min: 1, max: 5, labels: ['Strongly disagree', 'Strongly agree'] }),
      t('scale', 'My workload is manageable.', { name: 'belastung', key: 'd', required: true, min: 1, max: 5, labels: ['Strongly disagree', 'Strongly agree'] }),
      t('ranking', 'Rank these improvements by importance.', { name: 'prioritaeten', key: 'prio', options: ['Higher pay', 'More flexible hours', 'Training', 'Better equipment', 'More team events'] }),
      t('textarea', 'What should we change or keep?', { name: 'freitext', key: 'frei' }),
    ],
  },
  {
    id: 'produkt-feedback',
    name: 'Product feedback',
    category: "Surveys",
    description: 'Ask customers to rate the product, rank its features, and tell you what is missing.',
    kind: 'survey',
    mode: 'typeform',
    settings: { title: 'Tell us what you think of the product', thank_you: 'Thank you! We read every response.', theme: { preset: 'dunkel' } },
    drafts: [
      t('rating', 'How much do you like the product?', { name: 'sterne', key: 'sterne', required: true, max: 5 }),
      t('ranking', 'Which features matter most to you?', { name: 'funktionen', key: 'fk', required: true, options: ['Ease of use', 'Speed', 'Reporting', 'Integrations', 'Support'] }),
      t('textarea', 'What is missing?', { name: 'fehlt', key: 'fehlt' }),
      t('email', 'Email address (only if we may follow up)', { name: 'email', key: 'email' }),
    ],
  },
  {
    id: 'webinar-anmeldung',
    name: "Webinar sign-up",
    category: 'Events',
    description: 'Collect the attendee\'s name, email address, and topics of interest.',
    kind: 'form',
    mode: 'classic',
    settings: { title: 'Register for the free webinar', thank_you: 'You are registered! We will email you the link.', submit_text: 'Reserve your spot', theme: { preset: 'ozean' }, tags: ['webinar:angemeldet'] },
    drafts: [first(), email(), choice('checkbox', 'What are you most interested in?', ["Basics", 'Practical examples', 'Tools', 'Questions and answers'], { name: 'themen', key: 'themen' }), consent()],
  },
  {
    id: 'reklamation',
    name: 'Support request or complaint',
    category: 'Support',
    description: 'Give the support team the order number, issue, photos, and requested priority.',
    kind: 'form',
    mode: 'classic',
    settings: { title: 'How can we help?', thank_you: 'Thanks for getting in touch. We will get back to you as soon as possible.', submit_text: 'Send request', theme: { preset: 'standard' }, tags: ['support:anfrage'] },
    drafts: [
      text('Order or invoice number', { name: 'bestellnummer', key: 'nr' }),
      choice('select', "What happened?", ['Damaged item', 'Wrong item delivered', 'Item does not work', 'Incorrect invoice', "Other"], { name: 'problem', key: 'problem', required: true }),
      t('textarea', 'Describe the issue', { name: 'beschreibung', key: 'beschreibung', required: true }),
      t('file', 'Photo or screenshot', { name: 'foto', key: 'foto' }),
      choice('radio', 'How urgent is it?', ['Can wait', 'As soon as you can', "Urgent"], { name: 'dringlichkeit', key: 'dringlich', required: true }),
      ...contact(true, false),
    ],
  },
  {
    id: 'preisrechner-maler',
    name: 'Painting estimate calculator',
    category: "Trades & services",
    description: 'Estimate the price using the wall area, number of windows and doors, and ceiling work. Then collect the customer\'s contact details.',
    kind: 'form',
    mode: 'typeform',
    settings: { title: 'Get a painting estimate in one minute', thank_you: 'Thanks! We will get back to you with a firm quote.', theme: { preset: 'warm' }, auto_advance: true, tags: ['rechner:maler'] },
    drafts: [
      t('number', 'What is the total wall area in square metres?', { name: 'flaeche', key: 'flaeche', required: true, min: 1, max: 2000, placeholder: 'For example, 85' }),
      t('number', 'How many windows and doors need painting?', { name: 'fenster', key: 'fenster', min: 0, max: 100, value: '0' }),
      choice('radio', 'Do the ceilings need painting too?', ['Yes', 'No'], { name: 'decke', key: 'decke', required: true, points: { Yes: 5, No: 0 } }),
      t('calculator', 'Estimated price (excluding tax, non-binding)', { name: 'richtpreis', key: 'richtpreis', formula: 'flaeche * (12 + decke) + fenster * 25', format: 'currency', hint: 'Walls cost €12 per m². Add €5 per m² for ceilings and €25 for each window or door.' }),
      t('heading', 'Would you like a firm quote?', { key: 'ueb' }),
      ...contact(true, false),
    ],
  },
  {
    id: 'immobilien-anfrage',
    name: 'Property inquiry',
    category: "Sales",
    description: 'Ask different questions based on whether the visitor wants to buy or rent.',
    kind: 'form',
    mode: 'typeform',
    settings: { title: 'Find your ideal property', thank_you: 'Thank you. We will look for suitable properties and get back to you.', theme: { preset: 'ozean' }, auto_advance: true, tags: ['immobilie:suche'] },
    drafts: [
      choice('radio', 'Are you looking to buy or rent?', ['Buy', 'Rent'], {
        name: 'art',
        key: 'art',
        required: true,
        jumps: [{ op: 'eq', value: 'Rent', goto: '@miete' }],
      }),
      choice('radio', 'What is your purchase budget?', ['Up to €250,000', '€250,000 to €500,000', 'More than €500,000'], { name: 'kaufpreis', key: 'kauf', required: true, jumps: [{ op: 'filled', goto: '@zimmer' }] }),
      choice('radio', 'What is your monthly rent budget before utilities?', ['Up to €800', '€800 to €1,500', 'More than €1,500'], { name: 'miete', key: 'miete', required: true }),
      t('scale', 'How many rooms do you need at a minimum?', { name: 'zimmer', key: 'zimmer', required: true, min: 1, max: 8, labels: ['1', '8'] }),
      text('Which town or neighbourhood are you looking in?', { name: 'ort', key: 'ort', required: true }),
      ...contact(true, false),
    ],
  },
  {
    id: 'kursanmeldung',
    name: 'Course registration',
    category: 'Events',
    description: 'Let participants choose a course and time, provide billing details, and accept the terms and conditions.',
    kind: 'form',
    mode: 'classic',
    settings: { title: 'Register for a course', thank_you: 'Thanks for registering! We will email you a confirmation.', submit_text: 'Confirm registration', theme: { preset: 'wald' }, tags: ['kurs:angemeldet'] },
    drafts: [
      t('heading', 'Your course', { key: 'h1' }),
      choice('select', "Course", ['Beginner course', 'Intermediate course', 'Intensive weekend course'], { name: 'kurs', key: 'kurs', required: true }),
      choice('radio', 'Session', ['Monday evening', 'Saturday morning', 'Live online'], { name: 'termin', key: 'termin', required: true }),
      t('heading', 'Your details', { key: 'h2' }),
      first(),
      last(),
      email(),
      text('Billing address (street, postal code, city)', { name: 'address', key: 'adresse', required: true }),
      consent('I have read and accept the terms and conditions.'),
    ],
  },
  {
    id: 'bestellung-zahlung',
    name: 'Order and payment',
    category: 'Shop',
    description: 'Collect contact details and accept Stripe payment for a product from your catalogue.',
    kind: 'form',
    mode: 'typeform',
    needs_product: true,
    settings: { title: 'Order now', thank_you: 'Thanks for your order!', theme: { preset: 'standard' }, tags: ['bestellung:formular'] },
    drafts: [
      first(),
      last(),
      email(),
      text('Shipping address (street, postal code, city)', { name: 'address', key: 'adresse', required: true }),
      t('textarea', 'Order notes', { name: 'anmerkung', key: 'anmerkung' }),
      consent('I have read and accept the terms and conditions and the withdrawal policy.'),
      t('payment', 'Payment', { name: 'zahlung', key: 'zahlung', product_id: '' }),
    ],
  },
  {
    id: 'gewinnspiel',
    name: 'Prize draw',
    category: 'Marketing',
    description: 'Collect entries with a contest question, acceptance of the contest rules, and an optional newsletter sign-up.',
    kind: 'form',
    mode: 'classic',
    settings: { title: 'Enter for a chance to win', thank_you: 'Your entry is in. Good luck!', submit_text: 'Enter the draw', theme: { preset: 'knallig' }, tags: ['gewinnspiel'] },
    drafts: [
      first(),
      last(),
      email(),
      t('text', 'Contest question: What is the capital of Germany?', { name: 'antwort', key: 'antwort', required: true }),
      t('consent', 'I accept the contest rules.', { name: 'consent', key: 'consent', required: true }),
      t('checkbox', 'I would like to receive email updates. I can unsubscribe at any time.', { name: 'newsletter', key: 'newsletter' }),
    ],
  },
  {
    id: 'umzug-angebot',
    name: 'Moving quote',
    category: "Trades & services",
    description: 'Ask for both addresses, the floor area, and the floor level, then calculate an estimated moving price.',
    kind: 'form',
    mode: 'typeform',
    settings: { title: 'Plan your move', thank_you: 'Thanks! We will email you a firm quote.', theme: { preset: 'ozean' }, auto_advance: true, tags: ['anfrage:umzug'] },
    drafts: [
      text('What postal code are you moving from?', { name: 'plz_von', key: 'von', required: true }),
      text('What postal code are you moving to?', { name: 'plz_nach', key: 'nach', required: true }),
      t('date', 'When would you like to move?', { name: 'datum', key: 'datum' }),
      t('number', 'What is your living area in square metres?', { name: 'flaeche', key: 'flaeche', required: true, min: 10, max: 500 }),
      choice('radio', 'Which floor do you live on if there is no lift?', ['Ground floor', 'First or second floor', 'Third floor or higher'], { name: 'etage', key: 'etage', required: true, points: pts(['Ground floor', 'First or second floor', 'Third floor or higher'], [0, 3, 6]) }),
      choice('checkbox', 'Do you need any additional services?', ['Packing service', 'Furniture assembly', 'Temporary no-parking zone', 'Storage'], { name: 'extras', key: 'extras', points: pts(['Packing service', 'Furniture assembly', 'Temporary no-parking zone', 'Storage'], [250, 150, 90, 120]) }),
      t('calculator', 'Estimated price (excluding tax, non-binding)', { name: 'richtpreis', key: 'richtpreis', formula: '350 + flaeche * 6 + etage * flaeche * 0.4 + extras', format: 'currency' }),
      ...contact(true, true),
    ],
  },
  {
    id: 'reservierung',
    name: 'Restaurant reservation',
    category: "Trades & services",
    description: 'Collect the date, time, number of guests, and occasion for a restaurant reservation.',
    kind: 'form',
    mode: 'classic',
    settings: { title: 'Book a table', thank_you: 'Thanks! We will confirm your reservation by email or phone.', submit_text: 'Request reservation', theme: { preset: 'elegant' } },
    drafts: [
      t('date', 'Date', { name: 'datum', key: 'datum', required: true }),
      choice('select', "Time", ['12:00', '12:30', '13:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30'], { name: 'uhrzeit', key: 'uhrzeit', required: true }),
      t('number', 'Number of guests', { name: 'personen', key: 'personen', required: true, min: 1, max: 20, value: '2' }),
      choice('select', 'Occasion', ['No special occasion', "Birthday", 'Anniversary', 'Business meal', "Other"], { name: 'anlass', key: 'anlass' }),
      first(),
      phone(true),
      email(),
      consent(),
    ],
  },
  {
    id: 'probetraining',
    name: 'Trial fitness session',
    category: "Trades & services",
    description: 'Ask about fitness goals, training experience, and availability for a free trial session.',
    kind: 'form',
    mode: 'typeform',
    settings: { title: 'Free trial session', thank_you: 'Thanks! We will get in touch to schedule your trial session.', theme: { preset: 'knallig' }, auto_advance: true, tags: ['probetraining'] },
    drafts: [
      choice('radio', 'What is your goal?', ['Lose weight', 'Build muscle', 'Improve fitness', 'Improve back strength and mobility', 'Make time for exercise'], { name: 'ziel', key: 'ziel', required: true }),
      t('scale', 'How much training experience do you have?', { name: 'erfahrung', key: 'erfahrung', required: true, min: 1, max: 10, style: 'slider', labels: ['Beginner', 'Expert'] }),
      t('date_range', 'What date range works for your trial session?', { name: 'zeitraum', key: 'zeitraum', required: true }),
      ...contact(true, true),
    ],
  },
  {
    id: 'steuerberater-erstgespraech',
    name: 'Introductory tax consultation',
    category: "Trades & services",
    description: 'Collect business structure, revenue, support needs, and the best time to call back.',
    kind: 'form',
    mode: 'classic',
    settings: { title: 'Request an introductory consultation', thank_you: 'Thanks! We will call you at your preferred time.', submit_text: 'Request a callback', theme: { preset: 'minimal' }, tags: ['anfrage:steuerberatung'] },
    drafts: [
      choice('select', 'What is your business structure?', ['Sole proprietor or freelancer', 'GbR', 'GmbH / UG', 'Association', 'I am starting a business'], { name: 'rechtsform', key: 'rechtsform', required: true }),
      choice('select', 'What is your annual revenue?', ['Up to €25,000', '€25,000 to €100,000', '€100,000 to €500,000', 'More than €500,000'], { name: 'umsatz', key: 'umsatz' }),
      choice('checkbox', 'What do you need help with?', ["Accounting", 'Annual financial statements', 'Tax return', 'Payroll', 'Business formation advice'], { name: 'anliegen', key: 'anliegen', required: true }),
      choice('radio', 'When can we call you?', ['Morning', 'Afternoon', 'Evening'], { name: 'rueckruf', key: 'rueckruf' }),
      ...contact(true, true),
    ],
  },
  {
    id: 'fotoshooting',
    name: 'Photo shoot inquiry',
    category: "Trades & services",
    description: 'Let clients choose a photography style and share the occasion, preferred dates, and contact details. Add style images in the editor.',
    kind: 'form',
    mode: 'typeform',
    settings: { title: 'Plan your photo shoot', thank_you: 'Thanks! I will get back to you with ideas and a quote.', theme: { preset: 'elegant' }, auto_advance: true, tags: ['anfrage:foto'] },
    drafts: [
      t('picture_choice', 'Which photography style do you prefer?', { name: 'stil', key: 'stil', required: true, options: ['Natural and bright', 'Dark and dramatic', 'Playful and colourful', 'Black and white'], images: ['', '', '', ''] }),
      choice('radio', 'What do you need the photos for?', ['Job application or business', 'Family or couples', 'Wedding', "Products", "Other"], { name: 'anlass', key: 'anlass', required: true }),
      t('date_range', 'What date range works for the photo shoot?', { name: 'zeitraum', key: 'zeitraum' }),
      t('textarea', 'Is there anything else we should know?', { name: 'wunsch', key: 'wunsch' }),
      ...contact(true, false),
    ],
  },
  {
    id: 'vertrag-unterschrift',
    name: 'Signed consent',
    category: "General",
    description: 'Collect a signature using a touchscreen or mouse, for example for photo or participation consent.',
    kind: 'form',
    mode: 'classic',
    settings: { title: 'Consent form', description: 'Read the statement and sign below.', thank_you: 'Thank you. We received your signed consent form.', submit_text: 'Submit signed form', theme: { preset: 'minimal' } },
    drafts: [
      first(),
      last(),
      email(),
      t('heading', 'I consent to the use of photos and videos in which I appear for public relations purposes.', { key: 'text' }),
      t('date', 'Date', { name: 'datum', key: 'datum', required: true }),
      t('signature', 'Signature', { name: 'unterschrift', key: 'unterschrift', required: true }),
      consent(),
    ],
  },
];

export const TEMPLATES: Template[] = defs.map(({ drafts, ...rest }) => ({ ...rest, fields: build(drafts) }));

export const templateById = (id: string) => TEMPLATES.find((x) => x.id === id);
export const TEMPLATE_CATEGORIES = [...new Set(TEMPLATES.map((x) => x.category))];

/** A short list for the gallery (no fields). */
export const templateCard = (x: Template) => ({ id: x.id, name: x.name, category: x.category, description: x.description, kind: x.kind, mode: x.mode, needs_product: !!x.needs_product, fields: x.fields.filter((f) => !['heading', 'page_break', 'hidden'].includes(f.type)).length, features: featuresOf(x) });

function featuresOf(x: Template): string[] {
  const out: string[] = [];
  if (x.mode === 'typeform') out.push("One question after another");
  if (x.fields.some((f) => f.jumps?.length)) out.push("Jumps");
  if (x.settings.endings?.length || x.fields.some((f) => f.points)) out.push("Points & scoring");
  if (x.fields.some((f) => f.type === 'calculator')) out.push("Calculator");
  if (x.fields.some((f) => f.type === 'payment')) out.push("Payment");
  if (x.fields.some((f) => f.type === 'file')) out.push("File upload");
  if (x.fields.some((f) => f.type === 'signature')) out.push("Signature");
  return out;
}

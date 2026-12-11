import { DEFAULT_SETTINGS, newBlock, newSection, type EmailDesign, type EmailSettings, type Section } from './email-render.js';

/** Starter designs for the email builder (shared by the editor and GET /api/email-builder/starters). */

const design = (sections: Section[], settings: Partial<EmailSettings> = {}): EmailDesign => ({ version: 1, settings: { ...DEFAULT_SETTINGS, ...settings }, sections });
const footer = () => newSection(1, [[newBlock('footer')]]);
const logo = () => newSection(1, [[newBlock('heading', { text: '{{location.name}}', level: 3 }, { align: 'center', paddingY: 20 })]]);

export interface Starter {
  key: string;
  name: string;
  description: string;
  subject: string;
  build: () => EmailDesign;
}

export const STARTERS: Starter[] = [
  {
    key: 'newsletter',
    name: 'Newsletter',
    description: "Cover image, intro, two articles side by side, social links",
    subject: 'News from {{location.name}}',
    build: () =>
      design(
        [
          logo(),
          newSection(1, [[newBlock('image', { alt: 'Cover image' }, { paddingX: 0, paddingY: 0 })]]),
          newSection(1, [
            [
              newBlock('heading', { text: 'What is new at {{location.name}}', level: 1 }),
              newBlock('text', { text: 'Hello {{contact.first_name|}},\n\nHere are the key updates from the past few weeks.' }),
            ],
          ]),
          newSection(2, [
            [newBlock('image', { alt: 'Article 1' }), newBlock('heading', { text: 'Article one', level: 3 }), newBlock('text', { text: 'A few sentences about the topic. [Read more](https://example.com)' })],
            [newBlock('image', { alt: 'Article 2' }), newBlock('heading', { text: 'Article two', level: 3 }), newBlock('text', { text: 'A few sentences about the topic. [Read more](https://example.com)' })],
          ]),
          newSection(1, [[newBlock('divider'), newBlock('social')]]),
          footer(),
        ],
      ),
  },
  {
    key: 'offer',
    name: "Quote",
    description: "Big discount banner with a button and countdown text",
    subject: '{{contact.first_name|Hello}}, 20% off through Sunday',
    build: () => {
      const hero = newSection(1, [
        [
          newBlock('heading', { text: '20% off everything', level: 1 }, { align: 'center', color: '#ffffff', fontSize: 36, paddingY: 24 }),
          newBlock('text', { text: 'Through Sunday only. Enter code **AUTUMN20** at checkout.' }, { align: 'center', color: '#e0e7ff' }),
          newBlock('button', { label: 'Save now', href: 'https://example.com/shop', background: '#f59e0b', textColor: '#111827' }, { align: 'center', paddingY: 20 }),
        ],
      ]);
      hero.style = { background: '#1e3a8a', paddingY: 24, paddingX: 0 };
      return design([
        logo(),
        hero,
        newSection(1, [[newBlock('text', { text: 'Hello {{contact.first_name|}},\n\nAs a thank-you for your loyalty, enjoy 20% off everything this week. The offer ends Sunday at 11:59 p.m.' })]]),
        newSection(3, [
          [newBlock('heading', { text: '✓ Free shipping', level: 3 }, { align: 'center', fontSize: 15 })],
          [newBlock('heading', { text: '✓ 30-day returns', level: 3 }, { align: 'center', fontSize: 15 })],
          [newBlock('heading', { text: '✓ Personal support', level: 3 }, { align: 'center', fontSize: 15 })],
        ]),
        footer(),
      ]);
    },
  },
  {
    key: 'event',
    name: "Event invitation",
    description: "Invitation with when/where in two columns and a sign-up button",
    subject: 'Invitation: Our summer party on July 12',
    build: () =>
      design(
        [
          logo(),
          newSection(1, [
            [
              newBlock('image', { alt: 'Event image' }, { paddingX: 0, paddingY: 0 }),
              newBlock('heading', { text: "You're invited!", level: 1 }, { align: 'center', paddingY: 20 }),
              newBlock('text', { text: 'Hello {{contact.first_name}},\n\nWe are celebrating, and you are invited. Join us for good conversation, music, and food.' }, { align: 'center' }),
            ],
          ]),
          newSection(2, [
            [newBlock('heading', { text: "When", level: 3 }, { align: 'center' }), newBlock('text', { text: 'Saturday, July 12\n4:00–10:00 p.m.' }, { align: 'center' })],
            [newBlock('heading', { text: 'Where', level: 3 }, { align: 'center' }), newBlock('text', { text: '{{location.name}}\n{{location.address|Address to be confirmed}}' }, { align: 'center' })],
          ]),
          newSection(1, [[newBlock('button', { label: "RSVP now", href: 'https://example.com/anmeldung' }, { align: 'center', paddingY: 20 }), newBlock('text', { text: 'Please RSVP by July 1.' }, { align: 'center', color: '#6b7280', fontSize: 14 })]]),
          footer(),
        ],
        { background: '#fef3c7' },
      ),
  },
  {
    key: 'review',
    name: "Review request",
    description: "A short request for a Google review with a big button",
    subject: "How was it at {{location.name}}?",
    build: () =>
      design([
        logo(),
        newSection(1, [
          [
            newBlock('heading', { text: 'How was your experience?', level: 1 }, { align: 'center', paddingY: 20 }),
            newBlock('text', { text: 'Hello {{contact.first_name|}},\n\nThank you for choosing us. Your honest review helps us and other customers, and takes only 30 seconds.' }, { align: 'center' }),
            newBlock('heading', { text: '★★★★★', level: 2 }, { align: 'center', color: '#f59e0b', fontSize: 32 }),
            newBlock('button', { label: 'Leave a review', href: 'https://' }, { align: 'center', paddingY: 16 }),
            newBlock('text', { text: 'Something did not go as expected? Reply to this email and we will help.' }, { align: 'center', color: '#6b7280', fontSize: 14 }),
          ],
        ]),
        footer(),
      ]),
  },
  {
    key: 'welcome',
    name: "Welcome",
    description: "Welcome for new contacts with three next steps",
    subject: 'Welcome to {{location.name}}, {{contact.first_name|glad you are here}}!',
    build: () =>
      design([
        logo(),
        newSection(1, [
          [
            newBlock('heading', { text: 'Welcome aboard, {{contact.first_name|}}!', level: 1 }),
            newBlock('text', { text: 'We are glad you are here. Here are your next steps:\n\n1. Complete your profile\n2. Book an introductory call\n3. Read our newsletter for practical tips' }),
            newBlock('button', { label: "Book appointments", href: 'https://example.com/termin' }, { align: 'left' }),
            newBlock('text', { text: 'Questions? Just reply to this email.\n\nBest regards,\n{{location.name}}' }),
          ],
        ]),
        footer(),
      ]),
  },
  {
    key: 'letter',
    name: "Plain letter",
    description: "Text only, like a personal email",
    subject: 'A quick question, {{contact.first_name|}}',
    build: () =>
      design(
        [
          newSection(1, [[newBlock('text', { text: 'Hello {{contact.first_name|}},\n\nI wanted to reach out personally.\n\nBest regards,\n{{location.name}}' }, { paddingY: 24 })]]),
          newSection(1, [[newBlock('footer', { text: '' }, { align: 'left' })]]),
        ],
        { background: '#ffffff' },
      ),
  },
];

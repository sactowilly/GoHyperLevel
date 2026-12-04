import { createHash } from 'node:crypto';

/**
 * Legal texts of the hosted service as editable templates (Terms, DPA, privacy policy, imprint). The defaults are
 * starting points with placeholders – NOT legal advice: the operator has them checked and fills them in
 * (Agency → Cloud → Legal). Each change creates a new version; every signup stores which versions it accepted.
 *
 * Placeholders: {{operator.name}}, {{operator.address}}, {{operator.email}}, {{operator.phone}}, {{operator.vat_id}},
 * {{operator.register}}, {{operator.representative}}, {{operator.hosting}} (hosting provider and server location), {{service}} (product name), {{customer.company}},
 * {{customer.email}}, {{date}}, {{version}}, {{trial_days}}, {{grace_days}}, {{retention_days}}, {{deletion_notice_days}}.
 */

export const LEGAL_DOCS = ['agb', 'avv', 'datenschutz', 'impressum'] as const;
export type LegalDoc = (typeof LEGAL_DOCS)[number];
export const isLegalDoc = (v: unknown): v is LegalDoc => LEGAL_DOCS.includes(v as LegalDoc);

export const LEGAL_TITLE: Record<LegalDoc, string> = {
  agb: 'Terms of Service',
  avv: 'Data Processing Agreement',
  datenschutz: 'Privacy Policy',
  impressum: "Imprint",
};
/** Which documents a signup must accept (the imprint is information only). */
export const ACCEPTED_DOCS: LegalDoc[] = ['agb', 'avv', 'datenschutz'];

const NOTE = `> **Template – not legal advice.** This text is a starting point with placeholders. Have a qualified lawyer review and adapt it before use. Remove this note afterward.`;

export const DEFAULT_LEGAL: Record<LegalDoc, string> = {
  agb: `${NOTE}

## 1. Scope and contracting parties

These terms apply to business customers' use of {{service}} (the “Cloud”). The contracting party is {{operator.name}}, {{operator.address}} (the “Provider”). Any different customer terms apply only if the Provider agrees to them in writing.

The offer is exclusively for businesses within the meaning of § 14 of the German Civil Code (BGB), public-law legal entities, and special public-law funds (B2B only). Consumers within the meaning of § 13 BGB cannot enter into a contract. During signup, the customer confirms that they are acting as a business, by providing a VAT identification number or making an express declaration. The Provider may request evidence and may terminate without notice any contract concluded with a consumer contrary to this declaration.

## 2. Service

The Provider makes the {{service}} software available as a hosted application (software as a service) under the selected plan. Every plan includes all features; plans differ in the number of users and, for the Agency plan, in white-labeling and client accounts. The service scope is based on the description on the pricing page at the time the contract is concluded.

## 3. Contract formation and trial

The contract is formed when the customer confirms their e-mail address and completes signup. The trial lasts {{trial_days}} days and is free of charge. Unless canceled before the trial ends, the contract converts to a paid subscription if a payment method has been added.

## 4. Prices and payment

The prices shown on the pricing page when the contract is concluded apply. A fixed price is charged per company, with no per-user fee. Billing is in advance, monthly or annually, through the payment service Stripe. Usage above fair-use limits (for example, SMS) may be charged at cost plus a surcharge; the limits are shown in the application.

## 5. Term and cancellation

The subscription continues for an indefinite term and may be canceled at any time, effective at the end of the paid period, under “Cloud account” in the application. The right to terminate for cause remains unaffected.

## 6. Late payment

If a payment fails, the Provider notifies the customer and grants a {{grace_days}}-day grace period. Afterward, the account becomes read-only (data remains viewable and exportable). After a further {{retention_days}} days, the Provider offers a data export and announces deletion. If payment has not been received, the data is deleted after {{deletion_notice_days}} days.

## 7. Customer obligations

The customer must protect their sign-in credentials, use the Cloud lawfully, and ensure they have the necessary consent and legal basis for their contacts. Misuse (such as spam, phishing, or unlawful content) entitles the Provider to pause sending, take websites and forms offline, or suspend the account. If complaint or bounce rates for sent e-mail exceed the limits shown in the application, sending is paused automatically. The Provider will notify the customer of each such measure and its reasons. Reports of unlawful content can be submitted through the reporting form on the Provider's website.

## 8. Availability and maintenance

The Provider will use reasonable efforts to maintain high availability. Maintenance will be announced in advance where possible. The status page shows current service availability.

## 9. Privacy, customer data, and export

The Provider processes personal data about the customer's contacts as a processor under the Data Processing Agreement (DPA). The customer owns its data and may export it at any time (ZIP containing JSON, CSV, and files) and delete its account.

## 10. Liability

The Provider is liable without limitation for intent and gross negligence, for injury to life, body, or health, and under the German Product Liability Act. For slightly negligent breaches of material contractual duties, liability is limited to foreseeable damages typical for the contract. Otherwise, liability is excluded.

## 11. Changes

The Provider may amend these terms with effect for the future. Changes will be communicated to the customer in good time and will apply unless the customer objects within four weeks.

## 12. Final provisions

The laws of Germany apply, excluding the UN Convention on Contracts for the International Sale of Goods. Where legally permitted, the place of jurisdiction is the Provider's registered office.

Stand: {{date}} · Version {{version}}`,

  avv: `${NOTE}

## Data Processing Agreement under Article 28 GDPR

between **{{customer.company}}** (controller, the “Customer”) and **{{operator.name}}**, {{operator.address}} (processor, the “Provider”).

## 1. Subject matter and term

The Provider processes personal data on behalf of the Customer while providing {{service}}. The term follows the main agreement (Terms of Service).

## 2. Nature and purpose of processing

Storage, display, linking, and transmission of contact, communication, appointment, billing, and other data that the Customer enters or imports into the application or collects through forms, channels, and integrations, for the purpose of the Customer's CRM, communications, marketing, and administration.

## 3. Categories of data and data subjects

Data: names, contact details, communication content, appointments, contract and billing data, and usage data. Data subjects: the Customer's customers, prospects, employees, and business partners.

## 4. Provider obligations

- Process data only on the Customer's documented instructions (use of the application constitutes an instruction).
- Ensure personnel are bound by confidentiality.
- Maintain appropriate technical and organizational measures under Article 32 GDPR (see Annex 1).
- Assist with data subject requests (access, rectification, and erasure); the application provides per-contact export and deletion.
- Assist with data protection impact assessments and personal data breach reports; the Provider will notify the Customer of breaches without undue delay.
- Delete or return all data after the contract ends (export is available in the application; deletion follows the Terms of Service retention periods).
- Provide the information needed to demonstrate compliance and permit audits.

## 5. Sub-processors

The Customer authorizes the sub-processors listed in Annex 2. The Provider will give advance notice of changes; the Customer may object for a good reason.

## 6. Support access

The Provider accesses the Customer's account only after the Customer has granted support access in the application. Each access is logged and visible to the Customer in the log.

## 7. Transfers to third countries

The servers on which the data is processed are operated by {{operator.hosting}}. Transfers to third countries take place only under the conditions in Articles 44 et seq. GDPR. [Add any safeguards applicable to sub-processors outside the EU.]

## Annex 1 – Technical and organizational measures

[Physical access control, system access control, data access control, encryption (data in transit and stored credentials), tenant separation, logging, backups, and recoverability – to be completed by the Provider.]

## Annex 2 – Sub-processors

- Payment processing: Stripe Payments Europe, Ltd.
- Hosting: {{operator.hosting}}
- E-mail delivery for system messages: [Add provider]

Stand: {{date}} · Version {{version}} · Kunde: {{customer.company}}`,

  datenschutz: `${NOTE}

## 1. Controller

{{operator.name}}, {{operator.address}} · E-Mail: {{operator.email}}

## 2. Data we process and why

- **Visiting pricing and signup pages:** No cookies are set and no tracking services are used. The server briefly processes technically necessary connection data (IP address and timestamp) to deliver the page and prevent abuse (Article 6(1)(f) GDPR).
- **Signup:** Company name, name, e-mail address, selected plan, and password hash or Google identifier are processed to perform the contract (Article 6(1)(b) GDPR). After submission, we set a technically necessary cookie that associates completion of signup with the same browser.
- **Payment:** Payment is processed through Stripe. Payment data goes directly to Stripe, not to us.
- **Consent records:** The version and time of acceptance of the Terms of Service, DPA, and this policy (Article 6(1)(c) and (f) GDPR).
- **Google sign-in:** We receive the verified e-mail address and name.

## 3. Recipients

Stripe (payment processing), {{operator.hosting}} (hosting), and [e-mail provider]. Each is covered by a data processing agreement or equivalent framework.

## 4. Retention period

Contract data is retained while the account exists and for any period required by law. Signup drafts that are not completed are deleted after a short time.

## 5. Your rights

You may request access, rectification, erasure, restriction, and data portability (available as an export in the application), object to processing, and lodge a complaint with a supervisory authority.

Stand: {{date}} · Version {{version}}`,

  impressum: `${NOTE}

## Information under Section 5 of the German Digital Services Act (DDG)

{{operator.name}}
{{operator.address}}

Represented by: {{operator.representative}}

Contact: {{operator.email}} · {{operator.phone}}

Commercial register: {{operator.register}}

VAT ID: {{operator.vat_id}}

Responsible for content: {{operator.representative}}`,
};

export interface LegalVars {
  operator: { name: string; street: string; zip_city: string; country: string; email: string; phone: string; vat_id: string; register: string; representative: string; hosting?: string };
  service: string;
  company?: string;
  email?: string;
  trial_days: number;
  grace_days: number;
  retention_days: number;
  deletion_notice_days: number;
  version: number;
  date: string;
}

/** Fills the placeholders; empty values and unknown names stay visible as {{…}} so nothing is published half-done. */
export function fillLegal(body: string, v: LegalVars): string {
  const o = v.operator;
  const address = [o.street, o.zip_city, o.country].filter(Boolean).join(', ');
  const map: Record<string, string> = {
    'operator.name': o.name,
    'operator.address': address,
    'operator.email': o.email,
    'operator.phone': o.phone,
    'operator.vat_id': o.vat_id,
    'operator.register': o.register,
    'operator.representative': o.representative,
    'operator.hosting': o.hosting ?? '',
    service: v.service,
    'customer.company': v.company ?? '',
    'customer.email': v.email ?? '',
    date: v.date,
    version: String(v.version),
    trial_days: String(v.trial_days),
    grace_days: String(v.grace_days),
    retention_days: String(v.retention_days),
    deletion_notice_days: String(v.deletion_notice_days),
  };
  return body.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, k: string) => (map[k] ? map[k] : m));
}

/** Placeholders still unfilled in a rendered text (for the operator's warning). */
export const openPlaceholders = (rendered: string): string[] => [...new Set([...rendered.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1]))];

export const legalHash = (body: string) => createHash('sha256').update(body).digest('hex');

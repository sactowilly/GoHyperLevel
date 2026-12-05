import { escapeHtml } from '../core/template.js';

/**
 * System emails of the hosted service (English, short, one action each). `composeMail` returns subject, plain text
 * and a plain HTML version; the module sends them through the operator's mail sub-account.
 */

export type MailKind =
  | 'verify'
  | 'account_exists'
  | 'welcome'
  | 'invite'
  | 'trial_ending'
  | 'trial_expired'
  | 'payment_failed'
  | 'payment_reminder'
  | 'read_only'
  | 'deletion_scheduled'
  | 'self_delete'
  | 'deleted'
  | 'subscribed'
  | 'cancel_scheduled'
  | 'canceled'
  | 'plan_changed'
  /** A free-form notice (abuse decisions, statements of reasons): `subject`, `lines`, optional `button` + `link`. */
  | 'notice';

export interface MailVars {
  brand: string;
  name?: string;
  company?: string;
  link?: string;
  support?: string;
  [k: string]: string | number | string[] | undefined;
}

interface Spec {
  subject: string;
  lines: string[];
  button?: string;
}

const v = (x: unknown) => String(x ?? '');

const SPECS: Record<MailKind, (m: MailVars) => Spec> = {
  verify: (m) => ({
    subject: `Confirm your email address – ${m.brand}`,
    lines: [`Hello ${v(m.name) || 'and welcome'},`, `You requested an account for “${v(m.company)}” at ${m.brand}. Click once to confirm your email address and continue.`, 'This link is valid for 24 hours. If you did not make this request, you can ignore this email.'],
    button: 'Confirm email address',
  }),
  account_exists: (m) => ({
    subject: `You already have an account at ${m.brand}`,
    lines: ['Hello,', `An account at ${m.brand} already uses this email address. Sign in, or reset your password from the sign-in page if you forgot it.`, 'If you did not try to sign in, you can ignore this email.'],
    button: 'Sign in',
  }),
  welcome: (m) => ({
    subject: `Welcome to ${m.brand} – your account is ready`,
    lines: [
      `Hello ${v(m.name) || ''}`.trim() + ',',
      `Your account “${v(m.company)}” is ready (plan: ${v(m.plan)}${m.trial_end ? `, trial ends ${v(m.trial_end)}` : ''}).`,
      'Here is a quick way to get started:',
      ...((m.checklist as string[] | undefined) ?? []).map((x) => `• ${x}`),
      m.support ? `Questions? Contact us at ${v(m.support)}` : '',
    ].filter(Boolean),
    button: 'Open account',
  }),
  invite: (m) => ({
    subject: `${v(m.inviter) || 'Your team'} invited you to ${v(m.company)}`,
    lines: [`Hello ${v(m.name) || ''}`.trim() + ',', `${v(m.inviter) || 'Your team'} invited you to “${v(m.company)}” at ${m.brand}. Set your password to get started.`, 'This link is valid for 7 days and can only be used once.'],
    button: "Set a password",
  }),
  trial_ending: (m) => ({
    subject: `Your trial ends in ${v(m.days)} days`,
    lines: [`Hello ${v(m.name) || ''}`.trim() + ',', `Your ${m.brand} trial ends on ${v(m.trial_end)}. ${m.card ? 'Your subscription will continue automatically after the trial.' : 'Choose a plan and payment method now to keep working without interruption; otherwise, your account will become read-only.'}`, 'You can cancel at any time and export all your data.'],
    button: 'View subscription',
  }),
  trial_expired: (m) => ({
    subject: `Your trial has ended – your account is now read-only`,
    lines: [`Hello ${v(m.name) || ''}`.trim() + ',', 'Your trial has ended. Your data is still available to read; changes are disabled until you subscribe.', `You can export your data at any time. If you do not subscribe, we will offer another export after ${v(m.retention_days)} days and then delete the account.`],
    button: 'Choose a plan',
  }),
  payment_failed: (m) => ({
    subject: 'Payment failed – please check your payment method',
    lines: [`Hello ${v(m.name) || ''}`.trim() + ',', `Your latest payment to ${m.brand} failed. Please update your payment method${m.grace_until ? ` by ${v(m.grace_until)}` : ''}; otherwise, your account will become read-only (your data will remain available to read and export).`],
    button: 'Update payment method',
  }),
  payment_reminder: (m) => ({
    subject: m.last ? 'Final reminder: payment due' : 'Reminder: payment due',
    lines: [`Hello ${v(m.name) || ''}`.trim() + ',', `Your payment is still due. ${m.grace_until ? `Everything will continue as usual until ${v(m.grace_until)}; after that, your account will become read-only.` : ''}`],
    button: 'Update payment method',
  }),
  read_only: (m) => ({
    subject: 'Your account is now read-only',
    lines: [`Hello ${v(m.name) || ''}`.trim() + ',', `${v(m.reason) || 'Your account is read-only.'} Your data remains available to read and export. Access will be restored as soon as you complete the outstanding payment or start a new subscription.`],
    button: 'Open account',
  }),
  deletion_scheduled: (m) => ({
    subject: `Your account will be deleted on ${v(m.delete_at)}`,
    lines: [`Hello ${v(m.name) || ''}`.trim() + ',', `Your account “${v(m.company)}” has been read-only for some time. We will permanently delete it on ${v(m.delete_at)} (we do not keep data longer than necessary).`, 'Before then, you can export all your data as a ZIP archive (JSON and CSV). Starting a new subscription will keep your account.'],
    button: 'Export data',
  }),
  self_delete: (m) => ({
    subject: `Your account will be deleted on ${v(m.delete_at)}`,
    lines: [`Hello ${v(m.name) || ''}`.trim() + ',', `You requested deletion of “${v(m.company)}”. The account is now read-only and will be permanently deleted on ${v(m.delete_at)}. The subscription has ended.`, 'Until then, you can export all data or cancel the deletion.'],
    button: 'Manage deletion',
  }),
  deleted: (m) => ({
    subject: 'Your account has been deleted',
    lines: [`Hello ${v(m.name) || ''}`.trim() + ',', `As requested, we deleted “${v(m.company)}” and all associated data. Thank you for trying ${m.brand}.`],
  }),
  subscribed: (m) => ({
    subject: `Thank you – your ${v(m.plan)} subscription is active`,
    lines: [`Hello ${v(m.name) || ''}`.trim() + ',', `Your “${v(m.plan)}” subscription is active. You can find invoices at any time under Settings → Cloud account.`],
    button: 'Open account',
  }),
  cancel_scheduled: (m) => ({
    subject: 'We received your cancellation request',
    lines: [`Hello ${v(m.name) || ''}`.trim() + ',', `Your subscription ends on ${v(m.end)}. Everything will continue as usual until then. You can cancel the cancellation request at any time and export your data.`],
    button: 'Open cloud account',
  }),
  canceled: (m) => ({
    subject: 'Your subscription has ended',
    lines: [`Hello ${v(m.name) || ''}`.trim() + ',', `Your subscription has ended. The account is read-only, and you can still export your data. You can start a new subscription at any time.`],
    button: 'Open account',
  }),
  notice: (m) => ({
    subject: v(m.subject),
    lines: ((m.lines as string[] | undefined) ?? []).filter(Boolean),
    button: m.button ? v(m.button) : undefined,
  }),
  plan_changed: (m) => ({
    subject: `Your plan: ${v(m.plan)}`,
    lines: [`Hello ${v(m.name) || ''}`.trim() + ',', `Your plan has changed to “${v(m.plan)}”. The difference will be prorated.`],
    button: 'Open cloud account',
  }),
};

export function composeMail(kind: MailKind, vars: MailVars): { subject: string; text: string; html: string } {
  const spec = SPECS[kind](vars);
  const sign = `Best regards\n${vars.brand}`;
  const text = [...spec.lines, spec.button && vars.link ? `${spec.button}: ${vars.link}` : '', vars.support && kind !== 'welcome' ? `Questions? ${vars.support}` : '', sign].filter(Boolean).join('\n\n');
  const body = spec.lines.map((l) => `<p style="margin:0 0 14px">${escapeHtml(l).replace(/\n/g, '<br>')}</p>`).join('');
  const button = spec.button && vars.link ? `<p style="margin:22px 0"><a href="${escapeHtml(vars.link)}" style="background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:9px;font-weight:600;display:inline-block">${escapeHtml(spec.button)}</a></p><p style="margin:0 0 14px;color:#6b7280;font-size:13px">If the button does not work: ${escapeHtml(vars.link)}</p>` : '';
  const foot = `<p style="margin:22px 0 0;color:#6b7280;font-size:13px">${vars.support && kind !== 'welcome' ? `Questions? ${escapeHtml(v(vars.support))}<br>` : ''}Best regards<br>${escapeHtml(vars.brand)}</p>`;
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;font-size:15px;line-height:1.55;color:#1f2937;max-width:560px;margin:0 auto;padding:24px">${body}${button}${foot}</body></html>`;
  return { subject: spec.subject, text, html };
}

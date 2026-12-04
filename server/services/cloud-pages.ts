import { escapeHtml as h } from '../core/template.js';
import { PERMISSIONS } from '../core/permissions.js';
import { FAIR_USE_LABEL, METRICS, PLAN_KEYS, type FairUse, type PlanKey } from './cloud.js';
import { LEGAL_TITLE, type LegalDoc } from './cloud-legal.js';
import { WAITLIST_ANCHOR, waitlistFormHtml, wlText, type WaitlistView, type WlClasses } from './cloud-waitlist.js';

/**
 * The public pages of the hosted service, server-rendered without any script, cookie, font or tracker:
 * pricing (/cloud), signup (/start) and the small message and legal pages. Light and dark follow the visitor's
 * system; the interval switch is CSS only. Everything the operator can set (brand, colour, links) arrives as data.
 * In waitlist mode (`PricingData.waitlist`, services/cloud-waitlist.ts) the plans are marked as planned, every buy or trial
 * button becomes "Join the waitlist", and /start is the English waitlist page (`waitlistPage`).
 */

export interface PageBrand {
  name: string;
  logo_url: string;
  color: string;
}
export interface PageCtx {
  brand: PageBrand;
  status_url: string;
  docs_url: string;
  support_email: string;
  legal: { doc: LegalDoc; version: number }[];
}
export interface PlanCard {
  key: PlanKey;
  name: string;
  tagline: string;
  price_month_cents: number;
  price_year_cents: number;
  users: number | null;
  highlights: string[];
  fair_use: FairUse;
}

const eur = (cents: number) => new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(cents / 100);
const num = (n: number) => n.toLocaleString('en-GB');
const vat = (note: string) => (note === 'net' ? 'excl. tax' : note === 'gross' ? 'incl. tax' : '');

export const CSS = `
:root{color-scheme:light dark;--brand:#2563eb;--bg:#f6f7fb;--card:#ffffff;--text:#0f172a;--muted:#566075;--line:#e2e6ee;--soft:#eef3ff;--ok:#047857;--okbg:#d1fae5;--err:#991b1b;--errbg:#fef2f2;--shadow:0 10px 30px rgba(15,23,42,.07)}
@media(prefers-color-scheme:dark){:root{--bg:#0a0e16;--card:#121a27;--text:#e9edf5;--muted:#9aa5ba;--line:#243247;--soft:#16233a;--ok:#6ee7b7;--okbg:#0d3a2c;--err:#fecaca;--errbg:#3b1416;--shadow:0 10px 30px rgba(0,0,0,.35)}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
a{color:var(--brand)}
.wrap{max-width:1160px;margin:0 auto;padding:0 20px}
.top{display:flex;align-items:center;gap:18px;padding:18px 0;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;font-size:19px;color:var(--text);text-decoration:none}
.brand img{max-height:38px;max-width:170px}
.brand .dot{width:34px;height:34px;border-radius:10px;background:var(--brand);color:#fff;display:grid;place-items:center;font-size:17px}
.nav{margin-left:auto;display:flex;gap:6px;flex-wrap:wrap}
.nav a{padding:12px 14px;border-radius:10px;text-decoration:none;color:var(--muted);font-weight:600;min-height:44px;display:inline-flex;align-items:center}
.nav a:hover,.nav a:focus-visible{background:var(--soft);color:var(--text)}
.hero{padding:44px 0 20px;max-width:880px}
.hero h1{font-size:clamp(30px,5vw,52px);line-height:1.08;letter-spacing:-.025em;margin:0 0 14px}
.hero p{font-size:clamp(17px,2vw,20px);color:var(--muted);margin:0 0 22px;max-width:720px}
.chips{display:flex;flex-wrap:wrap;gap:8px;padding:0;margin:0;list-style:none}
.chips li{background:var(--card);border:1px solid var(--line);border-radius:999px;padding:7px 14px;font-weight:600;font-size:14px}
.chips li::before{content:"✓ ";color:var(--ok)}
.chipnote{color:var(--muted);font-size:14px;margin:10px 0 0}
.taxnote{color:var(--muted);font-size:14px;margin:16px 0 0;max-width:860px}
.wlgrid{list-style:none;padding:0;margin:0 0 14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:12px}
.wlgrid li{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px 18px}
section.block>p.lead.small{font-size:14px}
.choose{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))}
.choose h3{margin:0 0 12px;font-size:22px}
.ticks{list-style:none;padding:0;margin:0 0 16px;display:grid;gap:8px}
.ticks li{padding-left:26px;position:relative}
.ticks li::before{content:"✓";position:absolute;left:0;color:var(--ok);font-weight:800}
.verdict{margin:0;padding:12px 14px;border-radius:12px;background:var(--soft);font-weight:700}
.toggle{display:inline-flex;background:var(--card);border:1px solid var(--line);border-radius:999px;padding:4px;margin:26px 0 18px}
.toggle label{position:relative;margin:0;font-weight:600;font-size:15px;padding:10px 16px;white-space:nowrap;border-radius:999px;cursor:pointer;display:flex;gap:8px;align-items:center;min-height:44px}
.vh,.plan input{position:absolute;opacity:0;width:1px;height:1px;margin:0}
.pricing:has(#iv-month:checked) .toggle label[for=iv-month],.pricing:has(#iv-year:checked) .toggle label[for=iv-year]{background:var(--brand);color:#fff}
.pricing:has(#iv-month:focus-visible) .toggle label[for=iv-month],.pricing:has(#iv-year:focus-visible) .toggle label[for=iv-year]{outline:3px solid var(--text);outline-offset:2px}
.save{font-size:12px;font-weight:700;color:var(--ok);background:var(--okbg);border-radius:999px;padding:2px 9px;white-space:nowrap}
.pricing:has(#iv-month:checked) .toggle label[for=iv-month] .save,.pricing:has(#iv-year:checked) .toggle label[for=iv-year] .save{background:rgba(255,255,255,.25);color:#fff}
.plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:18px;align-items:stretch}
.pcard{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:26px;display:flex;flex-direction:column;box-shadow:var(--shadow);position:relative}
.pcard.pop{border:2px solid var(--brand)}
.pcard .tag{position:absolute;top:-13px;left:24px;background:var(--brand);color:#fff;font-size:12px;font-weight:700;padding:4px 12px;border-radius:999px}
.pcard h2{margin:0;font-size:22px}
.pcard .tagline{color:var(--muted);margin:6px 0 16px;min-height:48px}
.price{font-size:44px;font-weight:800;letter-spacing:-.03em;line-height:1}
.price small{font-size:16px;font-weight:600;color:var(--muted);letter-spacing:0}
.priceNote{color:var(--muted);font-size:13px;min-height:20px;margin:6px 0 18px}
.pcard ul{list-style:none;padding:0;margin:0 0 22px;flex:1}
.pcard li{padding:6px 0 6px 26px;position:relative}
.pcard li::before{content:"✓";position:absolute;left:0;color:var(--ok);font-weight:800}
.p-year{display:none}
.pricing:has(#iv-year:checked) .p-year{display:block}
.pricing:has(#iv-year:checked) .p-month{display:none}
.btn,button.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:var(--brand);color:#fff;border:0;border-radius:12px;padding:14px 22px;font:inherit;font-weight:700;text-decoration:none;cursor:pointer;min-height:48px;text-align:center}
.btn:hover{filter:brightness(1.08)}
.btn:focus-visible{outline:3px solid var(--brand);outline-offset:3px}
.btn.ghost{background:var(--card);color:var(--text);border:1px solid var(--line)}
.btn.wide{width:100%}
.trialnote{color:var(--muted);font-size:13px;text-align:center;margin:10px 0 0}
section.block{margin:56px 0}
section.block h2{font-size:clamp(24px,3vw,32px);letter-spacing:-.02em;margin:0 0 8px}
section.block>p.lead{color:var(--muted);margin:0 0 20px;max-width:760px}
.selfhost{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:26px;display:flex;gap:22px;align-items:center;flex-wrap:wrap;justify-content:space-between}
.selfhost h2{margin:0 0 4px}
.selfhost p{margin:0;color:var(--muted);max-width:620px}
.areas{display:flex;flex-wrap:wrap;gap:8px}
.areas span{background:var(--soft);border-radius:999px;padding:6px 13px;font-size:14px;font-weight:600}
.tablewrap{overflow-x:auto;border:1px solid var(--line);border-radius:16px;background:var(--card)}
table.fair{width:100%;border-collapse:collapse;min-width:560px}
.fair th,.fair td{padding:14px 16px;text-align:left;border-bottom:1px solid var(--line)}
.fair tr:last-child td{border-bottom:0}
.fair th{font-size:14px;color:var(--muted);font-weight:700}
.faq details{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:4px 18px;margin:0 0 10px}
.faq summary{cursor:pointer;font-weight:700;padding:14px 0;min-height:44px}
.faq p{margin:0 0 14px;color:var(--muted)}
.foot{border-top:1px solid var(--line);margin-top:64px;padding:26px 0 44px;color:var(--muted);font-size:14px;display:flex;gap:10px 22px;flex-wrap:wrap}
.foot a{color:var(--muted);padding:10px 0;display:inline-block;min-height:44px}
.card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:28px;box-shadow:var(--shadow)}
.signup{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:26px;align-items:start;margin-top:16px}
.signup h1{font-size:clamp(28px,4vw,40px);letter-spacing:-.02em;margin:26px 0 8px}
.mini{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:12px;margin:18px 0}
.mini label.plan{position:relative;margin:0;cursor:pointer;display:block}
.mini .pb{display:block;border:2px solid var(--line);border-radius:16px;padding:16px;background:var(--card);height:100%}
.mini input:checked+.pb{border-color:var(--brand);box-shadow:0 0 0 3px var(--soft)}
.mini input:focus-visible+.pb{outline:3px solid var(--brand);outline-offset:2px}
.mini .pb strong{display:block;font-size:17px}
.mini .pb .pr{display:block;font-size:26px;font-weight:800;margin-top:6px;line-height:1.2}
.mini .pb small{color:var(--muted);display:block;font-size:13px}
.mini .pb .pr small{display:inline;font-size:14px;font-weight:600}
.mini .pb .pr .p-month,.mini .pb .pr .p-year{display:inline}
.mini .pb small.p-year{display:none}
.pricing:has(#iv-year:checked) .mini .pb small.p-year{display:block}
.pricing:has(#iv-year:checked) .mini .pb .pr .p-month,.pricing:not(:has(#iv-year:checked)) .mini .pb .pr .p-year{display:none}
label.f{display:block;font-weight:600;font-size:14px;margin:16px 0 6px}
input.in,select.in{width:100%;padding:13px 14px;border:1px solid var(--line);border-radius:12px;font:inherit;background:var(--bg);color:var(--text);min-height:48px}
input.in:focus{outline:3px solid var(--brand);outline-offset:0;border-color:transparent}
.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.chk{display:flex;gap:12px;align-items:flex-start;font-weight:400;font-size:15px;margin:12px 0}
.chk input{width:22px;height:22px;margin-top:2px;flex:none;accent-color:var(--brand)}
.alert{background:var(--errbg);color:var(--err);border-radius:12px;padding:13px 16px;margin:16px 0}
.okbox{background:var(--okbg);color:var(--ok);border-radius:12px;padding:13px 16px;margin:16px 0}
.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.or{display:flex;align-items:center;gap:12px;color:var(--muted);margin:18px 0;font-size:14px}
.or::before,.or::after{content:"";flex:1;border-top:1px solid var(--line)}
.side h3{margin:0 0 10px}
.side ol{padding-left:20px;margin:0;color:var(--muted)}
.side li{margin:7px 0}
.msg{max-width:620px;margin:56px auto}
.msg h1{font-size:28px;margin:0 0 10px}
.msg p{color:var(--muted)}
.legal{max-width:820px;margin:20px auto;overflow-wrap:anywhere;hyphens:auto}
.legal h1{font-size:clamp(24px,7vw,34px);line-height:1.15}
.legal h2{font-size:20px;margin:26px 0 8px}
.legal blockquote{background:var(--soft);border-left:4px solid var(--brand);margin:0 0 18px;padding:2px 16px;border-radius:8px}
.legal .meta{color:var(--muted);font-size:14px}
details.coupon summary{cursor:pointer;color:var(--brand);font-weight:600;padding:10px 0;min-height:44px}
.skip{position:absolute;left:12px;top:-60px;background:var(--card);color:var(--text);padding:10px 14px;border-radius:10px;font-weight:600;z-index:10}
.skip:focus{top:12px}
.soonbox{background:var(--soft);border:1px solid var(--line);border-left:4px solid var(--brand);border-radius:12px;padding:12px 16px;margin:0 0 22px;max-width:760px}
.ctas{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 22px}
.pcard .tag.soon,.soonchip{background:var(--okbg);color:var(--ok)}
.soonchip{display:inline-block;font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;margin:0 0 8px}
.planned{color:var(--muted);font-size:13px;font-weight:600;margin:0 0 4px}
.wlpage h1{font-size:clamp(28px,4vw,40px);letter-spacing:-.02em;margin:26px 0 8px}
.wlpage>p.lead{color:var(--muted);max-width:760px;margin:0 0 8px}
.wlf h2,.card>h2{margin:0 0 6px;font-size:22px}
.side .btn{margin-top:4px}
@media(max-width:820px){.signup{grid-template-columns:1fr}.two{grid-template-columns:1fr}.nav{margin-left:0}}
@media(min-width:1700px){.wrap{max-width:1500px}.plans{gap:26px}}
`;

function shell(c: PageCtx, o: { title: string; body: string; description?: string; nav?: boolean; lang?: 'de' | 'en' }): string {
  const en = true;
  const color = /^#[0-9a-f]{6}$/i.test(c.brand.color) ? c.brand.color : '#2563eb';
  const mark = c.brand.logo_url ? `<img src="${h(c.brand.logo_url)}" alt="${h(c.brand.name)}">` : `<span class="dot" aria-hidden="true">${h(c.brand.name.slice(0, 1).toUpperCase())}</span><span>${h(c.brand.name)}</span>`;
  const legal = c.legal.map((l) => `<a href="/cloud/legal/${l.doc}">${h(LEGAL_TITLE[l.doc].replace(/ \(.*$/, ''))}</a>`);
  return `<!doctype html>
<html lang="${en ? 'en' : 'de'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="referrer" content="no-referrer">
<title>${h(o.title)} – ${h(c.brand.name)}</title>
${o.description ? `<meta name="description" content="${h(o.description)}">` : ''}
<style>:root{--brand:${color}}${CSS}</style>
</head>
<body>
<a class="skip" href="#inhalt">${en ? 'Skip to content' : 'Zum Inhalt springen'}</a>
<div class="wrap">
<header class="top"><a class="brand" href="/cloud">${mark}</a>${
    o.nav === false
      ? ''
      : `<nav class="nav" aria-label="${en ? 'Main menu' : "Main menu"}"><a href="/cloud">${en ? 'Pricing' : "Pricing"}</a>${c.docs_url ? `<a href="${h(c.docs_url)}" rel="noopener">${en ? 'Self-host' : 'Selbst hosten'}</a>` : ''}<a href="/app">${en ? 'Sign in' : "Sign in"}</a></nav>`
  }</header>
${o.body.replace('<main', '<main id="inhalt"')}
<footer class="foot"><span>© ${new Date().getFullYear()} ${h(c.brand.name)}</span>${legal.join('')}<a href="/abuse">${en ? 'Report abuse' : 'Missbrauch melden'}</a>${c.status_url ? `<a href="${h(c.status_url)}" rel="noopener">Status</a>` : ''}${c.support_email ? `<a href="mailto:${h(c.support_email)}">${h(c.support_email)}</a>` : ''}</footer>
</div>
</body>
</html>`;
}

export const CSP = "default-src 'none'; img-src * data:; style-src 'unsafe-inline'; form-action 'self' https://checkout.stripe.com https://accounts.google.com; base-uri 'none'; frame-ancestors 'none'";

// --- pricing -------------------------------------------------------------------------------------------------------

export interface PricingData {
  plans: PlanCard[];
  trial_days: number;
  card_required: boolean;
  yearly_discount_percent: number;
  price_note: string;
  signup_open: boolean;
  agency_max_clients: number;
  /** Stripe Tax computes the VAT at checkout (said under the prices when they are net). */
  stripe_tax?: boolean;
  /** Hosting provider and location from the operator's details (named in "Cloud oder selbst hosten?" when set). */
  hosting?: string;
  /** Only businesses may sign up (the form asks for a VAT ID or the confirmation). */
  b2b_only?: boolean;
  /** Waitlist mode: nothing can be ordered; the page shows planned prices and the waitlist form (services/cloud-waitlist.ts). */
  waitlist?: WaitlistView;
}

/** The waitlist form in the look of these pages. */
const WL_CLASSES: WlClasses = { form: 'wlf', row: 'two', label: 'f', input: 'in', check: 'chk', button: 'btn wide', note: 'trialnote', ok: 'okbox', err: 'alert', hp: 'hp' };

const tick = (items: string[]) => `<ul class="ticks">${items.map((x) => `<li>${h(x)}</li>`).join('')}</ul>`;

/** Cloud or self-hosted: the same software, the difference is who runs the server – a fair two-column comparison. */
function chooseBlock(d: PricingData, docsUrl: string): string {
  if (d.waitlist) return chooseWaitlist(d, docsUrl);
  const cloud = tick([
    'Get started in minutes, without managing a server, Docker, or Linux.',
    'We install updates and security patches for you.',
    'Daily server backups; export your data as a ZIP whenever you like.',
    'We manage TLS certificates and hosting. Custom domains are available on the Cloud Agency plan.',
    `${d.hosting ? `Hosted by ${d.hosting}. ` : ''}Sign the data processing agreement during signup and download it as a PDF.`,
    'No limits on contacts, funnels, or workflows (fair use applies to email, AI, and storage).',
    'The Cloud Agency plan includes white-labeling and client sub-accounts.',
  ]);
  const self = tick([
    'Full control: your server, your data, your rules.',
    'Free with no feature limits and the full AGPL source code, ready to customize.',
    'Includes SaaS mode: sell plans to sub-accounts through your own Stripe account.',
    'You manage updates, backups, security, TLS, and email delivery with help from our guides.',
    'Get help from the community.',
  ]);
  return `<section class="block" aria-labelledby="choose-h"><h2 id="choose-h">Cloud or self-host?</h2><p class="lead">The same software and features. The difference is who runs the server.</p>
<div class="choose"><div class="card"><h3>Cloud</h3>${cloud}<p class="verdict">For people who would rather work than maintain a server.</p></div>
<div class="card"><h3>Self-host · Free</h3>${self}<p class="verdict">For people who want or need to run their own server.${docsUrl ? ` <a href="${h(docsUrl)}" rel="noopener">Read the guide</a>` : ''}</p></div></div>
<p class="lead small">Switch whenever you like: export everything from the cloud as a ZIP (JSON, CSV, and files); import contacts again from CSV. A one-click move between cloud and self-hosted installations is not available yet.</p></section>`;
}

/** The same comparison while the cloud is not open: self-hosting first (it works today), the cloud as planned. */
function chooseWaitlist(d: PricingData, docsUrl: string): string {
  const self = tick([
    'Full control: your server, your data, your rules.',
    'Free with no feature limits and the full AGPL source code, ready to customize.',
    'Includes SaaS mode: sell plans to sub-accounts through your own Stripe account.',
    'You manage updates, backups, security, TLS, and email delivery with help from our guides.',
    'Get help from the community.',
  ]);
  const cloud = tick([
    'Get started without managing a server, Docker, or Linux.',
    'The service handles updates, security patches, server backups, and TLS certificates.',
    `${d.hosting ? `Planned hosting location: ${d.hosting}. ` : ''}Includes a data processing agreement.`,
    'No limits on contacts, funnels, or workflows (fair use applies to email, AI, and storage).',
    'The Cloud Agency plan includes white-labeling and client sub-accounts.',
  ]);
  return `<section class="block" aria-labelledby="choose-h"><h2 id="choose-h">Cloud or self-host?</h2><p class="lead">The same software and features. You can self-host today; the cloud is planned.</p>
<div class="choose"><div class="card"><h3>Self-host · Free</h3>${self}<p class="verdict">Available today.${docsUrl ? ` <a href="${h(docsUrl)}" rel="noopener">Read the guide</a>` : ''}</p></div>
<div class="card"><span class="soonchip">Coming soon</span><h3>Cloud (planned)</h3>${cloud}<p class="verdict">Not available for signup yet. <a href="#${WAITLIST_ANCHOR}">Join the waitlist</a></p></div></div></section>`;
}

function fairRow(label: string, vals: string[]) {
  return `<tr><th scope="row">${h(label)}</th>${vals.map((v) => `<td>${v}</td>`).join('')}</tr>`;
}
const lim = (v: number | null, unit = '') => (v === null ? 'unlimited' : `${num(v)}${unit}`);

export function pricingPage(c: PageCtx, d: PricingData): string {
  const wl = d.waitlist;
  const note = vat(d.price_note);
  const trial = d.trial_days > 0 ? `Try it free for ${d.trial_days} days` : 'Get started';
  const trialNote = d.trial_days > 0 ? (d.card_required ? 'Payment method required; billing starts after the trial.' : 'No payment method required for the trial.') : 'Cancel at any time.';
  const cards = d.plans
    .map((p) => {
      const perMonthYear = Math.round(p.price_year_cents / 12);
      const cta = (iv: string) =>
        wl
          ? `<a class="btn ghost wide" href="/cloud?plan=${p.key}#${WAITLIST_ANCHOR}">Join the waitlist</a><p class="trialnote">Not available for signup yet. We’ll be in touch when it launches.</p>`
          : d.signup_open
            ? `<a class="btn wide" href="/start?plan=${p.key}&amp;interval=${iv}">${h(trial)}</a><p class="trialnote">${h(trialNote)}</p>`
            : '<p class="trialnote">New signups are temporarily paused.</p>';
      const tag = wl ? '<span class="tag soon">Coming soon</span>' : p.key === 'team' ? '<span class="tag">Popular</span>' : '';
      const planned = wl ? '<div class="planned">planned price</div>' : '';
      return `<article class="pcard${p.key === 'team' && !wl ? ' pop' : ''}">${tag}
<h2>${h(p.name)}</h2><p class="tagline">${h(p.tagline)}</p>
<div class="p-month">${planned}<div class="price">${eur(p.price_month_cents)}<small> / month</small></div><div class="priceNote">${note ? `${h(note)} · ` : ''}${wl ? 'planned price' : 'billed monthly'}</div></div>
<div class="p-year">${planned}<div class="price">${eur(perMonthYear)}<small> / month</small></div><div class="priceNote">${eur(p.price_year_cents)} per year${note ? ` ${h(note)}` : ''}</div></div>
<ul>${p.highlights.map((x) => `<li>${h(x)}</li>`).join('')}</ul>
<div class="p-month">${cta('month')}</div><div class="p-year">${cta('year')}</div>
</article>`;
    })
    .join('');
  const rows = [
    ...METRICS.map((m) => fairRow(FAIR_USE_LABEL[m], d.plans.map((p) => (m === 'sms' && p.fair_use.sms === 0 ? 'at cost' : lim(p.fair_use[m]))))),
    fairRow(FAIR_USE_LABEL.storage_mb, d.plans.map((p) => lim(p.fair_use.storage_mb, ' MB'))),
  ].join('');
  const areas = (Object.values(PERMISSIONS) as string[]).map((x) => `<span>${h(x.replace(/ \(.*$/, ''))}</span>`).join('');
  // The switch itself: two labels bound to the radios above (CSS only).
  const taxLine = wl
    ? `Planned prices${d.price_note === 'net' ? ', excluding applicable sales tax' : d.price_note === 'gross' ? ', including sales tax' : ''}. Not available for purchase yet; accounts and payments are not available.`
    : d.price_note === 'net'
      ? `All prices exclude applicable sales tax.${d.stripe_tax ? ' Stripe Tax calculates tax at checkout based on your country; eligible EU businesses with a VAT ID use the reverse-charge procedure.' : ''}`
      : d.price_note === 'gross'
        ? 'All prices include sales tax.'
        : '';
  const toggle = `<div class="toggle" role="group" aria-label="Billing interval"><label for="iv-month">Monthly</label><label for="iv-year">Yearly${d.yearly_discount_percent > 0 ? ` <span class="save">-${d.yearly_discount_percent}%</span>` : ''}</label></div>`;
  const docs = c.docs_url ? h(c.docs_url) : '';
  const heroTop = wl
    ? `<p class="soonbox"><strong>Coming soon.</strong> The hosted cloud is in preparation. Accounts and payments are not available yet. The plans and prices below are planned.</p>`
    : '';
  const heroCtas = wl ? `<div class="ctas">${docs ? `<a class="btn" href="${docs}" rel="noopener">Self-host for free</a>` : ''}<a class="btn ghost" href="#${WAITLIST_ANCHOR}">Join the waitlist</a></div>` : '';
  const faq = wl
    ? `<section class="block faq"><h2>Frequently asked questions</h2>
<details><summary>When will the cloud launch?</summary><p>We are preparing it now; there is no launch date yet. People on the waitlist will hear about it first.</p></details>
<details><summary>What happens to my waitlist entry?</summary><p>${
      wl.consentLabel
        ? 'We use your details as described in the consent text on the form.'
        : 'We store your email address and, if provided, your name and plan preference only to notify you at launch. No newsletter or marketing.'
    } You can unsubscribe at any time${c.support_email ? ` by emailing ${h(c.support_email)}` : ''}.</p></details>
<details><summary>Can I get started today?</summary><p>Yes. Self-hosting is free and includes every feature. You need a server with Docker and a domain; the guide walks you through setup.</p></details>
<details><summary>Are these prices final?</summary><p>These are planned prices. You will see the final price and terms before paying.</p></details>
<details><summary>How much does each additional user cost?</summary><p>Nothing for self-hosted plans. The planned Cloud Team &amp; Company and Cloud Agency plans are also expected to include unlimited users at the same price.</p></details>
</section>`
    : `<section class="block faq"><h2>Frequently asked questions</h2>
<details><summary>Is there a minimum contract term?</summary><p>No. You can cancel at any time, effective at the end of the paid period, with one click in your account.</p></details>
<details><summary>How much does each additional user cost?</summary><p>Nothing. Cloud Team &amp; Company and Cloud Agency include unlimited users at the same price. Cloud Solo is intended for one person.</p></details>
<details><summary>Can I export my data?</summary><p>At any time: export everything from your account as a ZIP (JSON and CSV, plus your files). Since the software is open source, you can also host it yourself.</p></details>
<details><summary>How does the free trial work?</summary><p>${d.trial_days > 0 ? `${d.trial_days} days with all features. ${d.card_required ? 'Add a payment method; billing starts after the trial.' : 'No payment method is required; choose a plan and payment method afterward.'}` : 'Start directly with the plan you choose.'}</p></details>
<details><summary>How can I pay?</summary><p>Through Stripe: card, SEPA direct debit, and other payment methods. ${d.price_note === 'net' ? 'Prices exclude tax; sales tax is added at checkout. ' : ''}Tax invoices are available in your account; eligible EU businesses can add a VAT ID.</p></details>
<details><summary>What happens if a payment fails?</summary><p>You will receive a notice and a grace period. After that, the account becomes read-only; your data remains accessible and exportable. It is deleted only much later, after advance notice.</p></details>
</section>`;
  const waitlistBlock = wl
    ? (() => {
        const t = wlText('en', c.brand.name);
        return `<section class="block" id="${WAITLIST_ANCHOR}" aria-labelledby="wl-form-h"><div class="signup"><div class="card"><h2 id="wl-form-h">${h(t.h2)}</h2><p class="lead" style="color:var(--muted)">${h(t.lead)}</p>${waitlistFormHtml(wl, WL_CLASSES, 'cwl')}</div>
<aside class="card side"><h3>${h(t.page.sideH)}</h3><p style="color:var(--muted)">${h(t.page.side)}</p>${docs ? `<p><a class="btn ghost" href="${docs}" rel="noopener">${h(t.selfCta)}</a></p>` : ''}<p style="color:var(--muted);margin:18px 0 0">${h(t.page.login)} <a href="/app">${h(t.page.account)}</a></p></aside></div></section>`;
      })()
    : '';
  return shell(c, {
    title: wl ? 'Cloud – coming soon' : 'Pricing',
    description: wl
      ? 'The hosted cloud is planned: every feature in every plan, with no per-user fee. Join the waitlist; self-hosting is free.'
      : 'Every feature in every plan, with no per-user fee. Solo, Team & Company, and Agency with white-labeling.',
    body: `<main class="pricing">
<input type="radio" name="iv" id="iv-month" checked class="vh" aria-label="Monthly"><input type="radio" name="iv" id="iv-year" class="vh" aria-label="Yearly">
<section class="hero">${heroTop}<h1>Software that adapts to you.</h1>
<p>CRM, inbox, funnels, automations, AI, and business tools in one app, at a fair price per company instead of per seat.</p>
${heroCtas}<ul class="chips"><li>Every feature in every plan</li><li>No per-user fee</li><li>No contact limit</li><li>Export your data anytime</li><li>Open source</li></ul>
<p class="chipnote">White-labeling and client accounts are included only in the Cloud Agency plan.</p>
${toggle}</section>
<section class="plans" aria-label="${wl ? 'Planned plans' : 'Plans'}">${cards}</section>
${taxLine ? `<p class="taxnote">${h(taxLine)}</p>` : ''}
${waitlistBlock}
<section class="block wl" aria-labelledby="wl-h"><h2 id="wl-h">White-labeling in the Cloud Agency plan${wl ? ' (planned)' : ''}</h2><p class="lead">${wl ? 'Your clients see your brand, not ours, with no per-client surcharge. White-labeling is already free when you self-host.' : 'Your clients see your brand, not ours. Everything is included, with no per-client surcharge.'}</p>
<ul class="wlgrid"><li><strong>Your name, logo, and colors</strong> on the sign-in page, in the app, and in the browser tab</li><li><strong>Your own sign-in domain</strong> and <strong>custom domains</strong> for every client, with certificates issued automatically</li><li><strong>Installable app with your name and icon</strong> (web app for Android, iPhone, and iPad); build your own Android APK with the documented guide</li><li><strong>Client sub-accounts</strong>, separated from each other with their own sign-ins</li></ul>
<p class="lead small">Reselling with your own plans and Stripe account (SaaS mode) is available when self-hosting and is not included in the cloud.</p></section>
<section class="block"><div class="selfhost"><div><h2>${wl ? 'Get started today: self-host for €0' : 'Self-host for €0'}</h2><p>The same software and every feature, on your own server, open source under AGPL. ${wl ? 'Available today, with no waitlist.' : 'You are also free to run the infrastructure yourself.'}</p></div>${docs ? `<a class="btn${wl ? '' : ' ghost'}" href="${docs}" rel="noopener">${wl ? 'Self-host for free' : 'Read the guide'}</a>` : ''}</div></section>
${chooseBlock(d, c.docs_url)}
<section class="block"><h2>Every feature in every plan</h2><p class="lead">No feature areas are restricted by plan. The only exceptions are white-labeling and client accounts, which are available only with Cloud Agency. Cloud Solo is for one person; Cloud Team &amp; Company supports unlimited users; Cloud Agency includes white-labeling and client accounts${d.agency_max_clients ? ` (up to ${num(d.agency_max_clients)})` : ' at no extra charge'}.</p><div class="areas">${areas}</div></section>
<section class="block"><h2>${wl ? 'Fair use: planned limits' : 'Fair use: transparent limits'}</h2><p class="lead">Resource-intensive features have generous limits so a few heavy users do not drive up costs for everyone else. These are usage limits, not disabled features. With your own AI key (BYOK), you pay your AI provider directly. Limits apply per sub-account and month.</p>
<div class="tablewrap"><table class="fair"><thead><tr><th></th>${d.plans.map((p) => `<th scope="col">${h(p.name)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></section>
${faq}</main>`,
  });
}

/** /start while the cloud is not open: show the English waitlist form instead of signup. */
export function waitlistPage(c: PageCtx, o: { view: WaitlistView; notice?: string }): string {
  const v = o.view;
  const t = wlText(v.lang, c.brand.name);
  const docs = c.docs_url ? h(c.docs_url) : '';
  return shell(c, {
    title: t.page.title,
    lang: v.lang,
    description: t.page.lead,
    body: `<main class="pricing wlpage"><h1>${h(t.page.h1)}</h1><p class="lead">${h(t.page.lead)}</p>
${o.notice ? `<div class="alert" role="alert">${h(o.notice)}</div>` : ''}
<div class="signup" id="${WAITLIST_ANCHOR}"><div class="card"><h2>${h(t.h2)}</h2>${waitlistFormHtml(v, WL_CLASSES, 'swl')}</div>
<aside class="card side"><h3>${h(t.page.sideH)}</h3><p style="color:var(--muted)">${h(t.page.side)}</p>${docs ? `<p><a class="btn" href="${docs}" rel="noopener">${h(t.selfCta)}</a></p>` : ''}
<p style="color:var(--muted);margin:18px 0 0">${h(t.page.login)} <a href="/app">${h(t.page.account)}</a></p>
</aside></div></main>`,
  });
}

// --- signup --------------------------------------------------------------------------------------------------------

export interface SignupData extends PricingData {
  values: { plan: string; interval: string; company: string; name: string; email: string; coupon: string; vat_id?: string; business?: string };
  error?: string;
  token: string;
  google: boolean;
  closed?: boolean;
  canceled?: boolean;
}

export function signupPage(c: PageCtx, d: SignupData): string {
  const note = vat(d.price_note);
  const v = d.values;
  const chosen = d.plans.find((p) => p.key === v.plan) ?? d.plans.find((p) => p.key === 'team') ?? d.plans[0];
  const iv = v.interval === 'year' ? 'year' : 'month';
  if (d.closed) return messagePage(c, { title: 'Signups paused', text: 'New accounts cannot be created online right now. Please try again later.', action: ['/cloud', 'View pricing'] });
  const cards = d.plans
    .map(
      (p) => `<label class="plan"><input type="radio" name="plan" value="${p.key}"${p.key === chosen.key ? ' checked' : ''}><span class="pb"><strong>${h(p.name)}</strong>
<span class="pr"><span class="p-month">${eur(p.price_month_cents)}</span><span class="p-year">${eur(Math.round(p.price_year_cents / 12))}</span><small> / month ${note ? h(note) : ''}</small></span>
<small class="p-year">${eur(p.price_year_cents)} yearly</small><small>${p.users === 1 ? '1 user' : 'Unlimited users'}</small></span></label>`,
    )
    .join('');
  const legalLink = (doc: LegalDoc, label: string) => `<a href="/cloud/legal/${doc}" target="_blank" rel="noopener">${label}</a>`;
  const trial = d.trial_days > 0;
  const submit = trial ? (d.card_required ? 'Weiter zur Zahlung' : `${d.trial_days} Tage kostenlos testen`) : 'Weiter zur Zahlung';
  const field = (name: string, label: string, type: string, extra = '', val = '') => `<label class="f" for="f-${name}">${label}</label><input class="in" id="f-${name}" name="${name}" type="${type}" value="${h(val)}" ${extra}>`;
  return shell(c, {
    title: "Create account",
    nav: true,
    body: `<main class="pricing"><form method="post" action="/start" autocomplete="on" novalidate>
<input type="radio" name="interval" value="month" id="iv-month"${iv === 'month' ? ' checked' : ''} class="vh" aria-label="Monthly"><input type="radio" name="interval" value="year" id="iv-year"${iv === 'year' ? ' checked' : ''} class="vh" aria-label="Yearly">
<h1>Create account</h1>
<p class="muted" style="color:var(--muted);margin:0">${trial ? `Try every feature free for ${d.trial_days} days – ${d.card_required ? 'billing starts afterward' : 'no payment method required'}.` : 'You will start with the selected plan.'} Cancel at any time.</p>
${d.canceled ? '<div class="okbox" role="status">Payment was canceled. You can try again at any time; your account was not created.</div>' : ''}
${d.error ? `<div class="alert" role="alert">${h(d.error)}</div>` : ''}
<div class="signup"><div class="card">
<div class="toggle" role="group" aria-label="Billing interval"><label for="iv-month">Monthly</label><label for="iv-year">Yearly${d.yearly_discount_percent > 0 ? ` <span class="save">-${d.yearly_discount_percent}%</span>` : ''}</label></div>
<div class="mini">${cards}</div>
${field('company', "Company name", 'text', 'required maxlength="120" autocomplete="organization"', v.company)}
${d.b2b_only ? `${field('vat_id', 'VAT ID (optional)', 'text', 'maxlength="20" autocomplete="off" placeholder="DE123456789"', v.vat_id ?? '')}<label class="chk"><input type="checkbox" name="business" value="1"${v.business ? ' checked' : ''}><span>I am placing this order as a business (§ 14 BGB). This offer is for businesses, not consumers.</span></label>` : ''}
<div class="two"><div>${field('name', 'Your name', 'text', 'maxlength="120" autocomplete="name"', v.name)}</div><div>${field('email', 'E-mail (your sign-in)', 'email', 'required maxlength="200" autocomplete="email"', v.email)}</div></div>
${field('password', 'Password (at least 8 characters)', 'password', 'minlength="8" maxlength="200" autocomplete="new-password"')}
<details class="coupon"><summary>Have a coupon code?</summary>${field('coupon', 'Coupon code', 'text', 'maxlength="60" autocomplete="off"', v.coupon)}</details>
<div class="hp" aria-hidden="true"><label for="f-website">Website</label><input id="f-website" name="website" tabindex="-1" autocomplete="off"></div>
<input type="hidden" name="t" value="${h(d.token)}">
<label class="chk"><input type="checkbox" name="agb" value="1" required><span>I accept the ${legalLink('agb', 'Terms of Service')}.</span></label>
<label class="chk"><input type="checkbox" name="avv" value="1" required><span>I agree to the ${legalLink('avv', 'Data Processing Agreement')}.</span></label>
<label class="chk"><input type="checkbox" name="datenschutz" value="1" required><span>I have read the ${legalLink('datenschutz', 'Privacy Policy')}.</span></label>
<button class="btn wide" type="submit" name="via" value="email">${h(submit)}</button>
${d.google ? '<div class="or">or</div><button class="btn wide ghost" type="submit" name="via" value="google" formnovalidate>Continue with Google</button>' : ''}
<p class="trialnote">No cookies or tracking on this page.</p>
</div>
<aside class="card side"><h3>What happens next</h3><ol><li>Confirm your e-mail address${d.google ? ' (Google sign-in skips this)' : ''}.</li><li>${trial && !d.card_required ? 'Your account is ready immediately.' : 'Add your payment method through Stripe.'}</li><li>Your account is set up with a pipeline and templates ready to use.</li><li>Get started in your browser or the Android app.</li></ol>
<p style="color:var(--muted);margin:18px 0 0">Already have an account? <a href="/app">Sign in</a></p></aside></div>
</form></main>`,
  });
}

// --- small pages ---------------------------------------------------------------------------------------------------

export function messagePage(c: PageCtx, o: { title: string; text: string; action?: [string, string]; extra?: string; head?: string; error?: string; method?: { action: string; label: string; fields?: Record<string, string>; /** Asks for a new password (twice): the sign-up's verification in another browser than the form. */ passwords?: boolean } }): string {
  const pw = (id: string, name: string, label: string, focus: boolean) => `<label class="f" for="${id}">${label}</label><input class="in" id="${id}" name="${name}" type="password" minlength="8" maxlength="200" required autocomplete="new-password"${focus ? ' autofocus' : ''}>`;
  const form = o.method
    ? `<form method="post" action="${h(o.method.action)}">${Object.entries(o.method.fields ?? {}).map(([k, x]) => `<input type="hidden" name="${h(k)}" value="${h(x)}">`).join('')}${o.method.passwords ? `${pw('p1', 'password', 'Passwort (mindestens 8 Zeichen)', true)}${pw('p2', 'password2', 'Passwort wiederholen', false)}<p></p>` : ''}<button class="btn" type="submit">${h(o.method.label)}</button></form>`
    : '';
  const page = shell(c, { title: o.title, body: `<main class="msg"><div class="card"><h1>${h(o.title)}</h1><p>${h(o.text)}</p>${o.error ? `<div class="alert" role="alert">${h(o.error)}</div>` : ''}${o.extra ?? ''}${o.action ? `<p><a class="btn" href="${h(o.action[0])}">${h(o.action[1])}</a></p>` : ''}${form}</div></main>` });
  return o.head ? page.replace('</head>', `${o.head}</head>`) : page;
}

export function legalPage(c: PageCtx, o: { doc: LegalDoc; html: string; version: number; date: string }): string {
  return shell(c, { title: LEGAL_TITLE[o.doc], body: `<main class="legal"><h1>${h(LEGAL_TITLE[o.doc])}</h1><p class="meta">Version ${o.version} · Stand ${h(o.date)}</p>${o.html}</main>` });
}

export { PLAN_KEYS };

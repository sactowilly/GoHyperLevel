import type { TaxCode } from './acc-vat.js';

/**
 * Chart of accounts of the light accounting: a selection of the main accounts of DATEV's standard charts
 * SKR03 and SKR04 (the ones a small business uses every month), seeded per sub-account. Numbers and names
 * follow the DATEV standard charts; every account can be renamed and own accounts can be added.
 * Always check the account assignment with the tax advisor before the first DATEV export.
 */

export type AccType = 'asset' | 'liability' | 'equity' | 'income' | 'expense';
/** Special role of an account for the postings and reports. */
export type AccKind = '' | 'bank' | 'cash' | 'transit' | 'receivable' | 'payable' | 'vat_in' | 'vat_out' | 'vat_pay' | 'private' | 'opening';
export type Standard = 'skr03' | 'skr04';

export interface SeedAccount {
  n: string;
  name: string;
  type: AccType;
  kind?: AccKind;
  /** DATEV "Automatikkonto": the tax code the account books by itself (no BU-Schlüssel in the export). */
  auto?: TaxCode;
  /** Group in the BWA and the EÜR. */
  grp?: string;
}

export const GROUP_LABELS: Record<string, string> = {
  revenue: 'Revenue',
  other_income: 'Other operating income',
  interest_income: 'Interest income',
  cogs: 'Cost of goods and purchased services',
  personnel: 'Personnel costs',
  rooms: 'Occupancy costs',
  insurance: 'Insurance and contributions',
  vehicle: 'Vehicle costs',
  marketing: 'Advertising and travel',
  repairs: 'Repairs and maintenance',
  depreciation: 'Depreciation',
  admin: 'Administration (office, phone, software, consulting, fees)',
  other_costs: 'Other costs',
  interest_costs: 'Interest expense',
};
/** Order of the groups in the BWA and EÜR. */
export const GROUP_ORDER = Object.keys(GROUP_LABELS);

const A = (n: string, name: string, extra: Partial<SeedAccount> = {}): SeedAccount => ({ n, name, type: 'asset', ...extra });
const L = (n: string, name: string, extra: Partial<SeedAccount> = {}): SeedAccount => ({ n, name, type: 'liability', ...extra });
const Q = (n: string, name: string, extra: Partial<SeedAccount> = {}): SeedAccount => ({ n, name, type: 'equity', ...extra });
const I = (n: string, name: string, grp: string, extra: Partial<SeedAccount> = {}): SeedAccount => ({ n, name, type: 'income', grp, ...extra });
const E = (n: string, name: string, grp: string, extra: Partial<SeedAccount> = {}): SeedAccount => ({ n, name, type: 'expense', grp, ...extra });

export const SKR03: SeedAccount[] = [
  A('0200', 'Technical equipment and machinery'),
  A('0320', 'Company cars'),
  A('0420', 'Office furniture and equipment'),
  A('0480', 'Low-value assets'),
  A('1000', 'Cash on hand', { kind: 'cash' }),
  A('1200', 'Bank', { kind: 'bank' }),
  A('1360', 'Funds in transit (payment provider, e.g. Stripe)', { kind: 'transit' }),
  A('1400', 'Trade receivables', { kind: 'receivable' }),
  A('1570', 'Input VAT deductible', { kind: 'vat_in' }),
  A('1571', 'Input VAT deductible 7%', { kind: 'vat_in' }),
  A('1576', 'Input VAT deductible 19%', { kind: 'vat_in' }),
  A('1577', 'Input VAT under § 13b UStG 19%', { kind: 'vat_in' }),
  L('1600', 'Trade payables', { kind: 'payable' }),
  L('1740', 'Payroll liabilities'),
  L('1771', 'Output VAT 7%', { kind: 'vat_out' }),
  L('1776', 'Output VAT 19%', { kind: 'vat_out' }),
  L('1780', 'VAT prepayment', { kind: 'vat_pay' }),
  L('1787', 'Output VAT under § 13b UStG 19%', { kind: 'vat_out' }),
  Q('0800', 'Subscribed capital'),
  Q('0860', 'Retained earnings brought forward'),
  Q('1800', 'Owner withdrawals', { kind: 'private' }),
  Q('1890', 'Owner contributions', { kind: 'private' }),
  Q('9000', 'Opening balances, general ledger accounts', { kind: 'opening' }),
  I('8195', 'Small-business revenue under § 19(1) UStG', 'revenue'),
  I('8125', 'Tax-free intra-Community supplies (§ 4 no. 1b UStG)', 'revenue'),
  I('8200', 'Revenue (excluding VAT)', 'revenue'),
  I('8300', 'Revenue 7% VAT', 'revenue', { auto: 'ust7' }),
  I('8336', 'Revenue from EU services (reverse charge, outside scope)', 'revenue'),
  I('8400', 'Revenue 19% VAT', 'revenue', { auto: 'ust19' }),
  I('8700', 'Revenue reductions', 'revenue'),
  I('2700', 'Other operating income', 'other_income'),
  I('2650', 'Other interest and similar income', 'interest_income'),
  E('3100', 'Outside services', 'cogs'),
  E('3200', 'Purchases', 'cogs'),
  E('3300', 'Purchases with 7% input VAT', 'cogs', { auto: 'vst7' }),
  E('3400', 'Purchases with 19% input VAT', 'cogs', { auto: 'vst19' }),
  E('4120', "Salaries", 'personnel'),
  E('4130', 'Statutory social contributions', 'personnel'),
  E('4210', 'Rent', 'rooms'),
  E('4240', 'Gas, electricity, water', 'rooms'),
  E('4260', 'Maintenance of business premises', 'rooms'),
  E('4360', "Insurance", 'insurance'),
  E('4380', 'Membership contributions', 'insurance'),
  E('4510', 'Vehicle tax', 'vehicle'),
  E('4520', 'Vehicle insurance', 'vehicle'),
  E('4530', 'Vehicle running costs', 'vehicle'),
  E('4610', 'Advertising expenses', 'marketing'),
  E('4650', 'Business meals', 'marketing'),
  E('4654', 'Non-deductible business meals', 'marketing'),
  E('4660', 'Employee travel expenses', 'marketing'),
  E('4670', 'Owner travel expenses', 'marketing'),
  E('4800', 'Repairs and maintenance', 'repairs'),
  E('4806', 'Hardware and software maintenance', 'admin'),
  E('4830', 'Depreciation of tangible assets', 'depreciation'),
  E('4855', 'Immediate write-off of low-value assets', 'depreciation'),
  E('4910', 'Postage', 'admin'),
  E('4920', "Phone", 'admin'),
  E('4930', 'Office supplies', 'admin'),
  E('4940', 'Periodicals and books', 'admin'),
  E('4945', 'Training expenses', 'admin'),
  E('4950', 'Legal and consulting fees', 'admin'),
  E('4955', 'Bookkeeping fees', 'admin'),
  E('4957', 'Closing and audit fees', 'admin'),
  E('4960', 'Equipment rental', 'admin'),
  E('4964', 'Software licenses and subscriptions', 'admin'),
  E('4970', 'Payment processing fees', 'admin'),
  E('4980', 'Operating supplies', 'other_costs'),
  E('4985', 'Tools and small equipment', 'other_costs'),
  E('2100', 'Interest and similar expenses', 'interest_costs'),
];

export const SKR04: SeedAccount[] = [
  A('0320', 'Company cars'),
  A('0650', 'Office furniture and equipment'),
  A('0670', 'Low-value assets'),
  A('1200', 'Trade receivables', { kind: 'receivable' }),
  A('1400', 'Input VAT deductible', { kind: 'vat_in' }),
  A('1401', 'Input VAT deductible 7%', { kind: 'vat_in' }),
  A('1406', 'Input VAT deductible 19%', { kind: 'vat_in' }),
  A('1407', 'Input VAT under § 13b UStG 19%', { kind: 'vat_in' }),
  A('1460', 'Funds in transit (payment provider, e.g. Stripe)', { kind: 'transit' }),
  A('1600', 'Cash on hand', { kind: 'cash' }),
  A('1800', 'Bank', { kind: 'bank' }),
  L('3300', 'Trade payables', { kind: 'payable' }),
  L('3720', 'Payroll liabilities'),
  L('3801', 'Output VAT 7%', { kind: 'vat_out' }),
  L('3806', 'Output VAT 19%', { kind: 'vat_out' }),
  L('3820', 'VAT prepayment', { kind: 'vat_pay' }),
  L('3837', 'Output VAT under § 13b UStG 19%', { kind: 'vat_out' }),
  Q('2900', 'Subscribed capital'),
  Q('2970', 'Retained earnings brought forward'),
  Q('2100', 'Owner withdrawals', { kind: 'private' }),
  Q('2180', 'Owner contributions', { kind: 'private' }),
  Q('9000', 'Opening balances, general ledger accounts', { kind: 'opening' }),
  I('4180', 'Small-business revenue under § 19(1) UStG', 'revenue'),
  I('4125', 'Tax-free intra-Community supplies (§ 4 no. 1b UStG)', 'revenue'),
  I('4200', 'Revenue (excluding VAT)', 'revenue'),
  I('4300', 'Revenue 7% VAT', 'revenue', { auto: 'ust7' }),
  I('4336', 'Revenue from EU services (reverse charge, outside scope)', 'revenue'),
  I('4400', 'Revenue 19% VAT', 'revenue', { auto: 'ust19' }),
  I('4700', 'Revenue reductions', 'revenue'),
  I('4830', 'Other operating income', 'other_income'),
  I('7100', 'Other interest and similar income', 'interest_income'),
  E('5200', 'Purchases', 'cogs'),
  E('5300', 'Purchases with 7% input VAT', 'cogs', { auto: 'vst7' }),
  E('5400', 'Purchases with 19% input VAT', 'cogs', { auto: 'vst19' }),
  E('5900', 'Outside services', 'cogs'),
  E('6020', "Salaries", 'personnel'),
  E('6110', 'Statutory social contributions', 'personnel'),
  E('6310', 'Rent', 'rooms'),
  E('6325', 'Gas, electricity, water', 'rooms'),
  E('6400', "Insurance", 'insurance'),
  E('6420', 'Membership contributions', 'insurance'),
  E('6520', 'Vehicle insurance', 'vehicle'),
  E('6530', 'Vehicle running costs', 'vehicle'),
  E('6600', 'Advertising expenses', 'marketing'),
  E('6640', 'Business meals', 'marketing'),
  E('6644', 'Non-deductible business meals', 'marketing'),
  E('6650', 'Employee travel expenses', 'marketing'),
  E('6670', 'Owner travel expenses', 'marketing'),
  E('6490', 'Other repairs and maintenance', 'repairs'),
  E('6495', 'Hardware and software maintenance', 'admin'),
  E('6220', 'Depreciation of tangible assets', 'depreciation'),
  E('6260', 'Immediate write-off of low-value assets', 'depreciation'),
  E('6800', 'Postage', 'admin'),
  E('6805', "Phone", 'admin'),
  E('6815', 'Office supplies', 'admin'),
  E('6820', 'Periodicals and books', 'admin'),
  E('6821', 'Training expenses', 'admin'),
  E('6825', 'Legal and consulting fees', 'admin'),
  E('6830', 'Bookkeeping fees', 'admin'),
  E('6835', 'Equipment rental', 'admin'),
  E('6855', 'Payment processing fees', 'admin'),
  E('6850', 'Other operating supplies', 'other_costs'),
  E('6845', 'Tools and small equipment', 'other_costs'),
  E('6300', 'Other operating expenses', 'other_costs'),
  E('7300', 'Interest and similar expenses', 'interest_costs'),
];

export const CHARTS: Record<Standard, SeedAccount[]> = { skr03: SKR03, skr04: SKR04 };
export const isStandard = (v: unknown): v is Standard => v === 'skr03' || v === 'skr04';

/** Which account books what – the defaults per chart; the settings can override each of them. */
export const MAPPING_KEYS = [
  'bank',
  'cash',
  'transit',
  'receivable',
  'payable',
  'revenue19',
  'revenue7',
  'revenue0',
  'revenue_small',
  'revenue_ig',
  'revenue_rc',
  'vat_out19',
  'vat_out7',
  'vat_in19',
  'vat_in7',
  'vat_rc_in',
  'vat_rc_out',
  'vat_pay',
  'fees',
  'default_expense',
  'private_withdrawal',
  'private_deposit',
  'opening',
] as const;
export type MappingKey = (typeof MAPPING_KEYS)[number];
export type Mapping = Record<MappingKey, string>;

export const MAPPING_LABELS: Record<MappingKey, string> = {
  bank: 'Bank',
  cash: 'Cash on hand',
  transit: 'Funds in transit (Stripe & other providers)',
  receivable: 'Trade receivables',
  payable: 'Trade payables',
  revenue19: 'Revenue 19%',
  revenue7: 'Revenue 7%',
  revenue0: 'Tax-free revenue (0%)',
  revenue_small: 'Small-business revenue',
  revenue_ig: 'Intra-Community supply revenue',
  revenue_rc: 'Reverse-charge revenue (EU services)',
  vat_out19: 'Output VAT 19%',
  vat_out7: 'Output VAT 7%',
  vat_in19: 'Input VAT 19%',
  vat_in7: 'Input VAT 7%',
  vat_rc_in: 'Input VAT § 13b UStG',
  vat_rc_out: 'Output VAT § 13b UStG',
  vat_pay: 'VAT prepayment',
  fees: 'Payment processing fees',
  default_expense: 'Default expense account',
  private_withdrawal: 'Owner withdrawals',
  private_deposit: 'Owner contributions',
  opening: 'Opening balances',
};

export const DEFAULT_MAPPING: Record<Standard, Mapping> = {
  skr03: {
    bank: '1200', cash: '1000', transit: '1360', receivable: '1400', payable: '1600',
    revenue19: '8400', revenue7: '8300', revenue0: '8200', revenue_small: '8195', revenue_ig: '8125', revenue_rc: '8336',
    vat_out19: '1776', vat_out7: '1771', vat_in19: '1576', vat_in7: '1571', vat_rc_in: '1577', vat_rc_out: '1787', vat_pay: '1780',
    fees: '4970', default_expense: '4980', private_withdrawal: '1800', private_deposit: '1890', opening: '9000',
  },
  skr04: {
    bank: '1800', cash: '1600', transit: '1460', receivable: '1200', payable: '3300',
    revenue19: '4400', revenue7: '4300', revenue0: '4200', revenue_small: '4180', revenue_ig: '4125', revenue_rc: '4336',
    vat_out19: '3806', vat_out7: '3801', vat_in19: '1406', vat_in7: '1401', vat_rc_in: '1407', vat_rc_out: '3837', vat_pay: '3820',
    fees: '6855', default_expense: '6850', private_withdrawal: '2100', private_deposit: '2180', opening: '9000',
  },
};

/** Keywords of the supplier or the text → expense account number per chart (first match wins). Used when no AI and no history helps. */
export const EXPENSE_HINTS: { re: RegExp; skr03: string; skr04: string }[] = [
  { re: /telekom|vodafone|o2\b|1&1|telefon|mobilfunk|congstar|sipgate/i, skr03: '4920', skr04: '6805' },
  { re: /miete|vermieter|hausverwaltung/i, skr03: '4210', skr04: '6310' },
  { re: /strom|gas\b|wasser|stadtwerke|eon|e\.on|vattenfall|enbw/i, skr03: '4240', skr04: '6325' },
  { re: /versicherung|allianz|axa|huk|ergo|signal iduna|haftpflicht/i, skr03: '4360', skr04: '6400' },
  { re: /tankstelle|shell|aral|esso|total|jet\b|kraftstoff|benzin|diesel|tanken/i, skr03: '4530', skr04: '6530' },
  { re: /bahn|lufthansa|flug|hotel|booking\.com|airbnb|taxi|uber|reise/i, skr03: '4670', skr04: '6670' },
  { re: /restaurant|café|cafe|bewirtung|gaststätte|lieferando/i, skr03: '4650', skr04: '6640' },
  { re: /google ads|facebook|meta platforms|werbung|anzeige|druckerei|flyer|vistaprint|canva/i, skr03: '4610', skr04: '6600' },
  { re: /steuerberat|datev|buchhaltung|lohnabrechnung/i, skr03: '4955', skr04: '6830' },
  { re: /rechtsanw|anwalt|notar|beratung|kanzlei/i, skr03: '4950', skr04: '6825' },
  { re: /porto|dhl|deutsche post|hermes|dpd|ups\b|fedex/i, skr03: '4910', skr04: '6800' },
  { re: /fortbildung|seminar|schulung|weiterbildung|udemy|coursera/i, skr03: '4945', skr04: '6821' },
  { re: /buch|zeitschrift|zeitung|abo\b|fachbuch/i, skr03: '4940', skr04: '6820' },
  { re: /software|saas|lizenz|cloud|hosting|server|domain|github|slack|zoom|notion|adobe|microsoft|google workspace|openai|anthropic|stripe|aws|amazon web/i, skr03: '4964', skr04: '6495' },
  { re: /büro|office|staples|papier|toner|druckerpatrone|schreibwaren|amazon|ikea|bürobedarf/i, skr03: '4930', skr04: '6815' },
  { re: /reparatur|werkstatt|instandhaltung|handwerk/i, skr03: '4800', skr04: '6490' },
  { re: /bank|gebühr|kontoführung|paypal|sumup|zettle|mollie/i, skr03: '4970', skr04: '6855' },
];

export function hintAccount(standard: Standard, text: string): string | undefined {
  const hit = EXPENSE_HINTS.find((h) => h.re.test(text));
  return hit ? hit[standard] : undefined;
}

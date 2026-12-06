import type { Tour } from '../types';

/** Gewinnrechner: what is left at which price and how many customers, after costs, fees and taxes. */
export const CALC_TOURS: Tour[] = [
  {
    id: 'calc',
    title: "Profit calculator: what is left over?",
    summary: "Enter prices, customer numbers, costs and taxes and see straight away what is left after everything – with a table, break-even, forecast and scenarios.",
    icon: 'calculator',
    group: 'revenue',
    perm: 'payments',
    minutes: 8,
    routes: ['calc'],
    keywords: 'profit calculator price pricing model tier location profit margin break-even customer value LTV CAC tax VAT small business GmbH income tax trade tax scenario forecast calculation',
    learned: ['Load a template and adapt prices, customers, costs, and taxes to your situation', 'Read the table: customer count × price, with revenue, EBIT, net profit, or margin', 'Understand break-even, customer value, forecasts, and key levers', 'Save and compare scenarios and ask the agent to calculate'],
    docs: { label: "Profit calculator", file: 'gewinnrechner' },
    steps: [
      { title: 'Profit calculator', route: 'calc', target: 'nav-calc', text: 'Estimate what remains at a given price and customer count **after costs, fees, and taxes** before making a decision. This is an estimate, not tax advice.' },
      { title: 'Start with a template', target: 'calc-presets', text: 'Six templates show common models: HyperLevel tiers, locations, SaaS per user, agency retainer, course or community, and trades. Replace the example values with your own.' },
      { title: 'Pricing model', target: 'calc-pricing', optional: true, missing: 'Find “Pricing model” in the “Inputs” column. On mobile, select “Inputs” at the top.', text: 'For each plan, set the base price, included units (locations, seats, accounts), tiered price for extra units, and a cap. Multiple plans with a “Customer share” can model team-size tiers or agency plans.' },
      { title: 'Customers', target: 'calc-customers', optional: true, text: 'Enter customer count, churn rate, business and EU customer share, and, more precisely than an average, the distribution of locations per customer. Growth feeds the forecast.' },
      { title: 'Variable costs', target: 'calc-costs', optional: true, text: 'Include payment fees (default: Stripe 1.5% + €0.25), hosting, AI, email/SMS, support time, partner commission, and app store fees. These costs grow with each customer.' },
      { title: 'Taxes', target: 'calc-tax', optional: true, text: 'Choose a legal structure: income tax with solidarity surcharge, church tax, and trade tax, or GmbH corporate tax. Tax rates are visible and editable. **Estimate only; not tax advice.**' },
      { title: 'The answer', target: 'calc-headline', text: 'The headline shows the answer in one sentence, followed by revenue, contribution after variable costs, EBIT, net profit, break-even, recurring revenue, customer value, and payback.' },
      { title: 'The table', target: 'calc-matrix', text: 'Each row is a customer count and each column is a price. Green indicates profit; red indicates a loss. Select a cell to see the full calculation for that combination.' },
      { title: 'Choose a metric', target: 'calc-metric', text: 'Show revenue, contribution after variable costs, EBIT, after-tax net profit, or margin by month or year.' },
      { title: 'Waterfall', target: 'calc-waterfall', optional: true, text: 'See what is deducted between customer payments and net profit: VAT, fees, variable costs, fixed costs, customer acquisition, and taxes.' },
      { title: 'Levers', target: 'tab-levers', kind: 'click', do: 'Click **Levers**.', text: 'Which change moves profit the most: price, churn, or fixed costs?' },
      { title: 'What moves the most', target: 'calc-tornado', optional: true, text: 'Each bar shows how annual net profit changes when one value is 20% lower or higher. The most influential levers appear at the top.' },
      { title: 'Forecast', target: 'tab-projection', kind: 'click', do: 'Click **Forecast**.', text: 'Project customers, recurring revenue, and profit over 12, 24, or 36 months with new customers and churn, and see when the business becomes profitable.' },
      { title: 'Save scenarios', target: 'calc-save', text: 'Save a calculation as a scenario, such as “Locations, 300 customers.” Compare up to six under “Scenarios,” or export the table to Excel as CSV.' },
      { title: 'Calculate with the agent', target: 'calc-agent', optional: true, text: 'The HyperLevel agent and external AI clients use the same calculator. Ask “What remains with 300 customers?” or “How many customers do I need to break even?” Results include assumptions and an estimate notice.' },
    ],
  },
];

# Profit Calculator

"What do I earn at each price and customer count after VAT, payment fees, operating costs, acquisition costs, and taxes?" The Profit Calculator supports flat company, seat, and location pricing; included units; step pricing and caps; team-size tiers; agency tiers by client accounts; and combinations of these models. It was built to price HyperLevel Cloud and also works for agency retainers, course memberships, and trade services.

Open it at **Revenue → Profit Calculator** (route `/app/calc`). Team training is available in **Academy → Profit Calculator: What Remains?**.

> **Estimate, not tax advice.** The numbers are a planning aid with simplified assumptions. This notice appears on the page, in every API answer, and in CSV exports. Ask a tax advisor to review results before relying on them.

What you get:

- **Input panel + six presets** (HyperLevel pricing tiers, HyperLevel location model, SaaS per user, agency retainer, course/community, and trade services).
- **One-sentence answer** and the key figures: revenue, after variable costs, EBIT, net profit, break-even, MRR/ARR, customer value (LTV), LTV/CAC, payback.
- **Heatmap matrix** customers × price points with a metric selector (revenue gross/net, after variable costs, EBIT, net profit after taxes, margin), per month or per year. A click on a cell shows its calculation.
- **Waterfall** (payments → VAT → fees → variable → fixed → acquisition → taxes → net profit), **tornado** (which input moves the net profit most) and a **12/24/36-month projection** with customer growth and churn – all hand-made SVG, no chart library.
- **Scenarios** per sub-account: save, reopen, compare up to six side by side, and export CSV (semicolon-delimited spreadsheet format).
- **API, MCP tools and the HyperLevel Agent** use exactly the same engine, so "what does 300 customers on the Standort-Modell leave me?" gets the same answer in the browser, from a script and from Claude.

Nothing to set up: no credentials, no environment variables, no outgoing requests. The calculation runs in the browser; only saving a scenario talks to the server.

## How a number is calculated

A **cell** is one steady-state month with *N* active customers at one set of prices. Everything is computed per customer and multiplied by *N*, so the matrix, the break-even and the projection all agree.

1. **Customers per plan.** The plans' `mix` values are scaled to 100 %. Within a plan, customers are spread over a **distribution of units** (`customers.unit_mix`, e.g. 35 % with 1 location, 3 % with 30), or the plan's `avg_units`, or `customers.avg_units`. A distribution is more exact than an average because caps and included units do not act linearly.
2. **Price per customer:** `base_price + max(0, units − included_units) × unit_price`, limited by `cap` (0 = no cap). The cap acts **per customer**, not on the average. *Examples:* flat per company = base price only; per seat = base price 0 and a unit price; HyperLevel Standort-Modell = 49 € incl. 3 locations, +10 € each, cap 499 €.
3. **Add-ons** add `price × take_rate` (× units for per-unit add-ons). **Prices are net or gross** (`pricing.price_basis`): a gross price of 119 € is 100 € net at 19 % VAT.
4. **Annual payers:** the share that pays yearly gets `discount` percent off (16.7 % = two months free), so the average revenue drops by `share × discount`. The payment fee is then charged once a year, not twelve times.
5. **VAT.** Domestic customers are charged the applicable rate (19 / 7 / 0%). EU business customers pay **no** German VAT (reverse charge); EU consumers pay the VAT of their country (One Stop Shop, default 21%). **Small businesses** under § 19 UStG charge no VAT but cannot deduct input VAT, so purchases cost the gross amount. VAT is not revenue; the waterfall shows it as the first step.
6. **Payment fees** fall on the **gross** charge: per method `pct × gross + fixed`, limited by `cap`, blended by share (default: Stripe EU cards 1.5 % + 0.25 €). The setup fee is its own charge. Customers who pay through an app store pay no payment fee but the store fee.
7. **Variable costs per month:** hosting, AI tokens and e-mail/SMS (each per customer, per user and per unit), support (minutes × hourly rate), other, partner commission (percent of the net revenue of the referred share) and app-store fees.
8. **Fixed costs** per month, and **CAC** for every new customer. In a steady-state month the new customers are the ones replacing the churn (`N × churn`), so no churn means no acquisition cost – and the **setup fees** come in with the same customers.
9. **EBIT** = net revenue − variable costs − fixed costs − acquisition costs.
10. **Taxes** are computed on the yearly profit (12 × the month) by legal form (below). **Net profit** = EBIT − taxes − Vorsorge (health and pension insurance of a sole proprietor, entered as a monthly amount).

### Key figures

| Figure | Definition |
| --- | --- |
| ARPU | recurring net revenue per customer and month (all plans, units, VAT segments) |
| Contribution per customer | ARPU minus payment fees and variable costs |
| Lifetime | `1 / churn`, at most `max_lifetime_months` |
| LTV | contribution × lifetime + setup fee (net of its fee) |
| LTV / CAC | LTV divided by the cost per new customer (3× or more is the usual rule of thumb) |
| Payback | `(CAC − setup fee) / contribution` months until a new customer has paid for his acquisition |
| Break-even | smallest number of customers with EBIT ≥ 0 – and, separately, with net profit ≥ 0 after taxes and Vorsorge |
| Minimum price | lowest base price of the reference plan at which the chosen customer count reaches EBIT 0 |
| MRR / ARR | recurring net revenue per month / times twelve |

### Projection

`customers(t) = customers(t−1) × (1 − churn) + new(t)`, billed on the customers at the end of the month; `new(t)` starts at `growth.monthly_new` and grows by `growth.monthly_new_growth` percent a month. Taxes are computed per fiscal year of twelve months and spread evenly; the one-time investment (`costs.fixed.one_time`) is deducted in month 1. The **break-even month** is the first month after which the cumulative profit stays at or above zero.

### Tornado

Every lever is moved by ± `matrix.sensitivity_pct` (default 20 %) with everything else fixed, and the yearly net profit is recalculated: customers, prices, churn, units per customer, add-on bookings, payment fees, hosting, AI, e-mail/SMS, support, partner commission, CAC and fixed costs. Bars are sorted by their swing.

## Taxes (estimate)

| Legal form | What is calculated |
| --- | --- |
| *Sole proprietorship / freelancer* | German income tax under the **§ 32a EStG** basic schedule (or income splitting for joint assessment) on profit + other income − insurance contributions − deductions, rounded down to whole euros; **solidarity surcharge** with a threshold and mitigation zone; optional church tax (8 / 9%); and **trade tax** with a municipal multiplier, a €24,500 allowance, and the credit under **§ 35 EStG** (4.0 × the tax base amount, capped at trade tax and the income tax share attributable to business income). Freelancers do not pay trade tax; turn it off. With *other income*, only the additional tax caused by profit counts. |
| *GmbH / UG* | 15% corporation tax + 5.5% solidarity surcharge, trade tax without an allowance or § 35 credit, and optionally 25% withholding tax plus solidarity surcharge on distributed profit. A managing director's salary belongs in fixed costs; the calculator warns when it is zero. |
| *No taxes* | No taxes are applied; net profit is the result before taxes. |

**Sources and parameters.** Tax coefficients are editable inputs (*Taxes → Edit tax values*, `tax.est.*`), so adding a year requires a data change, not a code change. Built-in values are labelled by year:

| Year | Basic tax-free allowance | Bracket 2 ends | Bracket 3 ends | Solidarity surcharge threshold (single) |
| --- | --- | --- | --- | --- |
| 2024 | 11,604 € | 17,005 € | 66,760 € | 18,130 € |
| 2025 | 12,096 € | 17,443 € | 68,480 € | 19,950 € |
| **2026** (default) | 12,348 € | 17,799 € | 69,878 € | 20,350 € |

The 2025 and 2026 schedules follow the **German Tax Adjustment Act (Steuerfortentwicklungsgesetz)**, with a higher basic allowance and shifted bracket thresholds; the 42% rate applies from the end of bracket 3 up to €277,825, and 45% above that. 2026 is the latest enacted schedule included here. Select a year in the tax panel or set `tax.est: { year: 2025 }` in the API. **Check values against the latest German Federal Ministry of Finance notice and tax tables before relying on them.**

Reference values asserted against an independent implementation of the formula (2026 basic schedule, taxable income → income tax, rounded down to whole euros): €15,000 → €435, €30,000 → €4,217, €60,000 → €14,233, €100,000 → €30,864, €300,000 → €115,529.

**Not modelled** (these can change the actual tax bill): loss carryforwards, child allowances and other allowances (use *Other deductions*), trade income additions and reductions beyond a flat amount, investment deductions and depreciation, income tax on a managing director's salary, church tax on dividends, advance payment schedules, and timing within the year.

## Inputs

The input is one JSON object. All fields are optional: missing fields use the defaults below, unknown fields are an **error** (an agent typo such as `custmers` cannot produce a silently wrong answer), lists are replaced as a whole, and objects merge field by field. `GET /api/calc/schema` returns the same input as a JSON Schema (draft 2020-12) with a `description` and `default` for every field. Amounts are euros per month unless noted; percentages range from 0 to 100.

The *Meaning* column contains the English tooltip shown for each field.

<!-- defaults:start -->
| Field | Type | Unit | Default | Meaning |
| --- | --- | --- | --- | --- |
| `pricing.price_basis` | net \| gross |  | `net` | Prices are net (excluding VAT) or gross (including German VAT, as shown to consumers) |
| `pricing.plans[]` | Liste |  | `[Default]` | Plans and customer mix (tiers by team size, agency tiers, location model, etc.) |
| `pricing.plans[].name` | Text |  | `Default` | Plan name (e.g. Solo, Team, Agency Pro) |
| `pricing.plans[].mix` | Number | % | `100` | Share of customers on this plan; shares across all plans are scaled to 100% |
| `pricing.plans[].base_price` | Number | €/month | `49` | Flat monthly price per customer (tier price, not per user) |
| `pricing.plans[].included_units` | Number |  | `0` | Units included in the base price (locations, users, or client accounts) |
| `pricing.plans[].unit_price` | Number | €/month | `0` | Price per additional unit beyond the included amount (step pricing) |
| `pricing.plans[].cap` | Number | €/month | `0` | Maximum monthly price (0 = no cap) |
| `pricing.plans[].setup_fee` | Number | € | `0` | One-time setup fee per new customer |
| `pricing.plans[].users` | Number |  | `1` | Average users per customer on this plan (for per-user costs) |
| `pricing.plans[].avg_units` | Number |  | `0` | Average units per customer on this plan; 0 = use customer settings (distribution or average) |
| `pricing.plans[].extra_cost` | Number | €/month | `0` | Additional variable cost per customer on this plan (e.g. white-label app) |
| `pricing.plans[].note` | Text |  | – | Plan note (e.g. “2–99 users”, “up to 5 clients”) |
| `pricing.annual.share` | Number | % | `0` | Share of customers who pay annually in advance |
| `pricing.annual.discount` | Number | % | `16.7` | Annual billing discount (16.7% = two months free) |
| `pricing.addons[]` | Liste |  | `[]` | Optional add-ons |
| `pricing.addons[].name` | Text |  | `Add-on` | Name |
| `pricing.addons[].price` | Number | €/month | `0` | Price per month |
| `pricing.addons[].take_rate` | Number | % | `0` | Share of customers who buy this add-on |
| `pricing.addons[].per_unit` | Boolean |  | `false` | Price applies per unit (location/user) instead of per customer |
| `customers.count` | Integer |  | `100` | Number of paying customers for the single calculation (“What do I earn with … customers?”) |
| `customers.avg_units` | Number |  | `1` | Average units (locations/users/accounts) per customer when no distribution is provided |
| `customers.unit_mix[]` | Liste |  | `[]` | Distribution of units per customer, e.g. 40% with 1 location and 10% with 30 (more accurate than an average because caps and included units are nonlinear) |
| `customers.unit_mix[].units` | Number |  | `1` | Units |
| `customers.unit_mix[].share` | Number | % | `0` | Share of customers |
| `customers.b2b_share` | Number | % | `80` | Share of business customers (B2B); relevant for VAT on sales to customers in other EU countries |
| `customers.eu_share` | Number | % | `0` | Share of customers in other EU countries (B2B: reverse charge, no VAT; B2C: local VAT) |
| `customers.churn` | Number | % per month | `3` | Monthly churn rate |
| `customers.max_lifetime_months` | Number | months | `60` | Maximum customer lifetime for LTV, e.g. when churn is 0 |
| `customers.growth.start` | Integer |  | `0` | Customers at the start |
| `customers.growth.monthly_new` | Number |  | `10` | New customers per month |
| `customers.growth.monthly_new_growth` | Number | % per month | `0` | Monthly growth in new customers (e.g. 2 = 2% more new customers each month) |
| `customers.growth.months` | Integer | months | `36` | Forecast length |
| `vat.rate` | Number | % | `19` | Domestic VAT rate (19, 7, or 0) |
| `vat.kleinunternehmer` | Boolean |  | `false` | Small business (§ 19 UStG): no VAT on sales but no input tax either; purchases cost the gross amount |
| `vat.eu_b2c_rate` | Number | % | `21` | VAT rate for consumers in other EU countries (One Stop Shop, average) |
| `vat.input_rate` | Number | % | `19` | Input VAT rate on purchases (relevant only for small businesses) |
| `costs.variable.payment.methods[]` | Liste |  | `[Karte (EU)]` | Payment methods with share and fee (estimates; confirm with the provider); fees apply to the gross amount per charge |
| `costs.variable.payment.methods[].label` | Text |  | `EU card` | Name |
| `costs.variable.payment.methods[].share` | Number | % | `100` | Share of payments |
| `costs.variable.payment.methods[].pct` | Number | % | `1.5` | Percentage of the gross amount (Stripe EU cards: 1.5%) |
| `costs.variable.payment.methods[].fixed` | Number | € | `0.25` | Fixed amount per charge (Stripe: €0.25) |
| `costs.variable.payment.methods[].cap` | Number | € | `0` | Maximum fee per charge (0 = no cap) |
| `costs.variable.hosting.per_customer` | Number | €/month | `1` | Hosting: per customer per month |
| `costs.variable.hosting.per_user` | Number | €/month | `0` | Hosting: per user per month |
| `costs.variable.hosting.per_unit` | Number | €/month | `0` | Hosting: per unit (location/account) per month |
| `costs.variable.ai.per_customer` | Number | €/month | `1.5` | AI tokens: per customer per month |
| `costs.variable.ai.per_user` | Number | €/month | `0` | AI tokens: per user per month |
| `costs.variable.ai.per_unit` | Number | €/month | `0` | AI tokens: per unit (location/account) per month |
| `costs.variable.messaging.per_customer` | Number | €/month | `0.5` | Email/SMS: per customer per month |
| `costs.variable.messaging.per_user` | Number | €/month | `0` | Email/SMS: per user per month |
| `costs.variable.messaging.per_unit` | Number | €/month | `0` | Email/SMS: per unit (location/account) per month |
| `costs.variable.support.minutes_per_customer` | Number | min | `5` | Support minutes per customer per month |
| `costs.variable.support.hourly_rate` | Number | €/hour | `45` | Fully loaded hourly support rate |
| `costs.variable.other.per_customer` | Number | €/month | `0` | Other variable costs per customer per month |
| `costs.variable.other.pct_of_revenue` | Number | % | `0` | Other variable costs as a percentage of net revenue |
| `costs.variable.referral.commission_pct` | Number | % | `20` | Commission as a percentage of referred customers’ net revenue (ongoing) |
| `costs.variable.referral.share` | Number | % | `0` | Share of customers acquired through partners |
| `costs.variable.app_store.fee_pct` | Number | % | `15` | Store fee as a percentage of net revenue (Apple/Google: 15–30%) |
| `costs.variable.app_store.share` | Number | % | `0` | Share of customers paying through an app store (payment processing fees do not apply) |
| `costs.fixed.servers_tools` | Number | €/month | `150` | Servers and software tools |
| `costs.fixed.salaries` | Number | €/month | `0` | Salaries including benefits (excluding owner compensation) |
| `costs.fixed.insurance` | Number | €/month | `50` | Insurance |
| `costs.fixed.marketing` | Number | €/month | `500` | Ongoing marketing |
| `costs.fixed.other` | Number | €/month | `100` | Other fixed costs (accounting, office, etc.) |
| `costs.fixed.one_time` | Number | € | `0` | One-time initial investment (forecast only; deducted in the first month) |
| `costs.cac` | Number | € | `150` | Cost per acquired customer (CAC: advertising, sales, onboarding) |
| `tax.legal_form` | einzelunternehmen \| kapitalgesellschaft \| keine |  | `einzelunternehmen` | Legal form: sole proprietorship (income tax), GmbH/UG (corporate tax), or no taxes (pre-tax result) |
| `tax.est.year` | Integer |  | `2026` | Assessment year of the tax values (label only; 2024–2026 are built in, “year” alone loads the values) |
| `tax.est.grundfreibetrag` | Number | € | `12348` | Basic tax-free allowance: no tax is due below this amount |
| `tax.est.zone2_end` | Number | € | `17799` | End of the first progressive tax bracket |
| `tax.est.zone3_end` | Number | € | `69878` | End of the second progressive tax bracket (top rate applies above this) |
| `tax.est.zone4_end` | Number | € | `277825` | Threshold where the highest tax rate begins |
| `tax.est.y_a` | Number |  | `914.51` | Bracket 2: coefficient for y² ((a·y + b)·y) |
| `tax.est.y_b` | Number |  | `1400` | Bracket 2: coefficient for y |
| `tax.est.z_a` | Number |  | `173.1` | Bracket 3: coefficient for z² ((a·z + b)·z + c) |
| `tax.est.z_b` | Number |  | `2397` | Bracket 3: coefficient for z |
| `tax.est.z_c` | Number |  | `1034.87` | Bracket 3: constant amount |
| `tax.est.rate4` | Number |  | `0.42` | Top tax rate as a factor (0.42) |
| `tax.est.sub4` | Number | € | `11135.63` | Top tax rate: amount to subtract |
| `tax.est.rate5` | Number |  | `0.45` | Highest tax rate as a factor (0.45) |
| `tax.est.sub5` | Number | € | `19470.38` | Highest tax rate: amount to subtract |
| `tax.soli.rate` | Number | % | `5.5` | Percentage of income tax |
| `tax.soli.freigrenze` | Number | € | `20350` | Income tax threshold (individual assessment; doubled for joint assessment) |
| `tax.soli.milderung` | Number | % | `11.9` | Mitigation zone: maximum percentage of the amount above the threshold |
| `tax.church.enabled` | Boolean |  | `false` | Calculate church tax |
| `tax.church.rate` | Number | % | `9` | Percentage of income tax (8 in Bavaria and Baden-Württemberg, 9 elsewhere) |
| `tax.joint` | Boolean |  | `false` | Joint assessment (splitting) instead of individual assessment |
| `tax.other_income` | Number | €/year | `0` | Other taxable income per year (e.g. salary or partner income); business profit is added on top |
| `tax.deductions` | Number | €/year | `0` | Other annual deductions (special expenses, allowances) in addition to insurance contributions |
| `tax.vorsorge_monat` | Number | €/month | `0` | Monthly health, care, and pension insurance amount (sole proprietorship only; reduces tax and profit) |
| `tax.gewerbesteuer.enabled` | Boolean |  | `true` | Calculate trade tax (freelancers pay none: turn off) |
| `tax.gewerbesteuer.hebesatz` | Number | % | `400` | Municipal trade tax multiplier |
| `tax.gewerbesteuer.messzahl` | Number | % | `3.5` | Tax base rate |
| `tax.gewerbesteuer.freibetrag` | Number | €/year | `24500` | Allowance for sole proprietorships (corporations have none) |
| `tax.gewerbesteuer.hinzurechnung` | Number | €/year | `0` | Annual additions to trade income |
| `tax.gewerbesteuer.s35_factor` | Number |  | `4` | Income tax credit under § 35 EStG: multiple of the tax base amount (sole proprietorship) |
| `tax.kst.rate` | Number | % | `15` | Corporation tax |
| `tax.kst.soli_rate` | Number | % | `5.5` | Solidarity surcharge on corporation tax |
| `tax.kst.distribution_pct` | Number | % | `0` | Share of after-tax profit distributed to the owner |
| `tax.kst.dividend_rate` | Number | % | `25` | Withholding tax on distributions (plus solidarity surcharge) |
| `matrix.customers` | Liste |  | `[10,25,50,100,250,500,1000,5000]` | Rows: customer counts |
| `matrix.columns` | price \| factor \| plan |  | `price` | Columns: price = base price for plan_index, factor = all prices multiplied by a factor, plan = one plan per column |
| `matrix.prices` | Liste | €/month | `[29,49,79,99,149]` | Columns when columns=price: monthly base prices |
| `matrix.factors` | Liste |  | `[0.6,0.8,1,1.25,1.5]` | Columns when columns=factor: price factors (1 = current prices) |
| `matrix.plan_index` | Integer |  | `0` | Plan (0 = first) whose base price is replaced with columns=price |
| `matrix.sensitivity_pct` | Number | % | `20` | Change used in the sensitivity analysis (tornado chart) |
<!-- defaults:end -->

## Presets

All numbers are examples; replace them with your own.

| Preset | Idea |
| --- | --- |
| **HyperLevel pricing tiers (suggested)** | Solo €49 (1 user), Team €99 (2–99 users), Company €199 (100+), each with included locations, step pricing per extra location, and a cap; agency plans Start €99 (up to 5 client accounts), Pro €249 (unlimited, white label), and SaaS €449 (resale + own app); customer mix 50 / 35 / 10 / 3 / 1.5 / 0.5% |
| **HyperLevel location model** | €49 per company including 3 locations, +€10 per additional location, capped at €499; a location distribution per customer shows how the cap works |
| **SaaS per user** | Standard per-seat subscription: €12 per user per month, 8 users on average, corporation |
| **Agency retainer** | Packages at €1,500 / €2,500 / €4,500 plus setup fee; workload is support minutes × hourly rate; columns show the packages |
| **Course/community** | Consumer membership at €29 gross, annual discount, EU customers, card / PayPal / direct debit, and coaching add-on |
| **Trade services** | Monthly jobs as "customers" (100% churn means each job is new), job value as setup fee, labor and materials as costs |

## Scenarios, comparison, export

**Save as scenario** stores the complete input (with a name and note) for the sub-account, up to 200 scenarios. **Scenarios** lists them with key figures, reopens one (`/app/calc/<id>`), and compares up to six side by side: each key figure per scenario, the difference from the first, and the best value per row. Comparisons are recalculated with the current engine. **CSV** exports the matrix (one row per customer × price, per month and year, semicolon-delimited, decimal comma, UTF-8 with BOM for spreadsheet compatibility). **JSON** copies the input for the API or agent.

Unsaved work is kept in your browser (per sub-account, never sent anywhere), so a reload does not lose it.

## API

Sub-account routes: authenticate with `x-location-id`, a sub-account API key, or an agency key with `x-location-id`. **Permissions:** every route requires the *Invoices & Products* area (`payments`); a client login without it receives `403`. Scenarios belong to one sub-account; another account's ID returns `404`. Calculations (`run`, `breakeven`, `compare`) do not change data or create audit entries. Saving, changing, and deleting a scenario do. Read-only agency keys cannot call POST routes (the same limit as other computed endpoints).

| Route | What |
| --- | --- |
| `GET /api/calc/schema` | JSON Schema of the input with descriptions and defaults |
| `GET /api/calc/presets`, `GET /api/calc/presets/:key` | the six presets; with `:key` the complete input |
| `POST /api/calc/run` | `{preset?, scenario_id?, input?, customers?, column?, sensitivity?, compact?, metric?, period?}` → headline, warnings, the matrix (rows × columns), unit economics and break-even per column and the **focus** (`customers` at the configured prices, or at the matrix column `column`: cell with month and year lines, taxes, waterfall, projection, optional tornado). `compact: true` returns one matrix metric (`metric`: `revenue_gross`, `revenue_net`, `contribution`, `ebit`, `net_profit`, `margin`; `period`: `month` \| `year`) plus the assumptions – what agents get |
| `POST /api/calc/breakeven` | same inputs, plus `target_net_profit_month` → break-even customers per price column (before and after taxes), minimum price for `customers`, and with a target the customers or the price needed |
| `GET/POST /api/calc/scenarios` | list with key figures / save `{name, note?, preset?, input?}` |
| `GET/PATCH/DELETE /api/calc/scenarios/:id` | open / change `{name?, note?, input?}` (input is a partial over the stored one) / delete |
| `POST /api/calc/scenarios/:id/run` | run with temporary changes: `{input?, customers?, column?, sensitivity?, compact?}` |
| `POST /api/calc/compare` | `{ids: [2–6 scenario ids]}` → key figures side by side |
| `GET /api/calc/scenarios/:id/export.csv` | the matrix as CSV (recorded as an export in the audit log) |

Validation errors are in English and identify the field, for example: `Invalid input: customers.churn: must be between 0 and 100`.

```bash
curl -s https://office.example.com/api/calc/run \
  -H "authorization: Bearer $KEY" -H "x-location-id: $LOCATION" -H 'content-type: application/json' \
  -d '{"preset":"gohigh-standort","customers":500,"compact":true}'
```

## MCP tools and the HyperLevel Agent

| Tool | What |
| --- | --- |
| `ghl_calc_run` | calculate (preset, saved scenario or own input): headline, key figures, one matrix metric, top levers, assumptions. Read-only; `location_id` is optional for agency keys |
| `ghl_calc_breakeven` | break-even per price, minimum price, and customers / price for a target net profit per month |
| `ghl_calc_scenarios_list` | saved scenarios with key figures, and the presets |
| `ghl_calc_scenario_run` | recalculate a scenario with changes, or compare it with others (`compare_with`) |
| `ghl_calc_scenario_save` | save a new scenario or change one (a write: the HyperLevel Agent asks for confirmation as usual) |

The tool descriptions also serve as the **agent hint**: they describe when to use the calculator (price, profit, margin, break-even, customer value, "what remains?"), list input fields, and tell the agent to quote key figures **and assumptions**, ask when price or customer count is missing instead of guessing, and include *Estimate, not tax advice*. Results carry a `link` (`/app/calc/<id>`), which the in-app agent shows as an "Open" button. Example prompts:

- "What remains after all costs and taxes with 300 customers on the HyperLevel location model?"
- "How many customers do I need to break even on the HyperLevel pricing tiers?"
- "What base price produces €5,000 in monthly net profit at 200 customers?"
- "Compare my saved scenarios."

The page has buttons that put these questions into the agent. Mobile API (native app, read-only): `GET /api/mobile/calc/scenarios?location=` and `POST /api/mobile/calc/scenarios/:id/run` `{location_id, customers?, input?}` – see [docs/api.md](api.md).

## For self-hosters

- Nothing to configure and no credentials: the module ships with HyperLevel, creates its table (`calc_scenarios`) on start and uses no outside service. The HyperLevel Agent needs an AI connection like for everything else ([docs/agent.md](agent.md)); the calculator itself does not.
- Access follows member areas: assign the *Invoices & Products* area to a client login to let it use the calculator. SaaS plans gate the same area.
- Scenarios contain no personal data (only your own prices and costs); they are deleted with the sub-account. They are not part of the GDPR contact export.

## For developers

The engine is pure TypeScript without imports from the app: `server/services/calc-engine.ts` (cells, break-even, projection, waterfall, tornado, CSV), `calc-spec.ts` (the declarative input: defaults, JSON Schema, validation and the table below), `calc-tax.ts` (the tax functions), `calc-presets.ts`, `calc-summary.ts` (key figures, comparison, compact answers, targets). The browser imports the same files, which keeps page, API and tools identical, and makes the engine packageable as a plugin later. `tests/calc-engine.test.ts` covers the maths (price models, VAT, fees, taxes with reference values, break-even, projection, matrix), `tests/calc-api.test.ts` the API, rights, isolation, MCP tools and app endpoints. This page's defaults table is generated: change a default in `calc-spec.ts` and the test tells you to refresh it.

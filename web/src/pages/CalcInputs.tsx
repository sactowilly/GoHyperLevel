import { useState } from 'react';
import { defaultInput } from '../../../server/services/calc-engine';
import { EST_YEARS, SOLI_FREIGRENZE } from '../../../server/services/calc-tax';
import { Chk, N, NumList, Sec, Sel, T, useCalc } from './CalcKit';

/**
 * The input panel of the profit calculator: seven groups that edit the engine's JSON input field by field. Every number
 * field shows the unit and – as a tooltip – the description of calc-spec.ts; lists (plans, add-ons, payment methods …)
 * can grow and shrink within the limits of the spec.
 */

const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
const pct = (v: number) => `${Math.round(v * 10) / 10}`;

function Remove({ onClick, label, disabled }: { onClick: () => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" className="icon-btn" onClick={onClick} disabled={disabled} aria-label={label} title={label}>
      ✕
    </button>
  );
}

// --- Pricing model ------------------------------------------------------------------------------------------------------

function Plans() {
  const { input, update } = useCalc();
  const plans = input.pricing.plans;
  const total = sum(plans.map((p) => p.mix));
  // Plans fold away (a model with six tariffs is long); the first one starts open.
  const [open, setOpen] = useState<number[]>([0]);
  const move = (i: number, d: number) => {
    update((x) => {
      const j = i + d;
      if (j < 0 || j >= x.pricing.plans.length) return;
      [x.pricing.plans[i], x.pricing.plans[j]] = [x.pricing.plans[j], x.pricing.plans[i]];
      if (x.matrix.plan_index === i) x.matrix.plan_index = j;
      else if (x.matrix.plan_index === j) x.matrix.plan_index = i;
    });
    setOpen([i + d]);
  };
  const price = (v: number) => `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(v)} €`;
  return (
    <>
      {plans.map((pl, i) => (
        <details
          className="calc-plan"
          key={i}
          open={open.includes(i)}
          data-tour={i === 0 ? 'calc-plan-first' : undefined}
          onToggle={(e) => {
            const on = (e.currentTarget as HTMLDetailsElement).open;
            setOpen((o) => (on ? (o.includes(i) ? o : [...o, i]) : o.includes(i) ? o.filter((x) => x !== i) : o));
          }}
        >
          <summary>
            <span className="calc-plan-no">{i + 1}</span>
            <strong>{pl.name || `Plan ${i + 1}`}</strong>
            <span className="muted small">
              {price(pl.base_price)}
              {pl.unit_price > 0 ? ` + ${price(pl.unit_price)}/unit` : ''} · {pct(pl.mix)}% of customers
            </span>
          </summary>
          <div className="calc-plan-body">
            <div className="calc-plan-head">
              <T p={`pricing.plans.${i}.name`} label="Plan name" />
              <span className="calc-plan-tools">
                <button type="button" className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up" title="Move up">
                  ↑
                </button>
                <button type="button" className="icon-btn" onClick={() => move(i, 1)} disabled={i === plans.length - 1} aria-label="Move down" title="Move down">
                  ↓
                </button>
                <Remove
                  label={`Remove plan ${pl.name || i + 1}`}
                  disabled={plans.length < 2}
                  onClick={() => {
                    update((x) => {
                      x.pricing.plans.splice(i, 1);
                      x.matrix.plan_index = Math.min(x.matrix.plan_index, x.pricing.plans.length - 1);
                    });
                    setOpen([0]);
                  }}
                />
              </span>
            </div>
            <div className="calc-grid-f">
              <N p={`pricing.plans.${i}.mix`} label="Customer share" />
              <N p={`pricing.plans.${i}.base_price`} label="Base price" />
              <N p={`pricing.plans.${i}.included_units`} label="Included units" unit="units" />
              <N p={`pricing.plans.${i}.unit_price`} label="Price per additional unit" />
              <N p={`pricing.plans.${i}.cap`} label="Price cap (0 = none)" />
              <N p={`pricing.plans.${i}.setup_fee`} label="One-time setup fee" />
              <N p={`pricing.plans.${i}.users`} label="Users per customer" unit="users" />
              <N p={`pricing.plans.${i}.avg_units`} label="Average units (0 = default)" unit="units" />
              <N p={`pricing.plans.${i}.extra_cost`} label="Additional cost" />
              <T p={`pricing.plans.${i}.note`} label="Note" wide />
            </div>
          </div>
        </details>
      ))}
      <div className="calc-list-foot">
        <button
          type="button"
          className="btn secondary small"
          disabled={plans.length >= 12}
          data-tour="calc-plan-add"
          onClick={() => {
            update((x) => {
              const base = defaultInput().pricing.plans[0];
              x.pricing.plans.push({ ...base, name: `Plan ${x.pricing.plans.length + 1}`, mix: 10 });
            });
            setOpen((o) => [...o, plans.length]);
          }}
        >
          + Add plan
        </button>
        <span className={`small ${Math.abs(total - 100) > 0.5 ? 'calc-warn' : 'muted'}`}>Total share: {pct(total)}%{Math.abs(total - 100) > 0.5 ? ' – adjusted to 100%' : ''}</span>
      </div>
    </>
  );
}

function Addons() {
  const { input, update } = useCalc();
  const list = input.pricing.addons;
  return (
    <>
      {list.map((a, i) => (
        <div className="calc-row" key={i}>
          <T p={`pricing.addons.${i}.name`} label="Add-on" />
          <N p={`pricing.addons.${i}.price`} label="Price" />
          <N p={`pricing.addons.${i}.take_rate`} label="Take rate" />
          <Chk p={`pricing.addons.${i}.per_unit`} label="Per unit" />
          <Remove label={`Add-on ${a.name} entfernen`} onClick={() => update((x) => void x.pricing.addons.splice(i, 1))} />
        </div>
      ))}
      <button type="button" className="btn secondary small" disabled={list.length >= 12} onClick={() => update((x) => void x.pricing.addons.push({ name: `Add-on ${x.pricing.addons.length + 1}`, price: 19, take_rate: 10, per_unit: false }))}>
        + Add-on
      </button>
    </>
  );
}

function PricingSection() {
  return (
    <Sec title="Pricing model" tour="calc-pricing" open hint="Plans, tiers, discounts">
      <Sel
        p="pricing.price_basis"
        label="Prices are"
        options={[
          ['net', 'Net (excluding VAT)'],
          ['gross', 'Gross (including VAT)'],
        ]}
      />
      <p className="muted small calc-note">Each plan has a base price plus a tiered price for units above the included amount, up to the price cap. Units can be locations, seats, or customer accounts.</p>
      <Plans />
      <h4>Annual billing</h4>
      <div className="calc-grid-f">
        <N p="pricing.annual.share" label="Pay annually" />
        <N p="pricing.annual.discount" label="Discount" />
      </div>
      <h4>Add-ons</h4>
      <Addons />
    </Sec>
  );
}

// --- Customers ----------------------------------------------------------------------------------------------------------

function UnitMix() {
  const { input, update } = useCalc();
  const list = input.customers.unit_mix;
  const total = sum(list.map((u) => u.share));
  return (
    <>
      {list.map((_, i) => (
        <div className="calc-row" key={i}>
          <N p={`customers.unit_mix.${i}.units`} label="Units" unit="units" />
          <N p={`customers.unit_mix.${i}.share`} label="Customer share" />
          <Remove label="Remove row" onClick={() => update((x) => void x.customers.unit_mix.splice(i, 1))} />
        </div>
      ))}
      <div className="calc-list-foot">
        <button type="button" className="btn secondary small" disabled={list.length >= 12} onClick={() => update((x) => void x.customers.unit_mix.push({ units: 1, share: 0 }))}>
          + Add distribution
        </button>
        {list.length > 0 && <span className={`small ${Math.abs(total - 100) > 0.5 ? 'calc-warn' : 'muted'}`}>Total: {pct(total)}%</span>}
      </div>
    </>
  );
}

function CustomersSection() {
  return (
    <Sec title="Customers" tour="calc-customers" open hint="Count, churn, growth">
      <div className="calc-grid-f">
        <N p="customers.count" label="Paying customers" unit="customers" />
        <N p="customers.avg_units" label="Average units per customer" unit="units" />
        <N p="customers.churn" label="Churn" />
        <N p="customers.max_lifetime_months" label="Maximum lifetime" />
        <N p="customers.b2b_share" label="Business customers" />
        <N p="customers.eu_share" label="Customers in other EU countries" />
      </div>
      <h4>Unit distribution</h4>
      <p className="muted small calc-note">More precise than an average: caps and included units have nonlinear effects. Leave blank to use the average for every customer.</p>
      <UnitMix />
      <h4>Growth (for forecast)</h4>
      <div className="calc-grid-f">
        <N p="customers.growth.start" label="Customers at the start" unit="customers" />
        <N p="customers.growth.monthly_new" label="New customers per month" unit="customers" />
        <N p="customers.growth.monthly_new_growth" label="Growth in new customers" />
        <N p="customers.growth.months" label="Forecast length" />
      </div>
    </Sec>
  );
}

// --- VAT and costs -------------------------------------------------------------------------------------------------------

function VatSection() {
  const { input } = useCalc();
  return (
    <Sec title="VAT" tour="calc-vat" hint="19 / 7 / 0%, small business exemption">
      <Chk p="vat.kleinunternehmer" label="Small business exemption (§ 19 German VAT Act): no VAT charged and no input VAT deduction" />
      <div className="calc-grid-f">
        <Sel
          p="vat.rate"
          label="Domestic VAT rate"
          options={[
            ['19', '19 %'],
            ['7', '7 %'],
            ['0', '0 %'],
          ]}
        />
        <N p="vat.eu_b2c_rate" label="VAT for EU consumers" />
        {input.vat.kleinunternehmer && <N p="vat.input_rate" label="Input VAT on purchases" />}
      </div>
      <p className="muted small calc-note">EU business customers pay without German VAT under the reverse-charge mechanism; EU consumers pay VAT at their country's rate. Payment fees apply to the gross amount.</p>
    </Sec>
  );
}

function Methods() {
  const { input, update } = useCalc();
  const list = input.costs.variable.payment.methods;
  const total = sum(list.map((m) => m.share));
  return (
    <>
      {list.map((m, i) => (
        <div className="calc-plan slim" role="group" aria-label={`Payment method ${m.label}`} key={i}>
          <div className="calc-plan-head">
            <T p={`costs.variable.payment.methods.${i}.label`} label="Payment method" />
            <Remove label={`${m.label} entfernen`} onClick={() => update((x) => void x.costs.variable.payment.methods.splice(i, 1))} />
          </div>
          <div className="calc-grid-f">
            <N p={`costs.variable.payment.methods.${i}.share`} label="Share" />
            <N p={`costs.variable.payment.methods.${i}.pct`} label="Fee (%)" />
            <N p={`costs.variable.payment.methods.${i}.fixed`} label="Fixed fee per charge" />
            <N p={`costs.variable.payment.methods.${i}.cap`} label="Maximum fee (0 = none)" />
          </div>
        </div>
      ))}
      <div className="calc-list-foot">
        <button type="button" className="btn secondary small" disabled={list.length >= 8} onClick={() => update((x) => void x.costs.variable.payment.methods.push({ label: 'PayPal', share: 0, pct: 2.99, fixed: 0.39, cap: 0 }))}>
          + Add payment method
        </button>
        {list.length > 0 && <span className={`small ${Math.abs(total - 100) > 0.5 ? 'calc-warn' : 'muted'}`}>Total: {pct(total)}%</span>}
      </div>
    </>
  );
}

function CostLine({ p, title }: { p: string; title: string }) {
  return (
    <>
      <h5>{title} (€ per month)</h5>
      <div className="calc-grid-f three">
        <N p={`${p}.per_customer`} label="Per customer" unit="" compact />
        <N p={`${p}.per_user`} label="Per user" unit="" compact />
        <N p={`${p}.per_unit`} label="Per unit" unit="" compact />
      </div>
    </>
  );
}

function CostsSection() {
  return (
    <Sec title="Variable costs" tour="calc-costs" hint="Fees, hosting, AI, support">
      <h4>Payment providers</h4>
      <Methods />
      <h4>Costs that increase with each customer</h4>
      <CostLine p="costs.variable.hosting" title="Hosting" />
      <CostLine p="costs.variable.ai" title="AI tokens" />
      <CostLine p="costs.variable.messaging" title="Email/SMS" />
      <h5>Support</h5>
      <div className="calc-grid-f">
        <N p="costs.variable.support.minutes_per_customer" label="Minutes per customer" />
        <N p="costs.variable.support.hourly_rate" label="Hourly rate" />
      </div>
      <h5>Other</h5>
      <div className="calc-grid-f">
        <N p="costs.variable.other.per_customer" label="Per customer" />
        <N p="costs.variable.other.pct_of_revenue" label="Share of net revenue" />
      </div>
      <h5>Partner commission</h5>
      <div className="calc-grid-f">
        <N p="costs.variable.referral.commission_pct" label="Commission" />
        <N p="costs.variable.referral.share" label="Customers referred by partners" />
      </div>
      <h5>App-Store</h5>
      <div className="calc-grid-f">
        <N p="costs.variable.app_store.fee_pct" label="Store fee" />
        <N p="costs.variable.app_store.share" label="Customers from the app store" />
      </div>
    </Sec>
  );
}

function FixedSection() {
  return (
    <Sec title="Fixed costs & customer acquisition" tour="calc-fixed" hint="per month, CAC">
      <div className="calc-grid-f">
        <N p="costs.fixed.servers_tools" label="Servers & tools" />
        <N p="costs.fixed.salaries" label="Salaries" />
        <N p="costs.fixed.insurance" label="Insurance" />
        <N p="costs.fixed.marketing" label="Marketing" />
        <N p="costs.fixed.other" label="Other" />
        <N p="costs.fixed.one_time" label="One-time investment" />
        <N p="costs.cac" label="Cost per new customer (CAC)" />
      </div>
    </Sec>
  );
}

// --- Taxes -----------------------------------------------------------------------------------------------------------------

const EST_FIELDS: [string, string][] = [
  ['grundfreibetrag', 'Basic allowance'],
  ['zone2_end', 'End of tax bracket 2'],
  ['zone3_end', 'End of tax bracket 3'],
  ['zone4_end', 'Start of top tax rate'],
  ['y_a', 'Bracket 2: y² factor'],
  ['y_b', 'Bracket 2: y factor'],
  ['z_a', 'Bracket 3: z² factor'],
  ['z_b', 'Bracket 3: z factor'],
  ['z_c', 'Bracket 3: amount'],
  ['rate4', 'Top tax rate (factor)'],
  ['sub4', 'Top tax rate: deduction'],
  ['rate5', 'Additional top tax rate (factor)'],
  ['sub5', 'Additional top tax rate: deduction'],
];

function TaxSection() {
  const { input, set, update } = useCalc();
  const form = input.tax.legal_form;
  const year = input.tax.est.year;
  const builtIn = EST_YEARS[year] && JSON.stringify(EST_YEARS[year]) === JSON.stringify(input.tax.est);
  return (
    <Sec title="Taxes" tour="calc-tax" hint="Income, trade, and corporate tax estimates">
      <p className="calc-disclaimer-s">Estimate only, not tax advice. Simplified calculation: loss carryforwards, child allowances, and special cases are not included.</p>
      <Sel
        p="tax.legal_form"
        label="Legal structure"
        options={[
          ['einzelunternehmen', 'Sole proprietor / freelancer (income tax)'],
          ['kapitalgesellschaft', 'GmbH / UG (corporate tax)'],
          ['keine', 'No taxes (profit before tax)'],
        ]}
      />
      {form === 'einzelunternehmen' && (
        <>
          <label className="calc-f" title="Tax rates for 2024–2026 are built in; you can edit the values below">
            <span>Tax year for rates</span>
            <span className="calc-in">
              <select
                aria-label="Tax year"
                value={builtIn ? String(year) : 'custom'}
                onChange={(e) => {
                  const y = Number(e.target.value);
                  if (!EST_YEARS[y]) return;
                  update((x) => {
                    x.tax.est = { ...EST_YEARS[y] };
                    x.tax.soli.freigrenze = SOLI_FREIGRENZE[y];
                  });
                }}
              >
                {Object.keys(EST_YEARS).map((y) => (
                  <option key={y} value={y}>
                    {y}
                    {Number(y) === 2026 ? ' (current)' : ''}
                  </option>
                ))}
                {!builtIn && <option value="custom">Custom</option>}
              </select>
            </span>
          </label>
          <div className="calc-grid-f">
            <Chk p="tax.joint" label="Joint assessment (income splitting)" />
            <Chk p="tax.church.enabled" label="Church tax" />
            {input.tax.church.enabled && <N p="tax.church.rate" label="Church tax rate" />}
            <N p="tax.other_income" label="Other income" />
            <N p="tax.deductions" label="Other deductions" />
            <N p="tax.vorsorge_monat" label="Health and pension insurance" />
            <N p="tax.soli.rate" label="Solidarity surcharge" />
            <N p="tax.soli.freigrenze" label="Solidarity surcharge allowance" />
          </div>
          <details className="calc-sub">
            <summary>Edit tax rates (§ 32a German Income Tax Act)</summary>
            <div className="calc-grid-f">
              {EST_FIELDS.map(([k, l]) => (
                <N key={k} p={`tax.est.${k}`} label={l} />
              ))}
            </div>
            <button type="button" className="btn ghost small" onClick={() => set('tax.est', { ...EST_YEARS[2026] })}>
              Reset to 2026 rates
            </button>
          </details>
        </>
      )}
      {form === 'kapitalgesellschaft' && (
        <div className="calc-grid-f">
          <N p="tax.kst.rate" label="Corporation tax" />
          <N p="tax.kst.soli_rate" label="Solidarity surcharge on corporate tax" />
          <N p="tax.kst.distribution_pct" label="Profit distributed to owner" />
          <N p="tax.kst.dividend_rate" label="Tax on distributions" />
        </div>
      )}
      {form !== 'keine' && (
        <>
          <h4>Trade tax</h4>
          <Chk p="tax.gewerbesteuer.enabled" label="Calculate trade tax (turn off for freelancers)" />
          {input.tax.gewerbesteuer.enabled && (
            <div className="calc-grid-f">
              <N p="tax.gewerbesteuer.hebesatz" label="Municipal multiplier" />
              <N p="tax.gewerbesteuer.messzahl" label="Tax base rate" />
              {form === 'einzelunternehmen' && <N p="tax.gewerbesteuer.freibetrag" label="Allowance" />}
              <N p="tax.gewerbesteuer.hinzurechnung" label="Add-backs" />
              {form === 'einzelunternehmen' && <N p="tax.gewerbesteuer.s35_factor" label="Income tax credit (§ 35 factor)" />}
            </div>
          )}
        </>
      )}
    </Sec>
  );
}

// --- Matrix -----------------------------------------------------------------------------------------------------------------

function MatrixSection() {
  const { input } = useCalc();
  const cols = input.matrix.columns;
  return (
    <Sec title="Matrix table" tour="calc-matrix-settings" hint="Rows and columns">
      <NumList p="matrix.customers" label="Rows: customer counts (separate with ;)" />
      <Sel
        p="matrix.columns"
        label="Columns"
        options={[
          ['price', 'Base prices'],
          ['factor', 'Price multipliers'],
          ['plan', 'One plan per column'],
        ]}
      />
      {cols === 'price' && <NumList p="matrix.prices" label="Monthly base prices" max={12} />}
      {cols === 'factor' && <NumList p="matrix.factors" label="Multipliers (1 = current prices)" max={12} />}
      {cols !== 'plan' && input.pricing.plans.length > 1 && (
        <Sel p="matrix.plan_index" label="Plan whose price changes" options={input.pricing.plans.map((p, i): [string, string] => [String(i), p.name || `Plan ${i + 1}`])} />
      )}
      <N p="matrix.sensitivity_pct" label="Variation for sensitivity analysis" />
    </Sec>
  );
}

export function CalcInputs() {
  return (
    <div className="calc-sections" data-tour="calc-inputs">
      <PricingSection />
      <CustomersSection />
      <VatSection />
      <CostsSection />
      <FixedSection />
      <TaxSection />
      <MatrixSection />
    </div>
  );
}

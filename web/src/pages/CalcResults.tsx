import { useState, type ReactNode } from 'react';
import { METRICS, headline, metricValue, money, waterfall, type CalcInput, type MetricKey, type RunResult } from '../../../server/services/calc-engine';
import { Stat, Tabs } from '../ui';
import { ProjectionCharts, TornadoChart, Waterfall } from './CalcCharts';
import { SortableGrid } from '../sortable/Sortable';

/**
 * Calculator results: a concise summary with key figures, a heatmap matrix
 * (customers × price variants, one metric at a time) and the detail of the selected cell – waterfall, levers,
 * projection, unit economics and taxes.
 */

export type Period = 'month' | 'year';
export interface Focus {
  /** Matrix cell (row/column index) or null = the prices as entered at `customers.count`. */
  cell: { row: number; col: number } | null;
}

const de = (v: number, d = 0) => new Intl.NumberFormat('en-US', { maximumFractionDigits: d }).format(v);
const eur = (v: number | null | undefined, d = 0) => (v === null || v === undefined || !Number.isFinite(v) ? '–' : money(v, d).replace(/^-/, '−'));
const pctS = (v: number | null | undefined) => (v === null || v === undefined ? '–' : `${de(v, 1)}%`);
const neg = (v: number | null | undefined) => (typeof v === 'number' && v < 0 ? ' neg' : '');

// --- headline and key figures --------------------------------------------------------------------------------------------------

export function Headline({ input, res }: { input: CalcInput; res: RunResult }) {
  const f = res.focus;
  const c = f.cell;
  const u = f.unit;
  const mrr = f.customers * u.arpu_net;
  const be = u.breakeven;
  return (
    <section className="calc-head card" data-tour="calc-headline">
      <p className="calc-answer">{headline(input, f)}</p>
      {res.warnings.map((w) => (
        <p className="calc-callout" key={w} role="note">
          {w}
        </p>
      ))}
      <SortableGrid id="calc-results.stats" className="stats calc-stats">
        <Stat label="Net revenue per month" value={eur(c.m.revenue_net)} sub={`gross ${eur(c.m.revenue_gross)}`} />
        <Stat label="After variable costs" value={<span className={neg(c.m.contribution)}>{eur(c.m.contribution)}</span>} sub={`${pctS(c.contribution_margin)} of revenue`} />
        <Stat label="EBIT per month" value={<span className={neg(c.m.ebit)}>{eur(c.m.ebit)}</span>} sub={`after fixed costs ${eur(c.m.fixed)}`} />
        <Stat label="Net profit per month" value={<span className={neg(c.m.net_profit)}>{eur(c.m.net_profit)}</span>} sub={`${eur(c.y.net_profit)} per year · margin ${pctS(c.margin)}`} tour="calc-net" />
        <Stat label="Break-even" value={be.customers === null ? 'Never' : be.customers === 0 ? 'Immediately' : `At ${de(be.customers)} customers`} sub={be.customers_net !== null && be.customers_net !== be.customers ? `after tax at ${de(be.customers_net)}` : be.customers === null ? 'at these prices' : 'before tax'} />
        <Stat label="MRR / ARR" value={eur(mrr)} sub={`ARR ${eur(mrr * 12)}`} />
        <Stat label="Kundenwert / Kosten" value={u.ltv_cac === null ? '–' : `${de(u.ltv_cac, 1)}×`} sub={`LTV ${eur(u.ltv)} · CAC ${eur(u.cac)}`} />
        <Stat label="Payback per customer" value={u.payback_months === null ? 'Never' : `${de(u.payback_months, 1)} months`} sub={`Average lifetime: ${de(u.lifetime_months, 1)} months`} />
      </SortableGrid>
    </section>
  );
}

// --- heatmap -------------------------------------------------------------------------------------------------------------------

function heat(v: number | null, max: number, diverging: boolean): string | undefined {
  if (v === null || !Number.isFinite(v) || max <= 0) return undefined;
  const t = Math.min(1, Math.abs(v) / max);
  if (!diverging) return `color-mix(in srgb, var(--brand) ${Math.round(t * 42)}%, var(--panel))`;
  return `color-mix(in srgb, var(${v >= 0 ? '--green' : '--red'}) ${Math.round(t * 46)}%, var(--panel))`;
}

export function Matrix({ res, metric, setMetric, period, setPeriod, focus, setFocus }: { res: RunResult; metric: MetricKey; setMetric: (m: MetricKey) => void; period: Period; setPeriod: (p: Period) => void; focus: Focus; setFocus: (f: Focus) => void }) {
  const meta = METRICS.find((m) => m.key === metric)!;
  const values = res.matrix.map((row) => row.map((c) => metricValue(c, metric, period)));
  const flat = values.flat().filter((v): v is number => v !== null && Number.isFinite(v));
  const max = Math.max(0, ...flat.map((v) => Math.abs(v)));
  const diverging = metric !== 'revenue_gross' && metric !== 'revenue_net';
  const show = (v: number | null) => (v === null ? '–' : meta.unit === 'pct' ? `${de(v, 1)}%` : eur(v));
  const unit = meta.unit === 'pct' ? '' : period === 'year' ? ' per year' : ' per month';
  const sel = focus.cell;
  return (
    <section className="card calc-matrix" data-tour="calc-matrix">
      <div className="calc-matrix-head">
        <div>
          <h3>What remains? <span className="muted small">Customers × price</span></h3>
          <p className="muted small">Select a cell to see its calculation below.</p>
        </div>
        <div className="calc-matrix-tools">
          <label className="calc-f compact" data-tour="calc-metric">
            <span>Metric</span>
            <span className="calc-in">
              <select value={metric} onChange={(e) => setMetric(e.target.value as MetricKey)} aria-label="Table metric">
                {METRICS.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </span>
          </label>
          {meta.unit !== 'pct' && (
            <div className="seg" role="group" aria-label="Period">
              <button type="button" className={period === 'month' ? 'on' : ''} onClick={() => setPeriod('month')} aria-pressed={period === 'month'}>
                Month
              </button>
              <button type="button" className={period === 'year' ? 'on' : ''} onClick={() => setPeriod('year')} aria-pressed={period === 'year'}>
                Year
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="table-wrap calc-table-wrap">
        <table className="calc-heat">
          <caption className="sr-only">
            {meta.label}
            {unit} by customer count (rows) and price option (columns)
          </caption>
          <thead>
            <tr>
              <th scope="col">Customers</th>
              {res.columns.map((c) => (
                <th scope="col" key={c.key}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {res.rows.map((n, ri) => (
              <tr key={n}>
                <th scope="row">{de(n)}</th>
                {values[ri].map((v, ci) => {
                  const on = sel?.row === ri && sel?.col === ci;
                  return (
                    <td key={ci} style={{ background: heat(v, max, diverging) }} className={on ? 'sel' : ''}>
                      <button type="button" className="calc-cell" aria-pressed={on} aria-label={`${de(n)} customers at ${res.columns[ci].label}: ${meta.label}${unit} ${show(v)}`} onClick={() => setFocus({ cell: on ? null : { row: ri, col: ci } })}>
                        {show(v)}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Break-even</th>
              {res.unit.map((u, i) => (
                <td key={i}>{u.breakeven.customers === null ? 'Never' : `At ${de(u.breakeven.customers)}`}</td>
              ))}
            </tr>
            <tr>
              <th scope="row">LTV / CAC</th>
              {res.unit.map((u, i) => (
                <td key={i}>{u.ltv_cac === null ? '–' : `${de(u.ltv_cac, 1)}×`}</td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="muted small calc-foot">
        {meta.label}
        {unit} · {de(res.rows.length)} customer counts × {de(res.columns.length)} price options
      </p>
    </section>
  );
}

// --- detail ---------------------------------------------------------------------------------------------------------------------

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="table-wrap calc-mini">
      <table className="t">
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} className={i ? 'num' : ''}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className={j ? 'num' : 'strong'}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
const TAX_TEXT: Record<string, string> = {
  einzelunternehmen: 'Sole proprietorship: income tax under § 32a EStG (standard or split assessment) on profit plus other income, less allowances and deductions; solidarity surcharge and optional church tax may also apply. A portion of trade tax is credited against income tax under § 35 EStG.',
  kapitalgesellschaft: 'GmbH/UG: corporate income tax plus solidarity surcharge and trade tax, without a trade tax allowance. A distribution to the owner also incurs capital gains tax.',
  keine: 'Taxes are excluded; net profit here means profit before tax.',
};

export function Detail({ input, res, period, focusLabel, onReset, isCell }: { input: CalcInput; res: RunResult; period: Period; focusLabel: string; onReset: () => void; isCell: boolean }) {
  const [tab, setTab] = useState('waterfall');
  const f = res.focus;
  const u = f.unit;
  const t = f.cell.tax;
  const steps = waterfall(f.cell, period);
  const per = period === 'year' ? 'per year' : 'per month';
  return (
    <section className="card calc-detail" data-tour="calc-detail">
      <div className="calc-detail-head">
        <h3>{focusLabel}</h3>
        {isCell && (
          <button type="button" className="btn secondary small" onClick={onReset}>
            Back to my calculation
          </button>
        )}
      </div>
      <Tabs
        tabs={[
          ['waterfall', 'Waterfall'],
          ['levers', 'Key drivers'],
          ['projection', 'Projection'],
          ['unit', 'Per customer'],
          ['tax', 'Taxes'],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'waterfall' && <Waterfall steps={steps} title={`From payment to net profit ${per}`} caption={`${de(f.customers)} customers · ${f.column.label}`} />}
      {tab === 'levers' && f.sensitivity && <TornadoChart t={f.sensitivity} title={`What moves annual net profit most (± ${de(f.sensitivity.pct)}%)`} caption="Each bar shows this value reduced and increased by the percentage shown; all other values stay the same." />}
      {tab === 'projection' && (
        <>
          <ProjectionCharts p={f.projection} />
          <Table
            head={["Period", "Customers", 'MRR', 'ARR', 'Net revenue', 'EBIT', 'Tax', 'Net profit']}
            rows={f.projection.horizons.map((h) => [`${h.months} months`, de(h.customers), eur(h.mrr), eur(h.arr), eur(h.revenue_net), eur(h.ebit), eur(h.tax), eur(h.net_profit)])}
          />
          <p className="muted small calc-foot">
            Totals for the first 12, 24, and 36 months (MRR and customers show the ending value). Customers grow by {de(input.customers.growth.monthly_new)} new customers per month{input.customers.growth.monthly_new_growth ? ` (${input.customers.growth.monthly_new_growth > 0 ? '+' : ''}${de(input.customers.growth.monthly_new_growth, 1)}% per month)` : ''}, less {de(input.customers.churn, 1)}% churn.{' '}
            {f.projection.breakeven_month ? `The business reaches cumulative break-even in month ${f.projection.breakeven_month}.` : 'The business does not reach cumulative break-even within this projection.'}
          </p>
        </>
      )}
      {tab === 'unit' && (
        <>
          <SortableGrid id="calc-results.stats-2" className="stats calc-stats">
            <Stat label="Revenue per customer per month" value={eur(u.arpu_net, 2)} sub={`Gross: ${eur(u.arpu_gross, 2)}`} />
            <Stat label="Contribution per customer per month" value={<span className={neg(u.contribution)}>{eur(u.contribution, 2)}</span>} sub="after fees and variable costs" />
            <Stat label="Average lifetime" value={`${de(u.lifetime_months, 1)} months`} sub={`${de(input.customers.churn, 1)}% monthly churn`} />
            <Stat label="Customer lifetime value (LTV)" value={eur(u.ltv)} sub={`Customer acquisition cost: ${eur(u.cac)}`} />
            <Stat label="LTV / CAC" value={u.ltv_cac === null ? '–' : `${de(u.ltv_cac, 1)}×`} sub={u.ltv_cac === null ? 'without acquisition costs' : u.ltv_cac >= 3 ? 'healthy (3× or more)' : 'below 3× — tight'} />
            <Stat label="Payback period" value={u.payback_months === null ? 'Never' : `${de(u.payback_months, 1)} months`} sub="time for a new customer to repay acquisition cost" />
            <Stat label="Average units / users" value={`${de(u.units, 1)} / ${de(u.users, 1)}`} sub="per customer across all plans" />
            <Stat label="Minimum price" value={f.min_price === null ? '–' : eur(f.min_price, 2)} sub={`Base price for zero EBIT at ${de(f.customers)} customers`} />
          </SortableGrid>
          <Table
            head={['Price option', 'Revenue/customer', 'Contribution/customer', 'LTV/CAC', 'Payback', 'Break-even']}
            rows={res.columns.map((c, i) => [c.label, eur(res.unit[i].arpu_net, 2), eur(res.unit[i].contribution, 2), res.unit[i].ltv_cac === null ? '–' : `${de(res.unit[i].ltv_cac!, 1)}×`, res.unit[i].payback_months === null ? 'Never' : `${de(res.unit[i].payback_months!, 1)} mo.`, res.unit[i].breakeven.customers === null ? 'Never' : `At ${de(res.unit[i].breakeven.customers!)}`])}
          />
        </>
      )}
      {tab === 'tax' && (
        <>
          <p className="calc-disclaimer-s">Estimate only; not tax advice.</p>
          <p className="small">{TAX_TEXT[input.tax.legal_form]}</p>
          <Table
            head={['Year (annualized from one month)', "Amount"]}
            rows={[
              ['EBIT (earnings before tax)', eur(f.cell.y.ebit)],
              ...(input.tax.legal_form === 'einzelunternehmen' ? [['Taxable income (including other income)', eur(t.zve)], ['Income tax on profit', eur(t.est)], ...(t.s35 > 0 ? [['Includes trade tax credit (§ 35 EStG)', `− ${eur(t.s35)}`]] : []), ["Solidarity surcharge", eur(t.soli)], ["Church tax", eur(t.church)]] : []),
              ...(input.tax.legal_form === 'kapitalgesellschaft' ? [["Corporation tax", eur(t.kst)], ["Solidarity surcharge", eur(t.soli)], ["Tax on distributions", eur(t.dividend_tax)]] : []),
              ...(input.tax.legal_form !== 'keine' ? [["Trade tax", eur(t.gewst)]] : []),
              ['Total taxes', eur(t.total)],
              ["Provision (health/pension insurance)", eur(f.cell.y.vorsorge)],
              ['Net profit', eur(f.cell.y.net_profit)],
            ]}
          />
          <p className="muted small calc-foot">
            Average tax burden: {pctS(t.rate_pct)} of profit.
            {input.tax.legal_form === 'einzelunternehmen' ? ` Tax table ${input.tax.est.year}; trade tax multiplier ${de(input.tax.gewerbesteuer.hebesatz)}%.` : ''} Tax table values can be changed in the Taxes inputs. Your official tax assessment takes precedence.
          </p>
        </>
      )}
    </section>
  );
}

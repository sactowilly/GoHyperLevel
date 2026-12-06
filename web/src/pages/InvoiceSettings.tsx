import { useEffect, useState } from 'react';
import { api } from '../api';
import { Check, Field, Input, Select, Spinner, act, confirmAsk, useLoad } from '../ui';
import { MoreFields, SimpleOnly } from '../areas/fields';

/**
 * Settings → Rechnungen: who sends the invoice (the mandatory seller data), bank, tax defaults, the checks before finalising,
 * the e-invoice and the number ranges (gap-free, per document type).
 */

const RANGE_ORDER = ['invoice', 'credit', 'storno', 'estimate'] as const;

type Range = { label: string; prefix: string; with_year: boolean; year_reset: boolean; digits: number; start: number; last: number | null; next: number; example: string };

const exampleOf = (r: { prefix: string; with_year: boolean; digits: number }, n: number) => `${r.prefix}${r.with_year ? `${new Date().getFullYear()}-` : ''}${r.digits > 0 ? String(n).padStart(r.digits, '0') : n}`;

export function InvoiceSettings() {
  const cfg = useLoad(() => api.get<any>('/api/invoice-settings'), []);
  const [s, setS] = useState<any>();
  const [ranges, setRanges] = useState<Record<string, any>>({});
  useEffect(() => {
    if (!cfg.data) return;
    setS(cfg.data.settings ?? {});
    setRanges(Object.fromEntries(RANGE_ORDER.map((k) => [k, { ...cfg.data.ranges[k], next: String(cfg.data.ranges[k].next) }])));
  }, [cfg.data]);
  if (!s || !cfg.data) return <Spinner />;
  const set = (p: any) => setS({ ...s, ...p });
  const setRange = (k: string, p: any) => setRanges({ ...ranges, [k]: { ...ranges[k], ...p } });
  const modes: any[] = cfg.data.tax_modes;

  const save = async () => {
    const body = {
      ...s,
      ranges: Object.fromEntries(
        RANGE_ORDER.map((k) => {
          const r = ranges[k] as Range & { next: string };
          const was = cfg.data.ranges[k];
          // the next number is only sent when it was changed (it can only move forward)
          return [k, { prefix: r.prefix, with_year: r.with_year, year_reset: r.year_reset, digits: Number(r.digits), start: Number(r.start), ...(String(r.next) !== String(was.next) ? { next: Number(r.next) } : {}) }];
        }),
      ),
    };
    const r = await act(() => api.put<any>('/api/invoice-settings', body), "Saved");
    if (r) cfg.setData(r);
  };

  return (
    <div style={{ maxWidth: 760 }} data-tour="settings-billing">
      <div className="card">
        <h3 style={{ marginTop: 0, marginBottom: 8 }}>Invoice sender</h3>
        <p className="muted small" style={{ marginTop: 0 }}>
          These details are required under § 14 UStG and for XRechnung. The company name, email, and phone number come from Company settings.
        </p>
        <Field label="Street address">
          <Input value={s.street} onChange={(v) => set({ street: v })} />
        </Field>
        <div className="grid3">
          <Field label="Postcode">
            <Input value={s.postal_code} onChange={(v) => set({ postal_code: v })} />
          </Field>
          <Field label="City">
            <Input value={s.city} onChange={(v) => set({ city: v })} />
          </Field>
          <Field label="Country" hint="Name or code, e.g. DE">
            <Input value={s.country} onChange={(v) => set({ country: v })} placeholder="DE" />
          </Field>
        </div>
        <div className="grid2">
          <Field label="Tax number" hint="Issued by the tax office, e.g. 12/345/67890">
            <Input value={s.tax_number} onChange={(v) => set({ tax_number: v })} />
          </Field>
          <Field label="VAT ID" hint="Required for reverse charge and intra-community supplies">
            <Input value={s.vat_id} onChange={(v) => set({ vat_id: v })} placeholder="DE123456789" />
          </Field>
        </div>
        <MoreFields id="invoice-sender" values={[s.contact_name, s.contact_email, s.contact_phone, s.footer]}>
        <div className="grid2">
          <Field label="Contact person (for XRechnung)">
            <Input value={s.contact_name} onChange={(v) => set({ contact_name: v })} />
          </Field>
          <Field label="Contact email">
            <Input value={s.contact_email} onChange={(v) => set({ contact_email: v })} />
          </Field>
          <Field label="Contact phone">
            <Input value={s.contact_phone} onChange={(v) => set({ contact_phone: v })} />
          </Field>
        </div>
        <Field label="Footer">
          <Input value={s.footer} onChange={(v) => set({ footer: v })} placeholder="Managing director, registry court, registration number …" />
        </Field>
        </MoreFields>
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <h3 style={{ marginTop: 0, marginBottom: 8 }}>Bank</h3>
        <div className="grid2">
          <Field label="Bank">
            <Input value={s.bank} onChange={(v) => set({ bank: v })} />
          </Field>
          <Field label="IBAN" tour="settings-iban" hint="Printed on the invoice and GiroCode (QR code for payment)">
            <Input value={s.iban} onChange={(v) => set({ iban: v })} />
          </Field>
          <Field label="BIC">
            <Input value={s.bic} onChange={(v) => set({ bic: v })} />
          </Field>
        </div>
        <MoreFields id="invoice-bank" values={[s.paypal]}>
          <Field label="PayPal.me-Name (optional)">
            <Input value={s.paypal} onChange={(v) => set({ paypal: v })} />
          </Field>
        </MoreFields>
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <h3 style={{ marginTop: 0, marginBottom: 8 }}>Tax and payment</h3>
        <div className="grid2">
          <Field label="Standard VAT %">
            <Input type="number" value={s.tax_rate ?? 19} onChange={(v) => set({ tax_rate: Number(v) })} />
          </Field>
          <Field label="Payment terms (days)">
            <Input type="number" value={s.payment_terms_days ?? 14} onChange={(v) => set({ payment_terms_days: Number(v) })} />
          </Field>
        </div>
        <Check checked={!!s.small_business} onChange={(v) => set({ small_business: v, ...(v ? { default_tax_mode: 'small_business' } : s.default_tax_mode === 'small_business' ? { default_tax_mode: 'standard' } : {}) })} label="Small business (§ 19 UStG) – no VAT, required notice included" />
        <MoreFields id="invoice-taxmode" values={[(s.default_tax_mode ?? 'standard') !== 'standard' && s.default_tax_mode !== 'small_business']}>
          <div style={{ maxWidth: 360 }}>
            <Field label="Tax treatment for new invoices" hint="Each invoice can be changed individually; the required notice is added automatically.">
              <Select value={s.default_tax_mode ?? 'standard'} onChange={(v) => set({ default_tax_mode: v })} options={modes.map((m) => [m.key, m.label] as [string, string])} />
            </Field>
          </div>
        </MoreFields>
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <h3 style={{ marginTop: 0, marginBottom: 8 }}>When finalizing and sending</h3>
        <Check checked={s.attach_pdf !== false} onChange={(v) => set({ attach_pdf: v })} label="Attach invoice PDF to the email" />
        <MoreFields id="invoice-einvoice" label="E-invoices and validation" values={[s.finalise_strict, s.vies_check, s.attach_zugferd, s.attach_xrechnung, (s.einvoice_syntax ?? 'cii') !== 'cii']}>
        <Check checked={!!s.finalise_strict} onChange={(v) => set({ finalise_strict: v })} label="Strict validation: do not finalize without complete sender details (address, tax number, or VAT ID)" />
        <Check checked={!!s.vies_check} onChange={(v) => set({ vies_check: v })} label="Check the customer's VAT ID with the EU VIES service (reverse charge, intra-community supply)" />
        <Check checked={!!s.attach_zugferd} onChange={(v) => set({ attach_zugferd: v })} label="Attach a ZUGFeRD PDF instead of a regular PDF (e-invoice in PDF, EN 16931)" />
        <Check checked={!!s.attach_xrechnung} onChange={(v) => set({ attach_xrechnung: v })} label="Also attach XRechnung (XML)" />
        <div style={{ maxWidth: 320, marginTop: 8 }}>
          <Field label="XRechnung format">
            <Select value={s.einvoice_syntax ?? 'cii'} onChange={(v) => set({ einvoice_syntax: v })} options={[['cii', 'CII (same as ZUGFeRD / Factur-X)'], ['ubl', 'UBL 2.1 (Peppol)']]} />
          </Field>
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>
          Finalized invoices and their XRechnung or ZUGFeRD PDF are stored in an immutable archive (SHA-256) for 8 years.
        </p>
        </MoreFields>
      </div>

      <div className="card" style={{ marginTop: 12 }} data-tour="settings-ranges">
        <h3 style={{ marginTop: 0, marginBottom: 8 }}>Number ranges</h3>
        <p className="muted small" style={{ marginTop: 0 }}>
          A number is assigned when an invoice is finalized. Numbers are sequential with no gaps; the next number can only be increased.
        </p>
        <SimpleOnly>
          <ul className="muted small" style={{ margin: '0 0 4px', paddingLeft: 18 }}>
            {RANGE_ORDER.map((k) => ranges[k] && <li key={k}>{ranges[k].label}: {exampleOf(ranges[k], Number(ranges[k].next) || 0)}</li>)}
          </ul>
        </SimpleOnly>
        <MoreFields id="invoice-ranges" label="Edit number ranges">
        {RANGE_ORDER.map((k) => {
          const r = ranges[k];
          if (!r) return null;
          return (
            <div key={k} style={{ borderTop: '1px solid var(--line)', paddingTop: 10, marginTop: 10 }}>
              <strong>{r.label}</strong> <span className="muted small">· next number: {exampleOf(r, Number(r.next) || 0)}</span>
              <div className="grid3" style={{ marginTop: 6 }}>
                <Field label="Prefix">
                  <Input value={r.prefix} onChange={(v) => setRange(k, { prefix: v })} />
                </Field>
                <Field label="Digits (0 = no zero padding)">
                  <Input type="number" value={r.digits} onChange={(v) => setRange(k, { digits: v })} />
                </Field>
                <Field label="Next number" hint={r.last ? `Last assigned: ${r.last}` : 'None assigned yet'}>
                  <Input type="number" value={r.next} onChange={(v) => setRange(k, { next: v })} />
                </Field>
              </div>
              <Check checked={!!r.with_year} onChange={(v) => setRange(k, { with_year: v, ...(v ? {} : { year_reset: false }) })} label="Include the year in the number (RE-2026-1001)" />
              <Check checked={!!r.year_reset} onChange={(v) => setRange(k, { year_reset: v, ...(v ? { with_year: true } : {}) })} label="Restart from the starting number each year" />
              {r.year_reset && (
                <Field label="Starting number (each year)">
                  <Input type="number" value={r.start} onChange={(v) => setRange(k, { start: v })} />
                </Field>
              )}
            </div>
          );
        })}
        </MoreFields>
      </div>

      <div className="actions" style={{ marginTop: 12 }}>
        <button
          className="btn"
          onClick={() => {
            const moved = RANGE_ORDER.some((k) => String(ranges[k]?.next) !== String(cfg.data.ranges[k].next));
            if (moved && !confirmAsk('You changed a next number. Skipped numbers will remain unused, and this cannot be undone. Save?')) return;
            void save();
          }}
        >
          Save
        </button>
      </div>
    </div>
  );
}

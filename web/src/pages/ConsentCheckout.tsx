import { useEffect, useState } from 'react';
import { api, dt } from '../api';
import { Badge, Check, Empty, Field, Input, Select, Spinner, act, useLoad } from '../ui';
import { LegalNotice } from './ConsentKit';

/** Settings → Consent & legal → Checkout: purchase page terms, cancellation, waiver, and stored proof. */

const TYPES: [string, string][] = [
  ['none', 'No cancellation notice (e.g. B2B or free)'],
  ['digital', 'Digital content — cancellation waiver checkbox'],
  ['service', 'Service — request immediate performance checkbox'],
  ['physical', 'Shipped goods — 14-day cancellation, no checkbox'],
];
const KIND: Record<string, string> = { digital: 'Digital content', service: 'Service' };

export function CheckoutLaw() {
  const { data, reload } = useLoad(() => api.get('/api/checkout-law/settings'), []);
  const list = useLoad(() => api.get<any[]>('/api/checkout-law/acceptances?limit=100'), []);
  const [s, setS] = useState<any>();
  useEffect(() => {
    if (data) setS(data.settings);
  }, [data]);
  if (!s) return <Spinner />;
  const set = (patch: any) => setS({ ...s, ...patch });
  const save = async () => {
    const r = await act(() => api.put('/api/checkout-law/settings', s), "Saved");
    if (r) (setS(r.settings), void reload());
  };
  const productType = (id: string) => s.products[id] ?? '';
  const setProduct = (id: string, v: string) => {
    const next = { ...s.products };
    if (v) next[id] = v;
    else delete next[id];
    set({ products: next });
  };
  return (
    <>
      <LegalNotice />
      <div className="card" data-tour="law-settings">
        <h2>Checkout under German law</h2>
        <p className="muted">
          For purchase pages (/buy) and payment links: the order button states the payment obligation (§ 312j(3) BGB), terms are accepted with a required checkbox, and buyers explicitly request that digital content or services begin before the cancellation period ends. The order stores both choices with a timestamp, text version, and truncated IP address.
        </p>
        <Check checked={s.enabled} onChange={(v) => set({ enabled: v })} label={<strong>Apply rules to purchase pages</strong>} tour="law-enabled" />
        <div className="grid2">
          <Field label="Order button text" hint="Must state the payment obligation and include an order word. The server validates the English wording.">
            <Input value={s.button_text} onChange={(v) => set({ button_text: v })} />
          </Field>
          <Field label="Terms URL" hint="Leave blank to omit the terms checkbox.">
            <Input value={s.terms_url} onChange={(v) => set({ terms_url: v })} placeholder="https://…" />
          </Field>
          <Field label="Cancellation policy URL" hint={data.links.withdrawal ? `Leave blank to use ${data.links.withdrawal}` : 'Leave blank to link to the hosted policy after entering company details under Legal texts.'}>
            <Input value={s.withdrawal_url} onChange={(v) => set({ withdrawal_url: v })} placeholder="https://…" />
          </Field>
          <Field label="Product default">
            <Select value={s.content_type} onChange={(v) => set({ content_type: v })} options={TYPES} />
          </Field>
        </div>
        <Check checked={s.confirmation_mail} onChange={(v) => set({ confirmation_mail: v })} label="Send a confirmation email with terms and cancellation details after purchase (durable medium)" />
        <p className="muted small">
          Digital content cancellation waiver checkbox text: “{data.waiver.digital}”
        </p>
        <p className="muted small">
          The VAT notice on the page follows your invoice settings (small business under § 19 UStG or “including statutory VAT”).
        </p>
      </div>

      {data.products.length > 0 && (
        <div className="card" data-tour="law-products">
          <h3>Override by product</h3>
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Product</th><th>Type</th></tr></thead>
              <tbody>
                {data.products.map((p: any) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td><Select value={productType(p.id)} onChange={(v) => setProduct(p.id, v)} options={TYPES} placeholder="Use default" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p><button className="btn" onClick={save} data-tour="law-save">Save</button></p>

      <div className="card" data-tour="law-acceptances">
        <h3>Recorded acceptances</h3>
        {!list.data?.length ? (
          <Empty>No orders with recorded acceptance yet.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>When</th><th>Product</th><th>Email</th><th>Terms</th><th>Cancellation waiver</th></tr></thead>
              <tbody>
                {list.data.map((a) => (
                  <tr key={a.id}>
                    <td className="small" style={{ whiteSpace: 'nowrap' }}>{dt(a.created_at)}</td>
                    <td>{a.product_name || '–'}</td>
                    <td className="small">{a.email || '–'}</td>
                    <td>{a.terms_version ? <Badge tone="green">V{a.terms_version}</Badge> : <Badge>–</Badge>}</td>
                    <td>{a.waiver_kind ? <Badge tone="green">{KIND[a.waiver_kind] ?? a.waiver_kind}</Badge> : <Badge>–</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

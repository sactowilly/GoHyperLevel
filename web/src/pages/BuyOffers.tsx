import { useEffect, useState } from 'react';
import { api, d, money } from '../api';
import { Icon } from '../icons';
import { Badge, Check, Field, Input, Select, Textarea, act, useLoad } from '../ui';

/** “Purchase link” dialog: order bump, one-click upsell, and discount codes for a product. */

const fields = ['bump_product_id', 'bump_title', 'bump_text', 'upsell_product_id', 'upsell_title', 'upsell_text', 'stripe_promo'] as const;

export function useBuyOffers(product: any, open: boolean) {
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    setData(null);
    if (open)
      api
        .get(`/api/buy-offers/${product.id}`)
        .then(setData)
        .catch(() => setData(null));
  }, [open, product.id]);
  const save = async () => {
    if (!data) return true;
    const r = await act(() => api.put(`/api/buy-offers/${product.id}`, Object.fromEntries(fields.map((k) => [k, data[k]]))));
    if (r) setData(r);
    return !!r;
  };
  return { ui: open && data ? <BuyOffersFields product={product} data={data} setData={setData} /> : null, save };
}

function BuyOffersFields({ product, data, setData }: { product: any; data: any; setData: (d: any) => void }) {
  const products = useLoad(() => api.get<any[]>('/api/products'), []);
  const [code, setCode] = useState({ code: '', kind: 'percent', value: '', max_uses: '', expires_at: '' });
  const set = (patch: any) => setData({ ...data, ...patch });
  const extras = (products.data ?? []).filter((p) => p.id !== product.id && !p.recurring && p.active !== 0 && p.currency === product.currency);
  const opts = extras.map((p) => [p.id, `${p.name} (${money(p.price_cents, p.currency)}${p.tax_rate ? ' + USt.' : ''})`] as [string, string]);
  const bump = extras.find((p) => p.id === data.bump_product_id);
  const upsell = extras.find((p) => p.id === data.upsell_product_id);
  const u = data.upsells ?? {};
  const addCode = async () => {
    const value = code.kind === 'amount' ? Math.round(Number(String(code.value).replace(',', '.')) * 100) : Number(code.value);
    const r = await act(() => api.post(`/api/buy-offers/${product.id}/coupons`, { ...code, value, max_uses: code.max_uses || null, expires_at: code.expires_at || null }), 'Code created');
    if (r) {
      setData({ ...data, coupons: r.coupons });
      setCode({ code: '', kind: code.kind, value: '', max_uses: '', expires_at: '' });
    }
  };
  const couponAct = async (fn: () => Promise<any>) => {
    const r = await act(fn);
    if (r) setData({ ...data, coupons: r.coupons });
  };

  return (
    <div className="offers" data-tour="buy-offers">
      <div className="offer-sec">
        <h4>
          <Icon name="products" size={16} /> Order bump <span className="muted small">– optional product on the checkout page</span>
        </h4>
        <Select value={data.bump_product_id} onChange={(v) => set({ bump_product_id: v })} placeholder="No order bump" options={opts} />
        {bump && (
          <div className="grid2">
            <Field label="Checkbox text">
              <Input value={data.bump_title} onChange={(v) => set({ bump_title: v })} placeholder={`Yes, add “${bump.name}” for … (price is added automatically)`} />
            </Field>
            <Field label="Description (optional)">
              <Input value={data.bump_text} onChange={(v) => set({ bump_text: v })} placeholder={bump.description || 'Why this is useful …'} />
            </Field>
          </div>
        )}
      </div>

      <div className="offer-sec">
        <h4>
          <Icon name="sparkles" size={16} /> One-click upsell <span className="muted small">– offer immediately after purchase</span>
        </h4>
        {product.recurring ? (
          <p className="muted small">Upsells are available after one-time purchases, not subscriptions.</p>
        ) : (
          <>
            <Select value={data.upsell_product_id} onChange={(v) => set({ upsell_product_id: v })} placeholder="No upsell" options={opts} />
            {upsell && (
              <>
                <div className="grid2">
                  <Field label="Heading">
                    <Input value={data.upsell_title} onChange={(v) => set({ upsell_title: v })} placeholder={upsell.name} />
                  </Field>
                  <Field label="Text (optional)">
                    <Textarea value={data.upsell_text} onChange={(v) => set({ upsell_text: v })} rows={2} placeholder={upsell.description || 'What the buyer gets …'} />
                  </Field>
                </div>
                <p className="muted small" style={{ marginTop: 0 }}>
                  Stripe saves the payment method at checkout. “Yes, add it” charges the customer with one click and sends a separate invoice. If the bank requires confirmation (3-D Secure), checkout continues on a standard Stripe payment page.
                </p>
              </>
            )}
            {u.offered > 0 && (
              <p className="small" style={{ margin: '4px 0 0' }}>
                Offered {u.offered} times · <Badge tone="green">{u.accepted} accepted</Badge> · {u.declined} declined{u.fallback ? ` · ${u.fallback} through checkout` : ''}
              </p>
            )}
          </>
        )}
      </div>

      <div className="offer-sec">
        <h4>
          <Icon name="tag" size={16} /> Discount codes
        </h4>
        <Check checked={!!data.stripe_promo} onChange={(v) => set({ stripe_promo: v })} label="Allow Stripe promotion codes at checkout" />
        {product.recurring ? (
          <p className="muted small">Custom codes are available for one-time products. Use Stripe coupons for subscriptions.</p>
        ) : (
          <>
            {data.coupons.length > 0 && (
              <table className="t coupons">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Discount</th>
                    <th>Used</th>
                    <th>Valid until</th>
                    <th>Active</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.coupons.map((c: any) => (
                    <tr key={c.id} className={c.active ? '' : 'archived'}>
                      <td>
                        <code>{c.code}</code>
                      </td>
                      <td>{c.kind === 'amount' ? `−${money(c.value, product.currency)}` : `−${c.value} %`}</td>
                      <td>
                        {c.uses}
                        {c.max_uses ? ` / ${c.max_uses}` : ''}
                      </td>
                      <td>{c.expires_at ? d(c.expires_at) : '–'}</td>
                      <td>
                        <input type="checkbox" checked={c.active} onChange={(e) => couponAct(() => api.patch(`/api/buy-coupons/${c.id}`, { active: e.target.checked }))} aria-label={`${c.code} active`} />
                      </td>
                      <td>
                        <button className="icon-btn" aria-label={`Delete ${c.code}`} title="Delete" onClick={() => couponAct(() => api.del(`/api/buy-coupons/${c.id}`))}>
                          <Icon name="trash" size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="coupon-add">
              <Input value={code.code} onChange={(v) => setCode({ ...code, code: v.toUpperCase() })} placeholder="CODE, e.g. SUMMER20" aria-label="New code" />
              <Select
                value={code.kind}
                onChange={(v) => setCode({ ...code, kind: v })}
                options={[
                  ['percent', '%'],
                  ['amount', product.currency === 'EUR' ? '€' : product.currency],
                ]}
              />
              <Input value={code.value} onChange={(v) => setCode({ ...code, value: v })} placeholder={code.kind === 'amount' ? "Amount" : "Percent"} inputMode="decimal" aria-label="Discount" />
              <Input value={code.max_uses} onChange={(v) => setCode({ ...code, max_uses: v.replace(/\D/g, '') })} placeholder="Max uses" inputMode="numeric" aria-label="Maximum uses" />
              <Input type="date" value={code.expires_at} onChange={(v) => setCode({ ...code, expires_at: v })} aria-label="Valid until" />
              <button className="btn small secondary" disabled={!code.code || !code.value} onClick={addCode}>
                + Code
              </button>
            </div>
            <p className="muted small" style={{ margin: '4px 0 0' }}>
              Buyers enter the code at checkout. The discount appears as a separate line on the invoice. Amounts include tax.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

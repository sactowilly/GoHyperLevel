import { useState } from 'react';
import { api, d as dateText, money } from '../api';
import { Icon } from '../icons';
import { Badge, Check, Field, Input, Modal, Select, Spinner, Textarea, act, useLoad } from '../ui';
import { centsToEuros, eurosToCents } from './pm-format';
import './costing.css';

/**
 * Internal approval of quotes (docs/sales.md#internal-approval): the box in the quote editor (why approval is needed, request,
 * approve/reject with a comment, history), the list of open requests for approvers above the quotes, and the rule (amount,
 * discount, approving role). The server enforces it in the send itself – these screens only explain it.
 */

interface Approval {
  id: string;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  reasons: string[];
  requested_by: string | null;
  requested_by_name: string;
  request_comment: string;
  decided_by_name: string;
  decision_comment: string;
  requested_at: string;
  decided_at: string | null;
  stale: boolean;
  may_decide?: boolean;
  quote?: { id: string; title: string; status: string; deal_name: string };
}

interface State {
  rule: { enabled: boolean; approver_label: string };
  required: boolean;
  reasons: string[];
  approved: boolean;
  may_send: boolean;
  current: Approval | null;
  history: Approval[];
  may_decide: boolean;
}

const STATUS: Record<Approval['status'], [string, 'yellow' | 'green' | 'red' | 'gray']> = {
  pending: ['Awaiting approval', 'yellow'],
  approved: ['Approved', 'green'],
  rejected: ['Rejected', 'red'],
  withdrawn: ["Withdrawn", 'gray'],
};

/** Inline, not a second window: the panel already sits in the quote editor's window (Esc there closes the editor). */
function CommentBox({ label, button, required, onCancel, onGo }: { label: string; button: string; required?: boolean; onCancel: () => void; onGo: (comment: string) => Promise<unknown> }) {
  const [c, setC] = useState('');
  return (
    <div className="jc-lines" data-tour="quote-approval-comment">
      <Field label={required ? `${label} – Reason` : `${label} – Comment (optional)`}>
        <Textarea value={c} onChange={setC} rows={3} maxLength={1000} autoFocus />
      </Field>
      <div className="row">
        <button type="button" className="btn" disabled={required && !c.trim()} onClick={async () => (await onGo(c)) && onCancel()}>
          {button}
        </button>
        <button type="button" className="btn secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** The box in the quote editor. Nothing while the rule is off and the quote never needed approval. */
export function QuoteApprovalPanel({ quoteId, version, onChanged }: { quoteId: string; version?: unknown; onChanged?: () => void }) {
  const s = useLoad(() => api.get<State>(`/api/quote-approvals/quotes/${quoteId}`), [quoteId, version]);
  const [dialog, setDialog] = useState<'request' | 'approve' | 'reject' | null>(null);
  const st = s.data;
  if (!st || (!st.required && !st.current)) return null;
  const cur = st.current;
  const done = () => (void s.reload(), onChanged?.());
  const pendingOk = cur?.status === 'pending' && !cur.stale;
  const canRequest = st.required && !st.approved && !pendingOk;
  return (
    <div className={`jc jc-approval ${st.approved ? 'ok' : st.required ? 'need' : ''}`} data-tour="quote-approval">
      <div className="row">
        <Icon name={st.approved ? 'shieldOk' : 'shield'} size={16} />
        <b className="grow">{st.approved ? 'Approved internally — ready to send' : st.required ? 'Internal approval required before sending this quote' : 'Internal approval'}</b>
        {cur && <Badge tone={STATUS[cur.status][1]}>{cur.stale ? 'Outdated — quote changed' : STATUS[cur.status][0]}</Badge>}
      </div>
      {st.reasons.length > 0 && (
        <ul>
          {st.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
      {cur && (
        <p className="small" style={{ margin: 0 }}>
          Requested by {cur.requested_by_name || 'API key'} on {dateText(cur.requested_at)}
          {cur.request_comment && <> – „{cur.request_comment}“</>}
          {cur.decided_by_name && (
            <>
              <br />
              {cur.status === 'approved' ? 'Approved' : 'Rejected'} by {cur.decided_by_name}
              {cur.decision_comment && <> – „{cur.decision_comment}“</>}
            </>
          )}
        </p>
      )}
      {st.required && !st.approved && (
        <p className="jc-hint" style={{ margin: 0 }}>
          Approvers: {st.rule.approver_label}. If the quote changes afterward, it needs a new approval.
        </p>
      )}
      {!dialog && (
        <div className="row">
          {canRequest && (
            <button type="button" className="btn" onClick={() => setDialog('request')} data-tour="quote-approval-request">
              Genehmigung anfordern
            </button>
          )}
          {st.may_decide && (
            <>
              <button type="button" className="btn" onClick={() => setDialog('approve')} data-tour="quote-approval-approve">
                Genehmigen
              </button>
              <button type="button" className="btn danger" onClick={() => setDialog('reject')}>
                Ablehnen
              </button>
            </>
          )}
          {pendingOk && !st.may_decide && (
            <button type="button" className="btn secondary" onClick={async () => (await act(() => api.post(`/api/quote-approvals/${cur!.id}/withdraw`, {}), 'Request withdrawn')) && done()}>
              Withdraw request
            </button>
          )}
        </div>
      )}
      {dialog === 'request' && (
        <CommentBox
          label="Genehmigung anfordern"
          button="Anfordern"
          onCancel={() => setDialog(null)}
          onGo={async (c) =>
            (await act(
              () =>
                api.post(`/api/quote-approvals/quotes/${quoteId}/request`, {
                  comment: c,
                }),
              'Approval requested',
            )) && done()
          }
        />
      )}
      {dialog === 'approve' && (
        <CommentBox
          label="Genehmigen"
          button="Genehmigen"
          onCancel={() => setDialog(null)}
          onGo={async (c) =>
            (await act(
              () =>
                api.post(`/api/quote-approvals/${cur!.id}/approve`, {
                  comment: c,
                }),
              'Approved',
            )) && done()
          }
        />
      )}
      {dialog === 'reject' && (
        <CommentBox
          label="Ablehnen"
          button="Ablehnen"
          required
          onCancel={() => setDialog(null)}
          onGo={async (c) =>
            (await act(
              () =>
                api.post(`/api/quote-approvals/${cur!.id}/reject`, {
                  comment: c,
                }),
              'Rejected',
            )) && done()
          }
        />
      )}
    </div>
  );
}

interface Settings {
  rule: {
    enabled: boolean;
    min_net_cents: number | null;
    max_discount_percent: number | null;
    approver_role: string;
    team_id: string | null;
    self_approve: boolean;
  };
  roles: { value: string; label: string }[];
  teams: { id: string; name: string }[];
  approvers: number;
  can_configure: boolean;
}

function RuleDialog({ s, onClose, onSaved }: { s: Settings; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    enabled: s.rule.enabled,
    amount: centsToEuros(s.rule.min_net_cents),
    discount: s.rule.max_discount_percent === null ? '' : String(s.rule.max_discount_percent).replace('.', ','),
    role: s.rule.approver_role,
    team: s.rule.team_id ?? '',
    self: s.rule.self_approve,
  });
  const save = async () => {
    const r = await act(
      () =>
        api.put('/api/quote-approvals/settings', {
          enabled: f.enabled,
          min_net_cents: f.amount.trim() ? eurosToCents(f.amount) : null,
          max_discount_percent: f.discount.trim() ? Number(f.discount.replace(',', '.')) : null,
          approver_role: f.role,
          team_id: f.role === 'team_lead' ? f.team || null : null,
          self_approve: f.self,
        }),
      'Rule saved',
    );
    if (r) onSaved();
  };
  return (
    <Modal
      title="Internal quote approval"
      className="jc-modal"
      onClose={onClose}
      footer={
        <button type="button" className="btn" onClick={save} data-tour="quote-approval-rule-save">
          Save
        </button>
      }
    >
      <Check checked={f.enabled} onChange={(v) => setF({ ...f, enabled: v })} label="Quotes above a threshold require approval" />
      <div className="grid2">
        <Field label="Net total above (€)" hint="Uses the most expensive option including all optional line items.">
          <Input inputMode="decimal" value={f.amount} onChange={(v) => setF({ ...f, amount: v })} placeholder="e.g. 10000" />
        </Field>
        <Field label="Discount above (%)" hint="Uses the highest discount on a line item or the full quote.">
          <Input inputMode="decimal" value={f.discount} onChange={(v) => setF({ ...f, discount: v })} placeholder="e.g. 15" />
        </Field>
      </div>
      <Field label="Who can approve">
        <Select value={f.role} onChange={(v) => setF({ ...f, role: v })} options={s.roles.map((r) => [r.value, r.label] as [string, string])} />
      </Field>
      {f.role === 'team_lead' && (
        <Field label="Sales team" hint="People with the team lead role in this team can approve quotes.">
          <Select value={f.team} onChange={(v) => setF({ ...f, team: v })} placeholder="Choose a team" options={s.teams.map((t) => [t.id, t.name] as [string, string])} />
        </Field>
      )}
      <Check checked={f.self} onChange={(v) => setF({ ...f, self: v })} label="Approvers may approve their own quotes (otherwise a second person is always required)" />
      <p className="jc-hint">Quotes cannot be sent without approval, including through API keys, MCP, or workflows. Approvals can only be made by a signed-in HyperLevel user.</p>
    </Modal>
  );
}

/** Above the quote list: open requests the viewer may decide, and the rule for those who may change it. */
export function QuoteApprovalInbox({ onOpen }: { onOpen: (quoteId: string) => void }) {
  const s = useLoad(() => api.get<Settings>('/api/quote-approvals/settings'), []);
  const list = useLoad(() => api.get<Approval[]>('/api/quote-approvals?status=pending'), []);
  const [rule, setRule] = useState(false);
  if (!s.data) return null;
  const mine = (list.data ?? []).filter((a) => a.may_decide);
  if (!s.data.can_configure && !mine.length && !s.data.rule.enabled) return null;
  return (
    <div className="jc jc-inbox" data-tour="quote-approval-inbox">
      <div className="sales-bar" style={{ marginBottom: 4 }}>
        <b className="grow">
          {mine.length ? `${mine.length} quote${mine.length === 1 ? '' : 's'} awaiting your approval` : s.data.rule.enabled ? 'Internal approval is on' : 'Internal approval'}
        </b>
        {s.data.rule.enabled && (
          <span className="muted small">
            {[
              s.data.rule.min_net_cents !== null ? `from ${money(s.data.rule.min_net_cents)} net` : '',
              s.data.rule.max_discount_percent !== null ? `from ${String(s.data.rule.max_discount_percent)}% discount` : '',
            ]
              .filter(Boolean)
              .join(' or ')}
          </span>
        )}
        {s.data.can_configure && (
          <button type="button" className="btn secondary" onClick={() => setRule(true)} data-tour="quote-approval-rule">
            Approval rule…
          </button>
        )}
      </div>
      {!list.data ? (
        <Spinner />
      ) : (
        mine.map((a) => (
          <div key={a.id} className="jc-inbox-item">
            <div className="grow">
              <b>{a.quote?.title}</b> <span className="muted small">Deal “{a.quote?.deal_name}”</span>
              <div className="muted small">
                {a.requested_by_name || 'API key'}, {dateText(a.requested_at)}: {a.reasons.join(', ')}
              </div>
            </div>
            <button type="button" className="btn" onClick={() => a.quote && onOpen(a.quote.id)}>
              Check
            </button>
          </div>
        ))
      )}
      {rule && <RuleDialog s={s.data} onClose={() => setRule(false)} onSaved={() => (setRule(false), void s.reload())} />}
    </div>
  );
}

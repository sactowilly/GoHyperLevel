import { useState } from 'react';
import { api } from '../api';
import { useSession } from '../session';
import { Badge, Select, Spinner, act, useLoad } from '../ui';

/**
 * Einstellungen → KI-Anbieter → Denkstufe: how hard the models think. One default ("Denkstufe (Standard)",
 * built in: maximal / xhigh) and an optional level per capability; the Werkstatt and its reviews never go below
 * "hoch". A level a model cannot take is lowered to its highest one and says so in the build log.
 */

export function AiEffort({ agency = false }: { agency?: boolean }) {
  const session = useSession();
  const admin = session.user.role === 'admin';
  const [scope, setScope] = useState<'location' | 'agency'>(agency ? 'agency' : 'location');
  const data = useLoad(() => api.get('/api/ai-effort'), []);
  if (!data.data) return <Spinner />;
  const d = data.data;
  const own = scope === 'agency' ? d.agency : d.own;
  const save = async (body: Record<string, unknown>) => {
    if (await act(() => api.put('/api/ai-effort', { scope, ...body }), "Saved")) void data.reload();
  };
  const levels: [string, string][] = d.efforts.map((e: any) => [e.id, e.label]);
  const eff = (id: string) => levels.find(([k]) => k === id)?.[1] ?? id;
  return (
    <div className="card" data-tour="aic-effort">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Reasoning effort</h2>
        {admin && !agency && (
          <div style={{ minWidth: 200 }}>
            <Select value={scope} onChange={(v) => setScope(v as any)} options={[['location', "This sub-account"], ['agency', 'Agency default']]} />
          </div>
        )}
      </div>
      <p className="muted small">How much reasoning models should use. {d.note} If a model does not support a level, it uses its highest supported level and notes this in the log (for example, “xhigh → high, not supported by model”).</p>
      <div className="row" style={{ alignItems: 'center', gap: 10, marginBottom: 8 }}>
        <label htmlFor="effort-default" style={{ minWidth: 190 }}>
          <strong>Reasoning effort (default)</strong>
        </label>
        <span id="effort-default">
          <Select value={own.default ?? ''} onChange={(v) => void save({ default: v })} options={[['', `Default: ${eff(scope === 'location' && d.agency.default ? d.agency.default : d.builtin_default)}`], ...levels]} />
        </span>
      </div>
      <table className="aic-routing">
        <thead>
          <tr>
            <th>Capability</th>
            <th>Reasoning effort</th>
            <th>Current</th>
          </tr>
        </thead>
        <tbody>
          {d.caps.map((c: any) => {
            const value = (scope === 'agency' ? c.agency : c.own) ?? '';
            return (
              <tr key={c.id}>
                <td>
                  {c.label} {c.strict && <Badge>high minimum</Badge>}
                </td>
                <td>
                  <Select value={value} onChange={(v) => void save({ caps: { [c.id]: v } })} options={[['', 'Use default'], ...levels.filter(([k]) => !c.strict || k === 'high' || k === 'xhigh')]} />
                </td>
                <td className="small">
                  {eff(c.effective)} <span className="muted">· {c.source === 'location' ? "Sub-account" : c.source === 'agency' ? "Agency" : 'Default'}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

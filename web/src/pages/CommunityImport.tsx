import { useState } from 'react';
import { api, d } from '../api';
import { Badge, Check, Field, Modal, Select, Spinner, Textarea, act } from '../ui';
import { Sub, fileHref } from './CommunityParts';
import { readCsvFile } from '../csv-file';

/**
 * Community → Members → Import / Export: import members from a CSV list (including Skool exports) with a dry run first,
 * move posts in as Markdown files, and take members and posts out again. Server side: modules/community-import.ts.
 */

const FIELD_LABEL: Record<string, string> = { email: 'Email', name: 'Name', first_name: 'First name', last_name: 'Last name', joined: 'Member since', tier: 'Tier', points: 'Points', tags: 'Tags', phone: 'Phone' };
const STATE: Record<string, [string, 'green' | 'blue' | 'red' | 'gray']> = { new: ['New', 'green'], contact_exists: ['Existing contact', 'blue'], member_exists: ['Already a member', 'gray'], invalid: ['Invalid', 'red'], duplicate: ['Duplicate', 'gray'] };

export function ImportModal({ group, onClose, onDone }: { group: any; onClose: () => void; onDone: () => void }) {
  const [tab, setTab] = useState('members');
  return (
    <Modal title="Import and export" onClose={onClose} wide>
      <div className="cma" data-tour="community-import">
        <Sub
          value={tab}
          onChange={setTab}
          tabs={[
            ['members', 'Import members'],
            ['posts', 'Import posts'],
            ['export', 'Export'],
            ['skool', 'Move from Skool'],
          ]}
        />
        {tab === 'members' && <Members group={group} onDone={onDone} />}
        {tab === 'posts' && <Posts group={group} onDone={onDone} />}
        {tab === 'export' && <Export group={group} />}
        {tab === 'skool' && <SkoolGuide onStart={() => setTab('members')} />}
      </div>
    </Modal>
  );
}

function Members({ group, onDone }: { group: any; onDone: () => void }) {
  const [csv, setCsv] = useState('');
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [tierMap, setTierMap] = useState<Record<string, string>>({});
  const [dateOrder, setDateOrder] = useState('auto');
  const [opt, setOpt] = useState({ send_mail: false, trigger_workflows: false, import_points: true, grant_tier_access: true, confirm_rights: false });
  const [plan, setPlan] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const body = () => ({ csv, mapping: Object.fromEntries(Object.entries(mapping).filter(([, v]) => v)), tier_map: Object.fromEntries(Object.entries(tierMap).filter(([, v]) => v)), date_order: dateOrder });
  const check = async () => {
    setBusy(true);
    const p = await act(() => api.post<any>(`/api/community/groups/${group.id}/import/members/preview`, body()));
    setBusy(false);
    if (p) setPlan(p);
  };
  const go = async () => {
    setBusy(true);
    const r = await act(() => api.post<any>(`/api/community/groups/${group.id}/import/members`, { ...body(), ...opt }));
    setBusy(false);
    if (r) {
      setResult(r);
      onDone();
    }
  };
  if (result)
    return (
      <div className="cma-note info" role="status">
        <strong>Done.</strong> {result.created} new contacts created, {result.updated} existing contacts added, {result.skipped} skipped
        {result.points ? `, ${result.points} starting points awarded` : ''}
        {result.mails ? `, ${result.mails} emails sent` : ''}. Members can now sign in with their email address.
      </div>
    );
  const onFile = async (el: HTMLInputElement) => {
    const f = el.files?.[0];
    if (f) (setCsv(await readCsvFile(f)), setPlan(null));
  };
  const headers: string[] = plan?.header ?? [];
  return (
    <>
      <div className="cma-drop">
        <p style={{ marginTop: 0 }}>
          <strong>CSV file with your members</strong>
          <br />
          <span className="muted small">Columns can include name or first and last name, email, member-since date, and tier. Column names are detected automatically, including English names and Skool exports.</span>
        </p>
        <input type="file" accept=".csv,text/csv,text/plain" onChange={(e) => onFile(e.target)} aria-label="Choose CSV file" />
      </div>
      <Field label="… or paste it here">
        <Textarea rows={4} value={csv} onChange={(v) => (setCsv(v), setPlan(null))} placeholder={'Name,Email,Joined\nAnna Muster,anna@example.de,2023-03-14'} />
      </Field>
      <div className="cma-actions" style={{ marginTop: 0 }}>
        <button className="btn" disabled={!csv.trim() || busy} onClick={check}>
          {busy ? 'Checking…' : 'Preview (nothing is saved)'}
        </button>
        {plan && (
          <div style={{ width: 230 }}>
            <Select value={dateOrder} onChange={(v) => (setDateOrder(v), setPlan(null))} options={[['auto', 'Date: detect automatically'], ['dmy', 'Date: day/month/year'], ['mdy', 'Date: month/day/year']]} />
          </div>
        )}
      </div>
      {plan && (
        <>
          {plan.warnings.map((w: string) => (
            <div key={w} className="cma-note">
              {w}
            </div>
          ))}
          <div className="cma-chips">
            <Badge tone="green">{plan.counts.new} new</Badge>
            <Badge tone="blue">{plan.counts.contact_exists} existing contacts</Badge>
            <Badge>{plan.counts.member_exists} already members</Badge>
            <Badge tone={plan.counts.invalid ? 'red' : 'gray'}>{plan.counts.invalid} invalid</Badge>
            <Badge>{plan.counts.duplicate} duplicates</Badge>
          </div>
          <h4 style={{ margin: '4px 0 0' }}>Map columns</h4>
          <div className="cma-two">
            {['email', 'name', 'first_name', 'last_name', 'joined', 'tier', 'points'].map((f) => (
              <Field key={f} label={FIELD_LABEL[f]}>
                <Select
                  value={mapping[f] ?? plan.columns[f] ?? ''}
                  onChange={(v) => {
                    setMapping({ ...mapping, [f]: v });
                    setPlan(null);
                  }}
                  placeholder="Not included"
                  options={headers.map((h) => [h, h])}
                />
              </Field>
            ))}
          </div>
          {plan.unmatched_tiers.length > 0 && plan.tiers.length > 0 && (
            <>
              <h4 style={{ margin: '4px 0 0' }}>Map tiers</h4>
              <p className="muted small" style={{ margin: 0 }}>
                These tier names from the file do not exist in your community. Choose a tier for them; otherwise, they will be assigned to the first free tier.
              </p>
              <div className="cma-two">
                {plan.unmatched_tiers.map((n: string) => (
                  <Field key={n} label={`„${n}“ →`}>
                    <Select value={tierMap[n] ?? ''} onChange={(v) => (setTierMap({ ...tierMap, [n]: v }), setPlan(null))} placeholder="Default tier" options={plan.tiers.map((t: any) => [t.id, t.name])} />
                  </Field>
                ))}
              </div>
            </>
          )}
          <div className="table-wrap" style={{ maxHeight: 280, overflow: 'auto' }}>
            <table className="t cma-table">
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Since</th>
                  <th>Tier</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {plan.items.slice(0, 60).map((i: any) => (
                  <tr key={i.line}>
                    <td>{i.line}</td>
                    <td>{i.name || '–'}</td>
                    <td>{i.email}</td>
                    <td>{i.joined_at ? d(i.joined_at) : '–'}</td>
                    <td>{plan.tiers.find((t: any) => t.id === i.tier_id)?.name ?? '–'}</td>
                    <td>
                      <Badge tone={STATE[i.state][1]}>{STATE[i.state][0]}</Badge>
                      {i.reason && <div className="muted small">{i.reason}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {plan.truncated || plan.items.length > 60 ? <p className="muted small">Showing the first 60 of {plan.counts.total} rows; rows with issues appear first.</p> : null}
          <h4 style={{ margin: '4px 0 0' }}>Options</h4>
          <Check checked={opt.import_points} onChange={(v) => setOpt({ ...opt, import_points: v })} label="Import points from the file as starting balances" />
          <Check checked={opt.grant_tier_access} onChange={(v) => setOpt({ ...opt, grant_tier_access: v })} label="Grant access to courses in the assigned tier" />
          <Check checked={opt.send_mail} onChange={(v) => setOpt({ ...opt, send_mail: v })} label="Email each person a link to the community" />
          <Check checked={opt.trigger_workflows} onChange={(v) => setOpt({ ...opt, trigger_workflows: v })} label="Start workflows for new contacts (otherwise the import is silent)" />
          <Check checked={opt.confirm_rights} onChange={(v) => setOpt({ ...opt, confirm_rights: v })} label="I have permission to contact and store these people (for example, they joined my community themselves)." />
          <div className="cma-actions">
            <button className="btn" disabled={!opt.confirm_rights || busy || (plan.counts.new + plan.counts.contact_exists === 0)} onClick={go}>
              {busy ? 'Importing…' : `Import ${plan.counts.new + plan.counts.contact_exists} people`}
            </button>
          </div>
        </>
      )}
      {busy && !plan && <Spinner />}
    </>
  );
}

function Posts({ group, onDone }: { group: any; onDone: () => void }) {
  const [files, setFiles] = useState<{ name: string; content: string }[]>([]);
  const [channel, setChannel] = useState('');
  const [keep, setKeep] = useState(true);
  const [plan, setPlan] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const body = () => ({ files, channel_id: channel || undefined, keep_dates: keep });
  const onFiles = async (el: HTMLInputElement) => {
    const list = Array.from(el.files ?? []).slice(0, 500);
    setFiles(await Promise.all(list.map(async (f) => ({ name: f.name, content: await f.text() }))));
    setPlan(null);
  };
  if (result) return <div className="cma-note info">Done: imported {result.created} posts and skipped {result.skipped} (duplicates or errors).</div>;
  return (
    <>
      <p className="muted" style={{ margin: 0 }}>
        Each Markdown file (.md) becomes a post. Put its title and date between two <code>---</code> lines at the top: <code>title</code>, <code>date</code> (2024-05-01), <code>author</code> (a member's email), <code>channel</code>, and <code>pinned</code>. If no title is provided, the first heading is used. Posts keep their original date and do not trigger notifications or award points.
      </p>
      <div className="cma-drop">
        <input type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" multiple onChange={(e) => onFiles(e.target)} aria-label="Choose Markdown files" />
        <p className="muted small" style={{ marginBottom: 0 }}>
          {files.length ? `${files.length} files selected` : 'Up to 500 files, 120 KB each'}
        </p>
      </div>
      <div className="cma-two">
        <Field label="Default channel">
          <Select value={channel} onChange={(v) => (setChannel(v), setPlan(null))} placeholder="First available channel" options={(group.channels ?? []).map((c: any) => [c.id, c.name])} />
        </Field>
        <Check checked={keep} onChange={(v) => (setKeep(v), setPlan(null))} label="Use dates from the files" />
      </div>
      <div className="cma-actions" style={{ marginTop: 0 }}>
        <button className="btn" disabled={!files.length} onClick={async () => setPlan(await act(() => api.post<any>(`/api/community/groups/${group.id}/import/posts/preview`, body())))}>
          Preview (nothing is saved)
        </button>
      </div>
      {plan && (
        <>
          <div className="table-wrap" style={{ maxHeight: 280, overflow: 'auto' }}>
            <table className="t cma-table">
              <thead>
                <tr>
                  <th>File</th>
                  <th>Title</th>
                  <th>Channel</th>
                  <th>Date</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {plan.items.map((i: any) => (
                  <tr key={i.file}>
                    <td>{i.file}</td>
                    <td>{i.title || '–'}</td>
                    <td>{i.channel_name}</td>
                    <td>{d(i.created_at)}</td>
                    <td>{i.problem ? <Badge tone="red">{i.problem}</Badge> : i.warnings.map((w: string) => <div key={w} className="muted small">{w}</div>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="cma-actions">
            <button
              className="btn"
              disabled={!plan.ok}
              onClick={async () => {
                const r = await act(() => api.post<any>(`/api/community/groups/${group.id}/import/posts`, body()));
                if (r) (setResult(r), onDone());
              }}
            >
              Import {plan.ok} posts
            </button>
          </div>
        </>
      )}
    </>
  );
}

function Export({ group }: { group: any }) {
  return (
    <div className="cma-grid">
      <section className="cma-sec">
        <h3>Members</h3>
        <p className="lead">CSV with first name, last name, email, join date, tier, level, points, and status — for backup or migration.</p>
        <a className="btn" href={fileHref(`/api/community/groups/${group.id}/export/members.csv`)}>
          Download members as CSV
        </a>
      </section>
      <section className="cma-sec">
        <h3>Posts</h3>
        <p className="lead">JSON with all posts, comments, authors, channels, and dates.</p>
        <a className="btn" href={fileHref(`/api/community/groups/${group.id}/export/posts.json`)}>
          Download posts as JSON
        </a>
      </section>
    </div>
  );
}

function SkoolGuide({ onStart }: { onStart: () => void }) {
  return (
    <div className="prose">
      <p style={{ marginTop: 0 }}>
        Skool has no public API. The only way to move members is to export the member list from Skool. Here is how:
      </p>
      <ol>
        <li>
          As a group admin in Skool, open <strong>Settings → Members</strong> (Admin area) and export the member list as <strong>CSV</strong>. Skool will email the file or download it for you.
        </li>
        <li>
          Select the file under <strong>Import members</strong>. Names, email addresses, and join dates are detected. Select <strong>Preview</strong> to see what will happen before importing.
        </li>
        <li>Map Skool tiers to your tiers and choose whether to email members a link.</li>
        <li>
          Copy any posts you want to keep into Markdown files (one post per file, with <code>title</code> and <code>date</code> at the top), then import them under <strong>Import posts</strong>.
        </li>
        <li>Paying members need to create a new subscription with you. Send them the invitation link from your join page. Payment details cannot be moved from Skool.</li>
      </ol>
      <p className="muted small">Skool's labels may change. The steps and screenshot tips are also in docs/community.md.</p>
      <button className="btn" onClick={onStart}>
        Start import
      </button>
    </div>
  );
}

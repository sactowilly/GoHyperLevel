import { useEffect, useState } from 'react';
import { Icon } from '../icons';
import { api, d } from '../api';
import { Badge, Check, Copy, Empty, Field, Input, Modal, Select, Spinner, Textarea, act, confirmAsk, useLoad } from '../ui';
import { Callout, Item, Panel, StatusBadge, openAuthed, openPdfBase64 } from './CreatorKit';

/** Certificates: course templates issued on completion, after a quiz, or manually, plus PDFs, verification pages, and issued certificates. */

const ISSUE_ON: [string, string][] = [
  ['completion', 'When the course is completed'],
  ['quiz', 'When a specific quiz is passed'],
  ['manual', 'Manually only'],
];
const readDataUrl = (f: File) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => no(new Error("The file could not be read"));
    r.readAsDataURL(f);
  });

/** An image upload field (logo, signature): the file goes to the media library, the template stores its id. */
function ImageField({ label, value, onChange, hint }: { label: string; value: string; onChange: (id: string) => void; hint?: string }) {
  const [busy, setBusy] = useState(false);
  const pick = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    const r = await act(async () => api.post('/api/uploads', { name: f.name, data: await readDataUrl(f) }));
    setBusy(false);
    if (r?.id) onChange(r.id);
  };
  return (
    <Field label={label} hint={hint}>
      <div className="cr-line">
        <input type="file" accept="image/png,image/jpeg" onChange={(e) => pick(e.target.files?.[0])} disabled={busy} aria-label={label} />
        {value && (
          <>
            <Badge tone="green">Selected ✓</Badge>
            <button type="button" className="btn small ghost" onClick={() => onChange('')}>
              Remove
            </button>
          </>
        )}
      </div>
    </Field>
  );
}

function TemplateDialog({ template, onClose, onSaved }: { template?: any; onClose: () => void; onSaved: () => void }) {
  const courses = useLoad(() => api.get<any[]>('/api/courses'), []);
  const quizzes = useLoad(() => api.get<any[]>('/api/quizzes'), []);
  const [t, setT] = useState({
    name: template?.name ?? 'Certificate of completion',
    course_id: template?.course_id ?? '',
    issue_on: template?.issue_on ?? 'completion',
    quiz_id: template?.quiz_id ?? '',
    enabled: template ? !!template.enabled : true,
  });
  const [c, setC] = useState<any>(
    template?.config ?? { title: 'Certificate of completion', subtitle: 'This certifies that', body: 'has successfully completed {{course}} on {{date}}.', color: '#1e3a8a', accent: '#b45309', bg: '#ffffff', logo_upload_id: '', signature_upload_id: '', signer_name: '', signer_title: '', issuer: '', footer: '', orientation: 'landscape', show_score: false, number_prefix: 'CERT', send_email: true },
  );
  const set = (p: any) => setT({ ...t, ...p });
  const cfg = (p: any) => setC({ ...c, ...p });
  const courseQuizzes = (quizzes.data ?? []).filter((q) => !t.course_id || q.course_id === t.course_id);
  const problem = t.issue_on === 'quiz' && !t.quiz_id ? 'Choose a quiz.' : '';
  const body = () => ({ ...t, course_id: t.course_id || null, quiz_id: t.issue_on === 'quiz' ? t.quiz_id : null, config: c });
  const save = async () => {
    if (await act(() => (template ? api.patch(`/api/certificates/templates/${template.id}`, body()) : api.post('/api/certificates/templates', body())), "Template saved")) {
      onSaved();
      onClose();
    }
  };
  const preview = async () => {
    const r = await act(() => api.post('/api/certificates/templates/preview', { config: c, course: courses.data?.find((x) => x.id === t.course_id)?.title }));
    if (r) openPdfBase64(r.pdf_base64);
  };
  return (
    <Modal
      title={template ? `Certificate: ${template.name}` : 'New certificate template'}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={preview} data-tour="cert-preview">
            <Icon name="doc" /> Preview (PDF)
          </button>
          <button className="btn" disabled={!!problem} title={problem} onClick={save} data-tour="cert-save">
            Save
          </button>
        </>
      }
    >
      <div className="cr-form-row">
        <Field label="Template name">
          <Input value={t.name} onChange={(v) => set({ name: v })} maxLength={120} />
        </Field>
        <Field label="For course" hint="Leave blank to use this template for courses without their own template.">
          <Select value={t.course_id} onChange={(v) => set({ course_id: v, quiz_id: '' })} options={(courses.data ?? []).map((x) => [x.id, x.title] as [string, string])} placeholder="All courses" />
        </Field>
      </div>
      <div className="cr-form-row" data-tour="cert-issue-on">
        <Field label="Issue when">
          <Select value={t.issue_on} onChange={(v) => set({ issue_on: v })} options={ISSUE_ON} />
        </Field>
        {t.issue_on === 'quiz' && (
          <Field label="Quiz">
            <Select value={t.quiz_id} onChange={(v) => set({ quiz_id: v })} options={courseQuizzes.map((q) => [q.id, `${q.title} (${q.course_title})`] as [string, string])} placeholder="Choose a quiz …" />
          </Field>
        )}
      </div>
      <Check checked={t.enabled} onChange={(v) => set({ enabled: v })} label="Template is active" />
      <h4 style={{ margin: '14px 0 8px' }}>Design</h4>
      <div className="cr-form-row">
        <Field label="Heading">
          <Input value={c.title} onChange={(v) => cfg({ title: v })} maxLength={80} />
        </Field>
        <Field label="Line above the name">
          <Input value={c.subtitle} onChange={(v) => cfg({ subtitle: v })} maxLength={120} />
        </Field>
      </div>
      <Field label="Text below the name" hint="Placeholders: {{course}} course, {{name}} name, {{date}} date, {{score}} score">
        <Textarea value={c.body} onChange={(v) => cfg({ body: v })} rows={3} maxLength={600} />
      </Field>
      <div className="cr-form-row">
        <Field label="Issuer (organization)">
          <Input value={c.issuer} onChange={(v) => cfg({ issuer: v })} maxLength={120} />
        </Field>
        <Field label="Signature: name">
          <Input value={c.signer_name} onChange={(v) => cfg({ signer_name: v })} maxLength={120} />
        </Field>
        <Field label="Signature: title">
          <Input value={c.signer_title} onChange={(v) => cfg({ signer_title: v })} maxLength={120} />
        </Field>
      </div>
      <div className="cr-form-row">
        <Field label="Colour">
          <Input type="color" value={c.color} onChange={(v) => cfg({ color: v })} />
        </Field>
        <Field label="Accent color">
          <Input type="color" value={c.accent} onChange={(v) => cfg({ accent: v })} />
        </Field>
        <Field label="Format">
          <Select value={c.orientation} onChange={(v) => cfg({ orientation: v })} options={[['landscape', 'Landscape'], ['portrait', 'Portrait']]} />
        </Field>
        <Field label="Number prefix">
          <Input value={c.number_prefix} onChange={(v) => cfg({ number_prefix: v.replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase() })} />
        </Field>
      </div>
      <div className="cr-form-row">
        <ImageField label="Logo (PNG or JPG)" value={c.logo_upload_id} onChange={(v) => cfg({ logo_upload_id: v })} />
        <ImageField label="Signature image (PNG or JPG)" value={c.signature_upload_id} onChange={(v) => cfg({ signature_upload_id: v })} />
      </div>
      <Field label="Footer (optional)">
        <Input value={c.footer} onChange={(v) => cfg({ footer: v })} maxLength={200} />
      </Field>
      <Check checked={c.show_score} onChange={(v) => cfg({ show_score: v })} label="Include the quiz score on the certificate" />
      <Check checked={c.send_email} onChange={(v) => cfg({ send_email: v })} label="Email the PDF link and verification page when issued" />
    </Modal>
  );
}

function IssueDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const courses = useLoad(() => api.get<any[]>('/api/courses'), []);
  const templates = useLoad(() => api.get<any[]>('/api/certificates/templates'), []);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<any[]>([]);
  const [pick, setPick] = useState<any>(null);
  const [courseId, setCourseId] = useState('');
  const [templateId, setTemplateId] = useState('');
  useEffect(() => {
    if (q.trim().length < 2) return setFound([]);
    const tm = setTimeout(() => api.get(`/api/contacts?q=${encodeURIComponent(q.trim())}&limit=6`).then((r) => setFound(r.contacts ?? r ?? [])).catch(() => {}), 250);
    return () => clearTimeout(tm);
  }, [q]);
  const issue = async () => {
    const r = await act(() => api.post('/api/certificates/issue', { contact_id: pick.id, course_id: courseId, template_id: templateId || undefined }));
    if (r) {
      onDone();
      onClose();
    }
  };
  return (
    <Modal
      title="Issue certificate"
      onClose={onClose}
      footer={
        <button className="btn" disabled={!pick || !courseId} onClick={issue}>
          Issue
        </button>
      }
    >
      {!pick ? (
        <>
          <Field label="Find person *">
            <Input value={q} onChange={setQ} placeholder="Name or email" autoFocus />
          </Field>
          <div className="cr-list">
            {found.map((c: any) => (
              <Item key={c.id} onClick={() => setPick(c)}>
                <strong>{[c.first_name, c.last_name].filter(Boolean).join(' ') || c.email}</strong>
                <div className="cr-sub">{c.email}</div>
              </Item>
            ))}
          </div>
        </>
      ) : (
        <Item side={<button className="btn small secondary" onClick={() => setPick(null)}>Change</button>}>
          <strong>{[pick.first_name, pick.last_name].filter(Boolean).join(' ') || pick.email}</strong>
          <div className="cr-sub">{pick.email}</div>
        </Item>
      )}
      <Field label="Course *">
        <Select value={courseId} onChange={setCourseId} options={(courses.data ?? []).map((c) => [c.id, c.title] as [string, string])} placeholder="Choose a course …" />
      </Field>
      <Field label="Template" hint="Leave blank to use the course template.">
        <Select value={templateId} onChange={setTemplateId} options={(templates.data ?? []).map((x) => [x.id, x.name] as [string, string])} placeholder="Default" />
      </Field>
    </Modal>
  );
}

export function CertificatesTab() {
  const templates = useLoad(() => api.get<any[]>('/api/certificates/templates'), []);
  const issued = useLoad(() => api.get<any[]>('/api/certificates?limit=200'), []);
  const [editing, setEditing] = useState<any>(null);
  const [issuing, setIssuing] = useState(false);
  const removeTemplate = async (t: any) => {
    if (!confirmAsk(`Delete the template “${t.name}”? Already-issued certificates will remain valid.`)) return;
    if (await act(() => api.del(`/api/certificates/templates/${t.id}`), 'Template deleted')) templates.reload();
  };
  const revoke = async (c: any) => {
    const reason = window.prompt(`Revoke certificate ${c.number}? The verification page will show it as invalid. Reason (optional):`, '');
    if (reason === null) return;
    if (await act(() => api.post(`/api/certificates/${c.id}/revoke`, { reason }), 'Certificate revoked')) issued.reload();
  };
  const resend = async (c: any) => {
    if (await act(() => api.post(`/api/certificates/${c.id}/resend`), "E-mail sent")) return;
  };
  return (
    <div className="cr-panels two">
      <Panel
        title="Templates"
        sub="Set the design and issuance conditions. Courses do not issue certificates without a template."
        tour="cert-templates"
        actions={
          <button className="btn" data-tour="cert-new" onClick={() => setEditing({})}>
            + Template
          </button>
        }
      >
        {templates.loading && !templates.data ? (
          <Spinner />
        ) : templates.data?.length ? (
          <div className="cr-list">
            {templates.data.map((t) => (
              <Item
                key={t.id}
                onClick={() => setEditing(t)}
                side={
                  <>
                    {!t.enabled && <Badge tone="gray">off</Badge>}
                    <button
                      className="btn small ghost danger-text"
                      onClick={(e) => {
                        e.stopPropagation();
                        void removeTemplate(t);
                      }}
                    >
                      Delete
                    </button>
                  </>
                }
              >
                <strong>{t.name}</strong>
                <div className="cr-sub">
                  {t.course_title || 'All courses'} · {ISSUE_ON.find((o) => o[0] === t.issue_on)?.[1]} · {t.issued} issued
                </div>
              </Item>
            ))}
          </div>
        ) : (
          <Empty action={<button className="btn" onClick={() => setEditing({})}>Create your first template</button>}>No templates yet. No certificates will be issued.</Empty>
        )}
      </Panel>
      <Panel
        title="Ausgestellte Zertifikate"
        sub="Each certificate has a number, a PDF, and a public verification page."
        tour="cert-issued"
        actions={
          <button className="btn secondary" onClick={() => setIssuing(true)}>
            Issue manually
          </button>
        }
      >
        {issued.loading && !issued.data ? (
          <Spinner />
        ) : issued.data?.length ? (
          <div className="cr-list">
            {issued.data.map((c) => (
              <Item
                key={c.id}
                tone={c.revoked ? 'bad' : undefined}
                side={
                  <>
                    {c.revoked ? <StatusBadge status="revoked" /> : null}
                    <button className="btn small secondary" onClick={() => openAuthed(`/api/certificates/${c.id}/pdf`)}>
                      PDF
                    </button>
                    <a className="btn small secondary" href={c.url} target="_blank" rel="noreferrer">
                      Verification page
                    </a>
                    <Copy text={c.url} label="Link" />
                    {!c.revoked && (
                      <>
                        <button className="btn small secondary" onClick={() => resend(c)}>
                          Send again
                        </button>
                        <button className="btn small ghost danger-text" onClick={() => revoke(c)}>
                          Revoke
                        </button>
                      </>
                    )}
                  </>
                }
              >
                <strong>{c.recipient_name || c.email}</strong> · {c.course_title}
                <div className="cr-sub">
                  {c.number} · {d(c.issued_at)}
                  {c.score_percent !== null && c.score_percent !== undefined ? ` · ${c.score_percent} %` : ''}
                  {c.revoked_reason ? ` · revoked: ${c.revoked_reason}` : ''}
                </div>
              </Item>
            ))}
          </div>
        ) : (
          <Empty>No certificates issued yet.</Empty>
        )}
      </Panel>
      {!templates.data?.length && !templates.loading && (
        <Callout tone="info">Tip: Create a template for a course, select “When the course is completed,” and preview it. The course will then issue certificates automatically.</Callout>
      )}
      {editing && <TemplateDialog template={editing.id ? editing : undefined} onClose={() => setEditing(null)} onSaved={templates.reload} />}
      {issuing && <IssueDialog onClose={() => setIssuing(false)} onDone={() => (issued.reload(), templates.reload())} />}
    </div>
  );
}

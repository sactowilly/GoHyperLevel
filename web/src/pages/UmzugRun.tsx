import { useEffect, useState } from 'react';
import { dt } from '../api';
import { Badge, Modal, Spinner, act } from '../ui';
import { EXISTING_LABELS, JOB_STATUS, type Job, type ReportRow, type UmzugApi } from './umzug-format';

/** Migration step 4: progress, report, pause/resume, undo, and migration history. */

export const isLive = (j?: Pick<Job, 'status'> | null) => j?.status === 'running' || j?.status === 'undoing';

export function ReportTable({ rows }: { rows: ReportRow[] }) {
  if (!rows.length) return <p className="muted">There was nothing to import.</p>;
  return (
    <div className="table-wrap" data-tour="um-report">
      <table className="t um-report">
        <thead>
          <tr>
            <th>Item</th>
            <th className="num">New</th>
            <th className="num">Updated</th>
            <th className="num">Skipped</th>
            <th className="num">Error</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td>{r.label}</td>
              <td className="num">{r.created}</td>
              <td className="num">{r.updated}</td>
              <td className="num">{r.skipped}</td>
              <td className={`num${r.failed ? ' um-bad' : ''}`}>{r.failed}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function UndoModal({ job, onClose, onConfirm }: { job: Job; onClose: () => void; onConfirm: () => void }) {
  return (
    <Modal
      title="Undo this migration?"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn danger" onClick={onConfirm} data-tour="um-undo-confirm">
            Undo
          </button>
        </>
      }
    >
      <p>
        Everything newly created by the migration from {job.source_label} will be deleted. Contacts that already existed and were only updated by the migration will be restored to their previous values.
      </p>
      <p className="muted small">Contacts you edited after the migration, tags and fields used elsewhere, and enabled automations may remain. The report will list anything that was kept.</p>
    </Modal>
  );
}

export function UmzugRun({ api, jobId, first, onJob, onImport, onNew }: { api: UmzugApi; jobId: string; first?: Job; onJob: () => void; onImport: (dryRun: Job) => void; onNew: () => void }) {
  const [job, setJob] = useState<Job | undefined>(first);
  const [undo, setUndo] = useState(false);
  const [busy, setBusy] = useState(false);
  const live = isLive(job);

  useEffect(() => {
    let stop = false;
    const load = async () => {
      const j = await api.get<Job>(`/api/umzug/jobs/${jobId}`).catch(() => null);
      if (!stop && j) {
        setJob(j);
        return j;
      }
    };
    void load();
    return () => {
      stop = true;
    };
  }, [jobId]);
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(async () => {
      const j = await api.get<Job>(`/api/umzug/jobs/${jobId}`).catch(() => null);
      if (j) {
        setJob(j);
        if (!isLive(j)) onJob();
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [jobId, live]);

  if (!job) return <Spinner />;
  const run = async (path: string) => {
    setBusy(true);
    const r = await act(() => api.post<Job>(`/api/umzug/jobs/${jobId}/${path}`));
    setBusy(false);
    if (r) {
      setJob((cur) => (cur ? { ...cur, status: path === 'pause' ? cur.status : path === 'undo' ? 'undoing' : 'running' } : cur));
      onJob();
    }
  };
  const [statusText, tone] = JOB_STATUS[job.status] ?? [job.status, 'gray' as const];
  const dry = job.kind === 'dry_run';
  const undoing = job.status === 'undoing';

  return (
    <div className="um-run">
      <div className="card" data-tour="um-progress">
        <div className="um-run-head">
          <div>
            <h3>
              {dry ? 'Dry run' : 'Migration'} from {job.source_label} <Badge tone={tone}>{undoing ? 'Undoing' : statusText}</Badge>
            </h3>
            <div className="muted small">
              Started {dt(job.created_at)}
              {job.finished_at ? ` · finished ${dt(job.finished_at)}` : ''}
            </div>
          </div>
          <div className="um-actions">
            {job.status === 'running' && (
              <button className="btn secondary" disabled={busy} onClick={() => void run('pause')} data-tour="um-pause">
                Pause
              </button>
            )}
            {(job.status === 'interrupted' || (job.status === 'failed' && !job.undone_at)) && !job.undo && (
              <button className="btn" disabled={busy} onClick={() => void run('resume')} data-tour="um-resume">
                Resume
              </button>
            )}
          </div>
        </div>
        {(live || job.status === 'interrupted') && (
          <>
            <div className="um-bar" role="progressbar" aria-valuenow={job.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Progress">
              <div style={{ width: `${Math.max(live ? 3 : 0, job.percent)}%` }} />
            </div>
            <p className="muted small">
              {undoing ? 'Removing imported data…' : job.step_label ? `${job.step_label}: ${job.processed}${job.total ? ` of ${job.total}` : ''}` : 'Starting…'}
            </p>
          </>
        )}
        {!undoing && job.steps.length > 0 && (
          <div className="um-chips">
            {job.steps.map((s) => (
              <span key={s.id} className={`um-chip${s.done ? ' done' : s.id === job.step && live ? ' now' : ''}`}>
                {s.done ? '✓ ' : ''}
                {s.label}
              </span>
            ))}
          </div>
        )}
        {job.error && <p className="um-err">{job.error}</p>}
        {job.status === 'interrupted' && <p className="muted small">Paused. Resume to continue from the same point. Imported data will not be duplicated.</p>}
      </div>

      {!live && (
        <div className="card">
          <h3>{dry ? 'Import preview' : 'Result'}</h3>
          {dry && <p className="muted small">The dry run did not write any data. It reads at most the first records in each section, so these numbers are only a sample.</p>}
          <ReportTable rows={job.report} />
          {job.undo && (
            <div className="um-undone">
              <h4>Undo report</h4>
              <ul>
                {Object.entries(job.undo.deleted).map(([k, n]) => (
                  <li key={k}>
                    {n} {EXISTING_LABELS[k] ?? k} deleted
                  </li>
                ))}
                {job.undo.restored > 0 && <li>{job.undo.restored} contacts restored to their previous values</li>}
                {Object.entries(job.undo.kept).map(([k, n]) => (
                  <li key={k}>
                    {n} {EXISTING_LABELS[k] ?? k} kept (changed since the import or currently in use)
                  </li>
                ))}
                {job.undo.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="um-actions">
            {dry && job.status === 'done' && (
              <button className="btn" onClick={() => onImport(job)} data-tour="um-start">
                Import now
              </button>
            )}
            {!dry && ['done', 'failed', 'interrupted'].includes(job.status) && (
              <button className="btn secondary" disabled={busy} onClick={() => setUndo(true)} data-tour="um-undo">
                Undo migration
              </button>
            )}
            <button className="btn ghost" onClick={onNew}>
              New migration
            </button>
          </div>
        </div>
      )}

      {!!job.warnings?.length && (
        <div className="card um-warn" data-tour="um-warnings">
          <h3>Warnings ({job.warnings.length})</h3>
          <ul>
            {job.warnings.slice(0, 12).map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
          {job.warnings.length > 12 && (
            <details>
              <summary>Show all {job.warnings.length} warnings</summary>
              <ul>
                {job.warnings.slice(12).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {!!job.log?.length && (
        <details className="um-log">
          <summary>Log ({job.log.length} lines)</summary>
          <pre>{job.log.join('\n')}</pre>
        </details>
      )}
      {undo && (
        <UndoModal
          job={job}
          onClose={() => setUndo(false)}
          onConfirm={() => {
            setUndo(false);
            void run('undo');
          }}
        />
      )}
    </div>
  );
}

export function UmzugHistory({ jobs, onOpen }: { jobs: Job[]; onOpen: (j: Job) => void }) {
  if (!jobs.length) return null;
  return (
    <div className="card" data-tour="um-history">
      <h3>Recent migrations</h3>
      <div className="table-wrap">
        <table className="t">
          <thead>
            <tr>
              <th>When</th>
              <th>Source</th>
              <th>Type</th>
              <th>Status</th>
              <th>Result</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => {
              const [text, tone] = JOB_STATUS[j.status] ?? [j.status, 'gray' as const];
              const total = j.report.reduce((n, r) => n + r.created + r.updated, 0);
              return (
                <tr key={j.id}>
                  <td>{dt(j.created_at)}</td>
                  <td>{j.source_label}</td>
                  <td>{j.kind === 'dry_run' ? 'Dry run' : j.origin === 'file' ? 'File import' : 'Import'}</td>
                  <td>
                    <Badge tone={tone}>{text}</Badge>
                  </td>
                  <td className="muted small">{j.report.length ? `${total} records` : j.error ? 'Error' : '–'}</td>
                  <td>
                    <button className="btn small secondary" onClick={() => onOpen(j)}>
                      Open
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

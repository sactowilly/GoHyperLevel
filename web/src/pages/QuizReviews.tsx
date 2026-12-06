import { useState } from 'react';
import { Icon } from '../icons';
import { api, dt } from '../api';
import { Badge, Check, Empty, Field, Input, Modal, Select, Spinner, Textarea, act, confirmAsk, useLoad } from '../ui';
import { Callout, Item, Panel, StatusBadge, lessonOptions, openAuthed } from './CreatorKit';

/** Assignments with text or file submissions, plus the review queues for quiz answers and submissions. */

const RESULT: [string, string, 'green' | 'yellow' | 'red'][] = [
  ['passed', 'Passed', 'green'],
  ['revision', 'Needs revision', 'yellow'],
  ['failed', 'Failed', 'red'],
];
const KIND: [string, string][] = [
  ['both', 'Text and/or file'],
  ['text', 'Text only'],
  ['file', 'File only'],
];

function AssignmentDialog({ assignment, onClose, onSaved }: { assignment?: any; onClose: () => void; onSaved: () => void }) {
  const courses = useLoad(() => api.get<any[]>('/api/courses'), []);
  const [courseId, setCourseId] = useState(assignment?.course_id ?? '');
  const course = useLoad(() => (courseId ? api.get(`/api/courses/${courseId}`) : Promise.resolve(null)), [courseId]);
  const [lessonId, setLessonId] = useState(assignment?.lesson_id ?? '');
  const [title, setTitle] = useState(assignment?.title ?? '');
  const [instructions, setInstructions] = useState(assignment?.instructions ?? '');
  const [kind, setKind] = useState(assignment?.kind ?? 'both');
  const [passRequired, setPassRequired] = useState(assignment ? !!assignment.pass_required : true);
  const [gate, setGate] = useState(assignment ? !!assignment.gate : true);
  const problem = !assignment && !lessonId ? 'Choose a course and lesson.' : '';
  const save = async () => {
    const body = { title, instructions, kind, pass_required: passRequired, gate, ...(assignment ? {} : { course_id: courseId, lesson_id: lessonId }) };
    if (await act(() => (assignment ? api.put(`/api/assignments/${assignment.id}`, body) : api.post('/api/assignments', body)), 'Assignment saved')) {
      onSaved();
      onClose();
    }
  };
  return (
    <Modal
      title={assignment ? `Assignment: ${assignment.title}` : "New task"}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={!!problem} title={problem} onClick={save}>
            Save
          </button>
        </>
      }
    >
      {!assignment && (
        <div className="cr-form-row">
          <Field label="Course *">
            <Select value={courseId} onChange={(v) => (setCourseId(v), setLessonId(''))} options={(courses.data ?? []).map((c) => [c.id, c.title] as [string, string])} placeholder="Choose a course …" />
          </Field>
          <Field label="Lesson *" hint="The assignment replaces the content of this lesson.">
            <Select value={lessonId} onChange={setLessonId} options={lessonOptions(course.data?.modules)} placeholder={courseId ? 'Choose a lesson …' : 'Choose a course first'} />
          </Field>
        </div>
      )}
      <Field label="Title">
        <Input value={title} onChange={setTitle} maxLength={160} placeholder="Practical assignment: Your concept" />
      </Field>
      <Field label="Instructions" hint="Markdown is supported: **bold**, lists, and links.">
        <Textarea value={instructions} onChange={setInstructions} rows={7} maxLength={10000} />
      </Field>
      <Field label="Submission type">
        <Select value={kind} onChange={setKind} options={KIND} />
      </Field>
      <Check checked={passRequired} onChange={setPassRequired} label="The lesson is complete only after the submission passes" />
      <Check checked={gate} onChange={setGate} label="Lock the next lesson until the assignment passes" />
    </Modal>
  );
}

/** The result buttons and feedback field for one hand-in. */
function ReviewBox({ s, onDone }: { s: any; onDone: () => void }) {
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const decide = async (status: string) => {
    setBusy(true);
    const r = await act(() => api.post(`/api/assignments/submissions/${s.id}/review`, { status, feedback }), 'Feedback sent');
    setBusy(false);
    if (r) onDone();
  };
  return (
    <div style={{ marginTop: 10 }} data-tour="review-box">
      <Field label="Feedback to the learner (optional)">
        <Textarea value={feedback} onChange={setFeedback} rows={3} maxLength={5000} />
      </Field>
      <div className="actions">
        {RESULT.map(([k, label, tone]) => (
          <button key={k} className={`btn${tone === 'red' ? ' danger' : tone === 'green' ? '' : ' secondary'}`} disabled={busy} onClick={() => decide(k)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SubmissionsDialog({ assignment, onClose, onChanged }: { assignment: any; onClose: () => void; onChanged: () => void }) {
  const { data, reload } = useLoad(() => api.get<any[]>(`/api/assignments/${assignment.id}/submissions`), [assignment.id]);
  return (
      <Modal title={`Submissions: ${assignment.title}`} wide onClose={onClose}>
      {!data ? (
        <Spinner />
      ) : data.length ? (
        <div className="cr-list">
          {data.map((s) => (
            <Item key={s.id} tone={s.status === 'submitted' ? 'warn' : s.status === 'passed' ? 'ok' : undefined} side={<StatusBadge status={s.status === 'passed' ? 'approved' : s.status === 'failed' || s.status === 'revision' ? 'rejected' : 'submitted'} />}>
              <strong>{s.contact.name}</strong> · Submission {s.attempt_no} · {dt(s.submitted_at)}
              {s.text && <p className="cr-pre" style={{ marginTop: 8 }}>{s.text}</p>}
              {s.has_file && (
                <button className="btn small secondary" onClick={() => openAuthed(`/api/assignments/submissions/${s.id}/file`, s.file_name || 'abgabe')}>
                  <Icon name="download" /> Download {s.file_name || 'file'}
                </button>
              )}
              {s.feedback && <div className="cr-sub">Feedback: {s.feedback}</div>}
              {s.status === 'submitted' && (
                <ReviewBox
                  s={s}
                  onDone={() => {
                    reload();
                    onChanged();
                  }}
                />
              )}
            </Item>
          ))}
        </div>
      ) : (
        <Empty>No submissions yet.</Empty>
      )}
    </Modal>
  );
}

export function AssignmentsTab() {
  const list = useLoad(() => api.get<any[]>('/api/assignments'), []);
  const [editing, setEditing] = useState<any>(null);
  const [subs, setSubs] = useState<any>(null);
  const remove = async (a: any) => {
    if (!confirmAsk(`Delete the assignment “${a.title}” and all its submissions?`)) return;
    if (await act(() => api.del(`/api/assignments/${a.id}`), 'Assignment deleted')) list.reload();
  };
  return (
    <Panel
      title="Tasks"
      sub="Learners submit text or a file for you to review and provide feedback."
      wide
      tour="assignment-list"
      actions={
        <button className="btn" onClick={() => setEditing({})} data-tour="assignment-new">
          + New assignment
        </button>
      }
    >
      {list.loading && !list.data ? (
        <Spinner />
      ) : list.data?.length ? (
        <div className="cr-list">
          {list.data.map((a) => (
            <Item
              key={a.id}
              tone={a.stats.waiting ? 'warn' : undefined}
              onClick={() => setEditing(a)}
              side={
                <>
                  {a.stats.waiting > 0 && <Badge tone="yellow">{a.stats.waiting} to review</Badge>}
                  <button
                    className="btn small secondary"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSubs(a);
                    }}
                  >
                    Submissions ({a.stats.submissions})
                  </button>
                  <button
                    className="btn small ghost danger-text"
                    onClick={(e) => {
                      e.stopPropagation();
                      void remove(a);
                    }}
                  >
                    Delete
                  </button>
                </>
              }
            >
              <strong>{a.title}</strong>
              <div className="cr-sub">
                {a.course_title} › {a.lesson_title} · {KIND.find((k) => k[0] === a.kind)?.[1]}
                {a.gate ? ' · locks the next lesson' : ''}
              </div>
              <div className="cr-sub">
                {a.stats.passed} passed · {a.stats.waiting} awaiting review
              </div>
            </Item>
          ))}
        </div>
      ) : (
        <Empty action={<button className="btn" onClick={() => setEditing({})}>Create your first assignment</button>}>No assignments yet. Create one for a lesson in your course.</Empty>
      )}
      {editing && <AssignmentDialog assignment={editing.id ? editing : undefined} onClose={() => setEditing(null)} onSaved={list.reload} />}
      {subs && <SubmissionsDialog assignment={subs} onClose={() => setSubs(null)} onChanged={list.reload} />}
    </Panel>
  );
}

// --- the review queue -----------------------------------------------------------------------------------------------------------

function QuizReview({ a, onDone }: { a: any; onDone: () => void }) {
  const [marks, setMarks] = useState<Record<string, { correct?: boolean; comment: string }>>({});
  const [comment, setComment] = useState('');
  const ready = a.questions.every((q: any) => typeof marks[q.id]?.correct === 'boolean');
  const send = async () => {
    const answers = Object.fromEntries(a.questions.map((q: any) => [q.id, { correct: !!marks[q.id].correct, comment: marks[q.id].comment }]));
    if (await act(() => api.post(`/api/quizzes/attempts/${a.id}/review`, { answers, comment }), 'Review saved')) onDone();
  };
  return (
    <Item tone="warn" tour="review-quiz">
      <strong>{a.contact.name}</strong> · {a.quiz_title} <span className="muted">({a.course_title}, Versuch {a.attempt_no}, {dt(a.submitted_at)})</span>
      {a.questions.map((q: any) => (
        <div key={q.id} style={{ marginTop: 12 }}>
          <div className="cr-sub" style={{ fontWeight: 600, color: 'var(--text)' }}>
            {q.text}
          </div>
          <p className="cr-pre" style={{ marginTop: 6 }}>{q.answer || '(no answer)'}</p>
          {q.accepted?.length > 0 && <div className="cr-sub">Expected: {q.accepted.join(' / ')}</div>}
          {q.explanation && <div className="cr-sub">Explanation: {q.explanation}</div>}
          <div className="actions" style={{ marginTop: 6 }}>
            <button className={`btn small${marks[q.id]?.correct === true ? '' : ' secondary'}`} aria-pressed={marks[q.id]?.correct === true} onClick={() => setMarks({ ...marks, [q.id]: { ...marks[q.id], comment: marks[q.id]?.comment ?? '', correct: true } })}>
              ✓ Correct
            </button>
            <button className={`btn small${marks[q.id]?.correct === false ? ' danger' : ' secondary'}`} aria-pressed={marks[q.id]?.correct === false} onClick={() => setMarks({ ...marks, [q.id]: { ...marks[q.id], comment: marks[q.id]?.comment ?? '', correct: false } })}>
              ✕ Incorrect
            </button>
          </div>
        </div>
      ))}
      <Field label="Feedback (optional)">
        <Input value={comment} onChange={setComment} maxLength={1000} />
      </Field>
      <button className="btn" disabled={!ready} onClick={send}>
        Submit review
      </button>
    </Item>
  );
}

export function ReviewsTab({ data, loading, reload }: { data: any; loading: boolean; reload: () => void }) {
  if (loading && !data) return <Spinner />;
  const quiz: any[] = data?.quiz_attempts ?? [];
  const subs: any[] = data?.assignment_submissions ?? [];
  return (
    <div className="cr-panels two" data-tour="reviews">
      <Panel title="Quiz short answers" sub="Answers you grade manually. The quiz result is finalized after your review.">
        {quiz.length ? (
          <div className="cr-list">
            {quiz.map((a) => (
              <QuizReview key={a.id} a={a} onDone={reload} />
            ))}
          </div>
        ) : (
          <Empty>No short answers are waiting for review.</Empty>
        )}
      </Panel>
      <Panel title="Assignment submissions" sub="Review submissions and provide feedback.">
        {subs.length ? (
          <div className="cr-list">
            {subs.map((s) => (
              <Item key={s.id} tone="warn" tour="review-assignment">
                <strong>{s.contact.name}</strong> · {s.assignment_title} <span className="muted">({s.course_title}, submission {s.attempt_no}, {dt(s.submitted_at)})</span>
                {s.text && <p className="cr-pre" style={{ marginTop: 8 }}>{s.text}</p>}
                {s.file_name && (
                  <button className="btn small secondary" onClick={() => openAuthed(`/api/assignments/submissions/${s.id}/file`, s.file_name)}>
                    <Icon name="download" /> {s.file_name}
                  </button>
                )}
                <ReviewBox s={s} onDone={reload} />
              </Item>
            ))}
          </div>
        ) : (
          <Empty>No submissions are waiting for review.</Empty>
        )}
      </Panel>
      {!quiz.length && !subs.length && <Callout tone="info">Everything is reviewed. You’ll be notified when something new arrives.</Callout>}
    </div>
  );
}

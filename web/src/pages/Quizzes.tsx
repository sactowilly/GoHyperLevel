import { useState } from 'react';
import { Icon } from '../icons';
import { api, dt } from '../api';
import { Badge, Check, Empty, Field, Input, Link, Modal, PageHead, Select, Spinner, Tabs, Textarea, act, confirmAsk, useLoad } from '../ui';
import { Callout, Item, Panel, StatusBadge, lessonOptions } from './CreatorKit';
import { AssignmentsTab, ReviewsTab } from './QuizReviews';
import { CertificatesTab } from './Certificates';
import { MoreFields } from '../areas/fields';

/**
 * Quiz & Zertifikate: quizzes and assignments as lesson types of a course (auto-graded, with attempts and a lock for the next
 * lesson), the review queue for short answers and hand-ins, and certificates (template, issue, verify page, PDF).
 * Docs: docs/quizzes-certificates.md.
 */

type Q = { id?: string; kind: 'single' | 'multiple' | 'truefalse' | 'short'; text: string; points: number; explanation: string; options: { id?: string; text: string; correct: boolean }[]; accepted: string; review: 'auto' | 'manual'; correct_value: boolean };

const KINDS: [string, string][] = [
  ['single', 'Single correct answer'],
  ['multiple', 'Multiple correct answers'],
  ['truefalse', 'True or false'],
  ['short', 'Short answer (text)'],
];
const SHOW: [string, string][] = [
  ['after_pass', 'After passing'],
  ['always', 'After every attempt'],
  ['never', "Never"],
];

const blankQuestion = (): Q => ({ kind: 'single', text: '', points: 1, explanation: '', options: [{ text: '', correct: true }, { text: '', correct: false }], accepted: '', review: 'auto', correct_value: true });
const fromServer = (q: any): Q => ({
  id: q.id,
  kind: q.kind,
  text: q.text,
  points: q.points,
  explanation: q.explanation ?? '',
  options: q.kind === 'truefalse' || q.kind === 'short' ? [{ text: '', correct: true }, { text: '', correct: false }] : q.options.map((o: any) => ({ id: o.id, text: o.text, correct: !!o.correct })),
  accepted: (q.accepted ?? []).join('\n'),
  review: q.review ?? 'auto',
  correct_value: q.kind === 'truefalse' ? !!q.options.find((o: any) => o.id === 'true')?.correct : true,
});
const toServer = (q: Q) => ({
  ...(q.id ? { id: q.id } : {}),
  kind: q.kind,
  text: q.text,
  points: q.points,
  explanation: q.explanation,
  ...(q.kind === 'truefalse' ? { correct_value: q.correct_value } : {}),
  ...(q.kind === 'short' ? { accepted: q.accepted.split('\n').map((x) => x.trim()).filter(Boolean), review: q.review } : {}),
  ...(q.kind === 'single' || q.kind === 'multiple' ? { options: q.options.filter((o) => o.text.trim()) } : {}),
});

function QuestionEditor({ q, i, n, set, move, remove }: { q: Q; i: number; n: number; set: (p: Partial<Q>) => void; move: (d: -1 | 1) => void; remove: () => void }) {
  const setOpt = (k: number, p: Partial<Q['options'][number]>) => set({ options: q.options.map((o, j) => (j === k ? { ...o, ...p } : q.kind === 'single' && p.correct ? { ...o, correct: false } : o)) });
  return (
    <div className="cr-fold open" style={{ padding: 14, marginBottom: 12 }} data-tour={i === 0 ? 'quiz-question' : undefined}>
      <div className="cr-line" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <strong>Question {i + 1}</strong>
        <span className="actions">
          <button className="btn small secondary" disabled={i === 0} onClick={() => move(-1)} aria-label="Move up">
            ↑
          </button>
          <button className="btn small secondary" disabled={i === n - 1} onClick={() => move(1)} aria-label="Move down">
            ↓
          </button>
          <button className="btn small ghost danger-text" onClick={remove}>
            Remove
          </button>
        </span>
      </div>
      <Field label="Type">
        <Select value={q.kind} onChange={(v) => set({ kind: v as Q['kind'] })} options={KINDS} />
      </Field>
      <Field label="Question *">
        <Textarea value={q.text} onChange={(v) => set({ text: v })} rows={2} maxLength={1000} />
      </Field>
      {(q.kind === 'single' || q.kind === 'multiple') && (
        <div className="cr-lines" style={{ marginBottom: 10 }}>
          {q.options.map((o, k) => (
            <div className="cr-line" key={k}>
              <label className="check" title="Correct answer">
                <input type={q.kind === 'single' ? 'radio' : 'checkbox'} name={`q${i}`} checked={o.correct} onChange={(e) => setOpt(k, { correct: e.target.checked })} aria-label={`Answer ${k + 1} is correct`} />
              </label>
              <Input value={o.text} className="grow" onChange={(v) => setOpt(k, { text: v })} placeholder={`Answer ${k + 1}`} maxLength={300} />
              {q.options.length > 2 && (
                <button className="btn small ghost" aria-label="Remove answer" onClick={() => set({ options: q.options.filter((_, j) => j !== k) })}>
                  ✕
                </button>
              )}
            </div>
          ))}
          {q.options.length < 10 && (
            <button className="btn small secondary" style={{ alignSelf: 'flex-start' }} onClick={() => set({ options: [...q.options, { text: '', correct: false }] })}>
              + Answer
            </button>
          )}
        </div>
      )}
      {q.kind === 'truefalse' && (
        <Field label="The statement is…">
          <Select value={q.correct_value ? 'true' : 'false'} onChange={(v) => set({ correct_value: v === 'true' })} options={[['true', 'True'], ['false', 'False']]} />
        </Field>
      )}
      {q.kind === 'short' && (
        <>
          <Field label="Accepted answers (one per line)" hint="Capitalization, trailing punctuation, and spaces are ignored. Leave blank to review every answer manually.">
            <Textarea value={q.accepted} onChange={(v) => set({ accepted: v })} rows={3} />
          </Field>
      <Check checked={q.review === 'manual' || !q.accepted.trim()} onChange={(v) => set({ review: v ? 'manual' : 'auto' })} label="Always review manually" />
        </>
      )}
      <MoreFields id="quiz-question" label="Points & explanation" values={[Number(q.points) !== 1, q.explanation]}>
        <Field label="Points">
          <Input type="number" min={1} max={100} value={q.points} onChange={(v) => set({ points: Math.max(1, Number(v) || 1) })} />
        </Field>
        <Field label="Explanation (shown after the attempt)">
          <Input value={q.explanation} onChange={(v) => set({ explanation: v })} maxLength={1000} />
        </Field>
      </MoreFields>
    </div>
  );
}

function QuizDialog({ quiz, onClose, onSaved }: { quiz?: any; onClose: () => void; onSaved: () => void }) {
  const courses = useLoad(() => api.get<any[]>('/api/courses'), []);
  const [courseId, setCourseId] = useState(quiz?.course_id ?? '');
  const course = useLoad(() => (courseId ? api.get(`/api/courses/${courseId}`) : Promise.resolve(null)), [courseId]);
  const [lessonId, setLessonId] = useState(quiz?.lesson_id ?? '');
  const [title, setTitle] = useState(quiz?.title ?? '');
  const [intro, setIntro] = useState(quiz?.intro ?? '');
  const [pass, setPass] = useState(String(quiz?.pass_percent ?? 70));
  const [attempts, setAttempts] = useState(String(quiz?.max_attempts ?? 0));
  const [gate, setGate] = useState(quiz ? !!quiz.gate : true);
  const [shuffle, setShuffle] = useState(!!quiz?.shuffle);
  const [show, setShow] = useState(quiz?.show_answers ?? 'after_pass');
  const [questions, setQuestions] = useState<Q[]>(quiz ? quiz.questions.map(fromServer) : [blankQuestion()]);
  const upd = (i: number, p: Partial<Q>) => setQuestions(questions.map((q, j) => (j === i ? { ...q, ...p } : q)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...questions];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setQuestions(next);
  };
  const problem = !quiz && !lessonId ? 'Choose a course and lesson.' : !questions.length ? 'Add at least one question.' : questions.some((q) => !q.text.trim()) ? 'Every question needs text.' : '';
  const save = async () => {
    const body = { title, intro, pass_percent: Number(pass), max_attempts: Number(attempts) || 0, gate, shuffle, show_answers: show, questions: questions.map(toServer), ...(quiz ? {} : { course_id: courseId, lesson_id: lessonId }) };
    const r = await act(() => (quiz ? api.put(`/api/quizzes/${quiz.id}`, body) : api.post('/api/quizzes', body)), 'Quiz saved');
    if (r) {
      onSaved();
      onClose();
    }
  };
  return (
    <Modal
      title={quiz ? `Quiz: ${quiz.title}` : 'New quiz'}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={!!problem} title={problem} onClick={save} data-tour="quiz-save">
            Save
          </button>
        </>
      }
    >
      {!quiz && (
        <div className="cr-form-row">
          <Field label="Course *">
            <Select value={courseId} onChange={(v) => (setCourseId(v), setLessonId(''))} options={(courses.data ?? []).map((c) => [c.id, c.title] as [string, string])} placeholder="Choose a course…" />
          </Field>
          <Field label="Lesson *" hint="The quiz replaces this lesson's content. Create the lesson in the course first.">
            <Select value={lessonId} onChange={(v) => (setLessonId(v), !title && setTitle(lessonOptions(course.data?.modules).find((l) => l[0] === v)?.[1].split(' › ')[1] ?? ''))} options={lessonOptions(course.data?.modules)} placeholder={courseId ? 'Choose a lesson…' : 'Choose a course first'} />
          </Field>
        </div>
      )}
      <Field label="Title">
        <Input value={title} onChange={setTitle} maxLength={160} placeholder="Module 1 knowledge check" />
      </Field>
      {/* Basic mode keeps sensible defaults (70%, unlimited attempts, solutions after passing, next lesson locked) behind one toggle. */}
      <MoreFields id="quiz-settings" label="Introduction & rules" values={[intro, pass !== '70', attempts !== '0', show !== 'after_pass', !gate, shuffle]}>
        <Field label="Introduction (optional)">
          <Textarea value={intro} onChange={setIntro} rows={2} maxLength={3000} />
        </Field>
        <div className="cr-form-row" data-tour="quiz-settings">
          <Field label="Passing score (%)">
            <Input type="number" min={1} max={100} value={pass} onChange={setPass} />
          </Field>
          <Field label="Attempts (0 = unlimited)">
            <Input type="number" min={0} max={50} value={attempts} onChange={setAttempts} />
          </Field>
          <Field label="Show answers">
            <Select value={show} onChange={setShow} options={SHOW} />
          </Field>
        </div>
        <Check checked={gate} onChange={setGate} label="Lock the next lesson until the quiz is passed" />
        <Check checked={shuffle} onChange={setShuffle} label="Shuffle questions and answers" />
      </MoreFields>
      <h4 style={{ margin: '16px 0 10px' }}>Questions ({questions.length})</h4>
      {questions.map((q, i) => (
        <QuestionEditor key={q.id ?? i} q={q} i={i} n={questions.length} set={(p) => upd(i, p)} move={(d) => move(i, d)} remove={() => setQuestions(questions.filter((_, j) => j !== i))} />
      ))}
      <button className="btn secondary" onClick={() => setQuestions([...questions, blankQuestion()])} disabled={questions.length >= 100} data-tour="quiz-add-question">
        + Question
      </button>
    </Modal>
  );
}

function AttemptsDialog({ quiz, onClose }: { quiz: any; onClose: () => void }) {
  const { data, reload } = useLoad(() => api.get<any[]>(`/api/quizzes/${quiz.id}/attempts`), [quiz.id]);
  const reset = async (a: any) => {
    if (!confirmAsk(`Reset all attempts by ${a.contact.name}? They will be able to take the quiz again.`)) return;
    if (await act(() => api.post(`/api/quizzes/${quiz.id}/reset`, { contact_id: a.contact.id }), 'Attempts reset')) reload();
  };
  return (
    <Modal title={`Versuche: ${quiz.title}`} wide onClose={onClose}>
      {!data ? (
        <Spinner />
      ) : data.length ? (
        <div className="cr-list">
          {data.map((a) => (
            <Item
              key={a.id}
              tone={a.status === 'pending' ? 'warn' : a.passed ? 'ok' : undefined}
              side={
                <>
                  <StatusBadge status={a.status === 'pending' ? 'pending' : a.passed ? 'approved' : 'rejected'} />
                  <button className="btn small secondary" onClick={() => reset(a)}>
                    Reset
                  </button>
                </>
              }
            >
              <strong>{a.contact.name}</strong> · Attempt {a.attempt_no} · {a.percent}%
              <div className="cr-sub">
                {dt(a.submitted_at)} · {a.score} of {a.max_score} points
              </div>
            </Item>
          ))}
        </div>
      ) : (
        <Empty>No one has attempted this quiz yet.</Empty>
      )}
    </Modal>
  );
}

function QuizzesTab() {
  const list = useLoad(() => api.get<any[]>('/api/quizzes'), []);
  const [editing, setEditing] = useState<any>(null);
  const [attempts, setAttempts] = useState<any>(null);
  const open = async (q: any) => {
    const full = await act(() => api.get(`/api/quizzes/${q.id}`));
    if (full) setEditing(full);
  };
  const remove = async (q: any) => {
    if (!confirmAsk(`Delete quiz “${q.title}” and all its attempts? The lesson will be left empty.`)) return;
    if (await act(() => api.del(`/api/quizzes/${q.id}`), 'Quiz deleted')) list.reload();
  };
  return (
    <Panel
      title="Quizzes"
      sub="A quiz is a lesson with questions. It grades automatically and can lock the next lesson until the learner passes."
      wide
      tour="quiz-list"
      actions={
        <button className="btn" data-tour="quiz-new" onClick={() => setEditing({})}>
          <Icon name="award" /> New quiz
        </button>
      }
    >
      {list.loading && !list.data ? (
        <Spinner />
      ) : list.data?.length ? (
        <div className="cr-list">
          {list.data.map((q) => (
            <Item
              key={q.id}
              tone={q.stats.pending ? 'warn' : undefined}
              onClick={() => open(q)}
              side={
                <>
                  {q.stats.pending > 0 && <Badge tone="yellow">{q.stats.pending} to review</Badge>}
                  <button
                    className="btn small secondary"
                    onClick={(e) => {
                      e.stopPropagation();
                      setAttempts(q);
                    }}
                  >
                    Attempts
                  </button>
                  <button
                    className="btn small ghost danger-text"
                    onClick={(e) => {
                      e.stopPropagation();
                      void remove(q);
                    }}
                  >
                    Delete
                  </button>
                </>
              }
            >
              <strong>{q.title}</strong>
              <div className="cr-sub">
                {q.course_title} › {q.lesson_title} · {q.question_count} questions · pass at {q.pass_percent}% · {q.max_attempts ? `${q.max_attempts} attempts` : 'unlimited'}
                {q.gate ? ' · locks the next lesson' : ''}
              </div>
              <div className="cr-sub">
                {q.stats.people} {q.stats.people === 1 ? 'learner' : 'learners'} · {q.stats.attempts} attempts · {q.stats.passed} passed
              </div>
            </Item>
          ))}
        </div>
      ) : (
        <Empty action={<button className="btn" onClick={() => setEditing({})}>Create your first quiz</button>}>No quizzes yet. Add one to a lesson in your course.</Empty>
      )}
      {editing && <QuizDialog quiz={editing.id ? editing : undefined} onClose={() => setEditing(null)} onSaved={list.reload} />}
      {attempts && <AttemptsDialog quiz={attempts} onClose={() => setAttempts(null)} />}
    </Panel>
  );
}

export function Quizzes({ tab: tabParam }: { tab?: string }) {
  const [tab, setTab] = useState(['quizzes', 'assignments', 'reviews', 'certificates'].includes(tabParam ?? '') ? tabParam! : 'quizzes');
  const reviews = useLoad(() => api.get('/api/quizzes/reviews'), []);
  const pending = (reviews.data?.counts?.quiz_attempts ?? 0) + (reviews.data?.counts?.assignment_submissions ?? 0);
  return (
    <div className="cr cr-quizzes">
      <PageHead title="Quizzes & certificates" sub="Assess learning, review assignments, and issue certificates directly in your courses.">
        <Link to="courses" className="btn secondary">
          Back to courses
        </Link>
      </PageHead>
      {pending > 0 && tab !== 'reviews' && (
        <Callout tone="warn" tour="quiz-pending">
          <strong>{pending} submission{pending === 1 ? '' : 's'} awaiting your review.</strong>{' '}
          <button className="btn small secondary" onClick={() => setTab('reviews')}>
            Review now
          </button>
        </Callout>
      )}
      <Tabs
        tabs={[
          ['quizzes', 'Quizzes'],
          ['assignments', "Tasks"],
          ['reviews', `Reviews${pending ? ` (${pending})` : ''}`],
          ['certificates', 'Certificates'],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'quizzes' && <QuizzesTab />}
      {tab === 'assignments' && <AssignmentsTab />}
      {tab === 'reviews' && <ReviewsTab data={reviews.data} loading={reviews.loading} reload={reviews.reload} />}
      {tab === 'certificates' && <CertificatesTab />}
    </div>
  );
}

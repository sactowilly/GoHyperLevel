import { useEffect, useState } from 'react';
import { api } from '../api';
import { Check, Field, Input, Select, Textarea, act, useLoad } from '../ui';
import { Section, fmtDuration, parseMoment } from './WebinarKit';
import type { TabProps } from './WebinarTabs';

/** The editor tabs "Raum & Angebot" and "Erinnerungen". */

/** A moment in the video as text (mm:ss); the value is kept in seconds. */
function MomentInput({ value, max, onChange, label }: { value: number; max: number; onChange: (s: number) => void; label: string }) {
  const [text, setText] = useState(fmtDuration(value));
  useEffect(() => setText((t) => (parseMoment(t) === value ? t : fmtDuration(value))), [value]);
  const bad = parseMoment(text) === null || (max > 0 && (parseMoment(text) ?? 0) > max);
  return (
    <input
      value={text}
      aria-label={label}
      aria-invalid={bad}
      className={bad ? 'wb-bad' : undefined}
      placeholder="mm:ss"
      inputMode="numeric"
      onChange={(e) => {
        setText(e.target.value);
        const n = parseMoment(e.target.value);
        if (n !== null && (max <= 0 || n <= max)) onChange(n);
      }}
      onBlur={() => setText(fmtDuration(value))}
    />
  );
}

export function RoomTab({ form, set, w }: TabProps) {
  const room = form.settings.room;
  const offer = form.settings.offer;
  const dur = form.duration_s ?? 0;
  const products = useLoad(() => api.get<any[]>('/api/products').catch(() => []), []);
  const forms = useLoad(() => api.get<any[]>('/api/forms').catch(() => []), []);
  const [offset, setOffset] = useState('0:00');
  const target = offer.target ?? { type: 'url', url: '' };
  const newId = () => Math.random().toString(36).slice(2, 10);

  const preview = async () => {
    const r = await act(() => api.post(`/api/webinars/${w.id}/preview-link`, { offset_s: parseMoment(offset) ?? 0 }));
    if (r?.url) window.open(r.url, '_blank', 'noopener');
  };

  return (
    <>
      <Section title="Room" hint="You can change the label, but never to “live” (misleading under § 5 UWG).">
        <div className="grid2">
          <Field label="Room label">
            <Input value={room.label} onChange={(v) => set('settings.room.label', v)} placeholder="Automated webinar" />
          </Field>
          <Field label="Replay label">
            <Input value={room.replay_label} onChange={(v) => set('settings.room.replay_label', v)} placeholder="Replay" />
          </Field>
        </div>
        <Field label="Waiting room message">
          <Textarea value={room.waiting_text} onChange={(v) => set('settings.room.waiting_text', v)} rows={2} />
        </Field>
        <Field label="Message after the webinar">
          <Textarea value={room.ended_text} onChange={(v) => set('settings.room.ended_text', v)} rows={2} />
        </Field>
        <div className="actions" data-tour="webinar-preview">
          <Field label="Preview from time">
            <div className="row" style={{ alignItems: 'center' }}>
              <input value={offset} onChange={(e) => setOffset(e.target.value)} placeholder="mm:ss" style={{ width: 90 }} aria-label="Preview start time" />
              <button type="button" className="btn secondary" onClick={preview}>
                Open preview ↗
              </button>
            </div>
          </Field>
        </div>
        <p className="muted small">The preview shows the saved version. It does not count viewers or save changes.</p>
      </Section>

      <Section title="Questions, viewer count, and notices" tour="webinar-room">
        <Check checked={room.questions} onChange={(v) => set('settings.room.questions', v)} label="Viewers can send questions to the team (shown in Conversations, Chat channel)" />
        <Check checked={room.show_counter} onChange={(v) => set('settings.room.show_counter', v)} label="Show the room viewer count. This is always the actual count and cannot be inflated." />
        <Check checked={room.scripted_enabled} onChange={(v) => set('settings.room.scripted_enabled', v)} label="Automatische Chat-Nachrichten zu bestimmten Zeitpunkten einblenden" />
        {room.scripted_enabled && (
          <div className="wb-list">
            <p className="muted small">Each message is marked “Automated message” in the room so it cannot be mistaken for a real viewer's post.</p>
            {room.scripted.map((m: any, i: number) => (
              <div className="wb-line wb-top" key={m.id ?? i}>
                <MomentInput label="Time" value={m.at_s} max={dur} onChange={(s) => set(`settings.room.scripted.${i}.at_s`, s)} />
                <input value={m.name} placeholder="Name" aria-label="Name" style={{ width: 120 }} onChange={(e) => set(`settings.room.scripted.${i}.name`, e.target.value)} />
                <input className="grow" value={m.text} placeholder="Message" aria-label="Message" onChange={(e) => set(`settings.room.scripted.${i}.text`, e.target.value)} />
                <button type="button" className="icon-btn" aria-label="Remove" onClick={() => set('settings.room.scripted', room.scripted.filter((_: any, j: number) => j !== i))}>
                  ✕
                </button>
              </div>
            ))}
            <button type="button" className="btn small secondary" onClick={() => set('settings.room.scripted', [...room.scripted, { id: newId(), at_s: 0, name: 'Team', text: '' }])}>
              + Add message
            </button>
          </div>
        )}
      </Section>

      <Section title="Surveys" hint="A question and answer choices appear in the room at the selected time. Each person can respond once, and results are real.">
        <div className="wb-list">
          {room.polls.map((p: any, i: number) => (
            <div className="card wb-poll" key={p.id ?? i}>
              <div className="wb-line wb-top">
                <MomentInput label="Time" value={p.at_s} max={dur} onChange={(s) => set(`settings.room.polls.${i}.at_s`, s)} />
                <input className="grow" value={p.question} placeholder="Question" aria-label="Question" onChange={(e) => set(`settings.room.polls.${i}.question`, e.target.value)} />
                <button type="button" className="icon-btn" aria-label="Remove survey" onClick={() => set('settings.room.polls', room.polls.filter((_: any, j: number) => j !== i))}>
                  ✕
                </button>
              </div>
              <Field label="Answers (one per line)">
                <Textarea value={(p.options ?? []).join('\n')} rows={3} onChange={(v) => set(`settings.room.polls.${i}.options`, v.split('\n'))} />
              </Field>
              <div className="row">
                <Check checked={p.multiple} onChange={(v) => set(`settings.room.polls.${i}.multiple`, v)} label="Allow multiple answers" />
                <Check checked={p.show_results} onChange={(v) => set(`settings.room.polls.${i}.show_results`, v)} label="Show results after responding" />
              </div>
            </div>
          ))}
          <button type="button" className="btn small secondary" onClick={() => set('settings.room.polls', [...room.polls, { id: newId(), at_s: 0, question: '', options: ['', ''], multiple: false, show_results: true }])}>
            + Add survey
          </button>
        </div>
      </Section>

      <Section title="Quote" tour="webinar-offer" hint="A button appears over the video at the selected time. It can link to a product, form, or URL.">
        <Check checked={offer.enabled} onChange={(v) => set('settings.offer.enabled', v)} label="Show an offer in the room" />
        {offer.enabled && (
          <>
            <div className="grid2">
              <Field label="Show at">
                <MomentInput label="Offer time" value={offer.at_s} max={dur} onChange={(s) => set('settings.offer.at_s', s)} />
              </Field>
              <Field label="Button text">
                <Input value={offer.button_text} onChange={(v) => set('settings.offer.button_text', v)} />
              </Field>
            </div>
            <Field label="Title">
              <Input value={offer.title} onChange={(v) => set('settings.offer.title', v)} />
            </Field>
            <Field label="Description">
              <Textarea value={offer.text} onChange={(v) => set('settings.offer.text', v)} rows={2} />
            </Field>
            <div className="grid2">
              <Field label="Destination">
                <Select value={target.type} onChange={(v) => set('settings.offer.target', v === 'product' ? { type: 'product', product_id: '' } : v === 'form' ? { type: 'form', form_id: '' } : { type: 'url', url: '' })} options={[['product', 'Product (checkout page)'], ['form', 'Form / order form'], ['url', 'Link']]} />
              </Field>
              <Field label={target.type === 'product' ? "Product" : target.type === 'form' ? "Form" : "Address"}>
                {target.type === 'product' && <Select value={target.product_id} placeholder="Choose a product …" onChange={(v) => set('settings.offer.target.product_id', v)} options={(products.data ?? []).map((p: any) => [p.id, p.name] as [string, string])} />}
                {target.type === 'form' && <Select value={target.form_id} placeholder="Choose a form …" onChange={(v) => set('settings.offer.target.form_id', v)} options={(forms.data ?? []).map((f: any) => [f.id, f.name] as [string, string])} />}
                {target.type === 'url' && <Input value={target.url} placeholder="https://…" onChange={(v) => set('settings.offer.target.url', v)} />}
              </Field>
            </div>
            <Field label="Time limit in minutes (0 = none)" hint="The time limit is enforced: after it ends, the button will not work for anyone, including replay viewers.">
              <Input type="number" min={0} value={Math.round((offer.countdown_s ?? 0) / 60)} onChange={(v) => set('settings.offer.countdown_s', Math.max(0, Number(v) || 0) * 60)} />
            </Field>
            <Check checked={offer.show_in_replay} onChange={(v) => set('settings.offer.show_in_replay', v)} label="Show in replay while the time limit is active" />
          </>
        )}
      </Section>

      <Section title="Replay" hint="After the webinar, registered viewers can watch and seek freely. The player is labeled as a replay.">
        <Check checked={form.settings.replay.enabled} onChange={(v) => set('settings.replay.enabled', v)} label="Offer a replay" />
        {form.settings.replay.enabled && (
          <Field label="Available after the webinar for (hours)">
            <Input type="number" min={1} value={form.settings.replay.hours} onChange={(v) => set('settings.replay.hours', Math.max(1, Number(v) || 48))} />
          </Field>
        )}
      </Section>
    </>
  );
}

const UNITS: [string, string, number][] = [
  ['m', "Minutes", 1],
  ['h', "Hours", 60],
  ['d', 'Days', 1440],
];
const split = (min: number): [number, string] => (min && min % 1440 === 0 ? [min / 1440, 'd'] : min && min % 60 === 0 ? [min / 60, 'h'] : [min, 'm']);
const MERGE = '{{contact.first_name|du}} · {{webinar.title}} · {{session.start_text}} · {{session.start_time}} · {{join_url}} · {{ics_url}} · {{cancel_url}} · {{replay_url}} · {{location.name}}';

export function RemindersTab({ form, set }: TabProps) {
  const rem = form.settings.reminders;
  return (
    <>
      <Section title="Confirmation" hint={`Sent immediately after registration with a calendar file (.ics) and personal room link. Placeholders: ${MERGE}`}>
        <Field label="Subject">
          <Input value={rem.confirmation_subject} onChange={(v) => set('settings.reminders.confirmation_subject', v)} />
        </Field>
        <Field label="Text">
          <Textarea value={rem.confirmation_body} rows={10} onChange={(v) => set('settings.reminders.confirmation_body', v)} />
        </Field>
      </Section>
      <Section title="Reminders" tour="webinar-reminders" hint="Each reminder is sent once per registration, and never for a time that has already passed. SMS reminders go only to people who consented to SMS reminders. Do not disturb applies to email and SMS.">
        {rem.items.map((r: any, i: number) => {
          const [n, unit] = split(r.offset_min);
          const put = (patch: Record<string, unknown>) => Object.entries(patch).forEach(([k, v]) => set(`settings.reminders.items.${i}.${k}`, v));
          return (
            <div className="card wb-rem" key={r.key}>
              <div className="wb-line wb-top">
                <b>{r.offset_min === 0 ? 'At start' : 'Before start'}</b>
                <input type="number" min={0} value={n} aria-label="Amount" style={{ width: 80 }} onChange={(e) => put({ offset_min: Math.max(0, Number(e.target.value) || 0) * (UNITS.find((u) => u[0] === unit)?.[2] ?? 1) })} />
                <Select value={unit} onChange={(u) => put({ offset_min: n * (UNITS.find((x) => x[0] === u)?.[2] ?? 1) })} options={UNITS.map(([k, l]) => [k, l] as [string, string])} />
                <Check checked={r.email} onChange={(v) => put({ email: v })} label="E-Mail" />
                <Check checked={r.sms} onChange={(v) => put({ sms: v })} label="SMS" />
                <span className="grow" />
                <button type="button" className="icon-btn" aria-label="Remove reminder" onClick={() => set('settings.reminders.items', rem.items.filter((_: any, j: number) => j !== i))}>
                  ✕
                </button>
              </div>
              <details>
                <summary>View and edit messages</summary>
                <Field label="Subject">
                  <Input value={r.subject} onChange={(v) => put({ subject: v })} />
                </Field>
                <Field label="Email message">
                  <Textarea value={r.body} rows={6} onChange={(v) => put({ body: v })} />
                </Field>
                <Field label="SMS message (up to 320 characters)">
                  <Textarea value={r.sms_text} rows={2} onChange={(v) => put({ sms_text: v })} />
                </Field>
              </details>
            </div>
          );
        })}
        <button
          type="button"
          className="btn small secondary"
          disabled={rem.items.length >= 8}
          onClick={() => {
            const base = rem.items[1] ?? rem.items[0];
            set('settings.reminders.items', [...rem.items, { key: `r${Date.now().toString(36)}`, offset_min: 30, email: true, sms: false, subject: base?.subject ?? '', body: base?.body ?? '', sms_text: base?.sms_text ?? '' }]);
          }}
        >
          + Add reminder
        </button>
      </Section>
    </>
  );
}

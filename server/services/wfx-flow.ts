import { createHash } from 'node:crypto';
import type { App } from '../core/app.js';
import { ymdInTz } from '../core/time.js';
import { id as newId, now } from '../core/util.js';
import { FormatError, addToDate, nextInWindow, parseDate, tzOrDefault, wallClock, fromWall } from './formatters.js';
import { evalConditions, type ActionOutcome } from './workflow-engine.js';
import { readPath, requireText, resolve, toText, tzOf, type ActionDef, type FieldDef } from './wfx-kit.js';
import { toList } from './wfx-data.js';

/**
 * Flow steps: Go-to, "Ziel erreicht → springe", split test A/B/n, loop over a list, drip release, and the waits
 * "bis Bedingung", "Zeitfenster (Geschäftszeiten)", "Datum relativ zu einem Feld" and "auf Antwort warten".
 * Branching steps return where to go on (`goto`, `enter`, `wait_until`) and the engine does it; every jump and every
 * loop is capped, so a wrong workflow cannot run forever.
 */

export const HARD_MAX_JUMPS = 100;
export const HARD_MAX_LOOP_ITEMS = 500;
export const MAX_VARIANTS = 5;

const CONDITIONS: FieldDef[] = [
  { key: 'conditions', label: 'Conditions', type: 'conditions', help: 'Compare fields (contact.…, event.…, var.…) or enter an expression below.' },
  { key: 'expression', label: 'Or expression', type: 'code', placeholder: 'contact.custom.budget > 1000 && "vip" in contact.tags' },
];

const intervalMs = (amount: unknown, unit: unknown): number => {
  const n = Math.max(0, Number(amount) || 0);
  return n * (unit === 'days' ? 864e5 : unit === 'hours' ? 36e5 : 6e4);
};

/** Picks a variant index by weight; `r` is a number in [0, 1). */
export function pickVariant(weights: number[], r: number): number {
  const w = weights.map((x) => (Number.isFinite(x) && x > 0 ? x : 0));
  const total = w.reduce((a, b) => a + b, 0);
  if (!total) return Math.min(weights.length - 1, Math.floor(r * weights.length));
  let acc = 0;
  for (let i = 0; i < w.length; i++) {
    acc += w[i] / total;
    if (r < acc) return i;
  }
  return w.length - 1;
}

/** A stable number in [0, 1) from a text (the same contact gets the same split-test path every time). */
export function stableRandom(key: string): number {
  const h = createHash('sha256').update(key).digest();
  return h.readUIntBE(0, 6) / 2 ** 48;
}

/** The earliest slot of a drip with room left, or a new one `interval` after the last (never in the past). */
export function dripSlot(last: { slot_at: string; used: number } | undefined, batch: number, intervalMillis: number, nowMs: number): { slot: number; fresh: boolean } {
  if (last) {
    const t = Date.parse(last.slot_at);
    if (last.used < batch && (t > nowMs || t + intervalMillis > nowMs)) return { slot: t, fresh: false };
    return { slot: Math.max(t + intervalMillis, nowMs), fresh: true };
  }
  return { slot: nowMs, fresh: true };
}

export function flowActions(app: App): ActionDef[] {
  const db = app.db;
  const defs: ActionDef[] = [];
  const add = (d: ActionDef) => defs.push(d);
  const nowMs = () => (app.services.wfxNow ? Number(app.services.wfxNow()) : Date.now());
  const gate = (step: any, vars: Record<string, any>) => evalConditions({ id: step.id, type: step.type, conditions: step.conditions, match: step.match, expression: step.expression }, vars);
  const hasCondition = (step: any) => (Array.isArray(step.conditions) && step.conditions.some((c: any) => c?.field)) || !!String(step.expression ?? '').trim();
  const stepName = (fc: { find: (id: string) => (number | string)[] | null }, target: string) => {
    const c = fc.find(target);
    return c ? `Step ${c.filter((x): x is number => typeof x === 'number').map((x) => x + 1).join('.')}` : target;
  };

  /** Counts a jump at this step; null once the limit is used up (the flow then simply goes on). */
  const jumpCount = (run: any, stepId: string, max: number): { n: number; vars: Record<string, unknown> } | null => {
    const jumps = { ...(run.vars._jumps ?? {}) } as Record<string, number>;
    const n = (jumps[stepId] ?? 0) + 1;
    if (n > max) return null;
    jumps[stepId] = n;
    return { n, vars: { _jumps: jumps } };
  };
  const capJumps = (step: any) => Math.min(HARD_MAX_JUMPS, Math.max(1, Math.floor(Number(step.max_jumps) || 10)));

  // --- go to --------------------------------------------------------------------------------------
  add({
    meta: {
      type: 'goto',
      label: "Go to step",
      category: 'flow',
      icon: 'move',
      summary: 'Jump to another step in the workflow, optionally when a condition is met.',
      doc: 'Use this to repeat a step (for example, check again after three days) or skip ahead. The target can be any workflow step, including one inside an If / else branch. Jumps are limited: after the configured number of jumps (up to 100), the workflow continues normally. Each run also has a total step limit to prevent infinite loops.',
      keywords: 'goto jump springen schleife wiederholen',
      pure: true,
      fields: [
        { key: 'target', label: 'Go to step', type: 'step', required: true },
        { key: 'max_jumps', label: 'Maximum jumps', type: 'number', default: 10, help: 'The workflow continues normally after this limit (maximum 100).' },
        ...CONDITIONS.map((f) => ({ ...f, label: f.key === 'conditions' ? 'Jump only when…' : f.label })),
      ],
      sample: { target: '', max_jumps: 3 },
    },
    run: (run, step, vars, fc) => {
      const target = requireText(step.target, 'Target step');
      if (hasCondition(step) && !gate(step, vars)) return { result: 'Condition not met; no jump' };
      if (!fc.find(target)) throw new Error("Jump target not found; please choose the step again");
      const j = jumpCount(run, step.id, capJumps(step));
      if (!j) return { result: `Jump limit reached (${capJumps(step)}); no more jumps, workflow continues` };
      return { result: `Jump to ${stepName(fc, target)} (jump ${j.n})`, goto: target, vars: j.vars };
    },
  });

  add({
    meta: {
      type: 'goal_jump',
      label: "Goal reached → jump",
      category: 'flow',
      icon: 'goal',
      summary: 'Check whether a goal was reached. If so, jump to a step or end the workflow; otherwise continue.',
      doc: 'Like “Goal reached → end,” with a choice of what happens next. When the goal is reached (for example, the “appointment-booked” tag or a paid invoice), jump to a step such as a thank-you email or end the workflow. If the goal has not been reached, continue to the next step. Reaching the goal counts as a success in split-test results.',
      keywords: 'goal ziel conversion erreicht',
      pure: true,
      fields: [
        ...CONDITIONS.map((f) => ({ ...f, label: f.key === 'conditions' ? 'Goal reached when…' : f.label })),
        { key: 'on_reached', label: 'When reached', type: 'select', options: [['goto', 'Go to step'], ['end', 'End workflow']], default: 'goto' },
        { key: 'target', label: 'Go to step', type: 'step', showIf: { field: 'on_reached', in: ['goto'] } },
        { key: 'max_jumps', label: 'Maximum jumps', type: 'number', default: 10, showIf: { field: 'on_reached', in: ['goto'] } },
      ],
      sample: { conditions: [{ field: 'tag', op: 'has', value: 'appointment-booked' }], on_reached: 'end' },
    },
    run: (run, step, vars, fc) => {
      if (!hasCondition(step)) throw new Error("Please give a condition for the target");
      if (!gate(step, vars)) return { result: 'Goal not reached yet' };
      if (step.on_reached === 'end') return { result: 'Goal reached → end', end: true };
      const target = requireText(step.target, 'Target step');
      if (!fc.find(target)) throw new Error("Jump target not found; please choose the step again");
      const j = jumpCount(run, step.id, capJumps(step));
      if (!j) return { result: `Goal reached; jump limit (${capJumps(step)}) used, workflow continues` };
      return { result: `Goal reached → ${stepName(fc, target)}`, goto: target, vars: j.vars };
    },
  });

  // --- split test ---------------------------------------------------------------------------------
  add({
    meta: {
      type: 'split_test',
      label: "Split test (A/B/n)",
      category: 'flow',
      icon: 'branch',
      summary: 'Assign contacts to up to five weighted paths and compare their performance.',
      doc: 'Each contact is randomly assigned to a path according to its percentage weight (for example, 50/50 or 70/20/10). With “Keep the same path,” a returning contact stays on the same path. Each path has its own steps, and the workflow joins them afterward. The variable {{var.<name>}} contains the path name. View assignments, running and completed contacts, and reached goals per path under “Run history → Split tests.”',
      keywords: 'ab test split variant experiment',
      pure: true,
      container: true,
      fields: [
        { key: 'name', label: "Test name", type: 'text', placeholder: 'Subject line test' },
        { key: 'var_name', label: 'Path name variable', type: 'text', default: 'split' },
        { key: 'sticky', label: 'Keep the same path for each contact', type: 'bool', default: true },
        {
          key: 'variants',
          label: 'Paths',
          type: 'rows',
          addLabel: '+ Path',
          rows: [{ key: 'name', label: 'Name', type: 'text' }, { key: 'weight', label: 'Weight %', type: 'number', default: 50 }],
        },
      ],
      sample: { name: 'Subject line test', variants: [{ name: 'A', weight: 50 }, { name: 'B', weight: 50 }], sticky: true },
    },
    run: (run, step, _vars, fc) => {
      const variants: { name: string; weight: number }[] = (Array.isArray(step.variants) ? step.variants : []).slice(0, MAX_VARIANTS).map((v: any, i: number) => ({ name: String(v?.name || String.fromCharCode(65 + i)).slice(0, 40), weight: Math.max(0, Number(v?.weight) || 0) }));
      if (variants.length < 2) throw new Error("A split test needs at least two paths");
      const store = { ...(run.vars._split ?? {}) } as Record<string, number>;
      let index = store[step.id];
      if (index === undefined || index >= variants.length) {
        const prior = !fc.dry && step.sticky !== false ? db.get<{ variant: number }>('SELECT variant FROM wfx_split WHERE workflow_id = ? AND step_id = ? AND contact_id = ? ORDER BY created_at DESC LIMIT 1', run.workflow_id, step.id, run.contact_id) : undefined;
        const rnd: () => number = app.services.wfxRandom ?? Math.random;
        index = prior && prior.variant < variants.length ? prior.variant : pickVariant(variants.map((v) => v.weight), step.sticky !== false && !fc.dry ? stableRandom(`${run.workflow_id}:${step.id}:${run.contact_id}`) : rnd());
        store[step.id] = index;
        if (!fc.dry) db.run('INSERT OR IGNORE INTO wfx_split (id, workflow_id, step_id, run_id, contact_id, variant, name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', newId(), run.workflow_id, step.id, run.id, run.contact_id, index, variants[index].name, now());
      }
      const total = variants.reduce((a, v) => a + v.weight, 0) || 1;
      const varName = /^[A-Za-z_]\w{0,40}$/.test(String(step.var_name ?? '')) ? String(step.var_name) : 'split';
      return { result: `Path ${variants[index].name} (${Math.round((variants[index].weight / total) * 100)}%)`, enter: `b${index}`, vars: { [varName]: variants[index].name, _split: store }, output: { variant: variants[index].name, index } };
    },
  });

  // --- loop ---------------------------------------------------------------------------------------
  add({
    meta: {
      type: 'loop',
      label: "Loop (for each item)",
      category: 'flow',
      icon: 'repeat',
      summary: 'Run the steps inside this container once for each item in a list, with a fixed upper limit.',
      doc: 'Provide a list as a variable ({{var.items}}), JSON ({{event.payload.lines}}), or text with one item per line. Inside the loop, {{var.item}} contains the current item and {{var.index}} its zero-based position; both variable names can be changed. For safety, the loop processes at most 100 items by default (up to 500 if configured). The list is captured when the loop starts, and the workflow step limit also applies to each iteration.',
      keywords: 'loop for each schleife iteration array liste',
      pure: true,
      container: true,
      fields: [
        { key: 'items', label: "List", type: 'text', placeholder: '{{var.items}}', required: true },
        { key: 'item_var', label: 'Item variable', type: 'text', default: 'item' },
        { key: 'index_var', label: 'Index variable', type: 'text', default: 'index' },
        { key: 'max_items', label: 'Maximum items', type: 'number', default: 100, help: 'The maximum is 500 items.' },
      ],
      provides: ['var.item', 'var.index'],
      sample: { items: '{{var.items}}', item_var: 'item', max_items: 50 },
    },
    run: (run, step, vars) => {
      if (!Array.isArray(step.each) || !step.each.length) return { result: 'Loop has no steps; skipped' };
      const itemVar = /^[A-Za-z_]\w{0,40}$/.test(String(step.item_var ?? '')) ? String(step.item_var) : 'item';
      const indexVar = /^[A-Za-z_]\w{0,40}$/.test(String(step.index_var ?? '')) ? String(step.index_var) : 'index';
      const loops = { ...(run.vars._loops ?? {}) } as Record<string, { i: number; items: unknown[] }>;
      let st = loops[step.id];
      if (!st) {
        const cap = Math.min(HARD_MAX_LOOP_ITEMS, Math.max(1, Math.floor(Number(step.max_items) || 100)));
        const all = toList(resolve(step.items, vars, { json: true }));
        if (JSON.stringify(all.slice(0, cap)).length > 100_000) throw new Error("The list is too large (over 100 KB)");
        st = { i: 0, items: all.slice(0, cap) };
        if (!st.items.length) return { result: 'List is empty; skipped' };
        loops[step.id] = st;
        const out: ActionOutcome = { result: `Item 1 of ${st.items.length}${all.length > cap ? ` (list truncated to ${cap} of ${all.length} items)` : ''}`, enter: 'each', vars: { [itemVar]: st.items[0], [indexVar]: 0, _loops: loops }, output: st.items[0] };
        return out;
      }
      const next = { ...st, i: st.i + 1 };
      if (next.i >= next.items.length) {
        delete loops[step.id];
        return { result: `Loop finished (${next.items.length} items)`, vars: { _loops: loops } };
      }
      loops[step.id] = next;
      return { result: `Item ${next.i + 1} of ${next.items.length}`, enter: 'each', vars: { [itemVar]: next.items[next.i], [indexVar]: next.i, _loops: loops }, output: next.items[next.i] };
    },
  });

  // --- drip ---------------------------------------------------------------------------------------
  add({
    meta: {
      type: 'drip',
      label: "Drip release",
      category: 'flow',
      icon: 'pause',
      summary: 'Release a limited number of contacts during each time period.',
      doc: 'For example, release 20 contacts per hour. Each contact is assigned to a time slot; if it is full, the contact waits for the next slot. This prevents a sales team from receiving 500 leads at once and reduces load on the mail server. When capacity is available, contacts continue immediately.',
      keywords: 'drip batch throttle rate limit freigabe',
      fields: [
        { key: 'batch_size', label: 'Contacts per period', type: 'number', default: 10, required: true },
        { key: 'every', label: "Period", type: 'number', default: 1 },
        { key: 'unit', label: 'Unit', type: 'select', options: [['minutes', 'Minutes'], ['hours', 'Hours'], ['days', 'Days']], default: 'hours' },
      ],
      sample: { batch_size: 20, every: 1, unit: 'hours' },
    },
    run: (run, step, _vars, fc) => {
      const batch = Math.min(100_000, Math.max(1, Math.floor(Number(step.batch_size) || 10)));
      const ms = Math.max(60_000, intervalMs(step.every ?? 1, step.unit ?? 'hours'));
      const t = nowMs();
      let slot = t;
      if (!fc.dry) {
        db.tx(() => {
          const last = db.get<{ slot_at: string; used: number }>('SELECT slot_at, used FROM wfx_drip WHERE workflow_id = ? AND step_id = ? ORDER BY slot_at DESC LIMIT 1', run.workflow_id, step.id);
          const d = dripSlot(last, batch, ms, t);
          slot = d.slot;
          const at = new Date(slot).toISOString();
          if (d.fresh) db.run('INSERT OR REPLACE INTO wfx_drip (workflow_id, step_id, slot_at, used) VALUES (?, ?, ?, 1)', run.workflow_id, step.id, at);
          else db.run('UPDATE wfx_drip SET used = used + 1 WHERE workflow_id = ? AND step_id = ? AND slot_at = ?', run.workflow_id, step.id, at);
          db.run('DELETE FROM wfx_drip WHERE workflow_id = ? AND step_id = ? AND slot_at < ?', run.workflow_id, step.id, new Date(t - 7 * 864e5).toISOString());
        });
      }
      return slot > t ? { result: `Waiting until ${new Date(slot).toISOString()} (release groups of ${batch})`, wait_until: new Date(slot).toISOString(), output: { slot: new Date(slot).toISOString() } } : { result: 'Released immediately' };
    },
  });

  // --- waits --------------------------------------------------------------------------------------
  const timeoutMs = (step: any) => (Number(step.timeout_amount) > 0 ? intervalMs(step.timeout_amount, step.timeout_unit ?? 'hours') : 0);
  const waitState = (run: any, stepId: string) => ({ ...(run.vars._waits ?? {}) }) as Record<string, string>;

  add({
    meta: {
      type: 'wait_until',
      label: "Wait until condition",
      category: 'flow',
      icon: 'wait',
      summary: 'Wait until a field or condition is true, with an optional time limit.',
      doc: 'Check at regular intervals (15 minutes by default) whether the condition is true, for example, the “paid” tag is set or the status field is “ready.” Continue immediately when it becomes true. When a time limit is set, choose whether to continue, end the workflow, or jump to a step after it expires. The time limit starts when this step is first reached.',
      keywords: 'wait until warten bedingung feld polling',
      pure: true,
      fields: [
        ...CONDITIONS.map((f) => ({ ...f, label: f.key === 'conditions' ? 'Continue when…' : f.label })),
        { key: 'check_every', label: 'Check every … minutes', type: 'number', default: 15 },
        { key: 'timeout_amount', label: 'Time limit (blank = unlimited)', type: 'number' },
        { key: 'timeout_unit', label: 'Unit', type: 'select', options: [['minutes', 'Minutes'], ['hours', 'Hours'], ['days', 'Days']], default: 'days' },
        { key: 'on_timeout', label: 'When the time limit expires', type: 'select', options: [['continue', 'Continue'], ['end', 'End workflow'], ['goto', 'Go to step']], default: 'continue' },
        { key: 'timeout_target', label: 'Go to step', type: 'step', showIf: { field: 'on_timeout', in: ['goto'] } },
      ],
      sample: { conditions: [{ field: 'tag', op: 'has', value: 'paid' }], check_every: 30, timeout_amount: 7, timeout_unit: 'days', on_timeout: 'end' },
    },
    run: (run, step, vars, fc) => {
      if (!hasCondition(step)) throw new Error("Please give a condition");
      const states = waitState(run, step.id);
      const clear = () => {
        const { [step.id]: _drop, ...rest } = states;
        return { _waits: rest };
      };
      if (gate(step, vars)) return { result: 'Condition met', vars: clear() };
      const t = nowMs();
      const since = states[step.id] ? Date.parse(states[step.id]) : t;
      const limit = timeoutMs(step);
      if (limit && t - since >= limit) {
        if (step.on_timeout === 'end') return { result: 'Time limit reached → end', end: true, vars: clear() };
        if (step.on_timeout === 'goto' && step.timeout_target && fc.find(String(step.timeout_target))) return { result: 'Time limit reached → jump', goto: String(step.timeout_target), vars: clear() };
        return { result: 'Time limit reached; continuing', vars: clear() };
      }
      const every = Math.max(1, Math.floor(Number(step.check_every) || 15)) * 60_000;
      let next = t + every;
      if (limit) next = Math.min(next, since + limit);
      return { result: `Condition not met; checking again at ${new Date(next).toISOString()}`, wait_until: new Date(Math.max(next, t + 1000)).toISOString(), stay: true, vars: { _waits: { ...states, [step.id]: states[step.id] ?? new Date(since).toISOString() } } };
    },
  });

  add({
    meta: {
      type: 'wait_window',
      label: "Wait for time window",
      category: 'flow',
      icon: 'schedule',
      summary: 'Continue only on selected days and times, such as business hours.',
      doc: 'If the current time is inside the window (allowed weekdays and start/end times in the sub-account time zone), continue immediately. Otherwise, wait until the next window starts. Skip holidays listed one per line in YYYY-MM-DD format. Daylight-saving safe: 09:00 remains 09:00 local time.',
      keywords: 'business hours geschäftszeiten window zeitfenster öffnungszeiten',
      pure: true,
      fields: [
        { key: 'days', label: 'Days', type: 'weekdays', default: ['mon', 'tue', 'wed', 'thu', 'fri'] },
        { key: 'from', label: "From", type: 'time', default: '09:00' },
        { key: 'to', label: 'To', type: 'time', default: '17:00' },
        { key: 'holidays', label: 'Holidays (one YYYY-MM-DD date per line)', type: 'textarea' },
        { key: 'tz', label: 'Time zone', type: 'tz', help: 'Blank = sub-account time zone.' },
      ],
      sample: { days: ['mon', 'tue', 'wed', 'thu', 'fri'], from: '09:00', to: '17:00' },
    },
    run: (run, step) => {
      const tz = tzOrDefault(step.tz || tzOf(app, run.location_id));
      let at: Date | null;
      try {
        at = nextInWindow(new Date(nowMs()), { days: Array.isArray(step.days) ? step.days : undefined, from: step.from || '09:00', to: step.to || '17:00', holidays: String(step.holidays ?? '').split(/[\s,;]+/).filter(Boolean) }, tz);
      } catch (e) {
        if (e instanceof FormatError) throw new Error(e.message);
        throw e;
      }
      if (!at) throw new Error("There is no allowed day in the time window in the next 8 weeks");
      if (at.getTime() <= nowMs()) return { result: 'Inside the time window; continuing' };
      return { result: `Waiting for the next time window: ${at.toISOString()}`, wait_until: at.toISOString() };
    },
  });

  add({
    meta: {
      type: 'wait_date',
      label: "Wait until date (relative)",
      category: 'flow',
      icon: 'calendars',
      summary: 'Wait until a date from a field, such as three days before a birthday at 09:00.',
      doc: 'Use a date from a contact (date_of_birth, custom.contract_end), an event (event.appointment.start_at), or a variable. Set an offset before or after the date in minutes, hours, days, weeks, months, or business days, and optionally set a time. “Repeat yearly” uses the next anniversary (February 29 becomes February 28 in non-leap years). Times use the sub-account time zone and adjust for daylight saving. If the target time has already passed, continue immediately, or wait until the next anniversary when yearly repeat is enabled.',
      keywords: 'wait date datum geburtstag anniversary relativ termin',
      pure: true,
      fields: [
        { key: 'field', label: 'Date field', type: 'text', default: 'date_of_birth', placeholder: 'date_of_birth · custom.contract_end · event.appointment.start_at · var.date', required: true },
        { key: 'direction', label: 'Offset', type: 'select', options: [['before', 'Before'], ['after', 'After']], default: 'before' },
        { key: 'amount', label: 'Amount', type: 'number', default: 3 },
        { key: 'unit', label: 'Unit', type: 'select', options: [['days', 'Days'], ['weeks', 'Weeks'], ['months', 'Months'], ['business_days', 'Business days'], ['hours', 'Hours'], ['minutes', 'Minutes']], default: 'days' },
        { key: 'time', label: 'Time (HH:mm)', type: 'time', default: '09:00', help: 'Blank = time from the date (09:00 for date-only values).' },
        { key: 'yearly', label: 'Repeat every year (anniversary)', type: 'bool' },
        { key: 'if_missing', label: 'If the date is missing', type: 'select', options: [['continue', 'Continue'], ['end', 'End workflow'], ['error', 'Error']], default: 'continue' },
      ],
      sample: { field: 'date_of_birth', direction: 'before', amount: 3, unit: 'days', time: '09:00', yearly: true },
    },
    run: (run, step, vars) => {
      const tz = tzOf(app, run.location_id);
      const raw = readPath(vars, requireText(step.field, "Date field"));
      const base = parseDate(raw, tz);
      if (!base) {
        if (step.if_missing === 'end') return { result: 'No date; workflow ended', end: true };
        if (step.if_missing === 'error') throw new Error(`No date in ${step.field}`);
        return { result: `No date in ${step.field}; continuing` };
      }
      const dateOnly = /^\d{4}-\d{2}-\d{2}$|^\d{1,2}\.\d{1,2}\.\d{4}$/.test(toText(raw).trim());
      const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(step.time ?? '')) ? String(step.time) : dateOnly ? '09:00' : '';
      const sign = step.direction === 'after' ? 1 : -1;
      const amount = Math.abs(Number(step.amount) || 0) * sign;
      const unit = String(step.unit ?? 'days');
      const at = (d: Date) => {
        let t = d;
        if (time) {
          const w = wallClock(t, tz);
          const [h, m] = time.split(':').map(Number);
          t = fromWall({ ...w, h, mi: m, s: 0 }, tz);
        }
        return addToDate(t, amount, unit, tz);
      };
      const t0 = new Date(nowMs());
      let target: Date;
      if (step.yearly) {
        const w = wallClock(base, tz);
        const year = Number(ymdInTz(t0, tz).slice(0, 4));
        let found: Date | null = null;
        for (const y of [year - 1, year, year + 1, year + 2]) {
          const day = w.mo === 2 && w.d === 29 && !((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 28 : w.d;
          const cand = at(fromWall({ ...w, y, d: day }, tz));
          if (cand > t0) {
            found = cand;
            break;
          }
        }
        target = found ?? at(base);
      } else target = at(base);
      if (target <= t0) return { result: `${target.toISOString()} is in the past; continuing` };
      return { result: `Waiting until ${target.toISOString()}`, wait_until: target.toISOString(), output: { at: target.toISOString() } };
    },
  });

  add({
    meta: {
      type: 'wait_reply',
      label: "Wait for reply",
      category: 'flow',
      icon: 'conversations',
      summary: 'Wait for the contact to reply or until a time limit expires.',
      doc: 'Check at regular intervals (five minutes by default) for a message received after this step started. You can limit the check to one channel. The result is stored as true or false in {{var.replied}}. Example: wait two days for a reply, then send a follow-up email if var.replied is false.',
      keywords: 'reply antwort warten nachfassen follow-up',
      fields: [
        { key: 'channel', label: 'Channel', type: 'select', options: [['', 'Any channel'], ['email', 'Email'], ['sms', 'SMS'], ['whatsapp', 'WhatsApp'], ['chat', 'Live chat'], ['telegram', 'Telegram']] },
        { key: 'timeout_amount', label: 'Maximum wait', type: 'number', default: 2 },
        { key: 'timeout_unit', label: 'Unit', type: 'select', options: [['minutes', 'Minutes'], ['hours', 'Hours'], ['days', 'Days']], default: 'days' },
        { key: 'check_every', label: 'Check every … minutes', type: 'number', default: 5 },
        { key: 'on_reply', label: 'When a reply arrives', type: 'select', options: [['continue', 'Continue'], ['end', 'End workflow']], default: 'continue' },
      ],
      provides: ['var.replied'],
      sample: { timeout_amount: 2, timeout_unit: 'days' },
    },
    run: (run, step, _vars, fc) => {
      const states = waitState(run, step.id);
      const t = nowMs();
      const since = states[step.id] ?? new Date(t).toISOString();
      const clear = () => {
        const { [step.id]: _d, ...rest } = states;
        return rest;
      };
      const hit = fc.dry ? undefined : db.get('SELECT id FROM messages WHERE contact_id = ? AND location_id = ? AND direction = ? AND created_at > ?' + (step.channel ? ' AND channel = ?' : '') + ' LIMIT 1', run.contact_id, run.location_id, 'in', since, ...(step.channel ? [String(step.channel)] : []));
      if (hit) return { result: 'Reply received', vars: { replied: true, _waits: clear() }, ...(step.on_reply === 'end' ? { end: true } : {}) };
      const limit = intervalMs(step.timeout_amount ?? 2, step.timeout_unit ?? 'days');
      if (limit && t - Date.parse(since) >= limit) return { result: 'No reply before the time limit', vars: { replied: false, _waits: clear() } };
      const every = Math.max(1, Math.floor(Number(step.check_every) || 5)) * 60_000;
      const next = Math.min(t + every, limit ? Date.parse(since) + limit : t + every);
      return { result: `Waiting for a reply (until ${new Date(Date.parse(since) + limit).toISOString()})`, wait_until: new Date(Math.max(next, t + 1000)).toISOString(), stay: true, vars: { replied: false, _waits: { ...states, [step.id]: since } } };
    },
  });

  return defs;
}

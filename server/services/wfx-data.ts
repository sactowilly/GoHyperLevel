import type { App } from '../core/app.js';
import { parseJson } from '../core/db.js';
import { lookup } from '../core/template.js';
import { normalizeEmail, normalizePhone } from '../core/util.js';
import { evaluate, ExprError } from './expr.js';
import { DATE_OPS, DATE_UNITS, FormatError, NUMBER_OPS, TEXT_OPS, dateOp, numberOp, parseNumber, textOp, tzOrDefault } from './formatters.js';
import { upsertContact } from './contacts.js';
import type { ActionOutcome } from './workflow-engine.js';
import { assign, describeTarget, preview, readPath, requireText, resolve, rowsOf, text, toText, tzOf, type ActionDef, type FieldDef } from './wfx-kit.js';

/**
 * Data steps: run variables, text/number/date formatting, math, copying and bulk-setting fields, lists, JSON,
 * value maps, random picks, the sandboxed "Code" step, and finding contacts and deals. Nothing here sends or calls
 * anything: results go to run variables (`{{var.name}}`) or contact fields.
 */

const TARGET: FieldDef = { key: 'save_to', label: 'Save result to', type: 'target', default: 'var.result', help: 'A variable (for example, var.total → {{var.total}} in later steps) or a contact field.' };
const opts = (o: Record<string, string>): [string, string][] => Object.entries(o);

function fail(e: unknown): never {
  if (e instanceof FormatError || e instanceof ExprError) throw new Error(e.message);
  throw e;
}

/** A list from a value: lists stay, JSON text is read, other text is split at line breaks (or commas). */
export function toList(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  if (v === null || v === undefined || v === '') return [];
  if (typeof v === 'object') return Object.entries(v as object).map(([key, value]) => ({ key, value }));
  const s = String(v).trim();
  if (/^\[/.test(s)) {
    try {
      const j = JSON.parse(s);
      if (Array.isArray(j)) return j;
    } catch {
      /* plain text */
    }
  }
  return (s.includes('\n') ? s.split(/\r?\n/) : s.split(',')).map((x) => x.trim()).filter(Boolean);
}

const contactRow = (c: any) => ({ id: c.id, first_name: c.first_name, last_name: c.last_name, name: [c.first_name, c.last_name].filter(Boolean).join(' '), email: c.email, phone: c.phone, company: c.company, tags: c.tags ?? [], custom: c.custom ?? {}, created_at: c.created_at });

export function dataActions(app: App): ActionDef[] {
  const db = app.db;
  const defs: ActionDef[] = [];
  const add = (d: ActionDef) => defs.push(d);

  // --- variables ----------------------------------------------------------------------------------
  add({
    meta: {
      type: 'set_variable',
      label: "Set variables",
      category: 'data',
      icon: 'braces',
      summary: 'Stores values for the rest of this contact run ({{var.name}}).',
      doc: 'Variables are available only during this contact run and persist through waits. Values may contain placeholders (for example, {{contact.custom.budget}}). Choose Number or List/JSON to convert a value. Later steps can read it as {{var.name}} or use var.name in conditions.',
      keywords: 'variable save store',
      pure: true,
      fields: [
        {
          key: 'rows',
          label: "Variables",
          type: 'rows',
          addLabel: '+ Variable',
          rows: [
            { key: 'name', label: 'Name', type: 'text', placeholder: 'total' },
            { key: 'value', label: "Value", type: 'text', placeholder: '{{contact.custom.budget}}' },
            { key: 'type', label: 'Type', type: 'select', options: [['text', 'Text'], ['number', 'Number'], ['bool', 'Yes/No'], ['json', 'List/JSON']], default: 'text' },
          ],
        },
      ],
      sample: { rows: [{ name: 'budget', value: '{{contact.custom.budget}}', type: 'number' }] },
    },
    run: (_run, step, vars) => {
      const rows = rowsOf<{ name: string; value: string; type?: string }>(step.rows, ['name']);
      if (!rows.length) throw new Error("No variable given");
      const out: ActionOutcome = { result: '' };
      for (const r of rows) {
        const name = String(r.name).trim().replace(/^var\./, '');
        let v: unknown = resolve(r.value, vars, { json: r.type === 'json' });
        if (r.type === 'number') {
          v = parseNumber(v);
          if (Number.isNaN(v as number)) throw new Error(`“${name}”: “${preview(r.value, 30)}” is not a number`);
        } else if (r.type === 'bool') v = typeof v === 'boolean' ? v : /^(1|true|ja|yes|an|on)$/i.test(toText(v).trim());
        else if (r.type === 'json' && typeof v === 'string') {
          try {
            v = JSON.parse(v);
          } catch {
            throw new Error(`“${name}”: not valid JSON`);
          }
        } else if (r.type !== 'json' && typeof v !== 'string' && v !== null && typeof v === 'object') v = toText(v);
        assign(out, `var.${name}`, v);
      }
      out.result = `Variables set: ${Object.keys(out.vars ?? {}).join(', ')}`;
      out.output = out.vars;
      return out;
    },
  });

  // --- formatter: text ----------------------------------------------------------------------------
  add({
    meta: {
      type: 'format_text',
      label: "Format text",
      category: 'data',
      icon: 'text',
      summary: 'Change case, replace, split, extract, truncate, normalize phone numbers, and more.',
      doc: 'Applies a text operation to a value and saves the result. Split returns a list (or one item when the second field gives an index). Extract uses a regular expression and returns capture group 1 when present; unsafe patterns with nested repetition are rejected. Example: input {{contact.phone}}, operation Normalize phone number → +1…',
      keywords: 'formatter upper lower trim replace split extract regex',
      pure: true,
      fields: [
        { key: 'op', label: "Action", type: 'select', options: opts(TEXT_OPS), default: 'trim', required: true },
        { key: 'input', label: 'Text', type: 'text', default: '{{contact.first_name}}', help: 'Placeholders are supported.' },
        { key: 'arg1', label: 'Value 1', type: 'text', help: 'Depends on the operation: search text, pattern, separator, count, length, text to append, and more.', showIf: { field: 'op', in: ['replace', 'regex_replace', 'split', 'extract', 'substring', 'left', 'right', 'truncate', 'pad_left', 'pad_right', 'prepend', 'append', 'default', 'phone', 'repeat'] } },
        { key: 'arg2', label: 'Value 2', type: 'text', help: 'Replacement / index (split) / group (extract) / length (substring) / padding character / suffix', showIf: { field: 'op', in: ['replace', 'regex_replace', 'split', 'extract', 'substring', 'truncate', 'pad_left', 'pad_right'] } },
        TARGET,
      ],
      sample: { op: 'phone', input: '{{contact.phone}}', save_to: 'phone' },
    },
    run: (_run, step, vars) => {
      try {
        const v = textOp(String(step.op ?? 'trim'), resolve(step.input, vars), text(step.arg1, vars), text(step.arg2, vars));
        const out = assign({ result: '' }, step.save_to, Array.isArray(v) ? v : typeof v === 'number' ? v : v);
        out.result = `${describeTarget(step.save_to)} = ${preview(v)}`;
        out.output = v;
        return out;
      } catch (e) {
        return fail(e);
      }
    },
  });

  // --- formatter: number --------------------------------------------------------------------------
  add({
    meta: {
      type: 'format_number',
      label: "Format number",
      category: 'data',
      icon: 'hash',
      summary: 'Round, format as currency or percent, and convert text to a number.',
      doc: 'Reads numbers in common formats such as 1,234.56 and returns a formatted value. Currency formatting uses the selected currency. Supports standard, floor, and ceiling rounding with configurable decimal places.',
      keywords: 'number format currency round percent',
      pure: true,
      fields: [
        { key: 'op', label: "Action", type: 'select', options: opts(NUMBER_OPS), default: 'round', required: true },
        { key: 'input', label: 'Number', type: 'text', default: '{{contact.custom.amount}}' },
        { key: 'digits', label: 'Decimal places', type: 'number', default: 2, showIf: { field: 'op', in: ['round', 'floor', 'ceil', 'format', 'percent', 'fixed'] } },
        { key: 'locale', label: 'Number format', type: 'select', options: [['en-US', '1,234.56 (United States)'], ['en-GB', '1,234.56 (United Kingdom)'], ['de-CH', '1’234.56 (Switzerland)'], ['fr-FR', '1 234,56 (France)']], default: 'en-US', showIf: { field: 'op', in: ['format', 'currency', 'percent'] } },
        { key: 'currency', label: "Currency", type: 'text', default: 'EUR', placeholder: 'EUR', showIf: { field: 'op', in: ['currency'] } },
        { key: 'min', label: 'Minimum', type: 'number', showIf: { field: 'op', in: ['clamp'] } },
        { key: 'max', label: 'Maximum', type: 'number', showIf: { field: 'op', in: ['clamp'] } },
        { key: 'width', label: 'Width', type: 'number', default: 3, showIf: { field: 'op', in: ['pad'] } },
        TARGET,
      ],
      sample: { op: 'currency', input: '{{contact.custom.amount}}', currency: 'EUR', save_to: 'var.amount_text' },
    },
    run: (_run, step, vars) => {
      try {
        const o = { digits: step.digits === '' || step.digits === undefined ? undefined : Number(step.digits), locale: step.locale, currency: step.currency, min: step.min === '' ? undefined : Number(step.min), max: step.max === '' ? undefined : Number(step.max), width: step.width === '' ? undefined : Number(step.width) };
        const v = numberOp(String(step.op ?? 'round'), resolve(step.input, vars), o);
        const out = assign({ result: '' }, step.save_to, v);
        out.result = `${describeTarget(step.save_to)} = ${preview(v)}`;
        out.output = v;
        return out;
      } catch (e) {
        return fail(e);
      }
    },
  });

  // --- formatter: date ----------------------------------------------------------------------------
  add({
    meta: {
      type: 'format_date',
      label: "Date / time",
      category: 'data',
      icon: 'schedule',
      summary: 'Add, subtract, format, use business days and time zones, and calculate differences and age.',
      doc: 'Works with dates and times in the sub-account time zone (or a selected zone). Days, weeks, months, years, and business days preserve the wall-clock time: “+1 day” at noon stays at noon, including daylight-saving transitions. Minutes and hours represent elapsed time. Month-end dates are clamped (Jan 31 + 1 month = Feb 28 or 29). Inputs may use ISO, MM/DD/YYYY (with or without a time), “now”, or “today”. Formatting patterns include YYYY-MM-DD HH:mm, dddd, MMMM D, YYYY, “date”, “datetime”, “time”, “long”, or “iso”. For business-day calculations, list one holiday per line as YYYY-MM-DD.',
      keywords: 'date time timezone business days format add subtract',
      pure: true,
      fields: [
        { key: 'op', label: "Action", type: 'select', options: opts(DATE_OPS), default: 'add', required: true },
        { key: 'input', label: 'Date', type: 'text', default: 'now', help: '“now”, “today”, a date, or a placeholder such as {{contact.date_of_birth}}.' },
        { key: 'amount', label: 'Amount', type: 'number', default: 1, showIf: { field: 'op', in: ['add', 'subtract'] } },
        { key: 'unit', label: "Unit", type: 'select', options: opts(DATE_UNITS), default: 'days', showIf: { field: 'op', in: ['add', 'subtract', 'diff'] } },
        { key: 'unit_b', label: 'Reference', type: 'select', options: [['day', 'Day'], ['hour', 'Hour'], ['week', 'Week (starting Monday)'], ['month', 'Month'], ['year', 'Year']], default: 'day', showIf: { field: 'op', in: ['start_of', 'end_of'] } },
        { key: 'pattern', label: 'Pattern', type: 'text', default: 'YYYY-MM-DD HH:mm', help: 'e.g. YYYY-MM-DD, HH:mm, dddd, "long", "iso"', showIf: { field: 'op', in: ['format', 'convert_tz', 'weekday'] } },
        { key: 'other', label: 'Comparison date', type: 'text', default: 'now', showIf: { field: 'op', in: ['diff', 'age'] } },
        { key: 'time', label: 'Time (HH:mm)', type: 'time', showIf: { field: 'op', in: ['set_time'] } },
        { key: 'tz', label: 'Time zone', type: 'tz', help: 'Leave blank to use the sub-account time zone.' },
        { key: 'to_tz', label: 'Convert to time zone', type: 'tz', default: 'UTC', showIf: { field: 'op', in: ['convert_tz'] } },
        { key: 'holidays', label: 'Holidays (one YYYY-MM-DD date per line)', type: 'textarea', showIf: { field: 'op', in: ['add', 'subtract', 'is_business_day', 'next_business_day'] } },
        TARGET,
      ],
      sample: { op: 'add', input: 'now', amount: 3, unit: 'business_days', save_to: 'var.due_date' },
    },
    run: (run, step, vars, fc) => {
      try {
        const tz = tzOrDefault(step.tz || tzOf(app, run.location_id));
        const op = String(step.op ?? 'add');
        const v = dateOp(op, resolve(step.input, vars) ?? 'now', {
          amount: Number(text(step.amount, vars)) || 0,
          unit: op === 'start_of' || op === 'end_of' ? String(step.unit_b ?? 'day') : String(step.unit ?? 'days'),
          pattern: text(step.pattern, vars),
          other: text(step.other, vars) || 'now',
          time: text(step.time, vars),
          tz,
          to_tz: step.to_tz,
          holidays: String(step.holidays ?? '').split(/[\s,;]+/).filter(Boolean),
        });
        const out = assign({ result: '' }, step.save_to, v);
        out.result = `${describeTarget(step.save_to)} = ${preview(v)}`;
        out.output = v;
        return out;
      } catch (e) {
        return fail(e);
      }
    },
  });

  // --- math ---------------------------------------------------------------------------------------
  const MATH_OPS: [string, string][] = [
    ['add', 'A + B'],
    ['subtract', 'A − B'],
    ['multiply', 'A × B'],
    ['divide', 'A ÷ B'],
    ['modulo', 'A mod B (remainder)'],
    ['power', 'A to the power of B'],
    ['min', 'Smaller of A and B'],
    ['max', 'Larger of A and B'],
    ['average', 'Average of A and B'],
    ['percent_of', 'B percent of A'],
    ['percent_change', 'Percent change from A to B'],
    ['formula', 'Custom formula (expression)'],
  ];
  add({
    meta: {
      type: 'math',
      label: "Calculate",
      category: 'data',
      icon: 'gauge',
      summary: 'Calculate with number fields: add, subtract, multiply, divide, calculate percentages, or use a custom formula.',
      doc: 'A and B can contain placeholders ({{contact.custom.quantity}}). Numbers in European format (for example, “1.234,50”) are supported. Empty values count as 0; an unset counter starts at 0. Use the expression editor for a custom formula, for example round(number(contact.custom.price) * 1.19, 2). Division by zero is an error. The result is saved to a variable or contact field.',
      keywords: 'math calculate sum percent',
      pure: true,
      fields: [
        { key: 'operation', label: 'Operation', type: 'select', options: MATH_OPS, default: 'add', required: true },
        { key: 'a', label: 'A', type: 'text', default: '{{contact.custom.price}}', showIf: { field: 'operation', in: MATH_OPS.map((o) => o[0]).filter((k) => k !== 'formula') } },
        { key: 'b', label: 'B', type: 'text', default: '1', showIf: { field: 'operation', in: MATH_OPS.map((o) => o[0]).filter((k) => k !== 'formula') } },
        { key: 'formula', label: 'Formula', type: 'code', placeholder: 'round(number(contact.custom.price) * 1.19, 2)', showIf: { field: 'operation', in: ['formula'] } },
        { key: 'digits', label: 'Round to decimal places (leave blank for no rounding)', type: 'number' },
        TARGET,
      ],
      sample: { operation: 'multiply', a: '{{contact.custom.quantity}}', b: '{{contact.custom.price}}', digits: 2, save_to: 'var.total' },
    },
    run: (run, step, vars) => {
      const op = String(step.operation ?? 'add');
      let value: number;
      try {
        if (op === 'formula') {
          const r = evaluate(requireText(step.formula, "Formula"), { contact: vars.contact, event: vars.event, var: vars.var, location: { name: vars.location?.name } }, { tz: tzOf(app, run.location_id) });
          value = parseNumber(r.value);
        } else {
          // an empty value counts as 0 (a counter that was never set starts at 0)
          const n = (v: unknown) => (text(v, vars).trim() === '' ? 0 : parseNumber(text(v, vars)));
          const a = n(step.a);
          const b = n(step.b);
          if (Number.isNaN(a)) throw new Error(`A (“${preview(text(step.a, vars), 30)}”) is not a number`);
          if (Number.isNaN(b) && op !== 'average') throw new Error(`B (“${preview(text(step.b, vars), 30)}”) is not a number`);
          switch (op) {
            case 'add': value = a + b; break;
            case 'subtract': value = a - b; break;
            case 'multiply': value = a * b; break;
            case 'divide':
              if (b === 0) throw new Error("Division by 0");
              value = a / b;
              break;
            case 'modulo':
              if (b === 0) throw new Error("Division by 0");
              value = a % b;
              break;
            case 'power': value = a ** b; break;
            case 'min': value = Math.min(a, b); break;
            case 'max': value = Math.max(a, b); break;
            case 'average': value = (a + b) / 2; break;
            case 'percent_of': value = (a * b) / 100; break;
            case 'percent_change':
              if (a === 0) throw new Error("A change relative to 0 is not defined");
              value = ((b - a) / Math.abs(a)) * 100;
              break;
            default: throw new Error(`Unknown operation ${op}`);
          }
        }
      } catch (e) {
        return fail(e);
      }
      if (!Number.isFinite(value)) throw new Error("The result is not a number");
      const digits = step.digits === '' || step.digits === undefined || step.digits === null ? undefined : Number(step.digits);
      const result = digits === undefined || Number.isNaN(digits) ? value : (numberOp('round', value, { digits }) as number);
      const out = assign({ result: '' }, step.save_to, result);
      out.result = `${describeTarget(step.save_to)} = ${result}`;
      out.output = result;
      return out;
    },
  });

  // --- copy / bulk fields -------------------------------------------------------------------------
  add({
    meta: {
      type: 'copy_field',
      label: "Copy field",
      category: 'data',
      icon: 'copy',
      summary: 'Copies a value to another field or variable, with an optional transformation.',
      doc: 'The source can be a contact field (first_name, custom.phone2), an event value (event.order.id), or a variable (var.name). Optionally transform the value (lowercase, uppercase, trim, phone number, or number) and only write it when the target is empty.',
      keywords: 'copy transfer mapping',
      pure: true,
      fields: [
        { key: 'from', label: 'Source', type: 'text', placeholder: 'custom.phone2  ·  event.order.id  ·  var.name', required: true },
        { key: 'to', label: 'Target', type: 'target', default: 'custom.', required: true },
        { key: 'transform', label: 'Transform', type: 'select', options: [['', 'None'], ['trim', 'Trim whitespace'], ['lower', 'Lowercase'], ['upper', 'Uppercase'], ['title', 'Capitalize Each Word'], ['phone', 'Normalize phone number'], ['number', 'Convert to number']] },
        { key: 'only_if_empty', label: 'Only write when the target is empty', type: 'bool' },
      ],
      sample: { from: 'event.answers.Phone', to: 'phone', transform: 'phone' },
    },
    run: (_run, step, vars) => {
      const from = requireText(step.from, "Source");
      let v = readPath(vars, from);
      if (v === undefined || v === null || v === '') return { result: `Source ${from} is empty; nothing was copied` };
      const tr = String(step.transform ?? '');
      if (tr === 'number') {
        const n = parseNumber(v);
        if (Number.isNaN(n)) throw new Error(`“${preview(toText(v), 30)}” is not a number`);
        v = n;
      } else if (tr) v = textOp(tr === 'lower' ? 'lower' : tr === 'upper' ? 'upper' : tr, toText(v));
      const to = requireText(step.to, 'Target');
      if (step.only_if_empty) {
        const cur = readPath(vars, to.startsWith('var.') ? to : to);
        if (cur !== undefined && cur !== null && cur !== '') return { result: `${to} already has a value; it was not overwritten` };
      }
      const out = assign({ result: '' }, to, v);
      out.result = `${from} → ${to}: ${preview(v)}`;
      return out;
    },
  });

  add({
    meta: {
      type: 'set_fields',
      label: "Set several fields",
      category: 'data',
      icon: 'edit',
      summary: 'Sets multiple contact fields or variables at once.',
      doc: 'Enter one target and value per row. Targets can be standard fields (city, company, etc.), custom fields (custom.budget), or variables (var.name). The “Field changed” event fires when a field value changes.',
      keywords: 'bulk fields set update',
      pure: true,
      fields: [
        {
          key: 'rows',
          label: "Fields",
          type: 'rows',
          addLabel: "+ Field",
          rows: [
            { key: 'field', label: "Field", type: 'target', default: 'custom.' },
            { key: 'value', label: 'Value', type: 'text', placeholder: '{{event.answers.City}}' },
          ],
        },
      ],
      sample: { rows: [{ field: 'city', value: '{{event.answers.City}}' }, { field: 'custom.source', value: 'Trade show 2026' }] },
    },
    run: (_run, step, vars) => {
      const rows = rowsOf<{ field: string; value: string }>(step.rows, ['field']);
      if (!rows.length) throw new Error("No fields given");
      const out: ActionOutcome = { result: '' };
      for (const r of rows) assign(out, String(r.field).trim(), resolve(r.value, vars, { json: false }));
      const names = [...Object.keys(out.fields ?? {}), ...Object.keys(out.vars ?? {}).map((k) => `var.${k}`)];
      out.result = `Set ${names.length} field${names.length === 1 ? '' : 's'}: ${names.join(', ')}`;
      return out;
    },
  });

  add({
    meta: {
      type: 'clear_fields',
      label: "Clear fields",
      category: 'data',
      icon: 'trash',
      summary: 'Clears contact fields or variables.',
      doc: 'Custom fields are removed, standard fields are set to empty, and variables are cleared. Email or phone cannot be cleared if that would leave the contact unreachable; an error is returned instead.',
      keywords: 'clear reset remove',
      pure: true,
      fields: [{ key: 'rows', label: "Fields", type: 'rows', addLabel: "+ Field", rows: [{ key: 'field', label: "Field", type: 'target', default: 'custom.' }] }],
      sample: { rows: [{ field: 'custom.progress' }, { field: 'var.tmp' }] },
    },
    run: (_run, step, vars) => {
      const rows = rowsOf<{ field: string }>(step.rows, ['field']);
      if (!rows.length) throw new Error("No fields given");
      const out: ActionOutcome = { result: '' };
      for (const r of rows) {
        const f = String(r.field).trim();
        if (f.startsWith('var.')) out.vars = { ...(out.vars ?? {}), [f.slice(4)]: null };
        else {
          if ((f === 'email' || f === 'phone') && !(f === 'email' ? vars.contact?.phone : vars.contact?.email)) throw new Error("Email and phone must not both become empty");
          out.fields = { ...(out.fields ?? {}), [f]: null };
        }
      }
      out.result = `Cleared: ${rows.map((r) => r.field).join(', ')}`;
      return out;
    },
  });

  // --- lists --------------------------------------------------------------------------------------
  const ARRAY_OPS: [string, string][] = [
    ['split', 'Split text (separator)'],
    ['from_tags', 'Contact tags as a list'],
    ['json', 'Parse JSON text as a list'],
    ['join', 'Join list as text'],
    ['count', 'Count'],
    ['first', 'First item'],
    ['last', 'Last item'],
    ['at', 'Item at position'],
    ['unique', 'Remove duplicates'],
    ['sort', "Sort"],
    ['reverse', 'Reverse'],
    ['slice', 'Slice (start, count)'],
    ['contains', 'Contains value? (yes/no)'],
    ['filter_text', 'Keep items containing text'],
    ['sum', "Total"],
    ['pluck', 'Extract field from objects'],
  ];
  add({
    meta: {
      type: 'array_op',
      label: "Edit list",
      category: 'data',
      icon: 'list',
      summary: 'Build and transform lists: split, join, count, sort, filter, and sum.',
      doc: 'Input can be a list ({{var.items}}), JSON text, or text with one item per line (or separated by commas). The result (a list, text, or number) is saved to a variable, for example as input to a loop.',
      keywords: 'array list split join count sort unique',
      pure: true,
      fields: [
        { key: 'op', label: "Action", type: 'select', options: ARRAY_OPS, default: 'split', required: true },
        { key: 'input', label: 'List / text', type: 'text', placeholder: '{{var.items}}', showIf: { field: 'op', in: ARRAY_OPS.map((o) => o[0]).filter((k) => k !== 'from_tags') } },
        { key: 'arg', label: 'Value', type: 'text', help: 'Separator, position, search text, field name, depending on the operation', showIf: { field: 'op', in: ['split', 'join', 'at', 'slice', 'contains', 'filter_text', 'pluck'] } },
        { key: 'arg2', label: 'Count', type: 'text', showIf: { field: 'op', in: ['slice'] } },
        { key: 'save_to', label: 'Save result to', type: 'target', default: 'var.list' },
      ],
      sample: { op: 'split', input: '{{contact.custom.interests}}', arg: ',', save_to: 'var.interests' },
    },
    run: (_run, step, vars) => {
      const op = String(step.op ?? 'split');
      const arg = text(step.arg, vars);
      const input = op === 'from_tags' ? vars.contact?.tags : resolve(step.input, vars, { json: true });
      const list = op === 'split' ? (arg ? toText(input).split(arg) : [toText(input)]) : toList(input);
      let v: unknown;
      switch (op) {
        case 'split': v = list.map((x) => String(x).trim()).filter((x) => x !== ''); break;
        case 'from_tags': v = [...list]; break;
        case 'json': v = toList(input); break;
        case 'join': v = list.map(toText).join(arg === '' ? ', ' : arg); break;
        case 'count': v = list.length; break;
        case 'first': v = list[0] ?? ''; break;
        case 'last': v = list[list.length - 1] ?? ''; break;
        case 'at': v = list[Number(arg) < 0 ? list.length + Number(arg) : Number(arg)] ?? ''; break;
        case 'unique': v = [...new Map(list.map((x) => [JSON.stringify(x), x])).values()]; break;
        case 'sort': v = [...list].sort((a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : toText(a).localeCompare(toText(b), 'en', { numeric: true }))); break;
        case 'reverse': v = [...list].reverse(); break;
        case 'slice': v = list.slice(Number(arg) || 0, (Number(arg) || 0) + (Number(text(step.arg2, vars)) || list.length)); break;
        case 'contains': v = list.some((x) => toText(x).toLowerCase() === arg.toLowerCase()) ? 'yes' : 'no'; break;
        case 'filter_text': v = list.filter((x) => toText(x).toLowerCase().includes(arg.toLowerCase())); break;
        case 'sum': v = list.map((x) => parseNumber(x)).filter((n) => !Number.isNaN(n)).reduce((a, b) => a + b, 0); break;
        case 'pluck': v = list.map((x) => lookup(x, arg)).filter((x) => x !== undefined && x !== null); break;
        default: throw new Error(`Unknown action ${op}`);
      }
      const out = assign({ result: '' }, step.save_to, v, 'var.liste');
      out.result = `${describeTarget(step.save_to, 'var.liste')} = ${Array.isArray(v) ? `List with ${v.length} items` : preview(v)}`;
      out.output = v;
      return out;
    },
  });

  add({
    meta: {
      type: 'json_extract',
      label: "Read JSON",
      category: 'data',
      icon: 'braces',
      summary: 'Extracts values from JSON (such as an API response) into variables or fields.',
      doc: 'The source can be JSON text or a data object, such as {{var.response}} or {{event.payload}}. Use dot-separated paths and a number for list positions, for example data.items.0.id. Each row saves a value to a variable or contact field. If a path is missing, the target is left unchanged.',
      keywords: 'json path api response parse',
      pure: true,
      fields: [
        { key: 'input', label: 'JSON / object', type: 'text', default: '{{var.response}}', required: true },
        { key: 'rows', label: 'Values', type: 'rows', addLabel: '+ Value', rows: [{ key: 'path', label: 'Path', type: 'text', placeholder: 'data.items.0.id' }, { key: 'to', label: 'Save to', type: 'target', default: 'var.' }] },
      ],
      sample: { input: '{{var.response}}', rows: [{ path: 'data.id', to: 'custom.crm_id' }] },
    },
    run: (_run, step, vars) => {
      let data = resolve(step.input, vars, { json: true });
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch {
          throw new Error("The source is not valid JSON");
        }
      }
      const rows = rowsOf<{ path: string; to: string }>(step.rows, ['path']);
      if (!rows.length) throw new Error("No paths given");
      const out: ActionOutcome = { result: '' };
      const missing: string[] = [];
      for (const r of rows) {
        const v = lookup(data, String(r.path).trim());
        if (v === undefined || v === null) missing.push(r.path);
        else assign(out, r.to, v);
      }
      const set = [...Object.keys(out.fields ?? {}), ...Object.keys(out.vars ?? {}).map((k) => `var.${k}`)];
      out.result = `${set.length} value${set.length === 1 ? '' : 's'} mapped${missing.length ? ` · not found: ${missing.join(', ')}` : ''}`;
      return out;
    },
  });

  add({
    meta: {
      type: 'value_map',
      label: "Map value",
      category: 'data',
      icon: 'sort',
      summary: 'Maps a value using a lookup table (for example, city → region).',
      doc: 'The first row whose “If” value matches the input provides the “Then” value; otherwise, the fallback value is used. Matching is case-insensitive. Useful for campaign codes, countries, and price tiers.',
      keywords: 'map lookup table mapping switch',
      pure: true,
      fields: [
        { key: 'input', label: "Value", type: 'text', default: '{{contact.city}}', required: true },
        { key: 'rows', label: 'Table', type: 'rows', addLabel: '+ Row', rows: [{ key: 'from', label: 'If', type: 'text' }, { key: 'to', label: 'Then', type: 'text' }] },
        { key: 'default', label: 'Fallback value', type: 'text', help: 'Used when no row matches. Leave blank to keep the input unchanged.' },
        TARGET,
      ],
      sample: { input: '{{contact.city}}', rows: [{ from: 'Cologne', to: 'West' }, { from: 'Berlin', to: 'East' }], default: 'Other', save_to: 'custom.region' },
    },
    run: (_run, step, vars) => {
      const v = text(step.input, vars);
      const rows = rowsOf<{ from: string; to: string }>(step.rows, ['from']);
      const hit = rows.find((r) => text(r.from, vars).trim().toLowerCase() === v.trim().toLowerCase());
      const res = hit ? text(hit.to, vars) : step.default !== undefined && step.default !== '' ? text(step.default, vars) : v;
      const out = assign({ result: '' }, step.save_to, res);
      out.result = `${preview(v, 30)} → ${preview(res, 30)}${hit ? '' : ' (no match)'}`;
      return out;
    },
  });

  add({
    meta: {
      type: 'random_pick',
      label: "Random",
      category: 'data',
      icon: 'shapes',
      summary: 'Chooses a random list entry, number, or unique code.',
      doc: 'For a list, enter one value per line and one is chosen. For a number, set the minimum and maximum. For a code, generate a random unique identifier, such as a prefixed coupon code.',
      keywords: 'random choose id code',
      pure: true,
      fields: [
        { key: 'mode', label: 'Type', type: 'select', options: [['list', 'List entry'], ['number', 'Random number'], ['code', 'Random code']], default: 'list' },
        { key: 'options', label: 'Entries (one per line)', type: 'textarea', showIf: { field: 'mode', in: ['list'] } },
        { key: 'min', label: 'Minimum', type: 'number', default: 1, showIf: { field: 'mode', in: ['number'] } },
        { key: 'max', label: 'Maximum', type: 'number', default: 100, showIf: { field: 'mode', in: ['number'] } },
        { key: 'prefix', label: "Prefix", type: 'text', default: 'GH-', showIf: { field: 'mode', in: ['code'] } },
        { key: 'length', label: "Length", type: 'number', default: 8, showIf: { field: 'mode', in: ['code'] } },
        TARGET,
      ],
      sample: { mode: 'code', prefix: 'WELCOME-', length: 6, save_to: 'var.coupon' },
    },
    run: (_run, step, vars) => {
      const rnd: () => number = app.services.wfxRandom ?? Math.random;
      const mode = String(step.mode ?? 'list');
      let v: unknown;
      if (mode === 'number') {
        const lo = Math.ceil(Number(step.min ?? 1));
        const hi = Math.floor(Number(step.max ?? 100));
        v = hi <= lo ? lo : lo + Math.floor(rnd() * (hi - lo + 1));
      } else if (mode === 'code') {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const n = Math.min(40, Math.max(4, Number(step.length) || 8));
        v = text(step.prefix, vars) + Array.from({ length: n }, () => chars[Math.floor(rnd() * chars.length)]).join('');
      } else {
        const list = String(step.options ?? '').split(/\r?\n/).map((x) => text(x, vars).trim()).filter(Boolean);
        if (!list.length) throw new Error("No entries given");
        v = list[Math.floor(rnd() * list.length)];
      }
      const out = assign({ result: '' }, step.save_to, v);
      out.result = `${describeTarget(step.save_to)} = ${preview(v)}`;
      return out;
    },
  });

  // --- code ---------------------------------------------------------------------------------------
  add({
    meta: {
      type: 'code',
      label: "Code (expression)",
      category: 'data',
      icon: 'code',
      summary: 'Run small calculations in a secure mini-language without JavaScript or server access.',
      doc: 'Write an expression or short program with calculations, comparisons, text functions, lists (map, filter, sum, etc.), date functions, a ? b : c, let/if/for/while, and return. Available objects: contact, event, var, and location. Assign to var.name to update a variable; the return value is saved to “Save result to”. Limits: 8,000 characters, 20,000 steps, 150 ms, no network or file access, and no eval. Example: contact.custom.budget > 1000 ? "vip" : "standard".',
      keywords: 'code javascript script expression formula',
      pure: true,
      fields: [
        { key: 'code', label: 'Code', type: 'code', placeholder: 'let net = number(contact.custom.price);\nreturn round(net * 1.19, 2);', required: true },
        TARGET,
      ],
      sample: { code: 'contact.custom.budget > 1000 ? "vip" : "standard"', save_to: 'var.segment' },
    },
    run: (run, step, vars) => {
      const source = requireText(step.code, 'Code');
      let r;
      try {
        r = evaluate(source, { contact: vars.contact, event: vars.event, var: vars.var, location: { name: vars.location?.name, timezone: vars.location?.timezone } }, { tz: tzOf(app, run.location_id) });
      } catch (e) {
        return fail(e);
      }
      const out: ActionOutcome = { result: '', vars: { ...r.vars } };
      if (r.value !== null || step.save_to) assign(out, step.save_to, r.value);
      out.result = `${describeTarget(step.save_to)} = ${preview(r.value)} (${r.steps} steps)`;
      out.output = { value: r.value, vars: r.vars };
      return out;
    },
  });

  // --- find ---------------------------------------------------------------------------------------
  const lookupContact = (loc: string, by: string, value: string, key: string): any | undefined => {
    const v = value.trim();
    if (!v) return undefined;
    let row: any;
    if (by === 'email') row = db.get('SELECT * FROM contacts WHERE location_id = ? AND email = ? ORDER BY created_at LIMIT 1', loc, normalizeEmail(v));
    else if (by === 'phone') row = db.get('SELECT * FROM contacts WHERE location_id = ? AND phone = ? ORDER BY created_at LIMIT 1', loc, normalizePhone(v));
    else if (by === 'name') row = db.get(`SELECT * FROM contacts WHERE location_id = ? AND lower(trim(first_name || ' ' || last_name)) = ? ORDER BY created_at LIMIT 1`, loc, v.toLowerCase().replace(/\s+/g, ' '));
    else if (by === 'company') row = db.get('SELECT * FROM contacts WHERE location_id = ? AND lower(company) = ? ORDER BY created_at LIMIT 1', loc, v.toLowerCase());
    else if (by === 'custom') {
      if (!/^[\w-]{1,60}$/.test(key)) throw new Error("Invalid field key");
      row = db.get(`SELECT * FROM contacts WHERE location_id = ? AND json_extract(custom, ?) = ? ORDER BY created_at LIMIT 1`, loc, `$.${key}`, v);
    } else if (by === 'id') row = db.get('SELECT * FROM contacts WHERE location_id = ? AND id = ?', loc, v);
    else throw new Error(`Unknown search ${by}`);
    return row ? parseJson(row, ['tags', 'custom']) : undefined;
  };
  const FIND_BY: [string, string][] = [['email', 'Email'], ['phone', "Phone"], ['name', 'Full name'], ['company', "Company"], ['custom', 'Custom field'], ['id', 'Contact ID']];
  const findFields = (extra: FieldDef[] = []): FieldDef[] => [
    { key: 'by', label: 'Search by', type: 'select', options: FIND_BY, default: 'email', required: true },
    { key: 'custom_key', label: 'Custom field key', type: 'text', placeholder: 'customer_number', showIf: { field: 'by', in: ['custom'] } },
    { key: 'value', label: "Value", type: 'text', default: '{{event.answers.E-Mail}}', required: true, help: 'Placeholders are supported, e.g. {{event.payload.email}}.' },
    ...extra,
  ];

  add({
    meta: {
      type: 'find_contact',
      label: 'Find contact',
      category: 'crm',
      icon: 'contact',
      summary: 'Finds a contact by email, phone, name, or custom field and stores the result.',
      doc: 'Sets {{var.contact_found}} (yes/no) and {{var.found_contact.*}} (id, first_name, email, tags, custom, etc.). When “Continue as this contact” is enabled, following steps run for the contact found. This is useful for events from companies or webhooks. If no contact is found, the workflow can end or continue.',
      keywords: 'search find lookup contact',
      pure: true,
      fields: findFields([
        { key: 'switch_contact', label: 'Continue as the contact found', type: 'bool' },
        { key: 'on_missing', label: 'When no contact is found', type: 'select', options: [['continue', 'Continue (contact_found = no)'], ['end', 'End workflow']], default: 'continue' },
      ]),
      provides: ['var.contact_found', 'var.found_contact'],
      sample: { by: 'email', value: '{{event.payload.email}}', switch_contact: true },
    },
    run: (run, step, vars) => {
      const c = lookupContact(run.location_id, String(step.by ?? 'email'), text(step.value, vars), text(step.custom_key, vars));
      if (!c) {
        if (step.on_missing === 'end') return { result: 'No contact found; workflow ended', end: true, vars: { contact_found: false, found_contact: null } };
        return { result: 'No contact found', vars: { contact_found: false, found_contact: null } };
      }
      const row = contactRow(c);
      return { result: `Found: ${row.name || row.email || row.id}`, vars: { contact_found: true, found_contact: row }, output: row, ...(step.switch_contact ? { contact_id: c.id } : {}) };
    },
  });

  add({
    meta: {
      type: 'find_or_create_contact',
      label: "Find or create contact",
      category: 'crm',
      icon: 'contact',
      summary: 'Finds a contact or creates one with the specified fields.',
      doc: 'Like “Find contact”, but creates a contact when there is no match (with source “Workflow” and the specified tags). Existing contacts can be updated with the fields. {{var.contact_created}} indicates whether a contact was created.',
      keywords: 'find or create upsert contact',
      fields: findFields([
        {
          key: 'rows',
          label: 'Fields for a new contact',
          type: 'rows',
          addLabel: "+ Field",
          rows: [{ key: 'field', label: "Field", type: 'contact_field' }, { key: 'value', label: "Value", type: 'text' }],
        },
        { key: 'tags', label: 'Tags for new contacts', type: 'tags' },
        { key: 'update_existing', label: 'Update found contacts with these fields', type: 'bool' },
        { key: 'switch_contact', label: 'Continue as this contact', type: 'bool', default: true },
      ]),
      provides: ['var.contact_found', 'var.contact_created', 'var.found_contact'],
      sample: { by: 'email', value: '{{event.payload.email}}', rows: [{ field: 'first_name', value: '{{event.payload.name}}' }], tags: ['webhook'] },
    },
    run: (run, step, vars) => {
      const loc = run.location_id;
      const by = String(step.by ?? 'email');
      const value = text(step.value, vars);
      const found = lookupContact(loc, by, value, text(step.custom_key, vars));
      const input: Record<string, any> = {};
      const custom: Record<string, string> = {};
      for (const r of rowsOf<{ field: string; value: string }>(step.rows, ['field'])) {
        const f = String(r.field).trim();
        const v = text(r.value, vars);
        if (f.startsWith('custom.')) custom[f.slice(7)] = v;
        else input[f] = v;
      }
      if (Object.keys(custom).length) input.custom = custom;
      if (by === 'email' && value && !input.email) input.email = value;
      if (by === 'phone' && value && !input.phone) input.phone = value;
      const tags = Array.isArray(step.tags) ? step.tags.map(String) : [];
      if (found) {
        let c = found;
        if (step.update_existing && Object.keys(input).length) c = upsertContact(app, loc, { ...input, id: found.id }, { source: 'Workflow' }).contact;
        const row = contactRow(c);
        return { result: `Found: ${row.name || row.email}`, vars: { contact_found: true, contact_created: false, found_contact: row }, output: row, ...(step.switch_contact !== false ? { contact_id: c.id } : {}) };
      }
      if (!input.email && !input.phone && !input.first_name && !input.last_name && !input.company) throw new Error("Details are missing to create it (email, phone or name)");
      const { contact } = upsertContact(app, loc, input, { source: 'Workflow', tags });
      const row = contactRow(contact);
      return { result: `Created: ${row.name || row.email}`, vars: { contact_found: false, contact_created: true, found_contact: row }, output: row, ...(step.switch_contact !== false ? { contact_id: contact.id } : {}) };
    },
  });

  add({
    meta: {
      type: 'find_opportunity',
      label: "Find deal",
      category: 'sales',
      icon: 'deal',
      summary: 'Finds a deal for the contact by pipeline and status and stores it as {{var.deal.*}}.',
      doc: 'Sets {{var.deal_found}} (yes/no) and {{var.deal.*}} (id, name, value, status, stage_id, pipeline_id, stage_name). Often followed by a condition (such as “Deal value is greater than…”) or “Update deal”.',
      keywords: 'deal opportunity search find',
      pure: true,
      fields: [
        { key: 'pipeline_id', label: 'Pipeline', type: 'pipeline', help: 'Leave blank for any pipeline.' },
        { key: 'status', label: 'Status', type: 'select', options: [['open', "Open"], ['won', "Won"], ['lost', "Lost"], ['abandoned', "Abandoned"], ['any', 'Any']], default: 'open' },
        { key: 'which', label: 'Choose deal', type: 'select', options: [['newest', 'Newest'], ['oldest', 'Oldest'], ['highest', 'Highest value']], default: 'newest' },
      ],
      provides: ['var.deal_found', 'var.deal'],
      sample: { status: 'open', which: 'newest' },
    },
    run: (run, step) => {
      const where = ['contact_id = ?', 'location_id = ?'];
      const params: any[] = [run.contact_id, run.location_id];
      if (step.pipeline_id) (where.push('pipeline_id = ?'), params.push(step.pipeline_id));
      if (step.status && step.status !== 'any') (where.push('status = ?'), params.push(step.status));
      const order = step.which === 'oldest' ? 'created_at ASC' : step.which === 'highest' ? 'value DESC, created_at DESC' : 'created_at DESC';
      const o = db.get<any>(`SELECT * FROM opportunities WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 1`, ...params);
      if (!o) return { result: "No deal found", vars: { deal_found: false, deal: null } };
      const pipe = parseJson(db.get<any>('SELECT * FROM pipelines WHERE id = ? AND location_id = ?', o.pipeline_id, run.location_id), ['stages']);
      const stage = pipe?.stages?.find((s: any) => s.id === o.stage_id);
      const deal = { id: o.id, name: o.name, value: o.value, status: o.status, pipeline_id: o.pipeline_id, pipeline_name: pipe?.name ?? '', stage_id: o.stage_id, stage_name: stage?.name ?? '', created_at: o.created_at };
      return { result: `Deal “${o.name}” (${o.value} €, ${stage?.name ?? o.status})`, vars: { deal_found: true, deal }, output: deal };
    },
  });

  return defs;
}

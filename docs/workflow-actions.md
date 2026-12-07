# Workflow actions and triggers

HyperLevel workflows start at a **trigger**, run through **steps** (actions, waits, branches) and can be tested, versioned and
moved between sub-accounts as JSON. The library is built in – no Composio or Zapier needed for the common work:

- **130+ actions**: formatter, math, a sandboxed code step, find/find-or-create contact, go-to and goal jumps, A/B/n split
  tests, loops with a safe cap, drip, waits (for a field condition, a time window, a date relative to a field), webhook with
  retries and response mapping, per-run variables, internal notifications, round-robin assignment, opportunities, tasks,
  appointments, DND, tags, invoices/payment links/contracts, community, AI steps and 23 native app steps.
- **140+ triggers** with filters on every one of them: field changed (old/new), birthday/anniversary, cron schedule, form
  abandoned, page visited, payment failed/refunded, subscription ended, no-show/rescheduled, task overdue, unanswered
  conversation, review rating, custom events from the API, and the older ones (tags, forms, deals, messages …).

The exact numbers are computed from the registries (`GET /api/workflow-catalog` → `counts`); `tests/wfx-counts.test.ts`
fails if either README promises more than exists, and `tests/docs.test.ts` fails when a type is missing from
[All actions](#all-actions) or [All triggers](#all-triggers) – `npm run docs:gen` adds the missing rows.

Contents: [The editor](#the-editor) · [The canvas](#the-canvas) · [Copy and paste](#copy-and-paste) ·
[Pause a step](#pause-a-step) · [Validation](#validation) · [Variables and results](#variables-and-results) ·
[Expression language](#expression-language) · [Formatter](#formatter) · [Flow control](#flow-control) ·
[Data and CRM steps](#data-and-crm-steps) · [AI steps](#ai-steps) · [HTTP request](#http-request) ·
[Native app steps](#native-app-steps) · [Triggers](#triggers) · [Trigger filters](#trigger-filters) ·
[Test runs](#test-runs) · [Run log](#run-log) · [Versions, draft and publish](#versions-draft-and-publish) ·
[Import and export](#import-and-export) · [Custom events](#custom-events) · [API and MCP](#api-and-mcp) ·
[Limits and safety](#limits-and-safety) · [Self-hoster setup](#self-hoster-setup) · [Adding your own step](#adding-your-own-step) ·
[All actions](#all-actions) · [All triggers](#all-triggers)

## The editor

Automations → open a workflow.

- **+ Add step** opens the **action picker**: categories on the left (with counts), search on top (name, description and
  keywords; ↑/↓ and Enter work without a mouse), and a documentation pane on the right that says what the action does, what
  it needs (for example a connection under *Apps → Direct connections*) and which variables it sets. Double-click or
  **+ Add** inserts it.
- Steps that have no editor of their own get a **generated form** from the catalogue: text, numbers, selects, tags,
  weekdays, conditions, lists of rows, pickers for pipelines, stages, calendars, forms, team members, products, contract
  templates, community groups and social channels, a *Save result to* target (variable or contact field) and a
  code field with the function reference. Fields appear only while they matter (`showIf`). **Insert example** fills a
  working example.
- Every step can get a **name** (shown in the flow and in the log) and has a collapsible documentation under its title.
- **Simple mode** ([theming](theming.md#simple-mode)): a step shows its action fields; its name, *Ignore errors and
  continue* and the fine-tuning sit behind **More fields** – *Text is HTML* and *Service message* (email, SMS), the
  expression of *If/Else* and *Goal*, name/currency/close date of a new opportunity, the pipeline filter of
  *Opportunity status*, *Create if no open opportunity exists*, the webhook method. Generated forms show the required
  fields and at most five others; retries, timeouts, headers, query, auth, response mapping and the like fold away
  (`splitCatalogFields` in `web/src/areas/marketing-fields.ts`). The toggle opens by itself when one of those fields
  differs from its default. *Settings → Error handling* folds the same way. Pro shows everything.
- **Containers** hold steps of their own: *If/Else* (Yes/No), *Split test* (up to five paths) and *Loop*. Moving,
  removing and finding steps works inside them.
- The **trigger** is chosen from a list grouped by topic. Under it: what the trigger does, the data it brings
  (`{{event.…}}`), its own settings (for the newer triggers) and **Additional filters** for every trigger.
- Header buttons: **Test run**, **Save**, **Activate/Pause**. Tabs: *Flow*, *History*, *Versions*,
  *Settings* (with export and delete).
- **List | Canvas** above the flow switches between the list editor and the [visual canvas](#the-canvas). Both edit the same
  steps; the choice is remembered in the browser. Every step card has an on/off switch ([pause](#pause-a-step)) and a **⋮**
  menu: *Copy*, *Duplicate*, *Move…*, *Pause/Resume*, *Delete* ([copy and paste](#copy-and-paste)).

Every dialog has a ✕ at the top right, closes with Esc, and puts the focus back where it was.

## The canvas

*Flow → Canvas* shows the workflow as a diagram, like HighLevel's Advanced Builder – the same step JSON as the list, so a change
in one editor is in the other at once.

- **Picture:** a dotted grid; white node cards with a coloured icon tile (colour = category), the step's name or summary, an
  on/off switch and a ⋮ menu; the trigger on top (a dashed *Add trigger* card when a workflow has none); header cards
  for the lanes of *If/Else* (Yes/No), *Split test* (A · 50% …) and *Loop* (a dashed line goes back to the loop);
  lanes join again below; **END** pills where the flow stops; a round **+** on every connector inserts a step there (with
  something on the clipboard it offers *Paste* as well).
- **Moving around:** drag the background to pan, mouse wheel or two fingers (pinch) to zoom, the zoom stack bottom right
  (+, percent = back to 100%, −, fit) and a minimap (click or drag to jump). Keys: ↑/↓ walk the steps in reading order (into
  lanes and out again), ←/→ jump to the nearest step at the side, Shift+arrows pan, Enter opens a step, + / − / 0 / F zoom and fit, P pauses, Ctrl/⌘+C / V / D copy, paste after
  the selected step and duplicate, Delete removes, N adds a note, Shift+F10 opens the step's menu, ? lists them all.
- **Arranging:** steps, lane headers, the trigger and notes can be dragged. Positions are stored in `settings.layout` as offsets
  from the automatic layout (`offsets[<step id> | trigger | <step id>/<lane>] = [dx, dy]`): moving a container moves its
  lanes with it, inserting a step keeps a hand-arranged canvas tidy, and a node without an offset sits where the
  auto-layout puts it. **Arrange** drops all offsets (notes stay). Saved with the workflow like any other change.
- **Sticky notes** (*Note*, N, or right-click on the background) are nodes of their own with text, five colours and a size
  (`settings.layout.notes`); the engine never reads them.
- **Statistics** shows on every step what the existing run counters say – of the last 300 runs: ✓ passed, ⚠ errors, ↷ skipped
  (paused), ⏳ waiting there now.
- **Settings:** clicking a step opens its usual form in a drawer on the right with a sticky footer: *Cancel* discards,
  *Save* applies and saves the workflow. ✕ and Esc close it (asking first when something changed). Missing settings show
  on the node (red, with the count) and at the top of the drawer.
- The canvas is a chunk of its own (`web/src/workflow-canvas/WorkflowCanvas.tsx`, hand-rolled HTML + SVG, no new dependency),
  loaded only when someone opens it; animations are off with *prefers-reduced-motion*. The server keeps `settings.layout`
  within limits (800 offsets, 100 notes of 2 000 characters; offsets of deleted steps are dropped –
  `server/modules/workflow-canvas.ts`).

## Copy and paste

Steps travel between workflows – also between sub-accounts and browser tabs – through a clipboard in the browser's local storage
(format `gohigh-steps`, version 1):

```json
{ "format": "gohigh-steps", "version": 1, "steps": [ … ], "source": { "workflow_id": "…", "workflow": "…" }, "references": ["pipeline_id:…"] }
```

- **Copy** (⋮ menu or Ctrl/⌘+C on the canvas) copies a step with everything inside it. The server cleans the copy like an
  export: secrets of HTTP steps (authorization headers, passwords) are blanked.
- **Paste** appears at every insert position (list: next to *+ Add step*; canvas: on the **+**) while the clipboard holds
  steps. Like the [import](#import-and-export), every step gets a **new id**, jumps between the pasted steps follow their new
  ids, a jump to a step that is neither pasted nor in this workflow is cleared, and references to pipelines, forms,
  calendars, workflows, products, groups, courses, links or templates that do not exist here come back as **warnings** to
  fix. Nothing is saved until the workflow is.
- **Duplicate** puts a copy right after the step (new ids, without the clipboard); **Move…** lets you pick any insert
  position, also inside another lane (Esc cancels); **Delete** asks first.

## Pause a step

The switch on a step card (or *Pause* in its menu, P on the canvas) sets `disabled: true` on the step. The step stays where it
is, but the engine **skips** it: the run log gets the line *Skipped – step is paused* (`skipped: true`) and the flow
goes on with the next step. A paused container (*If/Else*, *Split test*, *Loop*) skips its lanes too; a jump onto a
paused step continues after it. Test runs show the skipped steps the same way (badge *skipped (paused)*). Paused steps
are drawn dashed and are not [validated](#validation).

## Split test winner

The *Split test* step has the option **Automatically select winner**. While the workflow is active, the server checks it every ten minutes: once every path has at least 100 contacts, the paths together reached at least 10 goals, and the path with the best goal rate is ahead of every other path with statistical significance (two-proportion z-test, p < 0.05), that path gets 100% and the others 0%. The decision is stored on the step (`auto_winner_result`: path, goal rate, p, time) and taken only once; contacts already in a path stay there ("Always the same path"). Without goals in the paths there is nothing to compare – put a *Goal* step into each path.

## Folders and bulk actions

Above the workflow list, **Create folder** starts folders; a folder can hold sub-folders (up to five levels, *+* next to the folder row creates one inside the selected folder). Clicking a folder shows its workflows and those of its sub-folders, *Unfiled* shows the rest. ✎ renames, ✕ deletes a folder – its workflows and sub-folders move one level up, nothing is lost.

**Bulk edit** opens a list of the workflows shown: select several and move them into a folder, **activate**, **pause** or **delete** them together. Status changes and deletions run through the normal routes one by one, so each workflow gets the same [check](#validation) as when activated by hand – a workflow that fails it is reported by name, the others continue – and each change appears in the history (undo). Folders travel in snapshots (by name). API: `GET/POST /api/workflow-folders`, `PATCH/DELETE /api/workflow-folders/:id`, `POST /api/workflows/bulk` `{action: move|activate|pause|draft|delete, ids, folder_id}`; MCP `ghl_workflow_folders`, `ghl_workflow_bulk` (activate/delete need a confirmation in the agent).

## Validation

Saving checks the steps (`server/services/workflow-validate.ts`, the same rules in the browser): fields the catalogue marks as
required (only while they are shown), the older steps' essentials (e-mail without subject and text, SMS or note without text,
tags, field, wait duration or date, conditions with field and value, pipeline, status, task title, webhook URL, target
workflow, social channels, at least two split-test paths) and jump targets that no longer exist. Issues show on the step in
both editors (red, with the message) and – after the first save – update while you fix them. Saving a draft is never refused;
**Activate** with incomplete steps asks first. The answers of `GET` and `PATCH /api/workflows/:id` carry
`issues: [{step, code, field?, params?, message}]`, and `POST /api/workflows/:id/validate` checks unsaved steps (`{steps}`).

## Variables and results

- Each run has its own **variables** (`{{var.name}}`; in conditions the field `var.name`). They survive waits and are
  stored with the run. Names starting with `_` are internal.
- Most steps have **Save result to**: a variable (`var.total`) or a contact field (`first_name`, `custom.budget`).
  Contact fields are written by the engine, and a real change triggers *Field changed* (see
  [Trigger filters](#trigger-filters) for the loop guards).
- Steps that look something up set well-known variables, shown as chips in the picker (for example `var.contact_found`,
  `var.found_contact.email`, `var.deal.value`, `var.replied`, `var.discount_code`).
- The event of the trigger is `{{event.…}}`, the appointment, opportunity or message of the event are `{{appointment.…}}` etc.
  Merge fields support a fallback: `{{contact.first_name|there}}`.

## Expression language

The steps *Code*, *Math → Custom formula*, *Go to*, *Goal jump*, *Wait until condition*, *Tags by condition*, the
conditions of *If/Else* and the trigger filters accept a small expression language. It is **not
JavaScript**: a hand-written tokenizer, parser and interpreter (`server/services/expr.ts`) – no `eval`, no
`new Function`, no globals, no `process`/`require`, no prototypes or constructors, no network, no files. The program sees
deep copies of `contact`, `event`, `var` and `location` and a fixed set of functions.

```
Values       numbers, 'strings', "strings", `template ${strings}`, true, false, null, [lists], {objects}
Operators    + - * / % **   == != === !==   < <= > >=   in   && || ??   !  -  +   a ? b : c   x?.y   x[i]
Statements   let x = …;  x = …;  x += …;  if (…) { … } else { … }  for (let i of list) { … }  while (…) { … }
             break;  continue;  return …;        (a single expression is a program, too)
Lambdas      x => x * 2     (a, b) => a + b     only as values, e.g. map(list, x => x.name)
Writing      var.score = var.score + 1           changes the workflow variable; everything else stays local
```

Examples:

```
contact.custom.budget > 1000 && 'vip' in contact.tags
round(number(var.netto) * 1.19, 2)
let sum = 0; for (let line of var.lines) { sum += line.qty * line.price } return sum
iif(diff_days(today(), contact.custom.contract_end) < 30, 'soon', 'later')
```

Functions (the editor lists them under *Expression language: functions and examples*; names are lower-case):

`abs(number)`, `add_business(date, n)`, `add_business_days(date, n)`, `add_days(date, n)`, `add_hours(date, n)`, `add_months(date, n)`, `avg(list)`, `bool(value)`, `capitalize(text)`, `ceil(number)`, `clamp(number, min, max)`, `coalesce(a, b, …)`, `concat(a, b, …)`, `contains(text|list, value)`, `count_if(list, x => …)`, `date(value)`, `diff(from, to, unit)`, `diff_days(from, to)`, `ends_with(text, ending)`, `every(list, x => …)`, `filter(list, x => …)`, `find(list, x => …)`, `first(list)`, `flatten(list)`, `floor(number)`, `format_currency(number, currency?)`, `format_date(date, pattern?, time_zone?)`, `format_number(number, places?, locale?)`, `get(object, "path.to.field", fallback?)`, `group_count(list, x => key)`, `iif(condition, then, else)`, `int(value)`, `is_empty(value)`, `is_number(value)`, `is_weekend(date)`, `join(list, separator)`, `json_parse(text)`, `json_stringify(value)`, `keys(object)`, `last(list)`, `len(text|list)`, `lower(text)`, `map(list, x => …)`, `max(a, b, …)`, `min(a, b, …)`, `now()`, `number(value)`, `pad_left(text, length, fill?)`, `pad_right(text, length, fill?)`, `phone(text, country_code?)`, `pow(base, exponent)`, `random()`, `random_int(from, to)`, `range(from, to, step?)`, `reduce(list, (sum, x) => …, start)`, `regex_match(text, pattern, group?)`, `regex_replace(text, pattern, replacement)`, `regex_test(text, pattern, options?)`, `repeat(text, n)`, `replace(text, search, replacement)`, `reverse(list)`, `round(number, places?)`, `slice(list|text, from, to?)`, `slug(text)`, `some(list, x => …)`, `sort(list, (a, b) => …?)`, `sort_by(list, x => key)`, `split(text, separator)`, `sqrt(number)`, `starts_with(text, start)`, `string(value)`, `strip_html(text)`, `substr(text, start, length?)`, `sum(list)`, `title_case(text)`, `today()`, `trim(text)`, `unique(list)`, `upper(text)`, `values(object)`, `weekday(date)`


Methods work on values too – strings: `toUpperCase`, `toLowerCase`, `trim`, `startsWith`, `endsWith`, `split`, `replace`, `padStart`,
`padEnd`; lists: `join`, `map`, `filter`, `find`, `some`, `every`, `reduce`, `push`, `pop`; numbers: `toFixed`; any value: `includes`, `slice`,
`indexOf`, `toString`.

**Limits** (per evaluation): 8 000 characters of source, 4 000 syntax nodes, nesting 60, 20 000 evaluation steps
(`while (true) {}` ends with an error), 150 ms, call depth 40, strings of 100 000 characters, lists of 10 000 items,
200 000 characters of output. Keys named `__proto__`, `constructor` and `prototype` are refused. Regular expressions go
through a guard that rejects catastrophic patterns (nested quantifiers) and cuts the input at 10 000 characters. Errors are
shown in English; in conditions an expression that fails counts as "no". Syntax is checked when the workflow is saved.

## Formatter

*Format text*, *Format number* and *Date / time* (`format_text`, `format_number`, `format_date`) apply one
operation and store the result.

- **Text**: upper/lower/capitalize/title case, trim, collapse spaces, replace, regex replace and extract, split (list, or
  one piece by position), extract e-mail/phone/number/URL, substring/left/right, length, truncate, pad, slug,
  URL-encode/decode, prepend/append, default, normalise phone number (`+49…`), first/last word, initials, reverse, strip
  HTML, remove diacritics, repeat, line/word count.
- **Number**: German and English notation are read (`1.234,56`, `1,234.56`, `€ 12.50`, `(3)`); round (half up, or
  banker's), floor/ceil with decimals, abs, format, currency, percent, pad with zeros, clamp, sign, ordinal, fixed. A lone
  `1.234` is read as 1.234 (decimal), `1.234.567` as 1 234 567.
- **Date/time**: add/subtract minutes, hours, days, weeks, months, years and **business days**; format with patterns
  (`DD.MM.YYYY HH:mm`, `dddd, D. MMMM YYYY`, shortcuts `date`, `datetime`, `time`, `long`, `iso`); convert between time
  zones; start/end of hour, day, week (Monday), month, year; difference in whole units; weekday; is/next business day;
  age; ISO and Unix; set the time. Holidays are one `YYYY-MM-DD` per line.

Time zone rules (all in `server/services/formatters.ts`, tested in `tests/formatters.test.ts`):

- Days, weeks, months, years and business days move the **wall clock** of the zone: "+1 day" at 12:00 stays 12:00 across a
  daylight-saving change even though that day has 23 or 25 hours. Minutes and hours are elapsed time.
- A local time that does not exist (spring gap) moves to the first valid minute; an ambiguous one (autumn) resolves to the
  later occurrence.
- Months clamp the day (31 Jan + 1 month = 28/29 Feb); differences count whole calendar units of the zone.
- The default zone is the sub-account's time zone.

## Flow control

| Step | Notes |
| --- | --- |
| *Go to step* (`goto`) | Jumps to any step, optionally under a condition. At most `max_jumps` jumps (default 10, hard cap 100), then the flow simply continues. |
| *Goal reached → jump* (`goal_jump`) | If the goal condition holds: jump to a step or end the flow. Counts as success in split-test statistics. |
| *Split test (A/B/n)* (`split_test`) | 2–5 paths with percentage weights; each path is a lane of steps, afterwards the flow continues together. "Always use the same path" keeps a contact on its path on re-entry. `{{var.<name>}}` holds the path name. Assignments are stored for the statistics. |
| *Loop* (`loop`) | Runs its steps for each item of a list (`{{var.items}}`, JSON, or one entry per line). `{{var.item}}` and `{{var.index}}` (names configurable). At most 100 items by default, 500 at most; the list is remembered when the loop starts. |
| *Drip release* (`drip`) | N contacts per period (for example 20 per hour); a contact that arrives when the slot is full waits for the next one. |
| *Wait until condition* (`wait_until`) | Checks every N minutes (default 15). Optional time limit with continue / end / jump. |
| *Wait for time window* (`wait_window`) | Business hours: allowed weekdays, from–to in the zone, holidays skipped. Inside the window the flow continues immediately. |
| *Wait until date (relative)* (`wait_date`) | Waits until a date from the contact, event or a variable plus/minus an offset (minutes … business days) at an optional time; "every year" takes the next anniversary. |
| *Wait for reply* (`wait_reply`) | Checks every N minutes for a reply of the contact; `{{var.replied}}` is yes/no after the wait. |

Engine guards: at most **5 000 steps per run** (`settings.max_steps` raises it to 20 000), so no loop or go-to chain runs
away; a run that needs many steps carries on in short passes instead of blocking the server. Loops re-enter their lanes;
every pass is logged.

## Data and CRM steps

*Set variables*, *Set multiple fields*, *Clear fields*, *Copy field*, *Edit list*, *Extract JSON*, *Map value*, *Random pick*, *Code (expression)* and *Math* cover data work. *Find contact* / *Find or create contact*
find a contact by e-mail, phone or a custom field and can **switch the run to the found contact**; *Deal suchen* sets
`var.deal.*`. *Update deal*, *Update/complete task*, *Create appointment*, *Update/cancel appointment*, *DND by channel*, *Tag by
condition*, *Assign user (round robin)* (weighted, fair across restarts), *Remove from all workflows*,
*Internal notification* (app, web push, e-mail to staff, SMS to fixed numbers), *Emit custom event*,
*Create invoice / estimate*, *Create payment link*, *Create contract from template*, *Join/leave community* and
*AI social post draft* reuse the existing modules and their rules (permissions, audit log, DND, plan limits).

Per-channel **DND** is respected when sending from workflows, campaigns and the inbox: single channels (e-mail, SMS) are
blocked at send time; "all channels" sets the contact's general *Do not disturb* status.

## AI steps

*AI: Classify text*, *Extract fields from text*, *Detect sentiment*, *Summarize* and *Translate* call the
sub-account's AI (`app.services.aiRun`) with a **JSON schema**, so the answer is structured and validated: classify returns one
label from your list (or several) plus a confidence, extract fills only fields that are really in the text, sentiment
returns positive/neutral/negative and a score, summarise and translate return text. The customer's text is passed between
markers as data; instructions inside it are ignored. All calls count against the monthly AI limit and are logged. Without an
AI assistant the step fails with a clear message.

## HTTP request

*HTTP request (webhook with response)* (`http_request`): method, URL, query, headers, JSON/form/text body and authentication
(bearer, basic or API-key header) with merge fields; up to 5 **retries** on 429, 5xx and connection errors with
exponential back-off (1, 2, 4 … s) that honours `Retry-After`. The response is available as `{{var.response.data.…}}`
(name configurable); **Map response** maps single values into variables or contact fields (`data.items.0.id`,
`$status`, `$text`, `$headers.name`). Requests go through `safeFetch`: internal and private targets are blocked. Header
values and passwords are masked in the run log and in exports. Put long-lived keys in *Apps → Direct connections* rather than in steps.

## Native app steps

Twenty-three steps for popular apps, **without Composio**, built on the connector framework
(`registerConnector`, see [connectors.md](connectors.md#adding-a-native-connector)). Credentials are saved per sub-account
under *Apps → Direct connections* (secrets sealed, never returned to the browser). Where an app signs in with OAuth you can
instead enter the name of a **Nango integration** in the field *Nango integration*; the step then calls the app through
Nango's proxy (see [connectors.md](connectors.md)). All outbound calls use `safeFetch`; in the run log tokens, keys and webhook
URLs are masked.

| App | Steps | Credentials (Apps → Direct connections) | Notes |
| --- | --- | --- | --- |
| Slack | `slack_post_message` | Bot token (`xoxb-…`, scope `chat:write`, `chat:write.public` for channels without invite), default channel | Thread replies via `{{var.slack_ts}}`; provider error codes appear in the run log. Nango path prefix: none. |
| Microsoft Teams | `teams_post` | Webhook URL of a channel (Workflows "post to a channel when a webhook request is received", or the classic Incoming Webhook) | Posts an adaptive card with title, text and optional https button. Only Microsoft webhook hosts are accepted. |
| Trello | `trello_create_card` | API key + token, default list id | Due date, labels, position. Nango prefix `/1`. |
| Asana | `asana_create_task` | Personal access token, default project (or workspace) | Due date, assignee (`me`, e-mail or gid). Nango prefix `/api/1.0`. |
| ClickUp | `clickup_create_task` | Personal API token (`pk_…`), default list id | Priority 1–4, due date, assignee ids, tags. Nango prefix `/api/v2`. |
| Airtable | `airtable_create_record`, `airtable_update_record` | Personal access token (`pat…`, scopes `data.records:read/write`), default base id | Update by record id or by a lookup field; optional create-if-missing (upsert); `typecast` on. Nango prefix `/v0`. |
| Notion | `notion_create_item` | Token of the existing *Notion* connection | Reads the database schema and fills columns by type (title, rich text, number, select, multi-select, status, checkbox, date, e-mail, phone, URL); unknown columns and unsupported types are reported before anything is written. |
| Google Sheets | `gsheets_append_row`, `gsheets_update_row` | The existing *Google Sheets* connection ("Connect with Google") | Values are written `RAW` (a leading `=` is text, not a formula). Update finds the row by a value in a column (case-insensitive) and can append when missing. |
| Google Calendar | `gcal_create_event` | A connected Google calendar of a team member (*Settings → My account → Google or Outlook calendar*) or a Nango integration | Repeat-safe: the event id is derived from run and step, so a retry never creates a second event. With an attendee Google sends the invitation. Time zone and daylight saving follow the sub-account. |
| HubSpot | `hubspot_create_contact`, `hubspot_update_contact` | Private app token (`pat-…`, scopes `crm.objects.contacts.read/write`) | Create updates an existing contact on HubSpot's 409; update by id or e-mail with optional upsert. Empty fields are not sent. |
| Mailchimp | `mailchimp_add_member` | API key (`…-us21`; the data center is validated so it can never name another host) + default audience | Upsert by the MD5 member hash; `status_if_new` keeps unsubscribed members unsubscribed; double opt-in; tags; merge tags. Only for contacts with consent. Nango prefix `/3.0`. |
| Brevo | `brevo_add_contact` | API key | Creates or updates, adds to lists, phone number in international format. Only for contacts with consent. |
| Shopify | `shopify_create_discount`, `shopify_get_order` | Shop `name.myshopify.com`, Admin API token (`shpat_…`, `write_discounts`, `read_orders`), optional API version (default `2026-04`) | Admin GraphQL. The generated discount code is stable per run and step, so a retry does not create a second one. Orders by number (`#1001`) or id; a missing order sets `var.shopify_found` to false instead of failing. Orders older than 60 days need `read_all_orders`. |
| WooCommerce | `woocommerce_get_order` | Store URL (https), consumer key and secret (read) | Order status, total, items, payment method, e-mail. |
| Stripe | `stripe_create_customer`, `stripe_create_payment_link` | The sub-account's own Stripe key (*Settings → Stripe*) | Customer reuses an existing one by e-mail; the payment link creates product → price → link, each with an idempotency key (one-off or subscription, adjustable quantity, redirect). The payment appears in Stripe, HyperLevel does not book it as an invoice – use *Create invoice / payment link* for that. With a live key these are real objects. |
| Calendly | `calendly_cancel_event` | Personal access token | Takes the event URI or id (for example from a Calendly webhook via *Webhook received*). Cannot be undone. |
| Typeform | `typeform_get_response` | Personal access token (`responses:read`, `forms:read`), optional EU API address | By response id, by search term (for example the contact's e-mail) or the latest; answers as `{{var.typeform.<ref>}}` and `{{var.typeform_text}}`. |
| Zoom | `zoom_create_meeting` | Server-to-Server OAuth: account id, client id, client secret (scope `meeting:write:meeting:admin`), host e-mail | The token is cached for its lifetime. `{{var.zoom_join_url}}`, `{{var.zoom_meeting_id}}`, `{{var.zoom_password}}`; the host's start link is never stored. Zoom has no idempotency: a retry after an error can create a second meeting. |

Nango's base URL differs per provider; the steps add the path prefix that the provider's documented API needs. If a call through
Nango answers 404, compare the integration's base URL in Nango with the prefix above.

None of these steps can be verified without real credentials; the mocked tests (`tests/wfx-apps.test.ts`) pin down the
requests they send.

## Triggers

All triggers accept the **additional filters** below. Triggers that fire from time (*Schedule*, *Birthday*, *Anniversary*,
*Appointment starts soon*, *Unanswered message*, *Invoice overdue*, *Form abandoned*) run per
workflow in the background scanner and fire **once** per contact/object (`wfx_fired`). (*Task overdue* is
announced by the planner's own scan – see below.) These "already fired" marks are kept as long as the scan can still see the
record (unanswered messages 10 days, abandoned forms 7, overdue invoices 150, appointments and date triggers about a year),
then they are deleted.

Notes on the newer triggers:

- **Field changed** (`field.changed`): fires for real changes only – from the contact form, import, API, forms or a
  workflow. `{{event.field}}`, `{{event.old}}`, `{{event.new}}`; optional *from*/*to* values (case-insensitive). A workflow
  never starts itself with its own changes and chains stop at depth 4.
- **Schedule** (`schedule.cron`): five fields `m h dom mon dow`, lists, ranges, steps, names and macros (`@daily`). Evaluated on
  the **wall clock of the sub-account's time zone** (or a chosen one): a time inside the spring gap runs right after the gap, a
  doubled autumn hour fires once; missed ticks are caught up for 10 minutes. At each tick the workflow starts for all
  contacts matching the tag filters (up to *Maximum*, at most 5 000); a contact enters only once unless re-entry is allowed.
- **Birthday / anniversary**: once a year per contact at the chosen time in the zone; 29 February counts on 28 February in
  other years; offset in days before/after; `{{event.age}}` / `{{event.years}}`.
- **Missed days (server off)** – *Birthday*, *Anniversary* and *Birthday / Datum erreicht* (`date.reached`): a day whose
  time passed while the server was off (or between two scans around midnight) is caught up at the next scan, **at most 3 days
  back** (`DATE_CATCH_UP_DAYS`, `server/services/wfx-triggers.ts`); older days are skipped. It never fires twice for the same
  contact, date and year (the same records as on time: `wfx_fired`, `date_trigger_fires`), only for contacts that existed on
  that day, and only for days after the workflow was last switched on or changed – a workflow switched on today, or paused over
  the day, does not send it afterwards. The run carries `{{event.late_days}}` (1–3), so a step can say "sent late".
- **Form abandoned**: as soon as an active workflow with this trigger exists, the form remembers name, e-mail and phone
  while they are typed (nothing else) and starts the workflow when the form is not submitted after the set minutes. Partial
  entries are deleted after 3 days. Use it only if your form's privacy notice says so.
- **Page visited**: recognises the contact by the attribution visitor cookie (set with consent); at most once per contact
  and page in 30 minutes.
- **Payment failed / refunded, subscription ended**: come from Stripe webhooks; see [Self-hoster setup](#self-hoster-setup).
- **Appointment no-show / canceled / rescheduled / starts soon**, **Unanswered message**, **Invoice overdue**:
  short forms and scanners with a calendar or channel filter and grace times.
- **Invoice overdue** counts *days past due* in **calendar days of the sub-account's time zone**, like the dunning
  levels: an invoice due yesterday at 23:00 is 1 day overdue at 08:00 today (the due day itself is 0). `{{event.daysOverdue}}`
  counts the same way; 0 days fires as soon as the due time has passed.
- **Task overdue**, **Task created**, **Task status changed**, **Task assigned**, **Task completed**:
  come from the project planner ([docs/projects.md](projects.md)); the overdue scan runs there (once per task and due date),
  and the settings offer a project filter (and status, category or person where it fits). Only tasks with a contact start a
  workflow. The steps *Create project task*, *Set task status* and *Assign task* act on those tasks.
- **Custom event**: see [Custom events](#custom-events).
- **Bewertung** triggers accept `min_rating` and `max_rating`.

### Outgoing messages

Two triggers react to the sending side of a conversation:

- **Outbound message sent** (`message.outbound`) – an e-mail, SMS, chat, WhatsApp or other message to the contact went out (sent, delivered, or recorded without a provider; failed sends and drafts do not count, calls have *Anruf beendet*). Filters: channel and **sender** – *Team member*, *Campaign*, *KI*, *System* (appointment confirmations, invoices …), *Workflow*. By default messages of workflows are left out, so two automations cannot keep triggering each other; choose *Workflow* or *All, including workflows* to include them. `{{event.sender}}`, `{{event.userName}}`, `{{event.message.body}}` are available.
- **Team member replied** (`message.team_reply`) – a person answered the contact (inbox, contact page, app, API/MCP). Filters: channel and person. Typical: stop a reminder sequence, close the conversation, move the deal.

Every path a message takes out (composer, workflows, campaigns, mailbox sync, channel modules) is covered: SQL triggers on the messages table note each message that turns *sent* in a small queue, which is emptied right after each request and on every tick.

## Trigger filters

Every trigger has **Additional filters** in the editor, stored in the trigger config:

```json
{ "filters": [{ "field": "event.amount", "op": "gte", "value": "100" }], "filters_match": "all", "filter_expression": "contact.city == 'Cologne'" }
```

`field` is a contact field (`tag`, `email`, `first_name`, or `contact.custom.<key>` for a custom field), `event.…` or `var.…`; `filters_match` is `all` or
`any`; `filter_expression` is an [expression](#expression-language) and wins over the list when set.

Condition operators (also used by *If/Else*, *Go to*, *Wait until* …): `has`, `not_has`, `equals`, `not_equals`,
`contains`, `starts_with`, `ends_with`, `in`, `not_in` (comma list), `empty`, `not_empty`, `gt`, `gte`, `lt`, `lte`, `between`
(`10, 20`), `regex` (guarded), `date_before`, `date_after` (`now` or a date).

## Test runs

**Test run** in the editor (or `POST /api/workflows/:id/test-run`, MCP `ghl_workflow_test_run`) plays the workflow through
with sample data without sending or changing anything:

- Steps that only compute (**formatter, math, code, variables, find, flow control, loops, split test, waits as "would wait
  until …"**) really run; their results appear in the log and in the variables at the end.
- Steps with side effects (messages, writes, API calls, AI) show **what they would do**: the rendered inputs, marked
  "not executed".
- Sample contact (Erika Example) or a real contact that is only **read**; the event comes from the trigger's sample
  (editable JSON), plus optional preset variables. Unsaved changes can be tested without saving
  (`workflow: { trigger, steps, settings }`).
- Waits end the run with the status "would wait"; the step cap and loop caps apply.

## Run log

*History → Log* shows every step of a run with its **input**, **output**, the values it **set** and the time in
milliseconds (`GET /api/workflow-runs/:id`). Secrets (tokens, keys, passwords, webhook URLs, authorization headers) are
masked, long values are clipped. The run list itself carries only a slim log.

## Error handling

What happens when a step fails (**Settings** of the workflow and the step's own editor):

- **Per step – "Ignore errors and continue"** (`continue_on_error: true`): the error is written to the run log (marked as ignored), the
  run goes on with the next step – also when the workflow stops on errors – and nothing is reported.
- **Per workflow – "Stop on error"** (`stop_on_error`) as before: the run stops at the failing step with the status *failed*;
  without it, it logs the error and continues with the next step.
- **Per workflow – reaction** (`on_error_workflow_id`, `error_bell`, `error_email`), once per run for the first failing step that is not
  ignored (and again after a repeat that fails again):
  - **"On error: start another workflow"** runs the chosen (active) workflow for the same contact. It sees the error as
    `{{event.error.message}}`, `{{event.error.step}}` (the step's name as in the editor), `{{event.error.workflow}}`,
    `{{event.error.step_type}}`, `{{event.error.run_id}}` and `{{event.error.stopped}}`; its trigger should be *Manuell*. A run that
    is itself an error handler never starts another one (no loops). The workflow can only be one of the same sub-account (copies
    of a snapshot point at the copied handler, imports drop the setting).
  - **Bell** sends a push notification (kind *Workflow error*, switchable under *My account*) to everyone with access to the
    area *Automations*; **Email** goes to the company e-mail with the failing step, the message and the contact. At most 10 notices per
    workflow and hour.
- **Repeat from the failed step:** a stopped run offers **Retry from error** in *History* (and **Retry all from error** for the
  whole workflow): it continues at the step that failed – the steps before it do not run again – after you fixed the step or its
  cause. `POST /api/workflow-runs/:id/retry`, `POST /api/workflows/:id/retry-failed` (at most 100, oldest first). Needs an active
  workflow; the step budget starts fresh. Runs that continued after an error (no stop on error) cannot be repeated – their
  later steps already ran.
- Outgoing webhooks and REST hooks get the event **`workflow.step_failed`** `{contactId, failure: {workflowId, workflowName, runId,
  stepId, stepType, step, message, stopped, at}}` for workflows with a reaction set up. Test runs report nothing.

## Versions, draft and publish

- Every saved change (editor, API, MCP, import) creates a **version** (hash-deduplicated, the last 50 are kept) with the
  user and a short summary ("2 steps added · 1 changed").
- **Draft**: *Versions → Save current state as draft* stores the editor state without touching the live workflow
  (`PUT /api/workflows/:id/draft`). **Publish draft** (`POST …/publish`, optional note) replaces the workflow and
  becomes a version. *Restore as draft* puts an old version into the draft; nothing goes live until you publish.
- Saving in the editor stays immediate, as before – the draft is for bigger rebuilds that you test first.

## Import and export

*Settings → Export as JSON* (one workflow), *Export all* and *Import* on the list. The format is
`gohigh-workflow` (one) or `gohigh-workflows` (bundle), version 1:

```json
{ "format": "gohigh-workflow", "version": 1, "workflow": { "name": "…", "trigger": { "type": "…", "config": {} }, "steps": [], "settings": {} }, "references": ["pipeline_id:…"] }
```

Secrets in header rows and passwords of HTTP steps are blanked on export. On import all step ids are regenerated (go-to
targets are rewritten), the workflow is created as a **draft** (never active), and references to pipelines, forms,
calendars, workflows, products, groups, courses, links and templates that do not exist in the target sub-account come back as
**warnings**.

## Custom events

`POST /api/custom-events` with `{ "name": "order_shipped", "email": "a@example.com", "create": true, "data": { … } }`
(contact by `contact_id`, `email` or `phone`; `create` makes the contact if needed; data up to 50 KB) fires the trigger
**Custom event** (name empty = any). The data is `{{event.<field>}}`. The same works from MCP (`ghl_emit_event`) and from the step
*Emit custom event*. Chains are limited to 4 levels and a workflow never starts itself.

## API and MCP

| Endpoint | Purpose |
| --- | --- |
| `GET /api/workflow-catalog?q=&category=&kind=&compact=1` | Actions and triggers with category, docs, fields, samples, function reference and counts |
| `POST /api/workflows/:id/test-run` | Dry run (see above) |
| `GET /api/workflow-runs/:id` | Full run log of one run |
| `GET /api/workflows/:id/split-stats` | Split-test results per path |
| `POST /api/workflow-runs/:id/retry`, `POST /api/workflows/:id/retry-failed` | Repeat a stopped run (or all of them) from the failed step |
| `GET /api/workflows/:id/versions`, `GET …/versions/:n`, `POST …/versions/:n/restore` | Versions |
| `GET/PUT/DELETE /api/workflows/:id/draft`, `POST /api/workflows/:id/publish` | Draft and publish |
| `GET /api/workflows/:id/export`, `GET /api/workflow-export`, `POST /api/workflow-import` | Export and import |
| `POST /api/workflows/:id/copy` `{steps}`, `POST /api/workflows/:id/paste` `{data, existing_ids?}` | [Copy and paste](#copy-and-paste): the clean `gohigh-steps` copy, and steps with new ids plus warnings |
| `POST /api/workflows/:id/validate` `{steps?}` | [Validation](#validation) of unsaved (or the stored) steps → `{ok, issues}` |
| `POST /api/custom-events` | Fire a custom event |
| `GET /api/connector-apps/google-calendars` | Google calendar connections usable by the Calendar step |
| `POST /api/public/forms/:id/partial` | Public beacon of the form-abandoned trigger (stores only while such a workflow is active) |

All routes belong to the permission area **Automations** (`workflows`), are scoped to the sub-account of the session or API key
and end up in the audit log like every other write. MCP tools: `ghl_workflow_catalog`, `ghl_workflow_test_run`,
`ghl_workflow_export`, `ghl_workflow_import`, `ghl_emit_event`. There are no mobile-app endpoints for this feature – workflows are edited on a
desktop screen.

## Limits and safety

- Expression evaluator: see [Expression language](#expression-language). Regular expressions are guarded everywhere (text
  steps, conditions, form patterns of apps).
- Per run: 5 000 steps (raise with `settings.max_steps` to 20 000), loops 100/500 items, go-to 10/100 jumps, HTTP retries 5.
- The loop and go-to guards do not throw – they continue after the limit and say so in the log.
- Native app steps validate every host (Shopify `*.myshopify.com`, Mailchimp data center, Teams webhook hosts, https only for
  WooCommerce) and use `safeFetch`; the Stripe steps use the sub-account's own key with idempotency keys.
- Secrets never reach the browser, the run log or exports.

## Self-hoster setup

| Feature | What to set up |
| --- | --- |
| Payment triggers | In the Stripe webhook add `invoice.payment_failed`, `checkout.session.async_payment_failed`, `charge.refunded` and `customer.subscription.deleted` ([stripe.md](stripe.md)). |
| Google Sheets / Calendar steps | Agency → Integrationen: the Google OAuth app; add the redirect URI of Google Sheets (`/oauth/google/sheets/callback`) and enable the Sheets API; for Calendar connect a calendar under *Settings → My account → Google or Outlook calendar* (needs the Calendar API). |
| App steps | Per sub-account under *Apps → Direct connections*; see the table above. For OAuth apps set up [Nango](connectors.md) and enter the integration name. |
| Form abandoned | Nothing – add the privacy notice to the form. The beacon is public but only stores while an active workflow uses the trigger. |
| AI steps | An AI connection or the agency's AI assistant (see [ai-providers.md](ai-providers.md)). |
| Cron/scanner triggers | Nothing – they run in the server's tick (the same as waits). Keep the server's clock and the sub-account's time zone correct. |

No new npm packages are used.

## Adding your own step

Modules register steps through the hooks on `app.services`:

- `workflowActions[type] = (run, step, vars, flowCtx) => string | ActionOutcome` – the handler.
- `workflowActionMeta[type]` – the description for the picker and the generated form (`ActionMeta`: label, category,
  summary, doc, `fields`, `provides`, `pure` (allowed in test runs), `needs`, `app`, `sample`).
- `workflowTriggers` (type names), `workflowTriggerMeta[type]` (`TriggerMeta` with `fields` and a `sample` event) and
  `workflowTriggerFilters[type] = (config, data) => boolean`.
- `workflowStepCleaners[type]` (and `'*'`) – normalise or reject a step when a workflow is saved.
- `workflowStepSkips` – a list of `(step) => reason | undefined`; a reason makes the engine skip the step with that log line
  (used by [pausing](#pause-a-step)).
- `registerActions` / `registerActionMeta` / `registerTriggers` in `server/services/wfx-kit.ts` do the bookkeeping.

An `ActionOutcome` may carry `result` (log line), `output`, `vars`, `fields` (contact fields to write), `goto`, `enter`
(a lane of a container), `wait_until`, `stay`, `end` and `contact_id` (switch contact). The code is split in
`server/services/wfx-*.ts` (data, flow, AI, HTTP, catalogue, triggers helpers) and `server/modules/wfx-*.ts`,
`connector-apps-*.ts`; none of it lives in `main.ts`, `server.ts`, the state store or `protocol.ts`.

**What the tests check for you.** `tests/wfx-counts.test.ts` fails when a registered step or trigger is missing from the
catalogue (or has no label, summary or category). `tests/wfx-sweep.test.ts` walks the catalogue: it fires the event of
**every** trigger (with its `sample`) and expects a run, and runs **every** action with its `sample` settings behind the
outbound guard, expecting a result or a readable English error – never a JavaScript error name or a stack frame. A new step
that has no `sample` is run with empty settings, so give it one. What a step actually does still needs its own test.

## All actions

### Flow & Logik

| Action (name in the UI) | Type | Sets |
| --- | --- | --- |
| Remove from all workflows | `remove_all_workflows` |  |
| Remove from workflow | `remove_from_workflow` |  |
| Emit custom event | `emit_event` |  |
| Ende | `end` |  |
| Add to another workflow | `add_to_workflow` |  |
| Loop (for each item) | `loop` | `var.item` `var.index` |
| Split test (A/B/n) | `split_test` |  |
| Go to step | `goto` |  |
| Drip release | `drip` |  |
| Wait | `wait` |  |
| Wait for reply | `wait_reply` | `var.replied` |
| Wait for time window | `wait_window` |  |
| Wait until condition | `wait_until` |  |
| Wait until date (relative) | `wait_date` |  |
| If / else | `if` |  |
| Goal reached → jump | `goal_jump` |  |
| Goal reached? → end | `goal` |  |

### Daten & Formatierung

| Action (name in the UI) | Type | Sets |
| --- | --- | --- |
| Code (expression) | `code` |  |
| Date / time | `format_date` |  |
| Copy field | `copy_field` |  |
| Clear fields | `clear_fields` |  |
| Extract JSON | `json_extract` |  |
| Edit list | `array_op` |  |
| Set multiple fields | `set_fields` |  |
| Math | `math` |  |
| Format text | `format_text` |  |
| Set variables | `set_variable` |  |
| Map value | `value_map` |  |
| Format number | `format_number` |  |
| Random pick | `random_pick` |  |

### Kontakte & CRM

| Action (name in the UI) | Type | Sets |
| --- | --- | --- |
| Update / complete task | `update_task` |  |
| Create task | `create_task` |  |
| Create project task | `pm_create_task` |  |
| Set task status | `pm_move_task` |  |
| Assign task | `pm_assign_task` |  |
| Associate records | `associate_records` |  |
| DND by channel | `update_dnd` |  |
| Set field | `update_field` |  |
| Update company/record | `update_record` |  |
| Create company/record | `create_record` |  |
| Find contact | `find_contact` | `var.contact_found` `var.found_contact` |
| Find or create contact | `find_or_create_contact` | `var.contact_found` `var.contact_created` `var.found_contact` |
| Do not disturb | `set_dnd` |  |
| Add note | `add_note` |  |
| Assign user (round robin) | `assign_user` | `var.assigned_user` |
| Remove tag | `remove_tag` |  |
| Add tag | `add_tag` |  |
| Tag by condition | `tag_if` |  |
| Update / escalate ticket | `ticket_update` |  |
| Create ticket | `ticket_create` |  |
| Mark as spam and block | `block_contact` |  |
| Unblock contact | `unblock_contact` |  |

### Vertrieb & Termine

| Action (name in the UI) | Type | Sets |
| --- | --- | --- |
| Update deal | `update_opportunity` |  |
| Find deal | `find_opportunity` | `var.deal_found` `var.deal` |
| Create opportunity | `create_opportunity` |  |
| Move opportunity | `move_opportunity` |  |
| Opportunity status | `set_opportunity_status` |  |
| Update / cancel appointment | `update_appointment` |  |
| Create appointment | `create_appointment` | `var.appointment_id` |
| Enroll in sequence | `sequence_enroll` |  |

### Nachrichten & Benachrichtigungen

| Action (name in the UI) | Type | Sets |
| --- | --- | --- |
| Notify Slack/Discord | `chat_notify` |  |
| Request a review | `review_request` |  |
| Send Discord message | `discord_send` |  |
| Send email | `send_email` |  |
| Internal notification | `notify_user` |  |
| Push to contact | `push_contact` |  |
| Send SMS | `send_sms` |  |
| Notify team | `notify` |  |
| Send Telegram message | `telegram_send` |  |
| Send WhatsApp | `whatsapp_send` |  |
| Assign conversation | `inbox_assign` | `var.inbox_assignee` |
| Set conversation status | `inbox_set_status` |  |
| Add internal conversation note | `inbox_note` |  |
| Send message with buttons (Instagram/Messenger/WhatsApp) | `meta_buttons_send` |  |
| Start AI call (Voice AI) | `voice_ai_call` |  |

### Payments & contracts

| Action (name in the UI) | Type | Sets |
| --- | --- | --- |
| Create invoice / estimate | `invoice_create` | `var.invoice_url` `var.invoice_number` `var.invoice_id` |
| Create contract from template | `contract_send` | `var.contract_url` `var.contract_id` |
| Create payment link | `payment_link` | `var.payment_url` |
| Send card update link | `dunning_send_link` | `var.billing_url` |
| Send invoice reminder | `invoice_dunning_send` | `var.dunning_level` |
| Create one-time discount code | `coupon_create` | `var.coupon_code` `var.coupon_expires` |
| Credit loyalty points | `loyalty_points` | `var.loyalty_balance` |

### Inhalte, Kurse & Community

| Action (name in the UI) | Type | Sets |
| --- | --- | --- |
| Leave community | `community_leave` |  |
| Create Google post | `google_post` |  |
| Join community | `community_join` |  |
| Revoke course access | `course_revoke` |  |
| Grant course access | `course_grant` |  |
| Create shorts from video | `shorts_create` |  |
| Create social post | `social_post` |  |
| AI social post draft | `social_draft` |  |
| Recycle video | `video_recycle` |  |
| Register contact for webinar | `webinar_register` | `var.webinar_join_url` `var.webinar_session` |
| Grant community badge | `community_grant_badge` |  |
| Send community message (as team) | `community_send_dm` |  |
| Award community points | `community_award_points` |  |
| Write community post (as team) | `community_post` |  |
| Issue certificate | `certificate_issue` | `var.certificate_url` `var.certificate_pdf_url` `var.certificate_number` |

### KI

| Action (name in the UI) | Type | Sets |
| --- | --- | --- |
| Run AI agent | `agent_run` |  |
| Generate AI image | `genmedia_image` |  |
| Generate AI text | `ai_text` |  |
| Generate AI video | `genmedia_video` |  |
| AI: Extract fields from text | `ai_extract` |  |
| AI: Detect sentiment | `ai_sentiment` | `var.stimmung` `var.stimmung_wert` |
| AI: Classify text | `ai_classify` | `var.kategorie` `var.kategorie_sicherheit` |
| AI: Translate | `ai_translate` | `var.uebersetzung` `var.uebersetzung_quelle` |
| AI: Summarize | `ai_summarize` | `var.zusammenfassung` |
| Text to speech | `genmedia_tts` |  |

### Webhooks & APIs

| Action (name in the UI) | Type | Sets |
| --- | --- | --- |
| Create GitHub issue for Codex | `github_issue` |  |
| HTTP request (webhook with response) | `http_request` | `var.response` |
| Webhook aufrufen | `webhook` |  |

### Apps (direkt)

| Action (name in the UI) | Type | Sets |
| --- | --- | --- |
| Airtable: Update record | `airtable_update_record` | `var.airtable_record_id` `var.airtable_found` |
| Airtable: Create record | `airtable_create_record` | `var.airtable_record_id` |
| Asana: Create task | `asana_create_task` | `var.asana_task_url` `var.asana_task_gid` |
| Brevo: Add contact | `brevo_add_contact` | `var.brevo_contact_id` |
| Calendly: Cancel appointment | `calendly_cancel_event` | `var.calendly_cancelled` |
| ClickUp: Create task | `clickup_create_task` | `var.clickup_task_url` `var.clickup_task_id` |
| Google Calendar: Create event | `gcal_create_event` | `var.gcal_event_url` `var.gcal_event_id` |
| Google Sheets: Update row | `gsheets_update_row` | `var.sheet_row` |
| Google Sheets: Append row | `gsheets_append_row` | `var.sheet_range` |
| HubSpot: Update contact | `hubspot_update_contact` | `var.hubspot_contact_id` `var.hubspot_found` |
| HubSpot: Create contact | `hubspot_create_contact` | `var.hubspot_contact_id` `var.hubspot_created` |
| Mailchimp: Add to audience | `mailchimp_add_member` | `var.mailchimp_status` `var.mailchimp_member_id` |
| Append to Notion page | `notion_append` |  |
| Notion: Create database item | `notion_create_item` | `var.notion_page_url` `var.notion_page_id` |
| Shopify: Get order | `shopify_get_order` | `var.shopify_found` `var.shopify_order_status` `var.shopify_fulfillment` `var.shopify_order_total` `var.shopify_order_items` `var.shopify_order_email` |
| Shopify: Create discount code | `shopify_create_discount` | `var.discount_code` `var.discount_id` |
| Slack: Post channel message | `slack_post_message` | `var.slack_ts` `var.slack_channel` |
| Stripe: Create customer | `stripe_create_customer` | `var.stripe_customer_id` `var.stripe_customer_created` |
| Stripe: Create payment link | `stripe_create_payment_link` | `var.stripe_payment_link` `var.stripe_payment_link_id` |
| Teams: Post channel message | `teams_post` |  |
| Trello: Create card | `trello_create_card` | `var.trello_card_url` `var.trello_card_id` |
| Typeform: Get response | `typeform_get_response` | `var.typeform_found` `var.typeform` `var.typeform_text` `var.typeform_response_id` `var.typeform_hidden` |
| WooCommerce: Get order | `woocommerce_get_order` | `var.woo_found` `var.woo_order_status` `var.woo_order_total` `var.woo_order_items` `var.woo_order_email` |
| Zoom: Create meeting | `zoom_create_meeting` | `var.zoom_join_url` `var.zoom_meeting_id` `var.zoom_password` |
| Run plugin action | `plugin_action` |  |

### Apps (Composio, Nango, MCP)

| Action (name in the UI) | Type | Sets |
| --- | --- | --- |
| Call API through Nango | `nango_request` |  |
| Run app action (Composio) | `composio_action` |  |
| AI agent with apps (Composio) | `composio_ai` |  |
| Run MCP tool | `mcp_tool` |  |

## All triggers

### Contacts

| Trigger (name in the UI) | Type | Settings |
| --- | --- | --- |
| Contact created | `contact.created` |  |
| Tag added | `contact.tag_added` |  |
| Tag removed | `contact.tag_removed` |  |
| Contact updated | `contact.updated` |  |
| Contact unsubscribed | `contact.unsubscribed` |  |
| Company created | `company.created` |  |
| Company updated | `company.updated` |  |
| Company property changed | `company.property_changed` |  |
| Custom object record created | `record.created` |  |
| Custom object record updated | `record.updated` |  |
| Record property changed | `record.property_changed` |  |
| Lead score threshold reached | `lead_score.threshold_reached` |  |
| Lead score changed | `lead_score.changed` |  |
| Field changed (alt → neu) | `field.changed` | Feld, Alter Wert (optional), Neuer Wert (optional), Nur wenn das Feld jetzt leer ist |
| Contact owner changed | `contact.owner_changed` |  |
| Contact enters a segment | `segment.entered` | Segment ID (blank = every observed segment) |
| Contact leaves a segment | `segment.left` | Segment ID (blank = every observed segment) |
| Consent confirmed | `consent.confirmed` | Channel, purpose |
| Consent revoked | `consent.revoked` | Channel |
| Follow-up due | `contact.follow_up_due` |  |

### Nachrichten & Anrufe

| Trigger (name in the UI) | Type | Settings |
| --- | --- | --- |
| Message received | `message.inbound` |  |
| Email opened | `email.opened` |  |
| Email link clicked | `email.clicked` |  |

Both e-mail triggers fire for **people only**: Apple Mail Privacy Protection, image proxies and link scanners are recognised and start nothing ([docs/email-tracking.md](email-tracking.md)).

| AI assistant hands over to team | `ai.handoff` |  |
| Call missed | `call.missed` |  |
| Voicemail received | `call.voicemail` |  |
| Call ended | `call.completed` |  |
| AI call ended | `voice_ai.completed` |  |
| Telegram bot started | `telegram.started` |  |
| Email bounced | `email.bounced` |  |
| Email reported as spam | `email.complained` |  |
| Unanswered message | `conversation.unanswered` | Unanswered for … minutes, channel |
| Conversation assigned | `conversation.assigned` | Assigned to |
| Conversation status changed | `conversation.status_changed` | New status |
| Inbox response deadline exceeded | `conversation.sla_breached` | Deadline type |
| Power dialer: Call completed | `dialer.disposition` | Outcome (key) |
| Call analyzed | `call.analyzed` | Sentiment |
| New social comment (Facebook/Instagram/YouTube/LinkedIn) | `social_comment.received` | Platform only |
| AI call: answered | `voice_ai_call.answered` |  |
| AI call: appointment booked | `voice_ai_call.booked` |  |
| AI call: no answer | `voice_ai_call.no_answer` |  |
| AI call: voicemail | `voice_ai_call.voicemail` |  |
| Outbound message sent | `message.outbound` | Kanal, Absender |
| Team member replied | `message.team_reply` | Kanal, Team member |

### Termine & Vertrieb

| Trigger (name in the UI) | Type | Settings |
| --- | --- | --- |
| Appointment booked | `appointment.booked` |  |
| Appointment status changed | `appointment.status_changed` |  |
| Opportunity created | `opportunity.created` |  |
| Pipeline stage changed | `opportunity.stage_changed` |  |
| Opportunity status changed | `opportunity.status_changed` |  |
| Task completed | `task.completed` |  |
| Stock below minimum | `stock.low` |  |
| Purchase order received | `purchase_order.received` |  |
| Task created (Projektplanung) | `task.created` | Projekt |
| Task status changed (Projektplanung) | `task.status_changed` | Projekt, Status, Kategorie |
| Task assigned (Projektplanung) | `task.assigned` | Projekt, Person |
| Project budget threshold reached | `project.budget_threshold` | Project ID only, budget, only at threshold (%) |
| Quote approval requested | `quote.approval_requested` |  |
| Quote approval decided | `quote.approval_decided` |  |
| Appointment no-show | `appointment.noshow` | Calendar |
| Appointment canceled | `appointment.cancelled` | Calendar |
| Appointment rescheduled | `appointment.rescheduled` | Calendar |
| Appointment starts soon | `appointment.starts_soon` | Kalender, Minuten vor Beginn |
| Task overdue | `task.overdue` | Projekt |
| Quote sent | `quote.sent` |  |
| Quote viewed | `quote.viewed` |  |
| Quote accepted and signed | `quote.accepted` |  |
| Quote declined | `quote.declined` |  |
| Quote expired | `quote.expired` |  |
| Quote invoice paid | `quote.paid` |  |
| Sequence reply received | `sequence.replied` |  |
| Sequence completed | `sequence.finished` |  |
| Sequence ended | `sequence.stopped` |  |
| Meeting note created | `meeting_note.added` |  |

### Payments

| Trigger (name in the UI) | Type | Settings |
| --- | --- | --- |
| Invoice paid | `invoice.paid` |  |
| Receipt received (accounting) | `receipt.received` |  |
| Receipt booked (accounting) | `receipt.booked` |  |
| Product purchased | `product.purchased` |  |
| Contract signed | `contract.signed` |  |
| Contract declined | `contract.declined` |  |
| Contract signer signed | `contract.signer_signed` |  |
| Loyalty points credited | `loyalty.points_earned` |  |
| Loyalty tier reached | `loyalty.tier_reached` | `tier` |
| New affiliate | `affiliate.created` |  |
| Commission created | `affiliate.commission_created` |  |
| Payment failed | `payment.failed` | Product |
| Checkout abandoned | `checkout.abandoned` | Product |
| Payment refunded | `payment.refunded` | Product, full refunds only |
| Subscription canceled / ended | `product.subscription_ended` | Product |
| Invoice overdue | `invoice.overdue` | Days past due |
| Recurring invoice created | `invoice.created` |  |
| Estimate accepted | `estimate.accepted` |  |
| Form paid | `form.paid` | Form ID only, product ID only |
| Payment plan completed | `payment_plan.completed` | Product only |
| Payment plan defaulted | `payment_plan.defaulted` | Product only |
| Payment failed (subscription/installment) | `dunning.started` | Product only |
| Dunning: payment permanently failed | `dunning.final_failed` | Product only |
| Dunning: payment recovered | `dunning.recovered` | Product only |
| Invoice reminder sent | `invoice.dunning_sent` | Dunning level only (key, e.g. dunning2) |
| SEPA mandate signed | `sepa.mandate_signed` |  |
| SEPA direct debit returned | `sepa.returned` |  |
| Store: Order placed | `store.order_placed` | Product ID only |
| Store: Order paid | `store.order_paid` | Product ID only |
| Store: Order shipped | `store.order_shipped` |  |
| Event tickets ordered | `tickets.ordered` |  |

### Formulare, Seiten & Links

| Trigger (name in the UI) | Type | Settings |
| --- | --- | --- |
| Form submitted | `form.submitted` |  |
| Trigger link clicked | `link.clicked` |  |
| Form abandoned | `form.abandoned` | Form, abandoned after … minutes without submission |
| Page visited | `page.visited` | Funnel, page, path contains |
| New lead from ad (Meta Lead Ads) | `ads.lead` | Form ID, campaign ID, platform |
| Form scored (points / result) | `form.scored` | Form ID only, only when result has a tag |
| Registered for webinar | `webinar.registered` | Webinar |
| Attended webinar | `webinar.attended` | Webinar |
| Missed webinar | `webinar.missed` | Webinar |
| Webinar watched (percentage) | `webinar.watched_percent` | Webinar, at least … percent watched |
| Clicked webinar offer | `webinar.cta_clicked` | Webinar |
| Webinar replay watched | `webinar.replay_watched` | Webinar |
| Comment keyword matched (Instagram/Facebook) | `igcomment.matched` | Rule ID only, platform only |

### Zeit & Datum

| Trigger (name in the UI) | Type | Settings |
| --- | --- | --- |
| Birthday / date reached | `date.reached` |  |
| Birthday | `contact.birthday` | Days before (−) / after (+), time, time zone |
| Anniversary (customer since …) | `contact.anniversary` | Date field, minimum years, days before (−) / after (+), time, time zone |
| Schedule (Cron) | `schedule.cron` | Schedule, time zone, contacts with all tags only, contacts with any of these tags only, exclude these tags, maximum contacts per start |

### Kurse, Community & Bewertungen

| Trigger (name in the UI) | Type | Settings |
| --- | --- | --- |
| Review received | `review.received` |  |
| Course access granted | `course.enrolled` |  |
| Course started | `course.started` |  |
| Lesson completed | `lesson.completed` |  |
| Course completed | `course.completed` |  |
| New Google review | `google_review.received` |  |
| Community post created | `community.post_created` |  |
| Member joined group | `community.member_joined` |  |
| Level erreicht | `community.level_reached` |  |
| Kurszugang entzogen | `course.access_revoked` |  |
| Lesson comment posted | `course.comment_posted` | Course only |
| Course reviewed | `course.review_posted` | Course only, minimum stars |
| Learning path access granted | `course.path_enrolled` | Learning path ID only |
| Learning path completed | `course.path_completed` | Learning path ID only |
| Joined cohort | `course.cohort_joined` | Course only |
| Member left community | `community.member_left` | Community group |
| Community trial started | `community.trial_started` | Community group, tier ID |
| Community trial converted to subscription | `community.trial_converted` | Community group, tier ID |
| Join request submitted | `community.join_requested` | Community group |
| Challenge started | `community.challenge_joined` | Community group, challenge ID |
| Challenge completed | `community.challenge_completed` | Community group, challenge ID |
| Badge earned | `community.badge_earned` | Community group, badge ID |
| Community message received | `community.dm_received` | Direction |
| Live call attended | `community.event_attended` | Community group, event ID |
| Quiz passed | `quiz.passed` | Course only, quiz ID only |
| Quiz failed | `quiz.failed` | Course only, quiz ID only |
| Assignment submitted | `assignment.submitted` | Course only |
| Assignment reviewed | `assignment.reviewed` | Course only, result only |
| Certificate issued | `certificate.issued` | Course only |

### Service & Tickets

| Trigger (name in the UI) | Type | Settings |
| --- | --- | --- |
| Ticket created | `ticket.created` |  |
| Ticket status changed | `ticket.status_changed` |  |
| Ticket zugewiesen | `ticket.assigned` |  |
| SLA approaching | `sla.warning` |  |
| SLA breached | `sla.breached` |  |
| Health-Score gesunken | `health_score.dropped` |  |
| Zufriedenheit bewertet (CSAT) | `csat.received` |  |
| NPS response received | `nps.received` |  |

### System & Integrationen

| Trigger (name in the UI) | Type | Settings |
| --- | --- | --- |
| Manual (contact / bulk action) | `manual` |  |
| Abwesenheit beantragt (Personal) | `absence.requested` |  |
| Abwesenheit genehmigt (Personal) | `absence.approved` |  |
| Absence request rejected (HR) | `absence.rejected` |  |
| Eingehender Webhook | `webhook` |  |
| Webhook received (mit Feldzuordnung) | `webhook.received` |  |
| Shorts fertig (Video-Studio) | `shorts.ready` |  |
| App-Ereignis (Composio) | `composio.event` |  |
| KI-Medium fertig (KI-Studio) | `genmedia.completed` |  |
| Custom event | `event.custom` | Name des Ereignisses |

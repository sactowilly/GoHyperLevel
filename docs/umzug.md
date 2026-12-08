<a id="umzug-switch-over-importers"></a>

# Migration imports

**Migration** (under *Settings → Migration* and *Agency → Migration*) moves an existing business to HyperLevel: contacts, tags, custom fields and consent; lists and segments; companies; deals and pipelines; notes and tasks; email templates; products and courses; helpdesk tickets and help-center articles; conversations; **projects and tasks, wiki pages, tables as custom objects**; forms and responses; calendars and appointments; and accounting documents as history. Sources include **Mailchimp, ActiveCampaign, Kit (ConvertKit), Kajabi, Teachable, Keap, Pipedrive, systeme.io, Klaviyo, Brevo, KlickTipp, ManyChat, Zendesk, Intercom, Salesforce, Zoho CRM, monday.com, ClickUp, Notion, Airtable, Typeform, Calendly, Lexware Office (lexoffice) and sevDesk**. Connect through each tool's public REST API with an API key, or upload export files. The wizard previews the data, maps fields and runs a dry run before starting a resumable, idempotent, **undoable** background import.

Everything is scoped to a sub-account (the wizard asks you to choose one if you have several). The menu entry and API require access to the **Settings** area for member accounts.

- [How it works](#how-it-works)
- [Sources: what moves, what does not, where to get the key](#sources)
- [Switching from another tool](#switching-from-another-tool-provider-guides)
- [Field mapping](#field-mapping)
- [Duplicates, merging and re-runs](#duplicates-merging-and-re-runs)
- [Unsubscribed and consent](#unsubscribed-and-consent)
- [Consent ledger and reference lists](#consent-ledger-and-reference-lists)
- [Projects, pages, tables, forms, calendars and documents](#projects-pages-tables-forms-calendars-and-documents)
- [Dry run, pause, resume and undo](#dry-run-pause-resume-and-undo)
- [Export files](#export-files)
- [Data protection and security](#data-protection-and-security)
- [Set up (self-hosters)](#self-hosting)
- [REST API and MCP tools](#rest-api-and-mcp-tools)
- [For developers](#for-developers)

## How it works

1. **Source** – pick the tool you are leaving.
2. **Connect** – paste the API key (encrypted on your server and read only during import) *or* upload export files. The card on the right explains where to get the key; *What does not come over* lists anything the source cannot provide.
3. **Preview** – counts per part (contacts, lists, deals …), the parts to take along (each with a note on what happens to it), warnings, the field mapping and the settings. Nothing has been written yet.
4. **Dry run** (optional but recommended) – reads the source and reports what would be created or updated. Nothing is written; it reads at most the first records of each part, so the numbers are a sample.
5. **Import** – runs in the background with a progress bar, step indicators and a log. You can leave the page; the running job appears again when you return. **Pause** stops after the current page; **Resume** continues from the same point.
6. **Report** – shows created, updated, skipped and failed records for each type, plus warnings in plain English (for example, a segment converted to a static list, a template with unrecognized merge tags, or an automation that needs review).
7. **Undo** – one button takes a whole import back (see below). Every import and undo is in the audit log (*umzug.import.start/done/failed*, *umzug.dryrun.\**, *umzug.undo.\**).

## Sources

| Source | Through the API | From files |
| --- | --- | --- |
| Mailchimp | audiences, members (merge fields, tags, status), segments, templates, optional campaign history | audience export (CSV/ZIP), template HTML |
| ActiveCampaign | contacts with lists, tags and fields, accounts, deals with pipelines and stages, notes, automations as workflow drafts | contacts CSV, deals CSV |
| Kit (ConvertKit) | subscribers with tags and fields, forms as form drafts, sequences as workflow drafts, broadcasts as templates | subscribers CSV |
| Kajabi | contacts with tags, offers as products, products as courses, purchases as course access | contacts CSV, course structure (CSV/JSON), purchases CSV |
| Teachable | students, courses with sections and lessons (drafts), pricing plans as products, enrolments with progress | students CSV, course structure, enrolments CSV |
| Keap | contacts with tags and fields, companies, opportunities as deals, notes, tasks, products | contacts CSV, opportunities CSV |
| Pipedrive | persons with custom fields, organisations, pipelines with stages, deals, activities as tasks, notes | persons CSV, deals CSV |
| systeme.io | contacts with tags, fields and state (consent ledger), products with price plans, courses with modules and lectures (structure), course access, community members, newsletters, e-mail campaigns and automation rules as workflow drafts, funnels as a reference list | contacts CSV |
| Klaviyo | profiles with properties and e-mail/SMS consent (consent ledger), lists and segments as tags (segments also as smart lists), templates, flows as a reference list | profile export CSV |
| Brevo | contacts with attributes, list membership and blocklist state (email and SMS) and double opt-in into the consent ledger, lists and segments as tags, templates | contacts CSV |
| KlickTipp | contacts with fields and tags, opt-in status and time into the consent ledger (API: active contacts; export file: everybody) | contacts CSV |
| ManyChat | tags and a reference list of flows, tags and fields through the API; contacts from the export file (opt-in columns into the consent ledger) | contacts CSV |
| Zendesk | end users as contacts, organizations as companies, tickets with every comment (customer, team, internal notes), help-center articles as knowledge-base drafts | – |
| Intercom | contacts (users and leads) with attributes, tags and company, companies, conversations with all messages as inbox history (internal notes as notes), help-center articles as knowledge-base drafts | contacts CSV |
| Salesforce | accounts as companies, contacts and leads (with your own fields), opportunities as deals with the org's stages, tasks | contacts CSV, opportunities CSV |
| Zoho CRM | accounts as companies, contacts and leads (with your own fields), deals with the pipelines and stages of the account, tasks, notes | contacts CSV, deals CSV |
| monday.com | boards as projects (groups → sections, status column → statuses, other columns → project fields), items as tasks, subitems as subtasks, updates as comments, docs as wiki pages | – |
| ClickUp | lists as projects (statuses, custom fields), tasks with subtasks, checklists, estimates, tags and comments, Docs with their pages as wiki | – |
| Notion | databases with a status property as projects with tasks (page content as description), other databases as custom objects with typed properties and relations as links, pages as a wiki tree, comments | – |
| Airtable | tables as custom objects (field types, choices, primary field), records, linked records as links | – |
| Typeform | forms as form drafts, every completed response as an answer sheet, respondents as contacts (optional) | – |
| Calendly | event types as inactive calendars (weekly and date-specific hours), scheduled events as appointments (one per invitee, cancelled ones marked), invitees as contacts | – |
| Lexware Office (lexoffice) | customers as contacts and companies; invoices, credit notes, quotations, order confirmations, delivery notes and reminders as read-only history entries on the contact | – |
| sevDesk | customers and prospects as contacts and companies; invoices, credit notes, quotations, order confirmations and delivery notes as read-only history entries on the contact | – |

All vendor traffic is plain HTTPS to the vendor's documented API host, with retries and `Retry-After` handling for rate limits. HyperLevel never follows links or hosts a response hands back, and an API key is only ever sent to its own vendor host.

### Mailchimp

- **Moves:** audiences (each becomes the tag *List: …*), members with merge fields (name, address, phone, birthday and your own merge fields), member tags, status; static and saved segments (tag plus a smart list – a dynamic segment becomes a static list of the current members, with a warning); templates (HTML, merge tags converted to `{{contact.…}}`); optionally the last 20 sent campaigns as a note per contact (*Campaign received / opened*).
- **Does not move:** reports and statistics, automations (customer journeys are not readable through the API – rebuild them as a workflow), landing pages, forms, pop-ups and websites; images inside templates stay linked at Mailchimp – download and re-upload them before you cancel.
- **API key:** Mailchimp → profile → *Extras* → *API keys* → *Create A Key*. Paste it **with** the part after the dash (`…-us12`). Read access is enough; delete the key afterwards.

### ActiveCampaign

- **Moves:** contacts (lists become the tags *List: …*, tags, custom fields), accounts as companies, deals with pipelines and stages, notes, and – optional – automations as **workflow drafts** marked *review needed*: common triggers and actions are translated, the rest becomes a note holding the original.
- **Does not move:** campaign content and statistics, forms, landing pages, site tracking, custom deal fields and deal tasks, scoring rules and condition-based segments; automations only as drafts (branches, goals and conditions are yours to rebuild).
- **API key:** In ActiveCampaign, open **Settings → Developers → API access** to find the API URL (`https://<account>.api-us1.com`) and key. Only hosts of the form `*.api-us*.com` / `*.activehosted.com` are accepted.

### Kit (ConvertKit)

- **Moves:** subscribers (tags, custom fields; unsubscribed, bounced and complained become *Do not disturb* plus a tag), forms as form drafts (name and standard fields), broadcasts as email templates (with the HTML of the sent broadcast), and – optional – sequences as workflow drafts.
- **Does not move:** the e-mails *inside* sequences (the API does not provide them – the draft says so), landing pages, form design, commerce products, visual automations, condition-based segments.
- **API key:** Kit → *Settings* → *Developer* → *API Keys* → *Add a new API Key* (a **v4** key, not the old *API Secret*).

### Kajabi

- **Moves:** contacts with tags (unsubscribed ones get *Do not disturb*), offers as products, products as courses (without lessons), purchases as course access.
- **Does not move:** lessons, videos and files (the API does not provide them – use the *course structure* file), community, podcasts, coaching products, pages, funnels and e-mail sequences. Running subscriptions stay with the payment provider; new payments have to be set up in HyperLevel.
- **API access:** In Kajabi, open **Settings → API / Developers** and create an API key (client ID and client secret). Not every Kajabi plan includes it – use the export files then (contacts, purchases, course structure).

### Teachable

- **Moves:** students as contacts, courses with sections and lessons (as drafts; text and video links as far as the API delivers them), pricing plans as products, enrolments with progress (the API gives a percentage – the first lessons are marked done as an approximation).
- **Does not move:** video files (they stay at Teachable; links and hints are taken over), quizzes, certificates, comments, course design and pages, payments and running subscriptions.
- **API key:** In Teachable, open **Settings → Public API** (Pro plan or higher). Optionally enter the school's address so the ID mapping survives a key change.

### Keap

- **Moves:** contacts with tags and custom fields (email status *Unsubscribed*, *NonMarketable* and *Bounced* → *Do not disturb* plus a tag), companies, opportunities as deals, notes, tasks, products.
- **Does not move:** the Campaign Builder (not readable through the REST API – rebuild it as a workflow), invoices, orders and subscriptions, forms and landing pages. Pipeline stages come from the configuration and the opportunities that exist.
- **API key:** In Keap, open **Keap Developer → API** and create a **Service Account Key** (read access is enough). An OAuth access token works too.

### Pipedrive

- **Moves:** people with custom fields (labels become tags; *unsubscribed* marketing status → *Do not disturb*), organizations as companies, pipelines with stages, deals, activities as tasks (the type—call, meeting, and so on—goes before the title), notes.
- **Does not move:** e-mails (mail sync) and attachments, automations, the leads inbox and projects, custom deal fields and products.
- **API token:** Pipedrive → profile → *Personal preferences* → *API*. The token has the same access as your account, so use an admin account. If the account has its own domain, enter the part before `.pipedrive.com`.

### systeme.io

- **Moves:** contacts with tags, custom fields and status (unsubscribed, bounced and not yet confirmed become *Do not disturb* plus a tag; the consent ledger gets one line per person, see [Consent ledger and reference lists](#consent-ledger-and-reference-lists)), digital products with their price plans as products (monthly and yearly directly, other intervals, trials and limited subscriptions as warnings), courses with modules and lessons as drafts (structure only), course access and community memberships (tag *Community: …*), newsletters as templates (merge tags `{{contact.first_name}}` converted), email campaigns (with delays) and automation rules as **workflow drafts** marked *review needed*, and funnels with their steps and addresses as a wiki page.
- **Does not move:** funnel pages and their design (the API only names funnels, steps and URLs), the content of lectures (videos, texts, files), orders, invoices and running subscriptions, coupons, booking calendars, SMS templates, and newsletters built in the visual editor (no HTML from the API – the template stays empty and says so).
- **API key:** systeme.io → profile picture → *Settings* → *MCP & API keys* → *Create* (up to three keys per account). Read access only is ever used; delete the key afterwards.

### Klaviyo

- **Moves:** profiles with their custom properties (address, company, title, phone and every property in use), email and SMS consent into the consent ledger – a **double opt-in or an explicit form/checkout consent** becomes a dated *confirmed* line with the method, an API or import consent a *legacy* line, *unsubscribed* and every suppression (spam complaint, hard bounce, manual) a *revoked* line plus *Do not disturb* and a tag, and **never subscribed** (customers who only get transactional mail) a *declined* line so they are not mailed as a newsletter audience; lists as tags *List: …*, segments as tags and smart lists (a segment is a rule in Klaviyo – here it is the fixed list of its current members, with a warning), templates (Klaviyo tags like `{{ first_name }}` and `{% unsubscribe %}` converted), and the flows as a reference list in the wiki (name, status, trigger, scope, order of steps).
- **Does not move:** the steps, texts and conditions of flows (the API does not return them in a form a workflow can be built from), events and metrics (purchases, clicks, opens), predictive analytics, forms, pop-ups, campaigns and reports, the product catalog and shop integrations.
- **API key:** Klaviyo → *Settings* → *API keys* → *Create Private API Key* (custom key, read access to accounts, profiles, lists, segments, flows and templates). The key starts with `pk_`; the six-character public key does not work. Requests carry a fixed dated `revision`; Klaviyo's rate limits (`429` with `Retry-After`) are honoured.

### Brevo

- **Moves:** contacts with their attributes (the default ones, your own, and category attributes with their labels instead of numbers; calculated and transactional attributes are skipped), list membership as tags *List: …* (a list a person unsubscribed from becomes *Unsubscribed from list: …*), the **blocklist** (email → *Do not disturb*, tag and a *revoked* ledger line; SMS blocklist → a *revoked* SMS line only), a confirmed **double opt-in** (attribute `DOUBLE_OPT-IN`) as a dated *confirmed* line and everybody else as *legacy*, segments as tags and smart lists (a segment is a rule at Brevo – here the fixed list of its current members), and SMTP templates (tags like `{{ contact.FIRSTNAME }}` and `{{ unsubscribe }}` converted).
- **Does not move:** sent campaigns and their statistics, automations (workflows) and transactional email, sign-up forms and landing pages, Brevo's own CRM data (deals, tasks) and chat. The API does not say why someone is on the blocklist (unsubscribed, bounced, or blocked manually), so all become *Do not disturb*.
- **API key:** Brevo → your name (top right) → *SMTP & API* → *API keys* → *Generate a new API key*; the key starts with `xkeysib-`. Rate limits (`429`, `Retry-After` or `x-sib-ratelimit-reset`) are honoured. The account is identified by a hash of the account e-mail – the address itself is not stored in the id map.

### KlickTipp

- **Moves:** contacts with the standard fields (name, company, address, phones, website, birthday) and your own fields (dates – Unix seconds in KlickTipp – are recognised by value and name), the tags and who carries them, and the opt-in status: a subscriber with an **opt-in time** becomes a dated *confirmed* line in the consent ledger, a subscriber without one a *legacy* line, *Unsubscribed* and hard bounces *revoked* plus *Do not disturb*; *Pending* (double opt-in not clicked yet) writes no line and stays on *Do not disturb*.
- **Does not move:** subscribers who unsubscribed (the API lists the active ones only – use the CSV export for them: the *Status* column decides), smart tags (they are computed from rules), e-mail texts, newsletters and campaigns, the campaign builder (rebuild it as a workflow), sign-up processes, forms and landing pages, statistics. KlickTipp gives no field types: decimal fields arrive as an integer times 100.
- **Access:** the REST API belongs to the plans *Premium* and up. HyperLevel logs in with the user name and password of a KlickTipp user (best: a user created only for the move, whose password you change afterwards); the password is sealed like every secret, never shown again and not part of the "key …1234" hint, the session cookie stays in memory. Contacts are read in batches of 200 through the bulk call; an account without it is read one subscriber at a time.

### ManyChat

- **Moves:** the tags of the account (created before the contacts arrive) and a **reference list** in the wiki: flows with their folders, tags, custom fields with type and description, and the names (never the values – they often hold keys) of bot fields. **Contacts come from the export file**: the ManyChat API cannot list subscribers, only look one up. The file's columns become fields and tags; a column *Opt-in Email* / *Phone opt-in* (yes/no) is the person's explicit answer and goes into the consent ledger – yes as *confirmed*, no as *declined* (so they are never mailed as an audience), no column as *legacy*; *Subscribed* = no becomes *Do not disturb*.
- **Does not move:** the content of flows (messages, conditions, buttons), conversation history and live-chat messages, broadcast statistics, channel connections (Instagram, WhatsApp, Messenger, Telegram – connect them again in HyperLevel) and templates. A contact's channel ids (such as the Instagram id) only work inside ManyChat.
- **API key:** ManyChat → *Settings* → *API* → *Generate Your API Key* (Pro plan), in the form `<page id>:<token>`. Only reads.

### Zendesk

- **Moves:** end users as contacts (name, e-mail, phone, tags, notes, your own user fields) linked to their organizations, organizations as companies, **tickets with every comment** – status and priority mapped by meaning (*pending* and *on hold* → waiting, *solved* → resolved), tags, the requester as contact (created from the ticket when the person is not in the user list), customer messages, public team replies and **internal notes** with their original time and author; a first note says where the ticket came from, who handled it and on which channel – and help-center articles as knowledge-base **drafts** in categories named after Zendesk category and section (HTML converted to Markdown).
- **Imported tickets** get no SLA timers, send no mail and start no workflow; a comment that is there already (a re-run) is not added twice. **Undo** deletes the tickets the import created together with their timeline – except a ticket somebody has answered in since.
- **Does not move:** attachments and images (the files stay at Zendesk; names stand in the ticket, articles still link there – download them first), macros, triggers, automations, views, SLA policies and reports (rebuild them as canned responses, workflows and SLAs), agents and groups (the assignee is noted in the ticket), satisfaction ratings, Talk calls and chat transcripts outside tickets, article translations.
- **Consent:** Zendesk knows no marketing consent, so people come in with a *declined* ledger line ("no advertising consent"): service mails and ticket replies work, newsletters and advertising workflows skip them until they opt in.
- **API token:** Zendesk Admin Center → *Apps and integrations* → *APIs* → *Zendesk API* → enable *Token access* → *Add API token*; enter the subdomain, the admin's email and the token. Zendesk allows 200–700 requests per minute depending on the plan (`429` with `Retry-After` is honoured); every ticket's comments are one call each, so a big helpdesk takes a while – the dry run reads only the first tickets' comments.

### Intercom

- **Moves:** contacts – users and leads – with name, e-mail, phone, location, your custom attributes (the data-type is respected), tags and their company (leads get the tag *Intercom: Lead*), companies, **conversations** with every comment as history in the contact's inbox thread (customer messages as *received*, replies of the team and bots as *sent*, original time, subject for e-mails; a re-run skips what is there) – nothing is sent and nothing becomes unread; internal notes become notes on the contact – and help-center articles as knowledge-base **drafts** (collections and sub-collections become categories "Start › Konto"). Unsubscribed, hard-bounced and spam-marked contacts get *Do not disturb*, a tag and a *revoked* ledger line; everybody Intercom could still mail comes in as *legacy* (no proof of its own).
- **Does not move:** attachments and images (they stay at Intercom), segments, campaigns, series, tours, bots and workflows, notes written directly on a contact (only notes from conversations come along), events and app activity, tickets and SLAs (conversations are history, not tickets), article translations.
- **Access:** Intercom → *Settings* → *Integrations* → *Developer Hub* → new internal app → *Authentication* → access token with read rights for contacts, companies, conversations, tags and the help center. A workspace in the EU or Australia needs the region (`eu`, `au`) – only these three hosts (`api.intercom.io`, `api.eu.intercom.io`, `api.au.intercom.io`) are ever called. `429` is answered by waiting until `X-RateLimit-Reset`; the version header is pinned to 2.11. Each conversation's messages are one call each, the dry run reads only the first conversations.

### Salesforce

- **Moves:** accounts as companies (billing address, website, industry), contacts and leads with the standard fields and **every custom field of the org** (type-aware: numbers, dates, picklists), linked to their company; leads get the tag *Salesforce: Lead* and *Lead-Status: …* (converted leads are skipped – they exist as contacts); opportunities as **deals in one pipeline** whose stages come from the org's stage setup in its order with their default probability (a stage only deals still use is added at the end), *Closed Won* / *Closed Lost* → won / lost, the **primary contact role** as the deal's contact (without a role: the oldest contact of the account; without either the deal is counted as "Deals ohne Kontakt"), currency in multi-currency orgs; tasks for contacts, leads and deals.
- **Consent:** Salesforce has an e-mail opt-out flag but no opt-in. Opted-out contacts get *Do not disturb*, a tag and a *revoked* ledger line; **everybody else gets a *declined* line** ("no advertising consent carried over") – service mails and replies work, newsletters and advertising workflows wait for a new opt-in. *Do Not Call* becomes the tag *Salesforce: Do not call*.
- **Does not move:** reports, dashboards, flows, Apex and approval processes, e-mails and files, notes as ContentNote and the activity history except tasks, products, price books, quotes and contracts, several sales processes (everything lands in one pipeline), campaigns and members, cases, permissions and teams.
- **Access:** the My Domain address of the org (`https://<name>.my.salesforce.com`; only Salesforce hosts are accepted, a Lightning address is converted) and either the **client id and secret** of an app with the *client credentials flow* and a run-as user with read access (robust: HyperLevel fetches and renews the token itself) or an **access token** (for a few hours – paste a new one and use *Resume* when it expires). Records are read in blocks of 500 ordered by `Id` (`WHERE Id > …`), so a pause or restart continues exactly there; no link from a response is ever followed. The daily API limit of the org counts about one call per 500 records; when it is reached the job stops with a clear message and goes on after the next reset.

### Zoho CRM

- **Moves:** accounts as companies, contacts and leads with the standard fields and **your own fields** (lookups and formulas are skipped; the API takes at most 50 fields per call), linked to their company, leads tagged *Zoho: Lead* and *Lead-Status: …* (converted leads skipped); deals in **pipelines with their stages in the account's order** (a pipeline or stage only deals still use is added), won / lost taken from the stage kind (*Closed Won* / *Closed Lost*), contact and company of the deal; tasks; notes on contacts, leads and deals.
- **Consent:** like Salesforce – Zoho has an e-mail opt-out but no opt-in: opted-out contacts become *Do not disturb* with a *revoked* line, everybody else gets a *declined* line ("no advertising consent carried over").
- **Does not move:** reports, dashboards, workflow rules, blueprints and macros, e-mails, attachments and files, notes on accounts, products, quotes, orders and invoices, campaigns.
- **Access:** a *Self Client* in the Zoho API console of your region: enter region (`com`, `eu`, `in`, `com.au`, `jp`, `ca`, `sa`, `cn` – only these eight are accepted), client id, client secret and a freshly generated **code** (scope `ZohoCRM.modules.READ,ZohoCRM.settings.READ`, valid ten minutes). HyperLevel exchanges the code at once for a **refresh token** and stores that – sealed – instead of the code; access tokens are renewed by itself (about every hour). Pages by `page_token`; withdraw the access in Zoho under connected apps afterwards.

### monday.com

- **Moves:** boards (not archived ones, sub-item boards or doc boards) as **projects**: groups become sections, the board's first status column the project's statuses (with their colours; a label marked "done" in monday is a done status), a status column called *Priority* the task priority, the timeline or a date column the dates, long text called *Description* the description, every other column (text, numbers, dates, choices, links, checkboxes – up to 30) a project field; items as **tasks** with the creation time of the item, **subitems as subtasks**, **updates and replies as comments** (author and time kept, nobody is notified); people columns are matched to team members by e-mail, everybody else is named in the description; **docs** as wiki pages in the space *monday.com* (headings, lists, check lists, quotes, code, tables and links converted to Markdown).
- **Does not move:** files and pictures (picture links in docs still point at monday), automations, integrations, dashboards, views, forms, time tracking, votes, dependencies and board relations (those columns come as text), archived boards and deleted items.
- **API token:** monday.com → profile picture → *Developers* → *My access tokens*. Only reads. monday limits the query complexity per minute and the calls per day: the answer comes with HTTP 200 and an error body, which HyperLevel treats like a `429` (waits the seconds monday names, then goes on); the daily limit stops the job with a clear message and it continues the next day. The API version is pinned (`2025-10`).

### ClickUp

- **Moves:** every list (archived ones not) as a **project** – the list's statuses become the project's statuses (*open* → to do, *custom* → active, *done* and *closed* → done), its custom fields (text, number, date, drop-down, checkbox, URL, labels, rating – up to 30) project fields; **tasks** with description (Markdown), priority, start and due date, tags, estimate, checklists (nested items flattened), assignees (matched to team members by e-mail), the creation and completion time; **subtasks** (parents are written first, whatever the order of the API); optional **comments** (a call per task); **Docs** with their pages as wiki pages (one page becomes one wiki page, several become a parent page with children).
- **Does not move:** attachments, automations, views, dashboards, goals, forms, time entries, dependencies and linked tasks, sprints and points, archived items.
- **API token:** ClickUp → avatar → *Settings* → *Apps* → *API Token* (`pk_…`); an optional workspace id limits the move to one workspace. ClickUp allows 100 requests a minute on most plans – calls are paced and a `429` waits until `X-RateLimit-Reset`.

### Notion

- **Moves:** databases **with a status property** as projects (status groups *To-do / In progress / Complete* decide the category), their rows as tasks – **the page content becomes the description** (headings, lists, to-dos, toggles, quotes, callouts, code, tables, links), due and start date, people (matched to team members), a *Priority* select, a tags multi-select, further properties as project fields; **all other databases as custom objects** with typed properties (select and multi-select keep their options, a value the schema lacks becomes an option) and **relations as links** between the records; **pages that are no database rows as wiki pages** with their hierarchy (the parent comes first; a page whose parent was not shared becomes a top-level page); optional comments of the tasks.
- **Does not move:** only what you share with the integration is visible (Notion's rule); files and images (the addresses expire after an hour), views, filters, formulas and rollups (the current value comes), templates, automations, linked database views, databases with several data sources (skipped with a note), times and end dates of date properties in custom objects.
- **Token:** notion.so/profile/integrations → new internal integration → token (`ntn_…`/`secret_…`); share the pages and databases with it (page → *…* → *Connections*). Three requests a second on average – `429` waits for `Retry-After`. Pinned to API version `2022-06-28`.

### Airtable

- **Moves:** every table of the bases the token sees (or the one base named by its id) as a **custom object**: the primary field becomes the display property *Name*, field types are kept (text, long text, e-mail, URL, phone, number, currency, percent as a number, date, date and time, checkbox, single and multiple select with their choices – a value the table has but the definition lacks becomes a choice), formulas, rollups and lookups as their current value, collaborators and attachment names as text; **records** with their creation time; **linked records as links** between the records (each pair once).
- **Does not move:** attachments themselves (the addresses expire after two hours – only the file names come), views, filters, interfaces, automations, forms, comments, buttons and syncs, formulas as formulas; at most 50 custom objects per sub-account.
- **Token:** airtable.com/create/tokens → scopes `data.records:read` and `schema.bases:read`, the bases under *Access*. Five requests a second per base; after a `429` Airtable locks the base for 30 seconds, so the first retry waits that long.

### Typeform

- **Moves:** forms as **form drafts** named "… (aus Typeform, review needed)" (question text with recall pieces and markup removed, type, required, choices; groups opened; a consent checkbox is added at the end); **every completed response as an answer sheet** in the form's submissions, with its time and the questions as columns (no mail, no notification, no workflow) – a respondent who is a contact already is linked to it; optional: **respondents with an e-mail address as contacts**, marked "no advertising consent" in the consent ledger; a later run links the answers of contacts that have come to exist since.
- **Does not move:** logic jumps, themes, welcome and thank-you screens, calculations, file uploads (the link to the file at Typeform stands in the answer), payments, incomplete responses, webhooks and integrations; the newest answers (about 30 minutes) are delivered by Typeform later.
- **Token:** Typeform → account → *Personal tokens* with *Forms: Read* and *Responses: Read*; a US/EU data center choice (`eu` for `api.eu.typeform.com`). Two requests a second.

### Calendly

- **Moves:** the event types of the token's owner as **calendars – inactive, without confirmation mail and without reminders** (so no public booking page opens and nobody is mailed by accident): duration, description, colour, location, the weekly hours and the date-specific hours (future days) of the event type, else the host's default schedule; **scheduled events as appointments** – one per invitee, past and upcoming, cancelled ones marked, the answers to the booking questions, location, guests and cancellation reason in the notes; an event whose event type was deleted gets a stand-in calendar; optional **invitees as contacts** (marked "no advertising consent"; an existing contact with the same e-mail is used).
- **Does not move:** other team members' events (repeat with their token), routing forms, workflows and mail texts, polls, payments, calendar connections, the booking page design.
- **Token:** Calendly → *Integrations* → *API & Webhooks* → personal access token. Pages by `page_token`. **Activate** the calendars after checking hours and texts, then switch your Calendly links over.

### Lexware Office (lexoffice)

- **Moves:** customers (not vendors, not archived ones) as **contacts and companies** – a company becomes a company with its main contact person as the contact the documents are filed under (more persons as more contacts, a company without persons as a contact named like the company), customer number, tax number and VAT id as fields, billing address, email and phone; **documents** – invoices, credit notes, quotations, order confirmations, delivery notes, down-payment invoices and reminders, not drafts – as **read-only entries in the contact's history**: number, date, amount, status, due date.
- **Important – documents are history, not invoices.** An imported document takes **no number from HyperLevel's invoice ranges**, is not frozen, archived or sent and changes no bookkeeping; the original with its PDF stays at Lexware. Invoices and records must be kept 8 or 10 years: export them (PDFs, DATEV export) before you cancel. HyperLevel's bookkeeping is *Buchhaltung light* (preparation for the tax advisor), not certified accounting software.
- **Does not move:** vouchers of vendors, bookings, payments, accounts, VAT returns, cash book, articles, templates, recurring invoices, line items and PDFs.
- **API key:** app.lexware.de/addons/public-api (the public API is part of the top plan). Two requests a second, 25 entries per page; host `api.lexware.io`.

### sevDesk

- **Moves:** customers and prospects (suppliers excluded) as **contacts and companies** – an organisation becomes a company and a contact of its own, its persons contacts linked to it; prospects get the tag *Interessent*; main email and phone, address, customer number, tax number and VAT id; **documents** – invoices (types: invoice, cancellation, reminder, partial, advance and final invoice), credit notes, quotations, order confirmations and delivery notes, not drafts – as **read-only entries in the contact's history** with number, date, amount, status and due date (same rules as for Lexware: no HyperLevel invoice, no number, nothing frozen).
- **Does not move:** vouchers of suppliers, bookings, bank accounts and transactions, VAT, cash book, products, templates, recurring invoices, tags, line items and PDFs, drafts.
- **API token:** In sevDesk, open **Settings → Users**, select your user, and copy the API token (administrators; the API belongs to the top plan). The account is named by sevDesk's client ID, not by the token, so a new token does not duplicate anything.

## Switching from another tool (provider guides)

The steps are the same whichever tool you are leaving: **1.** Create a key in the old tool (read access is enough). **2.** In HyperLevel, go to *Settings → Migration*, choose the source and enter the key. **3.** Review the preview and run a **dry run**; it writes nothing. **4.** Import and read the report. You can **undo** the whole import with one click. A second run does not create duplicates, and the old account stays untouched until you cancel it. Before cancelling, export anything HyperLevel does not import for safekeeping; the guides below list those items.

For **consent**: anyone who unsubscribed or was blocked in the old tool is imported as *Do not disturb* with a revoked entry in the consent ledger. Someone who was merely marked as subscribed is imported as **legacy**, with a note about its source. A documented opt-in with a date (for example, a confirmed double opt-in) is imported as **confirmed**. You control whether legacy contacts receive marketing under *Consent & legal → Sending rule* (we recommend switching to *Confirmed only* after the migration, once your lists are clean). This is not legal advice.

### Switching from systeme.io

**What comes over:** contacts with tags, custom fields and status (unsubscribed, undeliverable, unconfirmed) · digital products with pricing plans · courses with modules and lessons (as drafts) · course access and community memberships (as tags) · newsletters as email templates · email sequences and automation rules as workflow drafts marked “Review” · your funnels, with steps and URLs, as a reference list in the wiki.

**What does not come over:** the funnel pages and their design (the API returns only names, steps and URLs) · lesson content (videos, text and files—the API returns only the structure, and each lesson gets a note) · orders, invoices and active subscriptions (they stay with the payment provider) · coupons, booking calendars and SMS templates · newsletters made in the visual editor without HTML.

**Steps:** In systeme.io, go to profile picture → *Settings* → *MCP & API keys* → *Create*. Enter the key in HyperLevel, review the preview, run a dry run and import. Then rebuild the funnels using the reference list (HyperLevel page templates can help), move your domains, and only then cancel the old account.

**Why switch?** systeme.io features vary by plan: according to its pricing page (October 2026), *Free* includes 2,000 contacts, 3 funnels and 1 course; *Startup* ($17) includes 5,000 contacts and 5 courses; *Webinar* ($47) includes 10,000 contacts. Unlimited contacts and sub-accounts are available only on the $97 plan. HyperLevel has **no contact tiers**: self-hosted is €0 with all features; cloud is €49.99/month for one person or €99.99/month per company with unlimited users. Nothing is locked, and there is no per-seat fee. HyperLevel also includes features systeme.io does not offer: two-way conversations (inbox, WhatsApp, Instagram), a full CRM with pipelines, AI assistants, helpdesk, team tools, invoices and bookkeeping. The source code is open, and you can export at any time.

### Switching from Klaviyo

**What comes over:** profiles with all properties, address and company · **email and SMS** consent with date and type (double opt-in and form consent as *confirmed*, API/import consent as legacy, unsubscribes and blocks as revoked) · “never subscribed” (customers who received only transactional email) is marked so they receive **no marketing** · lists and segments as tags (segments also become Smart Lists with today's fixed membership) · email templates with converted placeholders · flows as a wiki reference list (name, status, trigger and steps).

**What does not come over:** flow steps, text and conditions (rebuild them) · events and metrics (purchases, clicks, opens), predictions · forms, pop-ups, campaigns and reports · product catalog and store integrations.

**Steps:** In Klaviyo, go to *Settings* → *API keys* → *Create Private API Key* (read access to Accounts, Profiles, Lists, Segments, Flows and Templates). The key starts with `pk_`. Then rebuild active flows as workflows, reconnect your store and replace forms/pop-ups with HyperLevel forms.

**Why switch?** Klaviyo charges by **active profile**: its free plan ends at 250 profiles and 500 emails per month, after which the bill grows with every address (according to its pricing page, October 2026). A growing list means a growing bill. HyperLevel does not charge by contact: self-hosted is €0; cloud starts at €49.99/month with all features. It also combines CRM, inbox, helpdesk and bookkeeping instead of requiring five subscriptions.

### Switching from Brevo

**Imports:** contacts with all attributes (choice attributes use their labels) · lists as tags (someone who unsubscribed from a list gets the tag “Unsubscribed from list: …”) · the **blocklist** (email and SMS) as “Do not disturb” or revoked consent · confirmed double opt-in (the `DOUBLE_OPT-IN` attribute) as confirmed consent · segments as tags and smart lists · email templates with converted merge tags.

**Not imported:** sent campaigns and reports · automations (workflows) and transactional email · signup forms and landing pages · Brevo's CRM data and chat. The API does not say why someone is blocked (unsubscribed, undeliverable, or manually blocked), so all are marked “Do not disturb.”

**Steps:** In Brevo, go to *SMTP & API* → *API keys* → *Create a new API key* (it starts with `xkeysib-`). Review the preview, run a dry run and import. Then rebuild automations as workflows and configure sending in HyperLevel (sender domain, SPF/DKIM); the deliverability assistant under *Migration* can help.

**Why switch?** Brevo prices by **monthly email volume**. The free account has a daily limit, and features such as automations and analytics depend on the plan (check the vendor's pricing page for current figures). HyperLevel charges by neither contacts nor emails: one price, all features, no per-seat surcharge—and €0 when self-hosted.

### Switching from KlickTipp

**What comes over:** contacts with standard and custom fields (date fields are detected) · tags and their members · opt-in status: confirmed opt-ins with a timestamp become *confirmed*; others become legacy; unsubscribes and hard bounces are revoked; *Pending* contacts stay on *Do not disturb* until they confirm.

**What does not come over:** unsubscribed contacts (the API returns only active contacts, so also use the CSV export, which includes their status) · SmartTags · email copy, newsletters, campaigns and the campaign builder (rebuild these as workflows) · sign-up processes, forms and landing pages · analytics. Decimal fields are returned as whole numbers multiplied by 100.

**Steps:** The API is available starting with the *Premium* plan. Create a dedicated migration user in KlickTipp and enter its username and password in HyperLevel (the password is stored encrypted); change it after the import. Also export your contacts as CSV and add that file using *Upload export file*. Before cancelling your account, save the opt-in evidence KlickTipp holds for your contacts (sign-up process, time and IP). HyperLevel imports the status and timestamp; only you have the complete evidence.

**Why switch?** KlickTipp plans scale by contact count (according to its pricing page, October 2026: *Standard* is €30/month for up to 2,500 contacts, *Premium* €50, *Deluxe* €70 and *Enterprise* from €170), limit automated campaigns (3 / 6 / 10 per plan), allow **one** user on the first three plans, and include API access only from Premium. HyperLevel has no contact tiers or automation limits. Cloud costs from €99.99/month per company with unlimited users, or €0 self-hosted on a server of your choice. Consent records, double opt-in and DACH legal text are built in.

### Switching from ManyChat

**What comes over:** contacts from the **export file** (name, email, phone, tags and custom fields)—ManyChat's API cannot list contacts, so the file is required · **consent** from the opt-in columns (Yes = confirmed, No = no marketing, no column = legacy) · from the API key: account tags and a **reference list** in the wiki with flows (including folders), tags, custom fields and bot field names (not values).

**What does not come over:** flow content (messages, conditions and buttons) · conversation history and live chat · broadcast analytics · Instagram, WhatsApp, Messenger and Telegram connections (set them up again in HyperLevel) · contact channel IDs, which work only in ManyChat.

**Steps:** Export contacts from ManyChat as CSV and import them with *Migration → ManyChat → Upload export file*. Then, to get the reference list, go to *Settings → API → Generate Your API Key* and enter the key. Rebuild important flows from the list as HyperLevel workflows, reconnect your channels (WhatsApp, Instagram, Messenger), and then cancel the old account.

**Why switch?** ManyChat charges for **active contacts**, with an extra fee for every contact over the plan limit. Reports said its free plan was substantially reduced in 2026 (check its pricing page for current details). Conversations stay in a chat tool with a limited set of channels. HyperLevel does not charge by contact: self-hosted is €0; cloud is €49.99/month for one person or €99.99/month per company with unlimited users. Conversations land in one shared inbox alongside email, SMS, WhatsApp and Instagram, with CRM, appointments and invoices connected.

### Switching from Zendesk

**What comes over:** customers as contacts (with organization, tags, notes and custom user fields) · organizations as companies · **tickets with every comment**—customer messages, team replies and internal notes with timestamps and authors; status and priority are mapped to their closest equivalents, along with tags and contact · a note at the start of each ticket (from Zendesk, including its assignee and channel) · help center articles as **drafts** in the knowledge base.

**What does not come over:** attachments and images (files stay in Zendesk; ticket notes contain the file names and articles still link there, so download them before cancelling) · macros, triggers, automations, views, SLA policies and reports (rebuild them in HyperLevel as canned replies, workflows and SLAs) · agents and groups (add team members yourself; the Zendesk assignee is recorded in a ticket note) · satisfaction ratings, Talk calls and chat transcripts · article translations.

**Important:** Zendesk does not track marketing consent. Customers are imported with “no marketing consent” in the ledger. Ticket replies and service messages still work, while newsletters and marketing workflows skip them until they opt in.

**Steps:** In Zendesk Admin Center, go to *Apps and integrations → APIs → Zendesk API → Enable token access → Add API token*. Enter the subdomain, admin email and token, review the preview, run a dry run and import. Then configure email forwarding (support address → ticket), canned replies and SLAs under *Settings → Service*, review and publish articles, and only then cancel Zendesk. Large imports take time because Zendesk limits requests per minute; the job runs in the background, can be paused and resumes where it stopped.

**Why switch?** Zendesk charges **per agent, per month**—according to its pricing page (October 2026), $19 for *Support Team* with annual billing ($25 monthly), $55 for *Suite Team* and $115 for *Suite Professional*—plus automated AI resolutions from $1.50 each and add-ons such as Copilot ($50 per agent). Every colleague who needs to reply to a ticket costs extra. HyperLevel has no per-seat fee: cloud is €99.99/month per company with unlimited users (€49.99 for one person), or €0 self-hosted. It includes tickets, SLAs, a knowledge base and client portal, plus CRM, inbox, invoices and automations in one account.

### Switching from Intercom

**What comes over:** contacts (users and leads) with name, email, phone, location, custom attributes, tags and company · companies as companies · **conversations with every message** in the contact's inbox history (customer messages are marked received; team and bot replies are marked sent, with their original timestamps; nothing is sent and nothing appears unread) · internal notes as contact notes · help center articles as **drafts** in the knowledge base (collections become categories).

**What does not come over:** attachments and images · segments, campaigns, sequences, tours, bots and workflows (rebuild these) · notes written directly on a contact · events and app activity · tickets and SLAs (conversations are history, not tickets) · article translations.

**Important:** Anyone who unsubscribed in Intercom is marked *Do not disturb*. Everyone else is imported as **legacy without proof** in the consent ledger. Your sending rule determines whether they receive marketing (we recommend *Confirmed only* once your lists are clean).

**Steps:** In Intercom Developer Hub, create an internal app and copy its access token with read permissions (also enter the region if your workspace is in the EU or Australia). Review the preview, run a dry run and import. Then replace your website chat with HyperLevel Live Chat, rebuild bots and workflows, review and publish articles, and only then cancel Intercom.

**Why switch?** Intercom charges **per seat**: according to its pricing page (October 2026), $29 per seat/month for *Essential*, $85 for *Advanced* and $132 for *Expert* with annual billing. It also charges $0.99 for each customer request resolved by its “Fin” AI agent and usage fees for SMS, WhatsApp and email campaigns. Costs grow with team size and conversation volume. HyperLevel charges neither by seat nor resolved request: cloud is €99.99/month per company with unlimited users (€49.99 for one person), or €0 self-hosted. One account includes inbox, live chat, AI assistants, helpdesk, CRM and automations.

### Switching from Salesforce

**What comes over:** accounts as companies · contacts and leads with all standard fields and **all custom fields in your org** (numbers, dates and picklists keep their types), linked to the company; leads get the tags “Salesforce: Lead” and “Lead status: …” (converted leads are skipped) · opportunities as **deals in a pipeline** using your org's stages, order and probabilities; “Closed Won”/“Closed Lost” become won/lost, and the deal contact is its primary contact role · tasks.

**What does not come over:** reports, dashboards, flows, Apex and approval processes · emails, files, notes and activities other than tasks · products, price books, quotes and contracts · multiple sales processes (everything lands in one pipeline) · campaigns, cases, permissions and teams.

**Important:** Salesforce records opt-outs, not opt-ins. Anyone who opted out is marked *Do not disturb*. Everyone else is imported with “no marketing consent” in the ledger. Service emails and replies still work; newsletters require new consent.

**Steps:** In Salesforce, go to *Setup → App Manager* and create an app with “Client Credentials Flow” and an execution user with read access (copy the consumer key and secret), or use a temporary access token. Enter your org URL, key and secret in HyperLevel, review the preview, run a dry run and import. Then rebuild flows and reports as HyperLevel workflows and reports, create pipelines for your sales processes, and revoke the app.

**Why switch?** Salesforce charges **per user**—according to its pricing page (October 2026), $25 per user/month for *Starter Suite*, $100 for *Pro Suite*, $195 for *Core* and up to $550 for *Max*, plus add-ons such as Agentforce from $125 and a 30% Premier Support surcharge on license fees. A five-person team can quickly spend several thousand dollars a year before setup. HyperLevel has no per-seat charge: cloud is €99.99/month per company with unlimited users, or €0 self-hosted. Pipelines, tasks, inbox, appointments, invoices and automations are included in one account.

### Switching from Zoho CRM

**What comes over:** accounts as companies · contacts and leads with standard and **custom fields** (not lookup fields or formulas; up to 50 fields per request), linked to companies; leads get the tags “Zoho: Lead” and “Lead status: …” (converted leads are skipped) · deals in **pipelines with their stages**, in your account's order, marked won/lost according to stage type and linked to contacts and companies · tasks · notes on contacts, leads and deals.

**What does not come over:** reports, dashboards, workflow rules, blueprints and macros · emails, attachments and files · notes on accounts · products, quotes, sales orders, invoices and campaigns.

**Important:** Zoho records opt-outs, not opt-ins. Anyone who opted out is marked *Do not disturb*. Everyone else is imported with “no marketing consent” in the ledger; newsletters require new consent.

**Steps:** In your region's Zoho API Console, open a *Self Client*. On the “Generate Code” tab, select the scope `ZohoCRM.modules.READ,ZohoCRM.settings.READ`, choose a ten-minute duration and generate the code. Enter the region, client ID, client secret and code in HyperLevel **within those ten minutes**; the code is immediately exchanged for a refresh token. Review the preview, run a dry run and import. Then rebuild workflow rules as automations, revoke access in Zoho and cancel the account.

**Why switch?** Zoho charges **per user, per month**, with features split by edition: multiple pipelines start with *Standard*; process management, AI agents and unlimited reports start with *Professional*; approval workflows and field encryption start with *Enterprise*. Its free edition is limited to 3 users and 5,000 API calls per day (check Zoho's regional pricing page for current prices). Growing businesses move up tiers and pay for every seat. HyperLevel does not lock features behind editions: all features and unlimited users cost €99.99/month per company in the cloud (€49.99 for one person), or €0 self-hosted. Pipelines, tasks, inbox, appointments, invoices and automations are included.

### Switching from monday.com

**What comes over:** boards as **projects**—groups become sections; the status column becomes project status (including colors), with priority, schedule and due date; assignees are matched by team-member email (otherwise the name is added to the description); other columns (text, number, date, choice, link, checkbox) become project fields · items become tasks with their original timestamps · subitems become subtasks · updates and replies become comments without notifying anyone · docs become wiki pages (headings, lists, tables and code).

**What does not come over:** files and images (image links in docs still point to monday) · automations, integrations, dashboards, views and forms · time tracking, polls, dependencies, board relationships and formulas (imported as text with their current value) · archived boards and deleted items.

**Steps:** In monday.com, go to profile picture → *Developers* → *My access tokens*. Copy a token, enter it in HyperLevel, review the preview, run a dry run and import. monday limits query complexity per minute and requests per day; the migration waits when necessary and resumes the next day if it hits the daily limit. Then rebuild automations as task rules or workflows, invite team members (assignments are preserved only when email addresses match), and cancel the old account.

**Why switch?** monday charges **per seat**—according to its pricing page (October 2026), plans start at $9 per seat/month for *Basic*, $12 for *Standard* and $19 for *Pro*, each with a minimum seat count. Features and limits also vary by plan: *Standard* includes 250 automations/month and 1,000 API calls/day; *Pro* includes 25,000 and 10,000. Adding a colleague or customer means another paid seat. HyperLevel has no per-seat pricing or plan-based feature locks: projects include list, board, calendar and Gantt views, time tracking that can create invoices, dependencies and templates. Cloud starts at €99.99/month per company with unlimited users (€49.99 for one person), or €0 self-hosted, with CRM, inbox and invoices in the same account.

### Switching from ClickUp

**What comes over:** lists as **projects**—list statuses become project statuses, and custom fields (text, number, date, choice, checkbox, URL) become project fields · tasks with description, priority, start and due dates, tags, time estimate, checklists, assignee (when email matches) and original timestamp · subtasks (parents are imported first regardless of ClickUp's ordering) · comments, if selected · docs and their pages as wiki pages.

**What does not come over:** attachments · automations, views, dashboards, goals and forms · time entries · dependencies and linked tasks, sprints and story points · archived spaces, lists and docs.

**Steps:** In ClickUp, go to avatar → *Settings* → *Apps* → *API Token*, generate a token and enter it (if you have multiple workspaces, you can also enter the workspace ID). Review the preview, run a dry run and import. Most ClickUp plans allow 100 requests per minute, so the migration throttles itself. Imports with comments (one request per task) take longer for large lists, but you can pause and resume them. Rebuild automations, then cancel the old account.

**Why switch?** ClickUp charges **per user**: according to its pricing page (October 2026), *Unlimited* costs $7 and *Business* $12 per user/month with annual billing ($10 and $19 monthly). Its *Brain* AI costs an extra $9 per user, and the free plan is limited to 60 MB of storage and 100 automation runs. HyperLevel has no per-seat fees or storage/automation tiers: cloud is €99.99/month per company with unlimited users (€49.99 for one person), or €0 self-hosted, with projects, Gantt, time tracking, wiki, inbox and CRM in one account.

### Switching from Notion

**What comes over:** databases with a **Status property** become projects with tasks—the page content behind each row becomes its description, with status (mapped from the *To-do / In progress / Complete* groups), due date, assignee, priority, tags and other properties as project fields · **all other databases become custom objects** with matching property types (including choices) and records, with **relations as links** · pages that are not database rows become **wiki pages with their page hierarchy** · comments, if selected.

**What does not come over:** anything you have not shared with the integration (as expected with Notion) · files and images (their URLs expire after an hour) · views, filters, formulas and rollups (only the current value is imported), templates and automations · databases with multiple data sources (skipped with a warning) · times and end dates in date fields on custom objects.

**Steps:** At notion.so/profile/integrations, create an internal integration (read access is enough) and copy its token. **Share the pages and databases with the integration** (*…* → *Connections*). Enter the token in HyperLevel, review the preview, run a dry run and import. Then review the wiki pages (reinsert images), invite team members and cancel the old account.

**Why switch?** Notion charges **per member**—according to its pricing page (October 2026), $8 (*Plus*) or $16 (*Business*) with annual billing, $10 or $20 monthly. The free plan limits uploads to 5 MB, version history to 7 days and external guests to 10; AI features are restricted on lower tiers, and the Notion Agent is billed against credits. HyperLevel has no per-seat fees: wiki with page trees and version history, projects, linked custom objects, forms and CRM are in one account, starting at €99.99/month per company in the cloud (€49.99 for one person) or €0 self-hosted, with all features included.

### Switching from Airtable

**What comes over:** each table as a **custom object**—the primary field becomes its name, and field types are preserved (text, number, currency, date, checkbox, single- and multiple-select with choices, email, URL, phone) · records with their creation time · **linked records as relationships** · formulas, rollups and lookups as their current values; people and attachment names as text.

**What does not come over:** the attachments themselves (Airtable URLs expire after two hours, so only file names are imported; download the files beforehand) · views, filters, interfaces, automations, forms, comments and buttons · formulas as formulas · more than 50 tables (HyperLevel creates up to 50 custom objects).

**Steps:** At airtable.com/create/tokens, create a token with `data.records:read` and `schema.bases:read` permissions, then grant it access to your bases. You can enter a base ID to import only one. Review the preview, run a dry run and import. Airtable allows five requests per second and imposes a 30-second wait if you exceed the limit; the migration throttles itself. Then recreate views as custom-object list views and automations as workflows.

**Why switch?** Airtable charges **per collaborator**—according to its pricing page (October 2026), $20 per user/month for *Team* and $45 for *Business* with annual billing. Anyone who can edit a table needs a paid seat. HyperLevel has no per-seat fees: custom objects with typed properties, relationships and list views, plus CRM, forms, automations and inbox, start at €99.99/month per company with unlimited users (€49.99 for one person), or €0 self-hosted.

### Switching from Typeform

**What comes over:** forms as **drafts** named “… (from Typeform, review)” with questions, types, required fields and choices · **each submitted response** in the form's responses (with the date and questions as columns, without notifications or workflows); responses are linked to existing contacts when possible · optionally, **respondents with an email address become contacts**.

**What does not come over:** logic (branching), designs, welcome and thank-you pages, calculations · file uploads (the Typeform file link is kept in the response), payments · incomplete responses · webhooks and integrations. Typeform delays its newest responses by about 30 minutes; a second import can retrieve them later.

**Important:** Typeform does not track marketing consent. Respondents added as contacts are imported with “no marketing consent” in the ledger: responses and service messages work, but newsletters require new consent. Check the response to see whether someone agreed in your form before adding them to a newsletter.

**Steps:** In Typeform, go to *Account → Personal tokens* and create a token with *Forms: Read* and *Responses: Read* (for an EU account, also enter “eu”). Review the preview, run a dry run and import. Then review the forms, rebuild them in HyperLevel with branching and follow-up actions (a workflow after submission), and replace the embedded form on your site.

**Why switch?** Typeform limits **monthly responses**—according to its pricing page (October 2026), 100 on the free and *Basic* plans ($28/month with annual billing), 1,000 on *Plus* ($56, three users) and 10,000 on *Business* ($91, five users); additional users and analytics cost extra. HyperLevel has no response or seat limits: multi-step forms send responses directly to CRM, trigger workflows and carry consent records. Cloud starts at €49.99/month for one person or €99.99 per company with unlimited users; self-hosted is €0.

### Switching from Calendly

**What comes over:** event types as **calendars**—duration, description, color, location, weekly hours and date-specific hours · all **appointments** (past, upcoming and cancelled), one per invitee, with booking-question answers in the notes · optionally, **invitees as contacts**.

**What does not come over:** other team members' appointments (each member has their own; repeat the import with their token) · routing forms, workflows and email copy, surveys, payments, calendar connections and booking-page design.

**Important:** Calendars are imported **inactive**, without confirmation emails or reminders. Nothing goes live automatically, and nobody receives an email about an appointment that is already confirmed. Review the hours and copy, reconnect your Google or Outlook calendar, activate the calendars, and then replace Calendly links on your site. Calendly does not track marketing consent, so invitees are imported with “no marketing consent” in the ledger.

**Steps:** In Calendly, go to *Integrations → API & Webhooks → Personal access tokens*, generate a token and enter it in HyperLevel. Review the preview, run a dry run and import. Then set up reminders and follow-up emails in calendar settings and reconnect payments (Stripe).

**Why switch?** Calendly's free plan allows only **one event type** and one calendar connection. Payments, workflows and reminders are included in *Standard* ($10 per seat/month with annual billing), while round robin and routing forms are in *Teams* ($16 per seat), according to its pricing page (October 2026). HyperLevel has no seat fees or event-type limit: booking pages with limits, date-specific hours, buffers, reminders, follow-ups and team calendars connect directly to CRM, invoices and automations. Cloud starts at €49.99/month for one person or €99.99 per company with unlimited users; self-hosted is €0.

### Switching from Lexware Office (lexoffice)

**What comes over:** customers (not vendors or archived customers) as **contacts and companies**—each company is linked to its primary contact (other people become additional contacts), with customer number, tax number, VAT ID, billing address, email and phone · **documents** (invoices, credit notes, quotes, order confirmations, delivery notes, partial invoices and reminders; no drafts) as **entries in the contact history** with number, date, amount, status and due date.

**Important—documents are history, not invoices:** Imported documents receive **no number from HyperLevel's invoice numbering sequence**, are not finalized, archived or sent, and do not change bookkeeping. The original and its PDF stay in Lexware. Invoices and accounting documents must be **retained for 8 or 10 years**: export them (PDFs and DATEV export) and keep access before cancelling. HyperLevel bookkeeping is lightweight and intended to prepare records for a tax advisor; it is **not certified accounting software**. If your tax advisor relies on Lexware, keep it until they advise otherwise.

**What does not come over:** vendor documents, journal entries, payments, accounts, VAT returns, cash book · items, templates and recurring invoices · document line items and PDFs · vendors. Lexware does not track marketing consent, so customers are imported with “no marketing consent” in the ledger.

**Steps:** Create an API key at app.lexware.de/addons/public-api (the public API is included in the *XL* plan), enter it in HyperLevel, review the preview, run a dry run and import. Afterward, create new invoices in HyperLevel (with its own numbering sequence, XRechnung and dunning), or keep Lexware for bookkeeping and use HyperLevel for customers, quotes and communication.

**Why switch?** Lexware Office features depend on the plan. According to its pricing page (October 2026, net per month), *S* costs €7.90, *M* €12.90, *L* €21.90 and *XL* €32.90. Dunning and quotes start with *M*, bookkeeping with *L*, and **API access is only in the top plan**. Lexware does not include a CRM with pipelines, conversations, appointment booking and marketing, so those require additional tools. HyperLevel combines CRM, inbox, appointments, automations and GoBD-oriented invoices without feature tiers: cloud starts at €49.99/month for one person or €99.99 per company; self-hosted is €0.

### Switching from sevDesk

**What comes over:** customers and prospects (not vendors) as **contacts and companies**—each organization becomes a company and contact; its people become contacts linked to the company; prospects get a “Prospect” tag. Imported details include primary email and phone, address, customer number, tax number and VAT ID · **documents** (invoices, credit notes, reminders, partial, advance and final invoices, quotes, order confirmations and delivery notes; no drafts) as **entries in contact history** with number, date, amount, status and due date.

**Important—documents are history, not invoices:** as with Lexware, imported documents get no HyperLevel invoice number, are not finalized or sent, and do not affect bookkeeping. Originals and PDFs remain in sevDesk and must be **retained for 8 or 10 years**; export them before cancelling. HyperLevel is not a replacement for certified accounting software.

**What does not come over:** vendor documents, journal entries, bank accounts and transactions, VAT, cash book · products, templates, recurring invoices and tags · line items and PDFs · vendors. sevDesk does not track marketing consent, so customers are imported with “no marketing consent” in the ledger.

**Steps:** In sevDesk, open your user under *Settings → Users* and copy the API token (administrators only; API access is included in the *Accounting Pro* plan). Enter it in HyperLevel, review the preview, run a dry run and import. The account is identified by its client number, not the token, so a new token does not create duplicates.

**Why switch?** sevDesk tiers its features and users. According to its pricing page (October 2026, net per month with monthly billing), *Invoice* costs €11.90, *Bookkeeping* €25.90 and *Bookkeeping Pro* €34.90; each includes **one** user, with each additional user from €5.90/month. The free plan allows three invoices per month, and **API access is only in the top plan**. HyperLevel has no feature tiers or per-user fees: CRM, inbox, appointments, automations, XRechnung and dunning are included. Cloud starts at €49.99/month for one person or €99.99 per company with unlimited users; self-hosted is €0.

## Field mapping

The preview lists every field of the source (standard fields and the account's own custom fields) and what it becomes. The automatic mapping recognises common German and English source headers, such as *Email-Adresse* / *Email address*, *Vorname* / *First name*, *Telefon* / *Phone*, and *PLZ* / *ZIP*. For each field you can choose:

- a **standard field** (first name, last name, e-mail, phone, company, street, city, postcode, country, website, birthday, source),
- an **existing custom field**,
- **Create a new custom field …** – asks for a label and a type (text, long text, number, date, choice, yes/no, e-mail, phone, URL); the field is created when the import starts, and an existing field with the same name is reused,
- **a tag** (the value becomes a tag; comma-separated values become several),
- **a note** on the contact,
- or **skip** it.

Fields that need conversion are converted on the way in: dates (ISO, `31.12.2024`, epoch seconds or milliseconds), phone numbers, yes/no values, choices (new options are added to the custom field), currency amounts (to cents).

## Duplicates, merging and re-runs

- A contact is **the same person** when the e-mail (case-insensitive) or the phone number matches one in the sub-account. Contacts without e-mail *and* phone are skipped and counted.
- **Existing contacts** are filled in (default: only empty fields) or overwritten (*Overwrite existing values*). Tags are only ever added.
- Every imported record stores its **external ID** (per vendor account, so two Mailchimp accounts never collide). A second run – or the continuation of an interrupted run – updates what is known and creates only what is new: **nothing is imported twice**. The preview says how much is already known from earlier runs.
- You can **tag every imported contact** (e.g. *Mailchimp migration*) to find them later.

## Unsubscribed and consent

People who unsubscribed, bounced or complained in the old tool must not be emailed by accident. They are imported with **Do not disturb** (`dnd`) *and* a tag naming the reason (e.g. *Mailchimp: unsubscribed*), preserving the history and keeping them out of campaigns. Only people the source marks as subscribed/active are eligible. Export files are read the same way (a *State*/*Status*/*Email Marketing Status* column, or—for Mailchimp ZIP exports—the separate *unsubscribed* and *cleaned* files).

## Consent ledger and reference lists

Since the second wave of importers the sources that know more than "subscribed" write into the [consent ledger](consent.md) as well:

- **Confirmed** – the old tool holds an explicit, dated opt-in (a confirmed double opt-in, a recorded consent with its method). The ledger gets a `granted` line, dated as in the old tool, with the source named ("Migration from Klaviyo").
- **Legacy (existing records)** – the person is "subscribed", but the old tool has no proof of its own. The ledger gets a `legacy` line whose note says where the contact came from and that the proof stays with the old provider—export it before you close that account. The send gate follows your *Consent & legal* settings (default: legacy contacts may still get advertising; switch to *Confirmed only* when your lists are clean).
- **Revoked** – unsubscribed, bounced, blocked or complained: a `revoked` line (and *Do not disturb* plus a tag, as before).
- **Pending** (double opt-in not clicked yet) writes **no** line and the person stays on *Do not disturb*: they never said yes.

Merged contacts keep the history they already have – only withdrawals are added to it. A re-run adds nothing twice, an undo removes the lines the import wrote. Nothing is sent and no workflow starts (the ledger lines are written directly, without the `consent.confirmed` event).

**Reference lists** are wiki pages in the *Migration* space for things that cannot be rebuilt automatically (funnels, flows, boards, and so on): names, steps and addresses, so nothing is forgotten when the old account is closed. A page nobody has touched is refreshed by a re-run; a page you edited stays as you left it, and so does its undo.

## Projects, pages, tables, forms, calendars and documents

The importers of the third wave write into the planner, the wiki, the custom objects, the forms, the calendars and the contact history. The rules are the same everywhere:

- **Nothing is sent and nothing starts.** Tasks, appointments, answer sheets, records and pages are written straight into their tables: no task or form event, no notification, no confirmation mail, no reminder, no workflow. People are never mailed because of an import.
- **Imported things are marked.** Tasks end with a line *Imported from …* (with the link to the original and the people at the old tool that could not be matched to a team member by e-mail), wiki pages are written by *Migration (…)*, forms say "review needed", calendars come **inactive**.
- **What a person has changed since stays.** A re-run refreshes a task, record, appointment, calendar or page only while it is still as the import left it (a stamp or fingerprint of what was written is kept in the id map); otherwise it is counted as *skipped*. New items are added, nothing is doubled.
- **Projects** get the statuses of the old board (every project keeps at least a *todo* and a *done* status), sections for groups, and custom project fields for columns. Subtasks are written after their parent (up to six levels). **Wiki pages** keep their hierarchy and go into a space named after the tool; a doc with several pages becomes a parent page with children. **Custom objects** are created per table or database with typed properties (a choice the data has but the definition lacks is added; a value that does not fit its type is left out and noted once); relations become associations (each pair once).
- **Answer sheets** (Typeform) go into the submissions of the imported form – never as a new lead. **Calendars** (Calendly) are saved inactive and without messages; **appointments** are stored as they were (past, upcoming, cancelled), without reminder. **Documents** (Lexware, sevDesk) are read-only entries in the contact's history – no invoice, no number from the invoice ranges, nothing frozen or sent.
- **Undo** deletes what the job created: tasks (subtasks first) and projects, records, links and custom objects, wiki pages and spaces, answer sheets, appointments and calendars, history entries. It keeps what people have worked on since – a task with time entries, comments, attachments or dependencies (and with it its project), a record with notes (and its object), a wiki page somebody edited or that has pages of its own below it, a calendar with appointments that are not from the import – and lists everything that stayed.

## Dry run, pause, resume and undo

- **Dry run** reads the real source and runs the whole mapping and merge logic with virtual ids – nothing is written to your database.
- **Pause / resume:** a job saves its position (a cursor per step) after every page. A server restart marks a running job as paused—resume it from the report page or *Recent migrations*.
- **Undo** (*Undo migration*) deletes what the import **created** (contacts, tags, custom fields, lists, companies, pipelines, deals, notes, tasks, templates, products, courses, forms, workflow drafts, tickets, articles, conversation messages, consent-ledger lines, reference lists, and – see [Projects, pages, tables, forms, calendars and documents](#projects-pages-tables-forms-calendars-and-documents) – projects, wiki pages, custom objects, answer sheets, calendars, appointments and history entries), in dependency order, and **restores contacts the import only merged into** from the copy it kept before changing them. It leaves alone what you changed since: contacts you edited, tags and fields that are used elsewhere now, workflows that are active. The result lists everything that stayed. The *before* copies are kept for 30 days; after that an undo still deletes created records but cannot restore merged ones.

## Export files

Upload CSV, TSV, JSON, HTML or **ZIP** (a ZIP is unpacked in memory with limits – no encrypted or zip64 archives, a guard against zip bombs). Excel files are refused with a hint to save them as CSV. The file *kind* (contacts, deals, course structure, students, templates) is detected from the columns and can be changed in the list; several files can go in one import. Character sets (UTF-8 with or without BOM, Windows-1252) and delimiters (`,` `;` tab) are detected.

The generic contact import (*Contacts → Import*) also recognises the usual header names in these tools' exports (*Email Address*, *Person - Email*, *Organization - Name*, *Phone 1*, and so on). The migration assistant adds the preview, merge options, consent handling and undo.

**Course structure** (for Kajabi, Teachable or anything else): CSV with the columns `course, module, lesson, video_url, text`, or JSON `{"courses": [{"title", "modules": [{"title", "lessons": [{"title", "video_url", "text"}]}]}]}`.

## Data protection and security

- **Keys are sealed** with the server's data key (the same mechanism as every other integration secret), are never returned by the API, never logged and never part of an audit entry. The connect routes work for logged-in people in the UI only – not with an API key, agency key or MCP.
- **Files hold personal data:** they are stored with mode 0600 in `data/umzug/`, **deleted right after a successful import** (unless you select *Keep files*), after 14 days at the latest, and when the sub-account is deleted. The wizard shows column names and counts, never rows from the database.
- **The id map does not keep e-mail addresses:** for file imports the external ID of a contact is a hash of the e-mail address.
- **Erasure:** *Privacy → Erase* of a contact also removes its id mappings and undo copies.
- **Isolation:** every route is bound to the sub-account (`x-location-id`) and checked against the logged-in person's areas; ids of other sub-accounts answer 404. Previews are rate limited.
- **Outbound:** only HTTPS to the vendor hosts listed above (validated per account: Mailchimp data centre, ActiveCampaign host pattern, Pipedrive company slug, Zendesk subdomain, Intercom and Zoho region, Salesforce domains, Typeform data centre); response links are never followed; responses are size limited. Imported HTML is cleaned (scripts and `on…` handlers removed).

## Self-hosting

Nothing to install. The server needs outgoing HTTPS to the vendors you want to import from (`<dc>.api.mailchimp.com`, `*.api-us1.com`, `api.kit.com`, `api.kajabi.com`, `developers.teachable.com`, `api.infusionsoft.com`, `api.pipedrive.com` / `<company>.pipedrive.com`, `api.systeme.io`, `a.klaviyo.com`, `api.brevo.com`, `api.klicktipp.com`, `api.manychat.com`, `<subdomain>.zendesk.com`, `api.intercom.io` / `api.eu.intercom.io` / `api.au.intercom.io`, the org's Salesforce My Domain host (`<name>.my.salesforce.com`), `www.zohoapis.<region>` with `accounts.zoho.<region>`, `api.monday.com`, `api.clickup.com`, `api.notion.com`, `api.airtable.com`, `api.typeform.com` / `api.eu.typeform.com`, `api.calendly.com`, `api.lexware.io`, `my.sevdesk.de`) – export files need no outgoing traffic at all. In demo mode outgoing connections are blocked, so the API connections cannot be tried there.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PGHL_UMZUG_MAX_MB` | `50` | Largest export file (1–500 MB). A reverse proxy in front must allow bodies of that size on `POST /api/umzug/files`. |

Back up `data/` as usual – it holds the uploaded files of unfinished imports and the id maps that make re-runs idempotent.

## REST API and MCP tools

Team routes (login with `x-location-id`, sub-account API key or agency key; *Settings* area; every write is in the audit log) are listed under [Migration in docs/api.md](api.md#umzug-switch-over-importers). MCP tools: `ghl_umzug_sources` (what can be imported and what is connected), `ghl_umzug_preview` (counts, fields, mapping for a connected source), `ghl_umzug_start` (dry run or import with parts, mapping and options), `ghl_umzug_status` (progress and report). Credentials cannot be entered over MCP—connect in the UI first.

## For developers

| File | What it holds |
| --- | --- |
| `modules/umzug.ts` | Tables (`umzug_connections`, `umzug_files`, `umzug_jobs`, `umzug_ids`, `umzug_items`), the routes, the job runner (one job per sub-account), housekeeping, `app.services.umzug.idle()` for tests |
| `services/umzug-core.ts` | Normalised records (`Rec`: contact, tag, membership, smart list, company, pipeline, deal, note, task, template, product, course, enrolment, form, workflow, activity, reference, ticket, article, conversation, project, project task, doc, object type / record / link, submission, calendar, appointment), the source registry `SOURCE_LABELS`, `SourceDef`, `StepDef`, auto-mapping |
| `services/umzug-engine.ts` | `runJob` (steps → batches → one transaction per page, a savepoint per record), `buildPreview`, `undoJob`, report lines |
| `services/umzug-write.ts` | `Writer`: turns records into rows, dedupes, remembers external ids and what to undo |
| `services/umzug-http.ts` | `VendorHttp` (retry, backoff, English errors), `UmzugError` |
| `services/umzug-files.ts`, `umzug-zip.ts` | CSV/TSV/JSON/HTML/ZIP readers and the file-based steps |
| `services/umzug-extra.ts` | `ExtraWriter` for everything beyond the basics – consent-ledger lines, reference lists and wiki pages, tickets, knowledge-base articles, conversations – and it hands projects, objects and bookings to the writers below; `undoExtra` takes them back |
| `services/umzug-pm.ts` | `PmWriter`: projects (statuses, sections, fields), tasks through the planner's `createTask` (quiet), comments; `undoPm` |
| `services/umzug-objects.ts` | `ObjectsWriter`: custom-object types with properties, records through `customObjects.upsert`, associations; `undoObjects` |
| `services/umzug-booking.ts` | `BookingWriter`: calendars (inactive), appointments, form answer sheets; `undoBooking`, `undoSubmissions` |
| `services/umzug-lib.ts`, `umzug-flow.ts`, `umzug-crm.ts` | Plumbing the newer importers share: preview contexts and counters, workflow-draft helpers, CRM consent (`crmConsent`), deal stages and `documentActivity` |
| `services/umzug-<vendor>.ts` | One source: credentials, how-to, parts, `describe`, `steps` |
| `services/umzug-automation.ts` | Translates ActiveCampaign automations and Kit sequences to workflow drafts |
| `services/umzug-text.ts` | Dates, money, HTML and merge-tag conversion |
| `modules/umzug-tools.ts` | The MCP tools |

**Adding a source:** write `services/umzug-<name>.ts` exporting a `SourceDef` (use `VendorHttp` with a `base` URL, never a host taken from a response), add one line to `SOURCE_LABELS` in `umzug-core.ts` and one entry to `SOURCES` in `umzug-sources.ts` (the wizard, the MCP tools and the tests read the registry); steps are async generators yielding `{records, cursor, total}` batches, so resuming works without extra code. A fake vendor server (`FakeVendor` in `tests/umzug-fakes.ts`; the later ones in `umzug2-fakes.ts` and `umzug3-fakes.ts`, run through `umzug2-harness.ts`) makes the whole import testable offline. **Tests** use `app.services.umzugFetch` (the fake), `umzugSleep` and `umzugPauseMs` (no waiting).

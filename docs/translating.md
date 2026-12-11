# English-only fork

This fork is being converted to English throughout the application, native client, generated content and operating guides. See the [coverage audit](english-coverage.md) for how remaining text is found and reviewed. The conversion is not complete; a clean namespace check alone does not establish complete English coverage.

<a id="adding-a-language"></a>

## Language policy

- English is the only offered web interface language. Browser preferences, a previous device choice or a saved German profile do not select German.
- `GET /api/language` reports `en` and the supported language list contains only `en`.
- `GET /api/me/language` keeps the existing nullable preference contract. Legacy German preferences do not override the English policy.
- `PUT /api/me/language` accepts `en` or `null`. Other choices receive an English error.
- Server JSON errors are translated for every client, including API keys and clients without a language header.
- Public page shells identify their language as English. English formatting preserves the configured business time zone and monetary currency.
- Speech synthesis and recognition default to English. Fresh phone-agent settings use a matching English voice.

## Existing message identifiers

The original project uses German phrases as technical message identifiers. These identifiers remain in `t()` calls and catalog keys where required for compatibility. `SOURCE_LOCALE` describes the identifier language, not the language offered to users. Setting it to English without changing the lookup algorithm would disable the existing English catalogs.

English catalogs live in `web/src/i18n/en/`. The namespace and its loader are registered in `web/src/i18n/registry.ts`. Components use `useT(namespace)` and helpers use `tr(namespace)`. Preserve placeholders, plural forms and merge fields such as `{{contact.first_name}}` when editing translations.

A catalog lookup still returns the source identifier if its English entry is missing. That is a defect for displayed German text and must be fixed at the source or in its catalog. Do not replace missing content with a generic English message to conceal a coverage gap.

<a id="what-is-translated"></a>

## Checks

```sh
npm run i18n:check
npm run i18n:app-wide
node scripts/english-audit.mjs
node scripts/english-audit.mjs --json > english-audit.json
node scripts/english-audit.mjs --fail-on-display
npm run typecheck
npm test
npm run build
```

The namespace checker catches missing entries, placeholder mistakes and stale catalog entries in registered areas. Its English-only mode permits directly written English labels. `i18n:app-wide` checks every frontend source file, including files outside the registry, for raw German display strings and missing catalog entries. The whole-repository audit independently inventories tracked files, including public HTML, emails, templates, AI and MCP descriptions, Android, documentation, operational scripts and visual assets. Guided tours have their own source-to-English catalog test. These checks report candidates and coverage gaps; inspect generated pages, email output and the main user journeys as well.

Do not translate stable API routes, database identifiers, enum values, resource names, protocol values or placeholders merely because they contain German. Translate their displayed labels. User-authored records, imported messages and external responses must remain unchanged.

## Deployment

Use the repository Dockerfile and the [Oracle Cloud ARM64 / Coolify guide](coolify-oracle-arm64.md). The application listens on port `4700`, persists data in `/data` and exposes `/healthz` for health checks.

## Compatibility document URLs

Existing document URLs remain available and now contain the canonical English guide. The `.de` suffix is retained as a technical URL alias.

- [Academy – guided tours](academy.md)
- [AI assistant (Conversation AI)](ai-assistant.md)
- [Android app “HyperLevel”](android-app.md)
- [Installing the app & push notifications](app.md)
- [Structure](architecture.md)
- [Bug reports & wishes](bug-reports.md)
- [Live collaboration everywhere](collaboration.md)
- [Email designer (drag & drop)](email-builder.md)
- [E-mail marketing: tests, segments, templates and deliverability](email-marketing.md)
- [Growth: attribution, affiliates & ad reports](growth.md)
- [Handbook: Taking over the company with HyperLevel](handbook.md)
- [Service: tickets, SLAs, knowledge base, surveys & health score](helpdesk.md)
- [Integrations: Zapier, Make, n8n, REST hooks, inbound webhooks, HubSpot migration, Lexware Office/sevDesk](integrations.md)
- [Course: Run your company with HyperLevel](kurs-firma-fuehren.md)
- [WhatsApp, Messenger & Instagram](meta-channels.md)
- [Companies, custom objects, associations & lead scoring](objects.md)
- [Office – documents, spreadsheets, presentations and PDF](office.md)
- [Partner program](partner-program.md)
- [HyperLevel documentation](README.md)
- [Reports & dashboards](reports.md)
- [SaaS mode: selling sub-accounts to your own customers](saas.md)
- [Self-hosting](self-hosting.md)
- [Website builder: editor, templates, content, accessibility & analytics](sites.md)
- [Social Planner: client approval and evergreen categories](social-planner.md)
- [Stripe payments](stripe.md)
- [Todoist sync](todoist.md)
- [Video studio (OpenShorts)](video-studio.md)

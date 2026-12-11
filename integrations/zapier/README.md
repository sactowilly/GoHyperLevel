# HyperLevel for Zapier

Private Zapier Platform CLI app for a self-hosted HyperLevel installation. The app is not published automatically; you choose whether and when to run `zapier push`.

## Included

| Feature | Details |
| --- | --- |
| Connection | Installation URL and API key (`pghl_…`; Settings → API & Webhooks). Agency keys (`pghla_…`) also work with a sub-account ID. Test: `GET /api/hooks/me`. |
| Instant triggers (REST hooks) | Contact created or updated, tag added, opportunity created or stage changed, deal won or lost, form submitted, appointment booked or cancelled, invoice paid, product purchased, task completed, message received, missed call, review received, any event. Optional filters include tag, pipeline, stage, form, calendar, product, and channel. |
| Actions | Create or update contacts, add or remove tags, create or move opportunities, create tasks, add notes, send messages, create invoice drafts. |
| Searches | Find contacts (also used by “find or create”) and opportunities. |

Zapier subscribes to events with `POST /api/hooks` and its destination URL, then unsubscribes with `DELETE /api/hooks/<id>` when a Zap is turned off. View subscriptions and delivery logs in HyperLevel under **Settings → API & Webhooks**. Test-trigger samples come from `GET /api/hooks/triggers/<trigger>/sample` (recent real events when available, otherwise a sample payload).

## Install and publish privately

```sh
npm install                 # only in this directory, not the main project
npx zapier login            # use your Zapier account
npx zapier register "HyperLevel"   # creates the private app (.zapierapprc)
npm test                    # runs without installing Zapier CLI dependencies (node --test)
npx zapier push             # uploads version 1.0.0; the app remains private
```

In the Zapier editor, select the **HyperLevel** app and enter the installation URL (for example, `https://crm.example.com`) and API key.

- Invite members or customers with `npx zapier users:add customer@example.com 1.0.0`, or use the invitation link from <https://developer.zapier.com>.
- To release a version, increment `version` in `package.json`, run `npx zapier push`, then `npx zapier promote <version>` and, if needed, `npx zapier migrate <old> <new>`.
- If the `zapier-platform-core` version listed in `package.json` is no longer available, use the version suggested by `npx zapier init`; `index.js` reads the installed version automatically.

## Files

```text
index.js             App definition (triggers, actions, searches, middleware)
authentication.js    Connection: URL, API key, optional sub-account ID
lib/definitions.js   Triggers and actions, checked against the server by repository tests
lib/hooks.js         REST-hook triggers and hidden dropdown lists
lib/creates.js       Actions → POST /api/hooks/actions/<key>
lib/searches.js      Searches → GET /api/hooks/search/…
test/app.test.js     Dependency-free node --test suite
```

Delivery signature: `x-pghl-signature = sha256(secret + body)`. Zapier does not need it, but custom receivers can verify it; the secret is returned by `POST /api/hooks`.

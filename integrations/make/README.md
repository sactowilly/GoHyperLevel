# HyperLevel for Make (Custom App)

This is a private Make app definition in JSON; it is not published. Create it as a **Custom App** in your Make account and copy in the sections below using the web interface or the Make Apps Editor for VS Code.

## Contents

| File | Make component |
| --- | --- |
| `app.json` | App name, description, color, and module groups |
| `base.imljson` | **Base**: connection base URL, `Authorization: Bearer …`, and error handling |
| `connections/gohigh.json` | **Connection** “HyperLevel”: installation URL, API key (`pghl_…`), optional sub-account ID for agency keys, and a `GET /api/hooks/me` test |
| `webhooks/gohigh_event.json` | **Dedicated webhook**: `attach` calls `POST /api/hooks` with `{{webhook.url}}` and the selected event; `detach` calls `DELETE /api/hooks/<id>` |
| `modules/watchEvents.json` | Instant trigger for 17 event types, including contacts, tags, deals, forms, appointments, invoices, purchases, tasks, messages, calls, reviews, and any event, with filters |
| `modules/*.json` | Actions to create or update contacts, add or remove tags, create or move opportunities, create tasks and notes, send messages, and create invoice drafts; contact and opportunity searches |
| `rpcs/*.json` | Picklists for pipelines, stages, tags, forms, calendars, and products |

## Setup

1. In Make, open **Custom Apps** and choose **Create a new app**. Use name `gohigh`, label “HyperLevel”, and language English.
2. Under **Base**, paste the contents of `base.imljson`.
3. Under **Connections**, create a connection of type *Basic* and copy `parameters` and `communication` from `connections/gohigh.json`.
4. Under **Webhooks**, create a *Dedicated* webhook using the “HyperLevel” connection. Copy `parameters`, `attach`, `detach`, and `communication` from `webhooks/gohigh_event.json`.
5. Create one RPC for each file in `rpcs/`, using the same name as its file.
6. Create one module for each file in `modules/`, using the same name and type (`type`/`typeId`: 10 = Instant Trigger, 4 = Action, 9 = Search). Copy `communication`, `expect` (mappable parameters), `interface`, and `samples`.
7. In a scenario, select **HyperLevel → New event (instant)**, create the connection, and choose an event. Make registers the webhook automatically. In HyperLevel, the subscription appears under **Settings → API & Webhooks** with source “Make”.

Deliveries include `x-pghl-signature = sha256(secret + body)`. If Make returns HTTP 410 three times because the webhook was deleted, HyperLevel disables the subscription. API references are available at `/api/docs.html` and `/api/openapi.json` on your installation.

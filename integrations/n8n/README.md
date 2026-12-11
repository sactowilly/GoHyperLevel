# HyperLevel for n8n (workflow templates)

These importable workflows use only built-in n8n nodes (Webhook, HTTP Request, and Manual Trigger); no community nodes are required.

| File | What it does |
| --- | --- |
| `01-subscribe-to-events.json` | Run once to register an n8n webhook URL as a REST webhook (`POST /api/hooks`) |
| `02-receive-events.json` | Accepts each webhook delivery and adds a note to the contact as an example |
| `03-form-to-opportunity.json` | Form submitted → create an opportunity in “Sales / New Lead” |
| `04-won-deal-invoice.json` | Deal won → create an invoice draft (net amount = deal value) and a “Review invoice” task |
| `05-external-lead.json` | Lead from any source → create or merge the contact and add the message as a note |
| `06-missed-call-callback-task.json` | Missed call → create a callback task due in two hours and send an SMS to the caller |

## Setup

1. In HyperLevel, open **Settings → API & Webhooks** and create an API key (`pghl_…`).
2. In n8n, open **Credentials → New → Header Auth**. Name the credential “HyperLevel API”, set header name `Authorization`, and value `Bearer pghl_…`.
3. Choose **Workflows → Import from File** and select a template. In its HTTP Request nodes, replace `https://YOUR-DOMAIN` with your installation URL and select the “HyperLevel API” credential.
4. Activate the receiving workflows (02–06) and copy the Webhook node’s **Production URL**.
5. Open template 01, enter that URL as `target_url` and an event such as `form.submitted`, `opportunity.won`, or `call.missed` (see `GET /api/hooks/triggers`), then run it once. The subscription appears in HyperLevel with source “n8n”.

To unsubscribe, call `DELETE /api/hooks/<id>` with the ID returned by template 01, or delete it from HyperLevel’s delivery log. To verify a signature, compute `x-pghl-signature` as SHA-256 of `secret + body`, using the secret returned by `POST /api/hooks`; for example, use a Code node.

n8n can also read the OpenAPI specification at `https://YOUR-DOMAIN/api/openapi.json` (HTTP Request node → “Import cURL”, or a tool such as Postman).

The template filenames are English. Existing webhook paths and payload fields, including the legacy `nachricht` alias, remain unchanged for compatibility.

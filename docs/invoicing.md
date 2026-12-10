# Invoicing: GoBD finalisation, cancellation invoices, credit notes and the e-invoice

**Revenue → Invoices** creates invoices, credit notes, and quotes under German bookkeeping rules: a finalised invoice has a **gap-free number** and **cannot be changed**, and mistakes are corrected with a **cancellation invoice** or a **credit note**. Each finalised invoice can be downloaded as a **PDF with a GiroCode**, as an **XRechnung 3.0** (EN 16931, CII, or UBL), or as a **ZUGFeRD 2.3 / Factur-X 1.07** PDF with the XML inside. Everything is scoped to a sub-account and belongs to the **Invoices & Payments** area (`payments`).

> **Not legal or tax advice, and no certification.** HyperLevel gives you the technical means for GoBD-conformant invoicing (immutability, traceability, completeness) and for the e-invoice. Whether your process as a whole is compliant (process documentation, retention, access control) remains your responsibility and your tax advisor's decision. See [open questions](#limits-and-open-questions).

- [States and what each one allows](#states-and-what-each-one-allows)
- [Finalising (GoBD)](#finalising-gobd)
- [Number ranges](#number-ranges)
- [Invoice cancellations and credit notes](#invoice-cancellations-and-credit-notes)
- [Fields of an invoice](#fields-of-an-invoice)
- [The e-invoice (XRechnung)](#the-e-invoice-xrechnung)
- [ZUGFeRD / Factur-X (PDF with the XML inside)](#zugferd--factur-x-pdf-with-the-xml-inside)
- [PDF and GiroCode](#pdf-and-girocode)
- [Archive and retention](#archive-and-retention)
- [Settings](#settings)
- [Existing invoices after the update](#existing-invoices-after-the-update)
- [API, events and MCP](#api-events-and-mcp)
- [Limits and open questions](#limits-and-open-questions)

## States and what each one allows

The stored `status` stays `draft | sent | paid | void | accepted` (so integrations keep working); the screen and the API add a derived `state`:

| `state` | Shown as | Meaning | What you can do |
| --- | --- | --- | --- |
| `draft` | Draft | No number yet. Freely editable and deletable. | Edit, **Finalise**, **Send** (finalises first), delete |
| `open` | Open | Finalised, nothing paid yet. Frozen. | **Record payment**, resend, create a credit note, **Cancel invoice** (only without credit notes – see [below](#storno-and-credit-notes)) |
| `partially_paid` | Partly paid | Finalised, part of the amount is paid. | Add the rest, create a credit note, cancel the invoice (only without credit notes) |
| `paid` | Paid | Paid in full. | Create a credit note, cancel the invoice (only without credit notes), take a payment back |
| `cancelled` | Cancelled | Cancelled by a cancellation invoice. Final. | Nothing – the cancellation document stands beside it |
| `credited` | Credited | Fully credited by credit notes with nothing paid. Stored as `void` with `cancelled_at`, but without a cancellation invoice. Final. | Nothing – the credit notes stand beside it |
| `discarded` | Discarded | A draft that was dropped (it never had a number). | Nothing |
| `accepted` | Accepted | Quotes only. | Convert into an invoice |

The rules live in one place (`server/services/invoice-model.ts`, `actionFor`). A change that is not allowed is refused with **409** and an English error message. A database trigger enforces the same rule, so even a script or raw SQL cannot edit a finalised invoice.

**Send** (invoice, quote, or credit note – web, app, API, MCP, and workflows alike) emails the customer once per click: while a document is being sent, a second send of the same document (a double click, two colleagues, or a workflow step at that moment) is refused with **409** (the document is already being sent). Once the first send succeeds, sending again as a deliberate resend works as before.

## Finalising (GoBD)

*Finalising* (button on a draft, or implicitly by **Send**, by marking a draft as paid, or through the API/MCP) does the following in **one transaction**:

1. gives the invoice its **number** from its [range](#number-ranges) – no number is ever consumed without a document (a rollback rolls the counter back too) and two parallel finalisations never get the same number;
2. fixes the **invoice date** (today, unless you chose one) and the **service date** (*Leistungsdatum*; empty means "same as the invoice date", printed that way);
3. stores a **snapshot** of everything that is printed – seller, buyer, lines, tax groups, terms, bank data – and its **SHA-256** (`doc_hash`);
4. writes an **audit entry** (`invoice_audit`, append-only, with the actor);
5. books the invoice in the ledger (see [Bookkeeping](backoffice.md)) and emits `invoice.finalised`.

From then on **lines, amounts, customer, tax treatment, number, date and snapshot are frozen** – by the API (409 with the field that was touched) and by database triggers. Still editable: the **note** (*Hinweistext*), the **due date** and the **payment link**; every such change is written to the audit trail with before and after. A finalised invoice **cannot be deleted**.

**Verify checksum** in the lock banner (or `GET /api/invoices/:id/verify`) recomputes the hash from the stored snapshot and compares it with the invoice row, archive, and ledger entry.

Before finalising, the dialog shows a **pre-check** (`GET /api/invoices/:id/precheck`): what blocks (no line, a tax treatment without its mandatory text or with the `…` placeholder still in it, a missing or invalid VAT ID where the tax treatment needs one, an invalid Leitweg-ID, or a service period that ends before it starts) and what is only a warning (seller name, address, or tax number missing – required under § 14 UStG; customer address above €250). With **Strict validation** (**Settings → Invoices**), warnings block finalisation too.

## Number ranges

Four ranges, each gap-free and with its own counter: **Invoices** (`RE-`), **Credit notes** (`GS-`), **Cancellation invoices** (`ST-`), and **Quotes** (`AN-`). Each range has a prefix, optional **year in the number** (`RE-2026-1001`), optional yearly reset, digit count with leading zeros, and a starting number. The **next number** can only be raised, never lowered; numbers already issued are never reused. An existing number (for an imported document) is skipped; that is the only reason a number can be left out.

Drafts have **no number** (the API shows `""`; the screen says “Draft”). Quotes get their number when they are created, as before.

<a id="storno-and-credit-notes"></a>
<a id="invoice-cancellations-and-credit-notes"></a>
## Invoice cancellations and credit notes

- **Cancel invoice** (button on a finalised invoice, `POST /api/invoices/:id/storno`, `ghl_invoice_cancel`) creates a **cancellation invoice** with its own number from the `ST-` range, a reference to the original (for example, “Cancellation of RE-1001 dated …”) and **all amounts with the opposite sign**. The original becomes `cancelled`, the ledger gets the counter-booking, and the invoice drops out of dunning. You can email the cancellation invoice in the same step. Time entries billed on the invoice are released.
- **No cancellation after a credit note; credit the remainder instead.** A cancellation invoice reverses the **whole** invoice; under § 14 UStG, a partial correction is a credit note. After a credit note has been finalised for an invoice, cancellation is refused with **409** because it would refund more than the invoice amount. The message identifies the remaining amount and points to **Credit remaining balance** – the button in the credit-note dialog, `POST /api/invoices/:id/credit-note` with `{ "remainder": true }`, or `ghl_invoice_credit_note` with `remainder: true`. It creates a draft credit note with one line per tax rate for the amount not yet credited. For a final invoice, this is the amount still due on that invoice; deducted partial invoices stay valid. VAT is rounded per rate, so net amounts may shift by a cent to make the remainder exact. When exact rounding is not possible, the credit note stops **one cent short, never above**; its `warnings` explain this. Settle that cent manually. Finalising it closes the invoice when fully credited; any paid portion is refunded separately.
- **Credit note** (`POST /api/invoices/:id/credit-note`, `ghl_invoice_credit_note`) is the partial-correction path: pick lines, quantities, and prices; a draft credit note with negative amounts is created, which you finalise like an invoice. The total of all credit notes cannot exceed the invoice. When credits leave **nothing open and nothing was paid**, the invoice closes in state `credited` (stored as `void` with `cancelled_at` so it cannot take a payment, further credit note, or cancellation). It drops out of open lists, dunning, online payment, and SEPA collection, and reports show it as **Credited**. Pending dunning notices are withdrawn. Credit notes already reverse the invoice's ledger entry. Invoices fully credited before the update were closed by migration `invoicing:002-credited-closed`.
- Credit notes and cancellations are separate documents (`kind: credit_note`, `credit_type: storno | credit`), frozen like invoices, booked **reversed** in the ledger with a reference to the original number, and exported with **type code 381** in XRechnung.
- Rounding is symmetric (half away from zero), so a cancellation invoice **exactly negates** the original, cent for cent.
- A payment that was received on a cancelled invoice is not refunded automatically – the dialog says so; the refund is a separate step at your bank or Stripe (a Stripe refund of an invoice triggers the cancellation entry automatically for team-calendar bookings).

## Fields of an invoice

| Field | Notes |
| --- | --- |
| **Service date / service period** | One date or a period. Required on a German invoice; when empty, the document says “same as invoice date.” |
| **Tax treatment** | Standard VAT, small-business VAT exemption (§ 19 UStG), reverse charge (§ 13b UStG), intra-community supply, export supply, or other VAT exemption (§ 4 UStG). Each non-standard mode sets VAT to 0% and inserts its **mandatory note text** (editable, but never empty); reverse charge and intra-community supply also require your VAT ID and the customer's. |
| **Customer VAT ID** | Format checked by country, including the German check digit; optional **VIES** lookup (**Settings → Invoices → VIES**): the result is shown and stored in the snapshot, and an unreachable service only triggers a warning. |
| **Leitweg-ID** | For authorities (B2G); checked for format and check digits (a wrong check digit warns, because some issuers use other schemes). Goes to BT-10 (buyer reference) and as the buyer's routing endpoint (scheme 0204). |
| **Kundenreferenz / Bestellnummer** | Printed and exported as the buyer reference (BT-10) when there is no Leitweg-ID; without either, the invoice number is used, because XRechnung requires the field. |
| **Early-payment discount** | Percentage and days. Printed as a sentence and exported in **structured form** (`#SKONTO#TAGE=…#PROZENT=…#BASISBETRAG=…#`); a payment marked as having the discount applied is stored as a discount row beside the payment (the invoice counts as paid). The ledger does **not** book the discount automatically; a warning explains that the difference remains on the receivable until you and your tax advisor clear it as a revenue reduction. |
| **Partial and final invoices** | `inv_type` *partial* is a regular invoice titled *Partial invoice* (type code 326). A *final* invoice lists the full delivery and **deducts the finalised partial invoices** you select (including their VAT; BT-113 “prepaid amount” in XRechnung). A partial invoice can be deducted once. A cancellation invoice for a final invoice keeps those deductions: the partial invoices remain valid, so the refund is limited to what the final invoice charged (also BT-113/BT-115 in XRechnung). |
| **Unit per line** | UN/ECE unit code (piece, hour, day, month, kg, m, flat rate, etc.); exported as entered. |
| **Quote → invoice** | **Convert to invoice** copies lines, customer, and tax treatment into a draft that **references the quote**; a quote can be converted several times (for example, partial invoices followed by a final invoice). An accepted or converted quote is frozen. |

VAT is rounded **once per tax rate** over the sum of the net lines (EN 16931 BR-CO-17), not per line. Invoices created before the update keep their old per-line rounding (`calc = line`), so no old total changes by a cent.

## The e-invoice (XRechnung)

A finalised invoice or credit note can be downloaded as **XRechnung 3.0** – `urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0`, Peppol BIS profile – in two syntaxes:

- **CII** (UN/CEFACT Cross Industry Invoice D16B) – the format inside ZUGFeRD / Factur-X;
- **UBL 2.1** (`Invoice`, or `CreditNote` for type code 381).

Covered: seller and buyer with address and contact (BG-4/5/6/8/9), VAT IDs and tax number, invoice and service date or period, due date and structured payment terms, **SEPA credit transfer** (IBAN, BIC), lines with quantity, unit and VAT category, **VAT breakdown** (S, Z, E, AE, K, G with exemption reason and VATEX code), document-level totals, prepaid amount, references to a preceding invoice (cancellation invoice, credit note, final invoice) and the order/Leitweg-ID, notes.

**Own validator.** Every file is parsed back and checked before it is offered: all mandatory business terms (BT) of XRechnung, the arithmetic rules **BR-CO-10 … BR-CO-17** (sums, rounding, VAT per category), VAT-breakdown consistency (BR-S/Z/E/AE/IC/G rules), code lists (currency, country, unit, VAT category, type code), and the German **BR-DE** rules (seller contact, payment means, Leitweg-ID/reference). A failing file is never handed out (`422` with the list of problems). **Check e-invoice** in the invoice shows the same validation as a preview, including for drafts.

> The built-in validator is **not** the official KoSIT validator. It covers the rules that matter for the generated documents, but you should run the first productive files through the [KoSIT validator](https://github.com/itplr-kosit/validator) (or your receiver's portal) once. The fixtures under `tests/invoice-fixtures.ts` (standard, mixed rates, reverse charge, § 19, credit note 381, partial payments / final invoice) are meant for exactly that.

**Sending.** **Settings → Invoices → Attach XRechnung** attaches the XML to the invoice email beside the PDF; `POST /api/invoices/:id/send` accepts `attach_xrechnung: "cii" | "ubl"` per call. The customer page `/i/<token>` offers **PDF** and **XRechnung (XML)**. Upload to a federal portal (ZRE/OZG-RE) or a Peppol access point is **not** built in; download the file and upload it there.

## ZUGFeRD / Factur-X (PDF with the XML inside)

*Documents → ZUGFeRD PDF* on a finalised invoice or credit note (or `GET /api/invoices/:id/zugferd`) gives a **hybrid invoice**: the same PDF as the PDF download, with the CII XML embedded the way **ZUGFeRD 2.3 / Factur-X 1.07** describe it. A person reads the PDF, a program (DATEV, lexoffice, sevDesk, the receipts inbox of another HyperLevel …) reads the XML.

| | |
| --- | --- |
| Profile | **EN 16931** (Comfort; default) – guideline `urn:cen.eu:en16931:2017`, attached as `factur-x.xml`. `?profile=xrechnung` gives the ZUGFeRD profile **XRECHNUNG**: the attached `xrechnung.xml` is byte for byte the XRechnung (CII) download. |
| XML | The CII generator and the own validator of the XRechnung (profile `en16931` relaxes only the XRechnung-only rules). Same data requirements – a missing seller phone number or IBAN answers `422` with the list. Checked in development against the Factur-X 1.07 EN 16931 XSD. |
| Attachment | Embedded file stream `/Subtype text/xml` (compressed, `/Params` with size, MD5 and date), file specification with `/AFRelationship /Alternative`, the `EmbeddedFiles` name tree and the `/AF` array on the catalog. |
| Metadata | XMP with `pdfaid:part 3` / `conformance B`, Dublin Core, the Factur-X PDF/A extension schema and `fx:DocumentType INVOICE`, `fx:DocumentFileName`, `fx:Version 1.0`, `fx:ConformanceLevel` (`EN 16931` or `XRECHNUNG`); an Info dictionary with the same title, author, subject and dates; a document ID. |
| Colour | An OutputIntent `GTS_PDFA1` with an **sRGB ICC profile** (written by HyperLevel, ICC v2, no binary file in the repository). |
| Archive | Every generated file goes into the invoice archive (`kind: zugferd`, SHA-256, retention 8 years; identical bytes once) with an audit entry `zugferd.generated`. |

The file is made by a small post-processing step on HyperLevel's own PDF writer (it reads the PDF's cross-reference table and writes it again as one PDF 1.7 revision) – **no PDF library and no new dependency**.

**Sending.** **Settings → Invoices → Attach ZUGFeRD PDF instead of plain PDF** (`attach_zugferd`, **off by default**) puts the hybrid PDF (profile EN 16931) into the invoice email instead of the plain PDF and archives that exact file. If the e-invoice cannot be created because data is missing, the email goes out with the plain PDF and the trail notes `zugferd.attach_skipped`. `POST /api/invoices/:id/send` accepts `attach_zugferd: true | false` per call; an explicit `true` returns `422` instead of falling back.

**Honest limit – PDF/A-3.** The e-invoice part (XML, attachment, relationship, XMP, output intent) follows the specification, but the **page content keeps the PDF base fonts (Helvetica) without embedding them**. PDF/A requires embedded fonts, so a strict PDF/A-3 validator (veraPDF, the Mustang validator, some portals) reports the file as *not PDF/A-3b conformant* (font rule 6.2.11.4 of ISO 19005-3)<!-- oss-check: allow -->, even though the XML is valid and readable. Most receiving programs extract the XML regardless; if a receiver insists on a validated PDF/A-3, send the **XRechnung** (the XML is the legal original anyway) or convert the PDF with a PDF/A tool (e.g. Ghostscript) and attach the XML there. Full PDF/A-3 needs an embedded font (a font file in the repository and a TrueType writer) – not done yet.

### The timeline in Germany (as of 2026)

| From | What |
| --- | --- |
| 1 Jan 2025 | **Every business must be able to receive** e-invoices in the EN 16931 format (XRechnung, ZUGFeRD ≥ 2.0.1 EN16931/Extended). HyperLevel reads them in the receipts inbox ([backoffice.md](backoffice.md)). A plain PDF is treated as another invoice format and may still be issued during the transition. |
| 2025 – 2026 | Transition: paper and other formats (PDF) remain allowed for issuing, if the receiver agrees. |
| 1 Jan 2027 | **Issuing** an e-invoice is mandatory for businesses with a **prior-year turnover above 800,000 €**. |
| 1 Jan 2028 | Mandatory for **all** domestic B2B invoices. |

Exceptions: invoices up to €250 (small-value invoices), tickets, and invoices under the **small-business VAT exemption (§ 19 UStG)** do not have to be e-invoices (they may be, and HyperLevel can produce them). B2C invoices are not covered. For details and edge cases, consult your tax advisor.

## PDF and GiroCode

`GET /api/invoices/:id/pdf` (and `/i/<token>/pdf` for the customer) renders the invoice **on the server** – no browser needed, deterministic bytes: **DIN 5008 Form B** layout (address in the window of a C6/5 envelope, sender line, folding marks), the invoice information block, lines with VAT per line, **VAT breakdown per rate**, deductions, required tax note, payment terms with early-payment discounts, **bank details**, footer, page numbers on multi-page documents, the sub-account logo, a **Draft** watermark on drafts, and **Paid** / **Cancelled** stamps based on the live status. The PDF is generated from the **frozen snapshot**, so it is the same file today and in eight years (except for the note and due date, which remain editable).

Long names, addresses and references stay on the page and never run into each other: a line gets smaller (down to a readable size) before anything is cut, the customer's address wraps inside the window (it is never shortened), and emoji are left out because the PDF base fonts cannot print them. The dunning letter follows the same rules.

Open invoices carry a **GiroCode** (EPC069-12 v002 QR code: recipient, IBAN, BIC, amount, remittance) so a banking app fills the transfer in. It is drawn as vector graphics and shows the **open** amount.

The PDF is attached to the invoice email (switch it off with **Attach PDF**). The plain PDF has no embedded XML; the **ZUGFeRD PDF** carries the XML – see [ZUGFeRD / Factur-X](#zugferd--factur-x-pdf-with-the-xml-inside).

## Archive and retention

Every PDF, ZUGFeRD-PDF and XRechnung that is **e-mailed**, and every XRechnung and ZUGFeRD-PDF that is downloaded, is stored once in the **document archive** of the bookkeeping (the same one as the receipts: written once, never changed or deleted, SHA-256) and linked to the invoice (`invoice_documents`; the invoice page lists them under *Dokumente*). Identical bytes are stored once. Each entry notes its **retention until 31 Dec of the issue year + 8** – booking vouchers (*Buchungsbelege*, thus invoices) have to be kept eight years since 2025 (§ 147 AO; commercial letters six years, § 257 HGB). Deleting the sub-account is the only thing that removes the archive; nothing in the app deletes a document earlier. Keep `data/` in your backups.

## Settings

**Settings → Invoices** (`GET/PUT /api/invoice-settings`):

- **Sender** – street, postal code, city, country, tax number, VAT ID, contact person (name, email, phone: XRechnung requires a contact), and footer. Company name, email, and phone come from **Company**.
- **Bank** – bank, IBAN (checked, mod 97), BIC, PayPal.me.
- **Tax and payment** – default VAT rate, payment term, default tax treatment for new invoices, and small-business VAT exemption.
- **On finalising and sending** – strict validation, VIES lookup, attach PDF, attach a ZUGFeRD PDF instead of a plain PDF (`attach_zugferd`, off by default), attach XRechnung, and choose the syntax (CII or UBL).
- **Number ranges** – the four ranges above.

## Existing invoices after the update

The migration `invoicing:001-gobd` is non-destructive:

- invoices that were **sent, paid, or cancelled** are **finalised** (snapshot of what they printed at that moment, SHA-256, audit entry “finalised during update”); their numbers stay, and the counters continue **after the highest issued number** for each prefix;
- **drafts** get an internal placeholder (`Draft-…`, never shown) and receive their number when finalised;
- recognisable tax treatments (for example, the old small-business VAT-exemption flag and 0% lines with the § 19 note) are set; paid invoices get their `paid_cents`;
- other modules that still change the status with raw SQL (imports, scripts) are picked up by a background pass within 30 seconds and **adopted** (number, snapshot, freeze) with an audit entry marked “adopted after the update.”

Stripe payments, the dunning module, Norman/Lexware links, recurring invoices, project time billing, and team-calendar bookings keep working: they finalise on payment or send and read the **open amount** (total minus payments, credits, and deducted partial invoices). Online payment requests exactly that amount – Stripe Checkout (**Pay now**, one line for the invoice balance once something is paid, credited, or deducted), the PayPal.me link, the GiroCode, or SEPA collection – and a Stripe payment is recorded for the amount received, never more than the open balance ([stripe.md](stripe.md#what-happens-when-someone-pays)). **PayPal and Mollie** collect the open amount through the pay page, and a **gift card** is recorded as a payment; both use `recordPayment` with the same rules ([payment-providers.md](payment-providers.md#what-happens-when-the-money-arrives), [store.md](store.md#gift-cards)).

Finalised, open invoices can also be **collected by SEPA direct debit** with your own mandate ([sepa.md](sepa.md)): the collection is recorded as a payment with method **SEPA direct debit**, a return as a reversal, and the audit trail shows **SEPA direct debit submitted**.

## API, events and MCP

| Endpoint | |
| --- | --- |
| `POST /api/invoices/:id/finalise` · `GET …/precheck` | Finalise / what blocks or warns |
| `POST …/storno` · `POST …/credit-note` · `POST …/convert` | cancellation (`reason`, `send`; 409 once credit notes exist), credit note (`items`, `reason` – or `remainder: true` for the rest), quote → invoice (`inv_type`) |
| `GET/POST …/payments` · `POST …/payments/:pid/revert` | Payments (`amount_cents`, `paid_at`, `method`, `note`, `skonto`) and taking one back (a reversal row, nothing is deleted) |
| `GET …/pdf` · `GET …/xrechnung?syntax=cii\|ubl[&format=json]` · `GET …/zugferd?profile=en16931\|xrechnung[&format=json[&include_pdf=1]][&download=1]` · `GET …/einvoice/check` | Files and the preview check |
| `GET …/documents` · `GET …/documents/:docId/download` | The archive of the invoice |
| `GET …/audit` · `GET …/verify` | Trail and integrity check |
| `POST /api/invoices/vat-check` | Format (and optional VIES) check of a VAT ID |
| `GET/PUT /api/invoice-settings` | Settings and ranges |

`PATCH /api/invoices/:id` with `{ status }` follows the state machine above; fields that are frozen answer **409** with `{ locked: true, field }`.

Every invoice in the API carries `state`, `state_label`, `open_cents` and `days_overdue` – calendar days past the due date in the sub-account's time zone (0 on the due day itself and for anything that is not open; the same count as [dunning](dunning.md#overdue-invoices)).

**Events** on the internal event bus (other modules listen to them; there are no workflow triggers for the new ones yet): `invoice.finalised`, `invoice.partially_paid`, `invoice.paid`, `invoice.cancelled`.

**MCP tools:** `ghl_invoice_finalise`, `ghl_invoice_cancel` (creates a cancellation invoice; destructive hint), `ghl_invoice_credit_note`, `ghl_invoice_record_payment`, `ghl_invoice_xrechnung` (returns the XML), `ghl_invoice_zugferd` (ZUGFeRD PDF: file name, SHA-256, embedded XML, and download path; `include_pdf: true` adds the PDF as Base64), and `ghl_quote_to_invoice`. The existing `ghl_list_invoices`, `ghl_link_invoice`, and `ghl_pm_invoice_time` keep working and show the new `state`, `number` (empty for drafts), and amounts.

## Limits and open questions

- **ZUGFeRD is not strictly PDF/A-3.** The ZUGFeRD-PDF has the attached XML, XMP, extension schema and sRGB output intent, but the fonts are not embedded, so a strict PDF/A-3b validator rejects the PDF part (see [above](#zugferd--factur-x-pdf-with-the-xml-inside)). Profiles MINIMUM, BASIC WL, BASIC and EXTENDED are not offered. For authorities send the **XRechnung**.
- **Validation** is the built-in rule set, not KoSIT's complete Schematron – see above.
- **No transport** to Peppol or the federal portals; download and upload.
- **VIES** is a simple lookup, not a qualified confirmation request with proof for the tax office; request that from the BZSt if a dispute is likely.
- **Rounding.** VAT per rate is the EN 16931 way; some accounting programs round per line. A receiver that recomputes per line can see a one-cent difference on invoices with many lines – the document is correct as stated.
- **Paid in part, credited for the rest.** Such an invoice has nothing open but keeps the status `sent` (state **Open**): it is no longer dunned, counted as overdue, or offered for payment, but it is not closed either. Whether it should become `paid` when the final payment arrives depends on how revenue should count unrefunded credit notes; this remains an open product decision.
- **Corrections.** HyperLevel offers cancellation followed by a new invoice, and partial credit notes. Ask a tax advisor how to correct an invoice under the small-business VAT exemption that incorrectly showed VAT (§ 14c UStG).
- **Process documentation.** The app helps with the technical part (immutability, audit trail, archive); you are responsible for the process documentation and backup retention.
- Open for your tax advisor: whether the *Leistungsdatum* default "same as the invoice date" is acceptable in your cases; the e-invoice transition rules for your turnover; the retention of the XRechnung as the "original" (the XML is the original, the PDF a visualisation).

SMART IMPORT & RECONCILE

Feature Requirements & Technical Build Specification
SuiDhaaga • Expo / React Native • Android-first • Local-first • v1.0

---

## 1. Purpose

Dad already saves PDFs and screenshots of card transactions and monthly
statements from his email. Today that archive is dead weight — he still types
every expense by hand. This feature turns those files into two things:

1. **Faster expense entry.** Drop in a screenshot or receipt, get a pre-filled
   draft transaction. Fewer taps than typing.
2. **Truth reconciliation.** Import a monthly statement and diff it against
   what he actually recorded. Find what he forgot, what he double-entered, and
   what the bank charged that he never saw. Keep a permanent record of each
   reconciliation.

The second one is the real prize. Expense trackers rot because the user never
knows if their records are complete. A monthly statement diff makes the app
*trustworthy*, not just convenient.

Non-goal: replacing manual entry. Manual entry stays the fast path (§10 of
Idea.md). This is an additional on-ramp.

---

## 2. Decisions & rationale

These were researched and settled before writing this spec. Recorded here so we
don't relitigate them.

### 2.1 No Gmail integration in v1

`gmail.readonly` is a Google **restricted scope**. Two options, both bad for a
two-person family app:

- OAuth app left in "Testing" status: works immediately, but **refresh tokens
  expire every 7 days**. Dad re-authenticates weekly. This destroys the entire
  value proposition of background sync.
- Publish + verify: requires Google app verification *and* an annual
  third-party CASA security assessment. Real money, weeks of process.

**Decision: Android share sheet instead.** Dad is already inside Gmail looking
at the attachment. He taps Share → SuiDhaaga. One extra tap versus background
sync, and it costs zero OAuth, zero verification, zero token expiry.

Escape hatch if we ever want true auto-ingest without Google verification: IMAP
with a Gmail app-specific password (needs 2FA on the account) over
`react-native-tcp-socket`. Significant work. Deferred, documented, not planned.

### 2.2 No on-device LLM

The target device is a **Galaxy S23**, which cannot run Gemini Nano. AICore /
Gemini Nano support begins at the Galaxy S24; ML Kit GenAI's Samsung list begins
at the S25. The S23 is excluded from both.

(Also noted: "Gemma 4" does not exist. Gemma 3 / 3n is current. Running Gemma 3n
via MediaPipe would need a native module, a multi-GB model download, and would
still be worse at Indian bank statement layouts than cloud Flash. Not worth it.)

On-device AI is revisitable when the hardware changes, or on iOS once Private
Cloud Compute / on-device Foundation Models ship. The `ParseEngine` abstraction
in §6 exists so this is a drop-in later, not a rewrite.

### 2.3 Google AI Pro does not help

Per Google's docs, AI Pro benefits "apply only within the Google AI Studio web
interface. Direct use of the Gemini API (such as using API keys or external
applications) is billed and managed separately." The $10/month Google Cloud
credit from the Developer Program can apply to the Gemini API, but on prepay
billing you must first purchase $10 of prepaid credits before it does.

This does not matter — see §12. Real cost is cents per month. Do not architect
around cost.

### 2.4 User-supplied API key, no backend

The key is entered in Settings and stored in `expo-secure-store`. Not embedded
in the APK (extractable), and no proxy backend (would break the local-first
principle in Idea.md §15).

### 2.5 PDFs are parsed as text locally, not sent as files

Dad's statement PDFs are password-protected — standard for Indian banks. Gemini
cannot open an encrypted PDF, so we must decrypt locally regardless.

Since we're already unlocking it locally, we extract the **text** locally and
send only text to the model. This is strictly better on three axes:

- Solves the password problem (the only viable path anyway).
- Cheaper and faster than sending page images.
- The statement document itself never leaves the device — only its text.

Bank statements are digital text PDFs, not scans, so text extraction is
high-fidelity. Images and screenshots still go to the model as images (vision),
since there is no local text layer.

### 2.6 Matching is deterministic, not AI

The LLM does **extraction only**. Statement-line-to-transaction matching is
plain TypeScript (§7). Rationale: debuggable, unit-testable, free, offline,
and reproducible. An LLM deciding which transaction matches which line would be
non-deterministic over financial records — unacceptable.

---

## 3. Two pipelines

Critically, these are *not* one feature with a flag. They have different inputs,
different outputs, and different UX.

### Pipeline A — Quick Capture (1 document → 1 draft transaction)

Input: a payment SMS screenshot, a UPI alert, a merchant email receipt, a photo
of a paper bill.

Output: **one** draft transaction — amount, merchant, date, card (auto-matched
by last-4), suggested category.

Flow: share/pick → parse → review pre-filled Add Transaction form → Save.

Success metric: faster and less error-prone than typing it manually.

### Pipeline B — Statement Import & Reconcile (1 document → N lines → a diff)

Input: a monthly credit card statement PDF.

Output: a statement **header** (statement amount, minimum due, due date, period
start/end) *plus* every line item; then a reconciliation session diffing those
lines against recorded transactions.

Flow: share/pick → unlock if needed → parse → confirm card & period → match →
review diff → bulk-apply → reconciliation saved permanently.

Bonus synergy: the parsed header auto-populates the existing
`billing_statements` row (`statement_amount`, `minimum_due`, `due_date`), which
is currently manual.

---

## 4. Ingestion

### 4.1 Android share target

Register SuiDhaaga to receive `image/*` and `application/pdf` via
`ACTION_SEND` / `ACTION_SEND_MULTIPLE`. The repo is on prebuild with a committed
`android/` directory, so a config plugin or a direct `AndroidManifest.xml`
intent-filter both work. Preferred library: `expo-share-intent` (config plugin +
JS hook), falling back to a hand-written intent-filter plus `expo-linking` if it
misbehaves on SDK 57.

Incoming share must be handled in **both** cold-start and warm-resume states.
Note this interacts with the auth gate in `app/_layout.tsx`: a shared file
arriving while locked must be **held** until unlock completes, then routed — not
dropped. This is the most likely source of bugs in the whole feature.

### 4.2 In-app pickers

On the Document Inbox screen: Take Photo (`expo-image-picker` camera),
Choose Image (gallery), Choose File (`expo-document-picker`, PDFs).
All three already exist as dependencies.

### 4.3 Copy-in and dedupe

Every accepted document is immediately copied into app-local storage at
`documents/` (mirroring the existing `receipts/` pattern in
`src/services/receipts.ts`), and a **SHA-256 of the file bytes** is computed
and stored.

The hash is a unique index. Re-sharing the same screenshot is detected and
routed to the existing document instead of being parsed again. This prevents
duplicate transactions *and* wasted API calls, and it will happen constantly in
practice because share sheets invite repeat taps.

---

## 5. PDF handling & passwords

Library: **`expo-pdf-text-extract`** (native PDFBox on Android, PDFKit on iOS).
Vetted: created 2026-01, ~6.4k downloads/month, first-class password support
with `PASSWORD_REQUIRED` / `INCORRECT_PASSWORD` error codes and an
`isPasswordProtected()` probe. Single-maintainer package — accepted risk,
because the fallbacks are worse.

Flow:

1. `isPasswordProtected(uri)` — probe. PDFs that declare encryption but open
   with an empty password report `false` and need no prompt.
2. If protected, try any **saved password for that card** first (§5.1).
3. On `PASSWORD_REQUIRED` / `INCORRECT_PASSWORD`, prompt. Show the bank's usual
   hint pattern if we know it.
4. `extractText(uri, password)` → raw text → store on the document row → send
   text to the parse engine.

### 5.1 Saved statement passwords

Indian bank statement passwords are formulaic and **stable per bank** (e.g.
first 4 letters of name + DDMM of birth). Requiring re-entry every month would
be the single most annoying part of this feature.

Store an optional password per card in `expo-secure-store` under a
`stmt_pw_<cardId>` key — **never in SQLite**, never in backups, never in
exports. Offer "remember this password" on successful unlock.

Note this is a deliberate, scoped exception to Idea.md §27's "no banking
credentials." A statement-PDF password is not a banking credential — it grants
no account access. It is stored in the device keystore and excluded from
backup/export. Called out explicitly so it isn't mistaken for scope creep.

### 5.2 Fallbacks if the library fails

In order: (a) tell the user to re-save the PDF unprotected (Gmail's print-to-PDF
strips encryption); (b) screenshot the statement and use the image/vision path;
(c) `rn-pdf-decrypt` — pure-JS AES-256/RC4, Hermes-compatible, but only
83 downloads/month and never updated, so last resort only.

---

## 6. AI extraction

### 6.1 Engine abstraction

```
src/services/parsing/
  types.ts          ParseEngine interface, ParsedReceipt, ParsedStatement
  geminiEngine.ts   cloud Gemini implementation
  index.ts          engine selection from settings
```

`ParseEngine` exposes `parseReceipt(input)` and `parseStatement(input)`, where
input is `{ kind: 'text', text }` or `{ kind: 'image', base64, mimeType }`.
Everything above this layer is engine-agnostic, so an on-device engine can be
added later without touching UI or reconciliation.

### 6.2 Model & API

Gemini Flash / Flash-Lite via the Gemini API with a **JSON response schema**
(structured output). Pin the exact model id at implementation time and store it
on each document row as `parse_model` — so that when extraction quality shifts
after a model update, we can tell which documents were parsed by what.

Use structured output, not prompt-and-hope JSON parsing. Set temperature low.

### 6.3 Receipt schema (Pipeline A)

```
amount            number        required
currency          string|null   ISO code if visible
merchant          string        required, as printed
transactionDate   string|null   ISO date; null if absent
cardLastFour      string|null   4 digits if visible
suggestedCategory string|null   MUST be one of our category names
isCredit          boolean       refund/reversal
confidence        number        0..1
notes             string|null
```

### 6.4 Statement schema (Pipeline B)

```
bankName          string|null
cardLastFour      string|null
statementDate     string|null   ISO
periodStart       string|null   ISO
periodEnd         string|null   ISO
statementAmount   number|null   total due
minimumDue        number|null
dueDate           string|null   ISO
openingBalance    number|null
lineItems[]:
  transactionDate string|null   ISO
  postingDate     string|null   ISO
  description     string        as printed
  amount          number        always positive
  isCredit        boolean       payment / refund / cashback
  isFee           boolean       interest, late fee, GST, annual fee
confidence        number        0..1
```

### 6.5 Hard extraction rules

- **Never return a full card number.** Prompt must instruct last-4 only, and we
  additionally regex-strip any 12+ digit run from output before persisting.
  Idea.md §7 is non-negotiable and the model must not be trusted to honour it.
- `suggestedCategory` must be validated against the live categories table.
  Unknown → `Other`. Never auto-create categories from model output.
- All amounts positive; direction carried by `isCredit`. Sign confusion is the
  most likely source of silently wrong totals.
- Model output is **never written straight to `transactions`.** It lands in
  `document_line_items` and requires an explicit user action to become a
  transaction.

### 6.6 Credits and fees

Statements contain payments, refunds, cashback, interest, GST and annual fees —
not just spending. These must be classified, or every total breaks:

- `isCredit` + payment-like description → maps to the existing
  `Credit Card Payment` category.
- `isFee` → `Bills & Utilities`, and defaults to `faltu` expense nature.
- Credits are excluded from spend totals and from the statement-vs-app
  spend comparison.

---

## 7. Reconciliation algorithm

Pure TypeScript in `src/services/reconcile.ts`. No network, no AI, unit-testable.

### 7.1 Candidate set

Recorded transactions where: card is the statement's card **or any addon rolling
up to it** (reuse the existing `getCardIdsForCard` logic from
`app/transactions/history.tsx`), `is_deleted = 0`, and date within the statement
period widened by a ±5 day margin.

### 7.2 Scoring

For each (line item, transaction) pair, score 0..1:

- **Amount** — hard gate. Exact = 1.0. Within ₹1 or 0.5% = 0.9 (rounding).
  Within 25% *and* the line is a plausible tip/forex case = 0.5. Otherwise the
  pair is rejected outright.
- **Date** — same day 1.0, decaying to 0 at ±5 days. Statements post *after*
  the transaction, so the window is asymmetric: -1 to +5 days.
- **Merchant** — normalize both (uppercase, strip punctuation, collapse
  whitespace, drop known noise tokens like `POS`, `UPI`, city names, terminal
  IDs), then token-overlap + trigram similarity.

Weighted: amount 0.5, date 0.2, merchant 0.3.

### 7.3 Assignment

Greedy: sort all viable pairs by score descending, take the best, mark both
sides consumed, repeat. Not optimal (Hungarian would be), but predictable and
easy to explain in the UI, which matters more here.

One-to-one only. A transaction may match at most one line and vice versa.

### 7.4 Outcome states

| State | Meaning | Default action |
|---|---|---|
| `matched` | score ≥ 0.85 | none, confirm |
| `amount_differs` | matched but amount differs | show both, offer update to statement amount |
| `low_confidence` | 0.5–0.85 | user confirms or rejects |
| `in_statement_only` | he never recorded it | **pre-checked for import** |
| `in_app_only` | recorded, not on statement | flag: pending, wrong card, or duplicate |
| `duplicate_suspect` | 2+ app txns matching one line | flag for deletion |

### 7.5 Review UX

Bulk review screen, grouped by state, `in_statement_only` items **pre-checked**,
single **Add All Selected** button. Chosen because the realistic use case is a
month of catch-up in one sitting, not one-at-a-time deliberation. Each row is
individually uncheckable, category-editable inline, and defaults to `acche`
expense nature.

`in_app_only` items are never auto-deleted. Deleting financial records without
explicit per-item confirmation is unacceptable; they route to the existing soft
delete / trash flow.

### 7.6 Reconciliation record

Persist the session: statement total, app-recorded total, counts per state, and
per-line resolutions. Re-running a reconciliation supersedes rather than
overwrites the prior record, so history is auditable — matching the app's
existing soft-delete philosophy.

---

## 8. Data model — migration 6

Follows the existing incremental pattern in `src/database/migrations.ts`
(`currentVersion < 6`, then `INSERT INTO schema_version`).

```sql
CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,              -- 'receipt' | 'statement'
  source TEXT NOT NULL,            -- 'share' | 'camera' | 'gallery' | 'file'
  file_uri TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_hash TEXT NOT NULL,         -- sha256, dedupe
  card_id TEXT REFERENCES cards(id),
  status TEXT NOT NULL DEFAULT 'pending',
     -- pending|parsing|parsed|failed|applied|discarded|needs_password
  parse_engine TEXT,
  parse_model TEXT,
  raw_text TEXT,
  parsed_json TEXT,
  confidence REAL,
  error_code TEXT,
  error_message TEXT,
  page_count INTEGER,
  is_encrypted INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_documents_hash ON documents(file_hash);
CREATE INDEX idx_documents_status ON documents(status);
CREATE INDEX idx_documents_card ON documents(card_id);

CREATE TABLE document_line_items (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  line_index INTEGER NOT NULL,
  raw_description TEXT NOT NULL,
  normalized_merchant TEXT,
  amount REAL NOT NULL,            -- always positive
  is_credit INTEGER DEFAULT 0,
  is_fee INTEGER DEFAULT 0,
  transaction_date TEXT,
  posting_date TEXT,
  suggested_category_id TEXT REFERENCES categories(id),
  match_status TEXT DEFAULT 'unmatched',
  matched_transaction_id TEXT REFERENCES transactions(id),
  match_score REAL,
  action TEXT DEFAULT 'pending',   -- pending|imported|ignored|linked
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_line_items_document ON document_line_items(document_id);
CREATE INDEX idx_line_items_status ON document_line_items(match_status);

CREATE TABLE reconciliations (
  id TEXT PRIMARY KEY,
  statement_id TEXT REFERENCES billing_statements(id),
  document_id TEXT NOT NULL REFERENCES documents(id),
  card_id TEXT NOT NULL REFERENCES cards(id),
  status TEXT NOT NULL DEFAULT 'in_progress',  -- in_progress|completed|superseded
  statement_total REAL DEFAULT 0,
  app_total REAL DEFAULT 0,
  matched_count INTEGER DEFAULT 0,
  missing_count INTEGER DEFAULT 0,
  extra_count INTEGER DEFAULT 0,
  imported_count INTEGER DEFAULT 0,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_reconciliations_statement ON reconciliations(statement_id);

-- provenance on existing table (guarded ALTERs, per existing migration style)
ALTER TABLE transactions ADD COLUMN source TEXT DEFAULT 'manual';
ALTER TABLE transactions ADD COLUMN source_document_id TEXT;
ALTER TABLE transactions ADD COLUMN source_line_item_id TEXT;
```

Provenance matters: from any transaction you can reach the exact PDF line it
came from. Essential for trusting AI-generated records.

---

## 8A. Backwards compatibility with existing backups

**Hard requirement.** `backupdb/SuiDhaaga_Backup_2026-08-14.db` contains 14
hand-entered cards (6 of them addons with parent links) and must restore
correctly on every future build. Re-entering that data is unacceptable.

### 8A.1 What the reference backup actually contains

Inspected, not assumed:

| Property | Value |
|---|---|
| `schema_version` | **2** (single row — no row `1`) |
| Tables | `cards`, `categories`, `transactions`, `settings` only |
| Missing vs current | `billing_statements`, `transactions.expense_nature` |
| Present already | `cards.parent_card_id`, `cards.billed_separately` |
| Cards | 14 (8 primary, 6 addons; all parent links resolve) |
| Transactions | 10 (all `receipt_uri` NULL) |
| Categories | 15 — 14 defaults **+ 1 custom ("FALTU")**, which a transaction references |
| Settings | 8 keys |
| `PRAGMA integrity_check` | ok |

Note the `schema_version` table holds only `{2}`, not `{1,2}`. An earlier build
evidently wrote a single row rather than accumulating them. `runMigrations`
reads `ORDER BY version DESC LIMIT 1`, so both styles work — but **never assume
the version rows are contiguous or that a given version row exists.**

### 8A.2 Verified: v2 → v6 restores cleanly

The migration chain 3 → 4 → 5 → draft 6 was executed against a copy of the real
backup. Result: version 6, all 14 cards / 10 transactions / 15 categories
preserved, addon parent links intact, `integrity_check` and `foreign_key_check`
both clean, and `expense_nature` correctly backfilled to `'acche'` on all 10
existing rows (SQLite backfills on `ADD COLUMN` with a non-null default).

This test must be kept as a **regression fixture** and re-run whenever a
migration is added.

### 8A.3 Rules migration 6 must follow

1. **Purely additive.** Never edit the `currentVersion < 1` block. It does not
   re-run for restored old backups, so anything added there is invisible to
   them. This is the single easiest way to break restore.
2. **New settings defaults go in migration 6, not migration 1.** Verified:
   settings went 8 → 11 keys only because the inserts were in the v6 block.
   (`getAppSettings` does use `||` fallbacks, so a missing key degrades safely
   rather than crashing — but insert them anyway so Settings reflects reality.)
3. **Guard every `ALTER TABLE`** with a `PRAGMA table_info` column check, as
   migrations 2 and 5 already do. Verified failure mode: an unguarded
   `ADD COLUMN` throws `duplicate column name` on retry.
4. **Wrap each version block in a transaction.** This is the important one, and
   it is a fix to *existing* fragility, not just new code — see §8A.4.
5. **Preserve custom categories.** The backup has a user-created "FALTU"
   category referenced by a transaction. Migrations must never delete
   non-default categories, and the category seed loop must stay
   `INSERT OR IGNORE`.
6. **Tolerate dangling file URIs.** `receipt_uri` and the new
   `documents.file_uri` point at app-local files that are *not* in the `.db`
   backup. Restoring onto a different device leaves valid rows pointing at
   missing files. Render a "file unavailable" state; never crash, never
   auto-delete the row. Currently latent only because every `receipt_uri` in
   this backup is NULL — it will bite as soon as receipts or documents exist.
7. **Update backup and export for the three new tables**, or the first backup
   after this ships silently drops all import history.

### 8A.4 Pre-existing bug worth fixing alongside this

`runMigrations` executes DDL **outside any transaction**, and
`app/_layout.tsx` rethrows a database init failure into the ErrorBoundary on
every launch. Together these mean a migration interrupted midway (app killed
during a restore, low storage, forced close) leaves the schema half-applied,
after which every subsequent launch throws — **a permanently unbootable app,
with the user's data still in there.**

Reproduced: apply half of migration 6, retry, get `duplicate column name`,
which propagates up and bricks startup.

Verified fix: SQLite supports transactional DDL. Wrapping each version block in
`BEGIN` / `COMMIT` makes a partial migration roll back completely, so the retry
on next launch succeeds. Confirmed by test — after `ROLLBACK` the added column
and created table were both gone, and a subsequent retry applied cleanly.

Recommendation: wrap every migration block (not only 6) in a transaction, and
have `_layout.tsx` show a recoverable error screen with a "restore from backup"
route instead of throwing into the ErrorBoundary. Financial data on a phone with
no cloud copy deserves a better failure mode than a crash loop.

### 8A.5 Restoring an old backup onto a newer app

`SQLite.backupDatabaseAsync` uses the SQLite Online Backup API, which replaces
the destination wholesale — so restoring the v2 backup onto a v6 database
correctly leaves **no** orphaned `documents` / `document_line_items` /
`reconciliations` rows from before. `runMigrations` then recreates those tables
empty. Assert this explicitly in testing rather than trusting it, since stale
line items pointing at non-existent transactions would corrupt reconciliation.

Order in `handleRestore` is already correct: overwrite → reopen → migrate →
reload stores. Stores must not query between overwrite and migrate.

---

## 9. Screens

```
app/
  inbox/index.tsx                  Document Inbox — pending / parsed / failed
  inbox/[id].tsx                   Document detail: preview, raw text, retry
  inbox/review/[id].tsx            Pipeline A: pre-filled draft → save
  statements/[id]/reconcile.tsx    Pipeline B: the diff + bulk apply
  settings/smartimport.tsx         API key, cloud toggle, engine, usage

src/
  components/import/
    DocumentCard.tsx
    ParseStatusBadge.tsx
    LineItemRow.tsx
    ReconcileSummary.tsx
    PasswordPrompt.tsx
  services/
    documents.ts                   copy-in, hash, dedupe, lifecycle
    pdf.ts                         probe, unlock, extract text
    reconcile.ts                   matching (pure, tested)
    parsing/                       see §6.1
  store/
    documents.ts
    reconciliations.ts
  database/queries/
    documents.ts
    reconciliations.ts
```

Entry points: an Import affordance on the Home header; "Import Statement" on the
statement detail screen; and the share sheet from outside the app.

Reuse existing components rather than rebuilding: `TransactionForm`,
`TransactionRow`, `CategoryPicker`, `CreditCard3D`.

---

## 10. Settings additions

Under a new **Smart Import** section:

- Gemini API Key — masked input, secure-store, "Test connection" button
- Cloud AI Parsing — master off switch; off means no network calls at all
- Parse Engine — Cloud Gemini (later: on-device)
- Auto-parse on share — parse immediately vs queue for review
- Saved Statement Passwords — list, clear individually or all
- Usage This Month — documents parsed, tokens used (local counter, transparency)
- Clear Document History

---

## 11. Privacy & security

- Cloud parsing is **explicit opt-in**, off until a key is entered.
- First use shows a plain-language notice of exactly what is transmitted:
  document text or image, no card numbers retained, no app database contents.
- Full card numbers are never persisted (§6.5), including in `raw_text` —
  regex-strip 12+ digit runs before writing that column.
- Statement passwords live only in `expo-secure-store`, excluded from backup and
  export (§5.1).
- API key never logged, never in exports, never in error reports.
- Documents are app-local; no cloud storage.
- App remains fully functional offline — import is an enrichment path, not a
  dependency. This preserves Idea.md §2's offline-first principle.

---

## 12. Cost

A 3-page statement as extracted text is roughly 2–4k input tokens. A screenshot
as an image is roughly 0.5–1k. At Flash-Lite pricing, 100 documents/month is
comfortably under $0.50, and the Gemini API free tier plausibly covers dad's
actual volume of a few documents per week at zero cost.

Cost is not a design constraint. It should not be used to justify degrading
extraction quality.

---

## 13. Offline & failure behaviour

Documents are saved locally and hashed **before** any parse attempt, so nothing
is ever lost to a failed network call. Status moves
`pending → parsing → parsed | failed | needs_password`.

Failed parses are retryable from the inbox and keep their error code. No silent
retries, no infinite loops, no background retry storms. If offline, documents
queue as `pending` and the inbox shows an explicit "waiting for connection"
state.

---

## 14. Phase plan

**Phase 0 — Migration safety net.** Before any feature work: wrap existing
migration blocks in transactions, add the guarded-ALTER pattern, and stand up the
restore regression test against `backupdb/SuiDhaaga_Backup_2026-08-14.db`
(§8A.2). Small, and it protects the 14 cards for every phase that follows.

**Phase 1 — Plumbing (no AI).** Migration 6 (following §8A.3), `documents`
service with copy-in + hashing + dedupe, Document Inbox screen, in-app pickers,
backup/export updates. Verifiable end-to-end with zero API calls.

**Phase 2 — Share target.** `expo-share-intent`, manifest intent-filters, cold
start + warm resume, and the locked-app hold-then-route case (§4.1).

**Phase 3 — PDF text.** `expo-pdf-text-extract`, encryption probe, password
prompt, saved passwords, `needs_password` state.

**Phase 4 — Extraction.** `ParseEngine`, Gemini engine, both JSON schemas, key
in Settings, safety post-processing (§6.5). Ends with Pipeline A working
end-to-end: screenshot → saved transaction.

**Phase 5 — Reconciliation engine.** `reconcile.ts` as a pure module with unit
tests over hand-built fixtures, before any UI. Non-negotiable ordering — this is
the part that must be provably correct.

**Phase 6 — Reconcile UI.** Diff screen, bulk apply, `billing_statements`
auto-fill, reconciliation records.

**Phase 7 — Polish & QA.** Real statements from his actual banks, wrong
passwords, garbage images, scanned PDFs, offline, duplicate shares, multi-card
statements, addon-card roll-up.

Each phase leaves the app runnable, per Idea.md §20.

---

## 15. Acceptance criteria

- Sharing an image or PDF from Gmail opens SuiDhaaga and creates a document,
  including from cold start and while the app is locked.
- The same file shared twice creates one document, not two.
- A password-protected statement prompts once, unlocks, and optionally
  remembers the password for that card.
- A payment screenshot produces a draft with correct amount, merchant and date,
  with the card auto-matched by last-4.
- A statement PDF produces a header plus all line items, with credits and fees
  correctly flagged.
- Reconciliation correctly classifies matched / missing / extra against
  hand-verified fixture data.
- Missing transactions can be bulk-imported in one action and carry provenance
  back to their source line.
- No full card number appears anywhere in the database or exports.
- With Cloud AI Parsing off, the app makes zero network requests.
- Backup and restore round-trip the new tables without loss.
- Every AI-derived transaction is traceable to its source document.
- **`backupdb/SuiDhaaga_Backup_2026-08-14.db` (schema v2) restores with all 14
  cards, 6 addon parent links, 10 transactions and the custom "FALTU" category
  intact.** Non-negotiable, and re-verified on every migration change.
- A migration interrupted midway rolls back and succeeds on retry, rather than
  leaving the app unable to launch.
- Restoring a pre-Smart-Import backup leaves no orphaned document or
  reconciliation rows.
- A restored transaction or document whose underlying file is missing renders a
  "file unavailable" state instead of crashing.

---

## 16. Out of scope for v1

Gmail / IMAP auto-sync. On-device LLM parsing. OCR of scanned (non-text) PDF
statements. Bank API integration. Automatic recurring-charge detection.
Multi-currency forex reconciliation beyond flagging amount mismatches.
Statement dispute tracking. Auto-categorisation learning from history.

---

## 17. Known risks

1. **Share-intent × auth gate.** Highest-probability bug source. A file arriving
   while the app is locked must be held, not dropped (§4.1).
2. **`expo-pdf-text-extract` is single-maintainer** (~6.4k downloads/month).
   Fallbacks documented in §5.2.
3. **Extraction quality on real Indian bank layouts is unproven.** Phase 7 must
   test his actual banks. Multi-column and wrapped-description layouts are the
   usual failure mode.
4. **Sign/direction errors on credits** are the most likely cause of silently
   wrong totals. Explicitly tested.
5. **Model drift.** Extraction quality can change under us; `parse_model` is
   recorded per document so regressions are diagnosable.
6. **Greedy matching is not optimal.** Accepted for explainability. If it proves
   inadequate on real data, revisit with Hungarian assignment.
7. **Restore regressions are the highest-cost failure in the project.** The 14
   cards are hand-entered and irreplaceable. Any migration change ships only
   after the §8A.2 fixture test passes. Non-transactional migrations plus an
   ErrorBoundary rethrow currently make a bricked app possible (§8A.4).

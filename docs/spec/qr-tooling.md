# EvlveX — QR Tooling (CLI Code) Specification

Part of the [EvlveX specification](../SPEC.md). **Audience:** developers, and operations staff who run the commands.

Location: `tools/qr-certificates/` (Node.js). It creates serials and tag artwork, and writes certificate data to Shopify. The data it writes is defined in [qr-certificates.md §5](qr-certificates.md).

---

## 1. Setup (one time)
1. Install Node.js 20.12+ and run `npm install` in `tools/qr-certificates/`.
2. Create an app for the store in the Shopify Dev Dashboard (or Admin → Settings → Apps → Develop apps, if offered). Install it on the store with these Admin API scopes: `read_metaobjects`, `write_metaobjects`, `read_metaobject_definitions`, `write_metaobject_definitions`, `read_orders`, `write_orders` (for `autopack`: order tags and the `evlvex.pack_serials` order metafield), `read_products`, `write_products` (for the `evlvex.story` product metafield definition).
3. Copy `.env.example` to `.env` and fill it in (table below). With a Dev Dashboard app, enter its **client ID and secret**; the tool fetches a short-lived access token itself on every run, so nobody handles tokens. EvlveX uses the *EvlveX setup* app for this; add the scopes above to it (Versions → new version → Release → approve in the store).
4. Run `npm run setup` once. It creates the `evlvex_certificate` and `evlvex_story` metaobject definitions, the `evlvex.story` product metafield definition and the `evlvex.pack_serials` order metafield definition. If they already exist, it checks them and adds any missing fields.

| Variable | Example | Meaning |
|---|---|---|
| `SHOPIFY_STORE` | `w3wigc-de.myshopify.com` | store's myshopify domain (API only) |
| `SHOPIFY_CLIENT_ID` / `SHOPIFY_CLIENT_SECRET` | `0a0a…` / `shpss_…` | the app's credentials; a token is fetched with the client-credentials grant. **Keep secret; never commit** |
| `SHOPIFY_ADMIN_TOKEN` | `shpat_…` | alternative: a fixed Admin API access token. Leave empty when using the client ID and secret |
| `SHOPIFY_API_VERSION` | `2026-10` | Admin API version |
| `PUBLIC_DOMAIN` | `evlvex.in` | domain encoded in every QR ([deployment.md §1](deployment.md)) |
| `METAOBJECT_TYPE` | `evlvex_certificate` | must match [qr-certificates.md §5.1](qr-certificates.md) |
| `URL_PREFIX` | `authentic` | must match the metaobject's Online Store URL handle |
| `SMTP_USER` / `SMTP_PASS` | `support@evlvex.in` / app password | Zoho mailbox that sends the `autopack` packing email. Use a **Zoho app password** (accounts.zoho.in → Security → App Passwords), never the mailbox password. Zoho's free plan does not allow SMTP. Optional: without them, no email is sent |
| `MAIL_TO` | `support@evlvex.in` | who receives the packing email (default: `SMTP_USER`) |
| `SMTP_HOST` / `SMTP_PORT` | `smtppro.zoho.in` / `465` | default: Zoho organisation account, India data centre. Change only if the mail moves (e.g. `smtppro.zoho.com`, or Gmail `smtp.gmail.com`); on GitHub set them as repository **variables** |

## 2. Commands
| Command | What it does |
|---|---|
| `npm run setup` | Creates (or checks and completes) the certificate and story definitions, the product story metafield and the order *Pack serials* metafield |
| `npm run autopack [-- --dry-run] [--days 30] [--no-mail]` | **Automatic:** reserves a tag for each new order, puts the name on it when the order is fulfilled, releases it when the order is cancelled, and emails which serial to pack (see §5). Runs every 30 min on GitHub; `--dry-run` changes nothing |
| `npm test` | Self-test: serial format, and that QR codes with the centre logo decode correctly |
| `npm run generate -- --count 200 --batch NOV26` | Creates 200 new serials in Shopify and writes SVGs, a print PDF and a CSV to `out/NOV26/` |
| `npm run generate -- --from stock/stock-2026-11.csv --batch NOV26` | **From a stock list:** one certificate per pair, created with its **product, size and pair number** (numbers continue per model). `tags.pdf` starts each model · colour · size on a new sheet with a heading ("The Silent Grind · Black · UK 10 — 14 tags · pair no. 1–14"); `manifest.csv` adds product, colour, size and pair number. List columns: `product` (exact Shopify title), `size` (UK), `count`, optional `color`, `artisan`, `finished`, `note`; CSV or text pasted from a spreadsheet. Add `--offline` for a proof |
| `npm run merge -- --batches NOV26,NOV26-2 --out NOV26-PRINT` | Combines batches into one print set (one sheet per model and size, pair-number order). Use it when a run was interrupted and finished as a second batch; creates nothing in Shopify |
| `npm run generate -- --count 6 --batch TEST --offline` | Same, but **does not touch Shopify**. For checking print quality |
| `npm run generate -- --count 3 --batch TEST --base-url https://w3wigc-de.myshopify.com` | Test tags that point at the myshopify domain. **Never print these for real pairs** |
| `npm run generate -- --reprint EVX-7F3K9QMD` | Re-creates the tag artwork for an existing serial (with its model and size from Shopify; colour is only in the batch manifest) |
| `npm run run-size -- --batch NOV26-PRINT --total 120` | Sets each model's run size (`--total 120`: fixed, the Nov 2026 run; without it: the pairs counted per model, numbered 1…N) and writes it as `run_size` on every certificate in Shopify and as a `run_size` column in `manifest.csv`. Kept in the data only: since 29 Nov 2026 neither tags nor the page show it. Run `npm run setup` once first (it adds the field). `--dry-run` only prints the counts. No rerender needed |
| `npm run generate -- --rerender NOV26-PRINT` | Redraws `tags.pdf`, `pdf/` and `svg/` of an existing batch from its `manifest.csv` (same serials and URLs). Use it after a tag layout change. Creates nothing in Shopify and leaves the manifest unchanged |
| `npm run assign -- --serial EVX-… --order 1001 [--size 42] [--message "…"] [--name "…"] [--line 2] [--artisan "…"] [--finished YYYY-MM-DD] [--note "…"] [--pair-number 42] [--force]` | Links a serial to an order and records the pair's chapter (see §3) |
| `npm run assign -- --serial EVX-… --clear` | Un-assigns a pair (returns / exchanges); keeps the pair's chapter fields |
| `npm run lookup -- --serial EVX-…` | Shows a certificate's current data |

## 3. `assign` behaviour
- Reads the buyer's full name (the shipping name, else the billing name), the product and the order date from the order.
- Refuses a serial that `autopack` reserved for a **different** order, unless `--force` is given. For the order it is reserved for, it simply fills in the name.
- `--name` overrides the customer name (e.g. a gift recipient).
- `--line` picks the product when an order has several.
- `--artisan`, `--finished`, `--note` fill `artisan`, `finished_on`, `pair_note`. `--note` longer than 200 characters is rejected.
- **Pair number:** if the certificate has none, set it to the highest `pair_number` among certificates of the same **model**, plus 1. A model is every product that shares the same `evlvex.story`; a product without a story is numbered on its own. `--pair-number` overrides this. An existing number is never changed automatically, even with `--force`.
- Refuses to overwrite an assigned certificate unless `--force` is given.
- `--clear` empties `buyer_name`, `size`, `purchase_date`, `personal_message` and `order_number`, and keeps `product`, `pair_number`, `artisan`, `finished_on`, `pair_note`.
- Prints the live certificate URL when done.

## 4. Output files (`out/<batch>/`)
- `pdf/EVX-XXXXXXXX.pdf`: one tag per serial, page exactly the tag size, no cut marks (for label printers)
- `svg/EVX-XXXXXXXX.svg`: one tag per serial (vector)
- `tags.pdf`: landscape tags, **5.0 cm wide × 3.7 cm tall** (50 × 37 mm, ≈ 1.97 × 1.46 in), with cut marks. Stock-list batches: **one A3 page per model · colour · size** (up to 50 tags a page; the Nov 2026 set is 10 pages). Blank batches: A4 sheets of 21. Top left: a 27 mm QR with the brand monogram (`assets/evlvex-monogram.svg`) in the centre. Beside it: the **model name**, **colour** and **size** for stock-list batches (no edition number since 29 Nov 2026). Along the bottom, just under the QR (4-module quiet zone): the serial and the EVLVEX · CERTIFIED wordmark
- `manifest.csv`: `serial, handle, url, batch, created_at`; stock-list batches add `product, color, size, pair_number`, and `run_size` after `npm run run-size`

## 5. `autopack`: automatic tag assignment
The owner asked for this on 27 Nov 2026: the system picks the tag, and staff pack the serial they are emailed. It works because every tag from a stock list already has its **product and size**, and each product comes in one colour.

| Event | What `autopack` does | Certificate page |
|---|---|---|
| **New order** (not yet tagged `evx-reserved`) | For each shoe line and each unit, it picks a **free** tag (no `buyer_name`, no `order_number`) of the same product and UK size, lowest pair number first, and writes `order_number`. On the order it adds the tags `evx-reserved` plus each serial (e.g. `EVX-7F3K9QMD`) and fills the **Pack serials** metafield (`evlvex.pack_serials`). | still *Unassigned* ("waiting for its owner"); no name is public yet |
| **No free tag** of that size | The line goes into *Pack serials* as "NO TAG … assign by hand", the order gets `evx-no-tag`, and the email subject starts with ⚠ | — |
| **Order fulfilled** (Shopify status *Fulfilled*) | Fills `buyer_name` (shipping name, else billing name) and `purchase_date` on its reserved tags. Adds `evx-named` | *Assigned*: "Thank you, {name}" |
| **Order cancelled** before it was fulfilled | Clears `order_number` (size, product and pair number stay), removes `evx-reserved` and the serial tags, adds `evx-released`. The tag is free again | *Unassigned* |
| Cancelled **after** the name was added | Changes nothing, reports it once (`evx-check-return`). Handle the return as in [operations.md §4](operations.md) | *Assigned* until cleared |
| Fulfilled order with **no name** | Reports it once (`evx-no-name`); use `assign --name` | *Unassigned* |

- **Email:** one per run, and only when there is something to pack or check. The subject reads like "Pack #1001 → EVX-7F3K9QMD". The body lists each order with the serial, model, size and pair number. Naming alone sends nothing.
- **Safe to repeat:** an order with `evx-reserved` is never reserved again. A tag that has an `order_number` is never picked again. Tags already reserved for an order are reused if a run stopped halfway. The GitHub job runs one at a time (`concurrency: autopack`).
- **Products without tags** (e.g. an accessory) are ignored. A product whose tags are all sold counts as "no free tag".
- **Order window:** orders from the last 30 days (`--days`). Shopify shows at most 60 days without `read_all_orders`.
- **Schedule:** `.github/workflows/autopack.yml` runs at :07 and :37 past every hour, plus a **Run workflow** button (GitHub → Actions → *Autopack QR tags*) with a dry-run option. Expect the email 30–45 min after an order. If a run fails, GitHub emails the account that added the workflow (default notification settings).
- **Cost:** the repo is private. GitHub Free includes 2,000 Actions minutes a month, and each run counts as at least 1 minute. Every 30 min comes to about 1,490 min/month, so it costs nothing. **Don't schedule it more often:** every 15 min (about 2,980 min) would use up the free minutes, and with the default $0 budget GitHub would then stop the job until the next month.
- **GitHub secrets** (repo → Settings → Secrets and variables → Actions): `SHOPIFY_STORE`, `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET`, `SMTP_USER`, `SMTP_PASS`, `MAIL_TO`.

## 6. Code changes

### v1.15: automatic tag assignment
- `src/pack.js` (new): picks, reserves, names and releases tags; pure logic, tested in `test/pack.test.js`.
- `src/orders.js` (new): order queries, order tags, the `evlvex.pack_serials` metafield, and the buyer name (shipping name, else billing name; the customer record is not read because it needs `read_customers`). Used by `assign` and `autopack`.
- `src/autopack.js` (new), `src/mail.js` (new, uses `nodemailer`), `.github/workflows/autopack.yml` (new).
- `src/shopify.js`: `listCertificates()` and `updateCertificate()`. `src/setup.js` / `src/definitions.js`: the order metafield definition. `src/assign.js`: refuses a serial reserved for another order. `src/lookup.js`: shows *Reserved for order …*.

### v1.1: changes from v1.0
- `src/definitions.js` (new): field lists for both metaobjects and the check that finds missing fields.
- `src/setup.js`: adds the four new certificate fields to an existing definition, creates the `evlvex_story` definition (meta title = title, meta description = excerpt) and the `evlvex.story` product metafield definition.
- `src/chapter.js` (new): validation of `--artisan`, `--finished`, `--note`, `--pair-number`; next pair number per model; fields emptied by `--clear`.
- `src/assign.js`: new flags, automatic pair numbers, `--clear` keeps the product and the pair's chapter. `src/lookup.js` shows the chapter fields.
- Tests: `test/chapter.test.js`, `test/definitions.test.js`.
- `.env.example` / `README.md`: the extra `write_products` scope and the new flags.

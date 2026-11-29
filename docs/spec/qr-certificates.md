# EvlveX — QR Certificate & Story Data Specification

Part of the [EvlveX specification](../SPEC.md). **Audience:** developers (theme and tooling), brand.

Covers what the certificate does, the data it uses and the privacy rules. The CLI is in [qr-tooling.md](qr-tooling.md); day-to-day procedures are in [operations.md](operations.md).

---

## 1. Feature overview

### 1.1 User stories
1. **Owner:** *As the buyer, when I scan the tag in my shoe, I see a page thanking me by name, telling me the story of my pair and confirming it is genuine.*
2. **Gift recipient:** *When I scan a pair given to me, I see my name and the giver's message.*
3. **Resale buyer / curious person:** *When I scan or enter a serial, I can confirm the pair is a genuine EvlveX and read its story.*
4. **Packing staff:** *When an order comes in, I am emailed which serial to pack, so I take that box. The tag is linked to the order without my doing anything ([qr-tooling.md §5](qr-tooling.md)). By hand, it takes under 60 seconds.*
5. **Production:** *I can generate and print a batch of unique tags before the shoes are finished.*
6. **Copywriter / brand:** *I can publish a new model story and link it to its products without a developer.*

### 1.2 How it works
```
Production               Factory            Order placed            Packing               Shipped                Customer
──────────               ───────            ────────────            ───────               ───────                ────────
generate from  ──►  tag sewn/stuck  ──►  autopack reserves  ──►  staff pack the  ──►  order fulfilled:  ──►  scan QR
stock list          in each pair         a free tag of that      emailed serial        autopack adds the          │
(product, size,     (box sticker =       model + size and                              buyer's name               ▼
 pair no.; PDF)      same serial)        emails the serial                                                    /pages/authentic/<serial>
                                                                                                             "Thank you, Priya Sharma"
```

### 1.3 Formats
| Item | Format | Example |
|---|---|---|
| Serial (printed) | `EVX-` + 8 characters, Crockford Base32 (digits + letters, excluding I L O U) | `EVX-7F3K9QMD` |
| Handle (URL) | serial in lowercase | `evx-7f3k9qmd` |
| QR URL | `https://<PUBLIC_DOMAIN>/pages/authentic/<handle>` | `https://evlvex.com/pages/authentic/evx-7f3k9qmd` |
| Pair number (displayed) | `No. ` + 4 digits, sequential per model | `No. 0042` |

- About 1.1 trillion possible serials, so guessing a valid URL is not practical.
- QR codes always encode the **final public domain**, never `*.myshopify.com`, so printed tags keep working forever.

## 2. Page states
Template: `templates/metaobject/evlvex_certificate.json`.

| State | When | Page shows |
|---|---|---|
| **Assigned** | `buyer_name` is filled | "Certificate of Authenticity" · EvlveX wordmark + **"The Comeback Series"** · **"Thank you, {buyer_name}."** and **"Welcome to the EvlveX family."** in a script face · product photo with the seal stamped on its corner · chapter line (if the product has a story) · **model name** as a heading · "The Story of Your Pair" (§3, only if filled) · details: serial, **Edition {pair_number}/{run_size}**, size, acquired, status · *Keep shopping* (home page) |
| **Unassigned** | entry exists, no buyer yet (also while it is *reserved* for an order: `order_number` set, name added when the order is fulfilled) | "Certificate of Authenticity" · EvlveX wordmark + "The Comeback Series" (the h1) · *Not purchased yet* badge · "This pair is authentic. Its story is waiting for its owner." · photo + stamp · model name · details: serial, Edition, size, status · *Keep shopping* |
| **Unknown serial** | no entry with that handle | Shopify 404 page (with the "Verify your serial" link) |

**Design (frame C2, owner, 29 Nov 2026):** sand page (`scheme-2`), white certificate card with a soft shadow and a fine sand border inside its edge, details on a sand panel, one black pill button. The thank-you lines use **Great Vibes** (OFL), self-hosted as `assets/great-vibes-latin.woff2`. The model's personal message (`personal_message`) and the old signature are **not shown** (owner: keep it short). **Edition** always shows when `pair_number` and `run_size` are set, whatever *Show the pair number* says. The chapter line ("Chapter 01" above the model name, the story's *Setting* line below it) needs the product's *Story* metafield (§5.3).

## 3. Thank-you copy
> *Thank you, {Full Name}.*
> *Welcome to the EvlveX family.*

The two lines are theme translations (`evlvex.certificate.thank_you`, `evlvex.certificate.welcome` in `locales/en.default.json`).

**"The Story of Your Pair" block** (renders only the lines whose fields are filled; the whole block is hidden when none are). The pair-number line also needs Theme editor → EvlveX certificate → *Show the pair number*, which is **off** (owner, 25 Nov 2026):
> *Pair No. {pair_number} of {model}.* (with a run size: *Pair No. {pair_number}/{run_size} of {model}.*, e.g. "Pair No. 0001/120 of The Silent Grind.")
> *"{pair_note}"*

## 4. Privacy & security rules
- The **full name** is shown publicly to anyone who scans the tag. The privacy policy must say so ([open items](../SPEC.md#open-items)).
- **No artisan names:** the shoes are factory-made (owner, 20 Nov 2026), so `artisan` and `finished_on` stay empty. The theme still supports them ("Finished by …" shows only when filled), but the brand rules forbid artisan claims ([brand-and-content.md §7](brand-and-content.md)).
- `order_number` and `batch` are **never** rendered in the HTML.
- Certificate pages carry `<meta name="robots" content="noindex,nofollow">`, so they never appear in Google. (Story pages, by contrast, **are** indexable.)
- Serials are random. There is no index page listing certificates. **However** (found 18 Nov 2026), Shopify's public sitemap (`/sitemap_metaobject_pages_1.xml`) lists every certificate URL, and Shopify offers no way to hide metaobject entries from it (`seo.hidden` works only for products, pages, collections and articles). So anyone can list every certificate, and with it every owner's name. No certificate had an owner on 18 Nov 2026. This must be decided before the first pair is assigned ([open items](../SPEC.md#open-items), item 13).
- To remove a name (e.g. on request), clear `buyer_name`. The page falls back to the *Unassigned* state.

## 5. Data models

### 5.1 Certificate metaobject
Created by `npm run setup` ([qr-tooling.md §1](qr-tooling.md)), or manually in Admin → Settings → Custom data → Metaobjects → *Add definition*. Either way, the result must be:

- Name: **EvlveX Certificate**
- Type (API handle): **`evlvex_certificate`**
- Capabilities:
  - **Online Store**: ON, with URL handle **`authentic`** and template `evlvex_certificate`
  - **Publishable**: ON
- Display name field: `serial`

| Field name | Key | Type | Shown on page? |
|---|---|---|---|
| Serial | `serial` | Single line text | Yes |
| Buyer name | `buyer_name` | Single line text | **Yes, full name** |
| Product | `product` | Product reference | Yes (image, title and the model's story, via §5.2) |
| Size | `size` | Single line text | Yes |
| Purchase date | `purchase_date` | Date | Yes |
| Personal message | `personal_message` | Multi-line text | No (kept in the data; not shown since 29 Nov 2026) |
| Pair number | `pair_number` | Integer | Only if *Show the pair number* is on (off since 25 Nov 2026), as `No. 0042` |
| Run size | `run_size` | Integer | Pairs of this model in its numbered run (set by `npm run run-size`; 120 for each model of the Nov 2026 run, set with `run-size --total 120`). Printed on the tag as `1/120`; on the page as the **Edition** row (`1/120`, always) and in the pair chapter as `No. 0001/120` (only when *Show the pair number* is on) |
| Artisan | `artisan` | Single line text | Yes, if present ("Finished by …") |
| Finished on | `finished_on` | Date | Yes, if present |
| Pair note | `pair_note` | Multi-line text (≤ 200 chars) | Yes, if present |
| Order number | `order_number` | Single line text | **Never** |
| Batch | `batch` | Single line text | Never |

Entries are created as **Active**, so a tag scanned before the pair is sold still shows a valid "genuine" page.

`pair_number`, `run_size`, `artisan`, `finished_on` and `pair_note` belong to the **pair**, not the owner: un-assigning a pair keeps them.

**Tag states** (from `autopack`, [qr-tooling.md §5](qr-tooling.md)): *free* = no `buyer_name` and no `order_number`; *reserved* = `order_number` only; *assigned* = `buyer_name` set.

**Order metafield `evlvex.pack_serials`** (multi-line text, *Pack serials*): created by `npm run setup` and written by `autopack`. It holds one line per tag to pack, e.g. `EVX-7F3K9QMD · The Silent Grind · UK 8 · No. 0012`. Staff can see it in Admin; customers never do.

### 5.2 Story metaobject
Each model story ([brand-and-content.md §6](brand-and-content.md)) is stored once and shared by the story page, the product page and every certificate of that model.

- Name: **EvlveX Story**
- Type (API handle): **`evlvex_story`**
- Capabilities:
  - **Online Store**: ON, with URL handle **`stories`** and template `evlvex_story`
  - **Publishable**: ON
- Display name field: `title`

| Field name | Key | Type | Example |
|---|---|---|---|
| Title | `title` | Single line text | *The Silent Grind* |
| Chapter | `chapter` | Integer | `1` (shown as "Chapter 01") |
| Model | `model_name` | Single line text | The Silent Grind |
| Setting | `setting` | Single line text | *The chapters lived in the dark.* |
| Excerpt | `excerpt` | Multi-line text (≤ 280 chars) | shown on product, cards and certificate |
| Story | `body` | Rich text | the full 90–150-word story |
| Signature detail | `signature_detail` | Multi-line text | how the story shows in the shoe |
| Hero plate | `hero_image` | File (image) | `story-court-01-01.jpg` |
| Plates | `gallery` | List of files (images) | 2–4 further story plates |
| Products | `products` | List of product references | The Silent Grind |

### 5.3 Product metafield
- **`evlvex.story`**, type metaobject reference → `evlvex_story`, set on every product.
- The product page, cart and certificate read the story through `product.metafields.evlvex.story`.
- **`evlvex.story_slides`**, type list of metaobject references → `evlvex_story_slide`, optional. It holds each product's own slides for the product page's story carousel (§5.4). The list order is the slide order.

### 5.4 Story slide metaobject (product story carousel)
One entry per slide. Unlike the model story, slides belong to a single product. `sections/evlvex-story-carousel.liquid` shows them on the product page. **`npm run setup` does not create this definition.** Set it up by hand as described below.

- Name: **EvlveX Story Slide**
- Type (API handle): **`evlvex_story_slide`**
- Access: **Storefronts** ON (the theme cannot read the entries without it)
- Capabilities: none. Slides have no Online Store page, and *Active/Draft status* can stay off.
- Display name field: `heading`

| Field name | Key | Type | Required | Notes |
|---|---|---|---|---|
| Image | `image` | File (images only) | yes | desktop image; landscape or 4:5, to match the section setting |
| Mobile image | `mobile_image` | File (images only) | no | used on screens under 750 px wide |
| Eyebrow | `eyebrow` | Single line text | no | small uppercase label, e.g. *The Sole* |
| Heading | `heading` | Single line text | no | e.g. *A Caramel Baseline* |
| Story | `story` | Multi-line text | no | two or three sentences; line breaks are kept |
| Alt text | `alt_text` | Single line text | no | describes the photograph. If empty, the file's own alt text is used, then the heading. |
| Button label | `button_label` | Single line text | no | the link appears only when both label and URL are set |
| Button URL | `button_url` | URL | no | |

**Shopify Admin steps**
1. Go to **Settings → Custom data → Metaobject definitions → Add definition**. Name it *EvlveX Story Slide* and check that the type is `evlvex_story_slide` (change it if Admin suggested a different handle). Add the eight fields above with exactly these keys. For both file fields, choose **Images** under *Accept*. Set **Display name** to *Heading*, turn **Storefronts** on under *Access*, and save.
2. Go to **Settings → Custom data → Products → Add definition**. Name it *Story slides* and set **Namespace and key** to `evlvex.story_slides`. For the type, choose **Metaobject → EvlveX Story Slide**, then **List of entries**. Turn on **Storefronts** access and save.
3. Add slides to each product as described in [operations.md §7](operations.md).

The carousel skips any slide that has neither an image nor a heading, and shows at most 12 slides.

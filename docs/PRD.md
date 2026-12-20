# PawCard (爪迹藏卡) — Product Requirements Document (PRD)

> **Competition**: Kaggle × PetFinder.my — AI Fur Good (`$50,000 USD` prize pool; deadline `2027-02-28 23:59 UTC` / `2027-03-01 07:59 BJT`)  
> **Selected Architecture**: Plan A+ — **PawCard Live Collectible Cards + Mini Cozy Living Room**  
> **Target Tracks**: Main Track (`$20k / $10k / $5k`) · Premium Feature (`$5k`) · Budget Deployment (`$5k`)  
> **Public Contact**: `hi@breakneo.cv`  
> **Repository**: `breakneo/earn-petfinder-pawcard` (private during build; OSI MIT/Apache-2.0 + CC BY 4.0 release upon competition submission)

---

## 1. Executive Summary & Problem Statement

Traditional animal-shelter donation pages suffer from two chronic bottlenecks:

1. **Cold-start donation friction**: Asking casual pet lovers to click a generic "Donate $10" button converts poorly (`~0.8%–1.5%`) and rarely triggers organic sharing.
2. **Long-tail visibility bias**: Older, dark-coated, larger, or special-needs pets linger in shelters longest because they receive fewer clicks and weaker photo engagement—even though small, targeted micro-grants (vaccines, spay/neuter, 14-day food packs) directly unblock adoption.

**PawCard (爪迹藏卡)** turns every pet owner's camera roll into a warm, shareable, zero-backend fundraising engine:
- Upload any pet photo (or try one of 4 built-in original companion presets) → **100% locally in the browser** create a living animated collectible card (breathing, blinking, ear twitch, wagging tail, photo-taking tips, PNG keepsake export).
- Immediately meet a **Lookalike Shelter Buddy**—an overlooked, high-urgency shelter companion with a matching coat palette and personality profile—paired with itemized digital care goals (vaccines, spay/neuter, nourishment).
- Step into the **Mini Cozy Living Room**, where your pet avatar hangs out with its lookalike shelter buddy and quirky roommates in an emergent 2D micro-world (greeting, chasing a feather wand, napping by a rainy window, snacking) where visitors can feed, pet, drop toys, and snap a shareable living-room keepsake.
- Unlock **$2 / $3 / $5 digital keepsake add-ons** (seasonal animated card frames, multi-pet keepsake wallpaper packs, 30-day Guardian Stamp sets) in a transparent sandbox split where net proceeds route directly to the matched high-urgency shelter pet.

---

## 2. Non-Negotiable Compliance & Safety Boundaries

| Boundary | Policy & Enforcement |
| :--- | :--- |
| **Rule 4b (Zero Dataset Leakage)** | Official Kaggle starter datasets (`petfinder-adoption-prediction` and `petfinder-pawpularity-score`) are used **strictly inside Kaggle Notebook training and offline evaluation**. The public Web Demo contains **zero competition photos and zero raw CSV rows**. All demo shelter profiles are original procedural/synthetic companions explicitly labeled `Illustrative demo profile · No competition dataset rows`. |
| **Zero Scraping / Automation** | PawCard **never** scrapes, crawls, or issues automated requests to `PetFinder.my` web pages, mobile apps, or private APIs. |
| **100% Digital-Only Fundraising** | Every paid add-on is a pure digital collectible/frame/stamp/wallpaper. Zero physical merchandise, zero warehousing, zero shipping overhead. |
| **Zero "AI" or ML Jargon in To-C UI** | Consumer-facing screens must feel like a warm stationery/pet-journal product. Words like `AI`, `ONNX`, `LightGBM`, `model`, `machine learning`, or `inference` are strictly excluded from the consumer UI (replaced by natural language such as *Personality Radar*, *Photo Tips*, *Lookalike Match*). |
| **Zero Paid API Dependencies** | No server-side LLM/vision APIs, no DashScope/Bailian, no API keys required to run or host. Everything executes in static browser JS/Canvas/SVG with compact exported JSON weights (`< 100 KB`); optional webfont stylesheets fall back gracefully to local system fonts offline. |
| **Privacy-First Local Processing** | Uploaded pet photos are read via browser `FileReader` / `<canvas>` only and **never leave the user's device**. Zero server image uploads, zero PII storage. |

---

## 3. Target Users & Core Fundraising Loop

### Target Personas
1. **Everyday Pet Parents & Animal Lovers (Primary Donors)**: Love making cute keepsakes of their cats/dogs and sharing them on Instagram/WhatsApp/X, but rarely visit shelter donation forms unprompted.
2. **Casual Visitors Without a Pet (Zero-Upload Explorers)**: Can pick one of 4 original illustrated presets in 1 click and still experience the full card, lookalike match, and cozy living room.
3. **Shelter Coordinators & Competition Judges**: Need verifiable fairness impact (prioritizing hard-to-adopt pets), anti-fraud discipline, and near-zero operating cost per 1,000 MAU.

### End-to-End Core Loop

```mermaid
flowchart LR
    A["1. Upload Photo or Pick Preset (Local Canvas)"] --> B["2. PawCard Studio (Live Avatar + 3 Personality Sliders + Photo Tips)"]
    B --> C["3. Lookalike Match (Color & Trait Cosine + Urgency Calibration)"]
    C --> D["4. Mini Cozy Living Room (Emergent Buddy Theater + Feed/Pet/Toy)"]
    D --> E["5. $2 / $3 / $5 Digital Add-on (Sandbox Checkout + Directed Shelter Split)"]
    E --> F["6. Instant Frame/Room Unlock + PNG Keepsake Share"]
    F --> A
```

### Detailed Feature Specifications

#### A. PawCard Studio (Living Collectible Card)
- **Local Photo Pipeline**: Drag-and-drop or file picker (`PNG/JPG/WebP`). Browser Canvas extracts dominant coat palette (3-stop warm/cool swatches), average luminance, RMS contrast, center-of-mass framing offset, edge sharpness proxy, and a **64-bit local dHash/pHash perceptual hash**.
- **Zero-Upload Presets**: 4 original procedural companion templates (*Mochi the Ginger Loaf*, *Soot the Midnight Loaf*, *Biscuit the Sunny Pup*, *Pebble the Silver Tabby*) so judges can test in <2 seconds.
- **3 Personality Sliders**: `Goofy`, `Shy`, `Cuddly` (0–100). Sliders smoothly tune SVG/Canvas live avatar expression (ear angle, eye sparkle/blink cadence, tail wag frequency, cheek blush, badge copy) and update the living-room behavior probabilities.
- **Natural-Language Photo Tips**: 2–3 plain-English tips derived from brightness, contrast, framing balance, and focus heuristics (e.g., *"Step closer to a window so eyes catch soft daylight"*, *"Center your buddy a touch higher so ears stay framed"*).
- **One-Click PNG Keepsake Export**: Renders the full styled collectible card (including unlocked frames and guardian stamps) to a crisp downloadable PNG directly on `<canvas>`.

#### B. Lookalike Shelter Match Radar
- Combines **coat-color & visual-feature cosine similarity** with a **calibrated adoption-urgency score** (exportable from the Kaggle Notebook's `GroupKFold` pipeline; Phase 1 ships clearly labeled synthetic placeholder weights until real starter data training runs in Phase 1.5).
- Matches against 8 distinct, original illustrative shelter companion cards spanning senior, dark-coated, timid, and three-legged profiles—highlighting long-tail pets that otherwise get buried.
- Displays transparent itemized digital care bars (e.g., `Core Vaccines $12`, `Spay / Neuter Voucher $28`, `14-Day Nourishing Meals $15`).

#### C. Mini Cozy Living Room (Emergent Micro-World)
- Interactive 2D HTML5 Canvas room (warm sunlit floorboards, potted fern, rain-window lamp toggle, cozy rug, snack bowl) housing:
  - The user's newly crafted pet avatar
  - Their matched Lookalike Shelter Buddy
  - 2–3 distinct shelter roommates with contrasting temperaments
- **Finite-State Emergent Behaviors**: `wander`, `greet`, `chase_toy`, `nap`, `snack`, `window_watch`. Transitions are weighted by each pet's personality sliders and room triggers (e.g., clicking **Rainy Evening** dims the window and turns on the warm floor lamp, nudging pets to curl up together).
- **Direct Visitor Actions**:
  - **Offer Treat**: Drops treats on the rug; food-motivated pets trot over with speech bubbles.
  - **Gentle Pat**: Triggers heart sparkles and purr/wag micro-reactions.
  - **Toss Feather Toy**: Spawns a bouncing toy that playful pets chase across the room.
  - **Snap Room Postcard**: Exports a live PNG snapshot of the cozy room with all current pets and unlocked decor.

#### D. Micro-Payment & Directed Split Sandbox (`Premium Feature` Track)
- Three purely digital micro-tiers (explicitly marked `Sandbox Simulation — No Real Charge`):
  1. **`$2` Seasonal Animated Frame**: Unlocks *Golden Sunbeam* / *Rainy Sakura* live border and sparkle trail on both the PawCard and Room Postcard.
  2. **`$3` Multi-Pet Keepsake Pack**: Unlocks cozy room plush cushion decor + dual-pet portrait framing for you and your matched shelter buddy.
  3. **`$5` 30-Day Guardian Stamp Set**: Unlocks embossed Guardian Wax Seal on your PawCard, custom cozy floor lamp glow in the living room, and full supporter certificate view.
- **Transparent Directed Ledger**: Every simulated checkout breaks down the blended local Malaysian FPX/e-wallet & card payment-rail fee modeled at **`2.4% + $0.18`** (`$2 → $0.23`, `$3 → $0.25`, `$5 → $0.30`), amortized static hosting reserve (`$0.001/txn`), and **net directed care allocation** routed to the matched high-urgency pet's shelter fund.

---

## 4. Anti-Fraud & Abuse Mitigation

| Threat Vector | Zero-Backend Defense (Client + Lightweight Edge Rules) |
| :--- | :--- |
| **Duplicate / Bot Image Farming** | 64-bit **dHash perceptual hashing** computed locally on every uploaded image. Exact or near-duplicate uploads (Hamming distance `<= 6`) are flagged immediately and blocked from inflating duplicate card mint counts or referral streaks. |
| **Automated Click / Checkout Spam** | Local token-bucket rate limiter (`max 6 card generations / 10 min`, `max 5 sandbox ledger triggers / 5 min`) with transparent status surfaced in the Judge `Impact & Cost` panel. |
| **Fake Shelter Claiming / Diversion** | In production integration, shelter beneficiary IDs come strictly from PetFinder.my's verified rescuer registry (signed static manifest updated via CI), never arbitrary user-entered payout URLs. |
| **Client-Side Tampering on Real Money** | Phase 1 sandbox runs 100% locally. Production payment verification uses standard Stripe Payment Links / FPX webhook receipts—still zero GPU servers, zero image storage. |

---

## 5. Unit Economics & Budget Deployment (`$5k` Track)

### Cost Model per 1,000 Monthly Active Users (MAU)

| Component | Architecture | Monthly Cost / 1,000 MAU | Notes |
| :--- | :--- | :---: | :--- |
| Static Web Hosting + CDN | Cloudflare Pages / GitHub Pages | `$0.00` | Free tier covers unlimited static requests & global edge CDN |
| Image & Feature Processing | 100% In-Browser Canvas + `<100 KB` JSON weights | `$0.00` | Zero server CPU/GPU, zero egress of user photos |
| Optional Payment Webhook Edge Worker | Cloudflare Workers Free Tier (`100k req/day`) | `$0.00 – $0.10` | Only needed for verified donation receipt counting |
| Domain / DNS Amortized Share | Single `.org` / `.cv` domain (`~$12/yr` across scale) | `$0.05 – $0.25` | Scales down toward `$0.01/1k MAU` at 50k+ MAU |
| **Total Operating Cost / 1,000 MAU** | **Zero-Backend Static + Edge** | **`$0.05 – $0.35`** | **>99.5% of gross digital revenue preserved for pets (after payment rail fees)** |

### Expected Monthly Net Fundraising per 1,000 MAU (Monte Carlo Sensitivity, see `ml/train_eval.py`)
- **Conservative scenario** (2.2% blended conversion across `$2/$3/$5`, low share virality): `~$65 – $85` gross → `~$52 – $70` net to shelters (vs `~$28` for a plain `$10` donate button at 0.3%–0.9% conversion).
- **Base scenario** (4.8% blended conversion + 1.18x social keepsake share loop): `~$175 – $215` gross → `~$145 – $180` net to shelters.
- **Optimistic campaign scenario** (8.5% seasonal drop conversion + shelter co-promotion): `~$320 – $390` gross → `~$275 – $335` net to shelters.
- **Cost-to-Raise Ratio**: `< 0.25%` infrastructure overhead even in the conservative case.

---

## 6. Judge Alignment Matrix (5 Evaluation Lenses)

| Judge Perspective | Primary Question | How PawCard Proves It |
| :--- | :--- | :--- |
| **1. PetFinder.my / Shelter Operations** | Does this genuinely help overlooked pets without adding admin burden? | Urgency-calibrated lookalike matching surfaces senior/dark-coated/long-stay pets; zero-upload static shelter manifest means shelters need no new back-office software. |
| **2. ML & Data Science Rigor** | Is the modeling leak-free, well-calibrated, fair, and reproducible? | `GroupKFold(5)` on `RescuerID` prevents rescuer leakage; benchmarks Dummy vs Linear vs Tree models with QWK, Macro-AUC, Brier score, and subgroup fairness audit across age/coat/size/health. |
| **3. Consumer Product & UX** | Would real pet owners actually use and share this? | Zero "AI" jargon, tactile stationery aesthetic, instant 1-click preset or drag-drop photo, animated breathing/blinking card, emergent cozy living room, downloadable PNG keepsakes. |
| **4. Nonprofit Fundraising & Premium Value** | Why would someone pay `$2/$3/$5` instead of ignoring a donate button? | Instant emotional reciprocity (live frame/decor/guardian seal upgrade visible immediately on their pet's card & room) + clear itemized care ledger + Monte Carlo uplift evidence. |
| **5. Cloud & Budget Deployment** | Can a cash-strapped animal welfare org run this at scale for pennies? | 100% browser-side processing, `< 100 KB` JSON weights, `$0.05–$0.35 / 1,000 MAU` static hosting, zero GPU bills, zero user image storage risk. |

---

## 7. Demo Video Storyboard Outline (`<= 3:00` YouTube Submission)

| Timestamp | Scene | On-Screen Action | Narration Focus |
| :--- | :--- | :--- | :--- |
| `0:00 – 0:25` | **The Hook** | Split contrast: cold generic donate form vs PawCard's warm animated card springing to life from a single pet photo. | *"Shelters lose donors at the checkout form, and senior or dark-coated pets wait the longest. PawCard turns any pet photo into a living collectible card—100% inside your browser."* |
| `0:25 – 0:55` | **PawCard Studio** | Drag-drop a photo (or tap preset), slide `Goofy / Shy / Cuddly`, watch avatar blink/wag, read natural Photo Tips, export PNG card. | Emphasize local privacy (zero upload), delightful emotional utility, and zero technical jargon. |
| `0:55 – 1:25` | **Lookalike Shelter Match** | Reveal the matched high-urgency shelter buddy (e.g., senior charcoal cat) with coat similarity + vaccine/spay/meal breakdown. | Explain how calibrated urgency scoring elevates overlooked pets instead of only cute puppies. |
| `1:25 – 2:00` | **Mini Cozy Living Room** | Switch to the live 2D room: pets wander, greet, chase feather wand, toggle Rainy Lamp, tap Offer Treat & Gentle Pat, snap room postcard. | Show why users linger and come back—emotional attachment to a specific shelter buddy. |
| `2:00 – 2:35` | **Micro-Payment Sandbox & Live Upgrade** | Trigger `$2` Seasonal Frame + `$5` Guardian Stamp in Sandbox mode; watch the card & room transform immediately and update the directed care ledger. | Show `$2/$3/$5` digital-only economics and transparent directed shelter allocation. |
| `2:35 – 3:00` | **Impact, ML Rigor & Budget Close** | Open the `Impact & Cost` panel (`$0.05–$0.35 / 1k MAU`, local pHash duplicate guard) + quick flash of Kaggle `GroupKFold` fairness chart & MIT open-source badge. | *"Built for shelters on a shoestring budget, verifiable end-to-end, and ready to run for pennies per thousand pet lovers."* |

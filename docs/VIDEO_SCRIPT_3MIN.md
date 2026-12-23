# PawCard — 3-Minute English Landscape Demo Video Script & Recording Guide

> **Target Runtime**: `2:52` (strictly `<= 2:55`, under Kaggle's `3:00` hard cap)  
> **Format**: `1920×1080` landscape (`16:9`), `30 fps`, clean English voiceover (`371` spoken words at ~129 WPM) + burned-in or SRT English captions  
> **Live App URL**: `https://breakneo.github.io/earn-petfinder-pawcard/` (QR landing: `https://breakneo.github.io/earn-petfinder-pawcard/#/partner`)  
> **Kaggle Notebook**: `https://www.kaggle.com/code/breakneo/pawcard-training-eval`  
> **Contact**: `hi@breakneo.cv`

---

## 1. Rubric Alignment Map (Kaggle × PetFinder.my AI Fur Good)

| Judging Criterion | Weight | Video Coverage | Concrete On-Screen Evidence |
| :--- | :---: | :--- | :--- |
| **Impact** | `30%` | `0:00–0:22`, `1:24–2:52` | Long-stay senior (`34.03%`) & health-need (`35.92%`) adoption gap; itemized care goals; `$2/$3/$5` keepsake funnel (`88.5% / 91.7% / 89.0%` net to shelter); simulated `2.29x` base uplift; real QR scan to `#/partner` |
| **Data Science** | `30%` | `0:52–1:24` | 5-fold `GroupKFold(RescuerID)` across `14,993` listings (`5,595` rescuers, zero leakage); LightGBM (`0.7044` Urgent AUC) vs `2.7 KB` browser JSON (`0.6602`, `78.4%` lift retention); empirical wait-boost (`1.121x` senior, `1.250x` health, `1.002x` dark coat) |
| **User Experience** | `20%` | `0:22–0:52`, `1:24–2:12` | Sunlit botanical single-screen 4-tab workbench; 2-second local upload (`0` bytes uploaded); plain-language photo tips; Dual-Pet Keepsake Room; 1920×1080 Postcard PNG; `$3` Gilded Guardian Certificate PNG with embossed golden-paw wax seal |
| **Budget / Cost** | `10%` | `0:22–0:52`, `2:12–2:28` | `$0` static hosting & client-side inference; `$0` local render for Free, `$2`, and `$3`; `$0.25` avg film craft cost gated strictly behind paid `$5` checkout; `$0.05–$0.35` per `1,000 MAU` |
| **Video Clarity** | `10%` | `0:00–2:52` | Clean 16:9 screen capture, crisp captions, unhurried narration, zero jargon on consumer UI, honest sandbox & Rule 4b compliance disclosure |

---

## 2. Pre-Recording Setup Checklist (2 Minutes)

1. **Display & Browser**: Set browser window to exact `1920×1080` (`100%` zoom, bookmarks bar hidden, clean profile with zero extensions, macOS Do Not Disturb ON).
2. **Language & Fresh State**: Open `https://breakneo.github.io/earn-petfinder-pawcard/`, verify **EN** mode, click **Reset Demo** once so `Mochi` starts clean with `$0` unlocked perks.
3. **Local Test Photo**: Keep one bright, original pet photo (e.g., your own cat or dog, or a local royalty-free pet photo — **never** a Kaggle competition photo) on your Desktop for the live upload shot in Beat 2.
4. **Audio Hygiene**: Mute desktop notification sounds; record voiceover on a quiet mic (or clean narration track) and keep room voice/SFX subtle during Beat 4 so speech stays crystal clear.
5. **Real Phone for QR Scan (Optional B-Roll / Picture-in-Picture)**: Pre-export one Keepsake Postcard PNG or `$3` Guardian Certificate PNG so you can show a live phone camera scan resolving to `#/partner` in Beat 6.

---

## 3. Shot-by-Shot Script (`2:52` Total · `371` Spoken Words)

### Beat 1 (`0:00–0:22`) · Problem Hook — Long-Wait Shelter Companions (`Impact 30%`)
- **Visual**: Open on a crisp title card (`PawCard — Living Pet Keepsakes for Long-Wait Shelter Companions`) for `3s`, then cut to a clean split graphic contrasting a cold `"Donate $10"` form against Malaysia's real `14,993`-listing adoption gap: **Young `<=6m`: `21.92%` >100d** vs **Seniors `>36m`: `34.03%`** and **Health Needs: `35.92%`**.
- **On-Screen Caption Cue**: `Cold donate forms stall · Seniors (34.03%) & health-need pets (35.92%) wait longest`
- **Voiceover (48 words)**:
  > Cold shelter donation forms rarely convert casual visitors, and online galleries naturally spotlight young, brightly lit pets. Across fourteen thousand nine hundred ninety-three Malaysian shelter listings, seniors over three years old and pets with health needs are over fifty percent more likely to wait past one hundred days.

---

### Beat 2 (`0:22–0:52`) · Local-First Studio — 2-Second Keepsake Card (`UX 20%` · `Cost 10%`)
- **Visual**: Show **Tab 1: Studio** (`1920×1080`, zero scroll). Click preset `Soot`, then drag-and-drop a local pet photo onto the dropzone (`0` bytes uploaded — briefly flash the local-only badge). Watch the coat swatches update, adjust one personality slider (`Cuddly`), point to the plain-language photo tips and 64-bit dHash anti-duplicate guard, then click **Export PawCard PNG**.
- **On-Screen Caption Cue**: `100% in-browser · 0 bytes uploaded · Instant palette, photo tips & 64-bit dHash guard`
- **Voiceover (63 words)**:
  > PawCard turns pet love into warm micro-fundraising with zero backend overhead. Visitors pick a preset or drop any local photo or short clip right in the browser—zero bytes ever leave their device. Locally, PawCard extracts coat colors, runs a sixty-four-bit perceptual hash to block spam duplicates, shares plain-language photo tips calibrated from Pawpularity data, and exports a collectible keepsake card in one click.

---

### Beat 3 (`0:52–1:24`) · Fair Matching & Leakage-Safe ML (`Data Science 30%`)
- **Visual**: Click **Tab 2: Lookalikes**. Highlight the matched long-stay companion (e.g., `Charcoal` waiting `146 days` or `Nutmeg` waiting `210 days`) and itemized care goals (vaccines, wellness checks, 14-day meals). Briefly overlay a `6s` callout card of the Kaggle Notebook benchmark (`5-fold GroupKFold(RescuerID)`, `5,595` rescuers, zero overlap; LightGBM `0.7044` Urgent AUC vs `2.7 KB` browser JSON `0.6602`, `78.4%` lift retained; boosts `1.121x` senior, `1.250x` health, `1.002x` dark coat).
- **On-Screen Caption Cue**: `GroupKFold(RescuerID) · 0 leakage · 2.7 KB browser weights · 1.121x senior / 1.250x health boost`
- **Voiceover (67 words)**:
  > Next, PawCard matches your pet with an overlooked lookalike companion and itemized care goals. Inside our public Kaggle Notebook, we trained with five-fold GroupKFold on RescuerID across five thousand five hundred ninety-five rescuers—eliminating rescuer leakage. Our two-point-seven-kilobyte browser weights retain seventy-eight percent of LightGBM's urgent-class lift at zero server cost, boosting seniors and medical-need pets based on measured data while keeping dark coats empirically neutral at one-point-zero-zero-two.

---

### Beat 4 (`1:24–1:54`) · Dual-Pet Keepsake Room & Postcard Export (`UX 20%` · `Impact 30%`)
- **Visual**: Click **Tab 3: Keepsake Room**. Show the visitor's real photo framed beside their matched shelter buddy with clean 2-line Polaroid captions. Tap **Treat bowl** or **Floor lamp** to trigger the cozy dialogue + subtle audio/SFX. Click **Export Keepsake Postcard PNG** (briefly show the exported 1920×1080 postcard with enlarged QR code), and click the **Sample Film Reels** switcher for `3s`.
- **On-Screen Caption Cue**: `Dual-Pet Keepsake Room · 1-click 1920×1080 Postcard PNG with scannable QR`
- **Voiceover (54 words)**:
  > In the Keepsake Room, your real photo or clip hangs beside your matched shelter buddy. Interactive treats, gentle pats, and a warm rainy lamp spark species-matched dialogues. With one click, visitors copy a share caption or export a full-HD Keepsake Postcard featuring an enlarged QR code verified scannable even as a four-hundred-pixel mobile thumbnail.

---

### Beat 5 (`1:54–2:28`) · `$3` Gilded Guardian Certificate, `$5` Dual-Pet Film Pack & Unit Economics (`Impact 30%` · `Cost 10%`)
- **Visual**: Click **Tab 4: Support**.
  - Unlock **`$2` Seasonal Blossom Frame** (note `$1.77` / `88.5%` net, `$0` craft cost).
  - Unlock **`$3` Guardian Certificate** — open the modal, show the pure embossed golden-paw crimson wax seal, brushed brass nameplate, and dual portraits, then click **Download Certificate PNG** (note `$2.75` / `91.7%` net, `$0` craft cost).
  - Unlock **`$5` Dual-Pet Film Pack** — show the glare-free 4-second original synthetic dual-cat / dual-dog sample preview playing cleanly in the mini stage (note `$4.45` / `89.0%` net after `$0.25` avg film craft cost paid strictly post-checkout), and highlight the transparent ledger + `$0.05–$0.35 / 1,000 MAU` cost pill.
- **On-Screen Caption Cue**: `$2 (88.5%) · $3 Certificate (91.7%, $0 compute) · $5 Film Pack (89.0%) · $0.05–$0.35 / 1,000 MAU`
- **Voiceover (83 words)**:
  > Optional micro-upgrades replace guilt with keepsake joy. Two dollars adds a local blossom frame, keeping eighty-eight-point-five percent net for shelters. Three dollars unlocks our downloadable Gilded Guardian Certificate—featuring an embossed golden-paw wax seal and scannable QR at zero compute cost, sending ninety-one-point-seven percent net. Five dollars includes every certificate perk plus a custom four-second dual-pet film rendered only after checkout, retaining eighty-nine percent net. In our fifteen-hundred-trial simulation, this delivers two-point-two-nine times base uplift over cold donate buttons at pennies per thousand users.

---

### Beat 6 (`2:28–2:52`) · Real QR Scan to `#/partner`, Compliance & Next Steps (`Impact 30%` · `Video 10%`)
- **Visual**: Show scanning the QR code (or navigating directly to `https://breakneo.github.io/earn-petfinder-pawcard/#/partner`). Toggle between **Dual-cat** and **Dual-dog** 4-second original synthetic samples, then frame the **Three-Step Shelter Partner Authorization Protocol** on the right. End on a clean closing card with the Live Demo URL, Kaggle Notebook URL, `MIT + CC BY 4.0`, and `hi@breakneo.cv`.
- **On-Screen Caption Cue**: `Zero starter photos · Zero scraping · Direct shelter splits after written consent · hi@breakneo.cv`
- **Voiceover (56 words)**:
  > Scanning any postcard or certificate QR lands straight on our Partner Showcase, previewing glare-free dual-cat and dual-dog samples alongside our three-step shelter authorization protocol. PawCard strictly honors Rule 4b—zero competition photos, zero scraping, and no real charges until shelters sign written consent for direct payouts. Code ships under MIT, docs under CC BY 4.0. Thank you.

---

## 4. Narration Timing & Word-Count Check

| Beat | Window | Duration | Spoken Words | Est. Pace |
| :--- | :---: | :---: | :---: | :---: |
| 1. Problem Hook | `0:00–0:22` | `22s` | `48` | `131 wpm` |
| 2. Local Studio | `0:22–0:52` | `30s` | `63` | `126 wpm` |
| 3. Fair Matching & ML | `0:52–1:24` | `32s` | `67` | `126 wpm` |
| 4. Keepsake Room & Postcard | `1:24–1:54` | `30s` | `54` | `108 wpm` *(leaves breathing room for UI interaction)* |
| 5. `$2/$3/$5` Certificate, Film & Cost | `1:54–2:28` | `34s` | `83` | `146 wpm` *(crisp walkthrough of 3 tiers)* |
| 6. QR `#/partner` & Compliance | `2:28–2:52` | `24s` | `56` | `140 wpm` |
| **Total** | **`0:00–2:52`** | **`172s` (`2:52`)** | **`371 words`** | **`~129 wpm` (natural pace, `8s` buffer under `3:00`)** |

---

## 5. Post-Production Export Checklist

- [ ] Resolution confirmed `1920×1080` (`16:9` landscape), duration strictly `<= 2:55`.
- [ ] Zero Kaggle competition photos or raw rows visible anywhere in frames.
- [ ] Pure golden-paw wax seal clearly legible on `$3` Gilded Guardian Certificate modal & exported PNG.
- [ ] Both glare-free 4s original synthetic sample clips (dual-cat & dual-dog) visibly clean with zero overlay glare.
- [ ] English captions checked for exact numbers (`14,993`, `5,595`, `88.5% / 91.7% / 89.0%`, `$0.05–$0.35`, `hi@breakneo.cv`).
- [ ] Upload to YouTube as **Unlisted** or **Public**, test playback in an incognito window, and paste the final URL into `docs/WRITEUP_DRAFT.md` and `docs/SUBMISSION_CHECKLIST.md`.

# PawCard — Public-Safe Shelter Partner & QR Landing Route Specification

> **Compliance Status**: Strict Rule 4b & Anti-Scraping Safe  
> **Active Routes (Client-Side Hash Anchors)**: `#/partner`, `#/partner-demo`, `#/shelter-card` (also accepts `#partner`, `#partner-demo`, `#shelter-card`, and double-hash sub-anchors such as `#/partner-demo/#shelter-card`)  
> **Default QR Anchor URL**: `https://breakneo.github.io/earn-petfinder-pawcard/#/partner` (`59` bytes → ISO/IEC 18004 QR Version 4, `33×33` modules, ECC Level M)

---

## 1. Purpose & Compliance Boundary

When a visitor shares an exported 1920×1080 PawCard Keepsake Postcard on social media or messaging apps, scanning the embedded QR code resolves to a clean, zero-backend landing page (`PartnerLandingView.tsx`) instead of a dead URL or an unverified third-party scrape.

Until formal written authorization is signed with real Malaysian shelter partners (see unsent outreach draft: [`docs/shelter-partnership-authorization-draft.md`](shelter-partnership-authorization-draft.md)):
1. **Zero Kaggle Starter Dataset Photos or Rows**: Only original procedural/illustrative companion profiles (`ILLUSTRATIVE_SHELTER_BUDDIES`) and original synthetic 4-second sample media (`web/public/media/samples/pawcard-r10-cats-sample.{mp4,webm,jpg}`) are displayed.
2. **Zero Web Scraping**: PawCard never scrapes `PetFinder.my` or any external rescue portal.
3. **Zero Fabricated Partnerships**: Every card and landing badge explicitly declares `Illustrative Preview · Open for Verified Shelter Onboarding` (`原创示例演示 · 开放核验救助站入驻`).
4. **Zero Personal Data**: No personal names, phone numbers, residential addresses, or private medical documents are ever collected or rendered.

---

## 2. Route Matrix & Hash Handling (`web/src/App.tsx`)

| Hash Pattern | Behavior | Notes |
| :--- | :--- | :--- |
| `#studio`, `#lookalikes`, `#room`, `#support` | Standard 4-tab consumer workbench | Preserves all R9 zero-scroll, symmetry, and mobile header (`<=99px`) invariants |
| `#/partner`, `#/partner-demo`, `#/shelter-card`, `#/partner-demo/#shelter-card` | Renders `PartnerLandingView` | Accessible via direct URL, QR scan (Postcard or `$3` Guardian Certificate), or subtle footer link (`Shelter Partners` / `合作救助站`) |
| `#/partner?buddy=<slug>` (optional) | Highlights matching illustrative buddy (`charcoal`, `marmalade`, etc.) | Falls back safely to the active matched buddy if slug is omitted or unknown |

---

## 3. Production Shelter Manifest Schema (Post-Authorization Drop-In)

When a verified shelter returns a signed Authorization Confirmation (from [`docs/shelter-partnership-authorization-draft.md`](shelter-partnership-authorization-draft.md)), live profiles plug into a static, versioned JSON manifest without changing the zero-backend architecture:

```json
{
  "schema_version": "1.0.0",
  "mode": "verified_shelter_partner",
  "shelter": {
    "shelter_id": "my-shelter-slug",
    "legal_name": "Verified Shelter Legal Name",
    "region": "Klang Valley, Malaysia",
    "official_adoption_url": "https://shelter.example.org/adopt",
    "credit_line": "Photo & profile courtesy of Verified Shelter",
    "authorization_signed_utc": "YYYY-MM-DD",
    "revocation_sla_hours": 48,
    "payout_rail_verified": true
  },
  "profiles": [
    {
      "profile_id": "shelter-pet-001",
      "name": "Pet Name",
      "species": "cat",
      "age_months": 54,
      "wait_days": 140,
      "status": "available",
      "official_listing_url": "https://shelter.example.org/adopt/pet-001",
      "authorized_photo_url": "/media/partners/my-shelter-slug/pet-001.webp",
      "public_summary_en": "Public shelter-approved temperament summary.",
      "public_summary_zh": "经救助站审阅的公开性格简介。",
      "pii_scrubbed": true
    }
  ]
}
```

### Operational Safeguards Required Before Flipping `mode` to `verified_shelter_partner`
- **48-Hour Revocation / Adoption Close**: Setting `"status": "adopted"` or removing an entry in a static Git deploy auto-closes supporter entries and updates the landing page within minutes (guaranteed `<= 48h`).
- **No Unconsented Generative Reuse**: Real shelter animal photos are never fed into third-party generative video models without explicit case-by-case written consent; the `$5` Dual-Pet Film Pack sample showcase continues using clearly labeled original synthetic media unless separately approved.
- **Direct-to-Shelter Split**: Licensed payment splits route net proceeds directly to the verified shelter sub-account with public redacted receipts.

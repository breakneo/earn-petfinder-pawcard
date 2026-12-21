# PawCard Photorealistic Media Asset Manifest

> **Purpose:** Complete drop-in production specification to replace flat vector illustrations and drawn canvas backdrops with **100% photorealistic animal portraits, seamless 3–4 second looping animal animations, photorealistic cozy living room backdrops, and transparent room/card prop overlays**.
>
> **Web Root & Slot Abstraction:** Vite serves static files from `web/public/media/` at runtime URL `/media/...`. Every slot path below is already pre-wired in [`web/src/data/mediaSlots.ts`](../web/src/data/mediaSlots.ts) (`MEDIA_ASSETS_ENABLED = false` until files are committed, so current vector/canvas rendering stays active with zero 404s).
>
> **Safety & Originality Rules:**
> - **100% newly generated synthetic photorealistic photography** — zero scraped photos, zero competition starter-dataset photos.
> - **Zero watermarks, zero embedded text, zero logos, zero cartoon / 3D-render / CGI / anime look.**

---

## 1. Visual Consistency Bible (Apply to Every Generation)

- **Photography Style:** Candid natural-light lifestyle pet photography shot on a 50mm f/2.0 full-frame prime lens, crisp individual fur strands and whisker detail, authentic catchlights in the eyes, subtle filmic warmth, zero studio-plastic smoothing, zero CGI or illustrated stylization.
- **Lighting Direction:** Soft warm golden-hour window daylight entering from the **right** (`~4200K–4800K`), gentle natural fill on the left, matching the sunlit window on the right side of the Cozy Living Room.
- **Color Harmony:** Warm ivory/linen walls (`#F7F5EE`), natural honey oak wood, muted sage greens (`#2F7A54`), soft terracotta accents (`#D95B38`), avoiding neon or overly saturated colors.
- **Portrait Background:** Clean, softly blurred warm cream-linen backdrop (`#F6F3EB`, shallow depth of field) with generous breathing margin (`>=12%`) above ears and around whiskers so every portrait crops cleanly into both **rounded-square (`4:3` / `1:1`)** and **circular cameo** card frames.
- **Living Room Camera Geometry:** Fixed low eye-level camera height (`~45 cm` above floorboards, level horizon, zero wide-angle distortion) looking straight into a warm modern living room with a spacious woven oval rug in the lower foreground so overlaid pets sit naturally grounded on the rug and wooden floor.

---

## 2. Technical Format & File Size Specifications

| Category | Count | Target Slot Path (`web/public/media/...`) | Dimensions / Aspect | Format & Encoding | Max Size Budget |
| :--- | :---: | :--- | :--- | :--- | :---: |
| **Static Pet Portraits** (4 presets + 8 shelter buddies) | 12 | `pets/<id>.webp` | `768×768` (`1:1`, safe center framing for `4:3` & circle crop) | WebP (`q=84`, sRGB) | `<= 180 KB` each |
| **Seamless Pet Loops** (gentle breathing, blinking, head tilt, ear twitch / tail sway) | 12 | `loops/<id>.webm` + `loops/<id>.mp4` | `768×768` (`1:1`, 24 fps, `3.5s` seamless ping-pong or closed loop, **muted / no audio track**) | VP9 WebM + H.264 MP4 (`yuv420p`, `faststart`) | `< 1.5 MB` each (target `600–950 KB`) |
| **Living Room Backdrops** (Sunny Afternoon + Rainy Evening) | 2 | `rooms/<id>.webp` | `1920×960` (`2:1`, matches full-width PC panel canvas) | WebP (`q=85`, sRGB) | `<= 350 KB` each |
| **Optional Ambient Room Loops** (sun dust motes / gentle rain on windowpane & warm lamp shimmer) | 2 | `rooms/<id>-loop.webm` + `.mp4` | `1920×960` (`2:1`, 24 fps, `4s` seamless loop, **muted**) | VP9 WebM + H.264 MP4 | `< 1.5 MB` each |
| **Upgrade & Room Prop Overlays** (cutouts for `$2/$3/$5` upgrades & room furniture) | 6 | `props/<id>.png` | See Section 5 (`384px–1024px`, crisp alpha channel) | Lossless / Quantized PNG with clean alpha transparency | `<= 280 KB` each |
| **Total Assets** | **32 core (+2 optional room loops)** | `web/public/media/{pets,loops,rooms,props}/` | — | WebP / WebM+MP4 / PNG | Total bundle `< 22 MB` lazy-loaded |

---

## 3. Master Asset Table — All 12 Pet Characters

### 3A. Four Studio Presets (`PET_PRESETS`)

| ID | EN Name | ZH Name | Species | Appearance & Signature Details | Traits (Goofy / Shy / Cuddly) | Portrait Path (`web/public/media/...`) | Loop Path (`web/public/media/...`) |
| :--- | :--- | :--- | :---: | :--- | :---: | :--- | :--- |
| `preset-mochi` | Mochi | 麻薯 | Cat | Warm ginger tabby loaf (`#E08E45` / `#F7D9B4`), pointed ears, rich orange mackerel stripes, cream chest & muzzle, coral collar with tiny brass bell | `76 / 24 / 84` | `pets/preset-mochi.webp` | `loops/preset-mochi.{webm,mp4}` |
| `preset-soot` | Soot | 小煤球 | Cat | Sleek midnight-black domestic shorthair (`#2C303A`), tiny white front-paw mittens, luminous warm amber-gold eyes (`#E8B75D`), coral collar with tiny brass bell | `42 / 74 / 78` | `pets/preset-soot.webp` | `loops/preset-soot.{webm,mp4}` |
| `preset-biscuit` | Biscuit | 小饼干 | Dog | Sunny golden-tan young mixed-breed pup (`#C98D4F` / `#F6E8D3`), soft cream chest locket, semi-perky folded ears, joyful grin, coral collar with tiny brass bell | `88 / 16 / 72` | `pets/preset-biscuit.webp` | `loops/preset-biscuit.{webm,mp4}` |
| `preset-pebble` | Pebble | 鹅卵石 | Cat | Plush silver-gray tabby (`#8A96A3` / `#DFE5EB`), adorable soft folded ears, fluffy silver-tipped plume tail, calm affectionate eyes, coral collar with tiny brass bell | `54 / 58 / 88` | `pets/preset-pebble.webp` | `loops/preset-pebble.{webm,mp4}` |

### 3B. Eight Shelter / Roommate Companions (`ILLUSTRATIVE_SHELTER_BUDDIES`)

| ID | EN Name | ZH Name | Species | Age & Coat / Appearance Details | Traits (G / S / C) | Portrait Path (`web/public/media/...`) | Loop Path (`web/public/media/...`) |
| :--- | :--- | :--- | :---: | :--- | :---: | :--- | :--- |
| `buddy-charcoal` | Charcoal | 小炭球 | Cat | 5.5-yr senior velvet-black domestic medium-hair (`#262B33`), gentle silver frosted eyebrow wisps, tall lightly tufted ears, luminous sage-green eyes, neat forest-green fabric bowtie | `38 / 72 / 85` | `pets/buddy-charcoal.webp` | `loops/buddy-charcoal.{webm,mp4}` |
| `buddy-marmalade` | Marmalade | 橘子酱 | Cat | 4-yr warm amber-ginger tabby (`#D97F38` / `#F6D4A7`), bright curious expression, classic forehead M-stripes, soft honey-gold woven ribbon collar | `78 / 26 / 86` | `pets/buddy-marmalade.webp` | `loops/buddy-marmalade.{webm,mp4}` |
| `buddy-maple` | Maple | 枫糖 | Dog | 5-yr gentle golden-tan Southeast Asian village mixed dog (`#BA7D45` / `#EFE0C9`), soft floppy ears, white paws, warm soulful brown eyes, terracotta cotton neckerchief | `82 / 22 / 79` | `pets/buddy-maple.webp` | `loops/buddy-maple.{webm,mp4}` |
| `buddy-misty` | Misty | 薄雾 | Cat | 3.8-yr silver-blue plush tabby (`#7D8B99` / `#D8E0E8`), soft folded ears, delicate striped cheeks, muted slate-blue linen bandana | `48 / 62 / 88` | `pets/buddy-misty.webp` | `loops/buddy-misty.{webm,mp4}` |
| `buddy-shadow` | Shadow | 墨影 | Dog | 6-yr midnight-black gentle senior hound mix (`#2C2E35`), dignified silver-gray frosted eyebrows and chin wisps, long soft floppy ears, warm amber eyes, slate-blue linen bandana | `52 / 64 / 80` | `pets/buddy-shadow.webp` | `loops/buddy-shadow.{webm,mp4}` |
| `buddy-sesame` | Sesame | 黑芝麻 | Cat | 3.3-yr cheerful black-and-white tuxedo cat (`#3D424A` / `#ECEAE4`), crisp white bib & paws, bright golden eyes, confident playful pose, honey-gold collar ribbon (tripod explorer story; seated portrait looks natural and dignified) | `84 / 30 / 74` | `pets/buddy-sesame.webp` | `loops/buddy-sesame.{webm,mp4}` |
| `buddy-clover` | Clover | 三叶草 | Dog | 3.6-yr cream-and-honey mixed-breed dog (`#D6B78A` / `#F7EFE0`), soft floppy ears with one warm caramel-spotted ear, gentle smiling eyes, honey-gold collar ribbon | `66 / 45 / 90` | `pets/buddy-clover.webp` | `loops/buddy-clover.{webm,mp4}` |
| `buddy-nutmeg` | Nutmeg | 肉豆蔻 | Dog | 7-yr warm chestnut-brown senior grandpa dog (`#8C583A` / `#DFC3A6`), gentle silver-frosted brows and muzzle, soft floppy ears, deeply serene eyes, terracotta cotton scarf | `34 / 52 / 92` | `pets/buddy-nutmeg.webp` | `loops/buddy-nutmeg.{webm,mp4}` |

---

## 4. Living Room Backdrops & Upgrade / Prop Assets

| ID | Purpose / Trigger | Slot Path (`web/public/media/...`) | Dimensions | Key Grounding & Lighting Notes |
| :--- | :--- | :--- | :---: | :--- |
| `room-sunny-day` | Default Cozy Living Room backdrop | `rooms/room-sunny-day.webp` (+ optional `rooms/room-sunny-day-loop.{webm,mp4}`) | `1920×960` (`2:1`) | Low eye-level (`~45cm` height), warm oak floorboards, wide right window casting sunlit beams across a spacious woven cream-sage oval rug in foreground, low oak bookshelf on left with clean cream wall space above for dual-pet framed photo, **NO animals in room** |
| `room-rainy-evening` | Rainy Evening Lamp toggle | `rooms/room-rainy-evening.webp` (+ optional `rooms/room-rainy-evening-loop.{webm,mp4}`) | `1920×960` (`2:1`) | **Identical camera angle & furniture layout** to `room-sunny-day`, dusk blue-gray rain droplets on right window, warm standing linen floor lamp glowing amber in right corner, cozy indoor shadow falloff, **NO animals in room** |
| `prop-blossom-frame` | `$2` Seasonal Blossom Frame card overlay | `props/prop-blossom-frame.png` | `1024×1280` (transparent center) | Delicate real pressed pink-peach sakura & botanical petals clustered strictly around outer corners with thin warm matte-gold hairline border; 100% transparent center |
| `prop-velvet-cushion` | `$3` Plush Tufted Pet Cushion on rug | `props/prop-velvet-cushion.png` | `512×320` (transparent bg) | Plump round terracotta velvet tufted floor pet cushion (`#D95F3B`) with cream piping seam and center fabric button, low eye-level perspective matching rug plane, soft contact shadow |
| `prop-guardian-lantern` | `$5` Warm Guardian Hanging Lantern | `props/prop-guardian-lantern.png` | `384×512` (transparent bg) | Warm minimalist brass-and-frosted-linen hanging pendant lantern glowing softly with golden-amber candlelight, straight-on eye-level view, clean alpha edges |
| `prop-cat-tree` | Room midground sisal cat perch | `props/prop-cat-tree.png` | `512×768` (transparent bg) | Compact natural oak and woven sisal rope scratching post with cream fleece perch cushion and soft terracotta pom-pom toy, eye-level perspective, golden-hour light from right |
| `prop-monstera-pot` | Left-corner potted Monstera plant | `props/prop-monstera-pot.png` | `512×768` (transparent bg) | Lush healthy Monstera deliciosa plant in matte terracotta clay planter pot, soft golden window light from right, crisp leaf cutouts on transparent background |
| `prop-ceramic-bowl` | Floor snack bowl on left edge of rug | `props/prop-ceramic-bowl.png` | `384×256` (transparent bg) | Minimalist matte off-white stoneware pet snack bowl filled with natural baked treats/kibble, low eye-level perspective matching floor plane |

---

## 5. Ready-to-Paste Photorealistic Generation Prompts

> **Global Negative Guidance (apply to all generations):**
> `no cartoon, no illustration, no 3D render, no CGI, no anime, no painting, no plastic skin, no watermark, no text, no signature, no logo, no extra limbs, no distorted eyes, no harsh flash.`

### 5A. Studio Preset Pet Portraits & Seamless 3–4s Loops

#### 1. `preset-mochi` (Mochi / 麻薯)
- **Still Portrait (`pets/preset-mochi.webp`, 1:1, 768×768):**
  > Candid photorealistic editorial pet portrait photograph of an adorable warm ginger mackerel tabby cat sitting comfortably facing the camera, rich orange and cream coat markings, crisp white whiskers, warm expressive hazel eyes with natural window catchlights, wearing a slim coral-terracotta woven collar with a tiny muted brass bell, centered with generous clean margin above both pointed ears, softly blurred warm sunlit cream linen interior background, soft golden-hour window daylight from the right, shot on 50mm f/2.0 full-frame lens, natural fur texture, authentic photography, no text, no watermark.
- **3.5s Seamless Loop (`loops/preset-mochi.{webm,mp4}`):**
  > Gentle seamless 3.5-second photorealistic portrait loop of the exact same ginger tabby cat in the same warm sunlit cream setting: calm rhythmic chest breathing, one slow affectionate blink, a subtle curious 5-degree head tilt and slight ear twitch, whiskers softly catching warm right-side sunlight, locked static camera on tripod, smooth return to starting pose, muted, no text.

#### 2. `preset-soot` (Soot / 小煤球)
- **Still Portrait (`pets/preset-soot.webp`, 1:1, 768×768):**
  > Candid photorealistic editorial pet portrait photograph of a sleek velvety midnight-black domestic shorthair cat with tiny white front-paw mittens sitting calmly facing the camera, luminous warm amber-gold eyes sparkling with natural window catchlights, rich dark fur detail clearly visible without crushing shadows, wearing a slim coral-terracotta collar with a tiny brass bell, centered with generous breathing room above both pointed ears, softly blurred bright warm cream-linen backdrop, soft golden-hour window light from the right, 50mm f/2.0 prime lens, authentic photography, no text, no watermark.
- **3.5s Seamless Loop (`loops/preset-soot.{webm,mp4}`):**
  > Gentle seamless 3.5-second photorealistic portrait loop of the exact same midnight-black cat with tiny white paws: quiet breathing, one slow trusting blink of luminous amber eyes, tiny perk of the right ear listening curiously, locked static camera, seamless return to starting pose, muted, no text.

#### 3. `preset-biscuit` (Biscuit / 小饼干)
- **Still Portrait (`pets/preset-biscuit.webp`, 1:1, 768×768):**
  > Candid photorealistic editorial pet portrait photograph of a cheerful young golden-tan mixed-breed dog with a soft cream chest patch and semi-perky folded ears sitting happily facing the camera, joyful relaxed open-mouth smile, warm dark brown eyes full of sparkle, wearing a slim coral-terracotta woven collar with a tiny brass bell, centered with clean breathing room above both ears, softly blurred warm sunlit cream-linen room background, natural golden-hour daylight from the right, 50mm f/2.0 lens, crisp natural coat texture, authentic photography, no text, no watermark.
- **3.5s Seamless Loop (`loops/preset-biscuit.{webm,mp4}`):**
  > Gentle seamless 3.5-second photorealistic portrait loop of the exact same golden-tan young dog: happy gentle panting breath, bright cheerful blink, playful slight head tilt with soft tail tip swaying gently behind, locked static tripod camera, seamless return to start frame, muted, no text.

#### 4. `preset-pebble` (Pebble / 鹅卵石)
- **Still Portrait (`pets/preset-pebble.webp`, 1:1, 768×768):**
  > Candid photorealistic editorial pet portrait photograph of a plush silver-gray tabby cat with soft gently folded ears and fluffy silver chest fur sitting serenely facing the camera, calm affectionate round eyes with clear window catchlights, wearing a slim coral-terracotta collar with a tiny brass bell, centered with ample margin above head and around whiskers, softly blurred warm ivory-linen interior backdrop, gentle golden-hour sunlight from the right, 50mm f/2.0 full-frame lens, authentic fine fur texture, no text, no watermark.
- **3.5s Seamless Loop (`loops/preset-pebble.{webm,mp4}`):**
  > Gentle seamless 3.5-second photorealistic portrait loop of the exact same plush silver-gray folded-ear cat: soft slow breathing, peaceful slow eye blink, gentle whisker twitch and minimal cozy head settle, locked static camera, seamless loop, muted, no text.

---

### 5B. Shelter Buddy Pet Portraits & Seamless 3–4s Loops

#### 5. `buddy-charcoal` (Charcoal / 小炭球)
- **Still Portrait (`pets/buddy-charcoal.webp`, 1:1, 768×768):**
  > Candid photorealistic editorial pet portrait photograph of a dignified 5.5-year-old senior velvet-black domestic medium-hair cat with subtle silver frosted eyebrow wisps, tall lightly tufted ears, soulful luminous sage-green eyes, wearing a neat muted forest-green cotton bowtie on a slim collar, sitting peacefully facing the camera with generous space above both ears, softly blurred warm cream-linen backdrop, gentle golden-hour sunlight from the right illuminating silky black fur sheen, 50mm f/2.0 lens, authentic photography, no text, no watermark.
- **3.5s Seamless Loop (`loops/buddy-charcoal.{webm,mp4}`):**
  > Gentle seamless 3.5-second photorealistic portrait loop of the exact same senior velvet-black cat with sage-green eyes and forest-green bowtie: calm deep breathing, one long slow affectionate cat blink, tiny ear tuft twitch, locked static tripod camera, seamless loop, muted, no text.

#### 6. `buddy-marmalade` (Marmalade / 橘子酱)
- **Still Portrait (`pets/buddy-marmalade.webp`, 1:1, 768×768):**
  > Candid photorealistic editorial pet portrait photograph of a friendly 4-year-old warm amber-ginger tabby cat with classic forehead tabby stripes and soft cream muzzle, bright welcoming golden-hazel eyes, wearing a soft honey-gold woven fabric collar ribbon, sitting attentively facing the camera with clean margin above ears, softly blurred warm cream-linen interior backdrop, golden-hour daylight from the right, 50mm f/2.0 lens, crisp natural fur strands, no text, no watermark.
- **3.5s Seamless Loop (`loops/buddy-marmalade.{webm,mp4}`):**
  > Gentle seamless 3.5-second photorealistic portrait loop of the exact same amber-ginger tabby cat: bright alert breathing, friendly slow blink, cheerful subtle chin lift as if greeting a friend, locked static tripod camera, seamless loop, muted, no text.

#### 7. `buddy-maple` (Maple / 枫糖)
- **Still Portrait (`pets/buddy-maple.webp`, 1:1, 768×768):**
  > Candid photorealistic editorial pet portrait photograph of a gentle 5-year-old golden-tan Southeast Asian mixed-breed village dog with soft medium-long floppy ears, white front paws, and warm soulful dark brown eyes, wearing a muted terracotta cotton neckerchief, sitting calmly facing the camera with generous headroom above head and ears, softly blurred warm sunlit cream-linen backdrop, natural golden-hour daylight from the right, 50mm f/2.0 full-frame lens, authentic fur texture, no text, no watermark.
- **3.5s Seamless Loop (`loops/buddy-maple.{webm,mp4}`):**
  > Gentle seamless 3.5-second photorealistic portrait loop of the exact same golden-tan village dog in a terracotta neckerchief: calm steady breathing, gentle soft blink, warm appreciative subtle head tilt and gentle ear sway, locked static camera, seamless loop, muted, no text.

#### 8. `buddy-misty` (Misty / 薄雾)
- **Still Portrait (`pets/buddy-misty.webp`, 1:1, 768×768):**
  > Candid photorealistic editorial pet portrait photograph of a soft 4-year-old silver-blue domestic tabby cat with gently folded ears and fine misty-gray stripes, tender calm amber-green eyes, wearing a soft muted slate-blue linen bandana, sitting neatly facing the camera with generous margin around head and ears, softly blurred warm ivory-linen interior background, gentle golden afternoon window light from the right, 50mm f/2.0 lens, crisp whisker detail, no text, no watermark.
- **3.5s Seamless Loop (`loops/buddy-misty.{webm,mp4}`):**
  > Gentle seamless 3.5-second photorealistic portrait loop of the exact same silver-blue cat in a slate-blue bandana: peaceful chest breathing, soft slow blink, delicate whisker and cheek movement, locked static tripod camera, seamless loop, muted, no text.

#### 9. `buddy-shadow` (Shadow / 墨影)
- **Still Portrait (`pets/buddy-shadow.webp`, 1:1, 768×768):**
  > Candid photorealistic editorial pet portrait photograph of a loyal 6-year-old senior midnight-black hound-mix dog with distinguished silver-gray frosted eyebrows and a light gray muzzle, long soft floppy ears, warm expressive amber-brown eyes, wearing a muted slate-blue linen bandana, sitting patiently facing the camera with ample clean margin above ears, softly blurred bright warm cream-linen backdrop, golden-hour window light from the right catching silky dark coat detail, 50mm f/2.0 lens, authentic photography, no text, no watermark.
- **3.5s Seamless Loop (`loops/buddy-shadow.{webm,mp4}`):**
  > Gentle seamless 3.5-second photorealistic portrait loop of the exact same senior black dog with silver frosted brows: calm gentle breathing, warm slow blink, dignified subtle nose sniff and slight ear shift, locked static tripod camera, seamless loop, muted, no text.

#### 10. `buddy-sesame` (Sesame / 黑芝麻)
- **Still Portrait (`pets/buddy-sesame.webp`, 1:1, 768×768):**
  > Candid photorealistic editorial pet portrait photograph of a spirited 3-year-old black-and-white tuxedo cat with a crisp white chest bib, white whiskers, bright golden-amber eyes, and slightly tufted perky ears, wearing a warm honey-gold woven collar ribbon, seated upright in a joyful confident head-and-chest portrait facing the camera with ample margin above ears, softly blurred warm sunlit cream-linen backdrop, natural golden-hour daylight from the right, 50mm f/2.0 lens, crisp fur texture, no text, no watermark.
- **3.5s Seamless Loop (`loops/buddy-sesame.{webm,mp4}`):**
  > Gentle seamless 3.5-second photorealistic portrait loop of the exact same black-and-white tuxedo cat: lively curious breathing, playful quick ear perk, bright blink and tiny enthusiastic head tilt, locked static tripod camera, seamless loop, muted, no text.

#### 11. `buddy-clover` (Clover / 三叶草)
- **Still Portrait (`pets/buddy-clover.webp`, 1:1, 768×768):**
  > Candid photorealistic editorial pet portrait photograph of an affectionate 3.5-year-old cream-and-honey mixed-breed dog with soft floppy ears where one ear has a natural warm caramel-tan patch, gentle smiling hazel-brown eyes, wearing a warm honey-gold cotton collar ribbon, sitting warmly facing the camera with clean headroom above ears, softly blurred warm sunlit cream-linen interior backdrop, soft golden-hour sunlight from the right, 50mm f/2.0 lens, authentic coat texture, no text, no watermark.
- **3.5s Seamless Loop (`loops/buddy-clover.{webm,mp4}`):**
  > Gentle seamless 3.5-second photorealistic portrait loop of the exact same cream-and-honey dog with a caramel-spotted ear: warm gentle breathing, loving slow blink, gentle soft smile lift and subtle ear bob, locked static tripod camera, seamless loop, muted, no text.

#### 12. `buddy-nutmeg` (Nutmeg / 肉豆蔻)
- **Still Portrait (`pets/buddy-nutmeg.webp`, 1:1, 768×768):**
  > Candid photorealistic editorial pet portrait photograph of a deeply serene 7-year-old senior warm chestnut-brown mixed-breed dog with gentle silver-gray frosted eyebrows and soft silver chin fur, long velvety floppy ears, soulful gentle dark eyes, wearing a warm terracotta cotton scarf, sitting comfortably facing the camera with generous space above head and ears, softly blurred warm ivory-linen interior backdrop, soft golden-hour window light from the right, 50mm f/2.0 full-frame lens, authentic photography, no text, no watermark.
- **3.5s Seamless Loop (`loops/buddy-nutmeg.{webm,mp4}`):**
  > Gentle seamless 3.5-second photorealistic portrait loop of the exact same chestnut senior dog in a terracotta scarf: peaceful slow grandfatherly breathing, soft restful half-blink, tiny comfortable exhale, locked static tripod camera, seamless loop, muted, no text.

---

### 5C. Photorealistic Cozy Living Room Backdrops (2:1, 1920×960)

#### 13. `room-sunny-day` (`rooms/room-sunny-day.webp` + optional `rooms/room-sunny-day-loop.{webm,mp4}`)
- **Still Backdrop Prompt (2:1, 1920×960):**
  > Photorealistic architectural interior photograph of a warm Scandinavian-botanical cozy living room taken from a low pet eye-level camera height (45 cm above the floor, level horizon, zero distortion), completely empty of people and animals. Warm honey-oak wooden floorboards in the foreground with a large spacious oval woven oatmeal-and-sage rug centered cleanly in the lower half of the frame leaving open grounded floor space. On the right wall, a wide crisp white-framed window opens onto soft green garden foliage while golden afternoon sunbeams slant diagonally onto the rug and floorboards. On the left wall, a low natural oak bookshelf with neatly stacked pastel linen books, a soft cream cushion pad on top, and a clean warm off-white plaster wall area above the bookshelf. A tall matte-linen floor lamp stands quietly in the far right corner (switched off). Shot on 35mm full-frame architectural lens, natural warm daylight, authentic lived-in textures, crisp detail, zero pets, zero humans, zero text, zero watermark.
- **Optional 4s Ambient Loop Prompt (`rooms/room-sunny-day-loop.{webm,mp4}`):**
  > Subtle seamless 4-second ambient architectural loop of the exact same sunlit living room on a locked tripod: faint sunlit dust motes drifting lazily through the diagonal sunbeam and gentle outdoor leaf shadows swaying subtly across the wooden floor, completely static furniture and camera, zero animals, muted.

#### 14. `room-rainy-evening` (`rooms/room-rainy-evening.webp` + optional `rooms/room-rainy-evening-loop.{webm,mp4}`)
- **Still Backdrop Prompt (2:1, 1920×960):**
  > Photorealistic architectural interior photograph of the exact same warm Scandinavian-botanical cozy living room from the identical low eye-level camera angle (45 cm above the oak floor, exact same rug, left oak bookshelf, right window, and right-corner floor lamp placement), now at cozy rainy twilight. Soft blue-gray evening rain streaks gently down the right windowpane with blurred rainy dusk foliage outside. The tall linen standing floor lamp in the right corner is switched on, casting a rich warm amber-gold pool of light across the woven oval rug and honey-oak floorboards. Deeply peaceful hygge atmosphere, completely empty of people and animals, 35mm full-frame lens, natural filmic grain, zero text, zero watermark.
- **Optional 4s Ambient Loop Prompt (`rooms/room-rainy-evening-loop.{webm,mp4}`):**
  > Subtle seamless 4-second ambient loop of the exact same rainy evening living room on a locked tripod: gentle realistic raindrops sliding softly down the dusk window glass while the warm amber floor lamp glow holds steady and inviting, static camera, zero animals, muted.

---

### 5D. Photorealistic Upgrade & Prop Assets (Transparent PNG Overlays)

#### 15. `prop-blossom-frame` (`$2` Seasonal Blossom Frame — `props/prop-blossom-frame.png`, `1024×1280`)
> Overhead macro still-life photograph of delicate real pressed blush-pink and peach cherry blossom petals and tiny sage botanical leaves arranged gracefully only along the four outer corners of a thin brushed matte-gold rectangular border frame, completely pure clean empty center area suitable for alpha cutout overlay, soft diffused natural daylight, photorealistic botanical stationery photography, no text, no watermark.

#### 16. `prop-velvet-cushion` (`$3` Plush Tufted Pet Cushion — `props/prop-velvet-cushion.png`, `512×320`)
> Studio product photograph of a plump round tufted terracotta-coral velvet pet floor cushion (`#D95F3B`) with fine cream stitched piping around the edge and a matching cream fabric button tufted in the center, photographed at a low 20-degree eye-level perspective matching a living room floor, warm golden-hour window light from the right, isolated cleanly on a pure solid background for seamless transparent cutout, photorealistic fabric pile texture, no text, no watermark.

#### 17. `prop-guardian-lantern` (`$5` Warm Guardian Hanging Lantern — `props/prop-guardian-lantern.png`, `384×512`)
> Photorealistic product photograph of a minimalist warm brushed-brass and frosted cream rice-paper oval hanging pendant lantern glowing softly from within with warm honey-amber light, slim brass suspension cord rising straight up, shot straight-on, isolated cleanly for alpha transparency compositing, warm natural radiance, no text, no watermark.

#### 18. `prop-cat-tree` (Midground Sisal Cat Perch — `props/prop-cat-tree.png`, `512×768`)
> Photorealistic interior product photograph of a compact modern natural honey-oak and woven natural sisal-rope cat scratching post with a plush cream fleece perch cushion on top and a small dangling terracotta wool pom-pom toy, shot straight-on at low eye-level height, warm natural window light from the right, isolated cleanly for transparent background cutout, no text, no watermark.

#### 19. `prop-monstera-pot` (Potted Monstera Plant — `props/prop-monstera-pot.png`, `512×768`)
> Photorealistic botanical product photograph of a healthy indoor Monstera deliciosa houseplant with lush glossy deep-green fenestrated leaves planted in a classic matte warm terracotta clay pot, shot straight-on at low eye-level height, golden-hour window light coming from the right, isolated cleanly for crisp alpha cutout, no text, no watermark.

#### 20. `prop-ceramic-bowl` (Floor Snack Bowl — `props/prop-ceramic-bowl.png`, `384×256`)
> Photorealistic product photograph of a minimalist matte off-white handmade ceramic pet food bowl filled neatly with natural golden-brown crunchy pet kibble treats, shot at a low 20-degree eye-level angle matching living room floorboards, soft warm daylight from the right, isolated cleanly for alpha transparency cutout, no text, no watermark.

---

## 6. Drop-In Integration Checklist (Next PR)

1. Save generated assets into `web/public/media/{pets,loops,rooms,props}/` matching exact filenames in Sections 3–4.
2. Compress stills to WebP (`<= 180 KB` portraits, `<= 350 KB` backdrops) and encode muted loops (`-an`) to both VP9 WebM and H.264 MP4 (`< 1.5 MB` each).
3. Flip `MEDIA_ASSETS_ENABLED = true` in [`web/src/data/mediaSlots.ts`](../web/src/data/mediaSlots.ts) and wire room backdrop/prop slots in `CozyLivingRoom.tsx` so `LivePetCard`, `LookalikeSection`, and `CozyLivingRoom` render photorealistic media with graceful `prefers-reduced-motion` and fallback behavior.
4. Re-run `npm run build && npm run smoke` to verify 0 console errors, 0 404s, and crisp visual framing across desktop (`1280×720`, `1440×900`, `1920×1080`) and mobile (`390×844`).

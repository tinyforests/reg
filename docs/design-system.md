# Design System

The legacy/profile surfaces use Tailwind CSS (CDN build); the designer and developer entries use dedicated plain CSS with the same palette, typography and geometry. These are the actual tokens from the profile template — match these exactly when adding new pages.

## Palette (Tailwind tokens)

| Token | Value | Use |
|---|---|---|
| `rg` | `#3d4535` | Gardener Green — primary dark, body text on light, background in Canopy mode |
| `rb` | `#fff0dc` | Registry Beige — primary light, background in Understory mode, text on dark |
| `rs` | `#f7ead6` | Registry Sand — subtle warm accent on light surfaces (tags, panels) |
| `rl` | `#d7ccb9` | Registry Line — borders on light surfaces |
| `rdp` | `#485141` | Registry Dark Panel — slightly lighter dark for card surfaces in Canopy mode |
| `rdl` | `rgba(255,240,220,0.12)` | Registry Dark Line — borders on dark surfaces |
| `signal` | `#7a9e5f` | Signal Green — the hero score box, fauna sighting cues, map markers |

Tailwind pages include the seven tokens; plain-CSS pages provide equivalent variables. Do not introduce additional colours without a decision-log entry.

**Note on Signal Green:** The Registry uses `#7a9e5f`. Village Rewards uses `#a8c285` (lighter, brighter). These are different products with different signal greens — do not unify them by accident.

## Theme — Canopy / Understory

- **Canopy** = dark mode = `<html class="dark">`. **This is the default.**
- **Understory** = light mode = `<html class="light">` (or absence of `dark`).

The theme toggle button labels itself with the **current** mode (button says "Canopy" while in dark mode, "Understory" while in light mode). New entry pages and the homepage store `localStorage['reg_mode']` as `'dark'` or `'light'`; entry pages accept the legacy `reg-theme` value when no newer preference exists.

**Inversion rule:** the palette is paired (`rg ↔ rb`, `rs ↔ rdp`, `rl ↔ rdl`) and Tailwind's `dark:` variant handles the flip. Do not write per-component dark mode overrides outside the token system. Bar tracks in Canopy mode use `rgba(255,240,220,0.12)`.

## Geometry

```css
* { border-radius: 0 !important; }
```

This rule is enforced globally on every Registry page. The only exceptions are map markers (Leaflet div icons), which use explicit `border-radius: 50% !important` to override the global rule for circular markers — these are the only circles allowed.

Other geometry conventions:

- Thin accent bars (1.5–2px) at the top of cards
- Section labels in small caps, mono font, 0.65–0.7rem, opacity 0.5–0.6
- Sticky nav with a "scrolled" state (background fill after threshold)
- Stagger fade-up animations on section reveal (`@keyframes fadeUp`)
- Concentric circle motifs used selectively for badges and accents

## Typography

| Element | Font | Notes |
|---|---|---|
| Hero name and section titles | `Abril Fatface` (serif) | G&S brand standard, 4rem–7rem |
| Body | `IBM Plex Sans` | All running text, navigation, captions |
| Numeric / identifier | `IBM Plex Mono` | Registry IDs, dates, coordinates |

Loaded via Google Fonts. Three font families is the maximum — do not add a fourth.

Some sibling products use different display fonts (YIELD uses Fraunces, Heirloom may differ). The Registry uses Abril Fatface. Stay consistent within the Registry.

## Hero score box

The Ecological Function scorecard is rendered from the scoring and badge engines.
The highlighted card uses the inverse green/beige pairing, matching the trajectory
Next Level panel: beige in Canopy and green in Understory. It contains score,
verification/provisional context, a tier track, next-level text and earned badges.
Site-potential display is conditional on `target_score`; no target is invented.
The scorecard’s provisional variant withholds badge awards when the canonical record carries the appropriate status; see the status-consistency audit in pending work. See the current profile code and
`assets/css/registry-home.css` / `assets/css/registry-pages.css` for implementation.

## Profile page section order

The reference template is the York Street profile. Sections (in order):

1. **Hero** — name, type, description, stewards, Registry ID on left; embedded score box on right
2. **Signals** — two 6-cell grids of structured ecological data (EVC, canopy, species count, layers, soil, water in primary; habitat nodes, fauna sightings, bioregion, planting method, weed pressure, last assessment in secondary)
3. **Score Breakdown** — five category bars + opportunity list (top 3 recommendations)
4. **Network Position** — Leaflet corridor map + node status panel + adjacency list + connectivity score + network contribution + curbing layer note
5. **Species List** — documented species count + grid of italicised botanical names
6. **Trajectory** — milestones (chronological) + next level panel + 3-year vision text
7. **Field Record** — activity log entries + garden facts sidebar

There is currently **no yield section on this profile**. See `/docs/revenue-and-yield-rules.md` for the open issue.

## Map specification (Leaflet)

The Network Position section embeds a Leaflet map with the CARTO `light_all` tile layer, styled with a CSS filter:

```css
#corridorMap .leaflet-tile-pane {
  filter: grayscale(0.3) sepia(0.15) hue-rotate(60deg) brightness(0.97);
}
```

Three marker classes (`.reg-marker`, `.park-marker`, `.adj-marker`) provide the only allowed circles in the design system. Popup wrappers respect the no-radius rule. Map zoom defaults to 14, scroll-wheel zoom disabled.

If the garden JSON is missing `connectivity.lat` / `connectivity.lng`, the map renders a fallback "No coordinates in data" message. Leave an unmeasured location unknown; never invent or publish precise property coordinates to make a map appear. Use reviewed privacy-safe display coordinates when available.

## Notification system

Profile pages carry a fixed-position notification element (`#erNotif`) that slides down from the top when:

- A new badge is awarded since last visit (compared against `localStorage['er_badges_' + gardenId]`)
- The score has lifted since last visit (compared against `localStorage['er_score_' + gardenId]`)

Notifications queue and display sequentially with a 7-second auto-dismiss. The background uses `#e8f0e0` with `#b8d4a0` border — this is the only place the celebratory pale-green is used; do not promote it to a palette token.

There is a duplicate, older notification system (`#badgeNotification`, `BADGE_DESCS`, `_notifQueue`, `showNextNotification`) still present in the York template. **It is unused** — the `#badgeNotification` element is not in the HTML body, only its CSS and JS are present. Should be removed in a future cleanup. Add a decision log entry when it goes.

## Landing page

The landing page (`/home/`, `home/index.html`, since 1 Dec 2026; `/` is the hand-drawn cover) is also the public registry entry point. It carries:

- Hero with the registry value proposition
- The current demo garden (currently Rupert, marked as `status: "Demo garden"`)
- Aggregated registry statistics from `registry.json`
- The three-audience framing (stewards, councils, investors)
- Steward signup CTA

The landing page is the visual reference. If a profile and the landing page disagree visually, the landing page wins and the profile re-syncs.

## Professional entry pages and viewport layout

`designer-dashboard.html` uses `assets/css/designer-portal.css`; `developers.html`
uses `assets/css/developers.css`. Both share square cards, paired colours and the
three Registry font families. Public entry states must distinguish active features
from proposed pilot or policy functionality.

Homepage professional links appear in the desktop navigation and a top secondary
row on mobile. Short desktop sections use the viewport below the sticky header;
long forms, principle grids and mobile content grow naturally without cropping.
Maintain the actual header allowance at tablet widths and check for overflow.

### Homepage Signal scorecard — 31 Oct 2026

The homepage uses the Signal treatment: fixed dark green surface, square
edges, garden identity above a large IBM Plex Mono score illuminated in `#b3ff6c`, garden identity, rating,
verification status and date. The display colour is scoped to this component.
The existing highest-score selection and live record refresh remain; a static
fallback is generated from the ledger. Provisional records are explicitly labelled
and use a muted brass signal. The light represents the recorded ecological score,
not sensor connectivity. Detailed badges and progression remain on profiles.

## Two registers — institutional and hand-drawn (1 Dec 2026)

The Registry speaks in two registers. Both are ours; they are never mixed on one surface.

| | Institutional (serious) | Hand-drawn (marketing) |
|---|---|---|
| For | councils, planners, ecologists, developers, scores, profiles, methods, decks to institutions | stewards and the public: the homepage cover, campaigns, social, film, the studio window, gifts at handover |
| Look | everything above: Canopy/Understory, Abril, Plex, Signal Green, square cards | one long ink drawing read sky to soil, torn sage and blush paper, small lowercase handwritten notes, one brass thread through everything, falling into night |
| Voice | Institutional Voice | the garden speaking for itself, first person, lowercase, no full stops |
| Numbers | yes, from the ledger, tagged measured / derived / modelled | never. No scores, counts or claims in the drawing |

**Hand-drawn rules.** Paper is Nostalgic Beige `#fff0dc`; sheets are sage `#e3e6cf` and blush `#f1dfd2` with ragged edges; ink `#2a2620` through a light displacement filter; the thread is Dry Grass Brass `#B49A63`; colour only on subjects (everlasting gold `#c49a3a`, correa `#b0614a`, wren blue `#4f7aa6`, Signal Green for living accents); night ends at `#1c2017`. Handwriting is **Nanum Pen Script** (Google Fonts), the one exception to the three-family limit, used only inside the hand-drawn register. Drawn from a fixed seed so it is identical everywhere. Full guide: `docs/HAND-DRAWN.md` in tinyforests/gardenerandson, where the drawing code (`assets/hand-drawn/`) is canonical; this repo carries a copy.

**Cover and Registry home (1 Dec 2026, revised).** `/` (`index.html`) is the cover only: a notice bar across the top ("This page is a garden drawing itself, made for the Ecological Registry. Nothing here is for sale.") whose button reads "Enter the Registry", then *a garden, by itself*, with "Enter the Registry →" again after "A living garden. A lasting record." at the end. No site navigation on the cover. The informative homepage, with its full navigation, records and registration pathways, is `/home/` (`home/index.html`). Inside the Registry every "home" link (nav wordmark, back links) goes to `/home/`, never to the cover.

**Phone composition (2 Dec 2026).** Under 700px the drawing switches to its own narrow composition (500 units across instead of 1000): the remembered names in one column, bigger handwriting (notes ~5.6vw, small notes ~4.4vw, names ~3.6vw), the measurement boxes two to a row in six rows, and the fear section and night rearranged to fit. Desktop is unchanged. Motion: desktop has parallax; phones have no parallax and no ink-wobble filter (phones refuse to render a filter on a drawing this tall, which left areas blank), and instead the drawing draws itself as you scroll, like the film — a three-second draw-in of the eucalypts and house on arrival, then each layer, note and line of names drawing as it comes into view, with the thread following. Once drawn it stays drawn.

**Story beats (3 Dec 2026).** "i was here" pops up over each eucalypt in turn, then "before the house" under the house. "what the ground remembers" heads the wall of names (bigger names, bigger species pops). The fear section is now a bulldozer that drives across as you scroll, with a city skyline appearing behind it (lawn, concrete and blower retired). The seed head is brighter, with a soft glow and a larger star, so the ending is unmistakable.

**Eucalypts, roots and seeds (4 Dec 2026).** The three eucalypts are drawn properly: tapering trunks, limbs that thin as they branch, drooping grey-green leaf clusters; they sit outside the ink filter (it tore their thicker lines). Roots are drawn in the paper colour so they emerge as the soil darkens. A few seeds blow off the everlastings and out of the frame as you scroll, then blow back in at the bottom and settle in the seed head.

**Chocolate lilies and native violets (4 Dec 2026).** Two chocolate lilies (Arthropodium strictum) stand out of the tussocks on the "what came back" sheet with nodding purple bells, and small clumps of native violets (Viola hederacea) sit low in the grass. Drawn from their own seed.

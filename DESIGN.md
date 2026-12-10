# DESIGN.md — GGI Youth Sports Design System
**Direction:** "Bright Whistle" (light, adaptive, friendly-athletic) · **Source:** design-audit/AUDIT.md (19/100) + direction-3 board
**Audience:** parents & youth on phones, often outdoors. Platform: web PWA, mobile-first. Font: **Plus Jakarta Sans** (variable; system-ui fallback).

This file is the contract. Every screen rebuild must resolve colors through these tokens; no ad-hoc Tailwind palette classes for surfaces/text/brand (fixes CLR-01/02/03/08).

## 1. Color — four-layer system

### Layer 1 · Neutral foundation (light / dark via `prefers-color-scheme`)
| Token | Light | Dark | Role |
|---|---|---|---|
| `--color-canvas` | `#FAFAF8` | `#0E1116` | app background |
| `--color-surface` | `#FFFFFF` | `#1A1F27` | cards, sheets |
| `--color-sunken` | `#F1F2F0` | `#10141A` | inputs, wells, tab bar |
| `--color-stroke` | `#E5E7E4` | `#262C36` | hairlines, borders |
| `--color-ink` | `#111827` | `#F8FAFC` | headings, key values |
| `--color-body` | `#374151` | `#C7CDD6` | body copy |
| `--color-muted` | `#64748B` | `#8B93A1` | metadata only (≥4.5:1 verified on canvas) |

Rules: dark steps +4–6% lightness per elevation (CLR-04); dark is user-opt-in via Profile → Appearance (Light/Dark/System), light is default; one gray family only — **slate-tinted**, never neutral-* (kills the two-family split).

### Layer 2 · Brand ramp (orange, single hue)
| Token | Hex | Use |
|---|---|---|
| `--color-brand-100` | `#FFEDD5` | tint fills, selected backgrounds |
| `--color-brand-300` | `#FDBA74` | progress, decorative |
| `--color-brand-500` | `#F97316` | accent fill **with ink text** (6.06:1), badges |
| `--color-brand-600` | `#EA580C` | icons/large-text accents (≥3:1 non-text) |
| `--color-brand-700` | `#C2410C` | **filled CTA bg with white text (5.14:1)**, text links (CLR-05 compliant) |
| `--color-brand-800` | `#9A3412` | pressed CTA |

Never white-on-orange-500/600 (fails AA). Never orange as body text below 700.

### Layer 3 · Semantic
| Token | Light | Use |
|---|---|---|
| `--color-error` | `#DC2626` / fill `#B91C1C` | destructive & errors ONLY (never unread badges — CLR-06) |
| `--color-success` | `#15803D` | confirmations, "going" state |
| `--color-warning` | `#B45309` | capacity almost full |
| `--color-info` | `#1D4ED8` | neutral notifications, unread badges |

Unread badges = `info` everywhere (one meaning, one color).

### Layer 4 · Dynamic theming
All tokens live in `:root` in `index.css @theme`. **Light is the normal mode.** Dark is opt-in through a three-way control (Profile → Appearance): `ggi_theme` localStorage key + `<html data-theme>` = `light` (default) / `dark` / `system` (follows OS via media query). `index.html` bootstraps the mode before first paint and keeps `<meta name="theme-color">` in sync. Components never hardcode hex (CLR-08). OKLCH-compatible structure for future rebrands.

## 1b. Voice & shape (v2 "Playful Whistle" pass)
- **De-boxed surfaces:** no `border border-stroke` card grids. Depth comes from `shadow-soft` / `shadow-float` on translucent `bg-surface/85`, tinted washes (`bg-brand-100`, `bg-danger/5`), and the ambient body gradient (`body::before`, three soft orange/amber radials). Cards sit *on* the wash; the page itself carries color.
- **Shape language:** circles + pills. Buttons, chips, selects, inputs, segmented controls = `rounded-full`. Cards = `rounded-3xl`. Hero = `rounded-[2rem]`. Date badges = tilted (`rotate-[-3deg]`) brand-100 tiles with month/day.
- **Motion (all reduced-motion-safe):** `pop-in` (spring overshoot) for heroes/empty states, `rise-in` with `animate-delay-100…400` staggers for lists/rows, `float` for idle icons, `grow-bar` for capacity meters, `press` class = springy 0.96 active scale. Bottom nav = floating pill dock (`fixed`, `shadow-float`, active pill `bg-brand-100`) — hidden on focused tasks and the mobile event-detail overlay.

## 2. Typography (TYP-01…06)
- Family: `Plus Jakarta Sans`, weights 400/500/600/700/800.
- Scale (only these): `12 / 14 / 16 / 18 / 20 / 24 / 30` px. **No 9/10/15px.**
- Body & inputs: **16px minimum** (kills iOS zoom, ERG-13).
- Labels ≥14px; functional metadata ≥12px; timestamps/counts get `tabular-nums` (TYP-06).
- Headers: tracking −2.5% (`tracking-tight`), line-height 1.15.
- Scannability (SCN): titles/labels hard-left; counts/timestamps/status hard-right; zero centered list metadata.

## 3. Space & shape (ERG-10/14)
- Spacing: 4/8 grid only (4, 8, 12, 16, 24, 32, 48).
- Radii: controls & inputs `12px` (`rounded-xl`), cards `16px` (`rounded-2xl`), chips/avatars `full`. Nothing else.
- Borders over shadows: hairline `stroke` + surface contrast; soft shadow `0 1px 3px rgb(17 24 39 / 0.06)` allowed on light only; no glows (CLR-09).
- Grouping: whitespace + hairlines first; **no card-in-card** (ERG-06).

## 4. Touch & layout (ERG)
- **Every interactive target ≥44×44px.** Visual icons may be 20–24px inside padded 44px hit areas.
- Bottom nav: 5 tabs, labels 12px, active = brand-700 + filled icon.
- Bottom nav hides during focused tasks (DM thread, Admin, event detail overlay) — ERG-04.
- `100dvh` + `env(safe-area-inset-*)` on every fixed element; `.top-safe/.pt-safe/.pb-safe` all defined (fixes the dead `top-safe` class).
- Focused-task CTA is bottom-anchored in thumb zone (ERG-09).

## 5. States (STA/FND-03)
- **Banned app-wide: `alert()`, `confirm()`, `prompt()`.** All feedback inline or toast.
- Buttons: default / hover / `active:scale-[0.98]` + darker fill / `focus-visible` ring brand-300 / disabled 40% opacity / async = spinner swap, keep width.
- Inputs: focus ring brand, error = red border + inline message + one-shot shake (never color alone — STA-07).
- Loading = layout-matched skeletons (never blocking spinners): cards → card skeletons, bubbles → bubble skeletons.
- Empty states name the next action; only affordances that exist (FND-01). Error states offer Retry (FND-03).
- Destructive = two-step inline confirm + undo toast where feasible (STA-08).

## 6. Motion (MOT)
- Entrances: 220ms `cubic-bezier(0.22, 1, 0.36, 1)`; sheets rise 24px + scrim; no linear easing.
- Haptics: only on DM arrival (keep existing `navigator.vibrate(200)`).
- **Global `prefers-reduced-motion: reduce` kill-switch in index.css** (MOT-09); gate smooth-scroll behind matchMedia.

## 7. Component contracts
- **Header:** sticky, `pt-safe`, 64px, `border-b stroke`, title 20px ink hard-left, one action slot right. Identical on all 5 tab screens (COH-02).
- **Event card:** surface, radius 16, date chip (brand-100 bg, brand-700 text), title 16 ink, meta rows with 16px icons, footer count right-aligned 12px tabular-nums. Register CTA bottom-right or full-width in detail.
- **CTA button:** 44px min, radius 12, brand-700 fill, white 16px semibold, pressed brand-800.
- **Chat bubble:** own = brand-100 bg + ink text, right; other = sunken bg + body text, left; 16px text; timestamp 12px muted tabular.
- **Bottom nav:** sunken bg, top hairline, `pb-safe`; icons 24px, labels 12px; active brand-700.
- **Toasts:** top-safe, surface bg, stroke, 12px radius, auto-dismiss 4s, tap-through action.
- **Terminology:** "Chat" (group), "Messages" (DMs), "Events" (board), "Register" (join event), "View Events" (from Dashboard) — one concept, one name (COH-04).

## 8. Compliance commitments (CMP)
- Profile hosts: Delete Account (two-step inline confirm → backend `deleteAccount`), Privacy Policy, Terms, Support links.
- Login gets `autoComplete` username/current-password/new-password; session persists in localStorage with logout clearing it.

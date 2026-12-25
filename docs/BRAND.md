# GovernmentAffairs.io Brand System

Distilled from the official brand guide. The full slide-format guide is
vendored at [docs/brand-guide.html](brand-guide.html); the live copy is at
https://www.governmentaffairs.io/brand-guide.html. If they ever disagree,
the live guide wins — re-vendor it here.

## Core message

> **Find the path to the people who shape policy.**

- **Purpose:** make complex political and relationship data useful at the
  moment a team needs to reach a decision-maker.
- **Promise:** reveal who matters, who can connect you, and where the next
  conversation can happen.
- **Personality:** informed, direct, discreet, institutional, practical,
  confident — never flashy or speculative.

## Color system

| Name | Hex | Role |
|---|---|---|
| Capitol Navy | `#14253D` | Primary / authority (headings, GA mark, dark-mode sidebar) |
| Signal Blue | `#078ACB` | Actions and pathways (buttons, links, active nav tint) |
| Paper | `#F7F6F2` | Editorial/marketing reading surfaces |
| Stone | `#E9ECEC` | Secondary surfaces, borders |
| Civic Red | `#A53B39` | Reserved editorial accent — never primary CTAs |

## Typography

**Source Sans 3** is the primary and only brand typeface (weights 400, 500,
650, 700, 800).

- **Headlines:** 650 weight, −4% letter spacing, sentence case.
- **Subheads:** 700 weight, short useful labels.
- **Body:** 400–500, 16px minimum, 1.5–1.7 line height.
- **Eyebrow/kicker:** 800 weight, uppercase, tracked (≈0.18em).
- Email exception: clients don't load webfonts — use the system sans stack,
  keep the weight/tracking hierarchy.

## Logo system

- **Lockup:** GA mark + "GovernmentAffairs.io" wordmark, Source Sans 3
  ExtraBold/800. The ".co" renders in Signal Blue.
- **GA mark ("Dome", Sep 2026):** a navy rounded tile (corner radius 22%)
  holding a round geometric G and an arched A whose top echoes the Capitol
  dome, drawn as uniform white strokes. On dark backgrounds it inverts: white
  tile, navy glyph. Source of truth: `client/src/components/ga-mark.tsx`
  (`<GaMark />` flips automatically in dark mode) and
  `client/public/favicon.svg`. The earlier typeset "GA" square is retired.
- **Clear space:** at least half the GA mark's width on every side.
- **Minimum size:** full lockup 180px digital; mark alone 28px (favicons are
  the accepted exception).
- **Never:** stretch, recolor individual letters, add effects, or place over
  busy imagery.

## Interface language

- **App shell ("Fresh", Sep 2026; contrast pass Nov 2026):** light mode uses
  a cool Stone-gray canvas (`#EDF1F5`) so white cards with visible borders
  and soft navy-tinted shadows read as cards; a white sidebar with navy text
  and a pale Signal Blue tint for the active item. Dark mode: a deep navy
  canvas with lifted navy cards (never gray cards on navy). Card vs. canvas
  must stay clearly apart in both themes (contrast ratio ≥ 1.1). Dialogs,
  sheets and toasts are `bg-card`, not the canvas. Tokens live in
  `client/src/index.css`.
- **Page anatomy:** every page uses `<PageShell>` + `<PageHeader>`
  (`client/src/components/page-header.tsx`): Signal Blue eyebrow naming the
  sidebar section (Monitor / Reach / Legislation / Clients / Settings), a
  650–700 weight title, one plain sentence of description, actions on the
  right, and optional `stats` chips for the page's headline numbers (never
  zeros while loading). Two looks (direction C, Andrew, Nov 2026):
  - **Work pages** use `variant="band"`: a compact Capitol Navy band like
    Today's, with its 3D icon (`icon=`) at the right. Should I be worried?,
    News, Press, Markets, Cards, Bills, Staff Directory, Contacts, Members
    of Congress, Power Search, Hearings.
  - **Reference and account pages** use the default look: title on the
    canvas, 3D icon on a raised white tile. Sources, Help, Research
    Projects, Client Portals, Bill Mapping; Settings and Security have no
    icon. Detail pages (an answer, a staffer) don't take an icon either.
  - **Strategy** has its own frame (Dec 2026,
    `components/strategy-map/strategy-frame.tsx`): a navy header that holds
    the objective and one row of tool tabs, on a warm white canvas
    (`.ga-strategy`), with Georgia (`.ga-serif`) for its few large headings
    only. Routes are teal A, blue B and rust C, each always shown with its
    letter and its own line style, never by color alone.
  - Today's greeting band stays the tallest and the only one with the
    greeting and weather. No serif, no gradient text.
- **Section headers and empty states:** `<SectionHeader>` (bold label,
  count chip, one muted line, actions) for blocks within a page;
  `<EmptyState>` (`components/empty-state.tsx`) for a page that has loaded
  and is really empty: 3D icon at 80–96px, a title saying what the page will
  hold, one line on why it matters, the action, and a faint outline of the
  filled page. Small "no matches" states for a search or filter stay small.
- **Navigation (Sep 2026, v5):** top bar = News · Press · Markets ·
  Should I be worried? (icon above label), search, Research assistant.
  Icon rail = Today | People ▸ (Contacts, Staff Directory, Members of
  Congress, Power Search, Client Portals), Strategy, Research | Bills ▸,
  Hearings | Knowledge, with Settings ▸ and the account menu at the bottom.
  "Should I be worried?" items are questions/answers — never call them
  "briefs" in the UI. Source: `app-nav.tsx`, `top-bar-links.tsx`.
- **Color:** Capitol Navy marks where the work happens: the Today greeting
  banner (the hero), the "Should I be worried?" ask box (white input, Signal
  Blue button), and the compact header band on work pages. Navy panels share
  the `.ga-band` style in `index.css` (solid navy in light mode; a brighter
  navy gradient with a hairline ring in dark mode so it stands off the
  canvas). Reference pages, cards and content stay white.
- **Today (`/dashboard`)** is the home page: the Morning Brief is the page
  body, with a right rail (At a glance and others,
  `components/today/today-rail.tsx`) and Prediction markets in a row across
  the bottom. `/morning-brief` redirects.
- **Use the room:** pages run wide with side padding that grows with the screen (`PageShell`: 40–80px sides, 1600px cap);
  split wide content into columns (Morning Brief: priorities | watch list;
  brief page: brief | sources) rather than centering a narrow column.
  `width="narrow"` is only for forms.
- **Color discipline:** red/destructive only for errors and destructive
  actions. Relevance scores and "new update" notices use the Signal Blue
  tint (`bg-primary/10 text-primary`), never alarm red. Concern levels are
  the one exception: Low (emerald) / Worth watching (amber) / Act now
  (Civic Red).
- **Voice in UI:** no "AI-powered"/"AI Chat" labels — name the outcome
  ("Research assistant", "Discover connections").
- **Radius:** 3–6px — avoid soft, inflated card shapes.
- **Spacing:** 8px base rhythm, generous section spacing.
- **Icons:** simple outlined icons at 16, 20, or 24px inside controls and
  lists. Glossy 3D icons (`<Icon3D>`, `client/public/icons/3d`) for the big
  moments: page headers (56–72px), empty states (80–96px), Today's
  shortcuts, the Strategy tool tabs, and the nav rail and top bar.
- **Buttons:** primary = Capitol Navy; pathway/action = Signal Blue;
  secondary = navy outline. Primary CTA is "Book a demo".
- Prioritize hierarchy, useful contrast, and fast scanning over novelty.

## Photography & imagery

- **Use:** authentic briefings, staff collaboration, government architecture,
  events, relationship-building moments. Natural editorial treatment,
  restrained color, documentary lighting.
- **Avoid:** abstract AI imagery, glowing orbs, fake dashboards, staged
  handshakes, flags as decoration, partisan symbolism.
- The 9-image "connection scenario" library (reception, roundtable, corridor,
  hotel lobby, casual bar, coffee, capitol office, conference hallway,
  baseball) downloads from the live guide; the login page uses five of them
  from `client/public/login/`.

## Voice & messaging

- Lead with practical outcomes; use confident verbs: **find, connect, map,
  monitor, brief, reach**.
- No vague AI claims, political hype, fear-based urgency, or unprovable
  superlatives ("revolutionary", "game-changing").
- Message hierarchy: **headline** = the human outcome → **support** = how
  aggregated data makes it possible → **CTA** = the next concrete step.

## Asset locations

- In this repo: `client/public/favicon.svg` + `favicon.png` (GA mark),
  `client/public/government-affairs-logo.svg` (lockup),
  `client/public/login/*.jpg` (sign-in imagery).
- On the live site (V0 project): `/government-affairs-logo.png|.svg`,
  `/government-affairs-mark.svg`, `/icon.svg`, `/icon-light-32x32.png`,
  `/apple-icon.png`, `/connection-image-*.png`, `/capitol-hero-backdrop.png`.
- Branded email layout: `renderBrandedEmail()` in
  `server/services/email-service.ts` — use it for all outgoing email.

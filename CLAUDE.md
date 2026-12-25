# Government Affairs Intelligence — Engineering Reference

## Business Model
Government affairs / legislative intelligence platform for lobbying firms and
in-house teams. Monitors Congress, staffers, regulatory activity, and political
trading signals. The two flagship jobs:
1. **"Should I be worried?"** — a client sees a scary headline; the lobbyist
   answers in minutes with a calm, cited brief (Decision Briefs + Morning Brief).
2. **"Build the path"** — find the route to a legislator through staffers,
   shared history, and events (directory + future path-builder).

Tenancy naming (important): `clients` = the lobbying FIRM (SaaS licensee);
`client_users` = firm staff; `customers` = the firm's targets/end-clients;
`client_portals` = external client-facing portals; `client_profiles` = 1:1 with
`clients`, drives Morning Brief scoring (industries, watchlistTopics,
relevantAgencies, relevantCommittees).

## Domains & Hosting (current as of 2026-09-24)
| Surface | URL | Host |
|---|---|---|
| Marketing landing (V0-built, separate codebase) | governmentaffairs.io (+ www) | Vercel project `government-affairs` (team `podlogix`) |
| The app (this repo: frontend + Express API together) | app.governmentaffairs.io | **Render** web service `gov-affairs-app` |

- **Domain migration .co → .io is COMPLETE (2026-09-24).** `governmentaffairs.co`
  and `www.governmentaffairs.co` sit on the same Vercel project as permanent
  (308) redirects to their `.io` equivalents. `app.governmentaffairs.co` still
  resolves to Render too, but all code, email (Resend sender
  `no-reply@governmentaffairs.io`) and links target `.io`. LinkedIn OAuth's
  redirect_uri is built from the live request host, not hardcoded.
- **One landing project only.** V0 publishes to Vercel project
  `government-affairs` (id `prj_i5KERafBo3fOwHs3bxOmXcRVNd7K`, preview URL
  govaffairs.vercel.app), and the real domains live on that same project, so
  V0 "Publish" goes straight to production. The duplicate `v0-project` was
  deleted 2026-09-24 after a V0 edit landed there instead of on the live
  domain — if landing edits "don't show up", first check which project V0
  published to vs. which project holds `governmentaffairs.io`.
- Moving a domain between Vercel projects fails with 409 while another domain
  on the source project redirects to it: move the redirecting domains first,
  then re-set the redirect (`vercel api /v9/projects/<p>/domains/<d> -X PATCH
  -f redirect=<target> -F redirectStatusCode=308`). Domain changes are blocked
  for Claude by the auto-mode classifier — hand Andrew the commands. When
  giving `www.` commands, use `W=www; … $W.governmentaffairs.io` — the chat
  UI turns bare `www.` addresses into markdown links on copy.
- **The old Hostinger VPS (187.77.217.123) and the old Vercel app project are
  RETIRED/DELETED.** Do not reference them.
- Render auto-deploys on push to `main` (~3 min). Blueprint: `render.yaml`.
  Deploy guide: `RENDER_DEPLOY.md`.
- DNS is at GoDaddy. `app` CNAME → `gov-affairs-app.onrender.com` (both the
  `.io` and `.co` zones).
- Landing-page changes happen in V0 (chat), not this repo. Its "Log in" buttons
  point at app.governmentaffairs.io/login; "Book a demo" →
  calendly.com/smartloads/gov-affairs-demo. The homepage video section was
  removed (it was an empty placeholder); plan is a click-to-open modal from
  "See how it works" + a shareable /demo page once the demo video exists.

## Stack
- Frontend: React 18 + Vite + TypeScript + Tailwind + shadcn (client/)
- Backend: Express (server/), bundled to dist/index.mjs by script/build.ts;
  `npm start` runs dist/index.cjs. One service serves API + built frontend.
- DB: Supabase Postgres `wogcfejomgyjgbaosdyg`, Drizzle ORM (shared/schema.ts)
- **DATABASE_URL must be the Session-pooler URL**
  (`postgres.wogcfejomgyjgbaosdyg@aws-0-us-west-2.pooler.supabase.com:5432`).
  The direct `db.<ref>.supabase.co` host is IPv6-only and UNREACHABLE from
  Render (ENETUNREACH).
- Auth: email/password (bcrypt) + Postgres-backed sessions (`app_sessions`).
  Replit OIDC is dead code. Sessions require `SESSION_SECRET`.

## AI Providers (server/services/ai-providers.ts is the single source of truth)
- **Anthropic is primary** (`AI_INTEGRATIONS_ANTHROPIC_API_KEY`), model
  constant `claude-sonnet-4-6` — powers Morning Brief ranking, Decision
  Briefs, and chat.
- **Perplexity `sonar`** (`PERPLEXITY_API_KEY`) — web-grounded research paths.
- **Parallel.ai** (`PARALLEL_API_KEY`) — Decision Brief source extract/search
  (~$85 credit as of Aug 2026).
- OpenAI/Gemini optional fallbacks. **Never set `*_BASE_URL` vars to the old
  Replit `localhost:1106/modelfarm` sidecar** — leave BASE_URLs unset.
- Startup preflight logs provider status: grep Render logs for
  `[ai-providers]`. `NOT CONFIGURED` lines name missing keys exactly.
- Chat provider order: anthropic → openai → gemini (routes.ts /api/research/chat).

## Feature State (post Aug-11 marathon, PRs #1–#14)
Working end-to-end:
- **Morning Brief** (`/morning-brief`, dashboard hero): ranks last-48h news +
  gov press releases per client profile via one compact Claude call
  (index-based output, ≤15 items, max_tokens 2000 — do NOT revert to
  UUID-echo format; long outputs die at Render's ~100s proxy timeout and the
  UI skeleton spins forever). Requires a `client_profiles` row per firm.
  Time-aware header (Morning/Afternoon/Evening Brief).
- **Grounded AI chat** (global sheet): tool-use loop in
  server/services/grounded-chat.ts with `search_staff_directory` against
  `legistorm_staffers` (16.7k current staffers, emails for ~94%). Staffer
  cards show Email (mailto) + LinkedIn-search actions. linkedin_url column is
  0% populated — don't promise stored profiles. Inline name-links were
  removed (dead /network?search routes — /network ignores the param).
- **Assistant → Strategy**: "Add to your strategy" under every assistant reply
  (components/add-to-strategy.tsx; filled button on /strategy) saves picked
  staffers (`entityType: "staffer"`, entityId = legistormId, deduped) and the
  answer (`entityType: "plan"`, full markdown in `notes`) to `strategy_cards`
  in Identify. The model itself never writes. On /strategy the chat sends the
  current board and its targets as `context` (lib/strategy.ts). Path Finder's
  numbered steps are a separate Perplexity call, on screen only until added.
- **Strategy Map** (`/strategy`, the default view; other tools at
  `/strategy?view=pipeline|path-finder|bill-influence|access-map|power-grid`):
  objective → three routes with evidence → "Save route to pipeline", which
  writes one `plan` card only after a confirm dialog. `POST /api/strategy/map`
  → server/services/strategy-map-service.ts: rules only, **no model call**.
  Reads bills (Congress.gov + GovInfo), committee meetings, stored agency
  releases and the firm's own contacts; a failed source shows "unavailable",
  never "nothing found". `screenObjective` (shared/strategy-map.ts) refuses
  CUI/classified/operational text in the browser and again on the server; only
  topic words go to outside sources. **LegiStorm data is not used here**:
  `STAFF_HISTORY` stays off until retention and redisplay rights are confirmed,
  and then needs a snapshot date and an official current-role check.
  The objective, answer, slow requests and errors live in
  `components/strategy-map/map-store.ts` (memory only, one entry per person +
  firm), **not in the page**: page state is wiped whenever the route changes. A
  full reload still clears it. The example map opens only on request.
  **Offices to contact** (introduction and release goals): `map.contacts` from
  `server/services/office-directory.ts`, which reads the House Clerk's
  MemberData.xml, House.gov's office list and Senate.gov's contact + committee
  XML (6h memory cache, ≤ 3-day-old copy on failure). None of that is
  Congress.gov, so names, phones and contact pages survive a Congress.gov
  outage. Topic → committee is a fixed keyword list from House Rule X / Senate
  Rule XXV (`shared/topic-committees.ts`; codes only, never people's names).
  Chair + ranking member of both committees, then bill sponsors; no staff.
  House names are hidden when the Clerk's file is for another Congress. After
  an edit the old results are hidden behind "Map my new objective".
- **Casework** (same page; `shared/casework.ts`): an objective about one
  person's own case ("help me with a veterans' disability claim") is caught in
  the browser before any lookup. Its words are never sent or savable; the
  server also refuses them (422). The page asks for a state or ZIP (the ZIP
  becomes a state in the browser), then `POST /api/strategy/casework-offices`
  `{state, memberId?}` → `server/services/casework-offices.ts`: current members
  from Congress.gov plus the "Help with a Federal Agency" link read from each
  office's own house.gov/senate.gov home page (cached 24h). Never guess a House
  district from a ZIP: one-seat states resolve, others link to House.gov and let
  the person pick. Policy goals about claims still map as usual.
- **Viewing as a firm**: `forgetFirmData()` (lib/firm-cache.ts) must run on
  every firm switch; queries never go stale, so the last firm's data would show.
- **Decision Briefs** (/briefs): paste URLs → Parallel extract → Claude brief
  → magic-link public share. Exercised and working.
- **"Should I be worried?"** (ask box on dashboard + /briefs; "Should I be
  worried?" button on Morning Brief items): `POST /api/briefs/ask` →
  `server/services/ask-service.ts` plans (one small Claude call) → Congress.gov
  bill data + stored `government_press_releases` + Parallel **v1** web search
  (`webSearch()`; the older v1beta search/extract calls still serve the brief
  pipeline) → ≤6 sources saved with pre-filled content/excerpts →
  `generateBrief()`. Sources that already carry `extracted_content` skip
  Extract. Every brief now has an optional `bottomLine {level: low|watch|act,
  answer}` (calm, calibrated). Capped at 40 briefs/firm/24h. A brief with no
  sources re-runs discovery on "Try again"; a "generating" run older than
  5 min is treated as dead (deploy restarts). Grep Render logs for `[ask]`.
  Not yet covered: state bills (would spend LegiScan queries).
- **Firm onboarding** (`/onboarding`, full-screen; migration
  `migrations/0003_firm_onboarding.sql`): welcome → Your practice (role,
  policy areas → `industries`, specific issues → `watchlistTopics`,
  agencies stored as short labels VA/HHS/CMS… so `agencySlugsFor` and
  `AGENCY_ALIASES` both resolve them, committees, `states`) → How you work
  (trigger moments, weather, markets, AI comfort → `client_profiles.onboarding`
  jsonb) → Your clients (`firm_clients`, 4 layers each: who/business,
  goals·relationship·friction, proactive + "what not to say" (`avoid`) +
  client AI comfort, sharing portal/direct/mix) → Review → "building your
  dashboard" animation that narrates `POST /api/onboarding/complete` (folds
  client industries in, rescoring 14 days of news, counts releases, creates
  portals **switched off** — a live portal is public and names the client).
  Questions live in `shared/onboarding.ts`; every question must change
  something (no decorative questions). Free-text client answers have a
  "Writing help" menu (draft/polish/shorter/longer → `POST
  /api/onboarding/assist`, 40/user/hour, drafts leave [blanks] rather than
  invent facts). Effects: weather "rarely" hides only the alerts card (the
  banner D.C. forecast always shows), markets hide unless "yes"; morning-brief ranking prompt gets
  represented clients + triggers; Weather watch "your states" includes
  profile states; ask box "About: <client>" sends `firmClientId` → client
  context incl. `LANGUAGE TO AVOID` (hard rule in brief-service); proactive
  "yes" clients get "Get ahead of it" chips. A firm with no profile is
  redirected to /onboarding from Today; profiled-but-never-onboarded firms
  get an invite card. Edit anytime: Settings → Your practice, People → Your
  Clients. `firm_clients` has RLS enabled (app connects as owner).
- **Weather watch** (Today page, top of the right rail): `GET /api/weather-watch`
  → `server/services/weather-watch.ts`. Free official sources, no key: NWS
  active alerts (api.weather.gov — needs a User-Agent), NHC CurrentStorms.json,
  OpenFEMA DisasterDeclarationsSummaries (last 14 days), plus a D.C. strip:
  NWS forecast for the Capitol (gridpoints/LWX/98,71 — hardcoded; re-derive
  via /points/38.8899,-77.0091 if NWS ever moves the grid) and OPM's D.C.
  federal operating status (opm.gov/json/operatingstatus.json). If an
  AccuWeather key is set on Render (ACCUWEATHER_API_KEY or a common variant —
  startup log `[weather-watch] AccuWeather: configured via …`), the D.C.
  strip uses AccuWeather's 5-day forecast + headline instead, falling back to
  NWS on any error; AccuWeather terms require linked attribution wherever
  their data shows (card footer). Never log AccuWeather URLs (key is in the
  query string). 20-min in-memory
  cache; a failed source falls back to the last good copy. Items: D.C.
  weather (votes/hearings/fly-ins), tropical warnings on U.S. land, FEMA
  DR/EM/FM declarations, other severe land alerts (routine river/coastal
  floods excluded). "Your states" = tracked state-bill jurisdictions +
  contacts' states. Impact lines are fixed rules — no model call. AccuWeather
  was evaluated (developer API: Prime $250/mo is the cheapest tier with
  alerts + tropical; logo attribution required on every screen) — deferred.
- **Prediction markets** (dashboard + /predictions): Kalshi elections API.
  `ensureMarketsCache()` = ONE nested-events crawl (with_nested_markets=true,
  ~8 requests / 5-min cache) serving ALL category tabs; activity-sorted
  (volume_24h*3 + volume + open_interest). Do NOT reintroduce per-event
  crawls (429 storms) or exact-match UI categories (see CATEGORY_ALIASES:
  "Tech"→"Science and Technology", "Culture"→"Entertainment"+"Social").
- **Dig deeper** (brief page) → `POST /api/briefs/:id/deeper` →
  server/services/deeper-service.ts: one Parallel **Responses API** call
  (medium effort, ~1–2¢) with free `data_sources` pubmed, clinical_trials,
  cms_coverage, chembl (retries without them on 422); result stored at
  `briefs.content.deeper` via jsonb_set (regenerating a brief clears it);
  30/firm/day. **Look them up** (client editor) → `POST
  /api/firm-clients/lookup`: low-effort Responses call with a JSON schema
  (business, policy areas from POLICY_AREAS, HQ, website); Parallel's
  company-data index partners (Crunchbase etc.) apply by default; nothing
  saved server-side; 60/firm/day. Our Search/Extract calls don't use
  connectors.
- **Organization profiles** (Contacts: click the organization, or the ⋯
  menu) → `GET/POST /api/org-profile` → server/services/org-profile-service.ts:
  Parallel Responses (medium, ~2¢) with a JSON schema — summary, kind
  (company / association / congressional office / committee / agency…),
  HQ, size, leaders, lobbying & policy activity, recent developments with
  URLs, policy areas. Cached in `org_profiles` (migration 0005) by
  normalized name, shared across firms; GET reads cache free, POST
  researches/refreshes (40 new/firm/day).
- **Topic cards** (rail "Cards", /cards; migration 0006 `topic_cards` +
  `card_replies`): "Make a card" on any answer → one Claude call condenses
  the brief (level, what to know, 3 talking points, pros, cons, sources;
  never-say rules apply) → editor with live phone preview → Share gives a
  private link `/card/<token>` (public page, phone-first, Meeting mode swipe,
  installable via manifest.webmanifest, offline copy via /card/sw.js scoped
  to /card/). Stop sharing kills the link; re-sharing issues a new token.
  Clients reply "Got it" / "I have a question" (5/card/visitor/hour) →
  emailed to the card's author and shown on Today ("Client replies").
- **Polymarket** (Markets page source switch, remembered per browser):
  `GET /api/polymarket/markets?category=` → server/services/polymarket-api.ts,
  free public Gamma API (no key), 5-min cache per tag, normalized to the
  Kalshi market shape (yes/no only, ≤6 outcomes per multi-candidate event,
  "…?" titles filled in). Not via Parallel's paid connector.
- **Media Directory** (`/media`, People menu; shared/media-directory.ts +
  server/services/media-directory.ts; `POST /api/media/search`): names come
  from two places: 19 hand-checked national broadcasters (`BROADCASTERS`,
  below) and the bylines on the firm's OWN `news_articles`
  (nine allowlisted outlets, link must be on the outlet's own site, last 180
  days, 10-min cache per firm; no table, no model call, nothing typed is sent
  to a news site). Opinion, staff, wire-desk, photographer and official-essay
  bylines are dropped; "Associated Press"/"Reuters" makes the wire the
  employer. `BROADCASTERS` is a short hand-checked list: every entry needs an
  official role page AND a dated program, so re-check it and bump
  `MEDIA_CHECKED` when it ages. Show only name, outlet,
  sections filed in (from the outlet's own web addresses), headline, date,
  link, and the outlet's public contact page. Never add personal contact details, scores, or political lean.
  Strategy Map: "Which reporters cover…" is its own goal (`media`); other
  maps carry `reporters` in a side panel that is never saved with a route.
  Research projects have "Find reporters". Search words travel in the history
  entry (`openMedia`), never the address.
- **State Map** (`/states`, Bills menu; server/services/state-map.ts): U.S.
  map (shapes pre-built into client/public/maps/us-states.json by
  script/us-map) with views Your work / Senate delegation / Disasters (12 mo)
  / Alerts now / Hill staff; click a state for delegation w/ portraits, the
  firm's bills + contacts there, Hill staff link (`/staffers?state=XX`), FEMA
  declarations (OpenFEMA **FemaWebDisasterDeclarations** — one row per
  declaration; the per-county Summaries feed took 12–16s and timed out on
  Render) and Weather watch alerts. No LegiScan calls.
- **AI Affairs** (`/ai-affairs`, own rail item, 3D icon "ai"; migration
  `0014_ai_affairs.sql` → `ai_policy_bills`, `ai_policy_sync`;
  server/services/ai-affairs.ts): weekly (Render only, logs `[ai-affairs]`)
  LegiScan `getSearch state=ALL "artificial intelligence"` ≤ 40 pages (≤ 40
  queries/run), kept only when the title is about AI (LegiScan relevance is
  relative — useless as a filter); federal non-title hits are checked against
  Congress.gov's official title/subjects; `SYNC_VERSION` bump re-runs; federal
  sponsors/co-sponsors + stage from Congress.gov, re-read when change_hash
  moves. Stage = heuristics on last action (`stageFromAction`). Members tab =
  **AI engagement score** 1–100 from AI bills sponsored/co-sponsored, weighted
  toward sponsoring (Andrew, Dec 2026: co-sponsorship points capped at 15)
  (Andrew chose "engagement", not "understanding" — nothing public measures
  understanding; keep the method text shown). "Find recent AI coverage" =
  SearchAPI google_news on click (24h cache, 30/firm/day). Routes return
  `{notReady:true}` until the migration exists. UI keeps the word "AI" here
  (AI-regulation exception to the SI rule; Andrew, Dec 2026).
- **Admin → Clients → Delete** removes the firm and every row with its
  `client_id` (tables found at run time, referenced tables last) plus rows
  keyed by its briefs/contacts/portals, in one transaction; asks for the
  firm's name first. User logins stay.
- **Email** via `RESEND_API_KEY` (+ optional `RESEND_FROM_EMAIL`, default
  no-reply@governmentaffairs.io). Password reset works. The old Replit
  connector email path is deleted.
- **State bill tracking (LegiScan)**: Bills page has a Federal / State toggle.
  State bills live in `tracked_bills` with `jurisdiction` = state code,
  `congress = 0`, `billType = "state"`, `billNumber = legiscan bill_id`; label/
  URL helpers in `shared/bill-label.ts`. Client: `server/services/legiscan-api.ts`
  — every call counted in `legiscan_usage`, refused past
  `LEGISCAN_MONTHLY_BUDGET` (default 9,000; free tier is 10,000/mo). Alerts
  (bill-alert-service, every 6h) do one `getMasterListRaw` per tracked
  session and `getBill` only for bills whose `change_hash` moved. Honor the
  LegiScan survey declarations (see memory `legiscan-api-terms`): CC BY 4.0
  attribution wherever the data shows (`LEGISCAN_ATTRIBUTION`), serve users
  from our DB, calls only from Render. Don't call LegiScan from a laptop.
- **Security (PR #7)**: morning-brief IDOR fixed (client-scope check);
  first-login super-admin auto-promotion removed; demo seeder gated out of
  production. Note: ~300 routes exist; only ~170 call getClientId — a full
  authz audit is still open backlog.

## Known Issues / Backlog (prioritized)
1. ~~**Phase 1 flagship**: "Should I be worried?" box~~ — shipped (see
   Feature State). Next: state-bill discovery, and tune source mix from
   real usage (`[ask]` log lines show counts per source kind).
2. **Path Builder** (marketing hero promises it): co-tenure graph from
   `legistorm_staffers.positions` JSONB (person/office/date tuples) + BFS
   from known contacts to target office; `findSchedulerForMember()` in
   legistorm-service.ts exists unused ("who books the meeting").
3. **Staleness**: weekly LegiStorm refresh is wired in
   (server/services/legistorm-scheduler.ts: Sunday 3 a.m. ET incremental +
   retired pass, nightly catch-up when >8 days behind, Render only, logs
   `[legistorm]`). **The LegiStorm API subscription has EXPIRED** (Andrew,
   2026-11-29). `legistorm_staffers` (16,753 rows, last synced 2026-03-24) is
   the saved copy until he renews; never delete or bulk-overwrite it. Until
   then the scheduler logs one rejected (401) request a week, which is
   harmless. After renewal: update LEGISTORM_API_KEY on Render, and the next
   night catches up.
4. Chat: add `search_bills` (Congress.gov) as second tool; possibly
   press-release search.
5. `client_profiles` is per-FIRM not per-end-client — schema change needed
   before per-client briefs.
6. ~~Bill tracking never alerts~~ — fixed (PR #20: bill-alert-service emails
   `ALERT_EMAIL` every 6h). Alerts still go to one address, not per-firm users.
7. File uploads dead (Replit object storage; route registration commented out).
8. Off-thesis modules dilute demos: sports, marketing intel, influencers,
   social, rank tracking, local-gov, Miro. Candidates to feature-flag/hide.
9. Orphan pages not in sidebar: /ai-agent, /staffer-intelligence.
   Help Center (/kb, rail "Help") = kb_articles scope "client" (published);
   scope "owner" = admin-only. Starter articles live in
   server/services/help-docs.ts and are inserted once when no client-scope
   article exists — edit them at /admin/kb afterwards, and keep them true
   when features change. Link to one with /kb?a=<slug>.
   Team invites (migration 0004, `firm_invites`, server/services/team-service.ts):
   Settings → Team. Firm admins invite by email (token stored as SHA-256,
   single use, 7 days, 25/firm/day), resend/cancel, change roles, remove
   members (never the last admin). Public /accept-invite creates the account
   with the invited email and signs in; an existing passworded account must
   be signed in to accept; one firm per user. Invite links use a fixed host
   (never the raw Host header).
10. tsc has ~296 pre-existing errors in legacy pages (network.tsx,
    staffers.tsx…). Don't try to fix wholesale; keep new files clean.

## Working Agreements
- Branch + PR for everything. **Claude may merge its own PRs** (Andrew,
  2026-09-24; `main` protection = PR required, 0 approvals): wait for the
  CodeRabbit check to finish and address real findings, build/tsc clean,
  then `gh pr merge <n> --merge`, then verify the Render deploy live. Ask
  Andrew first for risky merges: DB schema/SQL, auth/sessions, billing,
  env-var dependencies, or anything destructive. **Never push to a branch
  after its PR merges** — new branch + new PR (bitten twice).
- Render deploys main automatically; verify via Render Logs (search
  `[ai-providers]`, `[morning-brief]`, `[Kalshi]`, `[grounded-chat]`).
- SQL: Supabase Dashboard SQL Editor (paste blocks in chat for Andrew), or
  read-only via Management API:
  `curl -X POST https://api.supabase.com/v1/projects/wogcfejomgyjgbaosdyg/database/query
   -H "Authorization: Bearer $(cat ~/.supabase/access-token)" -d '{"query":"…"}'`
- Multiple Supabase projects exist in the account (trucking, propthis) —
  always confirm the project ref before running SQL.
- Andrew is non-technical-founder-technical: explain in plain terms, give
  copy-pasteable steps, flag secrets hygiene (rotate anything pasted in chat).
- Local dev: `npm run dev` (port 5000). `.env.local` mirrors Render env.
  Never point local dev at prod with service-role keys.

## Brand System (full guide: docs/BRAND.md; original vendored at docs/brand-guide.html)
Capitol Navy `#14253D` (authority, GA mark), Signal Blue `#078ACB` (actions),
Paper `#F7F6F2` (marketing surfaces), Stone `#E9ECEC`, Civic Red `#A53B39`
(editorial accent; also the "Act now" concern level). Font: Source Sans 3
(headlines 650 weight, −4% tracking). App shell is **"Fresh"** (Sep 2026,
Andrew's call): light mode = white sidebar + near-white canvas; dark mode
keeps the navy shell. GA mark = **"Dome"** (round G + Capitol-arch A) —
use `<GaMark />` (client/src/components/ga-mark.tsx; auto-inverts in dark
mode); favicon.svg/png + government-affairs-logo.svg match it. The V0 landing
page still has the old typeset GA mark until it's updated there.
**Site-wide redesign (Sep 2026):** Source Sans 3 is the only font (index.html
loads just it + JetBrains Mono); every page uses `PageShell` + `PageHeader`
(client/src/components/page-header.tsx; **contrast pass Nov 2026,
direction C**: work pages pass `variant="band"` + `icon` for a compact navy
band like Today's, reference pages get the icon on a raised tile, empty
pages use `<EmptyState>` from components/empty-state.tsx — see BRAND.md);
navigation = icon rail with
floating menus (client/src/components/app-nav.tsx — Today | People (incl.
Client Portals), Strategy, Research | Bills, Hearings | Knowledge). Top bar
(h-16): News · Press · Markets · Should I be worried? · Cards · Research
assistant (opens the GlobalAIChat sheet via `openAIChat()`) on the left, wide
search, then theme and the account avatar top right (its menu holds
Settings/Sources/Security + Log out; there is no separate gear menu).
Settings sections: Profile (photo: browser crops to a 256px JPEG data URL,
`PUT /api/me/photo` checks the bytes and stores it in
`users.profile_image_url` — no file storage), Firm, Practice & Today, Team,
Integrations (`GET /api/integrations/status`: on/off booleans per source,
never key names). No Appearance/Account sections — theme is in the top bar. Today: "Ask a question" opens the Research assistant;
firms pin up to 6 Shortcuts (onboarding.shortcuts jsonb). Morning brief is
stale-while-revalidate (serve ≤12h-old ranking instantly, refresh in the
background; `?fresh=1` forces; firm warm-up starts 3 min after boot, 3 at a time). Home = Today (/dashboard = Morning Brief + rail;
/morning-brief redirects). Pages use
near-full width — Andrew dislikes empty side margins. Rules in docs/BRAND.md
"Interface language" — follow them for any new page.
Voice: "find, connect, map, monitor, brief, reach" — no AI hype.
**Wording (Andrew, 2026-09-30): user-facing copy says "SI" (super
intelligence), never "AI".** Where "AI" must stay, add SI alongside
rather than replacing: policy area "Technology, AI & SI", landing practice
area "AI & SI", legal pages ("artificial intelligence (which we call
'SI,' super intelligence)", "AI (SI) processing"). Spell out "SI (super
intelligence)" once in first-look spots (onboarding comfort question,
Research assistant header, Help Center). Left as-is: vendor names
(Perplexity AI), AI-regulation examples/news, model prompts, and code
identifiers/env vars (openAIChat, AI_INTEGRATIONS_*).
Signature line: "Find the path to the people who shape policy."

## API Integrations (all keys in Render env)
Congress.gov v3 (bills/members — most load-bearing), LegiScan (state bills,
`LEGISCAN_API_KEY`), LegiStorm v2 (staff
directory), Perplexity, Parallel.ai, Firecrawl, PDL, Kalshi (RSA-signed),
SearchAPI, Influencers.club, Miro (optional), Resend.

## Env Var Pitfalls
- GOV_PRESS_USER_AGENT contains parentheses → breaks `source .env` shell
  expansion. Use `node --env-file=.env` for scripts; never inline-source.
- Single-quote multi-word .env values.
- Don't run diagnostic SQL via `npx tsx -e` (leaks connections, hangs) — use
  the Dashboard or Management API.

## Migration History (compressed)
Replit (early 2026, suspended) → Vercel-static + dead VPS backend (April) →
**Aug 11 2026: full resurrection** — backend to Render, domains split
(landing vs app), login/interior rebranded to brand system, Anthropic/Parallel
keys wired, security P0s fixed, Morning Brief + grounded chat + live Kalshi
shipped (PRs #1–#14). V0 owns the landing page.

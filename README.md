# Jobs for Gmail

Chrome extension (Manifest V3) that turns job emails into an application tracker inside Gmail.

## Stack
WXT · React 19 · TypeScript · Tailwind v4 (tokens mirror the Figma "Theme v2") · Hugeicons (free, stroke rounded) · Gmail's fonts (Google Sans / Google Sans Text; Roboto fallback on extension pages)

## Run
```bash
pnpm install
pnpm dev        # opens Chrome with the extension loaded (hot reload)
pnpm build      # production build → dist/chrome-mv3 (Load unpacked in chrome://extensions)
pnpm typecheck
```

**UI preview (no Gmail needed):** open `chrome-extension://<extension-id>/preview.html`.
Deep links: `?surface=jobs|email|popup&view=board|list|calendar&open=a-northwind`.

## Layout
```
src/
  assets/            theme.css (design tokens), fonts.css
  ui/                design-system components (StageTile, StagePill, Button, CompanyLogo, …)
  shared/            types, stage config, store (persisted data + actions), seed demo data, time/link helpers
  features/
    jobs/            Board, List, Calendar, ApplicationDrawer, JobsSidebar, store
    email-card/      card injected above job emails + "Not right?" menu
    popup/           onboarding (welcome → sync → done) + everyday popup
    preview/         mock Gmail chrome for the preview page
  entrypoints/       background, popup, gmail.content, preview
```

## Design rules
Solid colors only, no gradients. One blue for primary actions. Surfaces stay neutral; stage color appears only on icons, dots and bars.

## Connect Gmail (Google Cloud setup, once)
1. https://console.cloud.google.com → create a project (e.g. "Jobs for Gmail").
2. **APIs & Services → Library → Gmail API → Enable.**
3. **OAuth consent screen:** User type *External* → app name + your email → **Scopes:** add `.../auth/gmail.modify` →
   **Test users:** add the Gmail address(es) you'll use. Leave it in *Testing* (no Google review needed for test users).
4. **Credentials → Create credentials → OAuth client ID → Web application.**
   Authorized redirect URI: `https://dlpnggcjebmfdddoiahgjfjpngapfmpc.chromiumapp.org/`
5. Copy `.env.example` to `.env`, paste the client ID into `WXT_GOOGLE_CLIENT_ID`, restart `pnpm dev`.
6. In the browser, remove any older unpacked copy, load `dist/chrome-mv3-dev` again (the ID is now fixed by `keys/manifest-key.txt`),
   open the popup → **Continue with Gmail**. Google will warn the app is unverified (expected in Testing) → Continue.

Sign-in uses `chrome.identity.launchWebAuthFlow`, so it works in Arc/Edge/Brave as well as Chrome.

### How sync works
- **First scan:** last 6 months, narrowed by a Gmail search (`src/background/classify.ts → SCAN_QUERY`); only metadata
  (sender, subject, date, snippet) is read. Rule-based classifier → applications → `Jobs/<Stage>` labels in Gmail.
- **Ongoing:** every minute (`chrome.alarms`) the worker reads Gmail history since its checkpoint, classifies new mail,
  labels it, and sends desktop notifications for the stages enabled in Settings.
- **Push (Pub/Sub):** Gmail `users.watch` publishes to Cloud Pub/Sub, which can only deliver to a server. That lives in the
  upcoming `relay/` service (with Mastra); it will trigger the same incremental sync instantly.

## In Gmail
- **Sidebar:** a native-looking **Jobs** row right after Inbox; the arrow expands the stage list (remembered).
- **Jobs page:** click the block → Board / List / Calendar over Gmail's main panel. Esc or any Gmail link closes it.
- **Email card:** open a tracked email → Jobs card under the subject; any other email → "Track this email".

All Gmail selectors live in `src/gmail/dom.ts`; each UI piece is a Shadow-DOM island (`src/gmail/island.ts`).
Data lives in `chrome.storage.local` (`src/shared/store.ts`), shared live by the popup and every Gmail island.
Demo data is generated relative to today (`src/shared/seed.ts`); Settings → "Reset demo data" regenerates it.
Until Gmail is connected, the UI shows demo data (marked "Demo data"); connecting replaces it with your real mail.

## Next
1. Harden injection (or move to InboxSDK) after testing on more Gmail layouts.
2. Background: auth (`chrome.identity`), sync engine, Gmail labels.
3. `relay/`: Mastra service for classification workflow + company matching.

## AI sorting (relay/)

```
Gmail ──► extension background ───────────────► relay (Node · Hono · Mastra) ──► Claude
          • lists + fetches mail (user's token)   POST /v1/triage
          • loose gate: likely job mail only      ┌ gate     rules: alerts, muted senders, no job signal → no model call
          • full body → plain text (6k chars)     ├ analyze  Claude structured output, 4 at a time (Mastra foreach)
          • batches of 8                          │          → validate dates/links, match to existing application
          ◄── results ───────────────────────────  └ collect  results + token usage
          • ingest: stage, summary, contact, next step, deadlines, interview slots
          • relay down / AI off → keyword rules (classify.ts), so sync never stops
```

- **Contract:** `src/shared/ai-contract.ts`, shared by both sides; the relay validates it with zod.
- **Privacy:** the relay is stateless. Email text is processed in memory and never stored or logged (only counts are logged).
  Gmail access stays in the extension.
- **Models:** set `JOBS_MODEL` in `relay/.env` (all options are listed in `relay/.env.example`):
  - Claude (default `claude-opus-5-5`) and Claude on Bedrock go through Anthropic's SDK, with prompt caching and low effort.
  - Every other model (Bedrock, xAI Grok, Moonshot Kimi, DeepSeek, Qwen, GLM, OpenAI, Gemini, OpenRouter…) goes through a
    Mastra Agent with the same prompt and output schema.
  - A comma-separated list is a fallback chain, e.g. `JOBS_MODEL=moonshotai/kimi-k3,claude-opus-5-5`.
  - Run `JOBS_MODEL=… pnpm eval` to compare accuracy and cost before switching. `GET /health` shows which models have keys.
- **Matching:** same Gmail thread → the model's pick (only if it's a real id) → same company + role. A different role at the
  same company becomes a new application.

Run it:
```bash
cd relay && cp .env.example .env   # ANTHROPIC_API_KEY, RELAY_TOKEN (any long random string)
pnpm install && pnpm dev           # http://localhost:8787
# in ../.env: WXT_RELAY_URL=http://localhost:8787 and WXT_RELAY_TOKEN=<same RELAY_TOKEN>, then restart `pnpm dev`
pnpm test                          # pipeline tests with a fake model (free)
pnpm eval                          # 12 labeled emails against the real model (a few cents)
```
The popup's Settings has a **Sort with AI** switch; off means keyword rules only.

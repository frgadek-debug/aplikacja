# TerminAI

Calendar, unified inbox and an AI assistant for small service businesses in Poland.
The AI reads client messages, checks the calendar, proposes a time and drafts the reply;
the owner decides how much it may do alone.

This repository holds the MVP (phase 1 of the product doc): an Expo app for Android and the web
panel, the availability engine and the database schema.

## Quick start

```bash
corepack enable          # provides pnpm
pnpm install
pnpm web                 # opens the app in the browser
pnpm test                # all tests
```

On Android: install Expo Go, run `pnpm dev` and scan the QR code. For a standalone APK:
`cd apps/mobile && npx eas-cli@latest build --profile preview --platform android` (needs an Expo account).

## What works today

- **Dziś (Today):** cases waiting for a decision as a swipeable deck, today's plan with travel
  times and a "now" line, what the AI handled overnight.
- **Approval sheet:** the client's message, what the AI understood, the proposed time on a day
  ruler, alternative slots, the reply (editable), reasons, send with undo, reject with a reason.
- **Skrzynka (Inbox):** all channels in one list, grouped by who needs to act, with filters.
- **Kalendarz (Calendar):** week of tiles with load per day, multi-day jobs as bands, day timeline.
- **Asystent:** autonomy level, per-channel modes, rules, writing style with a live preview.

Slots are real: `packages/core` computes them from working hours, Polish public holidays, existing
jobs, holds, travel time between sites and the owner's rules (e.g. inspections only after 15:00).
Approving a case puts a hold in the calendar, and the next proposals avoid that time.

The AI pipeline lives in `packages/agent`: triage, slot lookup through the engine, the draft,
code checks on everything the model wrote, and the decision whether a reply waits for the owner or
goes out on its own. It runs against any model behind a small interface; the Claude adapter is
included. A red-team set checks that a manipulated model still cannot send a discount, another
client's phone number or a time the calendar never offered.

Data is a demo business for now (`apps/mobile/src/data/demo.ts`); connecting the Supabase backend
and the channels is the next step (see `docs/decisions.md`).

## Repository layout

See `CLAUDE.md`.

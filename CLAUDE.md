# TerminAI

Polish app for small service businesses: calendar + unified inbox + AI agent that drafts and sends
replies. Android and web panel first, iOS later.

**Source of truth for the product:** `Kontekst projektu TerminAI` (project files, v1.0). Section 14 =
MVP phases, section 18 = open decisions. If a change contradicts it, say so before building.

## Rules

- Talk to the owner in Polish. Code, identifiers, comments and commits in English.
- Every UI string goes in `apps/mobile/src/i18n/pl.json` (typed keys). No Polish literals in components.
  Demo data (`src/data/demo.ts`) is data, not UI copy, so it may be Polish.
- Free slots are computed by code (`packages/core`), never by the language model (doc 9.3).
- The model is untrusted (doc 9.5): every draft goes through `packages/agent/src/validate.ts` and
  `policy.ts`. Add each new attack to `src/redteam/corpus.ts`. The AI disclosure and signature are
  added by code (`compose.ts`), never by the model.
- Double booking is prevented in the database (`appointments_no_overlap` EXCLUDE constraint).
- The AI never does anything irreversible without the control the owner set (autonomy levels,
  locked rules such as "complaints always to me").
- Touch targets at least 48 px; the app must work for a tiler wearing gloves.
- Simple, maintainable code over clever code (doc section 0.8).

## Layout

```
apps/mobile        Expo SDK 58 + Expo Router app (Android, iOS later, web panel)
  src/app          routes only (thin files)
  src/features     screens and feature components (setup, today, inbox, calendar, assistant, cases, booking)
  src/overlay      sheet, toast, tab bar, FAB
  src/ui           primitives (Text, Button, Icon, GroutList, controls)
  src/theme        design tokens (tile/grout palette, Geologica cuts)
  src/state        zustand stores, types, scheduling glue
  src/data/demo.ts demo business used until the backend is connected
packages/core      domain logic in plain TS: availability engine, time, Polish holidays
packages/agent     AI pipeline: triage, draft, code validation, autonomy decisions, red-team set
packages/templates industry templates as JSON (doc 6): services, hours, FAQ, AI questions
supabase           SQL migrations + schema tests on PGlite
scripts            build-fonts.py (static Geologica cuts from the variable font)
```

## Commands (run from the repo root)

```bash
pnpm install
pnpm web          # dev server, web
pnpm dev          # dev server (Expo Go / dev build)
pnpm test         # core engine, schema (PGlite) and app logic tests
pnpm typecheck
pnpm lint
pnpm --filter @terminai/agent eval   # live model check, needs ANTHROPIC_API_KEY, costs a few cents
```

In this sandbox `npx expo install` needs `EXPO_OFFLINE=1` (the Expo API host is not reachable).

## Design

Tiler's phone: mortar ground, chalk-white tiles in grout lines, cobalt = AI / you act,
chalk-line orange = needs you. Geologica only; headings use the sharp cut (`GeologicaSharp-*`).
One loud moment per screen (the case deck on Dziś, the day ruler in the approval sheet); everything
else flat and quiet. Prototype: `prototyp/index.html` in the project files.

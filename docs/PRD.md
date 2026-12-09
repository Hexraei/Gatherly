# Gatherly: Product Requirements Document

An event-planning assistant for the PromptWars x Syntax Squad challenge.

## Problem statement

The user enters an event type, date, budget and guest count. Three AI agents
work as a team and return a schedule, a budget split and a checklist:

- **Mastermind** breaks the task into steps and assigns them.
- **Workhorse** completes each step.
- **Devil's Advocate** checks for mistakes and risks and sends work back to be
  fixed.

The goal is a plan that is practical, checked and ready to use. A single AI
"may not catch its own mistakes" - the loop has to catch overspending,
clashing timings and forgotten items, and show that it did.

## Users

College fest organisers, workshop hosts, birthday and wedding planners.
Non-technical. They want a usable plan in under a minute, not a chat.

## Inputs

- Event type: College fest, Workshop, Birthday party, Wedding, Corporate
  meetup, or Other (free text)
- Date (not in the past)
- Budget (integer, INR by default; USD/EUR/GBP selectable)
- Guests (1-5000)
- Optional: start time, venue type (indoor/outdoor/unsure), notes. Optional
  fields never block submission.
- Sample events for a one-click demo.

## Outputs

1. **Schedule:** start/end times with an owner per block, no overlaps, setup
   and teardown included, inside a sane day window.
2. **Budget split:** categories with integer amounts summing exactly to the
   budget, a visible contingency line (5-10%), per-guest cost checked.
3. **Checklist:** grouped by phase (before, day-of, after) with due dates
   counted back from the event date and priorities.
4. **Agent trace:** a visible record of what each agent did and found, round
   by round.
5. **Risks:** whatever could not be fixed automatically, stated honestly.
6. **Export:** copy as text, Markdown, JSON, and `.ics` for the schedule.
7. **Budget rework:** re-plan the budget at a chosen cut (e.g. -10%) with
   floors so no line collapses.

## Functional requirements

- FR1: Mastermind returns a JSON step list (id, title, goal, dependencies).
- FR2: Workhorse drafts each deliverable as strict JSON (schedule, budget,
  checklist) from the step context.
- FR3: Deterministic validators run after every pass: budget sum, per-category
  sanity, per-guest floor, time overlaps, day window, checklist coverage
  (venue, food, permissions, safety, contingency), due dates possible.
- FR4: Devil's Advocate reviews the merged plan plus the validator report and
  returns issues (severity, area, evidence, suggested fix). Blocking issues
  send the affected steps back to Workhorse.
- FR5: The loop caps at 3 rounds; anything left shows in the risks panel.
- FR6: Progress streams to the UI as each agent acts.
- FR7: Graceful failure: one retry per call, then the deterministic offline
  planner, clearly labelled. Never a blank screen.
- FR8: Rate limiting and input caps on every endpoint.

## Non-functional requirements

- First meaningful result in under 40 seconds end to end, typically 15-25.
- WCAG AA contrast, labelled inputs, keyboard flow, `aria-live` progress,
  reduced-motion support, responsive from 360 px.
- No secrets in the client bundle or the repo.
- Unit and property tests plus browser e2e in CI, coverage gate at 90% lines.

## Out of scope

Accounts and login, a database, payments, real vendor booking, multi-user
collaboration. Budgets and times are planning estimates, not vendor quotes.

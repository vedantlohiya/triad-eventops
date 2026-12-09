# TRIAD — EventOps Intelligence

> **Plan with intelligence. Execute with confidence.**

TRIAD is a full-stack AI Event Operations Platform built for the **PromptWars x Syntax Squad** solo AI hackathon. It transforms four structured event inputs—Event Type, Event Date, Total Budget (INR), and Guest Count—into an independently audited, budget-verified, conflict-checked event execution plan through genuine server-side collaboration between three independent Gemini-powered AI agents.

---

## Problem Statement

Event planners routinely juggle conflicting timelines, runaway vendor costs, and overlooked operational checklists. Single-prompt AI assistants frequently produce unverified plans with subtle arithmetic errors, hidden overspending, overlapping schedules, or missing safety tasks.

TRIAD solves this by separating **strategic planning**, **execution drafting**, and **independent quality/risk auditing** into three distinct Gemini agents backed by deterministic TypeScript financial and temporal validators—complete with a visible, real server-side feedback and revision loop.

---

## System Architecture

```text
User (React + Tailwind SPA)
   │
   │  POST /api/events/plan/stream         (Server-Sent Events + Keepalive)
   │  POST /api/events/plan                (Standard JSON)
   │  POST /api/events/stress-test/stream  (Live Disruption Simulator SSE)
   │  POST /api/events/stress-test         (Live Disruption Simulator JSON)
   ▼
Node.js + Express Backend (Port 3000)
   ├── Zod Input Validation, Rate Limiting & 250KB Payload Cap
   └── TRIAD Orchestration Engine
         ├── 1. Mastermind (Chief Planning Officer) ──► Strategic Blueprint & Indian EventOps Scope
         ├── 2. Workhorse (Execution Officer)       ──► Draft 1 (Schedule, INR Budget, T-Minus Checklist)
         ├── 3. Independent TypeScript Validators   ──► INR Math + Overlap + Indian Benchmark Checks
         ├── 4. Devil's Advocate (Quality Auditor)  ──► Audit Verdict & Quantitative Corrections
         ├── 5. Real Revision Loop & Stress Tests   ──► Workhorse Recovery Drafts using Advocate Feedback
         └── 6. Final Programmatic Validation Gate  ──► Approved | Needs Attention | Unresolved
```

---

## Three Independent AI Agents

1. **Mastermind (Chief Planning Officer)**
   - Analyzes event scale, guest-to-budget ratio, and operational constraints.
   - Proposes an editable single-day event window assumption and delegates structured workstreams with initial risk controls.
2. **Workhorse (Execution Officer)**
   - Translates Mastermind's blueprint into Draft 1: sequential run-of-show schedule, INR category allocations, contingency reserve, and multi-phase action checklist.
   - Consumes structured correction instructions from Devil's Advocate and programmatic validator reports to produce revised drafts.
3. **Devil's Advocate (Independent Quality & Risk Auditor)**
   - Independently audits each draft against original user requirements, Mastermind priorities, and programmatic validation output.
   - Detects overspending, schedule conflicts, missing operational tasks, and unrealistic allocations—never blindly approving or rejecting.

---

## Mandatory Revision Workflow

1. **Draft 1 Generation**: Workhorse produces Draft 1 from Mastermind's strategy.
2. **Programmatic Check + Audit 1**: Independent TypeScript validators verify INR math and schedule overlaps, and Devil's Advocate conducts a full operational audit.
3. **Structured Feedback Transmission**: If defects or moderate/critical operational gaps are found, Devil's Advocate sends explicit `correction_instructions` to Workhorse.
4. **Revised Draft Generation**: Workhorse generates Draft 2 (and Draft 3 if required, capped at 2 revisions after Draft 1).
5. **Authoritative Final Gate**: Programmatic validators determine final status (`Approved`, `Needs Attention`, or `Unresolved`). Invalid or over-budget plans are never marked as approved.
6. **Full Audit Trail**: Draft 1, Audits, Correction Instructions, Revised Drafts, and Execution Events are preserved and displayed in the **Agent Command Centre** and **Audit History** pages.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide React, Recharts
- **Backend**: Node.js, Express, Server-Sent Events (SSE), `tsx`
- **AI SDK**: `@google/genai` (server-side only, structured JSON `responseSchema`, model `gemini-4-hydrogen`)
- **Validation**: Zod + independent TypeScript INR budget and schedule validators
- **Testing**: Vitest (unit, orchestrator revision-loop, and Express API tests)
- **Persistence & Export**: Browser `localStorage` session store, Printable Executive Report, JSON export, and Budget/Checklist CSV exports

---

## Environment Variables

Copy `.env.example` to `.env` for local development (never commit `.env`):

```bash
GEMINI_API_KEY="your-gemini-api-key"
APP_URL="http://localhost:3000"
PORT=3000
```

In Google AI Studio, configure `GEMINI_API_KEY` via **Settings > Secrets**.

---

## Local Development

```bash
# Install dependencies
npm install

# Run full-stack development server (Express + Vite middleware on port 3000)
npm run dev

# Type-check codebase
npm run lint

# Build production frontend bundle
npm run build
```

---

## Running Tests

Execute the Vitest suite (covering input validation, INR budget math, overspend detection, schedule overlaps, duration validation, schema validation for all three agents, Advocate-to-Workhorse feedback propagation, revision deltas, unresolved-issue approval blocking, and Express JSON/SSE routes):

```bash
npm test
```

---

## Deployment (Google Cloud Run / AI Studio)

1. Build the frontend bundle:
   ```bash
   npm run build
   ```
2. Start the production server (`NODE_ENV=production` serves the compiled `dist/` bundle alongside `/api/*` routes on `PORT`, defaulting to `3000`):
   ```bash
   NODE_ENV=production npm start
   ```
3. Set `GEMINI_API_KEY` as a runtime secret in Google Cloud Run (or via Google AI Studio's Publish workflow).

---

## Security Practices

- **Server-Only AI Credentials**: `GEMINI_API_KEY` is accessed exclusively on the Node.js server via `process.env` and is never exposed in client bundles or API responses.
- **Strict Input & Output Validation**: All client requests and every Gemini JSON output are validated through strict Zod schemas.
- **Abuse & Error Controls**: Express enforces a `100KB` request body limit, per-IP rate limiting on orchestration endpoints, per-agent execution timeouts, and sanitized error responses without leaking internal secrets or stack traces.
- **Secret Exclusion**: `.env` and local secret files are excluded from version control via `.gitignore`.

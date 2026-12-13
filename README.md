# Auto AI — Autonomous Product & Engineering Agent Platform

Auto AI is a React-based autonomous Product & Engineering Agent platform that ingests ambiguous business/ops issues in natural language, gathers missing context, inspects a live Sandbox environment (logs, database, source code, and test runner), dynamically classifies and reclassifies requests, drafts PRDs with conflict protection, and manages end-to-end resolution with Human-in-the-Loop (HITL) and RBAC controls.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

### Optional Live LLM Configuration
Auto AI works out-of-the-box with its deterministic, tool-grounded autonomous reasoning engine. To also enable live LLM synthesis for open-ended queries, copy `.env.example` to `.env` and set `VITE_GEMINI_API_KEY`.

## Mandatory Scenarios Included (One-Click Launchers)
1. **Ambiguous Bug:** *"The collection dashboard is showing incorrect numbers."* -> Inspects logs/DB, isolates duplicate settlement join + UTC/IST mismatch, patches sandbox, runs tests, opens HITL Pull Request.
2. **Ambiguous Requirement:** *"We need AI to improve agent productivity."* -> Challenges vague AI framing, asks targeted discovery questions, drafts structured PRD + gated engineering ticket.
3. **Incorrect Initial Classification:** *"The system is not allowing agents to call customers after 7 PM. Please fix this."* -> Reclassifies from Bug to intentional RBI Compliance Restriction (`CMP-001`) and blocks unauthorized bypass.
4. **Conflicting Information:** Requests unmasked PII contradicting approved `PRD-101` -> Blocks silent overwrite and creates a Stakeholder Conflict Resolution Card.
5. **Failed Autonomous Resolution:** WhatsApp 429 outage -> Proposes naive retry patch, catches regression test failure in Sandbox, revisits assumptions, rolls back, and escalates with full diagnostic bundle.

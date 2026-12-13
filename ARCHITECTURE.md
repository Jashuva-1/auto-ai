# Auto AI — Architecture & Decision Log

## System Architecture
- **Frontend UI (`src/App.jsx`):** React 18 + Tailwind CSS workspace with 6 modules: Agent Workspace, Sandbox Inspector, PRDs & Conflicts, Tickets & Follow-ups, Knowledge & Learning, and Eval & Observability.
- **Autonomous Reasoning & Tool Engine (`src/engine/agentEngine.js`):** Executes structured tool calls (`query_logs`, `query_db`, `read_source`, `apply_sandbox_patch`, `run_tests`, `fetch_prd`, `search_knowledge`) before making decisions, logs latency & token cost telemetry, and supports optional live LLM augmentation.
- **Interactive Sandbox (`src/data/sandboxData.js`):** Simulated production-like logs, SQL-style tables, source files with patch diffs, and automated test suites persisted in `localStorage`.
- **Governance Layer:** Role-Based Access Control (Ops Analyst, Product Manager, Tech Lead, Admin) gating PR merges, PRD approvals, and conflict resolution.

## Decision Log
| Decision | Considered Alternatives | Rationale for Choice |
| :--- | :--- | :--- |
| Tool-grounded hybrid engine | Pure LLM prompt-only chat | Guarantees deterministic tool execution, verifiable sandbox state mutations, and zero hallucinated test passes during live demos. |
| Explicit Conflict Cards on PRDs | Last-write-wins PRD updates | Prevents silent overwrites of compliance/legal decisions (e.g., `PRD-101` PII masking). |
| HITL PR & PRD Approval Gates | Auto-merge to main | Enforces the strict safety constraint against unauthorized production changes. |
| Client-side `localStorage` persistence | External PostgreSQL backend | Enables zero-setup evaluation (`npm install && npm run dev`) while preserving state across refreshes. |

## Known Limitations & Future Work
- Sandbox source execution and test suites are simulated in-browser rather than running inside ephemeral Docker containers.
- Authentication uses an interactive RBAC role switcher for demonstration rather than OAuth/SSO JWT verification.
- Real GitHub/Jira/Slack webhooks are represented via local state stores and can be swapped with REST adapters in `src/engine/agentEngine.js`.

# AGENTS.md

## Project Overview

StreamTube — a video sharing platform (YouTube-like). Users can upload, manage, and publish videos. Anonymous users can watch freely; social features (comments, subscriptions, likes) require authentication.

More info in the project overview: [docs/project-plan.md](docs/project-plan.md)

## Repository Structure

This is a monorepo with two main areas:

- `nestjs-project/` — Backend API (NestJS 11, TypeScript, Express). Contains modules for users, channels, videos, comments, etc. **Always read [nestjs-project/AGENTS.md](nestjs-project/AGENTS.md) before running commands or modifying files in `nestjs-project/`.**
- `docs/` — Project documentation, architecture diagrams, and planning.
- `next-frontend/` — Frontend web app (Next.js 16, React 19, TypeScript, Tailwind CSS v4). **Always read [next-frontend/AGENTS.md](next-frontend/AGENTS.md) before running commands or modifying files in `next-frontend/`.**

## Architecture (C4 Container Diagram)

See `docs/diagrams/software-arch.mermaid` for the full diagram. Key containers:

- **Frontend** (Next.js) → calls API via REST, streams from Object Storage
- **API** (Nest.js) → business rules, auth, reads/writes DB, uploads to storage, publishes jobs to queue, sends emails
- **Video Worker** (FFmpeg) → consumes jobs from queue, processes videos, updates DB and storage
- **Database** (PostgreSQL) → users, channels, videos, comments, likes
- **Object Storage** (S3/MinIO) → video files and thumbnails
- **Message Queue** (TBD) → video processing job queue
- **Email Service** (SMTP / Mailpit in dev) → account confirmation and password recovery

## Docker Networking & Environment Variables

This project runs entirely in Docker containers. When configuring connections between services (database, cache, queue, mail, etc.), **always use the Docker Compose service name** as the host — never `localhost` or `127.0.0.1`.

Inside a container, `localhost` refers to the container itself, not the host machine or other containers.

- **Container-to-container (`DB_HOST`, `MAIL_HOST`, queue, storage):** use the Compose service name (`db`, `mailpit`, `nestjs-api`) across `.env`, `.env.example`, config defaults, and tests.
- **Host/browser-facing URLs (`curl`, host MCP tools, clickable email links via `APP_URL` in local dev):** use `localhost` with the published host port (e.g., `http://localhost:3000`, `http://localhost:8025`).
- **Correct:** `DB_HOST=db`, `MAIL_HOST=mailpit` (Compose service names)
- **Wrong:** `DB_HOST=localhost`, `MAIL_HOST=localhost`
- **Single source of truth for env vars:** keep application environment variables in `.env` (with safe dev defaults tracked in `.env.example`), read directly by the application via the mounted workspace volume — do not duplicate them under `environment:` or `env_file:` in `compose.yaml`.

## Working Principles

- **Single Responsibility:** each module, service, and function should have a clear, focused responsibility. Re-evaluate adherence at every step — when a module starts owning logic or entities that belong to another domain (e.g., a service creating or managing an entity from another domain), extract it immediately into the proper module instead of deferring to a later corrective task.
- **Type Safety:** Strict TypeScript usage across all layers.
- **Testing:** Strong emphasis on pyramid testing at all levels to ensure reliability and maintainability.
- **Code Quality:** Use ESLint and Prettier for consistent code style. Code reviews should focus on readability, maintainability, and adherence to best practices.
- **Documentation:** Comprehensive docs for architecture, setup, and troubleshooting in `docs/`.

## Definition of Done (Technical)

A change is only considered complete when **all** of the following pass:

1. The relevant test suites pass (unit, integration, and E2E affected by the change).
2. The full test suite passes before finishing the task (`npm test` and `npm run test:e2e`, executed sequentially).
3. TypeScript compiles cleanly: `npx tsc --noEmit` exits with code `0` — never leave type or compilation errors as debt for future tasks.
4. Lint passes cleanly: `npm run lint`.

If any check fails, fix the underlying issue before declaring completion.

## Git Conventions

- **Main branch:** `main` — never commit directly to it
- Branches: `feature/*`, `bugfix/*`, `hotfix/*`, `docs/*`
- **Commits:** short, descriptive messages focused on the "why" of the change
- **Workflow:** Git Flow conventions. Two long-lived branches:
  - `main` — stable, production-ready code
  - `dev` — integration branch; all feature/bugfix/hotfix branches start from `dev` and merge back into `dev`
  - When `dev` is stable, it is merged into `main`

## Scope Limits

- Work on **one feature, fix, or refactoring at a time** — do not mix scopes
- Do not include cosmetic changes (formatting, renaming) alongside functional changes
- If something out of scope comes up during work, note it as a separate task instead of acting on it
- Focus on the defined scope for each task to ensure clarity and maintainability of the codebase.
- If you identify a necessary change that is out of scope, create a new issue or task for it instead of including it in the current work.

## Agent Skill Usage

When working on any task (planning, implementing, debugging, refactoring,
reviewing, etc.), decompose the request into its underlying subtasks and
concerns, then identify which available skills match any of them and activate
those skills.

## Model Routing & Context Hygiene

- Follow [docs/ai-workflow.md](docs/ai-workflow.md) for model tier selection (`reasoning` vs `balanced` vs `fast`) and effort levels across pipeline stages.
- Run `/clear` between independent pipeline stages (`/research` → `/plan-context` → `/plan-build` → `/implement` → commit); all canonical state lives on disk under `docs/`.

## Library Documentation Lookup

Before implementing any feature, you MUST use the **context7** MCP tool to look up the relevant library APIs and official documentation.

Always:

- Check the installed library version in the project manifest
- Retrieve the corresponding documentation using context7
- Cross-reference APIs to avoid deprecated or incompatible patterns
- Follow the official documentation over training data

Skip documentation lookup only for trivial operations such as:

- Variable declarations
- Basic control flow
- Simple CRUD using established project patterns

If a library is involved and there is uncertainty, documentation lookup is mandatory.
Always verify the exact installed version (`package-lock.json` or `node_modules/<pkg>/package.json`), not only the semver range in `package.json`.
If Context7 only serves a nearby version (e.g., minor/patch drift), cross-check signatures against the installed `.d.ts` type definitions in `node_modules`:

- If signatures and behavior match, note the version checked concisely and proceed.
- If there is a breaking change or API mismatch, stop and flag the discrepancy before proceeding.

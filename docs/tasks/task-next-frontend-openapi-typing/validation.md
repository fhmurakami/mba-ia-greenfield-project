---
kind: task
name: task-next-frontend-openapi-typing
status: clean
issue_count: 0
sources_mtime:
  docs/tasks/task-next-frontend-openapi-typing/context.md: "2026-12-27 23:25:11.577706632 -0300"
  docs/decisions/technical-decisions-next-frontend-openapi-typing.md: "2026-12-27 23:23:51.617504844 -0300"
issues:
  - id: OQ-1
    status: resolved
    summary: "next-frontend-openapi-typing/TD-01 pending — OpenAPI Codegen & Typed HTTP Client"
    resolved_by: next-frontend-openapi-typing/TD-01
  - id: OQ-2
    status: resolved
    summary: "next-frontend-openapi-typing/TD-02 pending — Local OpenAPI Spec Copy & Codegen"
    resolved_by: next-frontend-openapi-typing/TD-02
  - id: OQ-3
    status: resolved
    summary: "next-frontend-openapi-typing/TD-03 pending — BFF ↔ Component Contract Sharing"
    resolved_by: next-frontend-openapi-typing/TD-03
  - id: OQ-4
    status: resolved
    summary: "next-frontend-openapi-typing/TD-04 pending — RSC vs Client Transport Boundary"
    resolved_by: next-frontend-openapi-typing/TD-04
  - id: OQ-5
    status: resolved
    summary: "next-frontend-openapi-typing/TD-05 pending — Schema-Driven MSW Mocking Strategy"
    resolved_by: next-frontend-openapi-typing/TD-05
---

# task-next-frontend-openapi-typing — Validation

## Findings

### Inconsistencies

_None._

### Ambiguities

_None._

### Missing Decisions

_None._

### Dependency Gaps

_None._

### Inherited Constraint Conflicts

_None._

### Unresolved Open Questions

_None._

### UI Coverage Gaps

_None._

## Resolved Issues

- **OQ-1** _(resolved_by next-frontend-openapi-typing/TD-01)_ — `next-frontend-openapi-typing/TD-01` decided: Option A (`openapi-typescript` + `openapi-fetch`).
- **OQ-2** _(resolved_by next-frontend-openapi-typing/TD-02)_ — `next-frontend-openapi-typing/TD-02` decided: Option A (committed local `openapi.json` copy + committed `lib/api/schema.d.ts` + container `api:types` + CI sync/drift check).
- **OQ-3** _(resolved_by next-frontend-openapi-typing/TD-03)_ — `next-frontend-openapi-typing/TD-03` decided: Option A (adapted: single `lib/api/contracts.ts` barrel with explicit `export type` aliases + derived `BffPaths` map in `lib/api/bff-schema.ts`).
- **OQ-4** _(resolved_by next-frontend-openapi-typing/TD-04)_ — `next-frontend-openapi-typing/TD-04` decided: Option A (server-only `nestClient` for BFF & RSCs + browser `bffClient` on `/api` for Client Components).
- **OQ-5** _(resolved_by next-frontend-openapi-typing/TD-05)_ — `next-frontend-openapi-typing/TD-05` decided: Option A (`openapi-msw` `createOpenApiHttp` over `msw/node` for both upstream `paths` and `BffPaths`).

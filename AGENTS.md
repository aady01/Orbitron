# AGENTS.md — Operating Guide for Orbitron

## What this is
Node-based workflow automation app: Next.js 15 App Router (UI + tRPC + Better Auth + webhooks + Inngest serve endpoint), React Flow canvas, Inngest v4 durable execution + Realtime, Prisma 7 + PostgreSQL, AI SDK providers (OpenAI/Anthropic/Gemini). See `PROJECT_MAP.md` for architecture and `GAPS_AND_RISKS.md` for known problems.

## Commands
```bash
pnpm install
pnpm prisma generate          # output: src/generated/prisma (gitignored)
pnpm prisma migrate deploy    # apply migrations to DATABASE_URL
pnpm dev                      # Next.js dev (Turbopack) on :3000
pnpm inngest                  # Inngest dev server on :8288 (separate terminal)
pnpm mprocs                   # dev + inngest + ngrok concurrently (mprocs.yaml)
pnpm test                     # node:test via tsx: src/**/*.test.ts
pnpm exec tsc --noEmit        # typecheck (currently clean)
pnpm lint                     # currently FAILS (393 errors, mostly src/generated/prisma + handlebars dist)
pnpm build && pnpm start      # production build/start
```
Always verify with `pnpm exec tsc --noEmit` and `pnpm test`. Treat lint errors in `src/generated/prisma/**` as generated-code noise, but fix new errors in hand-written `src/**`.

## Env vars (names only)
- Required: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `ENCRYPTION_KEY`.
- Production: `APP_URL` (must be the public HTTPS URL — auth trusted origins use it; webhook dialogs derive the origin from the browser), `GITHUB_CLIENT_ID/SECRET`, `GOOGLE_CLIENT_ID/SECRET`, Inngest Cloud keys (`INNGEST_EVENT_KEY`/`INNGEST_SIGNING_KEY` — verify SDK behavior), `SENTRY_AUTH_TOKEN`.
- Local only: `INNGEST_DEV=1`.
- Unused legacy keys: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` (AI nodes use per-user encrypted `Credential` rows).
Do not commit `.env*` or print secret values. `.env` is gitignored.

## Where to find things
- Entry/infra: `src/app/api/{auth,trpc,inngest}/route.ts`, `src/app/api/webhooks/{stripe,google-form}/route.ts`, `src/trpc/init.ts`, `src/lib/{db,auth,encryption,encryption}.ts`.
- Workflow engine: `src/inngest/function.ts` (lifecycle), `src/inngest/execution-plan.ts` (DAG planner/runner + tests), `src/inngest/utils.ts` (`sendWorkflowExecution`), `src/features/executions/lib/executor-registry.ts` (NodeType → executor).
- Node executors: `src/features/executions/components/<type>/{executor.ts,dialog.tsx,node.tsx,actions.ts}`; triggers under `src/features/triggers/components/<type>/`.
- Realtime: channel definitions `src/inngest/channels/*.ts` (Zod schemas), channel names in `constants.ts` (client-safe), UI hook `src/features/executions/hooks/use-node-status.ts`.
- tRPC routers: `src/features/{workflows,credentials,executions}/server/routers.ts`; root `src/trpc/routers/_app.ts`.
- Frontend: pages `src/app/(dashboard)/**`, editor `src/features/editor/components/editor.tsx` + `src/features/editor/store/atoms.ts` (Jotai `editorAtom`), node component map `src/config/node-components.ts`, selector `src/components/node-selector.tsx`.
- Schema/migrations: `prisma/schema.prisma`, `prisma/migrations/`. Specs: `specs/*.md`.

## How the engine works (short)
1. Trigger (manual tRPC `workflows.execute` or webhook) → `sendWorkflowExecution()` sends Inngest event `workflows/execute.workflow` with cuid2 id.
2. `executeWorkflow` (`src/inngest/function.ts`): create `Execution` (RUNNING) → load workflow → `createExecutionPlan` (validates triggers/cycles, stage topological order) → `runExecutionPlan` (stage-by-stage, sibling context isolation, conflict on duplicate sibling writes) → update `Execution` (SUCCESS, completedAt, output). Failures handled by `onFailure` (FAILED + error/stack; no completedAt).
3. Each executor publishes realtime loading/success/error, runs side effects in `step.run("<type>-<nodeId>-...")`, returns `{...context, [variableName]: result}`. Templates use Handlebars with `json` helper.

## Conventions / patterns
- Feature modules under `src/features/<domain>/` with `components/`, `hooks/`, `server/` (`routers.ts`, `prefetch.ts`, `params-loader.ts`). Copy existing node folders as templates.
- Always use `protectedProcedure` for user data and scope queries by `ctx.auth.user.id`; use `requireAuth()` in protected server pages.
- Validate inputs with Zod; use `TRPCError` for expected errors; use `NonRetriableError` for config/validation failures in executors and rethrow provider/HTTP errors.
- Durable step names must include `${nodeId}` to avoid duplicate step-id collisions. Use `inngest.realtime.publish` for transient loading and `step.realtime.publish` for success/error (never wrap non-durable publish in a step-run loop).
- Client components must import channel **names** from `src/inngest/channels/constants.ts`, never channel files that import the Inngest server SDK.
- Prompts live in each node's `data` (systemPrompt/userPrompt), not in a central file. Changing a node's `variableName` breaks downstream `{{var}}` references; changing prompt/template can affect all workflows using that node.

## Adding a new node/integration (checklist)
1. Add enum value in `prisma/schema.prisma` + new migration (`prisma migrate dev` locally / hand-written SQL; `migrate deploy` in prod).
2. Add executor `src/features/executions/components/<name>/executor.ts` (or `triggers/...`), UI `node.tsx`, config `dialog.tsx`, optional `actions.ts` for realtime token.
3. Register in `src/features/executions/lib/executor-registry.ts`, `src/config/node-components.ts`, `src/components/node-selector.tsx`.
4. Add realtime channel in `src/inngest/channels/<name>.ts` + constant in `constants.ts` (if nodes need status).
5. If it is a trigger: add webhook route under `src/app/api/webhooks/...` and ensure entry types in `src/inngest/execution-plan.ts` (`entryNodeTypes`) include it.
6. Add tests (planner if graph-facing; executor tests with mocked dependencies ideally) and run `pnpm test && pnpm exec tsc --noEmit`.

## Do's and don'ts
- DO keep credential decryption inside server-only code (`credential-vault.ts`); never expose credential values to clients (routers use `credentialSummarySelect`).
- DO preserve `workflow.userId` ownership filters in every query/mutation.
- DO use `step.run` for side effects that must be memoized on replay.
- DON'T commit secrets, `.env*`, or `src/generated/prisma`.
- DON'T change `ENCRYPTION_KEY` casually — existing credentials become undecryptable.
- DON'T use `next build --turbopack` with Sentry (documented crash in `specs/realtime-v4.md`).
- DON'T upgrade dependencies blindly; several upgrades (Next, Better Auth, Inngest, AI SDK) are major and require testing.
- DON'T add unauthenticated endpoints that trigger executions or spend AI credits.

## Known blockers before production
- Apply pending migration `20260821_executions_schema`; executions currently cannot be created on the current DB.
- Upgrade vulnerable deps (Next.js, Better Auth, Handlebars, Sentry tunnel route, etc.) — see `GAPS_AND_RISKS.md`.
- Add webhook auth/signature verification, SSRF protection for HTTP node, auth on realtime token actions, rate limiting, retries.
- Set `APP_URL`, deploy Inngest Cloud sync, configure Postgres backups, Sentry DSN/env and reduce PII logging.

## Debugging
- Local: Next.js on `:3000` (`/login`, `/workflows`), Inngest dev UI `:8288`.
- Ask "why did a run fail?": inspect `/executions/[id]` (error/stack/output) and Inngest dev run details; check `onFailure` wrote `status=FAILED`.
- Realtime status not updating: verify channel name constant matches channel def + node hook, and `INNGEST_DEV`/Inngest environment matches token source.
- DB errors: verify `DATABASE_URL` and `prisma migrate status`; `src/lib/db.ts` caches pg pool outside production only.
- Build/bundling issues: check client/server import boundary (never import `inngest` in `"use client"` files).

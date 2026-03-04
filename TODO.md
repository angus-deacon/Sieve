# Sieve — TODO & Scope Notes

## What's done

### Infrastructure
- [x] Next.js 16 App Router + TypeScript + Tailwind v4
- [x] Supabase auth (SSR cookies, login/signup pages, middleware)
- [x] Full DB schema: users, projects, notes, categories, note_categories, captures, chunks, ai_actions
- [x] pgvector extension + `match_chunks` RPC + ivfflat index
- [x] Row-Level Security (RLS) on all tables, scoped by `user_id`
- [x] Two migrations: `init_sieve.sql` + `capture_targets.sql`

### AI pipeline
- [x] Text chunking (`lib/ai/chunking.ts`)
- [x] OpenAI embeddings — `text-embedding-3-small` (`lib/ai/embeddings.ts`)
- [x] Novelty scoring — `1 - (0.7 * topSim + 0.3 * top3Avg)` (`lib/ai/novelty.ts`)
- [x] LLM routing decision — `gpt-4o-mini` with `json_object` response format (`lib/ai/router.ts`)
- [x] AI policy: append only; never delete; every action logged with rationale + confidence
- [x] Category auto-suggestion + find-or-create + assignment (parallelized)
- [x] Undo last AI append (stored in `evidence_json.previousBody`)

### API routes
- [x] `POST /api/captures` — create capture (text or file)
- [x] `GET /api/captures` — list captures (with user filter)
- [x] `POST /api/captures/:id/process` — chunk + embed
- [x] `POST /api/captures/:id/route` — route decision + execute + log
- [x] `GET /api/retrieval/related` — nearest-neighbor search endpoint

### UI pages
- [x] `/` — Capture inbox with full routing result card
- [x] `/notes` — Notes list with AI badge
- [x] `/notes/[noteId]` — Note detail with categories, project link, undo button
- [x] `/notes/[noteId]/edit` — Note editing
- [x] `/notes/new` — Manual note creation
- [x] `/projects` — Projects list
- [x] `/projects/[projectId]` — Project detail with child notes
- [x] `/projects/new` — Manual project creation
- [x] `/categories` — Categories CRUD
- [x] `/activity` — AI actions log with confidence bar + rationale
- [x] Nav with active-link highlighting
- [x] PDF upload support (text-based PDFs via `pdf-parse`)

---

## In progress / next up

- [ ] **Semantic search page** (`/search`) — UI for querying notes by embedding similarity using the existing `match_chunks` RPC and `GET /api/retrieval/related`
- [ ] **Dashboard stats** — note count, project count, recent capture summary on the home page
- [ ] **Refactor page server actions** to use shared `requireUser()` + `getString()` helpers (created in `lib/auth.ts` and `lib/utils/form.ts` but not yet applied to category/note/project pages)

---

## Needs extra help / known limitations

### Requires manual Supabase setup before first run
1. **Enable pgvector**: In your Supabase project dashboard → Extensions → enable `vector`. The migration will fail if this isn't done first.
2. **Create storage bucket**: Create a bucket named `captures` in Supabase Storage for file uploads to work. Set it to private (RLS).
3. **Run migrations in order**: `202603020001_init_sieve.sql` then `202603020002_capture_targets.sql`. Use the Supabase SQL editor or CLI.
4. **Set environment variables** in `web/.env.local`:
   ```
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_ANON_KEY=
   OPENAI_API_KEY=
   # Optional:
   OPENAI_EMBEDDING_MODEL=text-embedding-3-small
   OPENAI_ROUTER_MODEL=gpt-4o-mini
   ```

### PDF support
- Only works for text-based PDFs. Scanned image PDFs (no embedded text layer) will throw an error by design.
- Uses `require("pdf-parse/lib/pdf-parse.js")` (internal lib path) to avoid a Next.js build bug where `pdf-parse` loads a test PDF on module init. If `pdf-parse` is updated, re-check this import.

### Category find-or-create race condition
- The category loop uses `ilike` to find existing categories then inserts if missing. Under concurrent requests for the same new category name, two rows could be created. Mitigation: add a unique index on `(user_id, lower(name))` in Supabase and handle the conflict in the insert.

### Novelty band tuning
- The 0.25 / 0.45 thresholds for LLM routing vs. direct decision are heuristics. They should be tuned once real usage data is available. Currently hard-coded in `router.ts:decideRouting` and `novelty.ts`.

### No streaming
- Routing result is shown after all three API calls complete (create → process → route). For large documents, the process step can take several seconds. A future improvement is streaming status updates via SSE or polling.

### File size limits
- No explicit file size cap is enforced server-side beyond Next.js defaults (~4MB for API routes). Large PDFs may time out the serverless function. Add `export const maxDuration = 60` to the route file if deploying to Vercel.

---

## Beyond current MVP scope (future work)

These features are architecturally sound but not implemented:

- **Re-route existing notes** — manually trigger the routing pipeline against an existing note to merge it with related content
- **Bulk import** — upload a zip of files or paste multiple URLs
- **Markdown rendering** — note body is currently displayed as plain text in a `<pre>` block; integrate a markdown renderer (e.g. `react-markdown`)
- **Note linking** — explicit bidirectional links between notes (the embedding infrastructure already supports discovering related notes)
- **Webhook / API key** — let external tools (Obsidian, Raycast, etc.) POST captures programmatically
- **Export** — download all notes as a zip of markdown files
- **Multi-modal** — image uploads with vision-based text extraction (would replace the "scanned PDF" gap)

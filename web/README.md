# Sieve Web

Next.js App Router frontend for Sieve.

## Supabase Auth Setup

1. Create a Supabase project.
2. In Supabase, enable Email + Password auth.
3. Copy `./.env.example` to `./.env.local`.
4. Fill:
	- `NEXT_PUBLIC_SUPABASE_URL`
	- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
	- `NEXT_PUBLIC_APP_URL` (for local dev: `http://localhost:3000`)
	- `SUPABASE_STORAGE_BUCKET` (default: `captures`)
	- `OPENAI_API_KEY`
	- `OPENAI_EMBEDDING_MODEL` (default: `text-embedding-3-small`)
5. In Supabase Auth URL settings, add redirect URL:
	- `http://localhost:3000/auth/callback`

## Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Current Auth Routes

- `/login`
- `/signup`
- `/auth/callback`

All non-auth routes are protected by middleware.

## Database Schema (next step)

Run migrations in Supabase SQL Editor, in order:

- `supabase/migrations/202603020001_init_sieve.sql`
- `supabase/migrations/202603020002_capture_targets.sql`

Schema includes users/projects/notes/categories/captures/chunks/ai_actions with RLS and pgvector.

Create a Supabase Storage bucket named `captures` (or set `SUPABASE_STORAGE_BUCKET`) and allow authenticated uploads.

## Capture API

- `POST /api/captures` accepts multipart form data:
	- `text`: optional note text
	- `document`: optional file upload
- `GET /api/captures` returns the 20 most recent captures for the signed-in user.

## Ingestion + Retrieval API

- `POST /api/captures/:captureId/process`
	- extracts text (raw text plus uploaded text-like file)
	- chunks content
	- generates embeddings with OpenAI
	- writes rows to `chunks`
- `POST /api/captures/:captureId/route`
	- computes novelty from nearest historical chunks
	- decides append/create via thresholds + GPT for ambiguous cases
	- writes to `notes`/`projects`
	- logs action in `ai_actions`
- `POST /api/retrieval/related`
	- body: `{ "text": "...", "limit": 8 }`
	- returns nearest chunk matches from the same user via `match_chunks`

Current file extraction supports text-like files (`txt`, `md`, `csv`, `json`, `html`, `xml`) and best-effort UTF-8 decoding. PDF/DOCX extraction should be added via a dedicated worker/parser integration in the next phase.

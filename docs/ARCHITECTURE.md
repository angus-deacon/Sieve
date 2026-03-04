# Sieve — Technical Architecture (MVP)

## 1) Recommended Stack
- **Frontend**: Next.js (App Router) + TypeScript + Tailwind.
- **Backend/API**: Next.js route handlers or separate Node service.
- **Auth**: Clerk or Supabase Auth.
- **Database**: Postgres.
- **Vector Search**: pgvector (same Postgres) for simple MVP.
- **File Storage**: S3-compatible bucket.
- **LLM Provider**: OpenAI API (GPT model wrapper with provider abstraction).
- **Document Parsing**: unstructured or server-side extractors (PDF/DOCX/TXT).
- **Queue/Workers**: BullMQ or simple job table + cron worker.

## 2) High-Level Components
1. **Capture API**
   - receives text or file metadata
   - creates capture job
2. **Ingestion Worker**
   - parses document/text
   - chunks and embeds content
   - stores embeddings
3. **Retrieval + Decision Engine**
   - nearest-neighbor search on prior notes/projects
   - asks LLM for structured action decision
4. **Policy Enforcement Layer**
   - validates allowed actions and thresholds
5. **Action Executor**
   - applies append/create to DB
   - records full audit log
6. **UI**
   - shows final routing + confidence and reasoning

## 3) Data Model (initial)
### users
- id, email, created_at

### projects
- id, user_id, title, summary, created_by_ai, created_at

### notes
- id, user_id, project_id (nullable), title, body_markdown, created_by_ai, updated_at

### categories
- id, user_id, name, description

### note_categories
- note_id, category_id

### captures
- id, user_id, source_type(text|file), raw_text, file_url, status, created_at

### chunks
- id, capture_id, text, token_count, embedding vector

### ai_actions
- id, user_id, capture_id, action_type(append|create_note|create_project|create_category),
  target_id, confidence, rationale, evidence_json, created_at

## 4) Decision Pipeline
1. Normalize incoming text.
2. Create embedding for input/chunks.
3. Retrieve top-k similar notes/projects.
4. Compute novelty score from similarity distribution.
5. Prompt LLM with:
   - input summary
   - top matches
   - novelty score
   - allowed actions only
6. Parse strict JSON result.
7. Apply thresholds:
   - high confidence + low novelty => append
   - high novelty => create new note (or project)
   - low confidence => create "Needs Review" note
8. Execute action and log.

## 5) Novelty Scoring (practical heuristic)
- Let s1 = highest cosine similarity, s_avg = average top-3 similarity.
- Novelty score N = 1 - (0.7*s1 + 0.3*s_avg).
- Example thresholds (tune with data):
  - N < 0.25 → likely append
  - 0.25 <= N < 0.45 → LLM decision + soft review
  - N >= 0.45 → likely new note/project

## 6) Security and Tenancy
- Row-level ownership by user_id on all content tables.
- Signed URLs for file access.
- Prompt context restricted to user's own data only.
- Store minimal PII and encrypt secrets at rest.

## 7) "AI acts on user behalf" boundaries
Allowed:
- append content to note
- create note/project/category
- add category links
Not allowed:
- delete notes/projects/categories
- overwrite existing note body without append history

## 8) API Sketch
- POST /api/captures (text/file metadata)
- POST /api/captures/:id/process
- GET /api/notes
- GET /api/projects
- GET /api/categories
- GET /api/ai-actions

# Sieve — Product Spec (MVP)

## 1) Vision
Sieve is an "inbox for thoughts" where users can dump ideas, notes, and documents without organizing them manually.
The system uses AI to decide whether incoming information should:
- be appended to an existing note/project, or
- create a new note/project when information is sufficiently novel.

Core user promise: **mindless capture, structured memory.**

## 2) Users and Jobs To Be Done
### Primary user
- Knowledge workers, students, founders, researchers, ADHD users who capture fragmented thoughts.

### Key jobs
- "I want to capture fast without deciding where it goes."
- "I want my notes clustered by meaning, not just folders."
- "I want clear projects + categories to emerge automatically."

## 3) MVP Goals
1. User authentication + per-user private workspace.
2. Add content from:
   - freeform text input
   - uploaded document (PDF, DOCX, TXT, MD)
3. AI routing decision for each input:
   - append to existing note/project
   - create a new note/project
4. Automatic category/tag suggestions and creation.
5. Audit trail of AI actions (append/create only, no deletion).

## 4) Non-Goals (MVP)
- Real-time collaboration.
- Complex version conflict resolution.
- Agentic external actions (emailing, filing tickets, etc.).
- Deleting user content automatically.

## 5) Core Concepts
- **Capture**: Raw user input event.
- **Note**: Atomic topic record (e.g., "Q3 Pricing Idea").
- **Project**: Grouping of related notes over time.
- **Category**: Reusable labels across notes/projects.
- **AI Action**: System-performed operation (append, create_note, create_project, create_category).

## 6) Core UX Flow
1. User signs in.
2. User submits text or uploads file.
3. System parses content, embeds chunks, and retrieves top related notes/projects.
4. LLM decides action with structured output.
5. Policy layer validates:
   - no delete operations
   - confidence thresholds
   - ownership boundaries
6. System executes action and logs it.
7. User sees where content was routed and why (short explanation).

## 7) Success Metrics
- Routing precision: % of user-approved AI placements.
- Novelty decision quality: % of correct "new vs append" decisions.
- Time to capture: median seconds from input to routed result.
- User correction rate: how often users move content manually.

## 8) Guardrails
- AI may append/create only.
- Hard ban on auto-delete.
- Every AI write operation includes:
  - reason
  - confidence
  - evidence note IDs considered
- User can reclassify/move content manually.

## 9) MVP UI Surfaces
- Auth pages (Sign up / Sign in).
- Capture inbox (text + upload).
- Routed result card ("Added to X" or "Created Y").
- Projects and Notes views.
- Categories manager (simple create/edit).
- Activity log for AI actions.

import { getClient } from "@/lib/ai/embeddings";

export type RoutingAction = "append" | "create_note" | "create_project";

export type RoutingDecision = {
  action: RoutingAction;
  targetNoteId: string | null;
  title: string | null;
  categorySuggestions: string[];
  rationale: string;
  confidence: number;
};

type CandidateNote = {
  noteId: string;
  title: string;
  snippet: string;
  similarity: number;
};

type DecideParams = {
  inputText: string;
  novelty: number;
  candidates: CandidateNote[];
};

function clampConfidence(value: number) {
  if (!Number.isFinite(value)) {
    return 0.5;
  }

  return Math.max(0, Math.min(1, value));
}


function fallbackDecision(params: DecideParams): RoutingDecision {
  if (params.candidates.length === 0 || params.novelty >= 0.45) {
    return {
      action: "create_note",
      targetNoteId: null,
      title: null,
      categorySuggestions: [],
      rationale: "No strong prior match found; creating a new note.",
      confidence: 0.7,
    };
  }

  if (params.novelty < 0.25 && params.candidates[0]) {
    return {
      action: "append",
      targetNoteId: params.candidates[0].noteId,
      title: null,
      categorySuggestions: [],
      rationale: "High similarity to existing note; appending.",
      confidence: 0.8,
    };
  }

  return {
    action: "append",
    targetNoteId: params.candidates[0]?.noteId ?? null,
    title: null,
    categorySuggestions: [],
    rationale: "Borderline novelty; using best related note.",
    confidence: 0.6,
  };
}

export async function decideRouting(params: DecideParams): Promise<RoutingDecision> {
  if (!process.env.OPENAI_API_KEY) {
    return fallbackDecision(params);
  }

  const fallback = fallbackDecision(params);

  if (params.novelty < 0.25 || params.novelty >= 0.45) {
    return fallback;
  }

  const client = getClient();
  const model = process.env.OPENAI_ROUTER_MODEL ?? "gpt-4o-mini";

  const systemPrompt = [
    "You are a routing model for a note organizer.",
    "Choose exactly one action: append, create_note, create_project.",
    "Never choose delete or overwrite operations.",
    "If append, targetNoteId must be one of the provided candidate noteIds.",
    "Also suggest 0-3 short category labels for the content.",
    'Respond with valid JSON only using keys: action, targetNoteId, title, categorySuggestions, rationale, confidence.',
    "confidence must be a number between 0 and 1.",
    "categorySuggestions must be an array of strings.",
  ].join(" ");

  const userPrompt = [
    `Novelty score: ${params.novelty.toFixed(3)}`,
    "Input text:",
    params.inputText.slice(0, 4000),
    "Candidate notes:",
    JSON.stringify(params.candidates, null, 2),
  ].join("\n\n");

  try {
    const response = await client.chat.completions.create({
      model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      response_format: { type: "json_object" },
    });

    const content = response.choices[0]?.message?.content ?? "{}";

    const parsed = JSON.parse(content) as Partial<RoutingDecision> & {
      categorySuggestions?: unknown;
    };
    const action = parsed.action;

    if (action !== "append" && action !== "create_note" && action !== "create_project") {
      return fallback;
    }

    const validTarget =
      action === "append"
        ? params.candidates.some((candidate) => candidate.noteId === parsed.targetNoteId)
        : true;

    const categorySuggestions = Array.isArray(parsed.categorySuggestions)
      ? (parsed.categorySuggestions as unknown[])
          .filter((s): s is string => typeof s === "string")
          .slice(0, 5)
      : [];

    return {
      action,
      targetNoteId: validTarget ? (parsed.targetNoteId ?? null) : fallback.targetNoteId,
      title: parsed.title?.trim() || null,
      categorySuggestions,
      rationale: parsed.rationale?.trim() || fallback.rationale,
      confidence: clampConfidence(parsed.confidence ?? fallback.confidence),
    };
  } catch {
    return fallback;
  }
}

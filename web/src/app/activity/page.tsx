import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

const ACTION_LABELS: Record<string, string> = {
  append: "Appended to note",
  create_note: "Created note",
  create_project: "Created project",
  create_category: "Created category",
};

const ACTION_COLORS: Record<string, string> = {
  append: "bg-amber-50 text-amber-700",
  create_note: "bg-blue-50 text-blue-700",
  create_project: "bg-purple-50 text-purple-700",
  create_category: "bg-green-50 text-green-700",
};

function confidenceBar(confidence: number) {
  const pct = Math.round(confidence * 100);
  const color = pct >= 80 ? "bg-green-400" : pct >= 60 ? "bg-amber-400" : "bg-red-400";
  return { pct, color };
}

export default async function ActivityPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: actions } = await supabase
    .from("ai_actions")
    .select("id, action_type, target_id, confidence, rationale, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Activity</h1>
      <p className="mt-1 text-sm text-zinc-500">
        Every action Sieve has taken on your behalf, with reasoning and confidence.
      </p>

      {!actions || actions.length === 0 ? (
        <p className="mt-6 text-zinc-500">
          No AI actions yet.{" "}
          <Link href="/" className="underline">
            Submit a capture
          </Link>{" "}
          to see routing decisions here.
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {actions.map((action) => {
            const { pct, color } = confidenceBar(Number(action.confidence));
            const label = ACTION_LABELS[action.action_type] ?? action.action_type;
            const badgeColor = ACTION_COLORS[action.action_type] ?? "bg-zinc-100 text-zinc-600";

            return (
              <li
                key={action.id}
                className="rounded-lg border border-zinc-200 p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-4">
                  <span className={`text-xs rounded-full px-2.5 py-0.5 font-medium ${badgeColor}`}>
                    {label}
                  </span>
                  <span className="text-xs text-zinc-400 flex-shrink-0">
                    {new Date(action.created_at).toLocaleString()}
                  </span>
                </div>

                <p className="text-sm text-zinc-700 leading-relaxed">{action.rationale}</p>

                <div className="flex items-center gap-2">
                  <div className="flex-1 h-1.5 rounded-full bg-zinc-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${color}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-xs text-zinc-400 w-10 text-right">{pct}%</span>
                </div>

                {action.target_id && (
                  <div className="text-xs text-zinc-400">
                    Target:{" "}
                    {action.action_type === "create_note" || action.action_type === "append" ? (
                      <Link
                        href={`/notes/${action.target_id}`}
                        className="underline hover:text-zinc-700"
                      >
                        {action.target_id.slice(0, 8)}…
                      </Link>
                    ) : action.action_type === "create_project" ? (
                      <Link
                        href={`/projects/${action.target_id}`}
                        className="underline hover:text-zinc-700"
                      >
                        {action.target_id.slice(0, 8)}…
                      </Link>
                    ) : (
                      <span>{action.target_id.slice(0, 8)}…</span>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}

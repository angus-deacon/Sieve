"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import type { RoutingAction } from "@/lib/ai/router";

type CaptureResponse = {
  capture?: {
    id: string;
    source_type: "text" | "file";
    status: string;
    created_at: string;
  };
  error?: string;
  details?: string;
};

type ProcessResponse = {
  captureId?: string;
  status?: "processed";
  chunkCount?: number;
  error?: string;
};

type RouteResponse = {
  action?: RoutingAction;
  noteId?: string | null;
  projectId?: string | null;
  novelty?: { novelty: number };
  confidence?: number;
  rationale?: string;
  categories?: string[];
  error?: string;
};

type RoutingResult = {
  action: string;
  noteId: string | null;
  projectId: string | null;
  confidence: number;
  rationale: string;
  categories: string[];
};

const ACTION_COPY: Record<RoutingAction, string> = {
  append: "Added to existing note",
  create_note: "Created new note",
  create_project: "Created new project",
};

export default function CaptureForm() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<RoutingResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setResult(null);
    setError(null);

    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
      const captureRes = await fetch("/api/captures", {
        method: "POST",
        body: formData,
      });
      const capturePayload = (await captureRes.json()) as CaptureResponse;

      if (!captureRes.ok || !capturePayload.capture) {
        setError(capturePayload.error ?? "Unable to create capture.");
        return;
      }

      const captureId = capturePayload.capture.id;

      const processRes = await fetch(`/api/captures/${captureId}/process`, { method: "POST" });
      const processPayload = (await processRes.json()) as ProcessResponse;

      if (!processRes.ok) {
        setError(processPayload.error ?? "Capture created but processing failed.");
        return;
      }

      const routeRes = await fetch(`/api/captures/${captureId}/route`, { method: "POST" });
      const routePayload = (await routeRes.json()) as RouteResponse;

      if (!routeRes.ok) {
        setError(routePayload.error ?? "Processed but routing failed.");
        return;
      }

      form.reset();
      setResult({
        action: routePayload.action ?? "create_note",
        noteId: routePayload.noteId ?? null,
        projectId: routePayload.projectId ?? null,
        confidence: routePayload.confidence ?? 0,
        rationale: routePayload.rationale ?? "",
        categories: routePayload.categories ?? [],
      });
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="text" className="mb-1 block text-sm font-medium">
            Quick note
          </label>
          <textarea
            id="text"
            name="text"
            rows={6}
            placeholder="Drop thoughts here. Sieve will route them."
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-400"
          />
        </div>

        <div>
          <label htmlFor="document" className="mb-1 block text-sm font-medium">
            Document{" "}
            <span className="font-normal text-zinc-400">(optional — PDF, TXT, MD, CSV, JSON)</span>
          </label>
          <input
            id="document"
            name="document"
            type="file"
            accept=".pdf,.txt,.md,.csv,.json,.html,.xml"
            className="block w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50 transition-opacity"
        >
          {isSubmitting ? "Routing…" : "Add to Sieve"}
        </button>
      </form>

      {error && (
        <div className="rounded-md bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      {result && (
        <div className="rounded-md border border-zinc-200 bg-zinc-50 px-4 py-4 space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-zinc-900">
              {ACTION_COPY[result.action] ?? result.action}
            </span>
            <span className="text-xs text-zinc-400">
              {Math.round(result.confidence * 100)}% confidence
            </span>
          </div>

          {result.rationale && (
            <p className="text-xs text-zinc-600 leading-relaxed">{result.rationale}</p>
          )}

          {result.categories.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {result.categories.map((cat) => (
                <span
                  key={cat}
                  className="text-xs rounded-full bg-zinc-200 text-zinc-600 px-2 py-0.5"
                >
                  {cat}
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-3 pt-1">
            {result.noteId && (
              <Link
                href={`/notes/${result.noteId}`}
                className="text-xs font-medium text-zinc-700 underline hover:text-zinc-900"
              >
                View note →
              </Link>
            )}
            {result.projectId && (
              <Link
                href={`/projects/${result.projectId}`}
                className="text-xs font-medium text-zinc-700 underline hover:text-zinc-900"
              >
                View project →
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

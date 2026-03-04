"use client";

import { useTransition, useState } from "react";
import { addCategoryToNote, removeCategoryFromNote } from "@/lib/actions/note-actions";

type Category = { id: string; name: string };

type Props = {
  noteId: string;
  applied: Category[];
  all: Category[];
};

export default function CategoryManager({ noteId, applied, all }: Props) {
  const [isPending, startTransition] = useTransition();
  const [selectedId, setSelectedId] = useState("");

  const appliedIds = new Set(applied.map((c) => c.id));
  const available = all.filter((c) => !appliedIds.has(c.id));

  function handleAdd() {
    if (!selectedId) return;
    startTransition(async () => {
      await addCategoryToNote(noteId, selectedId);
      setSelectedId("");
    });
  }

  function handleRemove(categoryId: string) {
    startTransition(async () => {
      await removeCategoryFromNote(noteId, categoryId);
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {applied.map((cat) => (
        <span
          key={cat.id}
          className="flex items-center gap-1 text-xs rounded-full bg-zinc-100 text-zinc-600 pl-2.5 pr-1 py-0.5"
        >
          {cat.name}
          <button
            onClick={() => handleRemove(cat.id)}
            disabled={isPending}
            className="text-zinc-400 hover:text-red-500 transition-colors leading-none px-0.5"
            aria-label={`Remove ${cat.name}`}
          >
            ×
          </button>
        </span>
      ))}

      {available.length > 0 && (
        <div className="flex items-center gap-1">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            disabled={isPending}
            className="text-xs rounded-md border border-zinc-200 px-2 py-0.5 text-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-300"
          >
            <option value="">+ label</option>
            {available.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
          {selectedId && (
            <button
              onClick={handleAdd}
              disabled={isPending}
              className="text-xs rounded-md bg-zinc-900 text-white px-2 py-0.5 hover:bg-zinc-700 disabled:opacity-50"
            >
              Add
            </button>
          )}
        </div>
      )}
    </div>
  );
}

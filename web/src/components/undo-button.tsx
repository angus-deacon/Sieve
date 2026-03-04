"use client";

import { useTransition } from "react";
import { undoLastAppend } from "@/lib/actions/note-actions";

type Props = {
  noteId: string;
  previousBody: string;
};

export default function UndoButton({ noteId, previousBody }: Props) {
  const [isPending, startTransition] = useTransition();

  function handleUndo() {
    startTransition(async () => {
      await undoLastAppend(noteId, previousBody);
    });
  }

  return (
    <button
      onClick={handleUndo}
      disabled={isPending}
      className="text-amber-600 hover:text-amber-800 disabled:opacity-50 transition-colors"
    >
      {isPending ? "Undoing…" : "Undo last AI append"}
    </button>
  );
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function addCategoryToNote(noteId: string, categoryId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Confirm note belongs to user
  const { data: note } = await supabase
    .from("notes")
    .select("id")
    .eq("id", noteId)
    .eq("user_id", user.id)
    .single();
  if (!note) throw new Error("Note not found.");

  await supabase
    .from("note_categories")
    .upsert({ note_id: noteId, category_id: categoryId }, { onConflict: "note_id,category_id" });

  revalidatePath(`/notes/${noteId}`);
}

export async function removeCategoryFromNote(noteId: string, categoryId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: note } = await supabase
    .from("notes")
    .select("id")
    .eq("id", noteId)
    .eq("user_id", user.id)
    .single();
  if (!note) throw new Error("Note not found.");

  await supabase
    .from("note_categories")
    .delete()
    .eq("note_id", noteId)
    .eq("category_id", categoryId);

  revalidatePath(`/notes/${noteId}`);
}

export async function undoLastAppend(noteId: string, previousBody: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  await supabase
    .from("notes")
    .update({ body_markdown: previousBody })
    .eq("id", noteId)
    .eq("user_id", user.id);

  revalidatePath(`/notes/${noteId}`);
  redirect(`/notes/${noteId}`);
}

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData();
  const text = String(formData.get("text") ?? "").trim();
  const fileEntry = formData.get("document");
  const file = fileEntry instanceof File && fileEntry.size > 0 ? fileEntry : null;

  if (!text && !file) {
    return NextResponse.json(
      { error: "Provide note text or attach a document." },
      { status: 400 }
    );
  }

  const email = user.email ?? "";
  await supabase.from("users").upsert({ id: user.id, email }, { onConflict: "id" });

  let fileUrl: string | null = null;

  if (file) {
    const bucket = process.env.SUPABASE_STORAGE_BUCKET ?? "captures";
    const sanitized = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${user.id}/${Date.now()}-${sanitized}`;

    const { error: uploadError } = await supabase.storage
      .from(bucket)
      .upload(path, file, { upsert: false, contentType: file.type || undefined });

    if (uploadError) {
      return NextResponse.json(
        {
          error:
            "Document upload failed. Ensure the storage bucket exists and policies allow authenticated uploads.",
          details: uploadError.message,
        },
        { status: 400 }
      );
    }

    fileUrl = `supabase://${bucket}/${path}`;
  }

  const sourceType = file ? "file" : "text";

  const { data, error } = await supabase
    .from("captures")
    .insert({
      user_id: user.id,
      source_type: sourceType,
      raw_text: text || null,
      file_url: fileUrl,
      status: "pending",
    })
    .select("id, source_type, status, created_at")
    .single();

  if (error) {
    return NextResponse.json(
      { error: "Failed to create capture.", details: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ capture: data }, { status: 201 });
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("captures")
    .select("id, source_type, status, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ captures: data });
}
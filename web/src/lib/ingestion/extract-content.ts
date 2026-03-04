import type { SupabaseClient } from "@supabase/supabase-js";

type ParsedStorageLocation = {
  bucket: string;
  path: string;
};

function parseSupabaseUrl(url: string): ParsedStorageLocation | null {
  if (!url.startsWith("supabase://")) {
    return null;
  }

  const withoutScheme = url.replace("supabase://", "");
  const slashIndex = withoutScheme.indexOf("/");

  if (slashIndex <= 0) {
    return null;
  }

  return {
    bucket: withoutScheme.slice(0, slashIndex),
    path: withoutScheme.slice(slashIndex + 1),
  };
}

function extension(path: string) {
  const idx = path.lastIndexOf(".");
  return idx >= 0 ? path.slice(idx + 1).toLowerCase() : "";
}

function decodeText(buffer: ArrayBuffer) {
  return new TextDecoder("utf-8", { fatal: false }).decode(buffer);
}

function isLikelyText(content: string) {
  if (!content) {
    return false;
  }

  const sample = content.slice(0, 2000);
  let printable = 0;
  for (let i = 0; i < sample.length; i++) {
    const code = sample.charCodeAt(i);
    if (code === 9 || code === 10 || code === 13 || (code >= 32 && code < 127)) printable++;
  }

  return printable / sample.length > 0.8;
}

async function extractPdfText(buffer: ArrayBuffer): Promise<string> {
  // Import from the lib path directly to avoid pdf-parse's test-file side-effect
  // that breaks Next.js server builds.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const pdfParse = require("pdf-parse/lib/pdf-parse.js") as (
    data: Buffer,
    options?: Record<string, unknown>
  ) => Promise<{ text: string; numpages: number }>;

  const result = await pdfParse(Buffer.from(buffer));
  return result.text.trim();
}

export async function extractCaptureText(
  supabase: SupabaseClient,
  rawText: string | null,
  fileUrl: string | null
) {
  const raw = rawText?.trim() ?? "";
  if (!fileUrl) {
    return raw;
  }

  const location = parseSupabaseUrl(fileUrl);
  if (!location) {
    throw new Error("Unsupported file URL format.");
  }

  const { data, error } = await supabase.storage.from(location.bucket).download(location.path);

  if (error || !data) {
    throw new Error(error?.message ?? "Unable to download file from storage.");
  }

  const ext = extension(location.path);
  const buffer = await data.arrayBuffer();

  if (ext === "pdf") {
    const pdfText = await extractPdfText(buffer);
    if (!pdfText) {
      throw new Error("PDF appears to have no extractable text (may be a scanned image).");
    }
    return [raw, pdfText].filter(Boolean).join("\n\n");
  }

  const canDecodeAsText = ["txt", "md", "csv", "json", "html", "xml"].includes(ext);
  const decoded = decodeText(buffer);

  if (!canDecodeAsText && !isLikelyText(decoded)) {
    throw new Error(
      "Unsupported file type. Accepted formats: PDF, TXT, MD, CSV, JSON, HTML, XML."
    );
  }

  return [raw, decoded.trim()].filter(Boolean).join("\n\n");
}

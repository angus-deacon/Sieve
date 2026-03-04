export function getString(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}
